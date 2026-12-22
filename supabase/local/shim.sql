-- SOLO modo demo local (PGlite) y pruebas. Imita lo que Supabase ya trae: los roles
-- anon/authenticated, auth.users y auth.uid(). No se ejecuta en un proyecto Supabase.
do $$ begin
  if not exists (select from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  encrypted_password text not null,
  email_confirmed_at timestamptz,
  raw_user_meta_data jsonb not null default '{}',
  demo_code text
);
create function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

create schema demo;
create table demo.files (path text primary key, owner uuid not null, data text not null);
create function demo.hash(p text) returns text language sql immutable as
$$ select encode(sha256(convert_to('san-lucas-demo:' || p, 'utf8')), 'hex') $$;
