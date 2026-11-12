-- Eventos de produto (docs/03-dados.md seções 1.3, 1.4, 1.5 e 3).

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

alter table public.analytics_events enable row level security;

create policy events_insert_own on public.analytics_events
  for insert to authenticated
  with check (user_id = (select auth.uid()));
-- sem política de select/update/delete: clientes não leem nem alteram eventos

create index events_name_created_idx on public.analytics_events (name, created_at);
create index events_user_created_idx on public.analytics_events (user_id, created_at);
