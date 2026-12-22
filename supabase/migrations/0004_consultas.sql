-- San Lucas Becas · Consultas por perfil. Cada función devuelve solo lo que ese perfil
-- puede ver (minimización de datos): el tutor no recibe datos socioeconómicos, el
-- voluntario de campo no recibe montos declarados, el aliado no recibe datos sensibles.

create function sin_tildes(p text) returns text language sql immutable as
$$ select translate(lower(coalesce(p,'')), 'áéíóúüñàèìòù', 'aeiouunaeiou') $$;

-- El orden de los reportes lo da el vencimiento de su período, no la fecha de carga: un reporte
-- entregado tarde no debe pasar por «el último».
create function vence(p_period text) returns date language sql stable security definer set search_path = public, pg_temp as
$$ select due_at from followup_periods where id = p_period $$;

-- Alertas que nacen de lo que cargan otras personas: el becado ve su semáforo, pero no el texto.
create function alerta_de_terceros(p_rule text) returns boolean language sql immutable as
$$ select p_rule in ('RIESGO_ABANDONO','DISCREPANCIA_TUTOR','DERIVACION_PASTORAL') $$;

---------------------------------------------------------------- público
create function convocatorias_publicas() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(x order by x.region, x.university_name), '[]') from (
    select c.id, c.year, c.university_id, u.name university_name, u.region, c.open_at, c.close_at, c.scholarship_quota,
      c.rules_json - 'test_corte' - 'test_taller' rules,
      greatest(0, c.max_applicants - (select count(*) from applications a where a.convocation_id = c.id)) places_left
    from convocations c join universities u on u.id = c.university_id where c.active and current_date between c.open_at and c.close_at) x $$;

-- Lo que la portada muestra antes del registro: video explicativo y catálogo de carreras compatibles.
create function portada_publica() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'video_url', coalesce((select value->>'video_url' from settings where id = 'portada'), ''),
    'carreras', (select coalesce(jsonb_agg(x order by x.career_name, x.university_name), '[]') from (
      select c.id, c.career_name, c.university_name, c.university_id,
        exists (select from convocations k where k.university_id = c.university_id and k.active and current_date between k.open_at and k.close_at) abierta
      from universities_careers c where c.active and c.is_compatible) x)) $$;

create function aliados_publicos() returns jsonb language sql stable security definer set search_path = public, pg_temp as
$$ select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]') from partner_schools where active $$;

---------------------------------------------------------------- postulante
create function charlas_disponibles() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a applications := mi_postulacion_en_curso();
begin
  return (select coalesce(jsonb_agg(x order by x.starts_at), '[]') from (
    select s.id, s.starts_at, s.place, s.capacity - (select count(*) from info_sessions_attendance i where i.session_id = s.id) free
    from info_sessions s where s.convocation_id = a.convocation_id and not s.closed and s.starts_at > now()) x);
end $$;

