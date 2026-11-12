# Notas de desenvolvimento — smoke-todo (lista de tarefas)

> Artefato 04 do squad. Autor: dev-fullstack. Entradas: docs/01-prd.md, docs/02-ux.md, docs/03-dados.md. Data: 2026-11-12.

## 1. O que foi implementado
| História | Situação | Commit |
|---|---|---|
| Esqueleto Next.js + TypeScript + ESLint + Vitest | implementado | 5317a64 |
| Migration `tasks` (RLS, trigger, grants) | escrita; aplicação completa no Postgres local **não verificada** (ver seção 5) | 5af24d4 |
| Migration `analytics_events` | escrita; aplicação no Postgres local **não verificada** (ver seção 5) | 8efd8b7 |
| US-01 Cadastro, entrada e saída | implementada | 7491a16 |
| US-02 Criar tarefa | implementada | 1859269 |
| US-03 Listar tarefas | implementada | f1bc996 |
| US-04 Concluir e reabrir | implementada | 3efe63f |
| US-05 Excluir tarefa | implementada | 63ae53c |

"Implementada" significa: código escrito, lint, tipos, build e testes de unidade passando. Nenhuma história foi exercitada contra um Supabase real nem em navegador (não existem neste ambiente).

## 2. Como rodar
```bash
# instalar
npm install

# configurar variáveis (.env.example → .env.local)
cp .env.example .env.local
# preencher NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY de um projeto Supabase

# aplicar migrations
# - em projeto Supabase: aplicar os arquivos de supabase/migrations/ na ordem do nome
# - no Postgres local de teste (precisa dos papéis anon e authenticated, ver seção 5):
export DATABASE_URL=postgres://smoke:smoke@localhost:5432/smoke_todo
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/setup_local_auth.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f supabase/migrations/20261112000100_cria_tasks.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f supabase/migrations/20261112000200_cria_analytics_events.sql

# rodar em desenvolvimento
npm run dev

# verificações
npm run lint
npm run typecheck
npm run build
npm run test
```
Verificação feita por mim (comando e resultado), em 2026-11-12, no commit 63ae53c:
```
npm run lint        -> eslint . sem erros nem avisos
npm run typecheck   -> tsc --noEmit sem erros
npm run test        -> Test Files 6 passed (6) | Tests 76 passed (76)
npm run build       -> Compiled successfully; rotas /, /cadastro, /entrar, /tarefas (dinâmicas) e Proxy (Middleware)
```
Verificação parcial do banco: dentro de uma transação desfeita com `rollback`, criei `tasks`, a função e o trigger `tasks_before_write` (linhas 1 a 60 da migration, sem grants nem RLS) e conferi:
```
insert title '  Comprar pão  '                     -> title 'Comprar pão', status pending, completed_at nulo
update status='completed' where status<>'completed' -> 1 linha, completed_at preenchido
mesmo update repetido                              -> 0 linhas, sem erro
update status='completed' (sem filtro, repetição)   -> continua completed com data
update status='pending'                            -> pending, completed_at nulo
delete                                             -> 1 linha, count(*) = 0
```
O que **não** rodei: `npm run dev` com o app conversando com Supabase (não há projeto), a migration inteira, os grants, as políticas de RLS e qualquer teste em navegador.

