import { afterAll, describe, expect, it } from "vitest";
import {
  anon,
  asUser,
  cleanupUsers,
  createUser,
  errorCode,
  execute,
  insertTask,
  lit,
  owner,
  query,
  rows,
  seedTasks,
  sleep,
  tasksSeenBy,
  TASK_ROW_COLUMNS,
  type TaskRow,
} from "./helpers/db";

/**
 * Integração com o Postgres local: migrations de supabase/migrations/ aplicadas num banco
 * descartável (global-setup.ts). Exercita RLS, grants, trigger e CHECKs de `tasks`
 * (docs/03-dados.md, seções 1.2 e 1.4) com os papéis `authenticated` e `anon`.
 */

const PERMISSION_DENIED = "42501";
const CHECK_VIOLATION = "23514";
const RAISE_EXCEPTION = "P0001";

afterAll(cleanupUsers);

function setStatus(sub: string | null, id: string, status: string) {
  return query<TaskRow>(
    asUser(sub),
    `update public.tasks set status = ${lit(status)} where id = ${lit(id)} returning ${TASK_ROW_COLUMNS}`,
  );
}

function removeTask(sub: string | null, id: string) {
  return query<{ id: string }>(
    asUser(sub),
    `delete from public.tasks where id = ${lit(id)} returning id`,
  );
}