-- Tablero único del aspirante: todo su estado y sus pendientes ante la Fundación y la universidad.
create function mi_tablero() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a applications; v_habilitado boolean;
begin
  perform exigir_rol('POSTULANTE', 'BECADO');
  select * into a from applications where applicant_id = mi_id() order by created_at desc limit 1;
  if a.id is null then return null; end if;
  v_habilitado := a.status not in ('REGISTRADO_SIN_VERIFICAR','POSTULACION_EN_CURSO','RECHAZADO_PREFILTRO','BAJA_INASISTENCIA','DICTAMEN_NO_BECABLE','NO_INGRESANTE');
  return jsonb_build_object(
    'application', jsonb_build_object('id', a.id, 'status', a.status, 'rejection_reason', a.rejection_reason, 'submitted_at', a.submitted_at,
      'personal', a.personal_json, 'education', a.edu_data_json, 'socio', a.initial_socio_json, 'career_id', a.career_id,
      'referral_channel', a.referral_channel, 'referral_partner_id', a.referral_partner_id),
    'convocation', (select jsonb_build_object('id', c.id, 'year', c.year, 'university_id', c.university_id, 'university_name', u.name, 'close_at', c.close_at,
        'rules', c.rules_json - 'test_corte' - 'test_taller') from convocations c join universities u on u.id = c.university_id where c.id = a.convocation_id),
    'career_name', (select career_name from universities_careers where id = a.career_id),
    'test', (select jsonb_build_object('taken_at', taken_at, 'score', score, 'passed', passed_filter, 'workshop', needs_workshop, 'workshop_attended', workshop_attended)
             from comprehension_tests where application_id = a.id),
    'documents', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'doc_type', doc_type, 'status', status, 'file_name', file_name, 'storage_path', storage_path,
                   'reviewer_notes', reviewer_notes) order by doc_type), '[]') from documents where owner_id = a.id),
    'session', (select jsonb_build_object('id', s.id, 'starts_at', s.starts_at, 'place', s.place, 'qr_token', i.qr_token, 'attended', i.attended, 'checked_in_at', i.checked_in_at)
                from info_sessions_attendance i join info_sessions s on s.id = i.session_id where i.application_id = a.id),
    'socio', (select jsonb_build_object('scheduled_for', scheduled_for, 'visited', visited_at is not null, 'verdict', final_verdict)
              from socioeconomic_evaluations where application_id = a.id),
    'university', (select jsonb_build_object('checklist', uni_checklist_json, 'complete', uni_docs_complete, 'missing', uni_docs_missing,
                   'scores', exam_scores_json, 'admission', admission_status, 'updated_at', updated_by_uni_at) from university_exam_records where application_id = a.id),
    'whatsapp', case when v_habilitado then (select whatsapp_url from convocation_private where id = a.convocation_id) end,
    'vocational', (select jsonb_build_object('top_area', top_area, 'areas', areas, 'taken_at', taken_at) from vocational_results where application_id = a.id),
    'mocks', (select coalesce(jsonb_agg(jsonb_build_object('material_id', material_id, 'score', score, 'taken_at', taken_at) order by taken_at desc), '[]')
              from mock_attempts where application_id = a.id));
end $$;

---------------------------------------------------------------- becado
create function mi_beca() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b scholarships; v_grupo text;
begin
  perform exigir_rol('BECADO');
  select * into b from scholarships where scholar_id = mi_id();
  if b.id is null then return null; end if;
  v_grupo := case when b.university_id = 'UADE' then 'UADE' else 'OTRAS' end;
  return jsonb_build_object(
    'scholarship', jsonb_build_object('id', b.id, 'status', b.status, 'risk_level', b.risk_level, 'university_id', b.university_id, 'cohort_year', b.cohort_year,
      'study_year', b.study_year, 'scholarship_pct', b.scholarship_pct, 'gpa', b.gpa, 'is_regular', b.is_regular,
      'university_name', (select name from universities where id = b.university_id),
      'career_name', (select career_name from universities_careers where id = b.career_id),
      'tutor_name', (select full_name from users_profiles where id = b.tutor_id),
      'volunteer_name', (select full_name from users_profiles where id = b.volunteer_id)),
    'alerts', (select coalesce(jsonb_agg(jsonb_build_object('rule', rule, 'type', alert_type, 'severity', severity, 'detail', detail) order by severity desc, created_at), '[]')
               from risk_alerts where entity_id = b.id and resolved_at is null and not alerta_de_terceros(rule)),
    'other_notes', (select count(*) from risk_alerts where entity_id = b.id and resolved_at is null and alerta_de_terceros(rule)),
    'followups', (select coalesce(jsonb_agg(to_jsonb(f) order by vence(f.period) desc), '[]') from scholar_followups f where f.scholarship_id = b.id),
    'periods', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'kind', p.kind, 'opens_at', p.opens_at, 'due_at', p.due_at,
                  'cycle_progress_pct', p.cycle_progress_pct,
                  'submitted', exists (select from scholar_followups f where f.scholarship_id = b.id and f.period = p.id)) order by p.due_at), '[]')
                from followup_periods p where p.opens_at <= current_date and p.opens_at >= b.created_at::date and p.applies_to in ('TODAS', v_grupo)),
    'thresholds', (select value from settings where id = 'umbrales_renovacion'),
    'renewal', (select jsonb_build_object('id', r.id, 'year', r.year, 'automatic', r.automatic, 'resolution', r.resolution, 'notes', r.notes, 'resolved_at', r.resolved_at,
        'documents', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'doc_type', d.doc_type, 'status', d.status, 'file_name', d.file_name,
          'storage_path', d.storage_path, 'reviewer_notes', d.reviewer_notes) order by d.doc_type), '[]') from documents d where d.owner_id = r.id))
        from renewals r where r.scholarship_id = b.id order by r.year desc limit 1));
