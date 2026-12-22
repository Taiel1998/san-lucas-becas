import { useState } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { CAMBIOS, dia, diasHasta, fueraDe, nota, primerNombre, REGLAS } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Anillo, Campo, Carga, Datos, Dialogo, Documentos, Encabezado, Escala, Form, Riesgo, Sello, SiNo, Tabla, usarAccion, usarBorrador, usarDatos, Vacio } from '../ui'
import { Icono } from '../iconos'

type P = { d: any; recargar: () => void }
const TITULO: Record<string, [string, string]> = {
  VERDE: ['Vas en regla', 'Hoy cumplís las condiciones para renovar.'],
  AMARILLO: ['Hay algo para revisar', 'Es un aviso a tiempo, no una sanción.'],
  ROJO: ['Necesitamos hablar con vos', 'La Fundación se va a comunicar para buscar una salida juntos.'],
}

export default function Becado() {
  const { db } = usarSesion()
  const r = usarDatos(() => db.rpc<any>('mi_beca'))
  return (
    <Carga r={r}>{(d) => d ? (
      <Routes>
        <Route path="/" element={<MiBeca d={d} recargar={r.recargar} />} />
        <Route path="/reporte" element={<Reporte d={d} recargar={r.recargar} />} />
        <Route path="/renovacion" element={<Renovacion d={d} recargar={r.recargar} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    ) : <div className="panel"><Vacio titulo="Todavía no tenés una beca cargada">Si creés que es un error, escribile a la Fundación.</Vacio></div>}</Carga>
  )
}

function MiBeca({ d, recargar }: P) {
  const { db, perfil } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const [pide, setPide] = useState(false)
  const b = d.scholarship, u = d.thresholds
  const pendientes = d.periods.filter((p: any) => !p.submitted)
  const ultimo = d.followups[0]
  const cursadas = ultimo ? ultimo.subjects_passed + ultimo.subjects_in_progress : null
  const activa = !['NO_RENOVADA', 'EGRESADO', 'BAJA_ABANDONO'].includes(b.status)
  const [titulo, explica] = TITULO[b.risk_level]
  return (
    <>
      <Encabezado titulo={`Hola, ${primerNombre(perfil!.full_name)}`} bajada={<>{b.career_name}, {b.study_year}.º año, {b.university_name}.</>}>{!activa && <Sello k={b.status} />}</Encabezado>
      <div className="dos">
        <div className="pila">
          <section className="estado" data-n={b.risk_level}><Riesgo n={b.risk_level} grande /><div><h2>{titulo}</h2><p>{explica}</p></div></section>
          {(d.alerts.length > 0 || d.other_notes > 0) && (
            <section className="panel pila">
              {d.alerts.length > 0 && (
                <ul className="lista-alertas">{d.alerts.map((a: any) => <li key={a.rule} data-s={a.severity}><b>{REGLAS[a.rule] ?? a.rule}</b><span>{a.detail}</span></li>)}</ul>
              )}
              {d.other_notes > 0 && <p className="nota ambar">Tu equipo registró {d.other_notes === 1 ? 'una observación' : `${d.other_notes} observaciones`} sobre tu cursada. Te van a contactar.</p>}
            </section>
          )}

          {activa && pendientes.map((p: any) => {
            const dias = diasHasta(p.due_at)
            return (
              <section key={p.id} className="llamado">
                <span className="ficha-i"><Icono n="reporte" t={24} /></span>
                <div className="crece"><h2>Tenés un reporte pendiente</h2>
                  <p>{p.name}. {dias < 0 ? `Venció el ${dia(p.due_at)}.` : dias === 0 ? 'Vence hoy.' : `Vence el ${dia(p.due_at)}, en ${dias} ${dias === 1 ? 'día' : 'días'}.`}</p></div>
                <Link className="boton" to="/reporte">Completar el reporte</Link>
              </section>
            )
          })}

          <section className="panel pila">
            <h2>Tus metas para renovar</h2>
            <div className="anillos">
              <Anillo valor={cursadas ?? 0} meta={u.materias_anuales} centro={cursadas ?? '–'} texto="Materias del año" detalle={`meta ${u.materias_anuales}`} tono={cursadas == null || cursadas >= u.materias_anuales ? undefined : 'a'} />
              <Anillo valor={b.gpa ?? 0} meta={10} centro={nota(b.gpa)} texto="Promedio" detalle={`mínimo ${u.promedio_minimo}`} tono={b.gpa == null || b.gpa >= u.promedio_minimo ? undefined : 'r'} />
              <Anillo valor={ultimo?.attendance_pct ?? 0} meta={100} centro={ultimo ? ultimo.attendance_pct + '%' : '–'} texto="Asistencia" detalle={`mínimo ${u.asistencia_minima} %`} tono={!ultimo || ultimo.attendance_pct >= u.asistencia_minima ? undefined : 'a'} />
            </div>
          </section>

          <section className="panel liso">
            <h2 style={{ padding: '18px 18px 12px' }}>Reportes enviados</h2>
            <Tabla filas={d.followups} clave={(f: any) => f.id} vacio={<Vacio titulo="Todavía no enviaste reportes" />} cols={[
              { t: 'Período', v: (f: any) => <b>{d.periods.find((p: any) => p.id === f.period)?.name ?? f.period}</b> },
              { t: 'Asistencia', v: (f: any) => f.attendance_pct + ' %', num: true }, { t: 'Promedio', v: (f: any) => nota(f.gpa_partial), num: true },
              { t: 'Aprobadas', v: (f: any) => f.subjects_passed, num: true }, { t: 'En curso', v: (f: any) => f.subjects_in_progress, num: true },
            ]} />
          </section>
        </div>

        <div className="pila">
          <section className="panel pila">
            <h2>Tu beca</h2>
            <Datos pares={[['Cobertura', b.scholarship_pct + ' %'], ['Año de ingreso', b.cohort_year], ['Alumno regular', b.is_regular == null ? 'Sin confirmar' : b.is_regular ? 'Sí' : 'No'],
              ['Tutor UADE', b.tutor_name ?? (b.university_id === 'UADE' ? 'Sin asignar' : undefined)], ['Voluntario de la Pastoral', b.volunteer_name ?? 'Sin asignar']]} />
          </section>
          {activa && (
            <section className="panel pila" style={{ '--g': '10px' } as any}>
              <h2>¿Estás pasando un momento difícil?</h2>
              <p className="chico tenue">Alguien de la Fundación o de la Pastoral te contacta. Es confidencial.</p>
              <div><button className="boton borde" onClick={() => setPide(true)}>Pedir acompañamiento</button></div>
            </section>
          )}
        </div>
      </div>
      {pide && (
        <Dialogo titulo="Pedir acompañamiento" cerrar={() => setPide(false)}>
          <div className="pila">
            <p>La Fundación y tu voluntario de la Pastoral te van a contactar en los próximos días. No hace falta que expliques nada ahora.</p>
            <div className="fila"><button className="boton" disabled={ocupado} onClick={() => hacer(async () => { await db.rpc('pedir_acompanamiento'); setPide(false); recargar() }, 'Listo. Se van a comunicar con vos.')}>Sí, que me contacten</button>
              <button className="boton borde" onClick={() => setPide(false)}>Ahora no</button></div>
          </div>
        </Dialogo>
      )}
    </>
  )
}

function Reporte({ d, recargar }: P) {
  const { db } = usarSesion()
  const pendientes = d.periods.filter((p: any) => !p.submitted)
  const [periodo, setPeriodo] = useState<string>(pendientes[0]?.id ?? '')
  const [resultado, setResultado] = useState<string | null>(null)
  const b = usarBorrador('slb.reporte.' + d.scholarship.id + '.' + periodo, {
    attendance_pct: '', study_groups: null as boolean | null, gpa_partial: '', subjects_passed: '', subjects_in_progress: '', finals_taken: '', finals_passed: '',
    academic_self_rating: null as number | null, integracion: null as number | null, animo: null as number | null, socio_change: 'SIN_CAMBIOS', difficulties: '', psychosocial_flag: false,
  })
  const { v } = b
  const t = (k: keyof typeof v) => ({ value: v[k] as string, onChange: (ev: { target: { value: string } }) => b.cambiar({ [k]: ev.target.value } as any) })
  if (resultado)
    return (
      <>
        <Encabezado titulo="Reporte enviado" />
        <div className="panel pila" style={{ maxWidth: 620 }}>
          <div className="titular"><Riesgo n={resultado} grande /><div><h2>{TITULO[resultado][0]}</h2><p className="tenue chico" style={{ marginTop: 4 }}>{TITULO[resultado][1]}</p></div></div>
          <div><Link className="boton" to="/">Ver mi beca</Link></div>
        </div>
      </>
    )
  if (!pendientes.length)
    return <><Encabezado titulo="Reporte de seguimiento" /><div className="panel"><Vacio titulo="No tenés reportes pendientes">Te avisamos cuando se abra el próximo.</Vacio></div></>
  const p = pendientes.find((x: any) => x.id === periodo) ?? pendientes[0]
  return (
    <>
      <Encabezado titulo="Reporte de seguimiento" bajada={<>{p.name}. Vence el {dia(p.due_at)}.</>} />
      <Form style={{ maxWidth: 720 }}
        revisar={() => ({ attendance_pct: fueraDe(v.attendance_pct, 0, 100), gpa_partial: fueraDe(v.gpa_partial, 0, 10), subjects_passed: fueraDe(v.subjects_passed, 0, 30), subjects_in_progress: fueraDe(v.subjects_in_progress, 0, 30),
          finals_taken: v.finals_taken.trim() && fueraDe(v.finals_taken, 0, 30), finals_passed: v.finals_passed.trim() && (fueraDe(v.finals_passed, 0, 30) || (Number(v.finals_passed) > Number(v.finals_taken || 0) ? 'No pueden ser más que los rendidos.' : '')) })}
        enviar={async () => {
          const nivel = await db.rpc<string>('enviar_reporte', { p_period: p.id, p: { attendance_pct: v.attendance_pct, study_groups: v.study_groups, gpa_partial: v.gpa_partial, subjects_passed: v.subjects_passed,
            subjects_in_progress: v.subjects_in_progress, finals_taken: Number(v.finals_taken) || 0, finals_passed: Number(v.finals_passed) || 0, academic_self_rating: v.academic_self_rating,
            social_inclusion_json: { integracion: v.integracion, animo: v.animo }, socio_change: v.socio_change, difficulties: v.difficulties, psychosocial_flag: v.psychosocial_flag } })
          b.limpiar(); setResultado(nivel); recargar()
        }}>{(ocupado) => <>
        {pendientes.length > 1 && <Campo etiqueta="Período">{(q) => <select {...q} value={p.id} onChange={(ev) => setPeriodo(ev.target.value)}>{pendientes.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Campo>}
        {b.hora && <p className="mini tenue">Se guarda mientras escribís.</p>}
        <section className="panel pila">
          <h2>Cursada</h2>
          <div className="grilla" style={{ '--min': '200px' } as any}>
            <Campo etiqueta="Asistencia a clases" n="attendance_pct" ayuda="Porcentaje, de 0 a 100.">{(q) => <input {...q} inputMode="numeric" required {...t('attendance_pct')} />}</Campo>
            <Campo etiqueta="Promedio hasta ahora" n="gpa_partial" ayuda="De 0 a 10.">{(q) => <input {...q} inputMode="decimal" required {...t('gpa_partial')} />}</Campo>
            <Campo etiqueta="Materias aprobadas este año" n="subjects_passed" ayuda="Contá desde marzo.">{(q) => <input {...q} inputMode="numeric" required {...t('subjects_passed')} />}</Campo>
            <Campo etiqueta="Materias que estás cursando" n="subjects_in_progress">{(q) => <input {...q} inputMode="numeric" required {...t('subjects_in_progress')} />}</Campo>
            <Campo etiqueta="Finales rendidos (opcional)" n="finals_taken">{(q) => <input {...q} inputMode="numeric" {...t('finals_taken')} />}</Campo>
            <Campo etiqueta="Finales aprobados (opcional)" n="finals_passed">{(q) => <input {...q} inputMode="numeric" {...t('finals_passed')} />}</Campo>
          </div>
          <SiNo n="study_groups" etiqueta="¿Participás de grupos de estudio?" valor={v.study_groups} cambiar={(x) => b.cambiar({ study_groups: x })} />
          <Escala n="academic_self_rating" etiqueta="¿Cómo te está yendo en lo académico?" valor={v.academic_self_rating} cambiar={(n) => b.cambiar({ academic_self_rating: n })} bajo="Muy mal" alto="Muy bien" />
        </section>
        <section className="panel pila">
          <h2>Cómo estás</h2>
          <Escala n="integracion" etiqueta="¿Qué tan integrado te sentís en la universidad?" valor={v.integracion} cambiar={(n) => b.cambiar({ integracion: n })} bajo="Nada" alto="Mucho" />
          <Escala n="animo" etiqueta="¿Cómo venís de ánimo?" valor={v.animo} cambiar={(n) => b.cambiar({ animo: n })} bajo="Muy mal" alto="Muy bien" />
          <Campo etiqueta="¿Cambió la situación económica en tu casa?">{(q) => <select {...q} {...t('socio_change')}>{Object.entries(CAMBIOS).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select>}</Campo>
          <Campo etiqueta="¿Hay algo que te esté costando? (opcional)" ayuda="Lo leen la Fundación y tu voluntario de la Pastoral. Tu tutor no.">{(q) => <textarea {...q} {...t('difficulties')} />}</Campo>
          <label className="opcion"><input type="checkbox" checked={v.psychosocial_flag} onChange={(ev) => b.cambiar({ psychosocial_flag: ev.target.checked })} />
            <span>Quiero que me contacten para acompañamiento. <span className="tenue">Es confidencial.</span></span></label>
        </section>
        <div><button className="boton agua" disabled={ocupado}>Enviar reporte</button></div>
      </>}</Form>
    </>
  )
}

function Renovacion({ d, recargar }: P) {
  const r = d.renewal, b = d.scholarship
  if (!r) return <><Encabezado titulo="Renovación" /><div className="panel"><Vacio titulo="Todavía no se abrió tu renovación">Se abre al cierre del ciclo. Te avisamos.</Vacio></div></>
  const docsOk = r.documents.every((x: any) => x.status === 'APROBADO')
  return (
    <>
      <Encabezado titulo={`Renovación ${r.year}`} bajada={r.automatic ? r.notes : 'Documentación aprobada, regularidad confirmada y ninguna alerta crítica.'}>
        {r.resolution ? <Sello k={r.resolution} /> : <Sello k="EN_REVISION">En curso</Sello>}
      </Encabezado>
      <div className="dos">
        <div className="pila">
          {r.resolution && (
            <div className={'nota ' + (r.resolution === 'RENOVADA' ? 'verde' : r.resolution === 'RENOVADA_CON_CONDICION' ? 'ambar' : 'rojo')}>
              <b>{r.resolution === 'RENOVADA' ? 'Tu beca fue renovada.' : r.resolution === 'RENOVADA_CON_CONDICION' ? 'Tu beca fue renovada con una condición.' : r.resolution === 'NO_RENOVADA' ? 'Tu beca no fue renovada.' : 'Se registró tu baja.'}</b>
              {!r.automatic && r.notes && <> {r.notes}</>} <span className="tenue">Resuelta el {dia(r.resolved_at)}.</span>
            </div>
          )}
          {!r.automatic && <div className="panel pila"><h2>Documentación</h2><Documentos docs={r.documents} alCambiar={recargar} /></div>}
        </div>
        {!r.automatic && (
          <div className="panel pila">
            <h2>Requisitos</h2>
            <ul className="pila" style={{ '--g': '10px' } as any}>
              <li className="fila entre"><span>Documentación aprobada</span><Sello k={docsOk ? 'APROBADO' : 'EN_REVISION'}>{docsOk ? 'Completa' : 'Pendiente'}</Sello></li>
              <li className="fila entre"><span>Regularidad confirmada</span><Sello k={b.is_regular ? 'APROBADO' : b.is_regular === false ? 'RECHAZADO' : 'EN_REVISION'}>{b.is_regular ? 'Confirmada' : b.is_regular === false ? 'No regular' : 'Pendiente'}</Sello></li>
              <li className="fila entre"><span>Sin alertas críticas</span><Sello k={b.risk_level === 'ROJO' ? 'RECHAZADO' : 'APROBADO'}>{b.risk_level === 'ROJO' ? 'Hay una alerta' : 'Cumple'}</Sello></li>
            </ul>
          </div>
        )}
      </div>
    </>
  )
}
