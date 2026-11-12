import { afterAll, describe, expect, it } from "vitest";
import {
  anon,
  asUser,
  cleanupUsers,
  createUser,
  errorCode,
  eventsOf,
  execute,
  lit,
  query,
} from "./helpers/db";

/**
 * Integração com o Postgres local: `analytics_events` é só de inserção para clientes
 * (docs/03-dados.md, seções 1.3, 1.4, 3 e 5).
 */

const PERMISSION_DENIED = "42501";
const CHECK_VIOLATION = "23514";

afterAll(cleanupUsers);

function insertEvent(sub: string | null, name: string, properties = "{}") {
  return execute(
    asUser(sub),
    `insert into public.analytics_events (name, properties) values (${lit(name)}, ${lit(properties)}::jsonb)`,
  );
}

describe("analytics_events (docs/03-dados.md)", () => {
  it("DADOS-1.3: pessoa autenticada insere os cinco eventos previstos, vinculados a ela", async () => {
    const ana = await createUser();
    const names = [
      "task_created",
      "task_completed",
      "task_reopened",
      "task_deleted",
      "task_create_rejected",
    ];
    for (const name of names) {
      const properties = name === "task_create_rejected" ? '{"reason":"limit_reached"}' : "{}";
      expect((await insertEvent(ana, name, properties)).ok, name).toBe(true);
    }

    const events = await eventsOf(ana);
    expect(events.map((event) => event.name).sort()).toEqual([...names].sort());
    expect(events.every((event) => event.user_id === ana)).toBe(true);
  });

  it("DADOS-1.4: clientes não leem, alteram nem excluem eventos (só inserção)", async () => {
    const ana = await createUser();
    await insertEvent(ana, "task_created");

    const read = await query(asUser(ana), "select id from public.analytics_events");
    const returning = await query(
      asUser(ana),
      "insert into public.analytics_events (name) values ('task_created') returning id",
    );
    const update = await execute(
      asUser(ana),
      "update public.analytics_events set name = 'task_deleted'",
    );
    const remove = await execute(asUser(ana), "delete from public.analytics_events");

    expect(errorCode(read)).toBe(PERMISSION_DENIED);
    expect(errorCode(returning)).toBe(PERMISSION_DENIED);
    expect(errorCode(update)).toBe(PERMISSION_DENIED);
    expect(errorCode(remove)).toBe(PERMISSION_DENIED);
    expect((await eventsOf(ana)).map((event) => event.name)).toEqual(["task_created"]);
  });

  it("DADOS-1.4: ninguém grava evento em nome de outra pessoa", async () => {
    const ana = await createUser();
    const bia = await createUser();
    const result = await execute(
      asUser(bia),
      `insert into public.analytics_events (name, user_id) values ('task_created', ${lit(ana)})`,
    );
    expect(errorCode(result)).toBe(PERMISSION_DENIED);
    expect(await eventsOf(ana)).toHaveLength(0);
  });

  it("DADOS-1.4: visitante sem login e papel sem identidade não gravam eventos", async () => {
    const visitor = await execute(
      anon,
      "insert into public.analytics_events (name) values ('task_created')",
    );
    expect(errorCode(visitor)).toBe(PERMISSION_DENIED);
    expect((await insertEvent(null, "task_created")).ok).toBe(false);
  });

  it("DADOS-1.3: recusa nome de evento fora da lista da seção 3", async () => {
    const ana = await createUser();
    const result = await insertEvent(ana, "user_signed_up");
    expect(errorCode(result)).toBe(CHECK_VIOLATION);
  });

  it("DADOS-5: properties só aceita a chave reason com os valores fixos da seção 3", async () => {
    const ana = await createUser();

    const allowed = await insertEvent(ana, "task_create_rejected", '{"reason":"title_invalid"}');
    const personalData = await insertEvent(
      ana,
      "task_created",
      '{"email":"ana@exemplo.com","titulo":"Comprar pão"}',
    );
    const freeText = await insertEvent(
      ana,
      "task_create_rejected",
      '{"reason":"texto livre qualquer"}',
    );

    expect(allowed.ok).toBe(true);
    expect(personalData.ok, "evento com e-mail e título em properties").toBe(false);
    expect(freeText.ok, "reason com texto livre").toBe(false);
  });
});