describe("tasks: criação (US-02)", () => {
  it("CA-07: grava o título sem espaços nas pontas, pendente e vinculado a quem criou", async () => {
    const ana = await createUser();
    const task = await insertTask(ana, "  Comprar pão  ");

    expect(task.title).toBe("Comprar pão");
    expect(task.status).toBe("pending");
    expect(task.completed_at).toBeNull();
    expect(task.user_id).toBe(ana);
  });

  it("RN-01: o trim do banco também remove tab e quebras de linha das pontas", async () => {
    const ana = await createUser();
    const [task] = await rows<TaskRow>(
      asUser(ana),
      `insert into public.tasks (title) values (E'\\t Pagar conta \\r\\n') returning ${TASK_ROW_COLUMNS}`,
    );
    expect(task?.title).toBe("Pagar conta");
  });

  it("CA-08: recusa título vazio ou só com espaços e não grava nada", async () => {
    const ana = await createUser();
    for (const title of ["''", "'   '", "E'\\t\\n '"]) {
      const result = await execute(
        asUser(ana),
        `insert into public.tasks (title) values (${title})`,
      );
      expect(errorCode(result), `título ${title}`).toBe(CHECK_VIOLATION);
    }
    expect(await tasksSeenBy(ana)).toHaveLength(0);
  });

  it("CA-09: aceita 120 caracteres e recusa 121, contando depois do trim", async () => {
    const ana = await createUser();

    const exact = await insertTask(ana, "a".repeat(120));
    expect(exact.title).toHaveLength(120);

    const padded = await insertTask(ana, `  ${"b".repeat(120)}  `);
    expect(padded.title).toBe("b".repeat(120));

    const tooLong = await execute(
      asUser(ana),
      `insert into public.tasks (title) values (${lit("c".repeat(121))})`,
    );
    expect(errorCode(tooLong)).toBe(CHECK_VIOLATION);
    expect(await tasksSeenBy(ana)).toHaveLength(2);
  });

  it("CA-09: o limite conta caracteres, não bytes (120 letras acentuadas cabem)", async () => {
    const ana = await createUser();
    const task = await insertTask(ana, "ã".repeat(120));
    expect([...task.title]).toHaveLength(120);
  });

  it("CA-10: recusa a 201ª tarefa com limite_tarefas_excedido e mantém 200", async () => {
    const ana = await createUser();
    await seedTasks(ana, 199);

    // No limite: a 200ª entra.
    await insertTask(ana, "Tarefa 200");
    expect(await tasksSeenBy(ana)).toHaveLength(200);

    // Um acima: recusada.
    const result = await execute(
      asUser(ana),
      "insert into public.tasks (title) values ('Tarefa 201')",
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe(RAISE_EXCEPTION);
      expect(result.error.message).toContain("limite_tarefas_excedido");
    }
    expect(await tasksSeenBy(ana)).toHaveLength(200);
  });

  it("CA-10: o limite é por pessoa e volta a liberar depois de uma exclusão", async () => {
    const ana = await createUser();
    const bia = await createUser();
    await seedTasks(ana, 200);

    // Bia não é afetada pelo limite de Ana.
    await insertTask(bia, "Tarefa da Bia");
    expect(await tasksSeenBy(bia)).toHaveLength(1);

    const [oldest] = (await tasksSeenBy(ana)).slice(-1);
    if (!oldest) throw new Error("sem tarefa para excluir");
    await removeTask(ana, oldest.id);
    await insertTask(ana, "Cabe de novo");
    expect(await tasksSeenBy(ana)).toHaveLength(200);
  });

  it("CA-10: criações simultâneas não passam de 200 (lock por pessoa)", async () => {
    const ana = await createUser();
    await seedTasks(ana, 199);

    const attempts = await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        execute(
          asUser(ana),
          `insert into public.tasks (title) values ('Simultânea ${n}')`,
        ),
      ),
    );

    expect(attempts.filter((attempt) => attempt.ok)).toHaveLength(1);
    for (const attempt of attempts) {
      if (!attempt.ok) expect(attempt.error.message).toContain("limite_tarefas_excedido");
    }
    expect(await tasksSeenBy(ana)).toHaveLength(200);
  });

  it("RN-04: quem cria não consegue escolher estado nem data de conclusão", async () => {
    const ana = await createUser();
    const withStatus = await execute(
      asUser(ana),
      "insert into public.tasks (title, status) values ('x', 'completed')",
    );
    const withDate = await execute(
      asUser(ana),
      "insert into public.tasks (title, completed_at) values ('x', now())",
    );
    const withCreatedAt = await execute(
      asUser(ana),
      "insert into public.tasks (title, created_at) values ('x', now() - interval '1 day')",
    );
    expect(errorCode(withStatus)).toBe(PERMISSION_DENIED);
    expect(errorCode(withDate)).toBe(PERMISSION_DENIED);
    expect(errorCode(withCreatedAt)).toBe(PERMISSION_DENIED);
    expect(await tasksSeenBy(ana)).toHaveLength(0);
  });

  it("RN-02: ninguém cria tarefa em nome de outra pessoa nem troca o dono", async () => {
    const ana = await createUser();
    const bia = await createUser();
    const task = await insertTask(ana, "Da Ana");

    const insertForOther = await execute(
      asUser(bia),
      `insert into public.tasks (title, user_id) values ('Intrusa', ${lit(ana)})`,
    );
    const changeOwner = await execute(
      asUser(ana),
      `update public.tasks set user_id = ${lit(bia)} where id = ${lit(task.id)}`,
    );

    expect(errorCode(insertForOther)).toBe(PERMISSION_DENIED);
    expect(errorCode(changeOwner)).toBe(PERMISSION_DENIED);
    expect((await tasksSeenBy(ana)).map((row) => row.title)).toEqual(["Da Ana"]);
    expect(await tasksSeenBy(bia)).toHaveLength(0);
  });

  it("RN-01: o título de tarefa criada não pode ser alterado (edição fora do MVP)", async () => {
    const ana = await createUser();
    const task = await insertTask(ana, "Original");
    const result = await execute(
      asUser(ana),
      `update public.tasks set title = 'Outro' where id = ${lit(task.id)}`,
    );
    expect(errorCode(result)).toBe(PERMISSION_DENIED);
    expect((await tasksSeenBy(ana))[0]?.title).toBe("Original");
  });
});

