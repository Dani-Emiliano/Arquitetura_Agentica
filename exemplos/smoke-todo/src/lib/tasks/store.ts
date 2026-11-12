import type { Task, TaskStatus } from "./types";

export type StoreError = { code?: string; message: string };

export type StoreResult<T> =
  | { data: T; error: null }
  | { data: null; error: StoreError };

export type TaskEventName =
  | "task_created"
  | "task_completed"
  | "task_reopened"
  | "task_deleted"
  | "task_create_rejected";

export type TaskEventProperties = {
  reason?: "title_invalid" | "limit_reached";
};

/**
 * Acesso a dados das tarefas do usuário autenticado. A implementação real
 * (supabase-store.ts) usa a sessão do usuário, então a RLS sempre se aplica.
 */
export type TaskStore = {
  /** Tarefas visíveis para o usuário (só as dele, pela RLS), mais recentes primeiro. */
  list(): Promise<StoreResult<Task[]>>;
  /** Insere só o título; dono, estado e datas vêm do banco (RN-02, RN-04). */
  insert(title: string): Promise<StoreResult<Task>>;
  /**
   * Muda o estado só se ele for diferente do pedido. Devolve a tarefa alterada,
   * ou `null` se nenhuma linha mudou (já estava no estado, não existe ou é de outra pessoa).
   */
  setStatusIfChanged(
    id: string,
    status: TaskStatus,
  ): Promise<StoreResult<Task | null>>;
  /** Tarefa do usuário pelo id; `null` se não existe ou é de outra pessoa (RLS). */
  findById(id: string): Promise<StoreResult<Task | null>>;
  /**
   * Exclui a tarefa em definitivo (RN-09). Devolve `false` se nenhuma linha foi
   * excluída (não existe ou é de outra pessoa).
   */
  remove(id: string): Promise<StoreResult<boolean>>;
  /** Evento de docs/03-dados.md, seção 3. Sem dado pessoal nem título. */
  recordEvent(
    name: TaskEventName,
    properties?: TaskEventProperties,
  ): Promise<StoreResult<null>>;
};
