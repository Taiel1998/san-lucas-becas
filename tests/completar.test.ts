import { beforeEach, describe, expect, it } from 'vitest'
import { leerMonto } from '../src/lib/formato'
import { crearBase, type Base } from './base'

let b: Base, beca: string
const ADMIN = 'fundacion@demo.test', BECADO = 'becado@demo.test', TUTOR = 'tutor@demo.test', PASTORAL = 'pastoral@demo.test', REF = 'uade@demo.test', CAMPO = 'campo@demo.test', ALIADO = 'aliado@demo.test'
const uno = async (q: string, p: unknown[] = []) => (await b.pg.query<any>(q, p)).rows[0]
beforeEach(async () => {
  b = await crearBase()
  beca = (await b.como(BECADO, 'select id from scholarships'))[0].id
})

describe('Plan de intervención', () => {
  it('queda en la alerta, avisa al voluntario asignado y aparece en la bandeja', async () => {
    await b.como(BECADO, 'select pedir_acompanamiento()')
    const { id } = await uno(`select id from risk_alerts where entity_id=$1 and rule='APOYO_PSICOSOCIAL' and resolved_at is null`, [beca])
    const avisos = async () => (await b.como(PASTORAL, `select count(*)::int n from notifications where title = 'Plan de intervención abierto'`))[0].n
    const antes = await avisos()
    await b.como(ADMIN, `select planificar_alerta($1,'Entrevista con la becada y derivación al equipo de apoyo.','Clara Benítez',current_date + 7)`, [id])
    const [{ r }] = await b.como(ADMIN, 'select bandeja_alertas() r')
    expect(r.find((x: any) => x.id === id)).toMatchObject({ plan_owner: 'Clara Benítez', plan_text: expect.stringContaining('Entrevista') })
    expect(await avisos()).toBe(antes + 1)
    expect((await uno('select resolved_at from risk_alerts where id=$1', [id])).resolved_at).toBeNull()
  })
  it('exige contenido, responsable y una fecha que no haya pasado', async () => {
    await b.como(BECADO, 'select pedir_acompanamiento()')
    const { id } = await uno(`select id from risk_alerts where entity_id=$1 and resolved_at is null limit 1`, [beca])
    await expect(b.como(ADMIN, `select planificar_alerta($1,'corto','Clara',current_date)`, [id])).rejects.toThrow(/qué se va a hacer/)
    await expect(b.como(ADMIN, `select planificar_alerta($1,'Un plan bien descripto','Clara',current_date - 1)`, [id])).rejects.toThrow(/fecha de revisión/)
    await expect(b.como(TUTOR, `select planificar_alerta($1,'Un plan bien descripto','Clara',current_date)`, [id])).rejects.toThrow(/no tiene permiso/)
  })
})

describe('Egreso y baja', () => {
  it('el egreso cierra la beca y sus alertas, y la saca del seguimiento', async () => {
    await b.como(BECADO, 'select pedir_acompanamiento()')
    await b.como(ADMIN, `select cerrar_beca($1,'EGRESADO','Rindió el último final en diciembre.')`, [beca])
    expect(await uno('select status, history_notes from scholarships where id=$1', [beca])).toMatchObject({ status: 'EGRESADO', history_notes: expect.stringContaining('Egresó') })
    expect((await uno('select count(*)::int n from risk_alerts where entity_id=$1 and resolved_at is null', [beca])).n).toBe(0)
    expect(await b.como(BECADO, `select title from notifications where title like '¡Felicitaciones%'`)).toHaveLength(1)
    await expect(b.como(BECADO, 'select pedir_acompanamiento()')).rejects.toThrow()
    await expect(b.como(ADMIN, `select cerrar_beca($1,'BAJA_ABANDONO','Otra vez, no corresponde')`, [beca])).rejects.toThrow(/ya está cerrada/)
  })
  it('solo admite egreso o abandono, con nota, y solo la Fundación', async () => {
    await expect(b.como(ADMIN, `select cerrar_beca($1,'NO_RENOVADA','No corresponde por acá')`, [beca])).rejects.toThrow(/egreso o una baja/)
    await expect(b.como(ADMIN, `select cerrar_beca($1,'BAJA_ABANDONO','')`, [beca])).rejects.toThrow(/nota/)
    await expect(b.como(PASTORAL, `select cerrar_beca($1,'BAJA_ABANDONO','Dejó de cursar')`, [beca])).rejects.toThrow(/no tiene permiso/)
  })
  it('una beca renovada también puede egresar', async () => {
    await b.pg.exec(`set session_replication_role = replica; update scholarships set status = 'RENOVADA' where id = '${beca}'; set session_replication_role = origin`)
    await b.como(ADMIN, `select cerrar_beca($1,'EGRESADO','Se recibió en marzo.')`, [beca])
    expect((await uno('select status from scholarships where id=$1', [beca])).status).toBe('EGRESADO')
  })
})