end $$;

---------------------------------------------------------------- tutor UADE
-- Sin datos socioeconómicos ni psicosociales: el semáforo del tutor se calcula solo con alertas académicas.
create function cartera_tutor() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('TUTOR_UADE');
  return jsonb_build_object(
    'periods', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'due_at', due_at) order by due_at desc), '[]')
                from followup_periods where opens_at <= current_date and applies_to in ('TODAS','UADE')),
    'scholars', (select coalesce(jsonb_agg(x order by x.full_name), '[]') from (
      select s.id, p.full_name, p.email, c.career_name, s.cohort_year, s.study_year, s.gpa, s.subjects_total,
        coalesce((select max(severity) from risk_alerts a where a.entity_id = s.id and resolved_at is null and alert_type in ('ACADEMICO','SEGUIMIENTO')), 'VERDE') risk_level,
        (select coalesce(jsonb_agg(jsonb_build_object('type',alert_type,'severity',severity,'detail',detail) order by severity desc),'[]') from risk_alerts a
          where a.entity_id = s.id and resolved_at is null and alert_type in ('ACADEMICO','SEGUIMIENTO')) alerts,
        (select coalesce(jsonb_agg(jsonb_build_object('period',period,'attendance_pct',attendance_pct,'study_groups',study_groups,'gpa_partial',gpa_partial,
          'subjects_passed',subjects_passed,'subjects_in_progress',subjects_in_progress,'academic_self_rating',academic_self_rating) order by vence(period) desc),'[]')
          from scholar_followups f where f.scholarship_id = s.id) followups,
        (select coalesce(jsonb_agg(to_jsonb(t) order by vence(t.period) desc),'[]') from tutor_evaluations t where t.scholarship_id = s.id) evaluations
      from scholarships s join users_profiles p on p.id = s.scholar_id join universities_careers c on c.id = s.career_id
      where s.tutor_id = mi_id() and s.university_id = 'UADE' and s.status not in ('NO_RENOVADA','EGRESADO','BAJA_ABANDONO')) x));
end $$;

---------------------------------------------------------------- voluntariado de seguimiento (pastoral)
create function cartera_pastoral() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('VOLUNTARIO_PASTORAL');
  return (select coalesce(jsonb_agg(x order by x.risk_level desc, x.full_name), '[]') from (
    select s.id, p.full_name, p.email, p.phone, c.university_name, c.career_name, s.study_year, s.risk_level,
      (select coalesce(jsonb_agg(jsonb_build_object('type',alert_type,'severity',severity,'detail',detail) order by severity desc),'[]')
        from risk_alerts a where a.entity_id = s.id and resolved_at is null) alerts,
      (select coalesce(jsonb_agg(jsonb_build_object('period',period,'social',social_inclusion_json,'difficulties',difficulties,'psychosocial_flag',psychosocial_flag,
        'study_groups',study_groups,'created_at',created_at) order by vence(period) desc),'[]') from scholar_followups f where f.scholarship_id = s.id) followups,
      (select coalesce(jsonb_agg(to_jsonb(i) order by i.intervention_date desc, i.created_at desc),'[]') from pastoral_interventions i where i.scholarship_id = s.id) interventions
    from scholarships s join users_profiles p on p.id = s.scholar_id join universities_careers c on c.id = s.career_id
    where s.volunteer_id = mi_id() and s.status not in ('NO_RENOVADA','EGRESADO','BAJA_ABANDONO')) x);
end $$;

