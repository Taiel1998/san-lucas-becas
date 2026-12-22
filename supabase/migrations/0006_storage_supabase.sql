-- SOLO Supabase (no corre en la demo local): bucket privado para la documentación.
-- Las descargas usan URLs firmadas de 60 segundos generadas por la aplicación.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 5242880, array['application/pdf','image/jpeg','image/png'])
on conflict (id) do nothing;
create policy "sube a su carpeta" on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "lee lo propio o es Fundacion" on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.mi_rol()) = 'ADMIN_FUNDACION'));
