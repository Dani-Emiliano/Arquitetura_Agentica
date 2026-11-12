# Relatório de testes — smoke-todo (lista de tarefas)

> Artefato 05 do squad. Autor: tester. Entradas: docs/01 a 04 e o código (commit `bb8b828`; testes em `f293c4a`). Data: 2026-11-12.

Status: REPROVADO
Ciclo: 1
Bugs abertos: 2

Motivo do veredito: os 22 critérios passam nos testes, mas há um bug aberto de severidade média (BUG-001: "Sair" não encerra a sessão quando o provedor de autenticação falha). Há também um bug baixo (BUG-002), que sozinho não reprovaria. Enquanto os dois estiverem abertos, `npm run test` termina com erro (2 testes falham como evidência).

## 1. Plano de testes

Tipos usados:
- **unidade**: funções puras com substitutos em memória (testes do dev, em `src/lib/**`).
- **integração-banco**: Postgres 16 local, com as migrations aplicadas do zero num banco descartável a cada execução; comandos rodam como `authenticated` ou `anon` com `request.jwt.claim.sub`, do jeito que a RLS é exercitada no Supabase.
- **integração-serviço**: `src/lib/tasks/service.ts` (as regras chamadas pelas Server Actions) contra esse mesmo banco, por um `TaskStore` de teste que emite o SQL equivalente ao de `supabase-store.ts`.
- **integração-auth**: Server Actions reais, gateway real e `@supabase/supabase-js` real, por HTTP, contra um substituto local do Supabase Auth.
- **HTML**: componentes reais de T3 renderizados com `react-dom/server` a partir do reducer real (sem navegador).

| Critério | Tipo de teste | Arquivo de teste |
|---|---|---|
| CA-01 | integração-auth, unidade | `tests/integration/auth-actions.test.ts`, `src/lib/auth/service.test.ts` |
| CA-02 | integração-auth, unidade | `tests/integration/auth-actions.test.ts`, `src/lib/validation/auth.test.ts`, `src/lib/auth/service.test.ts` |
| CA-03 | integração-auth, unidade | `tests/integration/auth-actions.test.ts`, `src/lib/validation/auth.test.ts`, `src/lib/auth/service.test.ts` |
| CA-04 | integração-auth, unidade | `tests/integration/auth-actions.test.ts`, `src/lib/auth/service.test.ts` |
| CA-05 | integração-auth, integração-banco, unidade | `tests/integration/auth-actions.test.ts`, `tests/integration/db-tasks.test.ts`, `src/lib/auth/routes.test.ts` |
| CA-06 | integração-auth, unidade | `tests/integration/auth-actions.test.ts`, `src/lib/validation/auth.test.ts`, `src/lib/auth/service.test.ts` |
| CA-07 | integração-serviço, integração-banco, unidade | `tests/integration/tasks-service-db.test.ts`, `tests/integration/db-tasks.test.ts`, `src/lib/tasks/service.test.ts`, `src/lib/validation/task.test.ts` |
| CA-08 | integração-serviço, integração-banco, unidade | idem CA-07 |
| CA-09 | integração-serviço, integração-banco, unidade | idem CA-07 |
| CA-10 | integração-serviço, integração-banco, unidade | `tests/integration/tasks-service-db.test.ts`, `tests/integration/db-tasks.test.ts`, `src/lib/tasks/service.test.ts` |
| CA-11 | integração-serviço, integração-banco, HTML, unidade | `tests/integration/tasks-service-db.test.ts`, `tests/integration/db-tasks.test.ts`, `tests/integration/ui-render.test.ts`, `src/lib/tasks/service.test.ts` |
| CA-12 | integração-serviço, HTML, unidade | `tests/integration/tasks-service-db.test.ts`, `tests/integration/ui-render.test.ts`, `src/lib/tasks/board-state.test.ts` |
| CA-13 | integração-serviço, integração-banco | `tests/integration/tasks-service-db.test.ts`, `tests/integration/db-tasks.test.ts` |
| CA-14 | integração-auth (ação com `supabase-store` real e banco respondendo erro), integração-serviço, HTML, unidade | `tests/integration/auth-actions.test.ts`, `tests/integration/tasks-service-db.test.ts`, `tests/integration/ui-render.test.ts`, `src/lib/tasks/board-state.test.ts` |
| CA-15 | integração-banco, integração-serviço, integração-auth | `tests/integration/db-tasks.test.ts`, `tests/integration/tasks-service-db.test.ts`, `tests/integration/auth-actions.test.ts` |
| CA-16 | integração-serviço, integração-banco, unidade | `tests/integration/tasks-service-db.test.ts`, `tests/integration/db-tasks.test.ts`, `src/lib/tasks/service.test.ts` |
| CA-17 | integração-serviço, integração-banco, unidade | idem CA-16 |
| CA-18 | integração-serviço, integração-banco, unidade | idem CA-16 |
| CA-19 | integração-serviço, integração-banco, HTML, unidade | `tests/integration/tasks-service-db.test.ts`, `tests/integration/db-tasks.test.ts`, `tests/integration/ui-render.test.ts`, `src/lib/tasks/board-state.test.ts` |
| CA-20 | integração-serviço, integração-banco, HTML, unidade | idem CA-19 |
| CA-21 | integração-serviço, integração-banco, HTML, unidade | idem CA-19 |
| CA-22 | unidade (reducer) + HTML, como o PRD permite (PR-06) | `tests/integration/ui-render.test.ts`, `src/lib/tasks/board-state.test.ts` |