---------------------------------------------------------------- referente universitario
create function nomina_universidad() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('REFERENTE_UNIVERSITARIO');
  return jsonb_build_object(
    'university', (select jsonb_build_object('id', id, 'name', name) from universities where id = mi_universidad()),
    'postulantes', (select coalesce(jsonb_agg(x order by x.full_name),'[]') from (
      select a.id, p.full_name, p.dni, p.email, c.career_name, a.status, e.uni_checklist_json checklist, e.uni_docs_complete, e.uni_docs_missing,
        e.exam_scores_json, e.admission_status, e.updated_by_uni_at
      from applications a join users_profiles p on p.id = a.applicant_id join universities_careers c on c.id = a.career_id
      join university_exam_records e on e.application_id = a.id
      where c.university_id = mi_universidad() and a.status not in ('BAJA_INASISTENCIA','DICTAMEN_NO_BECABLE')) x),
    'becados', (select coalesce(jsonb_agg(x order by x.full_name),'[]') from (
      select s.id, p.full_name, p.dni, c.career_name, s.cohort_year, s.study_year, s.gpa, s.subjects_last_term, s.is_regular, s.regular_confirmed_at
      from scholarships s join users_profiles p on p.id = s.scholar_id join universities_careers c on c.id = s.career_id
      where s.university_id = mi_universidad() and s.status not in ('NO_RENOVADA','EGRESADO','BAJA_ABANDONO')) x));
end $$;

---------------------------------------------------------------- aliado estratégico (colegio, vicaría)
-- Ve en qué etapa está cada persona que derivó. Nada de DNI, ingresos ni dictámenes.
create function seguimiento_aliado() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  perform exigir_rol('ALIADO_ESTRATEGICO');
  select partner_id into v from users_profiles where id = mi_id();
  return jsonb_build_object(
    'partner', (select name from partner_schools where id = v),
    'referidos', (select coalesce(jsonb_agg(x order by x.full_name), '[]') from (
      select p.full_name, c.university_name, c.career_name, a.status, a.updated_at,
        (select count(*) filter (where status in ('PENDIENTE','RECHAZADO')) from documents d where d.owner_id = a.id) docs_pendientes,
        (select attended from info_sessions_attendance i where i.application_id = a.id) asistio_charla
      from applications a join users_profiles p on p.id = a.applicant_id join universities_careers c on c.id = a.career_id
      where a.referral_partner_id = v and a.status <> 'POSTULACION_EN_CURSO') x));
end $$;

---------------------------------------------------------------- Fundación: tablero macro (4.1)
create function tablero_retencion() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare res jsonb;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  with b as (select s.*, case when university_id = 'UADE' then 'UADE' else 'OTRAS' end grupo,
                    status not in ('NO_RENOVADA','BAJA_ABANDONO') continua, status = 'EGRESADO' egreso from scholarships s),
  agg as (
    select 'grupo' dim, grupo clave, b.* from b union all
    select 'cohorte', cohort_year::text, b.* from b union all
    select 'anio', study_year::text, b.* from b union all
    select 'universidad', (select name from universities where id = university_id), b.* from b)
  select jsonb_build_object(
    'retencion', (select coalesce(jsonb_agg(x order by x.dim, x.clave), '[]') from (
        select dim, clave, count(*) total, count(*) filter (where continua) continuan,
          round(100.0 * count(*) filter (where continua) / count(*)) pct,
          count(*) filter (where continua and not egreso and risk_level='VERDE') verde,
          count(*) filter (where continua and not egreso and risk_level='AMARILLO') amarillo,
          count(*) filter (where continua and not egreso and risk_level='ROJO') rojo
        from agg group by dim, clave) x),
    'periodos', (select coalesce(jsonb_agg(x order by x.due_at), '[]') from (
        select p.id, p.name, p.kind, p.applies_to, p.due_at,
          (select count(*) from b where continua and not egreso and created_at::date <= p.opens_at and (p.applies_to = 'TODAS' or p.applies_to = grupo)) esperados,
          (select count(*) from scholar_followups f join b on b.id = f.scholarship_id where f.period = p.id and b.continua and not b.egreso) entregados,
          (select count(*) from b where continua and not egreso and grupo = 'UADE' and tutor_id is not null) fichas_esperadas,
          (select count(*) from tutor_evaluations t where t.period = p.id) fichas_tutor
        from followup_periods p where p.opens_at <= current_date) x),
    'alertas', (select coalesce(jsonb_agg(x), '[]') from (
        select a.alert_type tipo, a.severity, count(*) n from risk_alerts a join b on b.id = a.entity_id
        where a.resolved_at is null and b.continua and not b.egreso group by 1, 2 order by 2 desc, 3 desc) x),
    'documentos', (select coalesce(jsonb_object_agg(status, n),'{}') from (select status, count(*) n from documents where owner_type='RENOVACION' group by 1) x)
  ) into res;
  return res;
