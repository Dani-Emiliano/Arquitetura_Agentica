-- SOMENTE para o Postgres local de teste. NÃO é migration e NÃO deve rodar no Supabase.
-- Cria os substitutos do que o Supabase já fornece: schema auth, auth.users mínima,
-- auth.uid() lendo request.jwt.claim.sub e os papéis anon e authenticated.
-- Rodar ANTES das migrations:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/setup_local_auth.sql
--
-- Criar papéis exige um usuário com CREATEROLE (ou superusuário). Se o usuário atual
-- não tiver esse atributo e os papéis não existirem, o script para com erro explicando.

create schema if not exists auth;

create table if not exists auth.users (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

do $$
declare
  role_name text;
  can_create boolean;
begin
  select rolsuper or rolcreaterole into can_create
  from pg_roles where rolname = current_user;

  foreach role_name in array array['anon', 'authenticated'] loop
    if not exists (select 1 from pg_roles where rolname = role_name) then
      if not can_create then
        raise exception
          'papel "%" não existe e o usuário "%" não pode criar papéis', role_name, current_user
          using hint = 'Peça a um superusuário: create role anon nologin; '
                       'create role authenticated nologin; '
                       'grant anon, authenticated to ' || current_user || ';';
      end if;
      execute format('create role %I nologin', role_name);
    end if;
  end loop;
end;
$$;

-- Permite "set local role authenticated" / "set local role anon" nos testes de RLS.
do $$
declare
  role_name text;
begin
  foreach role_name in array array['anon', 'authenticated'] loop
    if not pg_has_role(current_user, role_name, 'member') then
      execute format('grant %I to %I', role_name, current_user);
    end if;
  end loop;
end;
$$;

grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
