import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/auth/routes";
import { messages } from "@/lib/messages";
import { getCurrentUser } from "@/lib/supabase/session";
import { SignOutButton } from "./SignOutButton";
import { TaskBoard } from "./TaskBoard";

// A página depende da sessão (cookies): nunca é pré-renderizada.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Minhas tarefas | smoke-todo" };

export default async function TasksPage() {
  const user = await getCurrentUser();
  if (!user) redirect(ROUTES.signIn);

  return (
    <>
      <header className="app-header">
        <div className="app-header-inner">
          <span className="app-name">{messages["app.nome"]}</span>
          <div className="app-user">
            <span className="app-user-email">{user.email}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="page">
        <h1 id="tasks-title" tabIndex={-1}>
          {messages["tarefas.titulo"]}
        </h1>
        <TaskBoard />
      </main>
    </>
  );
}
