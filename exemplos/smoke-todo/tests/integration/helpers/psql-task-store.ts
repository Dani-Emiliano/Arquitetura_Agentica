import type { StoreResult, TaskStore } from "@/lib/tasks/store";
import type { Task } from "@/lib/tasks/types";
import { lit, query, execute, testDatabaseUrl, type Actor, type SqlError } from "./db";

/**
 * TaskStore de teste sobre o Postgres local. Emite o mesmo SQL que o PostgREST gera
 * para as chamadas de `src/lib/tasks/supabase-store.ts` (mesmas colunas, filtros, ordem
 * e limite) e devolve os erros no formato do PostgREST (`code` = SQLSTATE, `message` =
 * mensagem do Postgres). Serve para rodar `src/lib/tasks/service.ts` contra o banco de
 * verdade, com RLS; a camada HTTP do Supabase não existe neste ambiente.
 */

type Row = {
  id: string;
  title: string;
  status: string;
  completed_at: string | null;
  created_at: string;
};

const COLUMNS = "id, title, status, completed_at, created_at";

function toTask(row: Row): Task {
  return {
    id: row.id,
    title: row.title,
    status: row.status === "completed" ? "completed" : "pending",
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}

function failure<T>(error: SqlError): StoreResult<T> {
  return { data: null, error: { code: error.code, message: error.message } };
}

export function createPsqlTaskStore(
  actor: Actor,
  url: string = testDatabaseUrl(),
): TaskStore {
  return {
    async list() {
      const result = await query<Row>(
        actor,
        `select ${COLUMNS} from public.tasks order by created_at desc, id desc limit 200`,
        url,
      );
      if (!result.ok) return failure(result.error);
      return { data: result.rows.map(toTask), error: null };
    },

    async insert(title) {
      const result = await query<Row>(
        actor,
        `insert into public.tasks (title) values (${lit(title)}) returning ${COLUMNS}`,
        url,
      );
      if (!result.ok) return failure(result.error);
      const [row] = result.rows;
      if (!row) return failure({ code: "PGRST116", message: "no rows returned" });
      return { data: toTask(row), error: null };
    },

    async setStatusIfChanged(id, status) {
      const result = await query<Row>(
        actor,
        `update public.tasks set status = ${lit(status)}
         where id = ${lit(id)} and status <> ${lit(status)} returning ${COLUMNS}`,
        url,
      );
      if (!result.ok) return failure(result.error);
      const [row] = result.rows;
      return { data: row ? toTask(row) : null, error: null };
    },

    async findById(id) {
      const result = await query<Row>(
        actor,
        `select ${COLUMNS} from public.tasks where id = ${lit(id)}`,
        url,
      );
      if (!result.ok) return failure(result.error);
      const [row] = result.rows;
      return { data: row ? toTask(row) : null, error: null };
    },

    async remove(id) {
      const result = await query<{ id: string }>(
        actor,
        `delete from public.tasks where id = ${lit(id)} returning id`,
        url,
      );
      if (!result.ok) return failure(result.error);
      return { data: result.rows.length > 0, error: null };
    },

    async recordEvent(name, properties = {}) {
      const result = await execute(
        actor,
        `insert into public.analytics_events (name, properties)
         values (${lit(name)}, ${lit(JSON.stringify(properties))}::jsonb)`,
        url,
      );
      if (!result.ok) return failure(result.error);
      return { data: null, error: null };
    },
  };
}