## 3. Decisões técnicas
| Decisão | Motivo | Alternativa descartada |
|---|---|---|
| Regras em funções puras (`src/lib/tasks/service.ts`, `src/lib/auth/service.ts`, `src/lib/validation/*`) sobre interfaces `TaskStore` e `AuthGateway` | CLAUDE.md pede lógica testável sem rede; os testes usam um substituto em memória | Chamar o Supabase direto nas Server Actions |
| Server Actions (`src/app/tarefas/actions.ts`, `src/app/(auth)/actions.ts`) como única porta para o banco, sempre com a sessão do usuário | Validação no servidor (RN-10) e RLS aplicada em toda consulta; nenhuma chave de serviço no app | Cliente Supabase no navegador |
| Estado da tela T3 em um reducer puro (`src/lib/tasks/board-state.ts`) | Permite cobrir CA-14 e CA-22 por teste de unidade, como sugerem o PRD (PR-06) e a UX | Estado espalhado em `useState` nos componentes |
| Concluir/reabrir com `update ... where status <> novo` e, se nada mudou, leitura da tarefa (`setStatusIfChanged` + `findById`) | Distingue a repetição idempotente (CA-18: sucesso, sem evento `task_completed`) de tarefa inacessível (CA-19: falha) | Um único `update` sem filtro, que dispararia evento na repetição |
| Excluir com `delete ... returning id` (`remove`) | Sem linha devolvida, a RLS barrou ou a tarefa não existe: a ação falha e a interface mostra `tarefa.erro.excluir` (CA-21) | Tratar `delete` de 0 linhas como sucesso |
| Sem atualização otimista ao concluir, reabrir e excluir | PU-03 e tabela de estados da UX | Atualização otimista com reversão |
| Controles ocupados usam `aria-disabled` + bloqueio no handler, em vez de `disabled` | Mantém o foco no controle durante a operação (o atributo `disabled` tira o foco) | `disabled` nativo |
| Diálogo de exclusão com `<dialog>` + `showModal()`, montado só enquanto aberto; o foco de retorno é aplicado depois que o diálogo fecha | UX seção 3 (C1) e seção 5; com o modal aberto o resto da página fica inerte e não aceita foco | Biblioteca de modal |
| Falha ao registrar evento de tracking não derruba a operação (`track` em `service.ts`) | O evento é secundário; a tarefa já foi alterada | Propagar o erro ao usuário |
| Stack do `CLAUDE.md` sem dependência extra além de `@supabase/ssr` e `server-only` | Sessão por cookie no App Router | Gerenciar cookies manualmente |

## 4. Rastreabilidade
| Critério | Onde está implementado | Observação |
|---|---|---|
| CA-01 | `src/lib/auth/service.ts` `signUp`; `src/app/(auth)/actions.ts` `signUpAction`; `src/app/(auth)/cadastro/page.tsx` | Teste de unidade com gateway falso; não rodado contra Supabase Auth |
| CA-02 | `src/lib/validation/auth.ts` `validateSignUpCredentials`; `signUp` | Teste de unidade |
| CA-03 | `src/lib/validation/auth.ts` `isValidEmail`; `signUp` | Teste de unidade |
| CA-04 | `src/lib/auth/service.ts` `signIn`; `src/app/(auth)/AuthForm.tsx` | Teste de unidade |
| CA-05 | `src/app/(auth)/actions.ts` `signOutAction`; `src/app/tarefas/SignOutButton.tsx`; `src/proxy.ts` + `src/lib/auth/routes.ts` `resolveRouteRedirect` | Redirecionamento testado em `routes.test.ts`; encerramento da sessão depende do Supabase Auth, não verificado |
| CA-06 | `src/lib/validation/auth.ts` `normalizeEmail`; `signUp` (mapeia e-mail em uso) | Unicidade real é do Supabase Auth; aqui só normalização e mapeamento do erro |
| CA-07 | `src/lib/validation/task.ts` `validateTaskTitle`; `src/lib/tasks/service.ts` `createTask`; trigger `tasks_before_write` | Teste de unidade; trim do trigger conferido em transação desfeita |
| CA-08 | `validateTaskTitle`; `createTask`; CHECK `tasks_title_len_chk` | Teste de unidade |
| CA-09 | `validateTaskTitle` (`TASK_TITLE_MAX_LENGTH`); CHECK `tasks_title_len_chk` | Teste de unidade |
| CA-10 | trigger `tasks_before_write` (`limite_tarefas_excedido`); `createTask` (`isLimitError`) | Unidade com store falso; o limite no banco real não foi exercitado |
| CA-11 | `src/lib/tasks/service.ts` `listTasks`, `sortNewestFirst`; `src/lib/tasks/supabase-store.ts` `list`; `src/app/tarefas/TaskList.tsx` | Teste de unidade |
| CA-12 | `src/lib/tasks/board-state.ts` `deriveListView`; `TaskList.tsx` (estado vazio) | Teste de unidade do reducer |
| CA-13 | Políticas `tasks_select_own` etc. em `supabase/migrations/20261112000100_cria_tasks.sql` | **Não verificado**: RLS não pôde ser aplicada no Postgres local (seção 5) |
| CA-14 | `board-state.ts` (`load_started`, `load_failed`, `deriveListView`); `TaskList.tsx`; `TaskBoard.tsx` `handleRetry` | Lógica coberta por unidade; apresentação na tela não verificada |
| CA-15 | Sem grants nem políticas para `anon` (migration); `src/app/tarefas/actions.ts` `openTaskStore`; `src/proxy.ts` | **Não verificado** no banco (seção 5) |
| CA-16 | `service.ts` `setTaskStatus`; `supabase-store.ts` `setStatusIfChanged`; trigger grava `completed_at`; `TaskList.tsx` (caixa, risco, selo) | Unidade + trigger conferido em transação desfeita |
| CA-17 | idem CA-16 (reabrir zera `completed_at`) | Unidade + trigger conferido |
| CA-18 | `setTaskStatus` (ramo "nada mudou" + `findById`); trigger mantém a data original | Unidade + trigger conferido |
| CA-19 | Política `tasks_update_own`; `setTaskStatus` devolve falha; `board-state.ts` `task_update_failed` | Unidade simula a tarefa invisível; RLS real **não verificada** |
| CA-20 | `service.ts` `deleteTask`; `supabase-store.ts` `remove`; `actions.ts` `deleteTaskAction`; `board-state.ts` `task_deleted`; `src/app/tarefas/DeleteDialog.tsx` | Teste de unidade |
| CA-21 | Política `tasks_delete_own`; `deleteTask` devolve falha; `board-state.ts` `task_delete_failed` | Unidade simula a tarefa invisível; RLS real **não verificada** |
| CA-22 | `board-state.ts` (`delete_requested`, `delete_cancelled`); `DeleteDialog.tsx` (Cancelar e Esc); `TaskBoard.tsx` `handleDeleteCancel` | Lógica coberta por unidade; interação no navegador não verificada |

