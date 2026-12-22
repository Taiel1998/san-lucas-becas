-- Recomendaciones del revisor de Supabase: funciones con search_path fijo e índices para las
-- claves foráneas que se consultan seguido.
alter function alerta_de_terceros(text) set search_path = public, pg_temp;
alter function auditoria_inmutable() set search_path = public, pg_temp;
alter function coma(numeric) set search_path = public, pg_temp;
alter function cuil_valido(text) set search_path = public, pg_temp;
alter function distancia_km(numeric, numeric, numeric, numeric) set search_path = public, pg_temp;
alter function entre(jsonb, text, numeric, numeric, text) set search_path = public, pg_temp;
alter function es_si(text) set search_path = public, pg_temp;
alter function sin_tildes(text) set search_path = public, pg_temp;
alter function solo_digitos(text) set search_path = public, pg_temp;

create index if not exists asistencia_por_charla on info_sessions_attendance (session_id);
create index if not exists bitacora_por_beca on pastoral_interventions (scholarship_id);
create index if not exists simulacros_por_postulacion on mock_attempts (application_id);
