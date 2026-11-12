import type { StoreResult, TaskEventName, TaskEventProperties, TaskStore } from "./store";
import type { Task, TaskStatus } from "./types";

export const TASK_LIMIT = 200;

export type RecordedEvent = {
  name: TaskEventName;
  properties?: TaskEventProperties;
};

export type FakeTaskStore = TaskStore & {
  tasks: Task[];
  events: RecordedEvent[];
};

let sequence = 0;

export function makeTask(overrides: Partial<Task> = {}): Task {
  sequence += 1;
  const status: TaskStatus = overrides.status ?? "pending";
  return {
    id: `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    title: `Tarefa ${sequence}`,
    status,
    completedAt: status === "completed" ? "2026-11-12T10:00:00.000Z" : null,
    createdAt: new Date(Date.UTC(2026, 10, 12, 9, 0, sequence)).toISOString(),
    ...overrides,
  };
}

function ok<T>(data: T): StoreResult<T> {
  return { data, error: null };
}

/**
 * Substituto em memória do banco para testes de unidade. Imita o que o trigger
 * garante (nasce pendente, limite de 200); a RLS é testada no banco, não aqui.
 */
export function createFakeTaskStore(initial: Task[] = []): FakeTaskStore {
  const store: FakeTaskStore = {
    tasks: [...initial],
    events: [],

    async list() {
      return ok([...store.tasks]);
    },

    async insert(title) {
      if (store.tasks.length >= TASK_LIMIT) {
        return {
          data: null,
          error: { code: "P0001", message: "limite_tarefas_excedido" },
        };
      }
      const task = makeTask({ title, status: "pending", completedAt: null });
      store.tasks.push(task);
      return ok(task);
    },

    async setStatusIfChanged(id, status) {
      const index = store.tasks.findIndex((task) => task.id === id);
      const current = store.tasks[index];
      if (!current || current.status === status) return ok(null);
      const updated: Task = {
        ...current,
        status,
        completedAt: status === "completed" ? new Date().toISOString() : null,
      };
      store.tasks[index] = updated;
      return ok(updated);
    },

    async findById(id) {
      return ok(store.tasks.find((task) => task.id === id) ?? null);
    },

    async remove(id) {
      const index = store.tasks.findIndex((task) => task.id === id);
      if (index === -1) return ok(false);
      store.tasks.splice(index, 1);
      return ok(true);
    },

    async recordEvent(name, properties) {
      store.events.push(properties ? { name, properties } : { name });
      return ok(null);
    },
  };
  return store;
}
