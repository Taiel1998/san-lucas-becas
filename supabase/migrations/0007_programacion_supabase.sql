-- SOLO Supabase: tareas automáticas con pg_cron. La demo local no lo tiene, así que ahí no
-- corren solas. Los horarios están en UTC, tres horas más que en Argentina.
create extension if not exists pg_cron;
-- todos los días a las 06:00 (Argentina): detecta reportes vencidos y recalcula semáforos
select cron.schedule('slb-atrasos', '0 9 * * *', $$ select public.verificar_atrasos() $$);
-- lunes 09:00 (Argentina): recuerda la documentación pendiente
select cron.schedule('slb-documentos', '0 12 * * 1', $$ select public.recordar_documentos() $$);
-- todos los días a las 10:00 (Argentina): recuerda la charla a quienes la tienen en las próximas 48 horas
select cron.schedule('slb-charlas', '0 13 * * *', $$ select public.recordar_charlas() $$);
-- 1.º de marzo, 09:00 (Argentina): recordatorio anual a los aliados, si hay convocatoria para anunciar
select cron.schedule('slb-aliados', '0 12 1 3 *', $$ do $do$ begin perform public.recordar_aliados(); exception when others then null; end $do$ $$);
