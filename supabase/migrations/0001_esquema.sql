-- San Lucas Becas · Esquema relacional (sección 7 de la especificación)
-- Una persona es una sola fila en users_profiles durante toda su historia: la postulación
-- (applications) y la beca (scholarships) apuntan al mismo perfil, sin duplicados.

create type rol_usuario as enum (
  'ADMIN_FUNDACION','BECADO','TUTOR_UADE','VOLUNTARIO_PASTORAL',
  'POSTULANTE','VOLUNTARIO_CAMPO','REFERENTE_UNIVERSITARIO',
  'ALIADO_ESTRATEGICO');   -- pedido en el kickoff: colegios y vicarías que derivan postulantes

create type estado_postulacion as enum (
  'REGISTRADO_SIN_VERIFICAR','POSTULACION_EN_CURSO','RECHAZADO_PREFILTRO','PRE_APROBADO',
  'CHARLA_RESERVADA','CHARLA_ASISTIDA','BAJA_INASISTENCIA','SOCIOAMBIENTAL_PENDIENTE',
  'DICTAMEN_BECABLE','DICTAMEN_EN_DUDA','DICTAMEN_NO_BECABLE','INGRESO_EN_EVALUACION',
  'ADMITIDO_BECADO','NO_INGRESANTE');

create type estado_beca as enum (
  'BECADO_ACTIVO_VERDE','BECADO_SEGUIMIENTO_AMARILLO','BECADO_RIESGO_ROJO','EN_RENOVACION',
  'RENOVADA','RENOVADA_CONDICIONADA','NO_RENOVADA','EGRESADO','BAJA_ABANDONO');

create type nivel_riesgo as enum ('VERDE','AMARILLO','ROJO');
create type tipo_alerta as enum ('ACADEMICO','SOCIOECONOMICO','PSICOSOCIAL','SEGUIMIENTO');
create type estado_documento as enum ('PENDIENTE','EN_REVISION','APROBADO','RECHAZADO');
create type dictamen as enum ('BECABLE','EN_DUDA','NO_BECABLE');
create type resolucion_renovacion as enum ('RENOVADA','RENOVADA_CON_CONDICION','NO_RENOVADA','BAJA_VOLUNTARIA');

create type motivo_rechazo as enum (
  'EDAD','NACIONALIDAD','REQUISITO_ACADEMICO','ADEUDA_MATERIAS','SANCION_DISCIPLINARIA',
  'INCOMPATIBILIDAD_CARRERA','CORTE_SOCIOECONOMICO','FUERA_RADIO_GEOGRAFICO','LECTOCOMPRENSION',
  'NO_ASISTIO_CHARLA','DICTAMEN_NO_BECABLE','NO_APROBO_INGRESO','SIN_CUPO','ABANDONO');

create table universities (
  id text primary key,
  name text not null,
  region text not null check (region in ('BUENOS_AIRES','INTERIOR')),
  lat numeric not null, lng numeric not null,
  -- cada universidad renueva distinto: algunas renuevan solas los primeros años
  auto_renewal_years int not null default 0 check (auto_renewal_years >= 0),
  renewal_docs text[] not null default '{ANALITICO_PARCIAL}'
);

create table universities_careers (
  id uuid primary key default gen_random_uuid(),
  university_id text not null references universities,
  university_name text not null,
  career_name text not null,
  is_compatible boolean not null default true,
  has_tutor_program boolean not null default false,
  active boolean not null default true,
  unique (university_id, career_name)
);

create table localities (
  id text primary key, name text not null, zone text not null,
  lat numeric not null, lng numeric not null
);

-- Aliados estratégicos: escuelas, vicarías y otras instituciones que derivan postulantes.
create table partner_schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'COLEGIO' check (kind in ('COLEGIO','VICARIA','OTRO')),
  zone text not null, contact_email text not null,
  visit_dates date[] not null default '{}',
  historical_yield jsonb not null default '{}',
  reminder_sent_at timestamptz,
  active boolean not null default true
);

create table users_profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users on delete set null,
  email text not null unique,
  email_verified boolean not null default false,
  role rol_usuario not null default 'POSTULANTE',
  dni text unique check (dni ~ '^[0-9]{7,8}$'),
  cuil_cuit text unique check (cuil_cuit ~ '^[0-9]{11}$'),
  full_name text not null,
  phone text, address text, locality text, school text,
  university_id text references universities,
  partner_id uuid references partner_schools,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (email = lower(email)),
  check (role <> 'REFERENTE_UNIVERSITARIO' or university_id is not null),
  check (role <> 'ALIADO_ESTRATEGICO' or partner_id is not null)
);

create table settings (id text primary key, value jsonb not null, description text not null);

create table convocations (
  id uuid primary key default gen_random_uuid(),
  year int not null,
  university_id text not null references universities,
  max_applicants int not null check (max_applicants > 0),
  scholarship_quota int not null check (scholarship_quota >= 0),
  open_at date not null, close_at date not null,
  rules_json jsonb not null,
  active boolean not null default true,
  unique (year, university_id), check (close_at > open_at)
);
-- El enlace de WhatsApp vive aparte para que nadie lo lea junto con la convocatoria pública.
create table convocation_private (
  id uuid primary key references convocations on delete cascade,
  whatsapp_url text not null
);