describe('Carga masiva de regularidad', () => {
  it('confirma por DNI solo a los becados de la propia universidad', async () => {
    const propio = await uno(`select p.dni, s.id from scholarships s join users_profiles p on p.id=s.scholar_id where s.university_id='UADE' and s.status::text like 'BECADO%' order by p.dni limit 1`)
    const ajeno = await uno(`select p.dni from scholarships s join users_profiles p on p.id=s.scholar_id where s.university_id<>'UADE' limit 1`)
    const filas = [{ dni: propio.dni, regular: 'no', materias: '2', promedio: '6,5' }, { dni: ajeno.dni, regular: 'si', materias: '3', promedio: '8' }, { dni: propio.dni, regular: 'quizás', materias: '3', promedio: '8' }, { dni: propio.dni, regular: 'si', materias: 'tres', promedio: '8' }]
    const [{ r }] = await b.como(REF, 'select importar_regularidad($1) r', [JSON.stringify(filas)])
    expect(r.map((x: any) => x.ok)).toEqual([true, false, false, false])
    expect(r[1].mensaje).toMatch(/No hay un becado activo/)
    expect(await uno('select is_regular, gpa, subjects_last_term, regular_confirmed_at is not null c from scholarships where id=$1', [propio.id])).toMatchObject({ is_regular: false, gpa: '6.50', subjects_last_term: 2, c: true })
    expect((await uno(`select count(*)::int n from risk_alerts where entity_id=$1 and rule='NO_REGULAR' and resolved_at is null`, [propio.id])).n).toBe(1)
    await expect(b.como(ADMIN, `select importar_regularidad('[{"dni":"1"}]')`)).rejects.toThrow(/no tiene permiso/)
  })
})

describe('Recordatorios automáticos', () => {
  it('la charla se recuerda una sola vez, dos días antes', async () => {
    await b.pg.exec(`set session_replication_role = replica;
      update info_sessions set starts_at = now() + interval '1 day' where id in (select session_id from info_sessions_attendance where not attended);
      set session_replication_role = origin`)
    const esperados = (await uno(`select count(*)::int n from info_sessions_attendance i join info_sessions s on s.id=i.session_id where not i.attended and not s.closed`)).n
    expect(esperados).toBeGreaterThan(0)
    expect((await b.como(ADMIN, 'select recordar_charlas() n'))[0].n).toBe(esperados)
    expect((await b.como(ADMIN, 'select recordar_charlas() n'))[0].n).toBe(0)
    expect((await uno(`select count(*)::int n from notifications where title = 'Tu charla informativa es pronto'`)).n).toBe(esperados)
    await expect(b.como(BECADO, 'select recordar_charlas()')).rejects.toThrow(/no tiene permiso/)
  })
  it('los aliados reciben el recordatorio anual una vez por año', async () => {
    const pendientes = (await uno(`select count(*)::int n from partner_schools where active and (reminder_sent_at is null or extract(year from reminder_sent_at) < extract(year from current_date))`)).n
    await b.pg.exec(`update partner_schools set reminder_sent_at = null where id = (select partner_id from users_profiles where email = '${ALIADO}')`)
    const n = (await b.como(ADMIN, 'select recordar_aliados() n'))[0].n
    expect(n).toBeGreaterThanOrEqual(Math.max(1, pendientes))
    expect(await b.como(ALIADO, `select body from notifications where title = 'Se acerca la convocatoria de becas'`)).toHaveLength(1)
    expect((await b.como(ADMIN, 'select recordar_aliados() n'))[0].n).toBe(0)
  })
})

describe('Informe Nosis adjunto', () => {
  it('lo adjunta la Fundación y el postulante no lo ve', async () => {
    const x = await uno(`select e.application_id app, u.email from socioeconomic_evaluations e join applications a on a.id=e.application_id join users_profiles p on p.id=a.applicant_id join auth.users u on u.id=p.auth_user_id limit 1`)
    await b.como(ADMIN, `select adjuntar_nosis($1,'carpeta/informe-1','nosis.pdf')`, [x.app])
    await b.como(ADMIN, `select adjuntar_nosis($1,'carpeta/informe-2','nosis-corregido.pdf')`, [x.app])
    expect((await uno(`select count(*)::int n from documents where owner_type='NOSIS'`)).n).toBe(1)
    expect((await b.como(x.email, `select count(*)::int n from documents where owner_type='NOSIS'`))[0].n).toBe(0)
    const perfil = (await uno('select applicant_id id from applications where id=$1', [x.app])).id
    const [{ r }] = await b.como(ADMIN, 'select legajo($1) r', [perfil])
    const a = r.postulaciones.find((p: any) => p.id === x.app)
    expect(a.socio.nosis_doc).toMatchObject({ file_name: 'nosis-corregido.pdf', storage_path: 'carpeta/informe-2' })
    expect(a.documents.every((d: any) => d.owner_type !== 'NOSIS')).toBe(true)
    await expect(b.como(CAMPO, `select adjuntar_nosis($1,'x','x.pdf')`, [x.app])).rejects.toThrow(/no tiene permiso/)
  })
})

