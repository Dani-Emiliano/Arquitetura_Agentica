import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/auth/routes";
import { getCurrentUser } from "@/lib/supabase/session";

// A página depende da sessão (cookies): nunca é pré-renderizada.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  redirect((await getCurrentUser()) ? ROUTES.tasks : ROUTES.signIn);
}
