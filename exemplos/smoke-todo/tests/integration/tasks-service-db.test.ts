import { afterAll, describe, expect, it } from "vitest";
import {
  boardReducer,
  deriveListView,
  initialBoardState,
} from "@/lib/tasks/board-state";
import {
  createTask,
  deleteTask,
  listTasks,
  setTaskStatus,
} from "@/lib/tasks/service";
import {
  anon,
  asUser,
  cleanupUsers,
  createUser,
  eventsOf,
  seedTasks,
  sleep,
  tasksSeenBy,
} from "./helpers/db";
import { createPsqlTaskStore } from "./helpers/psql-task-store";

/**
 * Integração: as regras de `src/lib/tasks/service.ts` (as mesmas chamadas pelas Server
 * Actions) rodando contra o Postgres local com as migrations aplicadas e RLS ativa.
 * Um teste por critério de aceite de US-02 a US-05.
 */

afterAll(cleanupUsers);

async function newPerson() {
  const id = await createUser();
  return { id, store: createPsqlTaskStore(asUser(id)) };
}

async function mustCreate(store: ReturnType<typeof createPsqlTaskStore>, title: string) {
  const result = await createTask(store, title);
  if (!result.ok) throw new Error(`criação falhou: ${result.error}`);
  return result.task;
}

describe("US-02 criar tarefa (serviço + banco)", () => {
  it("CA-07: '  Comprar pão  ' é salva como 'Comprar pão', pendente e vinculada à pessoa", async () => {
    const ana = await newPerson();

    const result = await createTask(ana.store, "  Comprar pão  ");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.task.title).toBe("Comprar pão");
      expect(result.task.status).toBe("pending");
      expect(result.task.completedAt).toBeNull();
    }
    const saved = await tasksSeenBy(ana.id);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      title: "Comprar pão",
      status: "pending",
      completed_at: null,
      user_id: ana.id,
    });
    expect(await eventsOf(ana.id)).toEqual([
      { name: "task_created", properties: {}, user_id: ana.id },
    ]);
  });

  it("CA-08: título vazio ou só com espaços é recusado como título obrigatório e nada é salvo", async () => {
    const ana = await newPerson();

    for (const title of ["", "   ", "\t\n "]) {
      expect(await createTask(ana.store, title)).toEqual({
        ok: false,
        error: "title_required",
      });
    }

    expect(await tasksSeenBy(ana.id)).toHaveLength(0);
    const events = await eventsOf(ana.id);
    expect(events).toHaveLength(3);
    expect(events.every((event) => event.name === "task_create_rejected")).toBe(true);
    expect(events.every((event) => event.properties.reason === "title_invalid")).toBe(true);
  });

  it("CA-09: título de 120 caracteres é salvo; de 121 é recusado por tamanho", async () => {
    const ana = await newPerson();

    const below = await createTask(ana.store, "a".repeat(119));
    const exact = await createTask(ana.store, "b".repeat(120));
    const above = await createTask(ana.store, "c".repeat(121));

    expect(below.ok).toBe(true);
    expect(exact.ok).toBe(true);
    expect(above).toEqual({ ok: false, error: "title_too_long" });
    const saved = await tasksSeenBy(ana.id);
    expect(saved.map((row) => row.title.length).sort()).toEqual([119, 120]);
  });

  it("CA-10: com 200 tarefas, criar mais uma é recusado com o erro de limite e continuam 200", async () => {
    const ana = await newPerson();
    await seedTasks(ana.id, 199);

    // No limite: a 200ª ainda entra.
    expect((await createTask(ana.store, "Tarefa 200")).ok).toBe(true);
    expect(await tasksSeenBy(ana.id)).toHaveLength(200);

    const result = await createTask(ana.store, "Tarefa 201");

    expect(result).toEqual({ ok: false, error: "limit_reached" });
    expect(await tasksSeenBy(ana.id)).toHaveLength(200);
    const rejected = (await eventsOf(ana.id)).filter(
      (event) => event.name === "task_create_rejected",
    );
    expect(rejected).toEqual([
      { name: "task_create_rejected", properties: { reason: "limit_reached" }, user_id: ana.id },
    ]);
  });
});

