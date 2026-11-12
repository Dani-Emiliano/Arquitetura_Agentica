"use client";

import Link from "next/link";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { ROUTES } from "@/lib/auth/routes";
import type { AuthResult } from "@/lib/auth/service";
import { messages } from "@/lib/messages";
import { signInAction, signUpAction } from "./actions";

type AuthFormProps = { mode: "signIn" | "signUp" };

type Failure = Extract<AuthResult, { ok: false }>;

const FIELD_MESSAGES = {
  email_invalid: messages["auth.erro.email_invalido"],
  email_in_use: messages["auth.erro.email_em_uso"],
  password_short: messages["auth.erro.senha_curta"],
} as const;

const FORM_MESSAGES = {
  credentials: messages["auth.erro.credenciais"],
  generic: messages["erro.generico"],
} as const;

export function AuthForm({ mode }: AuthFormProps) {
  const isSignUp = mode === "signUp";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [isPending, startTransition] = useTransition();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    startTransition(async () => {
      let result: AuthResult;
      try {
        const action = isSignUp ? signUpAction : signInAction;
        result = await action({ email, password });
      } catch {
        result = { ok: false, fieldErrors: {}, formError: "generic" };
      }
      if (result.ok) return;

      setFailure(result);
      if (result.formError === "credentials") {
        setPassword("");
        passwordRef.current?.focus();
      } else if (result.fieldErrors.email) {
        emailRef.current?.focus();
      } else if (result.fieldErrors.password) {
        passwordRef.current?.focus();
      }
    });
  }

  const emailError = failure?.fieldErrors.email;
  const passwordError = failure?.fieldErrors.password;
  const formError = failure?.formError;

  const title = isSignUp
    ? messages["auth.cadastro.titulo"]
    : messages["auth.entrar.titulo"];
  const idleLabel = isSignUp
    ? messages["auth.cadastro.botao"]
    : messages["auth.entrar.botao"];
  const pendingLabel = isSignUp
    ? messages["auth.cadastro.carregando"]
    : messages["auth.entrar.carregando"];

  const passwordDescribedBy = [
    isSignUp ? "password-hint" : null,
    passwordError ? "password-error" : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <main className="page">
      <h1>{messages["app.nome"]}</h1>
      <h2>{title}</h2>

      <form onSubmit={handleSubmit} noValidate>
        {formError ? (
          <p className="alert" role="alert">
            {FORM_MESSAGES[formError]}
          </p>
        ) : null}

        <div className="field">
          <label htmlFor="email">{messages["auth.campo.email"]}</label>
          <input
            ref={emailRef}
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? "email-error" : undefined}
          />
          {emailError ? (
            <p className="field-error" id="email-error" role="alert">
              {FIELD_MESSAGES[emailError]}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="password">{messages["auth.campo.senha"]}</label>
          <input
            ref={passwordRef}
            id="password"
            name="password"
            type="password"
            autoComplete={isSignUp ? "new-password" : "current-password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={passwordError ? true : undefined}
            aria-describedby={passwordDescribedBy || undefined}
          />
          {isSignUp ? (
            <p className="hint" id="password-hint">
              {messages["auth.dica.senha"]}
            </p>
          ) : null}
          {passwordError ? (
            <p className="field-error" id="password-error" role="alert">
              {FIELD_MESSAGES[passwordError]}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          className="button button-primary button-block"
          aria-disabled={isPending}
        >
          {isPending ? pendingLabel : idleLabel}
        </button>
      </form>

      <p className="auth-switch">
        {isSignUp ? (
          <Link href={ROUTES.signIn}>{messages["auth.cadastro.link_entrar"]}</Link>
        ) : (
          <Link href={ROUTES.signUp}>{messages["auth.entrar.link_cadastro"]}</Link>
        )}
      </p>
    </main>
  );
}
