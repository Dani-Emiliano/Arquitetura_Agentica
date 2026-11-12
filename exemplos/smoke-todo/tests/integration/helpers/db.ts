import { execFile } from "node:child_process";
import { inject } from "vitest";

/**
 * Acesso ao banco de teste por `psql`, do jeito que o Supabase acessa: cada comando
 * roda numa transação com `set local role` e `request.jwt.claim.sub` (docs/03-dados.md,
 * seção 1.4). Não há driver de Postgres no projeto; `psql` é a ferramenta do CLAUDE.md.
 */

export type Actor =
  /** Dono das tabelas (usuário da conexão). Só para preparar e conferir dados. */
  | { role: "owner" }
  /** Visitante sem login. */
  | { role: "anon" }
  /** Pessoa autenticada; `sub` é o id em auth.users (`null` = sem identidade). */
  | { role: "authenticated"; sub: string | null };

export type SqlError = { code: string; message: string };

export type SqlResult<T> =
  | { ok: true; rows: T[] }
  | { ok: false; error: SqlError };

export const owner: Actor = { role: "owner" };
export const anon: Actor = { role: "anon" };

export function asUser(sub: string | null): Actor {
  return { role: "authenticated", sub };
}

/** Literal de texto SQL. */
export function lit(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

export function testDatabaseUrl(): string {
  return inject("testDatabaseUrl");
}

function preamble(actor: Actor): string {
  if (actor.role === "owner") return "";
  const lines = [`set local role ${actor.role};`];
  if (actor.role === "authenticated") {
    lines.push(`set local "request.jwt.claim.sub" = ${lit(actor.sub ?? "")};`);
  }
  return lines.join("\n");
}

function runPsql(
  url: string,
  script: string,
): Promise<{ failed: boolean; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = execFile(
      "psql",
      [url, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-f", "-"],
      { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) => {
        resolve({ failed: error !== null, stdout, stderr });
      },
    );
    child.stdin?.end(script);
  });
}

function parseError(stderr: string): SqlError {
  const match = /(?:ERROR|FATAL):\s+([0-9A-Z]{5}):\s+(.*)/.exec(stderr);
  if (match?.[1] && match[2] !== undefined) {
    return { code: match[1], message: match[2].trim() };
  }
  // Sem SQLSTATE: falha de conexão ou do próprio psql.
  return { code: "CONNECTION", message: stderr.trim() };
}

/**
 * Executa um único comando (select, insert/update/delete com `returning`) como `actor`
 * e devolve as linhas. Erro do banco vem em `error` com o SQLSTATE; a transação é desfeita.
 */
export async function query<T = Record<string, unknown>>(
  actor: Actor,
  statement: string,
  url: string = testDatabaseUrl(),
): Promise<SqlResult<T>> {
  const script = [
    "begin;",
    preamble(actor),
    `with q as (${statement}) select coalesce(jsonb_agg(q), '[]'::jsonb) from q;`,
    "commit;",
  ].join("\n");
  const { failed, stdout, stderr } = await runPsql(url, script);
  if (failed) return { ok: false, error: parseError(stderr) };
  return { ok: true, rows: JSON.parse(stdout) as T[] };
}

/** Executa um comando sem `returning` (ou vários) como `actor`. */
export async function execute(
  actor: Actor,
  statements: string,
  url: string = testDatabaseUrl(),
): Promise<{ ok: true } | { ok: false; error: SqlError }> {
  const script = ["begin;", preamble(actor), statements, ";commit;"].join("\n");
  const { failed, stderr } = await runPsql(url, script);
  if (failed) return { ok: false, error: parseError(stderr) };
  return { ok: true };
}

/** Como `query`, mas falha o teste se o banco devolver erro. */
export async function rows<T = Record<string, unknown>>(
  actor: Actor,
  statement: string,
): Promise<T[]> {
  const result = await query<T>(actor, statement);
  if (!result.ok) {
    throw new Error(`SQL falhou (${result.error.code}): ${result.error.message}\n${statement}`);
  }
  return result.rows;
}

/** SQLSTATE do erro, ou `null` se o comando passou. */
export function errorCode(
  result: { ok: true } | { ok: false; error: SqlError },
): string | null {
  return result.ok ? null : result.error.code;
}

const createdUsers: string[] = [];

/** Cria uma pessoa em auth.users (substituto local do Supabase Auth) e devolve o id. */
export async function createUser(): Promise<string> {
  const [row] = await rows<{ id: string }>(
    owner,
    "insert into auth.users default values returning id",
  );
  if (!row) throw new Error("auth.users não devolveu o id");
  createdUsers.push(row.id);
  return row.id;
}

/** Apaga as pessoas criadas pelo arquivo de teste (tarefas saem por cascade) e seus eventos. */
export async function cleanupUsers(): Promise<void> {
  if (createdUsers.length === 0) return;
  const ids = createdUsers.splice(0).map(lit).join(", ");
  await execute(
    owner,
    `delete from public.analytics_events where user_id in (${ids});
     delete from auth.users where id in (${ids})`,
  );
}

export type TaskRow = {
  id: string;
  user_id: string;
  title: string;
  status: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export const TASK_ROW_COLUMNS =
  "id, user_id, title, status, completed_at, created_at, updated_at";

/** Tarefas que `sub` enxerga, mais recentes primeiro. */
export function tasksSeenBy(sub: string | null): Promise<TaskRow[]> {
  return rows<TaskRow>(
    asUser(sub),
    `select ${TASK_ROW_COLUMNS} from public.tasks order by created_at desc, id desc`,
  );
}

/** Insere uma tarefa como `sub` e devolve a linha gravada. */
export async function insertTask(sub: string, title: string): Promise<TaskRow> {
  const [row] = await rows<TaskRow>(
    asUser(sub),
    `insert into public.tasks (title) values (${lit(title)}) returning ${TASK_ROW_COLUMNS}`,
  );
  if (!row) throw new Error("insert não devolveu a tarefa");
  return row;
}

/** Cria `count` tarefas de uma vez para `sub`. */
export async function seedTasks(sub: string, count: number): Promise<void> {
  const result = await execute(
    asUser(sub),
    `insert into public.tasks (title) select 'Tarefa ' || n from generate_series(1, ${count}) n`,
  );
  if (!result.ok) throw new Error(`seed falhou: ${result.error.message}`);
}

export type EventRow = {
  name: string;
  properties: Record<string, unknown>;
  user_id: string;
};

/** Eventos gravados para `sub` (lidos pelo dono; clientes não leem eventos). */
export function eventsOf(sub: string): Promise<EventRow[]> {
  return rows<EventRow>(
    owner,
    `select name, properties, user_id from public.analytics_events
     where user_id = ${lit(sub)} order by created_at, id`,
  );
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
