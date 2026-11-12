import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/auth/routes";
import { getCurrentUser } from "@/lib/supabase/session";
import { AuthForm } from "../AuthForm";

// A página depende da sessão (cookies): nunca é pré-renderizada.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Criar conta | smoke-todo" };

export default async function Page() {
  if (await getCurrentUser()) redirect(ROUTES.tasks);
  return <AuthForm mode="signUp" />;
}
