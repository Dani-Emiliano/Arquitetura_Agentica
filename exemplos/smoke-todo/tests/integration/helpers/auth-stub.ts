import { createHmac, randomUUID } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";

/**
 * Substituto local do Supabase Auth (GoTrue), só para os testes: fala o protocolo HTTP
 * que o `@supabase/supabase-js` usa (signup, token, user, logout), com cadastro que já
 * abre sessão (sem confirmação de e-mail, PR-02).
 *
 * De propósito, compara o e-mail como texto exato (diferencia maiúsculas): a regra
 * "e-mail único sem diferenciar maiúsculas" só passa se o app normalizar o e-mail.
 *
 * Qualquer chamada a `/rest/v1/*` devolve erro 500 no formato do PostgREST: não há
 * PostgREST neste ambiente, e isso serve para exercitar o caminho de falha da lista.
 */

export type StubAccount = { id: string; email: string; password: string };

export type AuthStub = {
  url: string;
  accounts: StubAccount[];
  /** Requisições recebidas, como "POST /auth/v1/signup". */
  requests: string[];
  /** Quando ligado, `/auth/v1/logout` responde 500 (provedor fora do ar). */
  failLogout: boolean;
  /** Sessões ainda válidas no provedor. */
  activeSessions(): number;
  reset(): void;
  close(): Promise<void>;
};

const API_VERSION = "2024-01-01";

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

function signJwt(payload: Record<string, unknown>): string {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64url(JSON.stringify(payload));
  const signature = createHmac("sha256", "segredo-de-teste")
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${signature}`;
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  if (chunks.length === 0) return {};
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function startAuthStub(): Promise<AuthStub> {
  const accounts: StubAccount[] = [];
  const requests: string[] = [];
  const sessions = new Map<string, string>();
  const state = { failLogout: false };

  function send(response: ServerResponse, status: number, body?: unknown) {
    response.writeHead(status, {
      "content-type": "application/json",
      "x-supabase-api-version": API_VERSION,
    });
    response.end(body === undefined ? undefined : JSON.stringify(body));
  }

  function userJson(account: StubAccount) {
    const now = new Date().toISOString();
    return {
      id: account.id,
      aud: "authenticated",
      role: "authenticated",
      email: account.email,
      email_confirmed_at: now,
      phone: "",
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: {},
      identities: [
        {
          identity_id: randomUUID(),
          id: account.id,
          user_id: account.id,
          identity_data: { email: account.email, sub: account.id },
          provider: "email",
          created_at: now,
          updated_at: now,
          last_sign_in_at: now,
        },
      ],
      created_at: now,
      updated_at: now,
    };
  }

  function openSession(account: StubAccount) {
    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresAt = issuedAt + 3600;
    const accessToken = signJwt({
      sub: account.id,
      aud: "authenticated",
      role: "authenticated",
      email: account.email,
      session_id: randomUUID(),
      iat: issuedAt,
      exp: expiresAt,
    });
    sessions.set(accessToken, account.id);
    return {
      access_token: accessToken,
      token_type: "bearer",
      expires_in: 3600,
      expires_at: expiresAt,
      refresh_token: randomUUID(),
      user: userJson(account),
    };
  }

  function bearer(request: IncomingMessage): string {
    return (request.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  }

  const server: Server = createServer((request, response) => {
    void (async () => {
      const url = new URL(request.url ?? "/", "http://stub");
      const route = `${request.method} ${url.pathname}`;
      requests.push(route);
      const body = await readJson(request);
      const email = typeof body.email === "string" ? body.email : "";
      const password = typeof body.password === "string" ? body.password : "";

      if (url.pathname.startsWith("/rest/v1/")) {
        send(response, 500, {
          code: "XX000",
          message: "falha simulada do banco",
          details: null,
          hint: null,
        });
        return;
      }

      switch (route) {
        case "POST /auth/v1/signup": {
          if (accounts.some((account) => account.email === email)) {
            send(response, 422, {
              code: "user_already_exists",
              message: "User already registered",
            });
            return;
          }
          const account = { id: randomUUID(), email, password };
          accounts.push(account);
          send(response, 200, openSession(account));
          return;
        }
        case "POST /auth/v1/token": {
          const account = accounts.find(
            (candidate) => candidate.email === email && candidate.password === password,
          );
          if (url.searchParams.get("grant_type") !== "password" || !account) {
            send(response, 400, {
              code: "invalid_credentials",
              message: "Invalid login credentials",
            });
            return;
          }
          send(response, 200, openSession(account));
          return;
        }
        case "GET /auth/v1/user": {
          const account = accounts.find(
            (candidate) => candidate.id === sessions.get(bearer(request)),
          );
          if (!account) {
            send(response, 403, {
              code: "session_not_found",
              message: "Session from session_id claim in JWT does not exist",
            });
            return;
          }
          send(response, 200, userJson(account));
          return;
        }
        case "POST /auth/v1/logout": {
          if (state.failLogout) {
            send(response, 500, {
              code: "unexpected_failure",
              message: "Internal Server Error",
            });
            return;
          }
          sessions.delete(bearer(request));
          send(response, 204);
          return;
        }
        default:
          send(response, 404, { code: "not_found", message: `sem rota para ${route}` });
      }
    })();
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    accounts,
    requests,
    get failLogout() {
      return state.failLogout;
    },
    set failLogout(value: boolean) {
      state.failLogout = value;
    },
    activeSessions: () => sessions.size,
    reset() {
      accounts.length = 0;
      requests.length = 0;
      sessions.clear();
      state.failLogout = false;
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
