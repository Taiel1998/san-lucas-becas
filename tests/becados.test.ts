import { beforeEach, describe, expect, it } from 'vitest'
import { crearBase, type Base } from './base'

let b: Base, beca: string, abierto: string
const ADMIN = 'fundacion@demo.test', BECADO = 'becado@demo.test', TUTOR = 'tutor@demo.test'
beforeEach(async () => {
  b = await crearBase()
  beca = (await b.como(BECADO, 'select id from scholarships'))[0].id
  abierto = (await b.como(BECADO, 'select id from followup_periods order by due_at desc limit 1'))[0].id   // cierre: 100 % del ciclo
})
// en regla al cierre: 10 materias cursadas en el año, buen promedio y asistencia
const reporte = { attendance_pct: 95, study_groups: true, gpa_partial: 7.8, subjects_in_progress: 3, subjects_passed: 7, academic_self_rating: 5, social_inclusion_json: { integracion: 4, animo: 4 } }
const enviar = (p: object, u = BECADO) => b.como(u, 'select enviar_reporte($1,$2) r', [abierto, JSON.stringify({ ...reporte, ...p })])
const nivel = async () => (await b.pg.query<any>('select risk_level r, status from scholarships where id=$1', [beca])).rows[0]
const alertas = async () => (await b.pg.query<any>('select rule, severity from risk_alerts where entity_id=$1 and resolved_at is null order by rule', [beca])).rows
const reglas = async () => (await alertas()).map((x) => x.rule)

describe('Semáforo de riesgo', () => {
  it('verde con todo en regla', async () => { await enviar({}); expect(await nivel()).toMatchObject({ r: 'VERDE', status: 'BECADO_ACTIVO_VERDE' }) })
  it.each([
    [{ attendance_pct: 74 }, 'ASISTENCIA_BAJA', 'AMARILLO'], [{ study_groups: false }, 'SIN_GRUPO_ESTUDIO', 'AMARILLO'],
    [{ gpa_partial: 6.8 }, 'CAIDA_NOTAS', 'AMARILLO'], [{ gpa_partial: 5.99 }, 'PROMEDIO_BAJO', 'ROJO'],
    [{ socio_change: 'PERDIDA_INGRESOS' }, 'PERDIDA_INGRESOS', 'ROJO'], [{ psychosocial_flag: true }, 'APOYO_PSICOSOCIAL', 'ROJO'],
    [{ social_inclusion_json: { integracion: 2, animo: 4 } }, 'INTEGRACION_BAJA', 'AMARILLO'],
  ])('%j dispara %s', async (p, regla, color) => {
    await enviar(p)
    expect(await reglas()).toContain(regla)
    expect((await nivel()).r).toBe(color)
  })
  it('acepta los números como se escriben acá, con coma decimal', async () => {
    await enviar({ gpa_partial: '7,25', attendance_pct: '90' })
    expect((await b.pg.query<any>('select gpa from scholarships where id=$1', [beca])).rows[0].gpa).toBe('7.25')
    expect((await nivel()).r).toBe('VERDE')
  })
  it('la diferencia entre becado y tutor dispara alerta y avisa a la Fundación y al voluntario', async () => {
    await enviar({})
    await b.como(TUTOR, 'select enviar_ficha_tutor($1,$2,$3)', [beca, abierto, JSON.stringify({ academic_rating: 2, attendance_rating: 3, participation_rating: 2 })])
    expect(await reglas()).toEqual(['DISCREPANCIA_TUTOR'])
    expect((await nivel()).r).toBe('AMARILLO')
    expect(await b.como(ADMIN, `select title from notifications where title like 'Lucía%'`)).toEqual([{ title: 'Lucía Fernández pasó a riesgo preventivo' }])
    expect(await b.como('pastoral@demo.test', `select title from notifications where title like 'Lucía%'`)).toHaveLength(1)
    expect(await b.como(TUTOR, `select title from notifications`)).toHaveLength(0)
  })
  it('el aviso no revela un pedido psicosocial', async () => {
    await b.como(BECADO, 'select pedir_acompanamiento()')
    expect((await nivel()).r).toBe('ROJO')
    const [a] = await b.como(ADMIN, `select title, body from notifications where title like 'Lucía%'`)
    expect(a.title + a.body).not.toMatch(/psicosocial|acompañamiento/i)
  })
  it('un reporte vencido pone amarillo y se resuelve al entregarlo', async () => {
    await b.pg.query('update followup_periods set due_at = current_date - 1 where id=$1', [abierto])
    await b.como(ADMIN, 'select verificar_atrasos()')
    expect(await reglas()).toEqual(['REPORTE_ATRASADO'])
    await enviar({})
    expect(await reglas()).toEqual([])
  })
  it('una alerta resuelta por una persona no se reabre con el mismo período', async () => {
    await enviar({ attendance_pct: 60 })
    const [{ id }] = await b.como(ADMIN, 'select id from risk_alerts where entity_id=$1 and resolved_at is null', [beca])
    await expect(b.como(ADMIN, `select resolver_alerta($1,'')`, [id])).rejects.toThrow(/Contá/)
    await b.como(ADMIN, `select resolver_alerta($1,'Presentó certificado médico')`, [id])
    await b.como(ADMIN, 'select verificar_atrasos()')
    expect((await nivel()).r).toBe('VERDE')
    await expect(b.como(ADMIN, `select resolver_alerta($1,'otra vez la misma')`, [id])).rejects.toThrow(/ya estaba resuelta/)
  })
  it('no acepta dos reportes del mismo período ni valores imposibles', async () => {
    await expect(enviar({ attendance_pct: 140 })).rejects.toThrow(/entre 0 y 100/)
    await expect(enviar({ gpa_partial: 'ocho' })).rejects.toThrow(/Completá el promedio/)
    await expect(enviar({ social_inclusion_json: {} })).rejects.toThrow(/Completá/)
    await enviar({})
    await expect(enviar({})).rejects.toThrow(/Ya enviaste/)
  })
})

