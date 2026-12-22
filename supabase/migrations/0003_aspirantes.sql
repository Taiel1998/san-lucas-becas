-- San Lucas Becas · Módulo 2: ciclo del aspirante, de la preinscripción al ingreso.

---------------------------------------------------------------- etapa 2: postulación y pre-filtro
create function iniciar_postulacion(p_convocation uuid, p_career uuid, p_channel text default 'OTRO', p_partner uuid default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare c convocations; v uuid;
begin
  if mi_id() is not null and mi_rol() is null then raise exception 'Primero confirmá tu correo electrónico.'; end if;
  perform exigir_rol('POSTULANTE');
  select * into c from convocations where id = p_convocation for update;   -- serializa el control del tope
  if c.id is null or not c.active or current_date not between c.open_at and c.close_at then raise exception 'La convocatoria no está abierta.'; end if;
  if not exists (select from universities_careers where id = p_career and university_id = c.university_id and active) then
    raise exception 'La carrera no pertenece a esa universidad.'; end if;
  if (select count(*) from applications where convocation_id = c.id) >= c.max_applicants then
    raise exception 'La convocatoria alcanzó el máximo de % inscripciones y ya cerró.', c.max_applicants; end if;
  if exists (select from applications a join convocations k on k.id = a.convocation_id where a.applicant_id = mi_id() and k.year = c.year) then
    raise exception 'Ya tenés una postulación para el ciclo %.', c.year; end if;
  if p_channel = 'ALIADO' and not exists (select from partner_schools where id = p_partner and active) then
    raise exception 'Elegí la institución que te recomendó.'; end if;
  insert into applications (applicant_id, convocation_id, career_id, referral_channel, referral_partner_id)
  values (mi_id(), c.id, p_career, coalesce(p_channel,'OTRO'), case when p_channel = 'ALIADO' then p_partner end) returning id into v;
  return v;
end $$;

create function mi_postulacion_en_curso() returns applications language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a applications;
begin
  perform exigir_rol('POSTULANTE');
  select * into a from applications where applicant_id = mi_id() order by created_at desc limit 1;
  if a.id is null then raise exception 'Todavía no iniciaste una postulación.'; end if;
  return a;
end $$;

-- Guarda una sección del formulario. Valida en el servidor lo mismo que valida la pantalla.
create function guardar_postulacion(p_seccion text, p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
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
    perform entre(p, 'household_size', 1, 30, 'cuántas personas viven en tu casa');
    perform entre(p, 'income', 0, 1000000000, 'los ingresos del hogar');
    perform entre(p, 'expenses', 0, 1000000000, 'los gastos del hogar');
    if coalesce(p->>'employment','') = '' then raise exception 'Indicá la situación laboral del hogar.'; end if;
    for m in select * from jsonb_array_elements(coalesce(p->'members','[]')) loop
      if coalesce(m->>'cuil','') <> '' and not cuil_valido(solo_digitos(m->>'cuil')) then
        raise exception 'El CUIL de % no es válido.', coalesce(nullif(m->>'relation',''), 'un integrante'); end if;
    end loop;
    update applications set initial_socio_json = p where id = a.id;
  else raise exception 'Sección desconocida.'; end if;
end $$;

-- El test corre con reloj del servidor: reabrir la pantalla no reinicia el tiempo.
create function iniciar_test() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a applications := mi_postulacion_en_curso(); t comprehension_tests; v_min int;
begin
  if a.status <> 'POSTULACION_EN_CURSO' then raise exception 'La postulación ya fue enviada.'; end if;
  insert into comprehension_tests (application_id) values (a.id) on conflict (application_id) do nothing;
  select * into t from comprehension_tests where application_id = a.id;
  if t.taken_at is not null then raise exception 'Ya hiciste el test. Se puede rendir una sola vez.'; end if;
  select (rules_json->>'test_minutos')::int into v_min from convocations where id = a.convocation_id;
  return jsonb_build_object('text', (select value->>'texto' from settings where id = 'test_lectura'),
    'seconds_left', greatest(0, v_min*60 - extract(epoch from now() - t.started_at)::int),
    'questions', (select jsonb_agg(jsonb_build_object('id',id,'prompt',prompt,'options',options) order by position) from test_questions where kind = 'LECTOCOMPRENSION'));
end $$;

create function corregir(p_kind text, p_answers jsonb) returns int language sql stable security definer set search_path = public, pg_temp as $$
  select round(100.0 * count(*) filter (where (p_answers->>(id::text)) = correct::text) / count(*))::int from test_questions where kind = p_kind $$;

create function enviar_test(p_answers jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a applications := mi_postulacion_en_curso(); t comprehension_tests; r jsonb; v int;
begin
  select * into t from comprehension_tests where application_id = a.id for update;
  if t.id is null or t.taken_at is not null then raise exception 'No hay un test en curso.'; end if;
  select rules_json into r from convocations where id = a.convocation_id;
  -- 30 s de gracia por la red; fuera de tiempo el test vale cero
  if now() > t.started_at + make_interval(mins => (r->>'test_minutos')::int, secs => 30) then p_answers := '{}'; end if;
  v := coalesce(corregir('LECTOCOMPRENSION', coalesce(p_answers,'{}')), 0);
  update comprehension_tests set taken_at = now(), answers = p_answers, score = v,
    passed_filter = v >= (r->>'test_corte')::int, needs_workshop = v >= (r->>'test_corte')::int and v < (r->>'test_taller')::int
  where id = t.id;
  return jsonb_build_object('score', v, 'passed', v >= (r->>'test_corte')::int, 'workshop', v >= (r->>'test_corte')::int and v < (r->>'test_taller')::int);
end $$;

-- Motor de reglas duras, sin excepciones: devuelve el primer motivo de rechazo o null.
-- Cada convocatoria define sus parámetros; una regla sin valor no se aplica
-- (hay universidades que no exigen promedio mínimo).
create function motivo_prefiltro(p_app uuid) returns motivo_rechazo language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a applications; r jsonb; car universities_careers; u universities; l localities; t comprehension_tests; v_edad int;
begin
  select * into a from applications where id = p_app;
  select rules_json into r from convocations where id = a.convocation_id;
  select * into car from universities_careers where id = a.career_id;
  select * into u from universities where id = car.university_id;
  select * into l from localities where id = a.personal_json->>'locality_id';
  select * into t from comprehension_tests where application_id = p_app;
  v_edad := extract(year from age((a.personal_json->>'birth_date')::date));
  return case
    when v_edad < (r->>'edad_min')::int or v_edad > (r->>'edad_max')::int then 'EDAD'
    when coalesce((r->>'requiere_argentino')::boolean, false) and a.personal_json->>'nationality' = 'EXTRANJERA' then 'NACIONALIDAD'
    when not car.is_compatible or not car.active then 'INCOMPATIBILIDAD_CARRERA'
    when a.edu_data_json->>'secondary_status' = 'ADEUDA_MATERIAS' then 'ADEUDA_MATERIAS'
    when (a.edu_data_json->>'average')::numeric < (r->>'promedio_min')::numeric then 'REQUISITO_ACADEMICO'
    when (a.edu_data_json->>'sanctions')::boolean then 'SANCION_DISCIPLINARIA'
    when (a.initial_socio_json->>'income')::numeric / (a.initial_socio_json->>'household_size')::int > (r->>'ingreso_per_capita_max')::numeric then 'CORTE_SOCIOECONOMICO'
    when distancia_km(l.lat, l.lng, u.lat, u.lng) > (r->>'radio_km')::numeric then 'FUERA_RADIO_GEOGRAFICO'
    when not t.passed_filter then 'LECTOCOMPRENSION' end::motivo_rechazo;
end $$;

create function enviar_postulacion(p_declaro boolean) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a applications := mi_postulacion_en_curso(); m motivo_rechazo; d text;
begin
  if a.status <> 'POSTULACION_EN_CURSO' then raise exception 'La postulación ya fue enviada.'; end if;
  if a.personal_json = '{}' or a.edu_data_json = '{}' or a.initial_socio_json = '{}' then raise exception 'Te falta completar una sección.'; end if;
  if not exists (select from comprehension_tests where application_id = a.id and taken_at is not null) then raise exception 'Te falta hacer el test de lectocomprensión.'; end if;
  if p_declaro is not true then raise exception 'Para enviar tenés que confirmar que los datos son verdaderos.'; end if;
  m := motivo_prefiltro(a.id);
  update applications set status = case when m is null then 'PRE_APROBADO' else 'RECHAZADO_PREFILTRO' end::estado_postulacion,
    rejection_reason = m, submitted_at = now(), sworn_at = now(),
    -- motivos que pueden cambiar de un año a otro: se guardan para volver a contactar
    recontact = coalesce(m in ('ADEUDA_MATERIAS','INCOMPATIBILIDAD_CARRERA','FUERA_RADIO_GEOGRAFICO','LECTOCOMPRENSION'), false)
  where id = a.id;
  if m is null then
    foreach d in array array['DNI','BOLETIN','CERTIFICADO_ESCOLAR','COMPROBANTE_INGRESOS'] loop
      insert into documents (owner_type, owner_id, profile_id, doc_type) values ('POSTULACION', a.id, a.applicant_id, d);
    end loop;
    perform notificar(a.applicant_id, 'Superaste el pre-filtro', 'Ya podés subir tus documentos, prepararte para el ingreso y reservar tu charla informativa.');
  end if;
  return jsonb_build_object('status', case when m is null then 'PRE_APROBADO' else 'RECHAZADO_PREFILTRO' end, 'reason', m);
end $$;

create function marcar_recontacto(p_app uuid, p_valor boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  update applications set recontact = p_valor where id = p_app
    and status in ('RECHAZADO_PREFILTRO','BAJA_INASISTENCIA','DICTAMEN_NO_BECABLE','NO_INGRESANTE');
  if not found then raise exception 'Solo se marca para re-contacto a quien quedó fuera del proceso.'; end if;
end $$;

---------------------------------------------------------------- etapa 3: documentos y preparación
create function registrar_documento(p_id uuid, p_path text, p_name text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_path not like auth.uid()::text || '/%' then raise exception 'Ruta de archivo no válida.'; end if;
  if lower(p_name) !~ '\.(pdf|jpg|jpeg|png)$' then raise exception 'El archivo tiene que ser PDF, JPG o PNG.'; end if;
  update documents set storage_path = p_path, file_name = left(p_name, 120), status = 'EN_REVISION', reviewer_notes = null, reviewed_by = null, updated_at = now()
  where id = p_id and profile_id = mi_id() and owner_type <> 'NOSIS' and status <> 'APROBADO';
  if not found then raise exception 'No podés cambiar ese documento.' using errcode = '42501'; end if;
end $$;

create function revisar_documento(p_id uuid, p_ok boolean, p_notes text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare d documents;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  if not p_ok and length(trim(coalesce(p_notes,''))) < 5 then raise exception 'Escribí qué hay que corregir.'; end if;
  update documents set status = case when p_ok then 'APROBADO' else 'RECHAZADO' end::estado_documento, reviewer_notes = case when p_ok then null else trim(p_notes) end,
    reviewed_by = mi_id(), updated_at = now() where id = p_id and status = 'EN_REVISION' returning * into d;
  if d.id is null then raise exception 'Ese documento no está en revisión.'; end if;
  if not p_ok then perform notificar(d.profile_id, 'Tenés un documento para corregir', trim(p_notes)); end if;
end $$;

-- Aviso a quienes tienen documentos sin subir o para corregir.
create function recordar_documentos() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if auth.uid() is not null then perform exigir_rol('ADMIN_FUNDACION'); end if;
  with p as (select profile_id, count(*) c from documents where status in ('PENDIENTE','RECHAZADO') and owner_type <> 'NOSIS' group by 1),
  i as (insert into notifications (user_id, title, body)
        select profile_id, 'Te falta documentación', format('Tenés %s documento(s) sin subir o para corregir.', c) from p returning 1)
  select count(*) into n from i;
  return n;
end $$;

-- Recordatorio previo a la charla: una sola vez por reserva, cuando faltan dos días o menos.
create function recordar_charlas() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if auth.uid() is not null then perform exigir_rol('ADMIN_FUNDACION'); end if;
  with r as (
    update info_sessions_attendance i set reminded_at = now() from info_sessions s
    where s.id = i.session_id and not s.closed and not i.attended and i.reminded_at is null
      and s.starts_at > now() and s.starts_at <= now() + interval '2 days'
    returning i.application_id, s.starts_at, s.place),
  x as (insert into notifications (user_id, title, body)
        select a.applicant_id, 'Tu charla informativa es pronto',
          format('Te esperamos el %s en %s. Es obligatoria: llevá tu DNI y el código QR de la sección Charla. Si no podés ir, cambiá de turno antes.',
            to_char(r.starts_at at time zone 'America/Argentina/Buenos_Aires','DD/MM "a las" HH24:MI'), r.place)
        from r join applications a on a.id = r.application_id returning 1)
  select count(*) into n from x;
  return n;
end $$;

-- Recordatorio anual a los aliados (escuelas, vicarías): una vez por año, con las fechas de la
-- convocatoria. Avisa dentro de la plataforma a las cuentas de cada aliado y deja registrada la fecha.
create function recordar_aliados() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int; v_cierre date; v_texto text;
begin
  if auth.uid() is not null then perform exigir_rol('ADMIN_FUNDACION'); end if;
  select min(close_at) into v_cierre from convocations where active and close_at >= current_date;
  if v_cierre is null then raise exception 'No hay ninguna convocatoria vigente o próxima para anunciar.'; end if;
  v_texto := format('La convocatoria de este año recibe postulaciones hasta el %s. Requisitos: menos de 21 años, secundario sin materias pendientes y sin sanciones. Invitá a tus alumnos a postularse desde la página de inicio.', to_char(v_cierre,'DD/MM/YYYY'));
  with r as (
    update partner_schools set reminder_sent_at = now()
    where active and (reminder_sent_at is null or extract(year from reminder_sent_at) < extract(year from current_date)) returning id),
  x as (insert into notifications (user_id, title, body)
        select p.id, 'Se acerca la convocatoria de becas', v_texto from users_profiles p join r on r.id = p.partner_id
        where p.role = 'ALIADO_ESTRATEGICO' and p.active returning 1)
  select (select count(*) from r) into n from (select count(*) from x) y;
  return n;
end $$;

create function preguntas_simulacro(p_material text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a applications := mi_postulacion_en_curso();
begin
  if a.status in ('POSTULACION_EN_CURSO','RECHAZADO_PREFILTRO') then raise exception 'La preparación se habilita al superar el pre-filtro.'; end if;
  return (select jsonb_agg(jsonb_build_object('id',id,'prompt',prompt,'options',options) order by position) from test_questions where kind = p_material and kind <> 'LECTOCOMPRENSION');
end $$;

create function enviar_simulacro(p_material text, p_answers jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a applications := mi_postulacion_en_curso(); v int; d jsonb;
begin
  if a.status in ('POSTULACION_EN_CURSO','RECHAZADO_PREFILTRO') or p_material = 'LECTOCOMPRENSION'
     or not exists (select from preparation_materials where id = p_material and mock_minutes is not null) then raise exception 'Simulacro no disponible.'; end if;
  v := corregir(p_material, coalesce(p_answers,'{}'));
  select jsonb_object_agg(id, correct) into d from test_questions where kind = p_material;
  insert into mock_attempts (application_id, material_id, score, detail) values (a.id, p_material, v, coalesce(p_answers,'{}'));
  return jsonb_build_object('score', v, 'correct', d);
end $$;

create function guardar_vocacional(p_answers jsonb) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare a applications := mi_postulacion_en_curso(); v_areas jsonb; v_top text;
begin
  if a.status in ('POSTULACION_EN_CURSO','RECHAZADO_PREFILTRO') then raise exception 'La orientación se habilita al superar el pre-filtro.'; end if;
  -- cada respuesta tiene clave AREA_n y un valor de 1 a 5
  select jsonb_object_agg(area, pts) into v_areas from (
    select split_part(key,'_',1) area, sum(least(5,greatest(1,value::int))) pts from jsonb_each_text(p_answers) where value ~ '^\d$' group by 1) x;
  select key into v_top from jsonb_each_text(v_areas) order by value::int desc, key limit 1;
  if v_top is null then raise exception 'Respondé las preguntas.'; end if;
  insert into vocational_results (application_id, answers, areas, top_area) values (a.id, p_answers, v_areas, v_top)
  on conflict (application_id) do update set answers = excluded.answers, areas = excluded.areas, top_area = excluded.top_area, taken_at = now();
  return v_top;
end $$;

create function registrar_taller(p_app uuid, p_attended boolean, p_notes text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  update comprehension_tests set workshop_attended = p_attended, workshop_notes = nullif(trim(p_notes),'') where application_id = p_app and needs_workshop;
  if not found then raise exception 'Esa persona no está derivada al taller.'; end if;
end $$;

---------------------------------------------------------------- etapa 4: charla informativa obligatoria
create function reservar_charla(p_session uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a applications := mi_postulacion_en_curso(); s info_sessions;
begin
  if a.status not in ('PRE_APROBADO','CHARLA_RESERVADA') then raise exception 'La reserva de charla no está habilitada en esta etapa.'; end if;
  select * into s from info_sessions where id = p_session for update;
  if s.id is null or s.convocation_id <> a.convocation_id or s.closed or s.starts_at <= now() then raise exception 'Ese turno no está disponible.'; end if;
  if (select count(*) from info_sessions_attendance where session_id = s.id and application_id <> a.id) >= s.capacity then raise exception 'Ese turno ya no tiene lugar.'; end if;
  insert into info_sessions_attendance (session_id, application_id) values (s.id, a.id)
  on conflict (application_id) do update set session_id = excluded.session_id;
  update applications set status = 'CHARLA_RESERVADA' where id = a.id;
  perform notificar(a.applicant_id, 'Reservaste tu charla informativa',
    format('Te esperamos el %s en %s. Llevá el código QR que ves en la sección Charla.', to_char(s.starts_at at time zone 'America/Argentina/Buenos_Aires','DD/MM "a las" HH24:MI'), s.place));
end $$;

-- Acreditación en puerta: escaneo del QR o presente manual. Es la llave de la etapa siguiente:
-- abre la evaluación socioambiental y el registro que completa la universidad.
create function acreditar(p_token text) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare t info_sessions_attendance; a applications; n text; v_tok text := lower(trim(coalesce(p_token,'')));
begin
  perform exigir_rol('ADMIN_FUNDACION');
  -- el QR trae el código completo; a mano alcanza con los primeros 8 caracteres
  if v_tok !~ '^[0-9a-f]{8,32}$' or (select count(*) from info_sessions_attendance where qr_token like v_tok || '%') <> 1 then
    raise exception 'El código no corresponde a ninguna reserva.'; end if;
  select * into t from info_sessions_attendance where qr_token like v_tok || '%' for update;
  select * into a from applications where id = t.application_id;
  select full_name into n from users_profiles where id = a.applicant_id;
  if t.attended then return jsonb_build_object('name', n, 'repeated', true); end if;
  if a.status <> 'CHARLA_RESERVADA' then raise exception 'La reserva de % ya no está vigente.', n; end if;
  update info_sessions_attendance set attended = true, checked_in_at = now() where id = t.id;
  update applications set status = 'CHARLA_ASISTIDA' where id = a.id;
  insert into socioeconomic_evaluations (application_id, zone)
  values (a.id, (select zone from localities where id = a.personal_json->>'locality_id')) on conflict (application_id) do nothing;
  insert into university_exam_records (application_id) values (a.id) on conflict (application_id) do nothing;
  return jsonb_build_object('name', n, 'repeated', false);
end $$;

create function cerrar_charla(p_session uuid) returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  update info_sessions set closed = true where id = p_session and not closed and starts_at <= now();
  if not found then raise exception 'Solo se puede cerrar una charla que ya empezó.'; end if;
  update applications set status = 'BAJA_INASISTENCIA', rejection_reason = 'NO_ASISTIO_CHARLA', recontact = true
  where status = 'CHARLA_RESERVADA' and id in (select application_id from info_sessions_attendance where session_id = p_session and not attended);
  get diagnostics n = row_count;
  return n;
end $$;

---------------------------------------------------------------- etapa 5: evaluación socioambiental
create function asignar_dupla(p_app uuid, p_v1 uuid, p_v2 uuid, p_date date) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a applications;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  if p_v1 is null or p_v2 is null or p_v1 = p_v2 or (select count(*) from users_profiles where id in (p_v1,p_v2) and role = 'VOLUNTARIO_CAMPO' and active) <> 2 then
    raise exception 'La dupla necesita dos voluntarios de campo distintos.'; end if;
  select * into a from applications where id = p_app;
  if a.status not in ('CHARLA_ASISTIDA','SOCIOAMBIENTAL_PENDIENTE') then raise exception 'Primero tiene que acreditar la asistencia a la charla.'; end if;
  if exists (select from socioeconomic_evaluations where application_id = p_app and visited_at is not null) then raise exception 'La visita ya fue relevada.'; end if;
  update socioeconomic_evaluations set volunteer_pair_ids = array[p_v1,p_v2], scheduled_for = p_date where application_id = p_app;
  if a.status = 'CHARLA_ASISTIDA' then update applications set status = 'SOCIOAMBIENTAL_PENDIENTE' where id = p_app; end if;
  perform notificar(u.id, 'Tenés una visita asignada', 'Mirá los datos de la entrevista en Mis visitas.') from users_profiles u where u.id in (p_v1, p_v2);
end $$;

-- Cruce de coherencia (declaración inicial vs. Nosis vs. visita) y matriz de tabulación.
-- Los pesos y cortes salen de settings.matriz_socioambiental; el resultado es una sugerencia.
create function tabular(p_app uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a applications; e socioeconomic_evaluations; m jsonb; d jsonb := '[]'; k text; ref numeric; v numeric; origen text;
        inc numeric; per numeric; pts_i int; pts_v int; pts_f int; pts_g int; tot int; cap numeric;
begin
  select * into a from applications where id = p_app;
  select * into e from socioeconomic_evaluations where application_id = p_app;
  select value into m from settings where id = 'matriz_socioambiental';
  foreach k in array array['income','expenses','household_size'] loop
    ref := (a.initial_socio_json->>k)::numeric;
    foreach origen in array array['nosis','visita'] loop
      v := (case origen when 'nosis' then e.nosis_summary_json else e.field_visit_json end ->> k)::numeric;
      if v is not null and abs(v - ref) > ref * (case when k = 'household_size' then 0 else (m->>'tolerancia_pct')::numeric / 100 end) then
        d := d || jsonb_build_object('field', k, 'source', origen, 'declared', ref, 'found', v,
          'pct', case when ref > 0 then round(100*(v-ref)/ref) end);
      end if;
    end loop;
  end loop;
  if e.field_visit_json is not null then
    select (rules_json->>'ingreso_per_capita_max')::numeric into cap from convocations where id = a.convocation_id;
    -- para puntuar se usa el mayor ingreso conocido, nunca el más conveniente
    inc := greatest((e.field_visit_json->>'income')::numeric, coalesce((e.nosis_summary_json->>'income')::numeric,0));
    per := inc / greatest((e.field_visit_json->>'household_size')::int,1);
    pts_i := round(100 * greatest(0, least(1, 1 - per / cap)));
    pts_v := case e.field_visit_json->>'housing' when 'PRECARIA' then 100 when 'INQUILINATO' then 75 when 'PRESTADA' then 65 when 'ALQUILADA' then 55 else 25 end;
    pts_f := least(100, 25 * coalesce((e.field_visit_json->>'dependents')::int,0));
    pts_g := round(100 * least(1, (e.field_visit_json->>'expenses')::numeric / greatest(inc,1)));
    tot := round((pts_i*(m->>'peso_ingresos')::numeric + pts_v*(m->>'peso_vivienda')::numeric + pts_f*(m->>'peso_familia')::numeric + pts_g*(m->>'peso_gastos')::numeric)
      / ((m->>'peso_ingresos')::numeric + (m->>'peso_vivienda')::numeric + (m->>'peso_familia')::numeric + (m->>'peso_gastos')::numeric));
  end if;
  update socioeconomic_evaluations set discrepancies_json = d, score = tot,
    score_detail = case when tot is not null then jsonb_build_object('ingresos',pts_i,'vivienda',pts_v,'familia',pts_f,'gastos',pts_g) end,
    suggested_verdict = case when tot is null then null
      when tot < (m->>'corte_duda')::int then 'NO_BECABLE'
      -- con ingresos inconsistentes nunca se sugiere BECABLE en forma directa
      when tot < (m->>'corte_becable')::int or exists (select from jsonb_array_elements(d) x where x->>'field' = 'income') then 'EN_DUDA'
      else 'BECABLE' end::dictamen
  where application_id = p_app;
end $$;

-- Cruce exprés: importa el informe Nosis por CUIL del postulante o de un integrante del hogar.
create function cargar_nosis(p_rows jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; i int := 0; res jsonb := '[]'; v uuid; v_cuil text; v_miembros jsonb;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'La planilla no tiene filas.'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1; v := null;
    begin
      v_cuil := solo_digitos(r->>'cuil');
      if replace(coalesce(r->>'ingresos',''),',','.') !~ '^\d+(\.\d+)?$' then raise exception 'Falta el ingreso o no es un número'; end if;
      select e.application_id into v from socioeconomic_evaluations e join applications a on a.id = e.application_id join users_profiles p on p.id = a.applicant_id
      where a.status in ('CHARLA_ASISTIDA','SOCIOAMBIENTAL_PENDIENTE') and (p.cuil_cuit = v_cuil or exists (
        select from jsonb_array_elements(coalesce(a.initial_socio_json->'members','[]')) x where solo_digitos(x->>'cuil') = v_cuil))
      limit 1;
      if v is null then raise exception 'No hay una evaluación en curso para el CUIL %', r->>'cuil'; end if;
      select coalesce(jsonb_agg(x), '[]') into v_miembros from socioeconomic_evaluations e,
        jsonb_array_elements(coalesce(e.nosis_summary_json->'members','[]')) x where e.application_id = v and x->>'cuil' <> v_cuil;
      v_miembros := v_miembros || jsonb_strip_nulls(jsonb_build_object('cuil', v_cuil, 'income', replace(r->>'ingresos',',','.')::numeric,
        'credit_status', nullif(r->>'situacion',''), 'assets', nullif(r->>'bienes','')));
      update socioeconomic_evaluations set nosis_summary_json = jsonb_build_object('members', v_miembros, 'imported_at', now(),
        'income', (select sum((x->>'income')::numeric) from jsonb_array_elements(v_miembros) x)) where application_id = v;
      perform tabular(v);
      res := res || jsonb_build_object('fila', i, 'ok', true, 'mensaje', 'Cruzado');
    exception when others then res := res || jsonb_build_object('fila', i, 'ok', false, 'mensaje', sqlerrm); end;
  end loop;
  return res;
end $$;

-- Informe Nosis en PDF: lo adjunta la Fundación al legajo de la evaluación. El postulante no lo ve.
create function adjuntar_nosis(p_app uuid, p_path text, p_name text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare e socioeconomic_evaluations; v_applicant uuid;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  select * into e from socioeconomic_evaluations where application_id = p_app;
  if e.id is null then raise exception 'Esa postulación todavía no tiene evaluación socioambiental.'; end if;
  if coalesce(trim(p_path),'') = '' then raise exception 'Falta el archivo.'; end if;
  select applicant_id into v_applicant from applications where id = p_app;
  insert into documents (owner_type, owner_id, profile_id, doc_type, storage_path, file_name, status, reviewed_by)
  values ('NOSIS', e.id, v_applicant, 'INFORME_NOSIS', p_path, p_name, 'APROBADO', mi_id())
  on conflict (owner_id, doc_type) do update set storage_path = excluded.storage_path, file_name = excluded.file_name, reviewed_by = excluded.reviewed_by, updated_at = now();
end $$;

-- El voluntario recibe solo lo necesario para la entrevista: sin DNI, CUIL, Nosis ni montos declarados.
create function visitas_asignadas() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('VOLUNTARIO_CAMPO');
  return (select coalesce(jsonb_agg(x order by x.visited_at nulls first, x.scheduled_for nulls last), '[]') from (
    select a.id, p.full_name, p.phone, p.address, p.locality, e.zone, e.scheduled_for, e.visited_at,
      (a.initial_socio_json->>'household_size')::int household_size, a.initial_socio_json->>'employment' employment, a.edu_data_json->>'school' school,
      (select coalesce(jsonb_agg(jsonb_build_object('relation', m->>'relation', 'age', m->>'age', 'occupation', m->>'occupation')), '[]')
         from jsonb_array_elements(coalesce(a.initial_socio_json->'members','[]')) m) members,
      (select q.full_name from users_profiles q where q.id = any(e.volunteer_pair_ids) and q.id <> mi_id() limit 1) partner
    from socioeconomic_evaluations e join applications a on a.id = e.application_id join users_profiles p on p.id = a.applicant_id
    where mi_id() = any(e.volunteer_pair_ids) and (a.status = 'SOCIOAMBIENTAL_PENDIENTE' or e.visited_at > now() - interval '30 days')) x);
end $$;

create function enviar_visita(p_app uuid, p jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('VOLUNTARIO_CAMPO');
  if coalesce(p->>'housing','') not in ('PROPIA','ALQUILADA','PRESTADA','INQUILINATO','PRECARIA') then raise exception 'Indicá el tipo de vivienda.'; end if;
  perform entre(p, 'household_size', 1, 30, 'cuántas personas conviven');
  perform entre(p, 'income', 0, 1000000000, 'los ingresos verificados');
  perform entre(p, 'expenses', 0, 1000000000, 'los gastos reales');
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

-- El dictamen lo emite siempre una persona de la Fundación; si difiere del sugerido, lo fundamenta.
create function dictaminar(p_app uuid, p_verdict dictamen, p_notes text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare e socioeconomic_evaluations;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  select * into e from socioeconomic_evaluations where application_id = p_app;
  if e.visited_at is null then raise exception 'Falta el relevamiento de la visita.'; end if;
  if p_verdict is distinct from e.suggested_verdict and length(trim(coalesce(p_notes,''))) < 5 then
    raise exception 'Fundamentá por qué el dictamen difiere del sugerido.'; end if;
  update socioeconomic_evaluations set final_verdict = p_verdict, verdict_notes = nullif(trim(p_notes),''), verdict_by = mi_id(), verdict_at = now() where application_id = p_app;
  update applications set status = ('DICTAMEN_' || p_verdict::text)::estado_postulacion,
    rejection_reason = case when p_verdict = 'NO_BECABLE' then 'DICTAMEN_NO_BECABLE'::motivo_rechazo end where id = p_app;
end $$;

---------------------------------------------------------------- etapa 6: ingreso y portal compartido con la universidad
create function derivar_a_universidad(p_app uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform exigir_rol('ADMIN_FUNDACION');
  if exists (select from documents where owner_id = p_app and status <> 'APROBADO') then raise exception 'Faltan documentos por aprobar.'; end if;
  update applications set status = 'INGRESO_EN_EVALUACION' where id = p_app;
  if not found then raise exception 'No existe esa postulación.'; end if;
  insert into university_exam_records (application_id) values (p_app) on conflict (application_id) do nothing;
  perform notificar(applicant_id, 'Pasaste a la etapa de ingreso', 'Sos candidato a la beca. Seguí tus exámenes de ingreso desde Mi estado.') from applications where id = p_app;
end $$;

-- La universidad marca qué recibió. No hay integración con sus sistemas: carga su referente.
create function marcar_checklist_universidad(p_app uuid, p_checklist jsonb, p_missing text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ok boolean; v_cl jsonb;
begin
  perform exigir_rol('REFERENTE_UNIVERSITARIO');
  v_cl := jsonb_build_object('inscripcion', coalesce((p_checklist->>'inscripcion')::boolean,false), 'documentacion', coalesce((p_checklist->>'documentacion')::boolean,false),
    'titulo', coalesce((p_checklist->>'titulo')::boolean,false), 'carta', coalesce((p_checklist->>'carta')::boolean,false), 'tramite', left(coalesce(p_checklist->>'tramite',''), 40));
  v_ok := (v_cl->>'inscripcion')::boolean and (v_cl->>'documentacion')::boolean and (v_cl->>'titulo')::boolean and (v_cl->>'carta')::boolean;
  update university_exam_records e set uni_checklist_json = v_cl, uni_docs_complete = v_ok,
    uni_docs_missing = case when v_ok then null else nullif(trim(p_missing),'') end, updated_by_uni_at = now()
  from applications a join universities_careers c on c.id = a.career_id
  where a.id = e.application_id and a.id = p_app and c.university_id = mi_universidad()
    and a.status in ('CHARLA_ASISTIDA','SOCIOAMBIENTAL_PENDIENTE','DICTAMEN_BECABLE','DICTAMEN_EN_DUDA','INGRESO_EN_EVALUACION');
  if not found then raise exception 'Esa persona no está en proceso en tu universidad.' using errcode = '42501'; end if;
  if not v_ok and coalesce(trim(p_missing),'') <> '' then
    perform notificar(applicant_id, 'La universidad necesita documentación', trim(p_missing)) from applications where id = p_app; end if;
end $$;

create function crear_beca(p_app uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a applications; c convocations;
begin
  select * into a from applications where id = p_app;
  select * into c from convocations where id = a.convocation_id;
  update applications set status = 'ADMITIDO_BECADO' where id = p_app;
  -- misma persona, mismo perfil: pasa de postulante a becado sin duplicarse
  update users_profiles set role = 'BECADO' where id = a.applicant_id;
  insert into scholarships (scholar_id, application_id, university_id, career_id, cohort_year, study_year)
  values (a.applicant_id, a.id, c.university_id, a.career_id, c.year, 1);
  perform notificar(a.applicant_id, 'Ingresaste y tenés tu beca', 'Desde ahora vas a ver el seguimiento de tu beca en esta misma cuenta.');
end $$;

create function cargar_resultado(p_app uuid, p_scores jsonb, p_status text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a applications; c convocations; v_notas jsonb;
begin
  perform exigir_rol('REFERENTE_UNIVERSITARIO');
  if coalesce(p_status,'') not in ('PENDIENTE','ADMITIDO','NO_ADMITIDO') then raise exception 'La condición tiene que ser pendiente, admitido o no admitido.'; end if;
  if exists (select from jsonb_each_text(coalesce(p_scores,'{}')) where trim(key) = '' or value !~ '^\d+(\.\d+)?$' or value::numeric > 10) then
    raise exception 'Las notas van de 0 a 10 y cada una lleva el nombre de la materia.'; end if;
  update university_exam_records e set exam_scores_json = e.exam_scores_json || coalesce(p_scores,'{}'), admission_status = p_status, updated_by_uni_at = now()
  from applications x join universities_careers k on k.id = x.career_id
  where x.id = e.application_id and x.id = p_app and k.university_id = mi_universidad() and x.status = 'INGRESO_EN_EVALUACION'
  returning e.exam_scores_json into v_notas;
  if not found then raise exception 'Esa persona no está en evaluación de ingreso en tu universidad.' using errcode = '42501'; end if;
  select * into a from applications where id = p_app;
  if p_status = 'ADMITIDO' then
    if v_notas = '{}' then raise exception 'Cargá al menos una nota antes de marcar el ingreso.'; end if;
    select * into c from convocations where id = a.convocation_id for update;
    if (select count(*) from applications where convocation_id = c.id and status = 'ADMITIDO_BECADO') < c.scholarship_quota then
      perform crear_beca(p_app);
    else
      -- cupo completo: decide la Fundación, que puede ampliar el cupo o cerrar el caso
      perform notificar(u.id, 'Ingreso sin cupo disponible', format('%s aprobó el ingreso, pero la convocatoria ya cubrió sus %s becas.',
        (select full_name from users_profiles where id = a.applicant_id), c.scholarship_quota)) from users_profiles u where u.role = 'ADMIN_FUNDACION' and u.active;
    end if;
  elsif p_status = 'NO_ADMITIDO' then
    update applications set status = 'NO_INGRESANTE', rejection_reason = 'NO_APROBO_INGRESO', recontact = true where id = p_app;
  end if;
end $$;

-- La Fundación resuelve a quien aprobó el ingreso cuando el cupo ya estaba completo.
create function resolver_sin_cupo(p_app uuid, p_adjudicar boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a applications; c convocations;
begin
  perform exigir_rol('ADMIN_FUNDACION');
  select * into a from applications where id = p_app;
  if a.status is distinct from 'INGRESO_EN_EVALUACION' or not exists (select from university_exam_records where application_id = p_app and admission_status = 'ADMITIDO') then
    raise exception 'Esa persona no está esperando cupo.'; end if;
  select * into c from convocations where id = a.convocation_id for update;
  if p_adjudicar then
    if (select count(*) from applications where convocation_id = c.id and status = 'ADMITIDO_BECADO') >= c.scholarship_quota then
      raise exception 'La convocatoria ya cubrió sus % becas. Ampliá el cupo para adjudicar.', c.scholarship_quota; end if;
    perform crear_beca(p_app);
  else
    update applications set status = 'NO_INGRESANTE', rejection_reason = 'SIN_CUPO', recontact = true where id = p_app;
  end if;
end $$;

create function importar_notas(p_rows jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; i int := 0; res jsonb := '[]'; v uuid;
begin
  perform exigir_rol('REFERENTE_UNIVERSITARIO');
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'La planilla no tiene filas.'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1; v := null;
    begin
      select a.id into v from applications a join users_profiles p on p.id = a.applicant_id join universities_careers c on c.id = a.career_id
      where p.dni = solo_digitos(r->>'dni') and c.university_id = mi_universidad() and a.status = 'INGRESO_EN_EVALUACION';
      if v is null then raise exception 'No hay nadie en evaluación de ingreso con el DNI %', r->>'dni'; end if;
      if coalesce(trim(r->>'materia'),'') = '' then raise exception 'Falta la materia'; end if;
      perform cargar_resultado(v, jsonb_build_object(trim(r->>'materia'), replace(trim(r->>'nota'),',','.')),
        replace(upper(coalesce(nullif(trim(r->>'condicion'),''),'PENDIENTE')), ' ', '_'));
      res := res || jsonb_build_object('fila', i, 'ok', true, 'mensaje', 'Cargada');
    exception when others then res := res || jsonb_build_object('fila', i, 'ok', false, 'mensaje', sqlerrm); end;
  end loop;
  return res;
end $$;
