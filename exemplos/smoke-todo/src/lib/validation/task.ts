export const TASK_TITLE_MAX_LENGTH = 120;

export type TaskTitleValidation =
  | { ok: true; title: string }
  | { ok: false; reason: "title_required" | "title_too_long" };

/**
 * RN-01: título obrigatório, de 1 a 120 caracteres depois do trim.
 * O tamanho é contado em caracteres (pontos de código), como o `char_length` do banco.
 */
export function validateTaskTitle(raw: unknown): TaskTitleValidation {
  const title = typeof raw === "string" ? raw.trim() : "";
  if (title.length === 0) return { ok: false, reason: "title_required" };
  if ([...title].length > TASK_TITLE_MAX_LENGTH) {
    return { ok: false, reason: "title_too_long" };
  }
  return { ok: true, title };
}