describe('Previsibilidad: ritmo de materias contra la meta anual', () => {
  // la meta es 10 materias por año; el período de prueba se ubica en distintos puntos del ciclo
  const en = (pct: number) => b.pg.query('update followup_periods set cycle_progress_pct=$2 where id=$1', [abierto, pct])
  it.each([
    [50, 3, 2, []],                                            // mitad de año con 5 cursadas: en ritmo
    [50, 2, 2, [{ rule: 'RITMO_MATERIAS', severity: 'AMARILLO' }]],   // 4 de 5 esperadas: preventivo
    [50, 1, 2, [{ rule: 'RITMO_MATERIAS', severity: 'ROJO' }]],       // 3 de 5: el caso que contó la Fundación
    [100, 6, 2, [{ rule: 'RITMO_MATERIAS', severity: 'AMARILLO' }]],  // cierre con 8 de 10
    [100, 4, 2, [{ rule: 'RITMO_MATERIAS', severity: 'ROJO' }]],      // cierre con 6 de 10
    [25, 0, 3, []],                                            // primer bimestre cursando 3
  ])('al %i%% del ciclo con %i aprobadas y %i en curso', async (pct, aprobadas, enCurso, esperado) => {
    await en(pct)
    await enviar({ subjects_passed: aprobadas, subjects_in_progress: enCurso })
    expect(await alertas()).toEqual(esperado)
  })
  it('explica la alerta con los números', async () => {
    await en(50)
    await enviar({ subjects_passed: 1, subjects_in_progress: 2 })
    const [{ detail }] = (await b.pg.query<any>(`select detail from risk_alerts where entity_id=$1 and resolved_at is null`, [beca])).rows
    expect(detail).toBe('Lleva 3 materias cursadas en el año. A esta altura (50% del ciclo) debería llevar 5 para llegar a las 10 que exige la renovación.')
  })
  it('usa el umbral que configure la Fundación', async () => {
    await b.como(ADMIN, `update settings set value = value || '{"materias_anuales":6}' where id='umbrales_renovacion'`)
    await enviar({ subjects_passed: 4, subjects_in_progress: 2 })
    expect(await alertas()).toEqual([])
  })
})

