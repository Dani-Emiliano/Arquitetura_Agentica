# <Nome do projeto>

<Uma frase: o que é o app e para quem.>

> Modelo do app-squad. Copie para a raiz do projeto, preencha o que está entre < > e apague o que não se aplica. O que estiver aqui prevalece sobre os padrões do plugin.

## Stack
- **Front e servidor**: Next.js (App Router) + TypeScript
- **Banco e autenticação**: Supabase (Postgres, Auth, RLS)
- **UI**: <Tailwind + shadcn/ui | outra>
- **Testes**: Vitest (unidade e integração) + Playwright (ponta a ponta)
- **Gerenciador de pacotes**: <npm | pnpm>
- **Hospedagem**: <Vercel | outra>

## Serviço Python (opcional)
<Apague esta seção se o projeto não tiver. Mantenha só quando houver IA/ML, processamento pesado de dados ou jobs longos.>
- **Para quê**: <o que o serviço faz que o Next.js não faz>
- **Onde**: `services/api/` — FastAPI, Python 3.12+, `uv`, `ruff`, `pytest`
- **Como o app chama**: rota do Next.js repassa a chamada, com o JWT do Supabase; URL em `PY_API_URL`

## Comandos
```bash
<npm> install            # instalar
<npm> run dev            # desenvolvimento
<npm> run lint           # lint
<npm> run typecheck      # tipos
<npm> run build          # build
<npm> run test           # testes de unidade e integração
<npm> run test:e2e       # ponta a ponta
supabase start           # banco local
supabase db reset        # reaplica migrations
```

## Estrutura
```
app/                 # rotas e telas
components/          # componentes de UI
lib/                 # acesso a dados, validação, utilitários
supabase/migrations/ # migrations SQL
tests/               # testes
docs/                # artefatos do squad (01 a 05)
```

## Convenções
- **Idioma**: interface, documentos e mensagens de commit em português do Brasil; identificadores de código em inglês.
- **Código**: TypeScript estrito, sem `any`; validação de entrada com <Zod> no servidor; componentes de servidor por padrão.
- **Banco**: `snake_case`, tabelas no plural, RLS ligada em toda tabela com dado de usuário; toda mudança de schema por migration.
- **Commits**: Conventional Commits em português, pequenos, com o ID da história ou do bug (`feat(tarefas): cria tarefa [US-01]`).
- **Branches**: <trabalhar em `feat/<nome>` | direto na principal>. Nunca `git push --force`.
- **Segredos**: só em `.env.local`; manter `.env.example` atualizado.

## Squad
- Fluxo completo: `/app-squad:squad <ideia>`. Etapas avulsas: `/app-squad:negocio`, `/app-squad:ux`, `/app-squad:dados`, `/app-squad:dev`, `/app-squad:qa`.
- Os artefatos em `docs/01-prd.md` … `docs/05-test-report.md` são o contrato: cada papel lê os anteriores e grava só o seu.
- <Regras próprias deste projeto para algum papel, ex.: "UX: seguir o design system em docs/design-system.md".>

## Definição de pronto
Uma história está pronta quando:
1. Todos os critérios de aceite (`CA-xx`) dela estão `APROVADO` em `docs/05-test-report.md`.
2. Lint, tipos, build e testes passam.
3. Estados vazio, carregando e erro existem conforme `docs/02-ux.md`.
4. Não há bug aberto de severidade crítica, alta ou média.
5. `docs/04-dev-notes.md` explica como rodar e lista os desvios.
6. <Critério próprio do projeto, ex.: revisão de uma pessoa, deploy em preview.>

## Fora de alcance dos agentes
- <Ex.: não alterar `supabase/migrations/` já aplicadas em produção; não mexer em `app/(billing)/`.>
