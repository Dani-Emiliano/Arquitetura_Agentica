import { describe, expect, it } from "vitest";
import {
  boardReducer,
  deriveListView,
  initialBoardState,
  taskInDeleteDialog,
  type BoardState,
} from "./board-state";
import { makeTask } from "./test-helpers";

function ready(tasks = [makeTask(), makeTask()]): BoardState {
  return boardReducer(initialBoardState, { type: "load_succeeded", tasks });
}

describe("estado da lista (US-03)", () => {
  it("começa carregando", () => {
    expect(deriveListView(initialBoardState)).toBe("loading");
  });

  it("mostra o estado vazio quando não há tarefas (CA-12)", () => {
    expect(deriveListView(ready([]))).toBe("empty");
  });

  it("mostra a lista na ordem recebida (CA-11)", () => {
    const tasks = [makeTask(), makeTask(), makeTask()];
    const state = ready(tasks);
    expect(deriveListView(state)).toBe("list");
    expect(state.tasks).toEqual(tasks);
  });

  it("em falha mostra erro e nenhuma tarefa, mesmo que houvesse lista antes (CA-14)", () => {
    const state = boardReducer(ready(), { type: "load_failed" });
    expect(deriveListView(state)).toBe("error");
    expect(state.tasks).toEqual([]);
  });

  it("tentar novamente volta a carregar sem lista parcial e depois mostra a lista (CA-14)", () => {
    const failed = boardReducer(initialBoardState, { type: "load_failed" });
    const retrying = boardReducer(failed, { type: "load_started" });
    expect(deriveListView(retrying)).toBe("retrying");
    expect(retrying.tasks).toEqual([]);

    const tasks = [makeTask()];
    const loaded = boardReducer(retrying, { type: "load_succeeded", tasks });
    expect(deriveListView(loaded)).toBe("list");

    const failedAgain = boardReducer(retrying, { type: "load_failed" });
    expect(deriveListView(failedAgain)).toBe("error");
  });
});

describe("tarefa criada (US-02)", () => {
  it("entra no topo da lista", () => {
    const state = ready();
    const created = makeTask({ title: "Nova" });
    const next = boardReducer(state, { type: "task_created", task: created });
    expect(next.tasks[0]).toEqual(created);
    expect(next.tasks).toHaveLength(state.tasks.length + 1);
  });

  it("tira o estado vazio ao criar a primeira", () => {
    const next = boardReducer(ready([]), { type: "task_created", task: makeTask() });
    expect(deriveListView(next)).toBe("list");
  });

  it("não duplica nem altera a lista enquanto ela não está carregada", () => {
    const state = ready();
    const existing = state.tasks[0]!;
    expect(
      boardReducer(state, { type: "task_created", task: existing }).tasks,
    ).toHaveLength(state.tasks.length);

    const failed = boardReducer(initialBoardState, { type: "load_failed" });
    expect(boardReducer(failed, { type: "task_created", task: makeTask() })).toBe(failed);
  });
});

describe("concluir e reabrir (US-04)", () => {
  it("não muda o estado da tarefa antes da resposta, só a marca como ocupada", () => {
    const state = ready();
    const task = state.tasks[0]!;
    const next = boardReducer(state, { type: "task_update_started", id: task.id });
    expect(next.tasks).toEqual(state.tasks);
    expect(next.busyIds).toEqual([task.id]);
  });

  it("aplica a tarefa devolvida pelo servidor e libera o controle (CA-16, CA-17)", () => {
    const state = ready();
    const task = state.tasks[0]!;
    const started = boardReducer(state, { type: "task_update_started", id: task.id });
    const completed = { ...task, status: "completed" as const, completedAt: "2026-11-12T12:00:00.000Z" };
    const next = boardReducer(started, { type: "task_updated", task: completed });
    expect(next.tasks[0]).toEqual(completed);
    expect(next.tasks[1]).toEqual(state.tasks[1]);
    expect(next.busyIds).toEqual([]);
  });

  it("em falha mantém o estado anterior e mostra erro junto à tarefa (CA-19)", () => {
    const state = ready();
    const task = state.tasks[0]!;
    const started = boardReducer(state, { type: "task_update_started", id: task.id });
    const next = boardReducer(started, { type: "task_update_failed", id: task.id });
    expect(next.tasks).toEqual(state.tasks);
    expect(next.busyIds).toEqual([]);
    expect(next.taskErrors).toEqual({ [task.id]: "update" });
  });

  it("limpa o erro da tarefa ao tentar de novo", () => {
    const state = ready();
    const task = state.tasks[0]!;
    const failed = boardReducer(state, { type: "task_update_failed", id: task.id });
    const retried = boardReducer(failed, { type: "task_update_started", id: task.id });
    expect(retried.taskErrors).toEqual({});
  });
});