describe('Renovaciones', () => {
  const abrir = () => b.como(ADMIN, 'select abrir_renovaciones(2027) n')
  it('abre un checklist por becado activo, una sola vez, con lo que pide cada universidad', async () => {
    expect((await abrir())[0].n).toBe(22)
    expect((await abrir())[0].n).toBe(0)
    expect((await b.como(BECADO, `select doc_type from documents where owner_type='RENOVACION' order by 1`)).map((d) => d.doc_type))
      .toEqual(['ANALITICO_PARCIAL', 'CERTIFICADO_REGULAR', 'INGRESOS_ACTUALIZADOS'])
    expect(await b.como('becado22@demo.test', `select doc_type from documents where owner_type='RENOVACION'`)).toEqual([{ doc_type: 'ANALITICO_PARCIAL' }])
  })
  it('renueva en forma automática donde la universidad lo hace, salvo alerta crítica', async () => {
    await abrir()
    const auto = (await b.pg.query<any>(`select p.full_name, s.status from renewals r join scholarships s on s.id=r.scholarship_id join users_profiles p on p.id=s.scholar_id where r.automatic order by 1`)).rows
    expect(auto).toEqual(['Carolina Sala', 'Ezequiel Duarte', 'Gonzalo Paz', 'Lautaro Benítez'].map((full_name) => ({ full_name, status: 'RENOVADA' })))
    // Julián está en 2.º año de Favaloro, pero con alerta crítica: lo resuelve una persona
    expect((await b.pg.query<any>(`select r.automatic, s.status from renewals r join scholarships s on s.id=r.scholarship_id join users_profiles p on p.id=s.scholar_id where p.full_name='Julián Herrera'`)).rows)
      .toEqual([{ automatic: false, status: 'EN_RENOVACION' }])
  })
  it('exige requisitos para renovar sin condiciones y guarda el historial', async () => {
    await abrir()
    const [{ id }] = await b.como(BECADO, 'select id from renewals')
    await expect(b.como(ADMIN, `select resolver_renovacion($1,'RENOVADA',null)`, [id])).rejects.toThrow(/hacen falta/)
    const uid = (await b.pg.query<any>('select id from auth.users where email=$1', [BECADO])).rows[0].id
    for (const d of await b.como(BECADO, `select id from documents where owner_id=$1`, [id])) {
      await b.como(BECADO, 'select registrar_documento($1,$2,$3)', [d.id, `${uid}/${d.id}`, 'a.pdf'])
      await b.como(ADMIN, 'select revisar_documento($1,true,null)', [d.id])
    }
    await b.como(ADMIN, `select resolver_renovacion($1,'RENOVADA',null)`, [id])
    expect((await nivel()).status).toBe('RENOVADA')
    await expect(b.como(ADMIN, `select resolver_renovacion($1,'NO_RENOVADA','cambio de idea')`, [id])).rejects.toThrow(/no está pendiente/)
    expect((await b.como(BECADO, `select title from notifications where title like 'Resolución%'`))).toHaveLength(1)
  })
  it('registra la carta de excepción académica con su fundamento', async () => {
    await abrir()
    const id = (await b.pg.query<any>(`select r.id from renewals r join scholarships s on s.id=r.scholarship_id join users_profiles p on p.id=s.scholar_id where p.full_name='Franco Silva'`)).rows[0].id
    await expect(b.como(ADMIN, `select resolver_renovacion($1,'RENOVADA_CON_CONDICION','Recupera en verano',true,'corto')`, [id])).rejects.toThrow(/fundamento/)
    await expect(b.como(ADMIN, `select resolver_renovacion($1,'NO_RENOVADA','No cumple',true,'Tuvo un año familiar muy difícil y viene remontando')`, [id])).rejects.toThrow(/renovación con condición/)
    await b.como(ADMIN, `select resolver_renovacion($1,'RENOVADA_CON_CONDICION','Recupera dos materias en verano',true,'Tuvo un año familiar muy difícil y viene remontando')`, [id])
    expect((await b.pg.query<any>('select exception_letter, resolution from renewals where id=$1', [id])).rows).toEqual([{ exception_letter: true, resolution: 'RENOVADA_CON_CONDICION' }])
  })
})

