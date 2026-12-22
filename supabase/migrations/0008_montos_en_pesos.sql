-- Montos en pesos escritos como se escriben acá: «950.000», «$ 1.650.000», «950000,50».
-- Hasta acá el punto de miles se tomaba como decimal y «950.000» quedaba guardado como 950.
-- Un punto seguido de tres cifras separa miles; una o dos cifras al final son centavos. Si no se entiende, null.
create function monto(p_texto text) returns numeric language sql immutable set search_path = public, pg_temp as $$
  select case when t ~ '^\d{1,3}(\.\d{3})+(,\d{1,2})?$' then replace(replace(t, '.', ''), ',', '.')::numeric
              when t ~ '^\d+([.,]\d{1,2})?$' then replace(t, ',', '.')::numeric end
  from (select regexp_replace(coalesce(p_texto,''), '[$[:space:]]', '', 'g') t) x $$;

create function entre_monto(p jsonb, k text, etiqueta text) returns numeric language plpgsql immutable set search_path = public, pg_temp as $$
declare v numeric := monto(p->>k);
begin
  if coalesce(trim(p->>k),'') = '' then raise exception 'Completá %.', etiqueta; end if;
  if v is null or v > 1000000000 then raise exception 'Revisá %: escribí el monto en pesos, por ejemplo 950.000.', etiqueta; end if;
  return v;
end $$;
revoke execute on function monto(text), entre_monto(jsonb, text, text) from public, anon, authenticated;

