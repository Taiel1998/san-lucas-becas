-- SOLO pruebas en el Supabase local (`supabase start`). Permite cargar seed_demo.sql sobre el
-- Auth verdadero: completa lo que el servicio de ingreso espera de cada cuenta. No va a producción.
create schema demo;
create function demo.hash(p text) returns text language sql as $$ select extensions.crypt(p, extensions.gen_salt('bf', 6)) $$;
create function demo.completar_usuario() returns trigger language plpgsql as $$
begin
  new.id := coalesce(new.id, gen_random_uuid());
  new.instance_id := '00000000-0000-0000-0000-000000000000'; new.aud := 'authenticated'; new.role := 'authenticated';
  new.created_at := now(); new.updated_at := now(); new.raw_app_meta_data := '{"provider":"email","providers":["email"]}';
  new.confirmation_token := ''; new.recovery_token := ''; new.email_change := ''; new.email_change_token_new := '';
  return new;
end $$;
create trigger demo_completar_usuario before insert on auth.users for each row execute function demo.completar_usuario();
create table demo.files (path text primary key, owner uuid not null, data text not null);
