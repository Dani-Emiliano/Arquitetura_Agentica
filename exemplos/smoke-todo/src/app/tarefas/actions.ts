"use server";

import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/auth/routes";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  createTask,
  deleteTask,
  listTasks,
  setTaskStatus,
  type CreateTaskResult,
  type DeleteTaskResult,
  type ListTasksResult,
  type SetTaskStatusResult,
} from "@/lib/tasks/service";
import type { TaskStore } from "@/lib/tasks/store";
import { createSupabaseTaskStore } from "@/lib/tasks/supabase-store";
import type { TaskStatus } from "@/lib/tasks/types";

type StoreAccess =
  | { kind: "ready"; store: TaskStore }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

/** Abre o acesso a dados com a sessão do usuário; a RLS vale em toda consulta. */
async function openTaskStore(): Promise<StoreAccess> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return { kind: "unauthenticated" };
    return { kind: "ready", store: createSupabaseTaskStore(supabase) };
  } catch (error) {
    console.error("Falha ao abrir o acesso às tarefas:", error);
    return { kind: "unavailable" };
  }
}

/** US-02 (CA-07 a CA-10). Sem sessão, redireciona para /entrar. */
export async function createTaskAction(title: string): Promise<CreateTaskResult> {
  const access = await openTaskStore();
  if (access.kind === "unauthenticated") redirect(ROUTES.signIn);
  if (access.kind === "unavailable") return { ok: false, error: "generic" };
  return createTask(access.store, title);
}

/** US-03 (CA-11 a CA-15). Sem sessão, redireciona para /entrar. */
export async function listTasksAction(): Promise<ListTasksResult> {
  const access = await openTaskStore();
  if (access.kind === "unauthenticated") redirect(ROUTES.signIn);
  if (access.kind === "unavailable") return { ok: false };
  return listTasks(access.store);
}

/** US-04 (CA-16 a CA-19). Sem sessão, redireciona para /entrar. */
export async function setTaskStatusAction(
  id: string,
  status: TaskStatus,
): Promise<SetTaskStatusResult> {
  const access = await openTaskStore();
  if (access.kind === "unauthenticated") redirect(ROUTES.signIn);
  if (access.kind === "unavailable") return { ok: false };
  return setTaskStatus(access.store, id, status);
}

/** US-05 (CA-20, CA-21). Sem sessão, redireciona para /entrar. */
export async function deleteTaskAction(id: string): Promise<DeleteTaskResult> {
  const access = await openTaskStore();
  if (access.kind === "unauthenticated") redirect(ROUTES.signIn);
  if (access.kind === "unavailable") return { ok: false };
  return deleteTask(access.store, id);
}
