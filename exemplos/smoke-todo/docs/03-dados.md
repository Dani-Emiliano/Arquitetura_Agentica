# Dados: smoke-todo (lista de tarefas)

Origem: `docs/01-prd.md` (v1) e `CLAUDE.md`. Banco: Postgres 16 compatível com Supabase. Todo SQL abaixo está **não executado**; o dev o transforma em migration em `supabase/migrations/`. Não há schema nem migrations anteriores no repositório, então tudo é criação inicial (sem risco para dados existentes).

## 1. Modelo de dados

### 1.1 Entidades

- **Usuário**: já existe em `auth.users` (Supabase Auth). Guarda e-mail e senha com hash. E-mail único sem diferenciar maiúsculas e senha mínima de 8 caracteres (RN-08) são garantidos pelo Auth e pela validação no servidor (RN-10); não se cria tabela `profiles`, pois o PRD não pede nenhum outro dado do usuário (US-01).
- **Tarefa** (`tasks`): título, estado, data de conclusão, dono (US-02 a US-05).
- **Evento de produto** (`analytics_events`): registro de uso para as métricas da seção 2. Necessário porque a exclusão é definitiva (RN-09) e a recusa de criação não deixa rastro em `tasks`.

```mermaid
erDiagram
    AUTH_USERS ||--o{ TASKS : "possui (RN-02)"
    AUTH_USERS ||--o{ ANALYTICS_EVENTS : "gera"
    TASKS {
        uuid id PK
        uuid user_id FK
        text title
        text status
        timestamptz completed_at
        timestamptz created_at
        timestamptz updated_at
    }
    ANALYTICS_EVENTS {
        uuid id PK
        text name
        uuid user_id
        jsonb properties
        timestamptz created_at
    }
```

### 1.2 Tabela `tasks` (US-02, US-03, US-04, US-05)

| Coluna | Tipo | Nulo | Padrão | Restrição | Origem |
|---|---|---|---|---|---|
| id | uuid | não | `gen_random_uuid()` | PK | convenção |
| user_id | uuid | não | `auth.uid()` | FK `auth.users(id)` `ON DELETE CASCADE`; imutável (trigger) | RN-02 |
| title | text | não | | CHECK: 1 a 120 caracteres e sem espaços nas pontas; trigger aplica trim | RN-01, CA-07 a CA-09 |
| status | text | não | `'pending'` | CHECK em `('pending','completed')` | RN-04 |
| completed_at | timestamptz | sim | | CHECK: preenchido se e somente se `status = 'completed'` | RN-05 |
| created_at | timestamptz | não | `now()` | | RN-06 |
| updated_at | timestamptz | não | `now()` | atualizado por trigger | convenção |

Regras garantidas pelo banco (RN-10: independem da interface):

| Regra | Mecanismo | Origem |
|---|---|---|
| Título 1 a 120 após trim, só espaços é inválido | trigger faz `btrim` (espaço, tab, quebras de linha); CHECK valida o resultado | RN-01, CA-08, CA-09 |
| Dono fixo | `user_id` com `NOT NULL`, FK, trigger recusa alterar, e update só liberado para a coluna `status` (GRANT) | RN-02 |
| Isolamento entre usuários | RLS (seção 1.4) | RN-03, CA-13, CA-15, CA-19, CA-21 |
| Nasce pendente | trigger de insert força `status='pending'` e `completed_at=null` | RN-04 |
| Concluir registra data, reabrir limpa, repetir não gera erro | trigger de update: ao concluir tarefa pendente grava `now()`; se já concluída mantém a data original; ao reabrir zera | RN-05, CA-16 a CA-18 |
| Máximo de 200 tarefas por usuário | trigger de insert conta as tarefas do usuário (com lock consultivo por usuário contra criações simultâneas) e levanta `limite_tarefas_excedido` | RN-07, CA-10 |

SQL (não executado):

