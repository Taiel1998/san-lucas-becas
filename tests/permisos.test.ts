import { beforeAll, describe, expect, it } from 'vitest'
import { crearBase, type Base } from './base'

let b: Base
beforeAll(async () => { b = await crearBase() })
const ADMIN = 'fundacion@demo.test', BECADO = 'becado@demo.test', TUTOR = 'tutor@demo.test', PASTORAL = 'pastoral@demo.test',
  POST = 'postulante@demo.test', CAMPO = 'campo@demo.test', REF = 'uade@demo.test', REF_FAV = 'favaloro@demo.test', ALIADO = 'aliado@demo.test'
const n = async (u: string | null, t: string) => Number((await b.como(u, `select count(*) n from ${t}`))[0].n)
const SENSIBLES = ['scholarships', 'scholar_followups', 'risk_alerts', 'applications', 'pastoral_interventions', 'socioeconomic_evaluations', 'documents', 'audit_logs', 'settings', 'convocation_private']

describe('RLS por perfil', () => {
  it('la Fundación ve todo', async () => {
    expect(await n(ADMIN, 'scholarships')).toBe(24)
    expect(await n(ADMIN, 'applications')).toBe(18)
    expect(await n(ADMIN, 'audit_logs')).toBeGreaterThan(100)
  })
  it('el becado ve solo su legajo y no ve la ficha del tutor ni la bitácora', async () => {
    expect(await n(BECADO, 'scholarships')).toBe(1)
    expect(await n(BECADO, 'scholar_followups')).toBe(2)
    expect(await n(BECADO, 'users_profiles')).toBe(1)
    for (const t of ['tutor_evaluations', 'pastoral_interventions', 'applications', 'socioeconomic_evaluations', 'audit_logs', 'settings'])
      expect(await n(BECADO, t), t).toBe(0)
  })
  it('el becado no lee lo que otros escribieron sobre él, solo que hay una observación', async () => {
    const reglas = (await b.como('becado6@demo.test', 'select rule from risk_alerts where resolved_at is null order by rule')).map((x) => x.rule)
    expect(reglas).toEqual(['PROMEDIO_BAJO', 'RITMO_MATERIAS'])
    const [{ r }] = await b.como('becado6@demo.test', 'select mi_beca() r')
    expect(r.other_notes).toBe(1)
    expect(JSON.stringify(r)).not.toMatch(/abandono/i)
  })
  it('el postulante ve solo su solicitud, y nunca Nosis ni las respuestas correctas', async () => {
    expect(await n(POST, 'applications')).toBe(1)
    expect(await n(POST, 'documents')).toBe(4)
    for (const t of ['test_questions', 'convocation_private', 'socioeconomic_evaluations', 'scholarships', 'settings', 'partner_schools'])
      expect(await n(POST, t), t).toBe(0)
  })
  it('el tutor recibe su cartera UADE sin datos confidenciales', async () => {
    const [{ r }] = await b.como(TUTOR, 'select cartera_tutor() r')
    expect(r.scholars).toHaveLength(12)
    const texto = JSON.stringify(r)
    for (const x of ['psychosocial', 'socio_change', 'PSICOSOCIAL', 'SOCIOECONOMICO', 'difficulties', 'dni', 'integracion'])
      expect(texto).not.toContain(x)
    for (const t of SENSIBLES) expect(await n(TUTOR, t), t).toBe(0)
  })
  it('el voluntario pastoral ve solo su célula', async () => {
    expect(await n(PASTORAL, 'scholarships')).toBe(12)
    expect(await n(PASTORAL, 'pastoral_interventions')).toBe(2)
    expect(await n('pastoral2@demo.test', 'pastoral_interventions')).toBe(0)
    expect(await n(PASTORAL, 'applications')).toBe(0)
    expect(await n(PASTORAL, 'tutor_evaluations')).toBe(0)
  })
  it('el voluntario de campo no recibe DNI, CUIL, Nosis ni montos declarados', async () => {
    const [{ r }] = await b.como(CAMPO, 'select visitas_asignadas() r')
    expect(r.length).toBeGreaterThan(0)
    expect(JSON.stringify(r)).not.toMatch(/cuil|dni|nosis|income|expenses|score/)
    for (const t of SENSIBLES) expect(await n(CAMPO, t), t).toBe(0)
  })
  it('cada referente ve solo su universidad y sin datos socioeconómicos', async () => {
    const [{ r: u }] = await b.como(REF, 'select nomina_universidad() r')
    const [{ r: f }] = await b.como(REF_FAV, 'select nomina_universidad() r')
    expect(u.postulantes.map((x: any) => x.full_name)).toEqual(['Alan Correa', 'Daniela Ortiz', 'Emanuel Cáceres', 'Kevin Maldonado', 'Rocío Villalba', 'Zoe Navarro'])
    expect(f.postulantes.map((x: any) => x.full_name)).toEqual(['Priscila Vega'])
    expect(u.becados).toHaveLength(12)
    expect(JSON.stringify(u)).not.toMatch(/socio_|income|risk|verdict|score"/)
    for (const t of SENSIBLES) expect(await n(REF, t), t).toBe(0)
  })
  it('el aliado ve la etapa de sus referidos y nada sensible', async () => {
    const [{ r }] = await b.como(ALIADO, 'select seguimiento_aliado() r')
    expect(r.referidos.map((x: any) => x.full_name)).toEqual(['Ailén Romero', 'Kevin Maldonado', 'Leandro Arce', 'Martina Suárez', 'Ulises Farías', 'Zoe Navarro'])
    expect(JSON.stringify(r)).not.toMatch(/dni|cuil|income|reason|verdict|score|email/)
    for (const t of [...SENSIBLES, 'users_profiles'].filter((t) => t !== 'users_profiles')) expect(await n(ALIADO, t), t).toBe(0)
    expect(await n(ALIADO, 'users_profiles')).toBe(1)
  })
  it('sin sesión solo se leen los catálogos y las convocatorias públicas', async () => {
    expect(await n(null, 'universities_careers')).toBeGreaterThan(5)
    const [{ r }] = await b.como(null, 'select convocatorias_publicas() r')
    expect(r).toHaveLength(4)
    expect(JSON.stringify(r)).not.toMatch(/whatsapp|test_corte/)
    for (const t of ['users_profiles', 'applications', 'scholarships', 'partner_schools']) await expect(n(null, t)).rejects.toThrow(/permission denied/)
    await expect(b.como(null, 'select legajo(gen_random_uuid())')).rejects.toThrow(/permission denied/)
  })
})

describe('Escrituras indebidas', () => {
  it('nadie modifica tablas sensibles en forma directa, ni la Fundación', async () => {
    for (const u of [BECADO, POST, TUTOR, ALIADO, ADMIN])
      for (const q of [`update users_profiles set role='ADMIN_FUNDACION'`, `update scholarships set risk_level='VERDE'`, `update applications set status='ADMITIDO_BECADO'`,
        `delete from audit_logs`, `insert into risk_alerts(entity_id,rule,alert_type,severity,detail) select id,'X','ACADEMICO','ROJO','x' from scholarships limit 1`])
        await expect(b.como(u, q), `${u}: ${q}`).rejects.toThrow(/permission denied/)
  })
  it('la configuración solo la edita la Fundación', async () => {
    expect(await b.como(POST, `update settings set value='{}' returning id`)).toHaveLength(0)
    expect(await b.como(REF, `update convocations set scholarship_quota=999 returning id`)).toHaveLength(0)
    await expect(b.como(POST, `insert into tasks(title,assignee,due_at) values('x','x',current_date)`)).rejects.toThrow(/row-level security/)
    expect(await b.como(ADMIN, `insert into tasks(title,assignee,due_at) values('x','x',current_date) returning id`)).toHaveLength(1)
  })
  it('las funciones internas no se pueden invocar', async () => {
    for (const f of ['evaluar_riesgo(gen_random_uuid())', `notificar(gen_random_uuid(),'a','b')`, 'tabular(gen_random_uuid())', `corregir('LECTOCOMPRENSION','{}')`,
      'crear_beca(gen_random_uuid())', 'motivo_prefiltro(gen_random_uuid())', `regla_alerta(gen_random_uuid(),'X',true,'ACADEMICO','ROJO','x',null)`])
      await expect(b.como(BECADO, `select ${f}`), f).rejects.toThrow(/permission denied/)
  })
  it('cada función rechaza a los demás perfiles', async () => {
    const id = 'gen_random_uuid()'
    for (const [u, f] of [
      [BECADO, 'tablero_retencion()'], [TUTOR, `resolver_alerta(${id},'nota larga')`], [POST, `importar_becados('[]')`], [CAMPO, `dictaminar(${id},'BECABLE','x')`],
      [REF, `asignar_rol(${id},'BECADO')`], [ADMIN, 'cartera_tutor()'], [PASTORAL, 'abrir_renovaciones(2027)'], [BECADO, 'verificar_atrasos()'],
      [TUTOR, `legajo(${id})`], [REF, `buscar_personas('lu')`], [ALIADO, 'lista_aspirantes()'], [POST, 'seguimiento_aliado()'], [ALIADO, 'nomina_universidad()'],
      [CAMPO, 'cola_socioambiental()'], [PASTORAL, 'auditoria(10)'], [BECADO, `resolver_sin_cupo(${id},true)`],
    ]) await expect(b.como(u, `select ${f}`), f).rejects.toThrow(/no tiene permiso/)
  })
  it('un tutor no evalúa a quien no está en su cartera', async () => {
    const [{ id }] = (await b.pg.query<any>(`select id from scholarships where university_id='FAVALORO' limit 1`)).rows
    await expect(b.como(TUTOR, `select enviar_ficha_tutor($1,(select min(id) from followup_periods),'{"academic_rating":1,"attendance_rating":1,"participation_rating":1}')`, [id])).rejects.toThrow(/cartera/)
  })
  it('un voluntario pastoral no escribe en la bitácora de otra célula', async () => {
    const [{ id }] = (await b.pg.query<any>(`select s.id from scholarships s join users_profiles p on p.id=s.volunteer_id where p.email='pastoral2@demo.test' limit 1`)).rows
    await expect(b.como(PASTORAL, `select registrar_intervencion($1,'LLAMADO','Hablamos un rato largo',false)`, [id])).rejects.toThrow(/célula/)
  })
  it('la auditoría es inmutable incluso para el dueño de la base', async () => {
    await expect(b.pg.exec('delete from audit_logs')).rejects.toThrow(/no se puede/)
    await expect(b.pg.exec(`update audit_logs set action='x'`)).rejects.toThrow(/no se puede/)
    await expect(b.pg.exec('truncate audit_logs')).rejects.toThrow(/no se puede/)
  })
  it('importar a una persona no entrega su legajo a quien registre ese correo sin confirmarlo', async () => {
    await b.pg.exec(`insert into users_profiles(email,full_name,role) values('historica@x.test','Persona Histórica','BECADO');
      insert into auth.users(email,encrypted_password) values('historica@x.test','x')`)
    expect(await n('historica@x.test', 'users_profiles')).toBe(0)
    await b.pg.exec(`update auth.users set email_confirmed_at=now() where email='historica@x.test'`)
    expect(await n('historica@x.test', 'users_profiles')).toBe(1)
  })
  it('la Fundación no puede cambiar su propio rol ni dejar sin universidad a un referente', async () => {
    const yo = (await b.como(ADMIN, 'select mi_id() id'))[0].id
    await expect(b.como(ADMIN, `select asignar_rol($1,'POSTULANTE')`, [yo])).rejects.toThrow(/propio rol/)
    const otro = (await b.pg.query<any>(`select id from users_profiles where email='campo2@demo.test'`)).rows[0].id
    await expect(b.como(ADMIN, `select asignar_rol($1,'REFERENTE_UNIVERSITARIO')`, [otro])).rejects.toThrow(/universidad/)
    await b.como(ADMIN, `select asignar_rol($1,'REFERENTE_UNIVERSITARIO','UCA')`, [otro])
    expect((await b.como('campo2@demo.test', 'select mi_universidad() u'))[0].u).toBe('UCA')
  })
})