describe("US-03 listar tarefas (serviço + banco)", () => {
  it("CA-11: três tarefas criadas em momentos distintos vêm da mais recente para a mais antiga, com título e estado", async () => {
    const ana = await newPerson();
    await mustCreate(ana.store, "Ligar para o banco");
    await sleep(15);
    const middle = await mustCreate(ana.store, "Pagar conta");
    await sleep(15);
    await mustCreate(ana.store, "Comprar pão");
    await setTaskStatus(ana.store, middle.id, "completed");

    const result = await listTasks(ana.store);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tasks.map((task) => [task.title, task.status])).toEqual([
        ["Comprar pão", "pending"],
        ["Pagar conta", "completed"],
        ["Ligar para o banco", "pending"],
      ]);
    }
  });

  it("CA-12: pessoa sem tarefas recebe lista vazia e a tela cai no estado vazio", async () => {
    const ana = await newPerson();

    const result = await listTasks(ana.store);

    expect(result).toEqual({ ok: true, tasks: [] });
    const state = boardReducer(initialBoardState, { type: "load_succeeded", tasks: [] });
    expect(deriveListView(state)).toBe("empty");
  });

  it("CA-13: Ana (2 tarefas) recebe só as 2 dela; Bia (1 tarefa) recebe só a dela", async () => {
    const ana = await newPerson();
    const bia = await newPerson();
    await mustCreate(ana.store, "Ana 1");
    await mustCreate(ana.store, "Ana 2");
    await mustCreate(bia.store, "Bia 1");

    const anaList = await listTasks(ana.store);
    const biaList = await listTasks(bia.store);

    expect(anaList.ok && anaList.tasks.map((task) => task.title).sort()).toEqual([
      "Ana 1",
      "Ana 2",
    ]);
    expect(biaList.ok && biaList.tasks.map((task) => task.title)).toEqual(["Bia 1"]);
  });

  it("CA-14: quando a busca falha, o serviço não devolve lista e a tela vai para o estado de erro sem itens", async () => {
    const ana = await newPerson();
    await mustCreate(ana.store, "Existe, mas a busca vai falhar");
    // Banco inacessível: porta sem servidor.
    const broken = createPsqlTaskStore(
      asUser(ana.id),
      "postgres://smoke:smoke@127.0.0.1:1/smoke_todo",
    );

    const result = await listTasks(broken);

    expect(result).toEqual({ ok: false });
    const loaded = boardReducer(initialBoardState, {
      type: "load_succeeded",
      tasks: (await listTasks(ana.store).then((list) => (list.ok ? list.tasks : []))),
    });
    const failed = boardReducer(
      boardReducer(loaded, { type: "load_started" }),
      { type: "load_failed" },
    );
    expect(deriveListView(failed)).toBe("error");
    expect(failed.tasks).toEqual([]);
  });

  it("CA-15: acesso sem autenticação não recebe nenhuma tarefa", async () => {
    const ana = await newPerson();
    await mustCreate(ana.store, "Privada");

    const visitor = await listTasks(createPsqlTaskStore(anon));
    const noIdentity = await listTasks(createPsqlTaskStore(asUser(null)));

    expect(visitor).toEqual({ ok: false });
    expect(noIdentity).toEqual({ ok: true, tasks: [] });
  });
});