Casos extras (estados de UX, regras de dados, limites):
- **Migrations**: `setup_local_auth.sql` e as duas migrations aplicadas do zero a cada execução (`tests/integration/global-setup.ts`); se uma falhar, a suíte inteira falha.
- **RN-01**: trim de tab e quebras de linha; título conta caracteres, não bytes (120 letras acentuadas); 119 / 120 / 121; título não pode ser alterado depois de criado.
- **RN-02**: não cria tarefa em nome de outra pessoa; não troca o dono; apagar a pessoa apaga as tarefas (cascade).
- **RN-03**: RLS vale até para o dono das tabelas (`force row level security`); papel `authenticated` sem identidade não vê nem cria nada.
- **RN-04 / RN-05**: cliente não escolhe estado, `completed_at` nem `created_at`; estado fora de pendente/concluída recusado; reabrir tarefa já pendente não dá erro.
- **RN-07**: 199 → 200 passa, 201 recusa; limite é por pessoa; libera após excluir; 5 criações simultâneas com 199 tarefas resultam em exatamente 200.
- **RN-10**: entrada malformada direto na Server Action de cadastro é recusada.
- **`analytics_events`** (docs/03 seções 1.3, 1.4, 5): cinco eventos aceitos e vinculados a quem inseriu; cliente não lê, não altera, não exclui, não usa `returning`; não grava em nome de outro; `anon` não grava; nome fora da lista recusado; conteúdo de `properties` (falha: BUG-002).
- **Eventos da seção 3 de docs/03**: `task_created`, `task_create_rejected` (`title_invalid`, `limit_reached`), `task_completed`, `task_reopened`, `task_deleted` gravados no banco; sem `task_completed` na repetição idempotente; sem evento para quem tentou mexer em tarefa alheia.
- **Estados de UX (T3)**: carregando, vazio, erro com "Tentar novamente", repetindo a busca, erro junto à tarefa ao concluir e ao excluir, diálogo com "Cancelar" antes de "Excluir tarefa".
- **Estados de UX (T1/T2)**: mesma resposta para e-mail sem conta e senha errada (PU-04); entrada com e-mail em maiúsculas; erro genérico quando o banco responde erro ao criar, concluir e excluir.
- **Microcopy**: os 46 textos da seção 6 de docs/02-ux.md comparados, um a um, com `src/lib/messages.ts`.
- **Falha do provedor ao sair** (falha: BUG-001).

## 2. Execução

```
$ npm run test          (vitest run, commit f293c4a)
 Test Files  2 failed | 9 passed (11)
      Tests  2 failed | 148 passed (150)
   Duration  7.83s

Falhas:
 × tests/integration/auth-actions.test.ts > CA-05: se o provedor falhar ao sair, a sessão deste navegador é encerrada mesmo assim   -> BUG-001
 × tests/integration/db-analytics.test.ts > DADOS-5: properties só aceita a chave reason com os valores fixos da seção 3            -> BUG-002
```
Dos 150 testes, 76 são os de unidade do dev (todos passam) e 74 são novos (72 passam, 2 falham).

Lint / tipos / build:
- `npm run lint` (`eslint .`): sem erros nem avisos.
- `npm run typecheck` (`tsc --noEmit`): sem erros.
- `npm run build`: `Compiled successfully`; rotas `/`, `/cadastro`, `/entrar`, `/tarefas` dinâmicas e `Proxy (Middleware)`.
- `npm run test`: **falha** (código de saída 1) pelos 2 testes acima.

