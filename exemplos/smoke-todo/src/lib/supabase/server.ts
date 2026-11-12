import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { readSupabaseEnv } from "./env";

export type AppSupabaseClient = SupabaseClient<Database>;

export class MissingSupabaseConfigError extends Error {
  constructor() {
    super(
      "Configuração do Supabase ausente: defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY em .env.local.",
    );
    this.name = "MissingSupabaseConfigError";
  }
}

/** Cliente Supabase por requisição, com a sessão guardada em cookies. */
export async function createSupabaseServerClient(): Promise<AppSupabaseClient> {
  const env = readSupabaseEnv();
  if (!env) throw new MissingSupabaseConfigError();

  const cookieStore = await cookies();
  return createServerClient<Database>(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Em Server Components não dá para gravar cookies; o proxy renova a sessão.
        }
      },
    },
  });
}
