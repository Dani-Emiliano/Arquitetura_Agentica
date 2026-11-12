import { describe, expect, it } from "vitest";
import { createTask, deleteTask, listTasks, setTaskStatus } from "./service";
import { createFakeTaskStore, makeTask, TASK_LIMIT } from "./test-helpers";

describe("createTask (US-02)", () => {
  it("salva o título sem espaços nas pontas, como pendente (CA-07)", async () => {
    const store = createFakeTaskStore();
    const result = await createTask(store, "  Comprar pão  ");

    expect(result).toMatchObject({
      ok: true,
      task: { title: "Comprar pão", status: "pending", completedAt: null },
    });
    expect(store.tasks).toHaveLength(1);
    expect(store.events).toEqual([{ name: "task_created" }]);
  });

  it.each(["", "    "])("recusa título vazio ou só com espaços: %j (CA-08)", async (title) => {
    const store = createFakeTaskStore();
    await expect(createTask(store, title)).resolves.toEqual({
      ok: false,
      error: "title_required",
    });
    expect(store.tasks).toHaveLength(0);
    expect(store.events).toEqual([
      { name: "task_create_rejected", properties: { reason: "title_invalid" } },
    ]);
  });

  it("salva título de 120 caracteres e recusa o de 121 (CA-09)", async () => {
    const store = createFakeTaskStore();
    await expect(createTask(store, "a".repeat(120))).resolves.toMatchObject({ ok: true });
    await expect(createTask(store, "a".repeat(121))).resolves.toEqual({
      ok: false,
      error: "title_too_long",
    });
    expect(store.tasks).toHaveLength(1);
  });

  it("recusa a 201ª tarefa e mantém 200 (CA-10)", async () => {
    const store = createFakeTaskStore(
      Array.from({ length: TASK_LIMIT }, () => makeTask()),
    );
    await expect(createTask(store, "Mais uma")).resolves.toEqual({
      ok: false,
      error: "limit_reached",
    });
    expect(store.tasks).toHaveLength(TASK_LIMIT);
    expect(store.events).toEqual([
      { name: "task_create_rejected", properties: { reason: "limit_reached" } },
    ]);
  });

  it("devolve erro genérico quando o banco falha ou a rede cai", async () => {
    const failing = createFakeTaskStore();
    failing.insert = async () => ({
      data: null,
      error: { code: "42501", message: "permission denied" },
    });
    await expect(createTask(failing, "Tarefa")).resolves.toEqual({
      ok: false,
      error: "generic",
    });
    expect(failing.events).toEqual([]);

    const offline = createFakeTaskStore();
    offline.insert = async () => {
      throw new Error("fetch failed");
    };
    await expect(createTask(offline, "Tarefa")).resolves.toEqual({
      ok: false,
      error: "generic",
    });
  });

  it("não falha a criação quando o tracking falha", async () => {
    const store = createFakeTaskStore();
    store.recordEvent = async () => {
      throw new Error("fetch failed");
    };
    await expect(createTask(store, "Tarefa")).resolves.toMatchObject({ ok: true });
  });
});

describe("listTasks (US-03)", () => {
  it("devolve as tarefas da mais recente para a mais antiga, com título e estado (CA-11)", async () => {
    const oldest = makeTask({ title: "Ligar para o banco", createdAt: "2026-11-10T08:00:00.000Z" });
    const middle = makeTask({
      title: "Pagar conta",
      status: "completed",
      createdAt: "2026-11-11T08:00:00.000Z",
    });
    const newest = makeTask({ title: "Comprar pão", createdAt: "2026-11-12T08:00:00.000Z" });
    const store = createFakeTaskStore([middle, oldest, newest]);

    const result = await listTasks(store);

    expect(result).toEqual({ ok: true, tasks: [newest, middle, oldest] });
    expect(result.ok && result.tasks.map((task) => [task.title, task.status])).toEqual([
      ["Comprar pão", "pending"],
      ["Pagar conta", "completed"],
      ["Ligar para o banco", "pending"],
    ]);
  });

  it("devolve lista vazia para quem não tem tarefas (CA-12)", async () => {
    await expect(listTasks(createFakeTaskStore())).resolves.toEqual({
      ok: true,
      tasks: [],
    });
  });

  it("falha sem lista parcial quando a busca dá erro ou a rede cai (CA-14)", async () => {
    const failing = createFakeTaskStore([makeTask()]);
    failing.list = async () => ({ data: null, error: { message: "timeout" } });
    await expect(listTasks(failing)).resolves.toEqual({ ok: false });

    const offline = createFakeTaskStore([makeTask()]);
    offline.list = async () => {
      throw new Error("fetch failed");
    };
    await expect(listTasks(offline)).resolves.toEqual({ ok: false });
  });
});

