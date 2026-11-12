"use client";

import { useState, useTransition, type FormEvent, type RefObject } from "react";
import { messages } from "@/lib/messages";
import type { CreateTaskError } from "@/lib/tasks/service";
import type { Task } from "@/lib/tasks/types";
import { createTaskAction } from "./actions";

const ERROR_MESSAGES: Record<CreateTaskError, string> = {
  title_required: messages["tarefa.erro.titulo_obrigatorio"],
  title_too_long: messages["tarefa.erro.titulo_longo"],
  limit_reached: messages["tarefa.erro.limite"],
  generic: messages["tarefa.erro.criar"],
};

type TaskFormProps = {
  inputRef: RefObject<HTMLInputElement | null>;
  onCreated: (task: Task) => void;
};

export function TaskForm({ inputRef, onCreated }: TaskFormProps) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<CreateTaskError | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    startTransition(async () => {
      let failure: CreateTaskError | null = null;
      try {
        const result = await createTaskAction(title);
        if (result.ok) {
          setTitle("");
          onCreated(result.task);
        } else {
          failure = result.error;
        }
      } catch {
        failure = "generic";
      }
      setError(failure);
      inputRef.current?.focus();
    });
  }

  return (
    <form className="task-form" onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label htmlFor="task-title">{messages["tarefa.campo"]}</label>
        <input
          ref={inputRef}
          id="task-title"
          name="title"
          type="text"
          autoComplete="off"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "task-title-error" : undefined}
        />
        {error ? (
          <p className="field-error" id="task-title-error" role="alert">
            {ERROR_MESSAGES[error]}
          </p>
        ) : null}
      </div>
      <button
        type="submit"
        className="button button-primary button-block"
        aria-disabled={isPending}
      >
        {isPending ? messages["tarefa.criando"] : messages["tarefa.botao_criar"]}
      </button>
    </form>
  );
}
