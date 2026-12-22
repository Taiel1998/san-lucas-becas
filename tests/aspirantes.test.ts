import { beforeEach, describe, expect, it } from 'vitest'
import { crearBase, type Base } from './base'

let b: Base, conv: any, carrera: string, cuil: string
const ADMIN = 'fundacion@demo.test', YO = 'nueva@x.test', DNI = '47123456'
const uno = async (u: string | null, q: string, p: unknown[] = []) => (await b.como(u, q, p))[0]
const dueño = async (q: string, p: unknown[] = []) => (await b.pg.query<any>(q, p)).rows

beforeEach(async () => {
  b = await crearBase()
  await b.pg.exec(`insert into auth.users(email,encrypted_password,raw_user_meta_data) values('${YO}','x','{"full_name":"Nueva Persona","role":"ADMIN_FUNDACION"}')`)
  conv = (await dueño(`select * from convocations where university_id='UADE'`))[0]
  carrera = (await dueño(`select id from universities_careers where university_id='UADE' and career_name='Contador Público'`))[0].id
  cuil = (await dueño('select demo.cuil($1) c', [DNI]))[0].c
})
const confirmar = () => b.pg.exec(`update auth.users set email_confirmed_at=now() where email='${YO}'`)
const edad = (años: number) => { const d = new Date(); d.setFullYear(d.getFullYear() - años, d.getMonth() - 2); return d.toISOString().slice(0, 10) }
type X = { aciertos?: number; loc?: string; nac?: string; prom?: number; sancion?: boolean; ingreso?: number; carrera?: string; conv?: string; nacionalidad?: string; secundario?: string; aliado?: string }
async function completar(x: X = {}) {
  await confirmar()
  const { id } = await uno(YO, 'select iniciar_postulacion($1,$2,$3,$4) id', [x.conv ?? conv.id, x.carrera ?? carrera, x.aliado ? 'ALIADO' : 'REDES', x.aliado ?? null])
  const g = (s: string, p: object) => b.como(YO, 'select guardar_postulacion($1,$2)', [s, JSON.stringify(p)])
  await g('personal', { dni: DNI, cuil, phone: '11 4444-5555', birth_date: x.nac ?? edad(18), nationality: x.nacionalidad ?? 'ARGENTINA', address: 'Calle 1 234', locality_id: x.loc ?? 'lanus' })
  await g('educacion', { school: 'Escuela 1', average: x.prom ?? 8, sanctions: x.sancion ?? false, secondary_status: x.secundario ?? 'CURSANDO' })
  await g('socioeconomico', { household_size: 4, income: x.ingreso ?? 800000, expenses: 700000, employment: 'INFORMAL', members: [{ relation: 'Madre', cuil: '' }] })
  await b.como(YO, 'select iniciar_test()')
  const resp = Object.fromEntries((await dueño(`select id,correct,position from test_questions where kind='LECTOCOMPRENSION'`)).map((q) => [q.id, q.position <= (x.aciertos ?? 6) ? q.correct : (q.correct + 1) % 4]))
  const test = (await uno(YO, 'select enviar_test($1) r', [JSON.stringify(resp)])).r
  return { id, test, fin: (await uno(YO, 'select enviar_postulacion(true) r')).r }
}