describe("setTaskStatus (US-04)", () => {
  it("conclui tarefa pendente e registra a data de conclusão (CA-16)", async () => {
    const task = makeTask();
    const store = createFakeTaskStore([task]);

    const result = await setTaskStatus(store, task.id, "completed");

    expect(result).toMatchObject({ ok: true, task: { id: task.id, status: "completed" } });
    expect(result.ok && result.task.completedAt).toEqual(expect.any(String));
    expect(store.events).toEqual([{ name: "task_completed" }]);
  });

  it("reabre tarefa concluída e limpa a data de conclusão (CA-17)", async () => {
    const task = makeTask({ status: "completed" });
    const store = createFakeTaskStore([task]);

    await expect(setTaskStatus(store, task.id, "pending")).resolves.toMatchObject({
      ok: true,
      task: { status: "pending", completedAt: null },
    });
    expect(store.events).toEqual([{ name: "task_reopened" }]);
  });

  it("concluir de novo não gera erro, mantém estado e data, e não dispara evento (CA-18)", async () => {
    const task = makeTask({ status: "completed", completedAt: "2026-11-01T12:00:00.000Z" });
    const store = createFakeTaskStore([task]);

    await expect(setTaskStatus(store, task.id, "completed")).resolves.toEqual({
      ok: true,
      task,
    });
    expect(store.tasks[0]).toEqual(task);
    expect(store.events).toEqual([]);
  });

  it("falha sem alterar nada quando a tarefa não é acessível para quem pede (CA-19)", async () => {
    // A RLS esconde a tarefa de A: para B, o banco se comporta como se ela não existisse.
    const storeOfB = createFakeTaskStore([]);
    const taskOfA = makeTask();

    await expect(setTaskStatus(storeOfB, taskOfA.id, "completed")).resolves.toEqual({
      ok: false,
    });
    expect(storeOfB.events).toEqual([]);
  });

  it("recusa id ou estado inválidos sem consultar o banco", async () => {
    const task = makeTask();
    const store = createFakeTaskStore([task]);
    await expect(setTaskStatus(store, "nao-e-uuid", "completed")).resolves.toEqual({ ok: false });
    await expect(setTaskStatus(store, task.id, "archived")).resolves.toEqual({ ok: false });
    expect(store.tasks[0]).toEqual(task);
  });

  it("falha quando o banco dá erro ou a rede cai", async () => {
    const task = makeTask();
    const failing = createFakeTaskStore([task]);
    failing.setStatusIfChanged = async () => ({ data: null, error: { message: "timeout" } });
    await expect(setTaskStatus(failing, task.id, "completed")).resolves.toEqual({ ok: false });

    const offline = createFakeTaskStore([task]);
    offline.setStatusIfChanged = async () => {
      throw new Error("fetch failed");
    };
    await expect(setTaskStatus(offline, task.id, "completed")).resolves.toEqual({ ok: false });
  });
});

describe("deleteTask (US-05)", () => {
  it("exclui a tarefa, que deixa de aparecer na lista (CA-20)", async () => {
    const kept = makeTask();
    const task = makeTask();
    const store = createFakeTaskStore([kept, task]);

    await expect(deleteTask(store, task.id)).resolves.toEqual({ ok: true });

    await expect(listTasks(store)).resolves.toEqual({ ok: true, tasks: [kept] });
    expect(store.events).toEqual([{ name: "task_deleted" }]);
  });

  it("falha sem excluir nada quando a tarefa não é acessível para quem pede (CA-21)", async () => {
    // A RLS esconde a tarefa de A: para B, o banco se comporta como se ela não existisse.
    const taskOfA = makeTask();
    const storeOfA = createFakeTaskStore([taskOfA]);
    const storeOfB = createFakeTaskStore([makeTask()]);

    await expect(deleteTask(storeOfB, taskOfA.id)).resolves.toEqual({ ok: false });

    expect(storeOfB.tasks).toHaveLength(1);
    expect(storeOfB.events).toEqual([]);
    expect(storeOfA.tasks).toEqual([taskOfA]);
  });

  it("recusa id inválido sem consultar o banco", async () => {
    const task = makeTask();
    const store = createFakeTaskStore([task]);
    await expect(deleteTask(store, "nao-e-uuid")).resolves.toEqual({ ok: false });
    await expect(deleteTask(store, undefined)).resolves.toEqual({ ok: false });
    expect(store.tasks).toEqual([task]);
  });

  it("falha e mantém a tarefa quando o banco dá erro ou a rede cai", async () => {
    const task = makeTask();
    const failing = createFakeTaskStore([task]);
    failing.remove = async () => ({ data: null, error: { message: "timeout" } });
    await expect(deleteTask(failing, task.id)).resolves.toEqual({ ok: false });
    expect(failing.tasks).toEqual([task]);
    expect(failing.events).toEqual([]);

    const offline = createFakeTaskStore([task]);
    offline.remove = async () => {
      throw new Error("fetch failed");
    };
    await expect(deleteTask(offline, task.id)).resolves.toEqual({ ok: false });
  });
});