```sql
-- Migration proposta: supabase/migrations/<timestamp>_cria_tasks.sql  (NÃO EXECUTADO)
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid()
               references auth.users (id) on delete cascade,
  title        text not null,
  status       text not null default 'pending',
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint tasks_title_len_chk
    check (char_length(title) between 1 and 120
           and title = btrim(title, E' \t\r\n')),                   -- RN-01
  constraint tasks_status_chk
    check (status in ('pending', 'completed')),                     -- RN-04
  constraint tasks_completed_at_chk
    check ((status = 'completed') = (completed_at is not null))     -- RN-05
);

create or replace function public.tasks_before_write()
returns trigger
language plpgsql
as $$
begin
  new.title := btrim(new.title, E' \t\r\n');                        -- RN-01

  if tg_op = 'INSERT' then
    new.status := 'pending';                                        -- RN-04
    new.completed_at := null;
    new.created_at := now();
    new.updated_at := now();
    -- RN-07: serializa criações do mesmo usuário e confere o limite
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
    if (select count(*) from public.tasks where user_id = new.user_id) >= 200 then
      raise exception 'limite_tarefas_excedido'
        using errcode = 'P0001', hint = 'Limite de 200 tarefas por usuário';
    end if;
  else
    if new.user_id is distinct from old.user_id then                -- RN-02
      raise exception 'user_id_imutavel' using errcode = 'P0001';
    end if;
    new.created_at := old.created_at;
    new.updated_at := now();
    if new.status = 'completed' then                                -- RN-05
      new.completed_at := case when old.status = 'completed'
                               then old.completed_at else now() end;
    else
      new.completed_at := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger tasks_before_write
  before insert or update on public.tasks
  for each row execute function public.tasks_before_write();

-- Edição de título está fora do MVP (PRD seção 3): só status pode ser atualizado
revoke all on public.tasks from anon, authenticated;
grant select, insert (title), delete on public.tasks to authenticated;
grant update (status) on public.tasks to authenticated;
```

Observação: `insert (title)` faz o cliente informar só o título; `user_id` vem de `auth.uid()` e o restante dos padrões/trigger. O trigger roda com os privilégios do chamador, mas só altera `NEW`, então os grants de coluna não o bloqueiam.

### 1.3 Tabela `analytics_events` (métricas da seção 2)

| Coluna | Tipo | Nulo | Padrão | Restrição | Origem |
|---|---|---|---|---|---|
| id | uuid | não | `gen_random_uuid()` | PK | convenção |
| name | text | não | | CHECK nos nomes da seção 3 | seção 3 |
| user_id | uuid | não | `auth.uid()` | sem FK (o evento pode sobreviver como dado anônimo agregado; ver seção 5) | métricas M2, M4, M5 |
| properties | jsonb | não | `'{}'` | só chaves da seção 3 | seção 3 |
| created_at | timestamptz | não | `now()` | | convenção |

```sql
create table public.analytics_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid(),
  name        text not null check (name in
                ('task_created','task_completed','task_reopened',
                 'task_deleted','task_create_rejected')),
  properties  jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

revoke all on public.analytics_events from anon, authenticated;
grant insert (name, properties) on public.analytics_events to authenticated;
```

### 1.4 Acesso e RLS (RN-03, RN-10)

| Tabela | Quem lê | Quem grava |
|---|---|---|
| tasks | dono autenticado (só as próprias linhas) | dono autenticado: insere, conclui/reabre, exclui as próprias |
| analytics_events | ninguém pelo cliente; só `service_role` / papel de análise (dashboards) | dono autenticado só insere eventos próprios |
| anon (sem login) | nada | nada (CA-15) |

```sql
alter table public.tasks enable row level security;
alter table public.tasks force row level security;

create policy tasks_select_own on public.tasks
  for select to authenticated
  using (user_id = (select auth.uid()));                -- RN-03, CA-13

create policy tasks_insert_own on public.tasks
  for insert to authenticated
  with check (user_id = (select auth.uid()));          -- RN-02

create policy tasks_update_own on public.tasks
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));          -- RN-03, CA-19

create policy tasks_delete_own on public.tasks
  for delete to authenticated
  using (user_id = (select auth.uid()));               -- RN-03, CA-21

alter table public.analytics_events enable row level security;

create policy events_insert_own on public.analytics_events
  for insert to authenticated
  with check (user_id = (select auth.uid()));
-- sem política de select/update/delete: clientes não leem nem alteram eventos
```

Sem política para `anon`, e sem grants a `anon`, usuário não autenticado não lê nada (CA-15). Para o Postgres local de teste: o setup de teste cria `auth.uid()` lendo `request.jwt.claim.sub`, uma tabela mínima `auth.users(id uuid primary key)` e os papéis `anon` e `authenticated`; os testes de RLS usam `set local role authenticated` + `set_config('request.jwt.claim.sub', ...)`. Isso é só do ambiente de teste, não entra na migration.

### 1.5 Índices

| Índice | Consulta que justifica | Origem |
|---|---|---|
| `tasks_user_created_idx` em `tasks (user_id, created_at desc)` | listar as tarefas do usuário da mais recente para a mais antiga e contar o limite de 200 | RN-06, RN-07, US-03 |
| `events_name_created_idx` em `analytics_events (name, created_at)` | queries M2, M4, M5 filtram por evento e período | seção 4 |
| `events_user_created_idx` em `analytics_events (user_id, created_at)` | usuários ativos por semana (M2) | seção 4 |