end $$;

create function lista_becados() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  return (select coalesce(jsonb_agg(x order by x.full_name), '[]') from (
    select s.id, s.scholar_id, p.full_name, p.dni, p.email, p.phone, s.university_id, u.name university_name, c.career_name, s.cohort_year, s.study_year,
      s.scholarship_pct, s.status, s.risk_level, s.gpa, s.subjects_total, s.is_regular, s.tutor_id, s.volunteer_id,
      t.full_name tutor_name, v.full_name volunteer_name,
      (select count(*) from risk_alerts a where a.entity_id = s.id and a.resolved_at is null) open_alerts,
      (select jsonb_build_object('period', f.period, 'cursadas', f.subjects_passed + f.subjects_in_progress, 'attendance_pct', f.attendance_pct)
         from scholar_followups f where f.scholarship_id = s.id order by vence(f.period) desc limit 1) last_report
    from scholarships s join users_profiles p on p.id = s.scholar_id join universities u on u.id = s.university_id
      join universities_careers c on c.id = s.career_id left join users_profiles t on t.id = s.tutor_id left join users_profiles v on v.id = s.volunteer_id) x);
end $$;

create function bandeja_alertas() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  return (select coalesce(jsonb_agg(x order by x.severity desc, x.created_at), '[]') from (
    select a.id, a.entity_id scholarship_id, s.scholar_id, p.full_name, u.name university_name, s.study_year, a.rule, a.alert_type, a.severity, a.detail, a.period, a.created_at,
      a.plan_text, a.plan_owner, a.plan_review_at, a.plan_at
    from risk_alerts a join scholarships s on s.id = a.entity_id join users_profiles p on p.id = s.scholar_id join universities u on u.id = s.university_id
    where a.resolved_at is null and s.status not in ('NO_RENOVADA','EGRESADO','BAJA_ABANDONO')) x);
end $$;

create function lista_renovaciones() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  return (select coalesce(jsonb_agg(x order by (x.resolution is not null), x.full_name), '[]') from (
    select r.id, r.year, r.automatic, r.resolution, r.notes, r.exception_letter, r.exception_reason, r.resolved_at, s.id scholarship_id, s.scholar_id,
      p.full_name, p.dni, u.name university_name, c.career_name, s.study_year, s.risk_level, s.gpa, s.is_regular, s.regular_confirmed_at,
      (select f.subjects_passed + f.subjects_in_progress from scholar_followups f where f.scholarship_id = s.id order by vence(f.period) desc limit 1) cursadas,
      (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'doc_type', d.doc_type, 'status', d.status, 'file_name', d.file_name, 'storage_path', d.storage_path,
        'reviewer_notes', d.reviewer_notes) order by d.doc_type), '[]') from documents d where d.owner_id = r.id) documents
    from renewals r join scholarships s on s.id = r.scholarship_id join users_profiles p on p.id = s.scholar_id
      join universities u on u.id = s.university_id join universities_careers c on c.id = s.career_id) x);
end $$;

