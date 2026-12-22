-- San Lucas Becas · Row Level Security y permisos.
-- Punto de partida: nadie puede nada. Supabase otorga permisos amplios por defecto a
-- anon y authenticated, así que primero se revocan todos y después se concede lo justo.
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant usage on schema public to anon, authenticated;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
    execute format('grant select on %I to authenticated', t);
    if t <> 'notifications' then  -- los avisos son personales, también para la Fundación
      execute format('create policy admin_lee on %I for select to authenticated using ((select mi_rol()) = ''ADMIN_FUNDACION'')', t);
    end if;
  end loop;
  -- la Fundación edita en forma directa solo la configuración; todo lo demás va por funciones
  foreach t in array array['universities','universities_careers','convocations','convocation_private','partner_schools','info_sessions',
                           'followup_periods','program_phases','tasks','settings'] loop
    execute format('grant insert, update on %I to authenticated', t);
    execute format('create policy admin_crea on %I for insert to authenticated with check ((select mi_rol()) = ''ADMIN_FUNDACION'')', t);
    execute format('create policy admin_edita on %I for update to authenticated using ((select mi_rol()) = ''ADMIN_FUNDACION'') with check ((select mi_rol()) = ''ADMIN_FUNDACION'')', t);
  end loop;
  -- catálogos públicos: se leen sin sesión desde la página de bienvenida
  foreach t in array array['universities','universities_careers','localities'] loop
    execute format('grant select on %I to anon', t);
    execute format('create policy catalogo on %I for select to anon, authenticated using (true)', t);
  end loop;
end $$;

create policy periodos on followup_periods for select to authenticated using ((select mi_rol()) is not null);
create policy materiales on preparation_materials for select to authenticated using ((select mi_rol()) in ('POSTULANTE','BECADO'));

create policy mi_perfil on users_profiles for select to authenticated using (auth_user_id = (select auth.uid()));
create policy mis_avisos on notifications for select to authenticated using (user_id = (select mi_id()));

-- Postulante: solo su solicitud, sus documentos y sus evaluaciones en curso.
create function es_mi_postulacion(p uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as
$$ select exists (select from applications where id = p and applicant_id = mi_id()) $$;
create policy propia on applications for select to authenticated using (applicant_id = (select mi_id()));
create policy propia on comprehension_tests for select to authenticated using (es_mi_postulacion(application_id));
create policy propia on info_sessions_attendance for select to authenticated using (es_mi_postulacion(application_id));
create policy propia on university_exam_records for select to authenticated using (es_mi_postulacion(application_id));
create policy propia on mock_attempts for select to authenticated using (es_mi_postulacion(application_id));
create policy propia on vocational_results for select to authenticated using (es_mi_postulacion(application_id));
create policy propia on documents for select to authenticated using (profile_id = (select mi_id()) and owner_type <> 'NOSIS');
create function charla_reservada(p uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as
$$ select exists (select from info_sessions_attendance where session_id = p and es_mi_postulacion(application_id)) $$;
create policy propia on info_sessions for select to authenticated using (charla_reservada(id));

-- Becado y voluntariado de seguimiento. El tutor, el referente, el voluntario de campo y el
-- aliado no leen estas tablas: usan funciones que excluyen los datos confidenciales.
create function es_mi_beca(p uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as
$$ select exists (select from scholarships where id = p and scholar_id = mi_id()) $$;
create function es_de_mi_celula(p uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as
$$ select mi_rol() = 'VOLUNTARIO_PASTORAL' and exists (select from scholarships where id = p and volunteer_id = mi_id()) $$;
create policy visible on scholarships for select to authenticated using (es_mi_beca(id) or es_de_mi_celula(id));
create policy visible on scholar_followups for select to authenticated using (es_mi_beca(scholarship_id) or es_de_mi_celula(scholarship_id));
create policy visible on risk_alerts for select to authenticated
  using ((es_mi_beca(entity_id) and not alerta_de_terceros(rule)) or es_de_mi_celula(entity_id));
create policy propia on renewals for select to authenticated using (es_mi_beca(scholarship_id));
create policy bitacora on pastoral_interventions for select to authenticated using (es_de_mi_celula(scholarship_id));
create policy fichas on tutor_evaluations for select to authenticated using ((select mi_rol()) = 'TUTOR_UADE' and tutor_id = (select mi_id()));

-- Funciones que la aplicación puede invocar. Las internas (notificar, evaluar_riesgo,
-- regla_alerta, tabular, corregir, motivo_prefiltro, crear_beca...) quedan sin permiso a propósito.
do $$ declare f record; begin
  for f in select oid::regprocedure r from pg_proc where pronamespace = 'public'::regnamespace and proname in (
    'mi_id','mi_rol','mi_universidad','es_mi_postulacion','charla_reservada','es_mi_beca','es_de_mi_celula','alerta_de_terceros',
    'marcar_notificaciones_leidas','asignar_rol','verificar_atrasos','enviar_reporte','pedir_acompanamiento','enviar_ficha_tutor','registrar_intervencion',
    'resolver_alerta','confirmar_regularidad','asignar_acompanantes','abrir_renovaciones','resolver_renovacion','importar_becados',
    'iniciar_postulacion','guardar_postulacion','iniciar_test','enviar_test','enviar_postulacion','marcar_recontacto','registrar_documento','revisar_documento',
    'recordar_documentos','preguntas_simulacro','enviar_simulacro','guardar_vocacional','registrar_taller','reservar_charla','acreditar','cerrar_charla',
    'asignar_dupla','cargar_nosis','visitas_asignadas','enviar_visita','dictaminar','derivar_a_universidad','marcar_checklist_universidad','cargar_resultado',
    'resolver_sin_cupo','importar_notas','planificar_alerta','cerrar_beca','importar_regularidad','recordar_charlas','recordar_aliados','adjuntar_nosis',
    'convocatorias_publicas','aliados_publicos','charlas_disponibles','mi_tablero','mi_beca','cartera_tutor','cartera_pastoral','nomina_universidad',
    'seguimiento_aliado','tablero_retencion','lista_becados','bandeja_alertas','lista_renovaciones','lista_aspirantes','cola_socioambiental','charlas_admin',
    'rendimiento_aliados','indicadores_origen','buscar_personas','legajo','auditoria') loop
    execute format('grant execute on function %s to authenticated', f.r);
  end loop;
end $$;
grant execute on function convocatorias_publicas() to anon;
grant execute on function aliados_publicos() to anon;
grant execute on function portada_publica() to anon, authenticated;
