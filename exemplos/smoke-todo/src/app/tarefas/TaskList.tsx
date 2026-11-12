"use client";

import { formatDeleteLabel, formatTaskCounter, messages } from "@/lib/messages";
import type { ListView, TaskActionError } from "@/lib/tasks/board-state";
import type { Task } from "@/lib/tasks/types";

type TaskListProps = {
  view: ListView;
  tasks: Task[];
  busyIds: string[];
  taskErrors: Record<string, TaskActionError>;
  onRetry: () => void;
  onToggle: (task: Task) => void;
  onDeleteRequest: (task: Task) => void;
};

/** Id do botão Excluir de uma tarefa (o foco volta a ele ao cancelar a exclusão). */
export function deleteButtonId(taskId: string): string {
  return `task-${taskId}-delete`;
}

const TASK_ERROR_MESSAGES: Record<TaskActionError, string> = {
  update: messages["tarefa.erro.atualizar"],
  delete: messages["tarefa.erro.excluir"],
};

export function TaskList({
  view,
  tasks,
  busyIds,
  taskErrors,
  onRetry,
  onToggle,
  onDeleteRequest,
}: TaskListProps) {
  if (view === "loading" || view === "retrying" || view === "error") {
    const isLoading = view !== "error";
    return (
      <section className="list-state" aria-label={messages["tarefas.titulo"]}>
        {isLoading ? (
          <>
            <p role="status">{messages["lista.carregando"]}</p>
            <div className="skeleton" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </>
        ) : (
          <p className="alert" role="alert">
            {messages["lista.erro"]}
          </p>
        )}
        {view !== "loading" ? (
          <button
            type="button"
            className="button"
            onClick={onRetry}
            aria-disabled={view === "retrying"}
          >
            {messages["lista.tentar_novamente"]}
          </button>
        ) : null}
      </section>
    );
  }

  if (view === "empty") {
    return (
      <section className="list-state empty-state">
        <h2>{messages["lista.vazio.titulo"]}</h2>
        <p>{messages["lista.vazio.texto"]}</p>
      </section>
    );
  }

  return (
    <section>
      <p className="task-counter" aria-live="polite">
        {formatTaskCounter(tasks.length)}
      </p>
      <ul className="task-list">
        {tasks.map((task) => (
          <TaskItem
            key={task.id}
            task={task}
            isBusy={busyIds.includes(task.id)}
            error={taskErrors[task.id]}
            onToggle={onToggle}
            onDeleteRequest={onDeleteRequest}
          />
        ))}
      </ul>
    </section>
  );
}

type TaskItemProps = {
  task: Task;
  isBusy: boolean;
  error: TaskActionError | undefined;
  onToggle: (task: Task) => void;
  onDeleteRequest: (task: Task) => void;
};

function TaskItem({
  task,
  isBusy,
  error,
  onToggle,
  onDeleteRequest,
}: TaskItemProps) {
  const isCompleted = task.status === "completed";
  const checkboxId = `task-${task.id}`;
  const errorId = `task-${task.id}-error`;

  return (
    <li className="task-item">
      <div className="task-row">
        {/* Controlada pelo estado vindo do servidor: só muda depois da resposta. */}
        <input
          id={checkboxId}
          className="task-check"
          type="checkbox"
          checked={isCompleted}
          onChange={() => onToggle(task)}
          aria-disabled={isBusy}
          aria-describedby={error ? errorId : undefined}
        />
        <label
          htmlFor={checkboxId}
          className={isCompleted ? "task-title task-title-done" : "task-title"}
        >
          {task.title}
        </label>
        {isCompleted ? (
          <span className="badge">{messages["tarefa.selo_concluida"]}</span>
        ) : null}
        <button
          type="button"
          id={deleteButtonId(task.id)}
          className="button task-delete"
          onClick={() => onDeleteRequest(task)}
          aria-label={formatDeleteLabel(task.title)}
        >
          {messages["tarefa.excluir"]}
        </button>
      </div>
      {error ? (
        <p className="field-error" id={errorId} role="alert">
          {TASK_ERROR_MESSAGES[error]}
        </p>
      ) : null}
    </li>
  );
}