describe("excluir (US-05)", () => {
  it("pedir a exclusão só abre a confirmação, sem excluir nada (RN-09)", () => {
    const state = ready();
    const task = state.tasks[0]!;
    const next = boardReducer(state, { type: "delete_requested", id: task.id });
    expect(next.tasks).toEqual(state.tasks);
    expect(next.deleteDialog).toEqual({ taskId: task.id, status: "confirming" });
    expect(taskInDeleteDialog(next)).toEqual(task);
  });

  it("cancelar na confirmação fecha o diálogo e mantém a tarefa (CA-22)", () => {
    const state = ready();
    const task = state.tasks[0]!;
    const asked = boardReducer(state, { type: "delete_requested", id: task.id });
    const next = boardReducer(asked, { type: "delete_cancelled" });
    expect(next.tasks).toEqual(state.tasks);
    expect(next.deleteDialog).toBeNull();
    expect(next.taskErrors).toEqual({});
  });

  it("confirmar não tira a tarefa da lista antes da resposta do servidor", () => {
    const state = ready();
    const task = state.tasks[0]!;
    const asked = boardReducer(state, { type: "delete_requested", id: task.id });
    const next = boardReducer(asked, { type: "delete_started" });
    expect(next.tasks).toEqual(state.tasks);
    expect(next.deleteDialog).toEqual({ taskId: task.id, status: "deleting" });
    // Com a exclusão em andamento, cancelar não tem efeito.
    expect(boardReducer(next, { type: "delete_cancelled" })).toBe(next);
  });

  it("em sucesso a tarefa sai da lista e o diálogo fecha (CA-20)", () => {
    const state = ready();
    const [first, second] = state.tasks;
    const asked = boardReducer(state, { type: "delete_requested", id: first!.id });
    const started = boardReducer(asked, { type: "delete_started" });
    const next = boardReducer(started, { type: "task_deleted", id: first!.id });
    expect(next.tasks).toEqual([second]);
    expect(next.deleteDialog).toBeNull();
  });

  it("ao excluir a última tarefa volta ao estado vazio", () => {
    const task = makeTask();
    const state = ready([task]);
    const next = boardReducer(state, { type: "task_deleted", id: task.id });
    expect(deriveListView(next)).toBe("empty");
  });

  it("em falha o diálogo fecha, a tarefa fica e o erro aparece junto a ela (CA-21)", () => {
    const state = ready();
    const task = state.tasks[0]!;
    const asked = boardReducer(state, { type: "delete_requested", id: task.id });
    const started = boardReducer(asked, { type: "delete_started" });
    const next = boardReducer(started, { type: "task_delete_failed", id: task.id });
    expect(next.tasks).toEqual(state.tasks);
    expect(next.deleteDialog).toBeNull();
    expect(next.taskErrors).toEqual({ [task.id]: "delete" });
  });

  it("ignora pedido para tarefa que não está na lista ou com diálogo já aberto", () => {
    const state = ready();
    expect(
      boardReducer(state, {
        type: "delete_requested",
        id: "00000000-0000-4000-8000-999999999999",
      }),
    ).toBe(state);
    const asked = boardReducer(state, { type: "delete_requested", id: state.tasks[0]!.id });
    expect(boardReducer(asked, { type: "delete_requested", id: state.tasks[1]!.id })).toBe(asked);
  });
});
