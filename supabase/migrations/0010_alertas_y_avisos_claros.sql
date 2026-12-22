-- Alertas y avisos dichos en una línea, y el recordatorio de documentación solo a quienes siguen en el proceso.
create or replace function evaluar_riesgo(p_id uuid) returns nivel_riesgo language plpgsql security definer set search_path = public, pg_temp as $$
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
    format('Materias del año: %s de las %s esperadas a esta altura.', v_cursadas, ceil(v_esperado)), f.period);

  perform regla_alerta(p_id, 'PROMEDIO_BAJO', coalesce(f.gpa_partial, b.gpa) < (cfg->>'promedio_minimo')::numeric, 'ACADEMICO','ROJO',
    format('Promedio %s. El mínimo es %s.', coma(coalesce(f.gpa_partial, b.gpa)), coma((cfg->>'promedio_minimo')::numeric)), f.period);
  perform regla_alerta(p_id, 'NO_REGULAR', b.is_regular = false, 'ACADEMICO','ROJO',
    'La universidad informó que ya no es alumno regular.', null);
  perform regla_alerta(p_id, 'RIESGO_ABANDONO', t.dropout_risk_flag, 'ACADEMICO','ROJO',
    'El tutor UADE señaló riesgo de abandono.', t.period, true);
  perform regla_alerta(p_id, 'PERDIDA_INGRESOS', f.socio_change = 'PERDIDA_INGRESOS', 'SOCIOECONOMICO','ROJO',
    'Informó una pérdida de ingresos en el hogar.', f.period, true);
  perform regla_alerta(p_id, 'APOYO_PSICOSOCIAL', f.psychosocial_flag, 'PSICOSOCIAL','ROJO',
    'Pidió acompañamiento. Es confidencial.', f.period, true);

  select p.* into vencido from followup_periods p
    where p.due_at < current_date and p.opens_at >= b.created_at::date
      and p.applies_to in ('TODAS', case when b.university_id = 'UADE' then 'UADE' else 'OTRAS' end)
      and not exists (select from scholar_followups x where x.scholarship_id = p_id and x.period = p.id)
    order by p.due_at desc limit 1;
  perform regla_alerta(p_id, 'REPORTE_ATRASADO', vencido.id is not null, 'SEGUIMIENTO','AMARILLO',
    format('No entregó el %s (venció el %s).', lower(left(vencido.name,1)) || substr(vencido.name,2), to_char(vencido.due_at,'FMDD/FMMM')), vencido.id);
  perform regla_alerta(p_id, 'ASISTENCIA_BAJA', f.attendance_pct < (cfg->>'asistencia_minima')::int, 'ACADEMICO','AMARILLO',
    format('Asistencia: %s %%. El mínimo es %s %%.', f.attendance_pct, cfg->>'asistencia_minima'), f.period);
  perform regla_alerta(p_id, 'SIN_GRUPO_ESTUDIO', f.study_groups = false, 'ACADEMICO','AMARILLO',
    'No participa de grupos de estudio.', f.period);
  perform regla_alerta(p_id, 'CAIDA_NOTAS', prev.gpa_partial - f.gpa_partial >= (cfg->>'caida_promedio')::numeric, 'ACADEMICO','AMARILLO',
    format('El promedio bajó de %s a %s desde el reporte anterior.', coma(prev.gpa_partial), coma(f.gpa_partial)), f.period);
  perform regla_alerta(p_id, 'INTEGRACION_BAJA',
    least((f.social_inclusion_json->>'integracion')::int, (f.social_inclusion_json->>'animo')::int) <= (cfg->>'integracion_minima')::int,
    'PSICOSOCIAL','AMARILLO', 'Señala dificultades de integración o de ánimo.', f.period);
  -- autoevaluación contra tutor, solo cuando ambos hablan del mismo período
  if f.period = t.period then
    perform regla_alerta(p_id, 'DISCREPANCIA_TUTOR',
      abs(f.academic_self_rating - t.academic_rating) >= 2 or abs(round(f.attendance_pct / 20.0)::int - t.attendance_rating) >= 2,
      'ACADEMICO','AMARILLO',
      format('Rendimiento: se pone %s de 5 y el tutor %s. Asistencia: declara %s %% y el tutor pone %s de 5.',
        f.academic_self_rating, t.academic_rating, f.attendance_pct, t.attendance_rating), f.period);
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
    perform notificar(p.id, format('%s pasó a %s', s.full_name, case v_nivel when 'ROJO' then 'alerta crítica' else 'seguimiento preventivo' end),
                      coalesce(v_msg, 'Abrí el legajo para ver el detalle.'))
    from users_profiles p, users_profiles s
    where s.id = b.scholar_id and p.active and (p.role = 'ADMIN_FUNDACION' or p.id = b.volunteer_id);
  end if;
  return v_nivel;
end $$;

-- A quién le falta documentación. No cuenta a quienes ya quedaron fuera ni las renovaciones resueltas.
create function con_documentacion_pendiente() returns table (profile_id uuid, cuantos bigint) language sql stable security definer set search_path = public, pg_temp as $$
  select d.profile_id, count(*) from documents d
  left join applications a on d.owner_type = 'POSTULACION' and a.id = d.owner_id
  left join renewals r on d.owner_type = 'RENOVACION' and r.id = d.owner_id
  where d.status in ('PENDIENTE','RECHAZADO') and d.owner_type <> 'NOSIS'
    and coalesce(a.status::text,'') not in ('RECHAZADO_PREFILTRO','BAJA_INASISTENCIA','DICTAMEN_NO_BECABLE','NO_INGRESANTE') and r.resolution is null
  group by 1 $$;

create or replace function recordar_documentos() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if auth.uid() is not null then perform exigir_rol('ADMIN_FUNDACION'); end if;
  with i as (insert into notifications (user_id, title, body)
    select profile_id, 'Te falta documentación', case cuantos when 1 then 'Tenés 1 documento para subir o corregir.' else format('Tenés %s documentos para subir o corregir.', cuantos) end
    from con_documentacion_pendiente() returning 1)
  select count(*) into n from i;
  return n;
end $$;

/* La aplicación dice a cuántas personas va a avisar antes de hacerlo. */
create function contar_documentacion_pendiente() returns int language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  return (select count(*) from con_documentacion_pendiente());
end $$;
revoke execute on function con_documentacion_pendiente(), contar_documentacion_pendiente() from public, anon, authenticated;
grant execute on function contar_documentacion_pendiente() to authenticated;