Migrations no banco principal (`smoke_todo`), aplicadas à mão com os comandos da seção 2 de docs/04-dev-notes.md, agora que os papéis `anon` e `authenticated` existem:
```
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/setup_local_auth.sql                                         -> exit 0
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f supabase/migrations/20261112000100_cria_tasks.sql      -> exit 0
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f supabase/migrations/20261112000200_cria_analytics_events.sql -> exit 0
```
Resultado conferido com `\d+ public.tasks` e `\dp`: 3 CHECKs, FK com cascade, trigger, RLS forçada com 4 políticas em `tasks`, 1 política de inserção em `analytics_events`, grants por coluna como em docs/03. As tabelas ficaram criadas e vazias em `smoke_todo`.

Verificação manual complementar (app compilado, `next start`, sem variáveis do Supabase, `curl`):
```
/         -> 307 /entrar
/tarefas  -> 307 /entrar
/entrar   -> 200
/cadastro -> 200  (html lang="pt-BR", h1 "smoke-todo", h2 "Criar conta", rótulos E-mail e Senha ligados aos campos, dica de senha, botão "Criar conta")
```

Ambiente:
- **Banco**: PostgreSQL 16.15 local. A suíte cria o banco `smoke_todo_vitest_<pid>`, aplica setup e migrations, e o apaga no fim; não toca nos dados de `smoke_todo`. `auth.users` e `auth.uid()` são os substitutos de `supabase/tests/setup_local_auth.sql`. Acesso por `psql` (não há driver de Postgres no projeto).
- **Simulado**: Supabase Auth (substituto HTTP local em `tests/integration/helpers/auth-stub.ts`, que compara e-mail como texto exato); PostgREST (não existe: o `TaskStore` de teste emite o SQL equivalente; nas ações, `/rest/v1/*` só responde erro 500); cookies e `redirect` do Next.js (trocados por um pote em memória e por uma exceção com o destino).
- **Ausente**: navegador, Supabase real (local ou nuvem), Docker.

## 3. Resultado por critério de aceite

