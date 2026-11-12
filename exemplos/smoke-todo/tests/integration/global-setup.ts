import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { TestProject } from "vitest/node";

/**
 * Preparação dos testes de integração com o Postgres local (CLAUDE.md, "Ambiente").
 *
 * A cada execução cria um banco descartável ao lado do banco de DATABASE_URL, aplica
 * `supabase/tests/setup_local_auth.sql` e todas as migrations de `supabase/migrations/`
 * em ordem de nome, e apaga o banco no fim. Assim a suíte também verifica que as
 * migrations aplicam do zero, e nunca toca nos dados do banco principal.
 *
 * Se o Postgres não estiver acessível ou uma migration falhar, a suíte inteira falha.
 */

const DEFAULT_DATABASE_URL = "postgres://smoke:smoke@localhost:5432/smoke_todo";
const ROOT = fileURLToPath(new URL("../../", import.meta.url));

function psql(url: string, args: string[]): void {
  try {
    execFileSync("psql", [url, "-X", "-q", "-v", "ON_ERROR_STOP=1", ...args], {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
    });
  } catch (error) {
    const stderr =
      typeof error === "object" && error !== null && "stderr" in error
        ? String(error.stderr)
        : String(error);
    throw new Error(`psql ${args.join(" ")} falhou:\n${stderr}`);
  }
}

export default function setup(project: TestProject): () => void {
  const baseUrl = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const testUrl = new URL(baseUrl);
  const databaseName = `${testUrl.pathname.slice(1)}_vitest_${process.pid}`;
  testUrl.pathname = `/${databaseName}`;

  psql(baseUrl, ["-c", `drop database if exists "${databaseName}" with (force)`]);
  psql(baseUrl, ["-c", `create database "${databaseName}"`]);

  const dropDatabase = () =>
    psql(baseUrl, ["-c", `drop database if exists "${databaseName}" with (force)`]);

  try {
    psql(testUrl.toString(), ["-f", "supabase/tests/setup_local_auth.sql"]);
    const migrations = readdirSync(`${ROOT}supabase/migrations`)
      .filter((file) => file.endsWith(".sql"))
      .sort();
    for (const file of migrations) {
      psql(testUrl.toString(), [
        "--single-transaction",
        "-f",
        `supabase/migrations/${file}`,
      ]);
    }
  } catch (error) {
    dropDatabase();
    throw error;
  }

  project.provide("testDatabaseUrl", testUrl.toString());
  return dropDatabase;
}

declare module "vitest" {
  export interface ProvidedContext {
    testDatabaseUrl: string;
  }
}
