"use client";

import { useTransition } from "react";
import { messages } from "@/lib/messages";
import { signOutAction } from "../(auth)/actions";

export function SignOutButton() {
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    if (isPending) return;
    startTransition(async () => {
      await signOutAction();
    });
  }

  return (
    <button
      type="button"
      className="button"
      onClick={handleClick}
      aria-disabled={isPending}
    >
      {isPending ? messages["auth.sair.carregando"] : messages["auth.sair"]}
    </button>
  );
}