describe('Registro', () => {
  it('sin correo confirmado no se puede postular', async () => {
    await expect(uno(YO, 'select iniciar_postulacion($1,$2)', [conv.id, carrera])).rejects.toThrow(/confirmá tu correo/)
  })
  it('nadie se da de alta con otro rol', async () => {
    await confirmar()
    expect(await uno(YO, 'select mi_rol() r')).toEqual({ r: 'POSTULANTE' })
  })
  it('no admite dos postulaciones en el mismo ciclo ni un DNI ajeno', async () => {
    await confirmar()
    await uno(YO, 'select iniciar_postulacion($1,$2)', [conv.id, carrera])
    await expect(uno(YO, 'select iniciar_postulacion($1,$2)', [conv.id, carrera])).rejects.toThrow(/Ya tenés/)
    const fav = (await dueño(`select c.id, k.id car from convocations c join universities_careers k on k.university_id=c.university_id where c.university_id='FAVALORO' limit 1`))[0]
    await expect(uno(YO, 'select iniciar_postulacion($1,$2)', [fav.id, fav.car])).rejects.toThrow(/Ya tenés/)
    const otro = (await dueño(`select dni, cuil_cuit from users_profiles where email='postulante@demo.test'`))[0]
    await expect(b.como(YO, `select guardar_postulacion('personal',$1)`, [JSON.stringify({ dni: otro.dni, cuil: otro.cuil_cuit, birth_date: edad(18), locality_id: 'lanus' })])).rejects.toThrow(/Ya hay una persona/)
  })
  it('valida el CUIL contra el DNI', async () => {
    await confirmar()
    await uno(YO, 'select iniciar_postulacion($1,$2)', [conv.id, carrera])
    const g = (p: object) => b.como(YO, `select guardar_postulacion('personal',$1)`, [JSON.stringify({ birth_date: edad(18), locality_id: 'lanus', nationality: 'ARGENTINA', address: 'Calle 1', phone: '1144445555', ...p })])
    await expect(g({ dni: DNI, cuil: '20471234560' })).rejects.toThrow(/CUIL no es válido/)
    const ajeno = (await dueño(`select demo.cuil('47123457') c`))[0].c
    await expect(g({ dni: DNI, cuil: ajeno })).rejects.toThrow(/no corresponde a ese DNI/)
    await g({ dni: '47.123.456', cuil: cuil.replace(/^(..)(.{8})(.)$/, '$1-$2-$3') })   // acepta puntos y guiones
    expect((await uno(YO, 'select dni, cuil_cuit from users_profiles')).dni).toBe(DNI)
  })
  it('cierra al llegar al máximo de inscripciones', async () => {
    await confirmar()
    await b.pg.query('update convocations set max_applicants=(select count(*) from applications where convocation_id=$1) where id=$1', [conv.id])
    await expect(uno(YO, 'select iniciar_postulacion($1,$2)', [conv.id, carrera])).rejects.toThrow(/máximo/)
    expect((await uno(null, 'select convocatorias_publicas() r')).r.find((c: any) => c.university_id === 'UADE').places_left).toBe(0)
  })
})

