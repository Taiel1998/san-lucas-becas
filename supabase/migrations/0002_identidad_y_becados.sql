-- San Lucas Becas · Identidad, auditoría, máquinas de estados y Módulo 1 (becados).
-- Toda escritura sensible pasa por funciones: verifican el rol, validan en el servidor
-- y respetan la máquina de estados. Las tablas no se modifican en forma directa.

---------------------------------------------------------------- identidad
create function mi_id() returns uuid language sql stable security definer set search_path = public, pg_temp as
$$ select id from users_profiles where auth_user_id = auth.uid() and active $$;

create function mi_rol() returns rol_usuario language sql stable security definer set search_path = public, pg_temp as
$$ select role from users_profiles where auth_user_id = auth.uid() and active and email_verified $$;

create function mi_universidad() returns text language sql stable security definer set search_path = public, pg_temp as
$$ select university_id from users_profiles where auth_user_id = auth.uid() and active $$;

create function exigir_rol(variadic roles rol_usuario[]) returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if mi_rol() is null or not (mi_rol() = any(roles)) then
    raise exception 'Tu perfil no tiene permiso para esta acción.' using errcode = '42501';
  end if;
end $$;

-- Alta en Auth: crea el perfil, siempre como postulante. Si la Fundación ya había importado
-- a esa persona, el vínculo se hace recién cuando el correo queda confirmado: así nadie se
-- apropia de un legajo ajeno registrando un correo que no controla.
create function al_registrar_usuario() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select from users_profiles where email = lower(new.email)) then
    insert into users_profiles (auth_user_id, email, full_name, email_verified)
    values (new.id, lower(new.email),
            coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email,'@',1)),
            new.email_confirmed_at is not null);
  elsif new.email_confirmed_at is not null then
    update users_profiles set auth_user_id = new.id, email_verified = true
    where email = lower(new.email) and auth_user_id is null;
  end if;
  return new;
end $$;
create trigger al_registrar_usuario after insert on auth.users for each row execute function al_registrar_usuario();

create function al_confirmar_correo() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update users_profiles set auth_user_id = new.id, email_verified = true
  where email = lower(new.email) and (auth_user_id is null or auth_user_id = new.id);
  return new;
end $$;
create trigger al_confirmar_correo after update of email_confirmed_at on auth.users for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function al_confirmar_correo();

-- Números con coma decimal y sin ceros de más, como se escriben en Argentina: 6,5 y no 6.50.
create function coma(n numeric) returns text language sql immutable as
$$ select replace(trim(trailing '.' from trim(trailing '0' from round(n, 2)::text)), '.', ',') $$;

---------------------------------------------------------------- auditoría inmutable
create function auditar() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
        v_new jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
        v_diff jsonb;
begin
  select jsonb_object_agg(k, jsonb_build_object('antes', v_old->k, 'despues', v_new->k)) into v_diff
  from (select jsonb_object_keys(v_old || v_new) k) x
  where (v_old->k) is distinct from (v_new->k) and k not in ('updated_at');
  if v_diff is null then return null; end if;
  insert into audit_logs (actor_id, actor_role, entity, entity_id, action, diff_json)
  values (mi_id(), coalesce(mi_rol()::text, 'SISTEMA'), tg_table_name,
          coalesce(v_new->>'id', v_old->>'id'), tg_op, v_diff);
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['users_profiles','applications','documents','info_sessions_attendance',
    'comprehension_tests','socioeconomic_evaluations','university_exam_records','scholarships',
    'scholar_followups','tutor_evaluations','pastoral_interventions','risk_alerts','renewals',
    'convocations','universities','universities_careers','settings','tasks','program_phases',
    'partner_schools','info_sessions','followup_periods'] loop
    execute format('create trigger auditar after insert or update or delete on %I for each row execute function auditar()', t);
  end loop;
end $$;

create function auditoria_inmutable() returns trigger language plpgsql as
$$ begin raise exception 'La auditoría no se puede modificar ni borrar.'; end $$;
create trigger auditoria_inmutable before update or delete or truncate on audit_logs
  for each statement execute function auditoria_inmutable();

---------------------------------------------------------------- máquinas de estados (sección 7.2)
create function validar_estado_postulacion() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  if new.status = old.status then return new; end if;
  if not (case old.status
    when 'REGISTRADO_SIN_VERIFICAR' then new.status = 'POSTULACION_EN_CURSO'
    when 'POSTULACION_EN_CURSO' then new.status in ('RECHAZADO_PREFILTRO','PRE_APROBADO')
    when 'PRE_APROBADO' then new.status = 'CHARLA_RESERVADA'
    when 'CHARLA_RESERVADA' then new.status in ('CHARLA_ASISTIDA','BAJA_INASISTENCIA')
    when 'CHARLA_ASISTIDA' then new.status = 'SOCIOAMBIENTAL_PENDIENTE'
    when 'SOCIOAMBIENTAL_PENDIENTE' then new.status in ('DICTAMEN_BECABLE','DICTAMEN_EN_DUDA','DICTAMEN_NO_BECABLE')
    when 'DICTAMEN_EN_DUDA' then new.status in ('DICTAMEN_BECABLE','DICTAMEN_NO_BECABLE')
    when 'DICTAMEN_BECABLE' then new.status = 'INGRESO_EN_EVALUACION'
    when 'INGRESO_EN_EVALUACION' then new.status in ('ADMITIDO_BECADO','NO_INGRESANTE')
    else false end) then
    raise exception 'Transición no permitida: % a %.', old.status, new.status;
  end if;
  return new;