---------------------------------------------------------------- Fundación: aspirantes
create function lista_aspirantes() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  return (select coalesce(jsonb_agg(x order by x.full_name), '[]') from (
    select a.id, a.applicant_id, p.full_name, p.dni, p.email, p.phone, p.locality, p.school, k.year, k.university_id, c.university_name, c.career_name,
      a.status, a.rejection_reason, a.recontact, a.referral_channel, ps.name referral_partner, a.submitted_at, a.created_at,
      t.score test_score, t.needs_workshop, t.workshop_attended,
      (select count(*) from documents d where d.owner_id = a.id) docs_total,
      (select count(*) from documents d where d.owner_id = a.id and d.status = 'APROBADO') docs_ok,
      (select count(*) from documents d where d.owner_id = a.id and d.status = 'EN_REVISION') docs_revision,
      e.score socio_score, e.suggested_verdict, e.final_verdict, x.uni_docs_complete, x.admission_status
    from applications a join users_profiles p on p.id = a.applicant_id join convocations k on k.id = a.convocation_id
      join universities_careers c on c.id = a.career_id left join partner_schools ps on ps.id = a.referral_partner_id
      left join comprehension_tests t on t.application_id = a.id left join socioeconomic_evaluations e on e.application_id = a.id
      left join university_exam_records x on x.application_id = a.id) x);
end $$;

-- Cola de visitas con prioridad: primero quien ya tiene documentación aprobada y Nosis cruzado
-- y solo espera la visita.
create function cola_socioambiental() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  return (select coalesce(jsonb_agg(x order by x.orden), '[]') from (
    select y.*, row_number() over (order by (y.visited_at is not null and y.final_verdict is null) desc, y.listo desc, y.scheduled_for nulls last, y.full_name) orden
    from (
      select a.id, a.applicant_id, p.full_name, p.address, p.locality, e.zone, a.status, e.scheduled_for, e.visited_at, e.score, e.suggested_verdict, e.final_verdict,
        jsonb_array_length(e.discrepancies_json) desvios, e.nosis_summary_json is not null nosis, e.volunteer_pair_ids,
        (select string_agg(q.full_name, ' y ' order by q.full_name) from users_profiles q where q.id = any(e.volunteer_pair_ids)) dupla,
        not exists (select from documents d where d.owner_id = a.id and d.status <> 'APROBADO') docs_ok,
        (not exists (select from documents d where d.owner_id = a.id and d.status <> 'APROBADO') and e.nosis_summary_json is not null) listo
      from socioeconomic_evaluations e join applications a on a.id = e.application_id join users_profiles p on p.id = a.applicant_id
      where a.status in ('CHARLA_ASISTIDA','SOCIOAMBIENTAL_PENDIENTE','DICTAMEN_EN_DUDA','DICTAMEN_BECABLE')) y) x);
end $$;

create function charlas_admin() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  return (select coalesce(jsonb_agg(x order by x.starts_at), '[]') from (
    select s.id, s.starts_at, s.place, s.capacity, s.closed, u.name university_name, c.year,
      (select coalesce(jsonb_agg(jsonb_build_object('application_id', a.id, 'full_name', p.full_name, 'dni', p.dni, 'qr_token', i.qr_token, 'attended', i.attended,
         'checked_in_at', i.checked_in_at, 'status', a.status) order by p.full_name), '[]')
       from info_sessions_attendance i join applications a on a.id = i.application_id join users_profiles p on p.id = a.applicant_id where i.session_id = s.id) attendees
    from info_sessions s join convocations c on c.id = s.convocation_id join universities u on u.id = c.university_id) x);
end $$;

create function rendimiento_aliados() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  return (select coalesce(jsonb_agg(x order by x.name), '[]') from (
    select ps.id, ps.name, ps.kind, ps.zone, ps.contact_email, ps.visit_dates, ps.reminder_sent_at, ps.active, ps.historical_yield,
      count(a.id) referidos,
      count(a.id) filter (where a.status not in ('POSTULACION_EN_CURSO','RECHAZADO_PREFILTRO')) preaprobados,
      count(a.id) filter (where exists (select from info_sessions_attendance i where i.application_id = a.id and i.attended)) asistieron,
      count(a.id) filter (where a.status = 'ADMITIDO_BECADO') becados
    from partner_schools ps left join applications a on a.referral_partner_id = ps.id group by ps.id) x);
end $$;