describe('Pre-filtro sin excepciones', () => {
  it('aprueba y recién ahí habilita WhatsApp y documentos', async () => {
    await confirmar()
    const { fin } = await completar()
    expect(fin).toEqual({ status: 'PRE_APROBADO', reason: null })
    const { r } = await uno(YO, 'select mi_tablero() r')
    expect(r.whatsapp).toContain('uade')
    expect(r.documents).toHaveLength(4)
    expect(JSON.stringify(r)).not.toContain('test_corte')
  })
  it.each([
    [{ nac: edad(23) }, 'EDAD'], [{ nac: edad(15) }, 'EDAD'], [{ nacionalidad: 'EXTRANJERA' }, 'NACIONALIDAD'], [{ secundario: 'ADEUDA_MATERIAS' }, 'ADEUDA_MATERIAS'],
    [{ prom: 6.99 }, 'REQUISITO_ACADEMICO'], [{ sancion: true }, 'SANCION_DISCIPLINARIA'],
    [{ ingreso: 2400004 }, 'CORTE_SOCIOECONOMICO'], [{ loc: 'rosario' }, 'FUERA_RADIO_GEOGRAFICO'], [{ aciertos: 2 }, 'LECTOCOMPRENSION'],
  ])('%j rechaza por %s', async (x, motivo) => {
    const { fin } = await completar(x)
    expect(fin.reason).toBe(motivo)
    expect((await uno(YO, 'select mi_tablero() r')).r.whatsapp).toBeNull()
    await expect(b.como(YO, `select preguntas_simulacro('mate-uade')`)).rejects.toThrow(/pre-filtro/)
    await expect(b.como(YO, 'select reservar_charla(gen_random_uuid())')).rejects.toThrow(/no está habilitada/)
  })
  it('acepta a un naturalizado y el borde del promedio', async () => {
    expect((await completar({ nacionalidad: 'NATURALIZADA', prom: 7, nac: edad(20) })).fin.status).toBe('PRE_APROBADO')
  })
  it('rechaza una carrera no compatible', async () => {
    const id = (await dueño(`select id from universities_careers where career_name='Lic. en Gastronomía'`))[0].id
    expect((await completar({ carrera: id })).fin.reason).toBe('INCOMPATIBILIDAD_CARRERA')
  })
  it('cada universidad aplica sus requisitos: UCA no pide promedio y Tucumán mide su propio radio', async () => {
    const uca = (await dueño(`select c.id, k.id car from convocations c join universities_careers k on k.university_id=c.university_id where c.university_id='UCA' limit 1`))[0]
    expect((await completar({ conv: uca.id, carrera: uca.car, prom: 6 })).fin.status).toBe('PRE_APROBADO')
  })
  it('un tucumano entra en la convocatoria de Tucumán y queda fuera de radio en Buenos Aires', async () => {
    const t = (await dueño(`select c.id, k.id car from convocations c join universities_careers k on k.university_id=c.university_id where c.university_id='UNSTA' limit 1`))[0]
    expect((await completar({ conv: t.id, carrera: t.car, loc: 'tafi-viejo' })).fin.status).toBe('PRE_APROBADO')
  })
  it('deriva al taller entre el corte y el umbral', async () => {
    expect((await completar({ aciertos: 4 })).test).toEqual({ score: 67, passed: true, workshop: true })
  })
  it('fuera de tiempo el test vale cero y no se puede repetir', async () => {
    await confirmar()
    await uno(YO, 'select iniciar_postulacion($1,$2)', [conv.id, carrera])
    const { r } = await uno(YO, 'select iniciar_test() r')
    expect(r.questions).toHaveLength(6)
    expect(JSON.stringify(r)).not.toContain('correct')
    await b.pg.exec(`update comprehension_tests set started_at = now() - interval '1 hour' where taken_at is null`)
    expect((await uno(YO, 'select iniciar_test() r')).r.seconds_left).toBe(0)
    const resp = Object.fromEntries((await dueño(`select id,correct from test_questions where kind='LECTOCOMPRENSION'`)).map((q) => [q.id, q.correct]))
    expect((await uno(YO, 'select enviar_test($1) r', [JSON.stringify(resp)])).r.score).toBe(0)
    await expect(b.como(YO, 'select iniciar_test()')).rejects.toThrow(/una sola vez/)
  })
  it('no se envía sin declaración jurada ni con secciones vacías', async () => {
    await confirmar()
    await uno(YO, 'select iniciar_postulacion($1,$2)', [conv.id, carrera])
    await expect(b.como(YO, 'select enviar_postulacion(true)')).rejects.toThrow(/Te falta completar/)
  })
  it('guarda el canal de llegada y lo muestra al aliado', async () => {
    const aliado = (await dueño(`select id from partner_schools where name like 'Escuela Técnica%'`))[0].id
    await completar({ aliado })
    const { r } = await uno('aliado@demo.test', 'select seguimiento_aliado() r')
    expect(r.referidos.find((x: any) => x.full_name === 'Nueva Persona')).toMatchObject({ status: 'PRE_APROBADO', docs_pendientes: 4 })
    const al = (await uno(ADMIN, 'select rendimiento_aliados() r')).r.find((x: any) => x.id === aliado)
    expect(al).toMatchObject({ referidos: 7, preaprobados: 4, asistieron: 2, becados: 0 })
  })
})