create table applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references users_profiles,
  convocation_id uuid not null references convocations,
  career_id uuid not null references universities_careers,
  status estado_postulacion not null default 'POSTULACION_EN_CURSO',
  personal_json jsonb not null default '{}',
  edu_data_json jsonb not null default '{}',
  initial_socio_json jsonb not null default '{}',
  -- de dónde llega: sirve para medir canales y para el seguimiento de cada aliado
  referral_channel text not null default 'OTRO' check (referral_channel in ('ALIADO','REDES','BOCA_A_BOCA','MEDIOS','OTRO')),
  referral_partner_id uuid references partner_schools,
  rejection_reason motivo_rechazo,
  recontact boolean not null default false,
  sworn_at timestamptz,              -- aceptó que la preinscripción es declaración jurada
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (applicant_id, convocation_id),
  check ((referral_channel = 'ALIADO') = (referral_partner_id is not null))
);

create table test_questions (
  id serial primary key,
  kind text not null,               -- 'LECTOCOMPRENSION' o el id del simulacro
  position int not null,
  prompt text not null,
  options jsonb not null,
  correct int not null
);

create table comprehension_tests (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references applications on delete cascade,
  started_at timestamptz not null default now(),
  taken_at timestamptz,
  answers jsonb,
  score int,
  passed_filter boolean,
  needs_workshop boolean,
  workshop_attended boolean,
  workshop_notes text
);

create table scholarships (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null unique references users_profiles,
  application_id uuid unique references applications,
  university_id text not null references universities,
  career_id uuid not null references universities_careers,
  cohort_year int not null,
  study_year int not null check (study_year between 1 and 7),
  scholarship_pct int not null default 100 check (scholarship_pct between 1 and 150),  -- UADE otorga hasta 150 %
  status estado_beca not null default 'BECADO_ACTIVO_VERDE',
  risk_level nivel_riesgo not null default 'VERDE',
  tutor_id uuid references users_profiles,
  volunteer_id uuid references users_profiles,
  gpa numeric(4,2) check (gpa between 0 and 10),
  subjects_total int not null default 0,
  subjects_last_term int not null default 0,
  is_regular boolean,
  regular_confirmed_at timestamptz,
  history_notes text,                             -- renovaciones y condicionalidades previas (migración)
  history_flags jsonb not null default '{}',      -- banderas históricas: psicosocial, socioeconomica
  created_at timestamptz not null default now()
);

create table documents (
  id uuid primary key default gen_random_uuid(),
  owner_type text not null check (owner_type in ('POSTULACION','NOSIS','RENOVACION')),
  owner_id uuid not null,
  profile_id uuid not null references users_profiles,
  doc_type text not null,
  storage_path text,
  file_name text,
  status estado_documento not null default 'PENDIENTE',
  reviewer_notes text,
  reviewed_by uuid references users_profiles,
  updated_at timestamptz not null default now(),
  unique (owner_id, doc_type)
);

create table info_sessions (
  id uuid primary key default gen_random_uuid(),
  convocation_id uuid not null references convocations,
  starts_at timestamptz not null,
  place text not null,
  capacity int not null check (capacity > 0),
  closed boolean not null default false
);
create table info_sessions_attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references info_sessions,
  application_id uuid not null unique references applications on delete cascade,
  qr_token text not null unique default replace(gen_random_uuid()::text,'-',''),
  checked_in_at timestamptz,
  attended boolean not null default false,
  reminded_at timestamptz            -- recordatorio automático previo a la charla
);

create table socioeconomic_evaluations (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references applications on delete cascade,
  volunteer_pair_ids uuid[] not null default '{}',
  priority_rank int,
  zone text,
  scheduled_for date,
  nosis_summary_json jsonb,
  field_visit_json jsonb,
  visited_at timestamptz,
  visited_by uuid references users_profiles,
  discrepancies_json jsonb not null default '[]',
  score int, score_detail jsonb,
  suggested_verdict dictamen,
  final_verdict dictamen,
  verdict_notes text,
  verdict_by uuid references users_profiles,
  verdict_at timestamptz
);

create table university_exam_records (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references applications on delete cascade,
  -- lo que la universidad marca como recibido: inscripcion, documentacion, titulo, carta, y el n.º de trámite
  uni_checklist_json jsonb not null default '{}',
  uni_docs_complete boolean not null default false,
  uni_docs_missing text,
  exam_scores_json jsonb not null default '{}',
  admission_status text not null default 'PENDIENTE' check (admission_status in ('PENDIENTE','ADMITIDO','NO_ADMITIDO')),
  updated_by_uni_at timestamptz
);

create table followup_periods (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('MENSUAL','BIMESTRAL','CUATRIMESTRAL')),
  applies_to text not null check (applies_to in ('UADE','OTRAS','TODAS')),
  opens_at date not null, due_at date not null,
  -- qué parte del ciclo lectivo ya pasó al cierre del período: con esto se proyecta
  -- si el becado llega a la meta anual (a mitad de año debería ir por la mitad)
  cycle_progress_pct int not null check (cycle_progress_pct between 1 and 100),
  check (due_at >= opens_at)
);