-- De dónde vienen postulantes y becados: escuela, canal y zona.
create function indicadores_origen() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare res jsonb;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  with per as (
    select p.id, coalesce(nullif(trim(p.school),''), 'Sin dato') escuela,
      coalesce((select l.zone from localities l where l.name = p.locality limit 1), 'Sin dato') zona,
      (select a.referral_channel from applications a where a.applicant_id = p.id order by a.created_at desc limit 1) canal,
      exists (select from applications a where a.applicant_id = p.id) postulo,
      exists (select from applications a where a.applicant_id = p.id and a.status not in ('POSTULACION_EN_CURSO','RECHAZADO_PREFILTRO')) preaprobado,
      exists (select from scholarships s where s.scholar_id = p.id) becado
    from users_profiles p where p.role in ('POSTULANTE','BECADO')),
  g as (
    select 'escuela' dim, escuela clave, per.* from per union all
    select 'zona', zona, per.* from per union all
    select 'canal', coalesce(canal, 'Carga histórica'), per.* from per)
  select coalesce(jsonb_agg(x order by x.dim, x.personas desc, x.clave), '[]') into res from (
    select dim, clave, count(*) personas, count(*) filter (where postulo) postulantes,
      count(*) filter (where preaprobado) preaprobados, count(*) filter (where becado) becados
    from g group by dim, clave) x;
  return res;
end $$;

