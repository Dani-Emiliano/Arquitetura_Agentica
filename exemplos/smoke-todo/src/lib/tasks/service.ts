import { validateTaskTitle } from "@/lib/validation/task";
import type {
  StoreError,
  TaskEventName,
  TaskEventProperties,
  TaskStore,
} from "./store";
import type { Task, TaskStatus } from "./types";

export type CreateTaskError =
  | "title_required"
  | "title_too_long"
  | "limit_reached"
  | "generic";

export type CreateTaskResult =
  | { ok: true; task: Task }
  | { ok: false; error: CreateTaskError };

/** Erro levantado pelo trigger do banco ao passar de 200 tarefas (RN-07). */
function isLimitError(error: StoreError): boolean {
  return error.message.includes("limite_tarefas_excedido");
}

/** O tracking nunca derruba a operação principal. */
async function track(
  store: TaskStore,
  name: TaskEventName,
  properties?: TaskEventProperties,
): Promise<void> {
  try {
    const { error } = await store.recordEvent(name, properties);
    if (error) console.error(`Falha ao registrar o evento ${name}:`, error.message);
  } catch (error) {
    console.error(`Falha ao registrar o evento ${name}:`, error);
  }
}

export type ListTasksResult = { ok: true; tasks: Task[] } | { ok: false };

/** RN-06: da tarefa criada mais recentemente para a mais antiga. */
export function sortNewestFirst(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const byDate = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    return byDate !== 0 ? byDate : b.id.localeCompare(a.id);
  });
}

/** US-03: lista as tarefas do usuário (CA-11 a CA-15). Em falha não devolve lista parcial. */
export async function listTasks(store: TaskStore): Promise<ListTasksResult> {
  try {
    const { data, error } = await store.list();
    if (error) return { ok: false };
    return { ok: true, tasks: sortNewestFirst(data) };
  } catch {
    return { ok: false };
  }
}

/** US-02: cria tarefa (CA-07 a CA-10). RN-01 validada aqui; RN-07 vem do banco. */
export async function createTask(
  store: TaskStore,
  rawTitle: unknown,
): Promise<CreateTaskResult> {
  const validation = validateTaskTitle(rawTitle);
  if (!validation.ok) {
    await track(store, "task_create_rejected", { reason: "title_invalid" });
    return { ok: false, error: validation.reason };
  }

  try {
    const { data, error } = await store.insert(validation.title);
    if (error) {
      if (isLimitError(error)) {
        await track(store, "task_create_rejected", { reason: "limit_reached" });
        return { ok: false, error: "limit_reached" };
      }
      return { ok: false, error: "generic" };
    }
    await track(store, "task_created");
    return { ok: true, task: data };
  } catch {
    return { ok: false, error: "generic" };
  }
}

export type SetTaskStatusResult = { ok: true; task: Task } | { ok: false };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isTaskId(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function isTaskStatus(value: unknown): value is TaskStatus {
  return value === "pending" || value === "completed";
}

/**
 * US-04: conclui ou reabre (CA-16 a CA-19). Repetir a operação não gera erro (RN-05)
 * e não dispara evento. Tarefa inexistente ou de outra pessoa não é alterada.
 */
export async function setTaskStatus(
  store: TaskStore,
  rawId: unknown,
  rawStatus: unknown,
): Promise<SetTaskStatusResult> {
  if (!isTaskId(rawId) || !isTaskStatus(rawStatus)) return { ok: false };

  try {
    const changed = await store.setStatusIfChanged(rawId, rawStatus);
    if (changed.error) return { ok: false };
    if (changed.data) {
      await track(
        store,
        rawStatus === "completed" ? "task_completed" : "task_reopened",
      );
      return { ok: true, task: changed.data };
    }

    // Nada mudou: ou já estava no estado pedido (idempotente) ou não é acessível.
    const current = await store.findById(rawId);
    if (current.error || !current.data || current.data.status !== rawStatus) {
      return { ok: false };
    }
    return { ok: true, task: current.data };
  } catch {
    return { ok: false };
  }
}

export type DeleteTaskResult = { ok: true } | { ok: false };

/**
 * US-05: exclui em definitivo (RN-09; CA-20, CA-21). Tarefa inexistente ou de outra
 * pessoa não é excluída e a operação falha.
 */
export async function deleteTask(
  store: TaskStore,
  rawId: unknown,
): Promise<DeleteTaskResult> {
  if (!isTaskId(rawId)) return { ok: false };

  try {
    const removed = await store.remove(rawId);
    if (removed.error || !removed.data) return { ok: false };
    await track(store, "task_deleted");
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