end $$;
create trigger validar_estado before update on applications for each row execute function validar_estado_postulacion();

create function validar_estado_beca() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare activos estado_beca[] := array['BECADO_ACTIVO_VERDE','BECADO_SEGUIMIENTO_AMARILLO','BECADO_RIESGO_ROJO']::estado_beca[];
begin
  if new.status = old.status then return new; end if;
  if not (case
    when old.status = any(activos) then new.status = any(activos) or new.status in ('EN_RENOVACION','EGRESADO','BAJA_ABANDONO')
    when old.status = 'EN_RENOVACION' then new.status in ('RENOVADA','RENOVADA_CONDICIONADA','NO_RENOVADA','EGRESADO','BAJA_ABANDONO')
    -- una beca renovada vuelve a estar activa cuando empieza el ciclo siguiente
    when old.status in ('RENOVADA','RENOVADA_CONDICIONADA') then new.status = any(activos) or new.status in ('EGRESADO','BAJA_ABANDONO')
    else false end) then
    raise exception 'Transición no permitida: % a %.', old.status, new.status;
  end if;
  return new;
end $$;
create trigger validar_estado before update on scholarships for each row execute function validar_estado_beca();

---------------------------------------------------------------- utilidades
create function notificar(p_user uuid, p_title text, p_body text) returns void language sql security definer set search_path = public, pg_temp as
$$ insert into notifications (user_id, title, body) values (p_user, p_title, p_body) $$;

create function marcar_notificaciones_leidas() returns void language sql security definer set search_path = public, pg_temp as
$$ update notifications set read_at = now() where user_id = mi_id() and read_at is null $$;

create function distancia_km(lat1 numeric, lng1 numeric, lat2 numeric, lng2 numeric) returns numeric language sql immutable as $$
  select round((6371 * 2 * asin(least(1, sqrt(power(sin(radians(lat2-lat1)/2),2)
    + cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lng2-lng1)/2),2)))))::numeric, 1) $$;

create function cuil_valido(p text) returns boolean language plpgsql immutable as $$
declare s int := 0; m int[] := array[5,4,3,2,7,6,5,4,3,2]; v int;
begin
  if p is null or p !~ '^[0-9]{11}$' then return false; end if;
  for i in 1..10 loop s := s + substr(p,i,1)::int * m[i]; end loop;
  v := (11 - s % 11) % 11;
  return v < 10 and v = substr(p,11,1)::int;
end $$;

create function solo_digitos(p text) returns text language sql immutable as
$$ select regexp_replace(coalesce(p,''), '[^0-9]', '', 'g') $$;

create function es_si(p text) returns boolean language sql immutable as
$$ select case when lower(trim(coalesce(p,''))) in ('si','sí','s','true','1','x') then true
               when lower(trim(coalesce(p,''))) in ('no','n','false','0') then false end $$;

