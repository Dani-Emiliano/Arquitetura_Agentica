# smoke-todo

App de lista de tarefas usado como teste de fumaça do plugin app-squad.

## Stack
- **Front e servidor**: Next.js (App Router) + TypeScript
- **Banco e autenticação**: Supabase (Postgres, Auth, RLS)
- **UI**: CSS simples (sem biblioteca de componentes)
- **Testes**: Vitest (unidade e integração)
- **Gerenciador de pacotes**: npm

## Ambiente deste teste de fumaça
- Não há Docker, então **não existe Supabase local** e não há projeto Supabase na nuvem. Não tente `supabase start` nem criar projeto.
- Há um Postgres 16 local: `DATABASE_URL=postgres://smoke:smoke@localhost:5432/smoke_todo`. As migrations em `supabase/migrations/` devem ser SQL compatível com Supabase e são aplicadas nesse banco com `psql`.
- Para a RLS funcionar fora do Supabase, o setup de teste pode criar um substituto de `auth.uid()` (schema `auth`, função lendo `current_setting('request.jwt.claim.sub', true)`), só no ambiente de teste.
- O código do app usa `@supabase/supabase-js` normalmente, lendo `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`; a lógica de regras fica em funções puras testáveis sem rede.
- Testes de ponta a ponta com navegador ficam fora deste teste de fumaça: critérios que dependam deles devem ser cobertos por teste de integração ou marcados como NÃO VERIFICADO.
- Mantenha o MVP pequeno: no máximo 5 histórias.

## Comandos
```bash
npm install
npm run dev
npm run lint
npm run typecheck
npm run build
npm run test
psql "$DATABASE_URL" -f supabase/migrations/<arquivo>.sql
```

## Convenções
- **Idioma**: interface, documentos e commits em português do Brasil; identificadores de código em inglês.
- **Código**: TypeScript estrito, sem `any`; validação no servidor.
- **Banco**: `snake_case`, tabelas no plural, RLS em toda tabela com dado de usuário.
- **Commits**: Conventional Commits em português, pequenos, com o ID da história ou do bug. Direto na branch principal. Sem `git push`.
- **Segredos**: só em `.env.local`; manter `.env.example`.

## Definição de pronto
1. Todos os critérios de aceite `APROVADO` em `docs/05-test-report.md`.
2. Lint, tipos, build e testes passam.
3. Estados vazio, carregando e erro existem conforme `docs/02-ux.md`.
4. Nenhum bug aberto crítico, alto ou médio.
5. `docs/04-dev-notes.md` explica como rodar e lista os desvios.
