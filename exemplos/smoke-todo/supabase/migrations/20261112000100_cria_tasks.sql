-- Tabela de tarefas (US-02 a US-05), conforme docs/03-dados.md seções 1.2, 1.4 e 1.5.
-- Pré-requisitos (existem no Supabase; no Postgres local vêm de supabase/tests/setup_local_auth.sql):
-- schema auth, auth.users, auth.uid() e os papéis anon e authenticated.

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

-- RLS (RN-03, RN-10)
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

-- RN-06 (listagem mais recente primeiro) e RN-07 (contagem do limite)
create index tasks_user_created_idx on public.tasks (user_id, created_at desc);
