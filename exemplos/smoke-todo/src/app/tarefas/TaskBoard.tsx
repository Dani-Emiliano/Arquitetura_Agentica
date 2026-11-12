"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { messages } from "@/lib/messages";
import {
  boardReducer,
  deriveListView,
  initialBoardState,
  taskInDeleteDialog,
} from "@/lib/tasks/board-state";
import type { Task } from "@/lib/tasks/types";
import {
  deleteTaskAction,
  listTasksAction,
  setTaskStatusAction,
} from "./actions";
import { DeleteDialog } from "./DeleteDialog";
import { TaskForm } from "./TaskForm";
import { deleteButtonId, TaskList } from "./TaskList";

type Announcement = { id: number; text: string };

/** Busca a lista no servidor; qualquer falha vira `null` (estado de erro). */
async function fetchTasks(): Promise<Task[] | null> {
  try {
    const result = await listTasksAction();
    return result.ok ? result.tasks : null;
  } catch {
    return null;
  }
}

export function TaskBoard() {
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [state, dispatch] = useReducer(boardReducer, initialBoardState);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const view = deriveListView(state);
  const dialogTask = taskInDeleteDialog(state);
  const isDialogOpen = dialogTask !== null;
  /** Para onde o foco vai quando o diálogo de exclusão fechar. */
  const focusAfterDialog = useRef<(() => void) | null>(null);

  // Enquanto o diálogo modal está aberto o resto da página não recebe foco;
  // por isso o foco só é movido depois que ele fecha.
  useEffect(() => {
    if (isDialogOpen) return;
    focusAfterDialog.current?.();
    focusAfterDialog.current = null;
  }, [isDialogOpen]);

  function announce(text: string) {
    setAnnouncement((previous) => ({ id: (previous?.id ?? 0) + 1, text }));
  }

  const load = useCallback(async (): Promise<boolean> => {
    const tasks = await fetchTasks();
    dispatch(tasks ? { type: "load_succeeded", tasks } : { type: "load_failed" });
    return tasks !== null;
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function reload() {
    dispatch({ type: "load_started" });
    return load();
  }

  async function handleRetry() {
    if (view !== "error") return;
    const succeeded = await reload();
    // Em sucesso o botão some; o foco vai para o título da tela.
    if (succeeded) document.getElementById("tasks-title")?.focus();
  }

  function handleCreated(task: Task) {
    announce(messages["tarefa.criada"]);
    if (state.status === "ready") {
      dispatch({ type: "task_created", task });
    } else {
      // A lista ainda não estava na tela: recarrega para incluir a tarefa nova.
      void reload();
    }
  }

  async function handleToggle(task: Task) {
    if (state.busyIds.includes(task.id)) return;
    const target = task.status === "completed" ? "pending" : "completed";
    dispatch({ type: "task_update_started", id: task.id });

    let updated: Task | null = null;
    try {
      const result = await setTaskStatusAction(task.id, target);
      if (result.ok) updated = result.task;
    } catch {
      updated = null;
    }

    if (!updated) {
      dispatch({ type: "task_update_failed", id: task.id });
      return;
    }
    dispatch({ type: "task_updated", task: updated });
    announce(
      updated.status === "completed"
        ? messages["tarefa.concluida"]
        : messages["tarefa.reaberta"],
    );
  }

  function focusDeleteButton(taskId: string) {
    focusAfterDialog.current = () =>
      document.getElementById(deleteButtonId(taskId))?.focus();
  }

  function handleDeleteCancel() {
    if (!dialogTask || state.deleteDialog?.status !== "confirming") return;
    focusDeleteButton(dialogTask.id);
    dispatch({ type: "delete_cancelled" });
  }

  async function handleDeleteConfirm() {
    if (!dialogTask || state.deleteDialog?.status !== "confirming") return;
    const { id } = dialogTask;
    dispatch({ type: "delete_started" });

    let deleted = false;
    try {
      deleted = (await deleteTaskAction(id)).ok;
    } catch {
      deleted = false;
    }

    if (!deleted) {
      focusDeleteButton(id);
      dispatch({ type: "task_delete_failed", id });
      return;
    }
    focusAfterDialog.current = () => titleInputRef.current?.focus();
    dispatch({ type: "task_deleted", id });
    announce(messages["tarefa.excluida"]);
  }

  return (
    <>
      <TaskForm inputRef={titleInputRef} onCreated={handleCreated} />
      <TaskList
        view={view}
        tasks={state.tasks}
        busyIds={state.busyIds}
        taskErrors={state.taskErrors}
        onRetry={handleRetry}
        onToggle={handleToggle}
        onDeleteRequest={(task) => dispatch({ type: "delete_requested", id: task.id })}
      />
      {dialogTask ? (
        <DeleteDialog
          taskTitle={dialogTask.title}
          isDeleting={state.deleteDialog?.status === "deleting"}
          onCancel={handleDeleteCancel}
          onConfirm={handleDeleteConfirm}
        />
      ) : null}
      <div className="visually-hidden" aria-live="polite">
        {announcement ? <p key={announcement.id}>{announcement.text}</p> : null}
      </div>
    </>
  );
}
