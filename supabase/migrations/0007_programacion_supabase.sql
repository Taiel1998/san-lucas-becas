-- SOLO Supabase, opcional: tareas automáticas con pg_cron (activar la extensión en
-- Database > Extensions). No se probó en la demo local, que no tiene pg_cron.
create extension if not exists pg_cron;
-- todos los días a las 06:00 (Argentina): detecta reportes vencidos y recalcula semáforos
select cron.schedule('slb-atrasos', '0 9 * * *', $$ select public.verificar_atrasos() $$);
-- lunes 09:00 (Argentina): recuerda la documentación pendiente
select cron.schedule('slb-documentos', '0 12 * * 1', $$ select public.recordar_documentos() $$);