create table scholar_followups (
  id uuid primary key default gen_random_uuid(),
  scholarship_id uuid not null references scholarships on delete cascade,
  period text not null references followup_periods,
  attendance_pct int not null check (attendance_pct between 0 and 100),
  study_groups boolean not null,
  gpa_partial numeric(4,2) not null check (gpa_partial between 0 and 10),
  subjects_in_progress int not null check (subjects_in_progress between 0 and 20),
  subjects_passed int not null check (subjects_passed between 0 and 20),     -- aprobadas en el año
  finals_taken int not null default 0 check (finals_taken between 0 and 20),
  finals_passed int not null default 0 check (finals_passed between 0 and 20),
  academic_self_rating int not null check (academic_self_rating between 1 and 5),
  social_inclusion_json jsonb not null default '{}',
  socio_change text not null default 'SIN_CAMBIOS' check (socio_change in ('SIN_CAMBIOS','MEJORA','PERDIDA_INGRESOS')),
  difficulties text,
  psychosocial_flag boolean not null default false,
  created_at timestamptz not null default now(),
  unique (scholarship_id, period)
);

create table tutor_evaluations (
  id uuid primary key default gen_random_uuid(),
  scholarship_id uuid not null references scholarships on delete cascade,
  tutor_id uuid not null references users_profiles,
  period text not null references followup_periods,
  academic_rating int not null check (academic_rating between 1 and 5),
  attendance_rating int not null check (attendance_rating between 1 and 5),
  participation_rating int not null check (participation_rating between 1 and 5),
  dropout_risk_flag boolean not null default false,
  observations text,
  created_at timestamptz not null default now(),
  unique (scholarship_id, period)
);

create table pastoral_interventions (
  id uuid primary key default gen_random_uuid(),
  scholarship_id uuid not null references scholarships on delete cascade,
  volunteer_id uuid not null references users_profiles,
  intervention_date date not null default current_date,
  category text not null check (category in ('ENTREVISTA','LLAMADO','VISITA','DERIVACION')),
  notes_private text not null,
  psychosocial_referred boolean not null default false,
  created_at timestamptz not null default now()
);

create table risk_alerts (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references scholarships on delete cascade,
  rule text not null,
  alert_type tipo_alerta not null,
  severity nivel_riesgo not null check (severity <> 'VERDE'),
  detail text not null,
  period text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references users_profiles,
  resolution_note text,
  -- plan de intervención (alerta crítica) o seguimiento preventivo (alerta amarilla)
  plan_text text, plan_owner text, plan_review_at date,
  plan_at timestamptz, plan_by uuid references users_profiles
);
create unique index una_alerta_abierta_por_regla on risk_alerts (entity_id, rule) where resolved_at is null;

create table renewals (
  id uuid primary key default gen_random_uuid(),
  scholarship_id uuid not null references scholarships on delete cascade,
  year int not null,
  opened_at timestamptz not null default now(),
  automatic boolean not null default false,       -- renovación automática de la universidad
  resolution resolucion_renovacion,
  notes text,
  exception_letter boolean not null default false, -- la Fundación pide una excepción académica
  exception_reason text,
  resolved_at timestamptz,
  resolved_by uuid references users_profiles,
  unique (scholarship_id, year)
);

create table preparation_materials (
  id text primary key,
  university_id text references universities,   -- null: sirve para todas
  subject text not null, title text not null, body text not null,
  mock_minutes int                                -- con valor: tiene simulacro asociado
);
create table mock_attempts (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references applications on delete cascade,
  material_id text not null references preparation_materials,
  score int not null, detail jsonb not null,
  taken_at timestamptz not null default now()
);
create table vocational_results (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references applications on delete cascade,
  answers jsonb not null, areas jsonb not null, top_area text not null,
  taken_at timestamptz not null default now()
);

create table program_phases (
  id uuid primary key default gen_random_uuid(),
  name text not null, starts_at date not null, ends_at date not null,
  progress int not null default 0 check (progress between 0 and 100),
  check (ends_at >= starts_at)
);
create table tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null, assignee text not null,
  due_at date not null,
  priority text not null default 'MEDIA' check (priority in ('ALTA','MEDIA','BAJA')),
  done boolean not null default false,
  convocation_id uuid references convocations
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users_profiles on delete cascade,
  title text not null, body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create table audit_logs (
  id bigserial primary key,
  actor_id uuid, actor_role text,
  entity text not null, entity_id text not null,
  action text not null,
  diff_json jsonb not null,
  created_at timestamptz not null default now()
);

create index on applications (convocation_id, status);
create index on applications (referral_partner_id);
create index on documents (profile_id);
create index on scholarships (university_id, risk_level);
create index on scholarships (tutor_id);
create index on scholarships (volunteer_id);
create index on notifications (user_id, created_at desc);
create index on audit_logs (entity, entity_id);
create index on users_profiles (lower(full_name) text_pattern_ops);