describe('Portada pública', () => {
  it('sin sesión se ven el video y solo las carreras compatibles', async () => {
    const [{ r }] = await b.como(null, 'select portada_publica() r')
    expect(r.video_url).toBeTypeOf('string')
    const total = (await uno(`select count(*)::int n from universities_careers where active and is_compatible`)).n
    expect(r.carreras).toHaveLength(total)
    expect(r.carreras.some((c: any) => c.abierta)).toBe(true)
    expect(Object.keys(r.carreras[0]).sort()).toEqual(['abierta', 'career_name', 'id', 'university_id', 'university_name'])
    await expect(b.como(null, 'select * from settings')).rejects.toThrow(/permission denied/)
  })
})

describe('Montos en pesos', () => {
  it('el punto separa miles y la coma, centavos; en la app se lee igual', async () => {
    const casos: [string, number | null][] = [['950.000', 950000], ['$ 1.650.000', 1650000], ['1 650 000', 1650000], ['950000', 950000], ['950.000,50', 950000.5], ['950000.5', 950000.5], ['0', 0],
      ['95.00', 95], ['9.50.000', null], ['mil', null], ['-5', null], ['', null]]
    for (const [t, v] of casos) {
      expect((await uno('select monto($1)::float8 m', [t])).m, t).toBe(v)
      expect(leerMonto(t), t).toBe(v)
    }
  })
  it('la postulación y la visita guardan el número, no el texto', async () => {
    const x = await uno(`select a.id, p.email, p.auth_user_id from applications a join users_profiles p on p.id = a.applicant_id where a.status = 'POSTULACION_EN_CURSO' limit 1`)
    const hogar = { household_size: '4', income: '950.000', expenses: '$ 820.000', employment: 'INFORMAL', members: [] }
    await b.como(x.email, `select guardar_postulacion('socioeconomico',$1)`, [JSON.stringify(hogar)])
    expect((await uno('select initial_socio_json j from applications where id=$1', [x.id])).j).toMatchObject({ household_size: 4, income: 950000, expenses: 820000 })
    await expect(b.como(x.email, `select guardar_postulacion('socioeconomico',$1)`, [JSON.stringify({ ...hogar, income: 'mucho' })])).rejects.toThrow(/escribí el monto en pesos/)
    const [v] = (await b.como(CAMPO, 'select visitas_asignadas() r'))[0].r.filter((y: any) => !y.visited_at)
    await b.como(CAMPO, 'select enviar_visita($1,$2)', [v.id, JSON.stringify({ housing: 'ALQUILADA', household_size: '3', income: '1.100.000', expenses: '900.000', recommendation: 'BECABLE', opinion: 'Familia comprometida con el estudio.' })])
    expect((await uno('select field_visit_json j from socioeconomic_evaluations where application_id=$1', [v.id])).j).toMatchObject({ income: 1100000, expenses: 900000 })
  })
})

describe('Recordatorio de documentación', () => {
  it('avisa a quienes siguen en el proceso y dice antes a cuántos', async () => {
    const n = (await b.como(ADMIN, 'select contar_documentacion_pendiente() n'))[0].n
    expect(n).toBeGreaterThan(0)
    const x = await uno(`select a.id, p.email from applications a join documents d on d.owner_id = a.id and d.status = 'PENDIENTE' join users_profiles p on p.id = a.applicant_id where a.status in ('PRE_APROBADO','CHARLA_RESERVADA') limit 1`)
    await b.pg.exec(`set session_replication_role = replica; update applications set status = 'BAJA_INASISTENCIA' where id = '${x.id}'; set session_replication_role = origin`)
    expect((await b.como(ADMIN, 'select recordar_documentos() n'))[0].n).toBe(n - 1)
    expect(await b.como(x.email, `select 1 from notifications where title = 'Te falta documentación' and body like 'Tenés%para subir o corregir.'`)).toHaveLength(0)
    await expect(b.como(BECADO, 'select contar_documentacion_pendiente()')).rejects.toThrow(/no tiene permiso/)
    await expect(b.como(ADMIN, 'select * from con_documentacion_pendiente()')).rejects.toThrow(/permission denied/)
  })
})