Eventos de `docs/03-dados.md` seção 3: `task_created` e `task_create_rejected` em `createTask`; `task_completed` e `task_reopened` em `setTaskStatus`; `task_deleted` em `deleteTask`. Todos gravam em `analytics_events` por `recordEvent` (`supabase-store.ts`).

## 5. Desvios e pendências
- **Desvios em relação a PRD / UX / dados**:
  - Nenhum desvio de modelo: as migrations seguem o SQL de `docs/03-dados.md`.
  - UX pede a caixa "desabilitada" durante a atualização; usei `aria-disabled` com bloqueio no handler (ver seção 3). O efeito para a pessoa é o mesmo, mas o atributo HTML é outro.
  - No erro ao excluir, o foco volta ao botão "Excluir" da tarefa. A UX não define o destino do foco nesse caso.
- **Não verificado (ambiente)**:
  - O usuário `smoke` do Postgres local não tem `CREATEROLE` e os papéis `anon` e `authenticated` não existem. `supabase/tests/setup_local_auth.sql` para com erro e as duas migrations falham em `revoke ... from anon, authenticated`. Por isso grants, RLS e os critérios CA-13, CA-15, CA-19 e CA-21 não foram verificados no banco. Para destravar, um superusuário precisa rodar: `create role anon nologin; create role authenticated nologin; grant anon, authenticated to smoke;`.
  - Ao tentar aplicar as migrations sem `--single-transaction`, a falha deixou objetos parciais no banco (`auth.users`, `auth.uid()`, `public.tasks`, `public.tasks_before_write()`, `public.analytics_events`, todos vazios). Removi esses objetos em seguida; o banco voltou a não ter tabelas. Restou o schema `auth` vazio, que o script de setup recria com `if not exists`. Os comandos da seção 2 já usam `--single-transaction` para que isso não se repita.
  - Não há teste de integração com o banco no repositório; os 76 testes são de unidade, com store e gateway em memória.
  - App nunca rodou contra Supabase Auth: cadastro, sessão por cookie, saída e unicidade de e-mail (CA-01, CA-04, CA-05, CA-06) dependem do comportamento real do serviço.
  - Tela, foco, diálogo modal, leitor de tela e layout responsivo não foram vistos em navegador (PR-06).
- **Não implementado**: nada do escopo do MVP. Fora do código, como previsto nos artefatos: rotina de retenção de 90 dias dos eventos e dashboards (docs/03-dados.md seções 4 e 5).
- **Dívidas técnicas**:
  - `src/lib/supabase/database.types.ts` foi escrito à mão; deve ser gerado pelo Supabase CLI quando houver projeto.
  - Falta teste de integração de RLS com `psql`/Postgres (depende dos papéis acima).
  - Meta de desempenho (lista em até 2 s) não foi medida.

## 6. Correções
| Ciclo | Bug | O que foi feito | Commit |
|---|---|---|---|
| — | — | Nenhum ciclo de correção até aqui | — |