describe('Migración histórica', () => {
  const fila = { nombre: 'Ana Prueba', dni: '40.111.222', email: 'Ana@X.test', universidad: 'uade', carrera: 'contador público', cohorte: 2025, anio_cursada: 2, promedio: '7,5', porcentaje: 150, regular: 'Sí', tutor_email: 'tutor@demo.test', apoyo_psicosocial: 'si' }
  const importar = async (r: object[]) => (await b.como(ADMIN, 'select importar_becados($1) r', [JSON.stringify(r)]))[0].r
  it('importa las filas válidas, informa las malas y no duplica personas', async () => {
    const cuil = (await b.pg.query<any>(`select demo.cuil('40111222') c`)).rows[0].c
    const res = await importar([{ ...fila, cuil }, { ...fila, cuil: '20123456789' }, { ...fila, cuil, dni: '40111223', email: 'z@x.test', universidad: 'Nada' }, { ...fila, cuil, cohorte: 'dos mil' }])
    expect(res.map((x: any) => x.ok)).toEqual([true, false, false, false])
    expect(res.map((x: any) => x.mensaje).slice(1)).toEqual(['El CUIL no es válido', 'No existe la universidad "Nada"', 'La cohorte tiene que ser un año'])
    const s = (await b.pg.query<any>(`select p.email, s.gpa, s.scholarship_pct, s.is_regular, s.history_flags from scholarships s join users_profiles p on p.id=s.scholar_id where p.dni='40111222'`)).rows
    expect(s).toEqual([{ email: 'ana@x.test', gpa: '7.50', scholarship_pct: 150, is_regular: true, history_flags: { psicosocial: true } }])
    expect((await importar([{ ...fila, cuil, promedio: 5 }]))[0].mensaje).toBe('Actualizado')
    expect((await b.pg.query<any>(`select risk_level from scholarships s join users_profiles p on p.id=s.scholar_id where p.dni='40111222'`)).rows).toEqual([{ risk_level: 'ROJO' }])
    expect((await b.pg.query<any>(`select count(*)::int n from users_profiles where dni='40111222'`)).rows[0].n).toBe(1)
  })
})

describe('Tablero y legajo único', () => {
  it('el tablero macro calcula la retención por grupo', async () => {
    const [{ r }] = await b.como(ADMIN, 'select tablero_retencion() r')
    const g = Object.fromEntries(r.retencion.filter((x: any) => x.dim === 'grupo').map((x: any) => [x.clave, x]))
    expect(g.UADE).toMatchObject({ total: 12, continuan: 12, pct: 100, verde: 7, amarillo: 4, rojo: 1 })
    expect(g.OTRAS).toMatchObject({ total: 12, continuan: 11, pct: 92 })
    expect(r.periodos.map((p: any) => [p.esperados, p.entregados])).toEqual([[22, 22], [22, 20], [22, 0]])
  })
  it('busca sin tildes y arma toda la historia de la persona', async () => {
    const [{ r }] = await b.como(ADMIN, `select buscar_personas('lucia fer') r`)
    expect(r.map((x: any) => x.full_name)).toEqual(['Lucía Fernández'])
    const [{ l }] = await b.como(ADMIN, 'select legajo($1) l', [r[0].id])
    expect(l.beca.followups).toHaveLength(2)
    expect(l.beca.tutor_evaluations).toHaveLength(2)
    expect(l.beca.interventions).toHaveLength(1)
    expect(l.persona).not.toHaveProperty('auth_user_id')
    const [{ z }] = await b.como(ADMIN, `select buscar_personas('zoe') z`)
    const [{ lz }] = await b.como(ADMIN, 'select legajo($1) lz', [z[0].id])
    expect(lz.postulaciones[0]).toMatchObject({ status: 'INGRESO_EN_EVALUACION', referral_partner: 'Escuela Técnica N.º 7 (ejemplo)' })
    expect(lz.postulaciones[0].socio).toMatchObject({ final_verdict: 'BECABLE', visitador: 'Marta Quiroga', dictamino: 'Clara Benítez' })
    expect(lz.historial.map((h: any) => h.hacia)).toEqual(['INGRESO_EN_EVALUACION', 'DICTAMEN_BECABLE', 'SOCIOAMBIENTAL_PENDIENTE', 'CHARLA_ASISTIDA', 'CHARLA_RESERVADA', 'PRE_APROBADO', 'POSTULACION_EN_CURSO'])
  })
})
