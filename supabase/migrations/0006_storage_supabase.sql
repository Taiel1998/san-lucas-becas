-- SOLO Supabase (no corre en la demo local): bucket privado para la documentación.
-- Las descargas usan URLs firmadas de 60 segundos generadas por la aplicación.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 5242880, array['application/pdf','image/jpeg','image/png'])
on conflict (id) do nothing;
create policy "sube a su carpeta" on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "lee lo propio o es Fundacion" on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.mi_rol()) = 'ADMIN_FUNDACION'));
-- PostgreSQL deja que cualquiera ejecute una función nueva: se cierran las que 0005 creó
-- después de su revocación general, y las que se creen de acá en adelante.
revoke execute on function public.es_mi_postulacion(uuid), public.charla_reservada(uuid), public.es_mi_beca(uuid), public.es_de_mi_celula(uuid) from public, anon;
alter default privileges revoke execute on functions from public, anon;