---------------------------------------------------------------- Fundación: legajo único
-- El pedido central del kickoff: buscar a una persona por nombre y ver toda su historia en un lugar.
create function buscar_personas(p_q text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare q text := sin_tildes(trim(p_q));
begin
  perform exigir_rol('ADMIN_FUNDACION');
  if length(q) < 2 then return '[]'; end if;
  return (select coalesce(jsonb_agg(x order by x.full_name), '[]') from (
    select p.id, p.full_name, p.dni, p.email, p.role, s.status beca_status, s.risk_level,
      (select a.status from applications a where a.applicant_id = p.id order by a.created_at desc limit 1) app_status,
      coalesce((select name from universities u where u.id = s.university_id),
               (select c.university_name from applications a join universities_careers c on c.id = a.career_id where a.applicant_id = p.id order by a.created_at desc limit 1)) university_name
    from users_profiles p left join scholarships s on s.scholar_id = p.id
    where p.role in ('POSTULANTE','BECADO')
      and (sin_tildes(p.full_name) like '%' || replace(replace(q,'%',''),'_','') || '%' or p.dni like solo_digitos(q) || '%' and solo_digitos(q) <> '' or p.email like q || '%')
    order by p.full_name limit 25) x);
end $$;

create function legajo(p_profile uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare p users_profiles; b scholarships; v_ids text[];
begin
  perform exigir_rol('ADMIN_FUNDACION');
  select * into p from users_profiles where id = p_profile;
  if p.id is null then raise exception 'No existe esa persona.'; end if;
  select * into b from scholarships where scholar_id = p.id;
  select coalesce(array_agg(id::text), '{}') || coalesce(b.id::text, '') into v_ids from applications where applicant_id = p.id;
  return jsonb_build_object(
    'persona', to_jsonb(p) - 'auth_user_id',
    'postulaciones', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
      select a.id, a.status, a.rejection_reason, a.recontact, a.created_at, a.submitted_at, a.sworn_at, a.personal_json, a.edu_data_json, a.initial_socio_json,
        a.referral_channel, (select name from partner_schools where id = a.referral_partner_id) referral_partner,
        k.year, k.scholarship_quota, k.rules_json->>'ingreso_per_capita_max' tope_per_capita, c.university_name, c.career_name,
        (select name from localities where id = a.personal_json->>'locality_id') locality_name,
        (select to_jsonb(t) - 'answers' from comprehension_tests t where t.application_id = a.id) test,
        (select coalesce(jsonb_agg(to_jsonb(d) order by d.doc_type), '[]') from documents d where d.owner_id = a.id) documents,
        (select jsonb_build_object('starts_at', s.starts_at, 'place', s.place, 'attended', i.attended, 'checked_in_at', i.checked_in_at)
           from info_sessions_attendance i join info_sessions s on s.id = i.session_id where i.application_id = a.id) charla,
        (select to_jsonb(e) || jsonb_build_object(
            'dupla', (select string_agg(q.full_name, ' y ' order by q.full_name) from users_profiles q where q.id = any(e.volunteer_pair_ids)),
            'visitador', (select full_name from users_profiles where id = e.visited_by),
            'nosis_doc', (select jsonb_build_object('file_name', d.file_name, 'storage_path', d.storage_path, 'updated_at', d.updated_at)
                            from documents d where d.owner_type = 'NOSIS' and d.owner_id = e.id),
            'dictamino', (select full_name from users_profiles where id = e.verdict_by))
           from socioeconomic_evaluations e where e.application_id = a.id) socio,
        (select to_jsonb(x) from university_exam_records x where x.application_id = a.id) universidad,
        (select jsonb_build_object('top_area', top_area, 'areas', areas) from vocational_results v where v.application_id = a.id) vocacional,
        (select count(*) from mock_attempts m where m.application_id = a.id) simulacros
      from applications a join convocations k on k.id = a.convocation_id join universities_careers c on c.id = a.career_id
      where a.applicant_id = p.id) x),
    'beca', case when b.id is null then null else to_jsonb(b) || jsonb_build_object(
      'university_name', (select name from universities where id = b.university_id),
      'career_name', (select career_name from universities_careers where id = b.career_id),
      'tutor_name', (select full_name from users_profiles where id = b.tutor_id),
      'volunteer_name', (select full_name from users_profiles where id = b.volunteer_id),
      'followups', (select coalesce(jsonb_agg(to_jsonb(f) || jsonb_build_object('period_name', fp.name, 'cycle_progress_pct', fp.cycle_progress_pct) order by fp.due_at desc), '[]')
                    from scholar_followups f join followup_periods fp on fp.id = f.period where f.scholarship_id = b.id),
      'tutor_evaluations', (select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('period_name', fp.name) order by fp.due_at desc), '[]')
                    from tutor_evaluations t join followup_periods fp on fp.id = t.period where t.scholarship_id = b.id),
      'interventions', (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('volunteer_name', (select full_name from users_profiles where id = i.volunteer_id))
                    order by i.intervention_date desc, i.created_at desc), '[]') from pastoral_interventions i where i.scholarship_id = b.id),
      'alerts', (select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('resolved_by_name', (select full_name from users_profiles where id = a.resolved_by))
                    order by (a.resolved_at is not null), a.severity desc, a.created_at desc), '[]') from risk_alerts a where a.entity_id = b.id),
      'renewals', (select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('documents',
                    (select coalesce(jsonb_agg(to_jsonb(d) order by d.doc_type), '[]') from documents d where d.owner_id = r.id)) order by r.year desc), '[]')
                    from renewals r where r.scholarship_id = b.id)) end,
    'thresholds', (select value from settings where id = 'umbrales_renovacion'),
    'historial', (select coalesce(jsonb_agg(x order by x.created_at desc, x.id desc), '[]') from (
      select l.id, l.created_at, l.entity, l.actor_role, (select full_name from users_profiles where id = l.actor_id) actor,
        coalesce(l.diff_json->'status'->>'despues', l.diff_json->'risk_level'->>'despues') hacia,
        coalesce(l.diff_json->'status'->>'antes', l.diff_json->'risk_level'->>'antes') desde
      from audit_logs l where l.entity in ('applications','scholarships') and l.entity_id = any(v_ids) and (l.diff_json ? 'status')
      order by l.created_at desc, l.id desc limit 60) x));
end $$;

create function auditoria(p_limite int default 200) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  return (select coalesce(jsonb_agg(x order by x.created_at desc, x.id desc), '[]') from (
    select l.id, l.created_at, l.actor_role, coalesce((select full_name from users_profiles where id = l.actor_id), 'Sistema') actor, l.entity, l.entity_id, l.action, l.diff_json
    from audit_logs l order by l.created_at desc, l.id desc limit least(greatest(p_limite, 1), 1000)) x);
end $$;