```sql
create index tasks_user_created_idx on public.tasks (user_id, created_at desc);
create index events_name_created_idx on public.analytics_events (name, created_at);
create index events_user_created_idx on public.analytics_events (user_id, created_at);
```

A PK de `tasks` basta para atualizar/excluir por `id`. Não há índice em `status` (sem filtros no MVP).

## 2. Métricas

Resultado esperado do PRD: a pessoa cria conta, registra, conclui e remove tarefas sozinha, vendo só as suas. A métrica de sucesso do PRD (todos os CA aprovados) é de qualidade e vem de `docs/05-test-report.md`, não de dados de uso; as métricas abaixo medem o uso real depois do lançamento.

| ID | Métrica | Definição | Fórmula | Fonte |
|---|---|---|---|---|
| M1 (principal) | Taxa de ativação em 7 dias | Cadastros que concluíram ao menos uma tarefa em até 7 dias do cadastro (provam o ciclo conta, criar, concluir sozinhos) | usuários com `min(tasks.completed_at) <= auth.users.created_at + 7 dias` ÷ cadastros da coorte | `auth.users`, `tasks` |
| M2 | Usuários ativos semanais | Usuários distintos com ao menos um evento de tarefa na semana | `count(distinct user_id)` por semana | evento `task_created`, `task_completed`, `task_reopened`, `task_deleted` |
| M3 | Taxa de conclusão | Das tarefas existentes, quantas estão concluídas | tarefas com `status='completed'` ÷ tarefas | `tasks` |
| M4 | Taxa de bloqueio por limite | Usuários que bateram o limite de 200 no período, sobre os ativos; valida a premissa PR-03 | usuários com `task_create_rejected` e `reason='limit_reached'` ÷ M2 | evento `task_create_rejected` |
| M5 | Tarefas excluídas por criada | Proporção de exclusões sobre criações; sinaliza se a exclusão definitiva (PR-05) pesa ou se falta edição | eventos `task_deleted` ÷ eventos `task_created` | eventos `task_deleted`, `task_created` |

## 3. Eventos de tracking

Disparados pelo servidor (Server Action / rota), depois que a operação teve sucesso, exceto `task_create_rejected`. Nomes em `snake_case`, passado, sem dado pessoal e sem título de tarefa. O `user_id` (coluna, não propriedade) é um UUID opaco.

| Evento | Quando dispara | Propriedades | Alimenta |
|---|---|---|---|
| `task_created` | tarefa criada com sucesso (US-02) | nenhuma | M2, M5 |
| `task_completed` | transição pendente para concluída (US-04); não dispara na repetição idempotente (CA-18) | nenhuma | M2 |
| `task_reopened` | transição concluída para pendente (US-04) | nenhuma | M2 |
| `task_deleted` | exclusão confirmada e executada (US-05, RN-09) | nenhuma | M2, M5 |
| `task_create_rejected` | criação recusada pelo servidor (RN-01, RN-07) | `reason`: `title_invalid` ou `limit_reached` | M4 |

Cadastro e M1 usam `auth.users.created_at` e `tasks.completed_at`, sem evento próprio. M3 usa só `tasks`.

## 4. Queries e dashboards

SQL não executado; roda com papel de análise/`service_role` (ignora RLS), nunca no cliente.

```sql
-- M1: ativação em 7 dias, por semana de cadastro (principal)
select date_trunc('week', u.created_at)::date as semana_cadastro,
       count(*) as cadastros,
       count(*) filter (where exists (
         select 1 from public.tasks t
         where t.user_id = u.id and t.completed_at is not null
           and t.completed_at <= u.created_at + interval '7 days')) as ativados,
       round(100.0 * count(*) filter (where exists (
         select 1 from public.tasks t
         where t.user_id = u.id and t.completed_at is not null
           and t.completed_at <= u.created_at + interval '7 days'))
         / nullif(count(*), 0), 1) as taxa_ativacao_pct
from auth.users u
group by 1 order by 1 desc;
```

Limitação de M1: se o usuário excluir a tarefa concluída, ela some de `tasks`; por isso o resultado é um piso. Se isso distorcer, usar o evento `task_completed` (ver pendências).