describe("tasks: listagem e isolamento (US-03)", () => {
  it("CA-11: três tarefas criadas em momentos distintos saem da mais recente para a mais antiga", async () => {
    const ana = await createUser();
    await insertTask(ana, "Primeira");
    await sleep(15);
    await insertTask(ana, "Segunda");
    await sleep(15);
    await insertTask(ana, "Terceira");

    const list = await tasksSeenBy(ana);
    expect(list.map((row) => row.title)).toEqual(["Terceira", "Segunda", "Primeira"]);
    expect(list.every((row) => row.status === "pending")).toBe(true);
  });

  it("CA-13: Ana (2 tarefas) e Bia (1 tarefa) só recebem as próprias", async () => {
    const ana = await createUser();
    const bia = await createUser();
    await insertTask(ana, "Ana 1");
    await insertTask(ana, "Ana 2");
    const biaTask = await insertTask(bia, "Bia 1");

    const anaList = await tasksSeenBy(ana);
    const biaList = await tasksSeenBy(bia);

    expect(anaList.map((row) => row.title).sort()).toEqual(["Ana 1", "Ana 2"]);
    expect(anaList.every((row) => row.user_id === ana)).toBe(true);
    expect(biaList.map((row) => row.title)).toEqual(["Bia 1"]);

    // Nem pedindo pelo id a tarefa de outra pessoa aparece.
    const direct = await rows(
      asUser(ana),
      `select id from public.tasks where id = ${lit(biaTask.id)}`,
    );
    expect(direct).toHaveLength(0);
  });

  it("CA-15: visitante sem login não lê, cria, altera nem exclui tarefas", async () => {
    const ana = await createUser();
    const task = await insertTask(ana, "Privada");

    const read = await query(anon, "select id, title from public.tasks");
    const create = await execute(anon, "insert into public.tasks (title) values ('x')");
    const update = await execute(
      anon,
      `update public.tasks set status = 'completed' where id = ${lit(task.id)}`,
    );
    const remove = await execute(anon, `delete from public.tasks where id = ${lit(task.id)}`);

    expect(read.ok).toBe(false);
    expect(errorCode(read)).toBe(PERMISSION_DENIED);
    expect(errorCode(create)).toBe(PERMISSION_DENIED);
    expect(errorCode(update)).toBe(PERMISSION_DENIED);
    expect(errorCode(remove)).toBe(PERMISSION_DENIED);

    const [still] = await tasksSeenBy(ana);
    expect(still?.status).toBe("pending");
  });

  it("CA-15: papel authenticated sem identidade (sem sub) não vê nem cria tarefas", async () => {
    const ana = await createUser();
    await insertTask(ana, "Privada");

    expect(await tasksSeenBy(null)).toHaveLength(0);
    const create = await execute(
      asUser(null),
      "insert into public.tasks (title) values ('órfã')",
    );
    expect(create.ok).toBe(false);
  });

  it("RN-03: a RLS vale até para o dono das tabelas (force row level security)", async () => {
    const ana = await createUser();
    await insertTask(ana, "Privada");
    expect(await rows(owner, "select id from public.tasks")).toHaveLength(0);
  });
});