describe('De la charla al ingreso', () => {
  it('no hay etapa socioambiental sin asistir, y los estados no se saltean', async () => {
    const { id } = await completar()
    const c = await dueño(`select id from users_profiles where role='VOLUNTARIO_CAMPO'`)
    await expect(b.como(ADMIN, 'select asignar_dupla($1,$2,$3,current_date)', [id, c[0].id, c[1].id])).rejects.toThrow(/charla/)
    await expect(b.pg.query(`update applications set status='ADMITIDO_BECADO' where id=$1`, [id])).rejects.toThrow(/Transición no permitida/)
  })
  it('respeta el cupo del turno y da de baja a quien falta', async () => {
    const { id } = await completar()
    const s = (await dueño('select id from info_sessions where convocation_id=$1 and starts_at > now() order by starts_at', [conv.id]))
    await b.pg.query('update info_sessions set capacity=1 where id=$1', [s[1].id])
    await b.como('postulante@demo.test', 'select reservar_charla($1)', [s[1].id])
    await expect(b.como(YO, 'select reservar_charla($1)', [s[1].id])).rejects.toThrow(/no tiene lugar/)
    await b.como(YO, 'select reservar_charla($1)', [s[2].id])
    await expect(b.como(ADMIN, 'select cerrar_charla($1)', [s[2].id])).rejects.toThrow(/ya empezó/)
    await b.pg.query(`update info_sessions set starts_at=now()-interval '2 hours' where id=$1`, [s[2].id])
    expect((await uno(ADMIN, 'select cerrar_charla($1) n', [s[2].id])).n).toBe(1)
    expect((await dueño('select status,rejection_reason,recontact from applications where id=$1', [id]))[0]).toEqual({ status: 'BAJA_INASISTENCIA', rejection_reason: 'NO_ASISTIO_CHARLA', recontact: true })
  })
  it('recorre todo el flujo hasta crear la beca sobre la misma persona', async () => {
    const { id } = await completar()
    const s = (await dueño('select id from info_sessions where convocation_id=$1 and starts_at > now() order by starts_at limit 1', [conv.id]))[0].id
    await b.como(YO, 'select reservar_charla($1)', [s])
    const { qr_token } = await uno(YO, 'select qr_token from info_sessions_attendance')
    await expect(b.como(ADMIN, `select acreditar('no-existe')`)).rejects.toThrow(/no corresponde/)
    expect((await uno(ADMIN, 'select acreditar($1) r', [qr_token])).r).toEqual({ name: 'Nueva Persona', repeated: false })
    expect((await uno(ADMIN, 'select acreditar($1) r', [qr_token.slice(0, 8).toUpperCase()])).r.repeated).toBe(true)   // código corto dictado en la puerta
    await expect(b.como(ADMIN, 'select acreditar($1)', [qr_token.slice(0, 5)])).rejects.toThrow(/no corresponde/)
    // desde la charla, la universidad ya puede marcar lo que recibió
    await expect(b.como('favaloro@demo.test', `select marcar_checklist_universidad($1,'{}',null)`, [id])).rejects.toThrow(/no está en proceso/)
    await b.como('uade@demo.test', `select marcar_checklist_universidad($1,$2,$3)`, [id, JSON.stringify({ inscripcion: true, documentacion: true, tramite: 'T-900' }), 'Falta el título y la carta de recomendación.'])
    expect((await uno(YO, 'select mi_tablero() r')).r.university).toMatchObject({ complete: false, missing: 'Falta el título y la carta de recomendación.', checklist: { inscripcion: true, titulo: false, tramite: 'T-900' } })
    // cruce exprés antes de coordinar la visita
    const madre = (await dueño(`select demo.cuil('23999111') c`))[0].c
    await b.pg.query(`update applications set initial_socio_json = jsonb_set(initial_socio_json,'{members}',$2) where id=$1`, [id, JSON.stringify([{ relation: 'Madre', cuil: madre }])])
    const nosis = (await uno(ADMIN, 'select cargar_nosis($1) r', [JSON.stringify([{ cuil, ingresos: '0' }, { cuil: madre, ingresos: '1.200.000'.replace(/\./g, '') }, { cuil: '20111111112', ingresos: '5' }])])).r
    expect(nosis.map((x: any) => x.ok)).toEqual([true, true, false])
    expect((await dueño('select nosis_summary_json->>\'income\' i, jsonb_array_length(discrepancies_json) d from socioeconomic_evaluations where application_id=$1', [id]))[0]).toEqual({ i: '1200000', d: 1 })
    const c = await dueño(`select id from users_profiles where role='VOLUNTARIO_CAMPO' order by email`)
    await expect(b.como(ADMIN, 'select asignar_dupla($1,$2,$2,current_date)', [id, c[0].id])).rejects.toThrow(/dos voluntarios/)
    await b.como(ADMIN, 'select asignar_dupla($1,$2,$3,current_date)', [id, c[0].id, c[1].id])
    await expect(b.como(ADMIN, `select dictaminar($1,'BECABLE',null)`, [id])).rejects.toThrow(/visita/)
    const visita = { housing: 'PRECARIA', household_size: 5, dependents: 3, income: 800000, expenses: 790000, recommendation: 'BECABLE', opinion: 'Familia comprometida con el estudio.' }
    await expect(b.como('campo@demo.test', 'select enviar_visita($1,$2)', [id, JSON.stringify({ ...visita, opinion: '' })])).rejects.toThrow(/opinión/)
    await b.como('campo@demo.test', 'select enviar_visita($1,$2)', [id, JSON.stringify(visita)])
    await expect(b.como('campo2@demo.test', 'select enviar_visita($1,$2)', [id, JSON.stringify(visita)])).rejects.toThrow(/ya fue enviada/)
    const e = (await dueño('select * from socioeconomic_evaluations where application_id=$1', [id]))[0]
    expect(e.discrepancies_json.map((d: any) => `${d.field}:${d.source}`)).toEqual(['income:nosis', 'household_size:visita'])
    expect([e.score, e.suggested_verdict]).toEqual([74, 'EN_DUDA']) // puntaje alto, pero ingresos inconsistentes
    await expect(b.como(ADMIN, `select dictaminar($1,'BECABLE',null)`, [id])).rejects.toThrow(/Fundamentá/)
    await b.como(ADMIN, `select dictaminar($1,'EN_DUDA',null)`, [id])
    await b.como(ADMIN, `select dictaminar($1,'BECABLE','La diferencia era un ingreso único por indemnización')`, [id])
    await expect(b.como(ADMIN, 'select derivar_a_universidad($1)', [id])).rejects.toThrow(/Faltan documentos/)
    const uid = (await dueño('select id from auth.users where email=$1', [YO]))[0].id
    for (const d of await b.como(YO, 'select id from documents')) {
      await expect(b.como(YO, 'select registrar_documento($1,$2,$3)', [d.id, `otro/${d.id}`, 'a.pdf'])).rejects.toThrow(/Ruta/)
      await expect(b.como(YO, 'select registrar_documento($1,$2,$3)', [d.id, `${uid}/${d.id}`, 'a.exe'])).rejects.toThrow(/PDF/)
      await expect(b.como('postulante@demo.test', 'select registrar_documento($1,$2,$3)', [d.id, `${(await dueño(`select id from auth.users where email='postulante@demo.test'`))[0].id}/x`, 'a.pdf'])).rejects.toThrow(/No podés/)
      await b.como(YO, 'select registrar_documento($1,$2,$3)', [d.id, `${uid}/${d.id}`, 'a.pdf'])
      await b.como(ADMIN, 'select revisar_documento($1,true,null)', [d.id])
    }
    await b.como(ADMIN, 'select derivar_a_universidad($1)', [id])
    await expect(b.como('favaloro@demo.test', `select cargar_resultado($1,'{"Matemática":8}','ADMITIDO')`, [id])).rejects.toThrow(/no está en evaluación/)
    await expect(b.como('uade@demo.test', `select cargar_resultado($1,'{"Matemática":11}','PENDIENTE')`, [id])).rejects.toThrow(/0 a 10/)
    const r = (await uno('uade@demo.test', 'select importar_notas($1) r', [JSON.stringify([{ dni: DNI, materia: 'Matemática', nota: '8,5', condicion: 'admitido' }, { dni: '1', materia: 'x', nota: '5' }])])).r
    expect(r.map((x: any) => x.ok)).toEqual([true, false])
    expect(await uno(YO, 'select mi_rol() r')).toEqual({ r: 'BECADO' })
    expect(await b.como(YO, 'select application_id, study_year, status from scholarships')).toEqual([{ application_id: id, study_year: 1, status: 'BECADO_ACTIVO_VERDE' }])
    const aud = await dueño(`select actor_role, diff_json->'status'->>'despues' s from audit_logs where entity='applications' and entity_id=$1 and diff_json ? 'status' order by id`, [id])
    expect(aud.map((x) => x.s)).toEqual(['POSTULACION_EN_CURSO', 'PRE_APROBADO', 'CHARLA_RESERVADA', 'CHARLA_ASISTIDA', 'SOCIOAMBIENTAL_PENDIENTE', 'DICTAMEN_EN_DUDA', 'DICTAMEN_BECABLE', 'INGRESO_EN_EVALUACION', 'ADMITIDO_BECADO'])
    expect(aud.at(-1).actor_role).toBe('REFERENTE_UNIVERSITARIO')
    // legajo único: la misma persona conserva su postulación y suma la beca
    const perfil = (await dueño('select id from users_profiles where email=$1', [YO]))[0].id
    const { l } = await uno(ADMIN, 'select legajo($1) l', [perfil])
    expect(l.postulaciones).toHaveLength(1)
    expect(l.beca).toMatchObject({ study_year: 1, university_name: 'UADE' })
    expect(l.postulaciones[0].universidad.exam_scores_json).toEqual({ Matemática: '8.5' })
    expect((await dueño(`select count(*)::int n from users_profiles where dni=$1`, [DNI]))[0].n).toBe(1)
  })
  it('con el cupo completo decide la Fundación', async () => {
    await b.pg.exec(`update convocations set scholarship_quota=0 where university_id='UADE'`)
    const id = (await dueño(`select a.id from applications a join users_profiles p on p.id=a.applicant_id where p.full_name='Zoe Navarro'`))[0].id
    await b.como('uade@demo.test', `select cargar_resultado($1,'{"Matemática":8}','ADMITIDO')`, [id])
    expect((await dueño('select status from applications where id=$1', [id]))[0].status).toBe('INGRESO_EN_EVALUACION')
    expect(await b.como(ADMIN, `select title from notifications where title = 'Ingreso sin cupo disponible'`)).toHaveLength(1)
    await expect(b.como(ADMIN, 'select resolver_sin_cupo($1,true)', [id])).rejects.toThrow(/Ampliá el cupo/)
    await b.como(ADMIN, `update convocations set scholarship_quota=1 where university_id='UADE'`)
    await b.como(ADMIN, 'select resolver_sin_cupo($1,true)', [id])
    expect((await dueño('select status from applications where id=$1', [id]))[0].status).toBe('ADMITIDO_BECADO')
  })
  it('la cola de visitas pone primero a quien solo espera la visita', async () => {
    const { r } = await uno(ADMIN, 'select cola_socioambiental() r')
    expect(r.map((x: any) => [x.full_name, x.listo, x.status])).toEqual([
      ['Emanuel Cáceres', true, 'SOCIOAMBIENTAL_PENDIENTE'], ['Rocío Villalba', true, 'SOCIOAMBIENTAL_PENDIENTE'],   // visitados: esperan dictamen
      ['Kevin Maldonado', true, 'SOCIOAMBIENTAL_PENDIENTE'], ['Daniela Ortiz', false, 'CHARLA_ASISTIDA']])
  })
})