create function asignar_rol(p_profile uuid, p_role rol_usuario, p_university text default null, p_partner uuid default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  if p_profile = mi_id() then raise exception 'No podés cambiar tu propio rol.'; end if;
  if p_role = 'REFERENTE_UNIVERSITARIO' and p_university is null then raise exception 'Elegí la universidad del referente.'; end if;
  if p_role = 'ALIADO_ESTRATEGICO' and p_partner is null then raise exception 'Elegí la institución aliada.'; end if;
  if exists (select from scholarships where scholar_id = p_profile) and p_role <> 'BECADO' then
    raise exception 'Esa persona tiene una beca: su perfil es Becado.'; end if;
  update users_profiles set role = p_role,
    university_id = case when p_role = 'REFERENTE_UNIVERSITARIO' then p_university end,
    partner_id = case when p_role = 'ALIADO_ESTRATEGICO' then p_partner end
  where id = p_profile;
  if not found then raise exception 'No existe esa persona.'; end if;
end $$;

---------------------------------------------------------------- módulo 1: motor de alertas tempranas
-- Abre, actualiza o cierra una alerta según se cumpla su condición. p_solo_manual: la alerta
-- no se cierra sola aunque el dato cambie; la tiene que cerrar una persona de la Fundación.
create function regla_alerta(p_id uuid, p_rule text, p_activa boolean, p_tipo tipo_alerta, p_sev nivel_riesgo,
                             p_detalle text, p_period text, p_solo_manual boolean default false) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if coalesce(p_activa, false) then
    -- si una persona ya resolvió esta alerta para este mismo período, no se vuelve a abrir
    if exists (select from risk_alerts where entity_id = p_id and rule = p_rule and resolved_by is not null
               and period is not distinct from p_period) then return; end if;
    insert into risk_alerts (entity_id, rule, alert_type, severity, detail, period)
    values (p_id, p_rule, p_tipo, p_sev, p_detalle, p_period)
    on conflict (entity_id, rule) where resolved_at is null
    do update set detail = excluded.detail, period = excluded.period, severity = excluded.severity;
  elsif not p_solo_manual then
    update risk_alerts set resolved_at = now(), resolution_note = 'La condición dejó de cumplirse con los datos nuevos.'
    where entity_id = p_id and rule = p_rule and resolved_at is null;
  end if;
end $$;

-- Recalcula el semáforo de una beca. Se ejecuta ante cada carga del becado, del tutor,
-- de la universidad o del equipo pastoral, y una vez por día para detectar atrasos.
create function evaluar_riesgo(p_id uuid) returns nivel_riesgo language plpgsql security definer set search_path = public, pg_temp as $$
declare b scholarships; cfg jsonb; f scholar_followups; prev scholar_followups; t tutor_evaluations;
        vencido followup_periods; v_nivel nivel_riesgo; v_antes nivel_riesgo; v_msg text;
        v_avance int; v_meta numeric; v_cursadas int; v_esperado numeric;
begin
  select * into b from scholarships where id = p_id for update;
  if b.id is null or b.status in ('NO_RENOVADA','EGRESADO','BAJA_ABANDONO') then return b.risk_level; end if;
  v_antes := b.risk_level;
  select value into cfg from settings where id = 'umbrales_renovacion';
  select sf.* into f from scholar_followups sf join followup_periods p on p.id = sf.period
    where sf.scholarship_id = p_id order by p.due_at desc limit 1;
  select sf.* into prev from scholar_followups sf join followup_periods p on p.id = sf.period
    where sf.scholarship_id = p_id and sf.id <> f.id order by p.due_at desc limit 1;
  select te.* into t from tutor_evaluations te join followup_periods p on p.id = te.period
    where te.scholarship_id = p_id order by p.due_at desc limit 1;

  -- Previsibilidad: si la meta anual es X materias, a mitad de año debería ir por la mitad.
  -- Por debajo del ritmo es preventivo; muy por debajo, proyección de incumplimiento.
  select cycle_progress_pct into v_avance from followup_periods where id = f.period;
  v_meta := (cfg->>'materias_anuales')::numeric;
  v_cursadas := f.subjects_passed + f.subjects_in_progress;
  v_esperado := v_meta * v_avance / 100.0;
  perform regla_alerta(p_id, 'RITMO_MATERIAS', v_cursadas < v_esperado, 'ACADEMICO',
    case when v_cursadas < v_esperado * (cfg->>'margen_critico_pct')::numeric / 100 then 'ROJO' else 'AMARILLO' end::nivel_riesgo,
    format('Lleva %s materias cursadas en el año. A esta altura (%s%% del ciclo) debería llevar %s para llegar a las %s que exige la renovación.',
      v_cursadas, v_avance, ceil(v_esperado), v_meta), f.period);

  perform regla_alerta(p_id, 'PROMEDIO_BAJO', coalesce(f.gpa_partial, b.gpa) < (cfg->>'promedio_minimo')::numeric, 'ACADEMICO','ROJO',
    format('Promedio %s, por debajo del mínimo de renovación (%s).', coma(coalesce(f.gpa_partial, b.gpa)), coma((cfg->>'promedio_minimo')::numeric)), f.period);
  perform regla_alerta(p_id, 'NO_REGULAR', b.is_regular = false, 'ACADEMICO','ROJO',
    'La universidad informó que no conserva la condición de alumno regular.', null);
  perform regla_alerta(p_id, 'RIESGO_ABANDONO', t.dropout_risk_flag, 'ACADEMICO','ROJO',
    'El tutor UADE señaló riesgo de abandono.', t.period, true);
  perform regla_alerta(p_id, 'PERDIDA_INGRESOS', f.socio_change = 'PERDIDA_INGRESOS', 'SOCIOECONOMICO','ROJO',
    'Informó una pérdida de ingresos en el hogar.', f.period, true);
  perform regla_alerta(p_id, 'APOYO_PSICOSOCIAL', f.psychosocial_flag, 'PSICOSOCIAL','ROJO',
    'Pidió acompañamiento psicosocial. Tratar en forma confidencial.', f.period, true);

  select p.* into vencido from followup_periods p
    where p.due_at < current_date and p.opens_at >= b.created_at::date
      and p.applies_to in ('TODAS', case when b.university_id = 'UADE' then 'UADE' else 'OTRAS' end)
      and not exists (select from scholar_followups x where x.scholarship_id = p_id and x.period = p.id)
    order by p.due_at desc limit 1;
  perform regla_alerta(p_id, 'REPORTE_ATRASADO', vencido.id is not null, 'SEGUIMIENTO','AMARILLO',
    format('No entregó el %s (venció el %s).', lower(left(vencido.name,1)) || substr(vencido.name,2), to_char(vencido.due_at,'DD/MM/YYYY')), vencido.id);
  perform regla_alerta(p_id, 'ASISTENCIA_BAJA', f.attendance_pct < (cfg->>'asistencia_minima')::int, 'ACADEMICO','AMARILLO',
    format('Asistencia de %s%%; el mínimo es %s%%.', f.attendance_pct, cfg->>'asistencia_minima'), f.period);
  perform regla_alerta(p_id, 'SIN_GRUPO_ESTUDIO', f.study_groups = false, 'ACADEMICO','AMARILLO',
    'No participa de grupos de estudio.', f.period);
  perform regla_alerta(p_id, 'CAIDA_NOTAS', prev.gpa_partial - f.gpa_partial >= (cfg->>'caida_promedio')::numeric, 'ACADEMICO','AMARILLO',
    format('El promedio bajó de %s a %s desde el reporte anterior.', coma(prev.gpa_partial), coma(f.gpa_partial)), f.period);
  perform regla_alerta(p_id, 'INTEGRACION_BAJA',
    least((f.social_inclusion_json->>'integracion')::int, (f.social_inclusion_json->>'animo')::int) <= (cfg->>'integracion_minima')::int,
    'PSICOSOCIAL','AMARILLO', 'Señala dificultades de integración o de ánimo en su autoevaluación.', f.period);
  -- autoevaluación contra tutor, solo cuando ambos hablan del mismo período
  if f.period = t.period then
    perform regla_alerta(p_id, 'DISCREPANCIA_TUTOR',
      abs(f.academic_self_rating - t.academic_rating) >= 2 or abs(round(f.attendance_pct / 20.0)::int - t.attendance_rating) >= 2,
      'ACADEMICO','AMARILLO',
      format('Se autoevalúa %s/5 en lo académico y declara %s%% de asistencia; el tutor califica %s/5 y %s/5.',
        f.academic_self_rating, f.attendance_pct, t.academic_rating, t.attendance_rating), f.period);
  end if;

  select coalesce(max(severity), 'VERDE') into v_nivel from risk_alerts where entity_id = p_id and resolved_at is null;
  update scholarships set risk_level = v_nivel,
    status = case when status = 'EN_RENOVACION' then status
      else (case v_nivel when 'VERDE' then 'BECADO_ACTIVO_VERDE' when 'AMARILLO' then 'BECADO_SEGUIMIENTO_AMARILLO'
            else 'BECADO_RIESGO_ROJO' end)::estado_beca end
  where id = p_id;

  if v_nivel > v_antes then
    -- el aviso no revela motivos psicosociales: esos se leen dentro del legajo
    select string_agg(detail, ' ') into v_msg from risk_alerts
      where entity_id = p_id and resolved_at is null and alert_type <> 'PSICOSOCIAL';
    perform notificar(p.id, format('%s pasó a %s', s.full_name, case v_nivel when 'ROJO' then 'alerta crítica' else 'riesgo preventivo' end),
                      coalesce(v_msg, 'Abrí el legajo para ver el detalle.'))
    from users_profiles p, users_profiles s
    where s.id = b.scholar_id and p.active and (p.role = 'ADMIN_FUNDACION' or p.id = b.volunteer_id);
  end if;
  return v_nivel;
end $$;

create function verificar_atrasos() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0;
begin
  -- también la ejecuta el programador de tareas (pg_cron), que no tiene usuario
  if auth.uid() is not null then perform exigir_rol('ADMIN_FUNDACION'); end if;
  for r in select id from scholarships loop perform evaluar_riesgo(r.id); n := n + 1; end loop;
  return n;
end $$;

create function periodo_disponible(p_period text, p_uni text) returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not exists (select from followup_periods where id = p_period and opens_at <= current_date
     and applies_to in ('TODAS', case when p_uni = 'UADE' then 'UADE' else 'OTRAS' end)) then
    raise exception 'Ese período no está abierto para tu universidad.';
  end if;
end $$;

create function entre(p jsonb, k text, lo numeric, hi numeric, etiqueta text) returns numeric language plpgsql immutable as $$
declare v numeric;
begin
  if coalesce(p->>k,'') !~ '^\d+([.,]\d+)?$' then raise exception 'Completá %.', etiqueta; end if;
  v := replace(p->>k, ',', '.')::numeric;
  if v < lo or v > hi then raise exception '% tiene que estar entre % y %.', initcap(left(etiqueta,1)) || substr(etiqueta,2), lo, hi; end if;
  return v;
end $$;

create function enviar_reporte(p_period text, p jsonb) returns nivel_riesgo language plpgsql security definer set search_path = public, pg_temp as $$
declare b scholarships;
begin
  perform exigir_rol('BECADO');
  select * into b from scholarships where scholar_id = mi_id();
  if b.id is null then raise exception 'No tenés una beca activa.'; end if;
  if b.status in ('NO_RENOVADA','EGRESADO','BAJA_ABANDONO') then raise exception 'Tu beca ya no está en seguimiento.'; end if;
  perform periodo_disponible(p_period, b.university_id);
  if exists (select from scholar_followups where scholarship_id = b.id and period = p_period) then
    raise exception 'Ya enviaste el reporte de este período.'; end if;
  if (p->>'study_groups') is null then raise exception 'Indicá si participás de grupos de estudio.'; end if;
  insert into scholar_followups (scholarship_id, period, attendance_pct, study_groups, gpa_partial, subjects_in_progress,
    subjects_passed, finals_taken, finals_passed, academic_self_rating, social_inclusion_json, socio_change, difficulties, psychosocial_flag)
  values (b.id, p_period, entre(p,'attendance_pct',0,100,'la asistencia'), (p->>'study_groups')::boolean, entre(p,'gpa_partial',0,10,'el promedio'),
    entre(p,'subjects_in_progress',0,20,'las materias en curso'), entre(p,'subjects_passed',0,20,'las materias aprobadas'),
    coalesce((p->>'finals_taken')::int,0), coalesce((p->>'finals_passed')::int,0), entre(p,'academic_self_rating',1,5,'tu autoevaluación'),
    jsonb_build_object('integracion', entre(p->'social_inclusion_json','integracion',1,5,'cómo te sentís integrado'),
                       'animo', entre(p->'social_inclusion_json','animo',1,5,'tu ánimo')),
    coalesce(p->>'socio_change','SIN_CAMBIOS'), nullif(trim(p->>'difficulties'),''), coalesce((p->>'psychosocial_flag')::boolean,false));
  update scholarships set gpa = entre(p,'gpa_partial',0,10,'el promedio') where id = b.id;   -- acepta 7,5 y 7.5
  return evaluar_riesgo(b.id);
end $$;

-- Pedido confidencial de acompañamiento: lo ven la Fundación y el equipo pastoral, no el tutor.
create function pedir_acompanamiento() returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  perform exigir_rol('BECADO');
  select id into v from scholarships where scholar_id = mi_id() and status not in ('NO_RENOVADA','EGRESADO','BAJA_ABANDONO');
  if v is null then raise exception 'Tu beca ya no está en seguimiento. Escribile a la Fundación.'; end if;
  perform regla_alerta(v, 'APOYO_PSICOSOCIAL', true, 'PSICOSOCIAL', 'ROJO',
    'Pidió acompañamiento psicosocial. Tratar en forma confidencial.', to_char(now(),'YYYY-MM-DD'), true);
  perform evaluar_riesgo(v);
end $$;

create function enviar_ficha_tutor(p_scholarship uuid, p_period text, p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('TUTOR_UADE');
  if not exists (select from scholarships where id = p_scholarship and tutor_id = mi_id() and university_id = 'UADE') then
    raise exception 'Ese becado no está en tu cartera.' using errcode = '42501'; end if;
  perform periodo_disponible(p_period, 'UADE');
  insert into tutor_evaluations (scholarship_id, tutor_id, period, academic_rating, attendance_rating, participation_rating, dropout_risk_flag, observations)
  values (p_scholarship, mi_id(), p_period, entre(p,'academic_rating',1,5,'el rendimiento'), entre(p,'attendance_rating',1,5,'la asistencia'),
    entre(p,'participation_rating',1,5,'la participación'), coalesce((p->>'dropout_risk_flag')::boolean,false), nullif(trim(p->>'observations'),''))
  on conflict (scholarship_id, period) do update set academic_rating = excluded.academic_rating, attendance_rating = excluded.attendance_rating,
    participation_rating = excluded.participation_rating, dropout_risk_flag = excluded.dropout_risk_flag, observations = excluded.observations;
  perform evaluar_riesgo(p_scholarship);
end $$;

create function registrar_intervencion(p_scholarship uuid, p_category text, p_notes text, p_referred boolean, p_date date default current_date)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('VOLUNTARIO_PASTORAL');
  if not exists (select from scholarships where id = p_scholarship and volunteer_id = mi_id()) then
    raise exception 'Ese becado no está en tu célula.' using errcode = '42501'; end if;
  if length(trim(coalesce(p_notes,''))) < 5 then raise exception 'Escribí qué conversaron.'; end if;
  if p_date > current_date then raise exception 'La fecha no puede ser futura.'; end if;
  insert into pastoral_interventions (scholarship_id, volunteer_id, category, notes_private, psychosocial_referred, intervention_date)
  values (p_scholarship, mi_id(), p_category, trim(p_notes), coalesce(p_referred,false), p_date);
  if p_referred then
    perform regla_alerta(p_scholarship, 'DERIVACION_PASTORAL', true, 'PSICOSOCIAL','ROJO',
      'El equipo pastoral pidió una derivación psicosocial.', p_date::text, true);
  end if;
  perform evaluar_riesgo(p_scholarship);
end $$;

create function resolver_alerta(p_id uuid, p_note text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  if length(trim(coalesce(p_note,''))) < 5 then raise exception 'Contá cómo se resolvió la alerta.'; end if;
  update risk_alerts set resolved_at = now(), resolved_by = mi_id(), resolution_note = trim(p_note)
  where id = p_id and resolved_at is null returning entity_id into v;
  if v is null then raise exception 'La alerta ya estaba resuelta.'; end if;
  perform evaluar_riesgo(v);
end $$;

-- Plan de intervención: qué se va a hacer, quién lo lleva y cuándo se revisa. La alerta sigue
-- abierta hasta que se resuelve; el voluntario de la Pastoral asignado recibe el aviso.
create function planificar_alerta(p_id uuid, p_plan text, p_owner text, p_review date) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a risk_alerts; b scholarships;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  if length(trim(coalesce(p_plan,''))) < 10 then raise exception 'Describí qué se va a hacer.'; end if;
  if length(trim(coalesce(p_owner,''))) < 3 then raise exception 'Indicá quién lleva el plan.'; end if;
  if p_review is null or p_review < current_date then raise exception 'La fecha de revisión tiene que ser de hoy en adelante.'; end if;
  update risk_alerts set plan_text = trim(p_plan), plan_owner = trim(p_owner), plan_review_at = p_review, plan_at = now(), plan_by = mi_id()
  where id = p_id and resolved_at is null returning * into a;
  if a.id is null then raise exception 'La alerta ya estaba resuelta.'; end if;
  select * into b from scholarships where id = a.entity_id;
  if b.volunteer_id is not null then
    perform notificar(b.volunteer_id, case a.severity when 'ROJO' then 'Plan de intervención abierto' else 'Seguimiento preventivo abierto' end,
      format('%s: revisión el %s. Lo lleva %s.', (select full_name from users_profiles where id = b.scholar_id), to_char(p_review,'DD/MM'), trim(p_owner)));
  end if;
end $$;

-- Cierre de una beca fuera de la renovación: la persona egresó o abandonó la carrera.
create function cerrar_beca(p_scholarship uuid, p_status estado_beca, p_note text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare b scholarships;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  if p_status not in ('EGRESADO','BAJA_ABANDONO') then raise exception 'Desde acá solo se registra un egreso o una baja por abandono.'; end if;
  if length(trim(coalesce(p_note,''))) < 5 then raise exception 'Dejá una nota con el motivo o la fecha.'; end if;
  select * into b from scholarships where id = p_scholarship for update;
  if b.id is null then raise exception 'No existe esa beca.'; end if;
  if b.status in ('NO_RENOVADA','EGRESADO','BAJA_ABANDONO') then raise exception 'Esa beca ya está cerrada.'; end if;
  update scholarships set status = p_status,
    history_notes = concat_ws(' ', nullif(history_notes,''), format('%s el %s: %s', case p_status when 'EGRESADO' then 'Egresó' else 'Baja por abandono' end, to_char(current_date,'DD/MM/YYYY'), trim(p_note)))
  where id = b.id;
  update risk_alerts set resolved_at = now(), resolved_by = mi_id(),
    resolution_note = case p_status when 'EGRESADO' then 'Se cerró al registrar el egreso.' else 'Se cerró al registrar la baja por abandono.' end
  where entity_id = b.id and resolved_at is null;
  perform notificar(b.scholar_id, case p_status when 'EGRESADO' then '¡Felicitaciones por tu egreso!' else 'Tu beca se dio de baja' end,
    case p_status when 'EGRESADO' then 'La Fundación registró que terminaste tu carrera. Gracias por el camino recorrido.'
      else 'La Fundación registró la baja de tu beca. Si creés que es un error, escribinos.' end);
end $$;

create function confirmar_regularidad(p_scholarship uuid, p_regular boolean, p_subjects int, p_gpa numeric) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('REFERENTE_UNIVERSITARIO');
  if p_regular is null or p_subjects is null or p_gpa is null or p_subjects not between 0 and 20 or p_gpa not between 0 and 10 then
    raise exception 'Revisá la condición, las materias y el promedio.'; end if;
  update scholarships set is_regular = p_regular, regular_confirmed_at = now(), gpa = p_gpa, subjects_last_term = p_subjects
  where id = p_scholarship and university_id = mi_universidad();
  if not found then raise exception 'Ese becado no pertenece a tu universidad.' using errcode = '42501'; end if;
  perform evaluar_riesgo(p_scholarship);
end $$;

-- Carga masiva de la universidad: una fila por becado (dni, regular, materias, promedio).
create function importar_regularidad(p_rows jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; i int := 0; res jsonb := '[]'; v uuid;
begin
  perform exigir_rol('REFERENTE_UNIVERSITARIO');
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'La planilla no tiene filas.'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1; v := null;
    begin
      select s.id into v from scholarships s join users_profiles p on p.id = s.scholar_id
      where p.dni = solo_digitos(r->>'dni') and s.university_id = mi_universidad() and s.status not in ('NO_RENOVADA','EGRESADO','BAJA_ABANDONO');
      if v is null then raise exception 'No hay un becado activo con el DNI %', r->>'dni'; end if;
      if coalesce(trim(r->>'regular'),'') = '' then raise exception 'Falta la columna regular (sí o no)'; end if;
      if coalesce(r->>'materias','') !~ '^\s*\d+\s*$' then raise exception 'Las materias tienen que ser un número'; end if;
      if replace(coalesce(r->>'promedio',''),',','.') !~ '^\s*\d+(\.\d+)?\s*$' then raise exception 'El promedio tiene que ser un número'; end if;
      perform confirmar_regularidad(v, es_si(r->>'regular'), trim(r->>'materias')::int, replace(trim(r->>'promedio'),',','.')::numeric);
      res := res || jsonb_build_object('fila', i, 'ok', true, 'mensaje', 'Confirmada');
    exception when others then res := res || jsonb_build_object('fila', i, 'ok', false, 'mensaje', sqlerrm); end;
  end loop;
  return res;
end $$;

create function asignar_acompanantes(p_scholarship uuid, p_tutor uuid, p_volunteer uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  if p_tutor is not null and not exists (select from users_profiles where id = p_tutor and role = 'TUTOR_UADE' and active) then raise exception 'La persona elegida no es tutora UADE.'; end if;
  if p_volunteer is not null and not exists (select from users_profiles where id = p_volunteer and role = 'VOLUNTARIO_PASTORAL' and active) then raise exception 'La persona elegida no es voluntaria de seguimiento.'; end if;
  if p_tutor is not null and exists (select from scholarships where id = p_scholarship and university_id <> 'UADE') then
    raise exception 'Solo los becados de UADE llevan tutor UADE.'; end if;
  update scholarships set tutor_id = p_tutor, volunteer_id = p_volunteer where id = p_scholarship;
  if not found then raise exception 'No existe esa beca.'; end if;
end $$;

---------------------------------------------------------------- módulo 1: renovaciones
-- Abre el checklist de renovación de cada becado activo. Cada universidad pide cosas
-- distintas (universities.renewal_docs) y algunas renuevan solas los primeros años.
create function abrir_renovaciones(p_year int) returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0; d text; v_ren uuid;
begin
  if auth.uid() is not null then perform exigir_rol('ADMIN_FUNDACION'); end if;
  for r in select s.*, u.auto_renewal_years, u.renewal_docs, u.name uni_name from scholarships s join universities u on u.id = s.university_id
           where s.status in ('BECADO_ACTIVO_VERDE','BECADO_SEGUIMIENTO_AMARILLO','BECADO_RIESGO_ROJO')
           and not exists (select from renewals x where x.scholarship_id = s.id and x.year = p_year) loop
    update scholarships set status = 'EN_RENOVACION' where id = r.id;
    if r.study_year <= r.auto_renewal_years and r.risk_level <> 'ROJO' then
      insert into renewals (scholarship_id, year, automatic, resolution, notes, resolved_at)
      values (r.id, p_year, true, 'RENOVADA', format('%s renueva en forma automática durante los primeros %s años.', r.uni_name, r.auto_renewal_years), now());
      update scholarships set status = 'RENOVADA' where id = r.id;
    else
      insert into renewals (scholarship_id, year) values (r.id, p_year) returning id into v_ren;
      foreach d in array r.renewal_docs loop
        insert into documents (owner_type, owner_id, profile_id, doc_type) values ('RENOVACION', v_ren, r.scholar_id, d);
      end loop;
      perform notificar(r.scholar_id, format('Se abrió tu renovación %s', p_year), 'Subí la documentación actualizada desde Mi renovación.');
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

create function resolver_renovacion(p_id uuid, p_resolution resolucion_renovacion, p_notes text,
                                    p_exception boolean default false, p_exception_reason text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r renewals; b scholarships; v_faltan int;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  select * into r from renewals where id = p_id for update;
  if r.id is null or r.resolution is not null then raise exception 'Esa renovación no está pendiente.'; end if;
  select * into b from scholarships where id = r.scholarship_id;
  select count(*) into v_faltan from documents where owner_id = r.id and status <> 'APROBADO';
  if p_resolution = 'RENOVADA' and (v_faltan > 0 or b.is_regular is not true or b.risk_level = 'ROJO') then
    raise exception 'Para renovar sin condiciones hacen falta documentos aprobados, regularidad confirmada por la universidad y no tener alertas críticas.'; end if;
  if p_resolution <> 'RENOVADA' and length(trim(coalesce(p_notes,''))) < 5 then raise exception 'Escribí el motivo o la condición.'; end if;
  if coalesce(p_exception,false) and (p_resolution <> 'RENOVADA_CON_CONDICION' or length(trim(coalesce(p_exception_reason,''))) < 20) then
    raise exception 'La carta de excepción acompaña una renovación con condición y necesita su fundamento.'; end if;
  update renewals set resolution = p_resolution, notes = nullif(trim(p_notes),''), exception_letter = coalesce(p_exception,false),
    exception_reason = case when p_exception then trim(p_exception_reason) end, resolved_at = now(), resolved_by = mi_id() where id = p_id;
  update scholarships set status = (case p_resolution when 'RENOVADA' then 'RENOVADA' when 'RENOVADA_CON_CONDICION' then 'RENOVADA_CONDICIONADA'
    when 'NO_RENOVADA' then 'NO_RENOVADA' else 'BAJA_ABANDONO' end)::estado_beca where id = b.id;
  perform notificar(b.scholar_id, format('Resolución de tu renovación %s', r.year),
    case p_resolution when 'RENOVADA' then 'Tu beca fue renovada.' when 'RENOVADA_CON_CONDICION' then 'Tu beca fue renovada con esta condición: ' || p_notes
      when 'NO_RENOVADA' then 'Tu beca no fue renovada. Motivo: ' || p_notes else 'Se registró tu baja voluntaria.' end);
end $$;

---------------------------------------------------------------- módulo 1: migración histórica (sección 7.3)
create function importar_becados(p_rows jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; i int := 0; res jsonb := '[]'; v_p uuid; v_c uuid; v_s uuid; v_uni text; v_tutor uuid; v_vol uuid; v_nueva boolean; v_dni text; v_cuil text;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'La planilla no tiene filas.'; end if;
  if jsonb_array_length(p_rows) > 1000 then raise exception 'Importá hasta 1000 filas por vez.'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1;
    begin
      v_dni := solo_digitos(r->>'dni'); v_cuil := solo_digitos(r->>'cuil');
      if coalesce(trim(r->>'nombre'),'') = '' then raise exception 'Falta el nombre'; end if;
      if coalesce(r->>'email','') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'El correo no es válido'; end if;
      if v_dni !~ '^[0-9]{7,8}$' then raise exception 'El DNI no es válido'; end if;
      if not cuil_valido(v_cuil) then raise exception 'El CUIL no es válido'; end if;
      if coalesce(r->>'cohorte','') !~ '^(19|20)\d\d$' then raise exception 'La cohorte tiene que ser un año'; end if;
      if coalesce(r->>'anio_cursada','') !~ '^[1-7]$' then raise exception 'El año de cursada va de 1 a 7'; end if;
      if coalesce(r->>'promedio','') <> '' and replace(r->>'promedio',',','.') !~ '^\d+(\.\d+)?$' then raise exception 'El promedio no es un número'; end if;
      if coalesce(nullif(r->>'porcentaje',''),'100') !~ '^\d{1,3}$' then raise exception 'El porcentaje de beca no es un número'; end if;
      select id into v_uni from universities where lower(name) = lower(trim(r->>'universidad')) or lower(id) = lower(trim(r->>'universidad'));
      if v_uni is null then raise exception 'No existe la universidad "%"', r->>'universidad'; end if;
      select id into v_c from universities_careers where university_id = v_uni and lower(career_name) = lower(trim(r->>'carrera'));
      if v_c is null then raise exception 'No existe la carrera "%" en %', r->>'carrera', v_uni; end if;
      v_tutor := null; v_vol := null;
      if coalesce(r->>'tutor_email','') <> '' then
        select id into v_tutor from users_profiles where email = lower(trim(r->>'tutor_email')) and role = 'TUTOR_UADE';
        if v_tutor is null then raise exception 'No hay un tutor con el correo %', r->>'tutor_email'; end if;
        if v_uni <> 'UADE' then raise exception 'Solo los becados de UADE llevan tutor UADE'; end if;
      end if;
      if coalesce(r->>'voluntario_email','') <> '' then
        select id into v_vol from users_profiles where email = lower(trim(r->>'voluntario_email')) and role = 'VOLUNTARIO_PASTORAL';
        if v_vol is null then raise exception 'No hay un voluntario con el correo %', r->>'voluntario_email'; end if;
      end if;
      select id into v_p from users_profiles where dni = v_dni;
      v_nueva := v_p is null;
      if v_nueva then
        insert into users_profiles (email, role, dni, cuil_cuit, full_name, phone, address, locality, school)
        values (lower(trim(r->>'email')), 'BECADO', v_dni, v_cuil, trim(r->>'nombre'), nullif(r->>'telefono',''), nullif(r->>'domicilio',''),
                nullif(r->>'localidad',''), nullif(r->>'escuela','')) returning id into v_p;
      else
        -- no se pisa el correo ni el rol de una cuenta que ya existe
        update users_profiles set full_name = trim(r->>'nombre'), phone = coalesce(nullif(r->>'telefono',''), phone),
          address = coalesce(nullif(r->>'domicilio',''), address), locality = coalesce(nullif(r->>'localidad',''), locality),
          school = coalesce(nullif(r->>'escuela',''), school) where id = v_p and role = 'BECADO';
        if not found then raise exception 'Ese DNI pertenece a una persona con otro perfil'; end if;
      end if;
      insert into scholarships (scholar_id, university_id, career_id, cohort_year, study_year, scholarship_pct, gpa, subjects_total,
        subjects_last_term, is_regular, tutor_id, volunteer_id, history_notes, history_flags)
      values (v_p, v_uni, v_c, (r->>'cohorte')::int, (r->>'anio_cursada')::int, coalesce(nullif(r->>'porcentaje','')::int,100),
        nullif(replace(r->>'promedio',',','.'),'')::numeric, coalesce(nullif(solo_digitos(r->>'materias_total'),'')::int,0),
        coalesce(nullif(solo_digitos(r->>'materias_cuatrimestre'),'')::int,0), es_si(r->>'regular'), v_tutor, v_vol, nullif(r->>'historial',''),
        jsonb_strip_nulls(jsonb_build_object('psicosocial', es_si(r->>'apoyo_psicosocial'), 'socioeconomica', es_si(r->>'alerta_socioeconomica'))))
      on conflict (scholar_id) do update set study_year = excluded.study_year, gpa = excluded.gpa, subjects_total = excluded.subjects_total,
        subjects_last_term = excluded.subjects_last_term, is_regular = excluded.is_regular, scholarship_pct = excluded.scholarship_pct,
        tutor_id = coalesce(excluded.tutor_id, scholarships.tutor_id), volunteer_id = coalesce(excluded.volunteer_id, scholarships.volunteer_id),
        history_notes = coalesce(excluded.history_notes, scholarships.history_notes), history_flags = scholarships.history_flags || excluded.history_flags
      returning id into v_s;
      perform evaluar_riesgo(v_s);
      res := res || jsonb_build_object('fila', i, 'ok', true, 'mensaje', case when v_nueva then 'Creado' else 'Actualizado' end);
    exception when others then
      res := res || jsonb_build_object('fila', i, 'ok', false, 'mensaje', sqlerrm);
    end;
  end loop;
  return res;
end $$;
