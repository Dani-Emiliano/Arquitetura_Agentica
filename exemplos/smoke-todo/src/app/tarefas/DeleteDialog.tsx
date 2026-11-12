"use client";

import { useEffect, useRef, type SyntheticEvent } from "react";
import { formatDeleteText, messages } from "@/lib/messages";

type DeleteDialogProps = {
  taskTitle: string;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/** C1: diálogo modal "Excluir tarefa?" (docs/02-ux.md). Montado só enquanto aberto. */
export function DeleteDialog({
  taskTitle,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    cancelRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  // Esc: quem fecha é o estado da tela, não o navegador.
  function handleEscape(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    onCancel();
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="delete-dialog-title"
      aria-describedby="delete-dialog-text"
      onCancel={handleEscape}
    >
      <h2 id="delete-dialog-title">{messages["excluir.titulo"]}</h2>
      <p id="delete-dialog-text">{formatDeleteText(taskTitle)}</p>
      <div className="dialog-actions">
        <button
          ref={cancelRef}
          type="button"
          className="button"
          onClick={onCancel}
          aria-disabled={isDeleting}
        >
          {messages["excluir.cancelar"]}
        </button>
        <button
          type="button"
          className="button button-danger"
          onClick={onConfirm}
          aria-disabled={isDeleting}
        >
          {isDeleting ? messages["excluir.carregando"] : messages["excluir.confirmar"]}
        </button>
      </div>
    </dialog>
  );
}
