import "server-only";
import type { Database } from "@/lib/supabase/database.types";
import type { AppSupabaseClient } from "@/lib/supabase/server";
import type { StoreError, TaskStore } from "./store";
import type { Task } from "./types";

type TaskRow = Pick<
  Database["public"]["Tables"]["tasks"]["Row"],
  "id" | "title" | "status" | "completed_at" | "created_at"
>;

const TASK_COLUMNS = "id, title, status, completed_at, created_at";

/** RN-07: ninguém tem mais de 200 tarefas; a lista vem inteira, sem paginação. */
const TASK_LIST_LIMIT = 200;

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    status: row.status === "completed" ? "completed" : "pending",
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}

function toStoreError(error: { code?: string; message: string }): StoreError {
  return { code: error.code, message: error.message };
}

/** TaskStore sobre o Supabase, com a sessão do usuário (sujeito à RLS). */
export function createSupabaseTaskStore(supabase: AppSupabaseClient): TaskStore {
  return {
    async list() {
      const { data, error } = await supabase
        .from("tasks")
        .select(TASK_COLUMNS)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(TASK_LIST_LIMIT);
      if (error) return { data: null, error: toStoreError(error) };
      return { data: data.map(toTask), error: null };
    },

    async insert(title) {
      const { data, error } = await supabase
        .from("tasks")
        .insert({ title })
        .select(TASK_COLUMNS)
        .single();
      if (error) return { data: null, error: toStoreError(error) };
      return { data: toTask(data), error: null };
    },

    async setStatusIfChanged(id, status) {
      // Só `status` é enviado; `completed_at` é responsabilidade do trigger (RN-05).
      const { data, error } = await supabase
        .from("tasks")
        .update({ status })
        .eq("id", id)
        .neq("status", status)
        .select(TASK_COLUMNS)
        .maybeSingle();
      if (error) return { data: null, error: toStoreError(error) };
      return { data: data ? toTask(data) : null, error: null };
    },

    async findById(id) {
      const { data, error } = await supabase
        .from("tasks")
        .select(TASK_COLUMNS)
        .eq("id", id)
        .maybeSingle();
      if (error) return { data: null, error: toStoreError(error) };
      return { data: data ? toTask(data) : null, error: null };
    },

    async remove(id) {
      // `.select("id")` devolve a linha excluída: sem ela, a RLS barrou ou não existe.
      const { data, error } = await supabase
        .from("tasks")
        .delete()
        .eq("id", id)
        .select("id")
        .maybeSingle();
      if (error) return { data: null, error: toStoreError(error) };
      return { data: data !== null, error: null };
    },

    async recordEvent(name, properties = {}) {
      // Sem `.select()`: o cliente só tem permissão de inserir eventos.
      const { error } = await supabase
        .from("analytics_events")
        .insert({ name, properties });
      if (error) return { data: null, error: toStoreError(error) };
      return { data: null, error: null };
    },
  };
}