describe("tasks: concluir e reabrir (US-04)", () => {
  it("CA-16: concluir tarefa pendente muda o estado e registra data e hora", async () => {
    const ana = await createUser();
    const task = await insertTask(ana, "Concluir");
    await sleep(10);

    const result = await setStatus(ana, task.id, "completed");
    expect(result.ok && result.rows).toHaveLength(1);

    const [saved] = await tasksSeenBy(ana);
    expect(saved?.status).toBe("completed");
    expect(saved?.completed_at).not.toBeNull();
    expect(Date.parse(saved?.completed_at ?? "")).toBeGreaterThan(Date.parse(task.created_at));
    expect(saved?.created_at).toBe(task.created_at);
  });

  it("CA-17: reabrir tarefa concluída volta a pendente e limpa a data", async () => {
    const ana = await createUser();
    const task = await insertTask(ana, "Reabrir");
    await setStatus(ana, task.id, "completed");

    await setStatus(ana, task.id, "pending");

    const [saved] = await tasksSeenBy(ana);
    expect(saved?.status).toBe("pending");
    expect(saved?.completed_at).toBeNull();
  });

  it("CA-18: concluir de novo não dá erro, mantém concluída e preserva a data original", async () => {
    const ana = await createUser();
    const task = await insertTask(ana, "Repetir");
    await setStatus(ana, task.id, "completed");
    const [first] = await tasksSeenBy(ana);
    await sleep(15);

    const again = await setStatus(ana, task.id, "completed");

    expect(again.ok).toBe(true);
    const [second] = await tasksSeenBy(ana);
    expect(second?.status).toBe("completed");
    expect(second?.completed_at).toBe(first?.completed_at);
  });

  it("RN-05: reabrir tarefa já pendente também não dá erro", async () => {
    const ana = await createUser();
    const task = await insertTask(ana, "Pendente");
    const result = await setStatus(ana, task.id, "pending");
    expect(result.ok).toBe(true);
    expect((await tasksSeenBy(ana))[0]?.completed_at).toBeNull();
  });

  it("RN-04: só existem os estados pendente e concluída", async () => {
    const ana = await createUser();
    const task = await insertTask(ana, "Estado");
    const result = await setStatus(ana, task.id, "archived");
    expect(errorCode(result)).toBe(CHECK_VIOLATION);
    expect((await tasksSeenBy(ana))[0]?.status).toBe("pending");
  });

  it("RN-05: a data de conclusão não pode ser informada por quem conclui", async () => {
    const ana = await createUser();
    const task = await insertTask(ana, "Data");
    const result = await execute(
      asUser(ana),
      `update public.tasks set status = 'completed', completed_at = now() - interval '1 year'
       where id = ${lit(task.id)}`,
    );
    expect(errorCode(result)).toBe(PERMISSION_DENIED);
  });

  it("CA-19: Bia não consegue concluir nem reabrir tarefa da Ana; nada muda", async () => {
    const ana = await createUser();
    const bia = await createUser();
    const pending = await insertTask(ana, "Pendente da Ana");
    const done = await insertTask(ana, "Concluída da Ana");
    await setStatus(ana, done.id, "completed");
    const before = await tasksSeenBy(ana);

    const complete = await setStatus(bia, pending.id, "completed");
    const reopen = await setStatus(bia, done.id, "pending");
    const massUpdate = await query(
      asUser(bia),
      "update public.tasks set status = 'completed' returning id",
    );

    expect(complete).toEqual({ ok: true, rows: [] });
    expect(reopen).toEqual({ ok: true, rows: [] });
    expect(massUpdate).toEqual({ ok: true, rows: [] });
    expect(await tasksSeenBy(ana)).toEqual(before);
  });
});

describe("tasks: excluir (US-05)", () => {
  it("CA-20: a tarefa excluída deixa de existir e sai da lista", async () => {
    const ana = await createUser();
    const keep = await insertTask(ana, "Fica");
    const gone = await insertTask(ana, "Sai");

    const result = await removeTask(ana, gone.id);

    expect(result).toEqual({ ok: true, rows: [{ id: gone.id }] });
    expect((await tasksSeenBy(ana)).map((row) => row.id)).toEqual([keep.id]);
  });

  it("CA-21: Bia não consegue excluir tarefa da Ana; ela continua na lista da Ana", async () => {
    const ana = await createUser();
    const bia = await createUser();
    const task = await insertTask(ana, "Da Ana");

    const single = await removeTask(bia, task.id);
    const mass = await query(asUser(bia), "delete from public.tasks returning id");

    expect(single).toEqual({ ok: true, rows: [] });
    expect(mass).toEqual({ ok: true, rows: [] });
    expect((await tasksSeenBy(ana)).map((row) => row.id)).toEqual([task.id]);
  });

  it("RN-02: apagar a pessoa apaga as tarefas dela (cascade) sem erro de chave estrangeira", async () => {
    const ana = await createUser();
    await insertTask(ana, "Some junto");

    const result = await execute(owner, `delete from auth.users where id = ${lit(ana)}`);

    expect(result.ok).toBe(true);
    expect(await tasksSeenBy(ana)).toHaveLength(0);
  });
});
