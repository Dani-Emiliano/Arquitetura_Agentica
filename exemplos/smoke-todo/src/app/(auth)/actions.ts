"use server";

import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/auth/routes";
import { signIn, signUp, type AuthResult } from "@/lib/auth/service";
import { createSupabaseAuthGateway } from "@/lib/auth/supabase-gateway";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AuthActionInput = { email: string; password: string };

const GENERIC_FAILURE: AuthResult = {
  ok: false,
  fieldErrors: {},
  formError: "generic",
};

function readInput(input: unknown): { email: unknown; password: unknown } {
  if (typeof input !== "object" || input === null) {
    return { email: undefined, password: undefined };
  }
  const record = input as Record<string, unknown>;
  return { email: record.email, password: record.password };
}

async function createGateway() {
  try {
    return createSupabaseAuthGateway(await createSupabaseServerClient());
  } catch (error) {
    console.error("Falha ao preparar a autenticação:", error);
    return null;
  }
}

/** CA-01, CA-02, CA-03, CA-06. Em sucesso redireciona para /tarefas já autenticada. */
export async function signUpAction(input: AuthActionInput): Promise<AuthResult> {
  const { email, password } = readInput(input);
  const gateway = await createGateway();
  if (!gateway) return GENERIC_FAILURE;

  const result = await signUp(gateway, email, password);
  if (!result.ok) return result;
  redirect(ROUTES.tasks);
}

/** CA-04. Em sucesso redireciona para /tarefas. */
export async function signInAction(input: AuthActionInput): Promise<AuthResult> {
  const { email, password } = readInput(input);
  const gateway = await createGateway();
  if (!gateway) return GENERIC_FAILURE;

  const result = await signIn(gateway, email, password);
  if (!result.ok) return result;
  redirect(ROUTES.tasks);
}

/**
 * CA-05: encerra a sessão e volta para /entrar.
 *
 * A saída normal revoga a sessão no provedor. Se o provedor falhar (BUG-001), o
 * supabase-js mantém a sessão local; nesse caso a sessão deste navegador é removida
 * com o escopo `local`, que apaga os cookies antes de falar com o provedor.
 */
export async function signOutAction(): Promise<void> {
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("Falha ao encerrar a sessão no provedor:", error.message);
      const { error: localError } = await supabase.auth.signOut({
        scope: "local",
      });
      if (localError) {
        console.error(
          "Sessão local removida; o provedor não confirmou a revogação:",
          localError.message,
        );
      }
    }
  } catch (error) {
    console.error("Falha ao encerrar a sessão:", error);
  }
  redirect(ROUTES.signIn);
}