| Critério | Resultado | Evidência | Bug |
|---|---|---|---|
| CA-01 | APROVADO | `auth-actions` "CA-01": `signUpAction` redireciona para `/tarefas`, conta criada no Auth simulado, cookie de sessão gravado, `getCurrentUser` devolve a pessoa. Auth real não exercitado (seção 5). | — |
| CA-02 | APROVADO | `auth-actions` "CA-02": erro `password_short`, nenhuma chamada de cadastro ao provedor, nenhuma conta, nenhum cookie. Texto "Senha curta demais. Use pelo menos 8 caracteres." conferido com a UX. | — |
| CA-03 | APROVADO | `auth-actions` "CA-03": "ana@" devolve `email_invalid`, nenhuma chamada ao provedor, nenhuma conta. | — |
| CA-04 | APROVADO | `auth-actions` "CA-04" (2 testes): senha errada e e-mail sem conta devolvem `credentials`; nenhum cookie de sessão, nenhuma sessão nova no provedor, `getCurrentUser` nulo. | — |
| CA-05 | APROVADO | `auth-actions` "CA-05: ao sair...": redireciona para `/entrar`, cookie removido, sessão revogada no provedor, as 4 ações de tarefas redirecionam para `/entrar` sem chegar ao banco; `db-tasks` "CA-15": `anon` sem acesso. Vale para o fluxo normal; com o provedor falhando, ver BUG-001. | BUG-001 |
| CA-06 | APROVADO | `auth-actions` "CA-06" (2 testes): com conta "Ana@Exemplo.com", "ana@exemplo.com" é recusado com `email_in_use` e continua 1 conta; o inverso também. O Auth simulado diferencia maiúsculas, então passa só porque o app normaliza o e-mail. | — |
| CA-07 | APROVADO | `tasks-service-db` "CA-07": no banco fica `title='Comprar pão'`, `status='pending'`, `completed_at` nulo, `user_id` de quem criou. | — |
| CA-08 | APROVADO | `tasks-service-db` "CA-08": vazio, espaços e tab/quebra devolvem `title_required`, 0 tarefas no banco; `db-tasks` "CA-08": o CHECK também recusa. | — |
| CA-09 | APROVADO | `tasks-service-db` "CA-09": 119 e 120 salvos, 121 devolve `title_too_long`; `db-tasks` "CA-09" (2 testes): mesmo limite no banco, contado após o trim e em caracteres. | — |
| CA-10 | APROVADO | `tasks-service-db` "CA-10": com 199 a 200ª entra; a 201ª devolve `limit_reached` e continuam 200; `db-tasks` "CA-10" (3 testes): erro `limite_tarefas_excedido`, limite por pessoa, criações simultâneas param em 200. | — |
| CA-11 | APROVADO | `tasks-service-db` "CA-11": 3 tarefas criadas em momentos distintos voltam da mais recente para a mais antiga, com título e estado; `ui-render` "CA-11": 3 itens na ordem, caixa marcada e selo "Concluída" só na concluída. | — |
| CA-12 | APROVADO | `tasks-service-db` "CA-12": lista vazia; `ui-render` "CA-12": "Você ainda não tem tarefas" e a orientação para criar a primeira, sem contador. | — |
| CA-13 | APROVADO | `tasks-service-db` "CA-13" e `db-tasks` "CA-13": Ana recebe só as 2 dela, Bia só a dela; nem pelo id a tarefa alheia aparece. | — |
| CA-14 | APROVADO | `auth-actions` "CA-14": `listTasksAction` com sessão e banco respondendo 500 devolve falha sem lista; `ui-render` "CA-14" (3 testes): mensagem "Não foi possível carregar suas tarefas.", botão "Tentar novamente", nenhum item da lista anterior. O clique no botão não foi exercitado em navegador. | — |
| CA-15 | APROVADO | `db-tasks` "CA-15" (2 testes): `anon` recebe `permission denied` ao ler, criar, alterar e excluir; `authenticated` sem identidade recebe 0 linhas; `auth-actions` "CA-15": sem sessão a ação redireciona sem consultar o banco. | — |
| CA-16 | APROVADO | `tasks-service-db` "CA-16" e `db-tasks` "CA-16": estado `completed`, `completed_at` preenchido e posterior à criação. | — |
| CA-17 | APROVADO | `tasks-service-db` "CA-17" e `db-tasks` "CA-17": volta a `pending`, `completed_at` nulo. | — |
| CA-18 | APROVADO | `tasks-service-db` "CA-18" e `db-tasks` "CA-18": sem erro, continua concluída, data original preservada, sem segundo evento `task_completed`. | — |
| CA-19 | APROVADO | `tasks-service-db` "CA-19" (2 testes) e `db-tasks` "CA-19": Bia altera 0 linhas, o serviço devolve falha e as linhas da Ana ficam idênticas (inclusive `updated_at`); `ui-render` "CA-19": erro junto à tarefa. | — |
| CA-20 | APROVADO | `tasks-service-db` "CA-20" e `db-tasks` "CA-20": a tarefa some do banco e da lista; `ui-render` "CA-20": item sai e o diálogo fecha. | — |
| CA-21 | APROVADO | `tasks-service-db` "CA-21" e `db-tasks` "CA-21": Bia exclui 0 linhas (também em exclusão em massa), a tarefa continua na lista da Ana; `ui-render` "CA-21": erro junto à tarefa. | — |
| CA-22 | APROVADO | `ui-render` "CA-22" e `board-state.test.ts`: cancelar fecha o diálogo e a tarefa continua na lista. Coberto pela lógica, como o PRD permite; clique em "Cancelar" e tecla Esc não foram exercitados em navegador. | — |

Resumo: 22 aprovados, 0 reprovados, 0 não verificados, de 22.

Alcance das aprovações: CA-01, CA-04, CA-05 e CA-06 foram aprovados contra um Auth simulado, e CA-07 a CA-21 contra o banco real com SQL equivalente ao do PostgREST. Nenhum critério foi exercitado contra um projeto Supabase de verdade nem em navegador (seção 5).

## 4. Bugs

### BUG-001 — "Sair" não encerra a sessão quando o provedor de autenticação falha
- Situação: aberto
- Severidade: média
- Critério: CA-05
- Passos: 1. Entrar com uma conta. 2. Deixar o Supabase Auth indisponível (resposta 500 em `/auth/v1/logout`, ou rede fora). 3. Ativar "Sair".
- Esperado: CA-05, "a sessão é encerrada e o acesso às tarefas deixa de ser possível"; ou, se não der para encerrar, uma mensagem de erro (a UX só define "Saindo..." seguido de redirecionamento para `/entrar`).
- Obtido: a ação redireciona para `/entrar` sem mensagem, mas o cookie de sessão `sb-...-auth-token` continua no navegador. Com a rede fora, a tela de entrada aparece como se a saída tivesse dado certo; quando o Auth volta, `getCurrentUser()` devolve a pessoa de novo e `/tarefas` abre sem pedir senha (observado em execução avulsa: usuário nulo durante a queda, usuário de volta em seguida).
- Evidência: `tests/integration/auth-actions.test.ts` › "CA-05: se o provedor falhar ao sair, a sessão deste navegador é encerrada mesmo assim" falha com `expected [ 'sb-127-auth-token' ] to deeply equal []`. Suspeito: `src/app/(auth)/actions.ts:57-66` (`signOutAction` registra o erro de `supabase.auth.signOut()` e redireciona; nesse caso o supabase-js não remove a sessão local).