create or replace function guardar_postulacion(p_seccion text, p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a applications := mi_postulacion_en_curso(); v_dni text := solo_digitos(p->>'dni'); v_cuil text := solo_digitos(p->>'cuil'); m jsonb;
begin
  if a.status <> 'POSTULACION_EN_CURSO' then raise exception 'La postulación ya fue enviada.'; end if;
  if p_seccion = 'personal' then
    if v_dni !~ '^[0-9]{7,8}$' then raise exception 'El DNI debe tener 7 u 8 números.'; end if;
    if not cuil_valido(v_cuil) then raise exception 'El CUIL no es válido. Revisá los 11 números.'; end if;
    if ltrim(substr(v_cuil,3,8),'0') <> ltrim(v_dni,'0') then raise exception 'El CUIL no corresponde a ese DNI.'; end if;
    if exists (select from users_profiles where (dni = v_dni or cuil_cuit = v_cuil) and id <> mi_id()) then
      raise exception 'Ya hay una persona registrada con ese DNI o CUIL.'; end if;
    if not exists (select from localities where id = p->>'locality_id') then raise exception 'Elegí una localidad de la lista.'; end if;
    if coalesce(p->>'birth_date','') !~ '^\d{4}-\d\d-\d\d$' or (p->>'birth_date')::date > current_date - interval '10 years'
       or (p->>'birth_date')::date < current_date - interval '80 years' then raise exception 'Revisá la fecha de nacimiento.'; end if;
    if coalesce(p->>'nationality','') not in ('ARGENTINA','NATURALIZADA','EXTRANJERA') then raise exception 'Indicá tu nacionalidad.'; end if;
    if length(trim(coalesce(p->>'address',''))) < 4 or length(solo_digitos(p->>'phone')) < 8 then raise exception 'Completá tu domicilio y un teléfono de contacto.'; end if;
    update users_profiles set dni = v_dni, cuil_cuit = v_cuil, phone = trim(p->>'phone'), address = trim(p->>'address'),
      locality = (select name from localities where id = p->>'locality_id') where id = mi_id();
    update applications set personal_json = p || jsonb_build_object('dni', v_dni, 'cuil', v_cuil) where id = a.id;
  elsif p_seccion = 'educacion' then
    if length(trim(coalesce(p->>'school',''))) < 3 then raise exception 'Escribí el nombre de tu escuela.'; end if;
    perform entre(p, 'average', 1, 10, 'el promedio');
    if (p->>'sanctions') is null then raise exception 'Indicá si tuviste sanciones disciplinarias.'; end if;
    if coalesce(p->>'secondary_status','') not in ('CURSANDO','EGRESADO','ADEUDA_MATERIAS') then raise exception 'Indicá en qué situación está tu secundario.'; end if;
    update users_profiles set school = trim(p->>'school') where id = mi_id();
    update applications set edu_data_json = p || jsonb_build_object('average', replace(p->>'average',',','.')::numeric) where id = a.id;
  elsif p_seccion = 'socioeconomico' then
    p := p || jsonb_build_object('household_size', entre(p, 'household_size', 1, 30, 'cuántas personas viven en tu casa'),
      'income', entre_monto(p, 'income', 'los ingresos del hogar'), 'expenses', entre_monto(p, 'expenses', 'los gastos del hogar'));
    if coalesce(p->>'employment','') = '' then raise exception 'Indicá la situación laboral del hogar.'; end if;
    for m in select * from jsonb_array_elements(coalesce(p->'members','[]')) loop
      if coalesce(m->>'cuil','') <> '' and not cuil_valido(solo_digitos(m->>'cuil')) then
        raise exception 'El CUIL de % no es válido.', coalesce(nullif(m->>'relation',''), 'un integrante'); end if;
    end loop;
    update applications set initial_socio_json = p where id = a.id;
  else raise exception 'Sección desconocida.'; end if;
end $$;

create or replace function enviar_visita(p_app uuid, p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('VOLUNTARIO_CAMPO');
  if coalesce(p->>'housing','') not in ('PROPIA','ALQUILADA','PRESTADA','INQUILINATO','PRECARIA') then raise exception 'Indicá el tipo de vivienda.'; end if;
  p := p || jsonb_build_object('household_size', entre(p, 'household_size', 1, 30, 'cuántas personas conviven'),
    'income', entre_monto(p, 'income', 'los ingresos verificados'), 'expenses', entre_monto(p, 'expenses', 'los gastos reales'));
  if coalesce(p->>'recommendation','') not in ('BECABLE','EN_DUDA','NO_BECABLE') or length(trim(coalesce(p->>'opinion',''))) < 10 then
    raise exception 'Dejá la opinión de la dupla y su recomendación.'; end if;
  update socioeconomic_evaluations e set field_visit_json = p, visited_at = now(), visited_by = mi_id()
  from applications a where a.id = e.application_id and e.application_id = p_app and mi_id() = any(e.volunteer_pair_ids)
    and e.visited_at is null and a.status = 'SOCIOAMBIENTAL_PENDIENTE';
  if not found then raise exception 'Esa visita no está asignada a tu dupla o ya fue enviada.' using errcode = '42501'; end if;
  perform tabular(p_app);
  perform notificar(u.id, 'Llegó un relevamiento socioambiental', 'Ya podés revisar el cruce de datos y emitir el dictamen.')
    from users_profiles u where u.role = 'ADMIN_FUNDACION' and u.active;
end $$;

create or replace function cargar_nosis(p_rows jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; i int := 0; res jsonb := '[]'; v uuid; v_cuil text; v_miembros jsonb;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'La planilla no tiene filas.'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1; v := null;
    begin
      v_cuil := solo_digitos(r->>'cuil');
      if monto(r->>'ingresos') is null then raise exception 'Falta el ingreso o no es un monto en pesos'; end if;
      select e.application_id into v from socioeconomic_evaluations e join applications a on a.id = e.application_id join users_profiles p on p.id = a.applicant_id
      where a.status in ('CHARLA_ASISTIDA','SOCIOAMBIENTAL_PENDIENTE') and (p.cuil_cuit = v_cuil or exists (
        select from jsonb_array_elements(coalesce(a.initial_socio_json->'members','[]')) x where solo_digitos(x->>'cuil') = v_cuil))
      limit 1;
      if v is null then raise exception 'No hay una evaluación en curso para el CUIL %', r->>'cuil'; end if;
      select coalesce(jsonb_agg(x), '[]') into v_miembros from socioeconomic_evaluations e,
        jsonb_array_elements(coalesce(e.nosis_summary_json->'members','[]')) x where e.application_id = v and x->>'cuil' <> v_cuil;
      v_miembros := v_miembros || jsonb_strip_nulls(jsonb_build_object('cuil', v_cuil, 'income', monto(r->>'ingresos'),
        'credit_status', nullif(r->>'situacion',''), 'assets', nullif(r->>'bienes','')));
      update socioeconomic_evaluations set nosis_summary_json = jsonb_build_object('members', v_miembros, 'imported_at', now(),
        'income', (select sum((x->>'income')::numeric) from jsonb_array_elements(v_miembros) x)) where application_id = v;
      perform tabular(v);
      res := res || jsonb_build_object('fila', i, 'ok', true, 'mensaje', 'Cruzado');
    exception when others then res := res || jsonb_build_object('fila', i, 'ok', false, 'mensaje', sqlerrm); end;
  end loop;
  return res;
end $$;
