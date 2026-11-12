import type { Task } from "./types";

/** Estado da tela "Minhas tarefas" (T3). Lógica pura, testável sem navegador. */
export type BoardState = {
  /** `retrying` = recarregando depois de um erro (o botão segue na tela com o foco). */
  status: "loading" | "retrying" | "error" | "ready";
  tasks: Task[];
  /** Tarefas com operação em andamento (controles ficam desabilitados). */
  busyIds: string[];
  /** Erro de ação mostrado junto à tarefa. */
  taskErrors: Record<string, TaskActionError>;
  /** Diálogo "Excluir tarefa?" (C1): aberto para uma tarefa, ou `null`. */
  deleteDialog: DeleteDialogState | null;
};

export type TaskActionError = "update" | "delete";

export type DeleteDialogState = {
  taskId: string;
  /** `confirming` = esperando a escolha; `deleting` = exclusão em andamento. */
  status: "confirming" | "deleting";
};

export type BoardAction =
  | { type: "load_started" }
  | { type: "load_succeeded"; tasks: Task[] }
  | { type: "load_failed" }
  | { type: "task_created"; task: Task }
  | { type: "task_update_started"; id: string }
  | { type: "task_updated"; task: Task }
  | { type: "task_update_failed"; id: string }
  | { type: "delete_requested"; id: string }
  | { type: "delete_cancelled" }
  | { type: "delete_started" }
  | { type: "task_deleted"; id: string }
  | { type: "task_delete_failed"; id: string };

/** O que aparece no lugar da lista (docs/02-ux.md, seção 4, T3). */
export type ListView = "loading" | "retrying" | "error" | "empty" | "list";

export const initialBoardState: BoardState = {
  status: "loading",
  tasks: [],
  busyIds: [],
  taskErrors: {},
  deleteDialog: null,
};

const NO_TASK_FEEDBACK = { busyIds: [], taskErrors: {}, deleteDialog: null };

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}

export function boardReducer(state: BoardState, action: BoardAction): BoardState {
  switch (action.type) {
    case "load_started":
      // Nunca mostra lista antiga ou parcial enquanto recarrega (CA-14).
      return {
        ...NO_TASK_FEEDBACK,
        status: state.status === "error" ? "retrying" : "loading",
        tasks: [],
      };
    case "load_succeeded":
      return { ...NO_TASK_FEEDBACK, status: "ready", tasks: action.tasks };
    case "load_failed":
      return { ...NO_TASK_FEEDBACK, status: "error", tasks: [] };
    case "task_created":
      if (state.status !== "ready") return state;
      // A tarefa nova entra no topo (RN-06).
      return {
        ...state,
        tasks: [
          action.task,
          ...state.tasks.filter((task) => task.id !== action.task.id),
        ],
      };
    case "task_update_started":
      // Sem mudança otimista: o estado da tarefa só muda em `task_updated`.
      return {
        ...state,
        busyIds: [...state.busyIds.filter((id) => id !== action.id), action.id],
        taskErrors: withoutKey(state.taskErrors, action.id),
      };
    case "task_updated":
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.task.id ? action.task : task,
        ),
        busyIds: state.busyIds.filter((id) => id !== action.task.id),
      };
    case "task_update_failed":
      // Estado anterior mantido; só aparece o erro junto à tarefa.
      return {
        ...state,
        busyIds: state.busyIds.filter((id) => id !== action.id),
        taskErrors: { ...state.taskErrors, [action.id]: "update" },
      };
    case "delete_requested":
      // Pedir a exclusão só abre a confirmação (RN-09); nada é excluído aqui.
      if (state.deleteDialog || !state.tasks.some((task) => task.id === action.id)) {
        return state;
      }
      return {
        ...state,
        deleteDialog: { taskId: action.id, status: "confirming" },
        taskErrors: withoutKey(state.taskErrors, action.id),
      };
    case "delete_cancelled":
      // Cancelar mantém a tarefa (CA-22). Com a exclusão já enviada, não há como cancelar.
      if (state.deleteDialog?.status !== "confirming") return state;
      return { ...state, deleteDialog: null };
    case "delete_started":
      if (state.deleteDialog?.status !== "confirming") return state;
      return {
        ...state,
        deleteDialog: { ...state.deleteDialog, status: "deleting" },
      };
    case "task_deleted":
      // A tarefa só sai da lista depois da resposta do servidor (CA-20).
      return {
        ...state,
        tasks: state.tasks.filter((task) => task.id !== action.id),
        busyIds: state.busyIds.filter((id) => id !== action.id),
        taskErrors: withoutKey(state.taskErrors, action.id),
        deleteDialog: null,
      };
    case "task_delete_failed":
      // Diálogo fecha, tarefa mantida, erro junto à tarefa.
      return {
        ...state,
        deleteDialog: null,
        taskErrors: { ...state.taskErrors, [action.id]: "delete" },
      };
  }
}

export function deriveListView(state: BoardState): ListView {
  if (state.status !== "ready") return state.status;
  return state.tasks.length === 0 ? "empty" : "list";
}

/** Tarefa do diálogo de exclusão aberto, se houver. */
export function taskInDeleteDialog(state: BoardState): Task | null {
  const dialog = state.deleteDialog;
  if (!dialog) return null;
  return state.tasks.find((task) => task.id === dialog.taskId) ?? null;
}