### BUG-002 — `analytics_events.properties` aceita qualquer conteúdo, inclusive dado pessoal
- Situação: aberto
- Severidade: baixa
- Critério: nenhum CA; regra de dados de docs/03-dados.md, seção 1.3 ("só chaves da seção 3") e seção 5 ("`properties` só aceita `reason` com valores fixos")
- Passos: 1. Aplicar as migrations. 2. Como `authenticated` com um `sub` válido, executar `insert into public.analytics_events (name, properties) values ('task_created', '{"email":"ana@exemplo.com","titulo":"Comprar pão"}')`. 3. Repetir com `('task_create_rejected', '{"reason":"texto livre qualquer"}')`.
- Esperado: as duas inserções recusadas; só `{}` ou `{"reason": "title_invalid" | "limit_reached"}` aceitos.
- Obtido: as duas inserções são aceitas.
- Evidência: `tests/integration/db-analytics.test.ts` › "DADOS-5: properties só aceita a chave reason com os valores fixos da seção 3" falha. `supabase/migrations/20261112000200_cria_analytics_events.sql` não tem CHECK em `properties`. Observação: o SQL de exemplo de docs/03 também não tem; a migration segue o SQL, mas não a regra escrita na tabela e na seção de privacidade. O app em si só envia `reason` (`src/lib/tasks/service.ts`); o desvio só aparece em acesso direto ao banco.

## 5. Riscos e lacunas
- **Supabase Auth real nunca foi exercitado.** Criação de conta, unicidade de e-mail, emissão e revogação de sessão (CA-01, CA-04, CA-05, CA-06) foram testadas contra um substituto que eu escrevi a partir do protocolo que o supabase-js usa. Depende também de configuração do projeto: com confirmação de e-mail ligada, `signUp` devolve o erro genérico (o app exige sessão logo após o cadastro, PR-02).
- **`src/lib/tasks/supabase-store.ts` só rodou no caminho de erro.** Não há PostgREST; os critérios de tarefas passaram com um `TaskStore` de teste que emite o SQL equivalente. A tradução das chamadas do supabase-js (`.insert().select().single()`, `.update().neq().maybeSingle()`, `.delete().select()`) em requisições reais não foi executada com sucesso em nenhum teste. Vale um teste contra um projeto Supabase antes de publicar.
- **Nada foi visto em navegador** (PR-06): cliques, tecla Esc, `<dialog>` modal, foco após cada ação, teclado, contraste, alvos de toque, zoom e leitor de tela. CA-14 e CA-22 foram cobertos por reducer e HTML renderizado; a ligação dos botões aos handlers em `TaskBoard.tsx` e `AuthForm.tsx` não foi exercitada.
- **Com os dois bugs abertos, `npm run test` falha**, então o item 2 da definição de pronto não é atendido nem para o bug baixo. Se a decisão for não corrigir BUG-002, a regra de docs/03 precisa mudar (agente de dados) e o teste DADOS-5 sai junto.
- **Título só com espaços não ASCII passa direto no banco.** O app usa o `trim` do JavaScript; o banco remove só espaço, tab e quebras de linha, como docs/03 especifica. Um insert direto (fora da Server Action) com título de dois espaços não separáveis (U+00A0) foi aceito em execução avulsa. Não registrei como bug porque segue o documento de dados; fica para o agente de dados decidir.
- **Ramo `user_id_imutavel` do trigger não foi alcançado**: os grants de coluna recusam a troca de dono antes (testado), e o dono das tabelas não enxerga linhas por causa da RLS forçada.
- **Não testado**: queries M1 a M5 de docs/03 seção 4 (não há papel de análise), rotina de retenção de 90 dias (fora do MVP), meta de 2 s para a lista (não medida), renovação e expiração de sessão no `src/proxy.ts`.
- **Estado do banco principal**: as migrations foram aplicadas em `smoke_todo` neste ciclo. Como não são idempotentes, reaplicá-las ali falha com "already exists"; a suíte usa banco descartável e não depende disso.