describe("US-04 concluir e reabrir (serviço + banco)", () => {
  it("CA-16: concluir tarefa pendente passa a concluída com data e hora registradas", async () => {
    const ana = await newPerson();
    const task = await mustCreate(ana.store, "Concluir");

    const result = await setTaskStatus(ana.store, task.id, "completed");

    expect(result.ok && result.task.status).toBe("completed");
    const [saved] = await tasksSeenBy(ana.id);
    expect(saved?.status).toBe("completed");
    expect(saved?.completed_at).not.toBeNull();
    expect((await eventsOf(ana.id)).map((event) => event.name)).toEqual([
      "task_created",
      "task_completed",
    ]);
  });

  it("CA-17: reabrir tarefa concluída volta a pendente com a data de conclusão vazia", async () => {
    const ana = await newPerson();
    const task = await mustCreate(ana.store, "Reabrir");
    await setTaskStatus(ana.store, task.id, "completed");

    const result = await setTaskStatus(ana.store, task.id, "pending");

    expect(result.ok && result.task).toMatchObject({ status: "pending", completedAt: null });
    const [saved] = await tasksSeenBy(ana.id);
    expect(saved).toMatchObject({ status: "pending", completed_at: null });
    expect((await eventsOf(ana.id)).map((event) => event.name)).toEqual([
      "task_created",
      "task_completed",
      "task_reopened",
    ]);
  });

  it("CA-18: concluir tarefa já concluída não dá erro, mantém o estado e a data, sem novo evento", async () => {
    const ana = await newPerson();
    const task = await mustCreate(ana.store, "Repetir");
    await setTaskStatus(ana.store, task.id, "completed");
    const [first] = await tasksSeenBy(ana.id);
    await sleep(15);

    const again = await setTaskStatus(ana.store, task.id, "completed");

    expect(again.ok && again.task.status).toBe("completed");
    const [second] = await tasksSeenBy(ana.id);
    expect(second?.status).toBe("completed");
    expect(second?.completed_at).toBe(first?.completed_at);
    expect(
      (await eventsOf(ana.id)).filter((event) => event.name === "task_completed"),
    ).toHaveLength(1);
  });

  it("CA-19: Bia tenta concluir tarefa da Ana; a operação falha e a tarefa da Ana fica como estava", async () => {
    const ana = await newPerson();
    const bia = await newPerson();
    const task = await mustCreate(ana.store, "Da Ana");
    const before = await tasksSeenBy(ana.id);

    const result = await setTaskStatus(bia.store, task.id, "completed");

    expect(result).toEqual({ ok: false });
    expect(await tasksSeenBy(ana.id)).toEqual(before);
    expect(await eventsOf(bia.id)).toEqual([]);
  });

  it("CA-19: Bia também não reabre tarefa concluída da Ana", async () => {
    const ana = await newPerson();
    const bia = await newPerson();
    const task = await mustCreate(ana.store, "Concluída da Ana");
    await setTaskStatus(ana.store, task.id, "completed");
    const before = await tasksSeenBy(ana.id);

    const result = await setTaskStatus(bia.store, task.id, "pending");

    expect(result).toEqual({ ok: false });
    expect(await tasksSeenBy(ana.id)).toEqual(before);
  });
});

describe("US-05 excluir tarefa (serviço + banco)", () => {
  it("CA-20: a tarefa excluída deixa de existir e não aparece mais na lista", async () => {
    const ana = await newPerson();
    const keep = await mustCreate(ana.store, "Fica");
    const gone = await mustCreate(ana.store, "Sai");

    const result = await deleteTask(ana.store, gone.id);

    expect(result).toEqual({ ok: true });
    const list = await listTasks(ana.store);
    expect(list.ok && list.tasks.map((task) => task.id)).toEqual([keep.id]);
    expect((await eventsOf(ana.id)).map((event) => event.name)).toContain("task_deleted");
    // Exclusão é definitiva (RN-09): repetir falha, não há o que excluir.
    expect(await deleteTask(ana.store, gone.id)).toEqual({ ok: false });
  });

  it("CA-21: Bia tenta excluir tarefa da Ana; nada é excluído e ela continua na lista da Ana", async () => {
    const ana = await newPerson();
    const bia = await newPerson();
    const task = await mustCreate(ana.store, "Da Ana");

    const result = await deleteTask(bia.store, task.id);

    expect(result).toEqual({ ok: false });
    const list = await listTasks(ana.store);
    expect(list.ok && list.tasks.map((item) => item.id)).toEqual([task.id]);
    expect(await eventsOf(bia.id)).toEqual([]);
  });
});