```sql
-- M2: usuários ativos por semana
select date_trunc('week', created_at)::date as semana,
       count(distinct user_id) as usuarios_ativos
from public.analytics_events
where name in ('task_created','task_completed','task_reopened','task_deleted')
group by 1 order by 1 desc;

-- M3: taxa de conclusão
select count(*) as tarefas,
       count(*) filter (where status = 'completed') as concluidas,
       round(100.0 * count(*) filter (where status = 'completed')
             / nullif(count(*), 0), 1) as taxa_conclusao_pct
from public.tasks;

-- M4: taxa de bloqueio por limite, por semana
with ativos as (
  select date_trunc('week', created_at)::date as semana, count(distinct user_id) as n
  from public.analytics_events
  where name in ('task_created','task_completed','task_reopened','task_deleted')
  group by 1),
bloqueados as (
  select date_trunc('week', created_at)::date as semana, count(distinct user_id) as n
  from public.analytics_events
  where name = 'task_create_rejected' and properties->>'reason' = 'limit_reached'
  group by 1)
select a.semana, coalesce(b.n, 0) as bloqueados, a.n as ativos,
       round(100.0 * coalesce(b.n, 0) / a.n, 1) as taxa_bloqueio_pct
from ativos a left join bloqueados b using (semana)
order by a.semana desc;

-- M5: exclusões por criação, por semana
select date_trunc('week', created_at)::date as semana,
       count(*) filter (where name = 'task_deleted') as excluidas,
       count(*) filter (where name = 'task_created') as criadas,
       round(1.0 * count(*) filter (where name = 'task_deleted')
             / nullif(count(*) filter (where name = 'task_created'), 0), 2) as razao
from public.analytics_events
group by 1 order by 1 desc;
```

Painéis:
1. **Ativação (M1)**: tabela e linha por semana de cadastro (painel principal).
2. **Uso semanal (M2)**: barras de usuários ativos por semana.
3. **Conclusão (M3)**: número único e tendência.
4. **Limite e exclusão (M4, M5)**: duas linhas por semana, para revisar PR-03 e PR-05.

## 5. Privacidade e retenção

| Dado | Pessoal? | Por que é necessário | Retenção |
|---|---|---|---|
| E-mail (`auth.users`) | sim | identificar a conta e entrar (US-01, RN-08) | enquanto a conta existir |
| Senha | sim, sensível | autenticação; só hash, gerenciado pelo Supabase Auth, nunca em texto puro (requisito de segurança) | enquanto a conta existir |
| Título da tarefa | pode conter dado pessoal digitado pela pessoa | é o conteúdo da tarefa (US-02) | até exclusão definitiva (RN-09) ou da conta (cascade) |
| `user_id` em `analytics_events` | pseudônimo (UUID) | contar usuários distintos (M2, M4) | 90 dias; depois apagar ou agregar |

- Eventos não levam e-mail, título nem texto livre; `properties` só aceita `reason` com valores fixos.
- Como o PRD não define exclusão de conta, não há fluxo para isso no MVP. Se existir, as tarefas somem por cascade e os eventos devem ser apagados por `user_id`.
- Rotina de retenção: `delete from public.analytics_events where created_at < now() - interval '90 days';` (não executado; agendamento fora do MVP).
- Não se coleta IP, user agent nem dispositivo.

## 6. Premissas e pendências

**Premissas**
- Os limites de 200 tarefas e 120 caracteres (PR-03) estão no banco; mudar exige nova migration com `CHECK` e trigger.
- Sem edição de título (PR-05, PRD seção 3): o grant permite atualizar só `status`. Se a edição entrar, liberar `update (title, status)`; o trigger já recorta o título.
- Usar a tabela `analytics_events` no próprio Postgres, em vez de ferramenta externa, mantém o teste de fumaça sem serviços adicionais; escolha desta especificação, não do PRD.
- Retenção de 90 dias dos eventos é proposta minha, sem confirmação do dono do produto.
- Metas numéricas para M1 a M5 não existem no PRD; as métricas só medem, sem alvo.
- Unicidade de e-mail sem diferenciar caixa (CA-06) e senha mínima (CA-02) ficam com o Supabase Auth mais validação no servidor; no Postgres local de teste, `auth.users` é um substituto mínimo e não reproduz essas regras (testar na camada de validação em função pura).
- CA-14 e CA-22 são de interface e não dependem deste modelo.

**Pendências**
- O template `template-dados.md` e o `guia-eventos.md` não puderam ser lidos (permissão negada); o documento segue as 6 seções obrigatórias do método.
- Dono do produto: confirma a retenção de 90 dias dos eventos e o uso do `user_id` pseudônimo neles?
- M1 como piso (tarefa concluída e depois excluída some): aceitável, ou prefere medir por evento `task_completed`?
- Quem consome os dashboards e com qual papel de banco (no teste de fumaça, `psql` direto).

**Histórico de revisões**
- v1: versão inicial, sem schema prévio.
