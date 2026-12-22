import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ALERTAS, CAMBIOS, CANALES, dia, diaCorto, diaHora, e, enDias, fechaHora, hoyISO, EMPLEOS, INTERVENCIONES, leerMonto, MOTIVOS, NACIONALIDADES, nota, pesos, REGLAS, ROLES, SECUNDARIO, VIVIENDAS } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Campo, Carga, Confirmar, Datos, Dialogo, Documentos, Encabezado, Form, Grupo, Medidor, Pestanas, Riesgo, Sello, Tabla, usarAccion, usarDatos, Vacio } from '../ui'
import { FORMATOS, TAMANO_MAX } from '../lib/backend'
import { cartaExcepcion } from '../lib/carta'

const CHECK: [string, string][] = [['inscripcion', 'Inscripción'], ['documentacion', 'Documentación personal'], ['titulo', 'Título o constancia del secundario'], ['carta', 'Carta de recomendación']]
const FUERA = ['RECHAZADO_PREFILTRO', 'BAJA_INASISTENCIA', 'DICTAMEN_NO_BECABLE', 'NO_INGRESANTE']
type Tab = 'resumen' | 'postulacion' | 'seguimiento' | 'historial'

/** Legajo único: toda la historia de una persona, de la preinscripción a la renovación. */
export function Legajo() {
  const { id } = useParams()
  const { db } = usarSesion()
  const r = usarDatos(() => db.rpc<any>('legajo', { p_profile: id }), [id])
  const [tab, setTab] = useState<Tab>('resumen')
  return (
    <Carga r={r}>{(d) => {
      const p = d.persona, b = d.beca, a = d.postulaciones[0]
      const tabs: [Tab, string][] = [['resumen', 'Resumen'], ...(a ? [['postulacion', 'Postulación'] as [Tab, string]] : []), ...(b ? [['seguimiento', 'Seguimiento'] as [Tab, string]] : []), ['historial', 'Historial']]
      const activa = tabs.some(([k]) => k === tab) ? tab : 'resumen'
      return (
        <>
          <Encabezado titulo={p.full_name} bajada={<>{[p.dni && 'DNI ' + p.dni, p.email, p.phone].filter(Boolean).join(', ')}.</>}>
            <Sello>{ROLES[p.role]}</Sello>{b ? <Sello k={b.status} /> : a && <Sello k={a.status} />}
          </Encabezado>
          <Pestanas opciones={tabs} valor={activa} cambiar={setTab} />
          {activa === 'resumen' && <Resumen d={d} recargar={r.recargar} irA={setTab} />}
          {activa === 'postulacion' && a && <Postulacion d={d} recargar={r.recargar} />}
          {activa === 'seguimiento' && b && <Seguimiento d={d} />}
          {activa === 'historial' && (
            <div className="panel" style={{ maxWidth: 760 }}>
              {d.historial.length ? (
                <ul className="bitacora">{d.historial.map((h: any) => (
                  <li key={h.id}><time>{fechaHora(h.created_at)}</time><span><b>{h.entity === 'applications' ? 'Postulación' : 'Beca'}:</b> {h.desde ? `de «${e(h.desde)}» a «${e(h.hacia)}»` : `«${e(h.hacia)}»`}</span>
                    <span className="quien">{h.actor ?? 'Sistema'}{h.actor_role && h.actor_role !== 'SISTEMA' && `, ${ROLES[h.actor_role] ?? h.actor_role}`}</span></li>))}</ul>
              ) : <Vacio titulo="Sin movimientos registrados" />}
            </div>
          )}
        </>
      )
    }}</Carga>
  )
}

// ------------------------------------------------------------------ Resumen
function Resumen({ d, recargar, irA }: { d: any; recargar: () => void; irA: (t: Tab) => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const p = d.persona, b = d.beca, a = d.postulaciones[0], u = d.thresholds
  const [res, setRes] = useState<any>(null)
  const [notaRes, setNotaRes] = useState('')
  const [asigna, setAsigna] = useState(false)
  const [plan, setPlan] = useState<any>(null)
  const [cierre, setCierre] = useState<null | { status: string; nota: string }>(null)
  const cerrada = b && ['NO_RENOVADA', 'EGRESADO', 'BAJA_ABANDONO'].includes(b.status)
  const abiertas = b?.alerts.filter((x: any) => !x.resolved_at) ?? []
  const ult = b?.followups[0]
  const cursadas = ult ? ult.subjects_passed + ult.subjects_in_progress : null
  const esperado = ult ? Math.ceil((u.materias_anuales * ult.cycle_progress_pct) / 100) : null
  return (
    <div className="dos">
      <div className="pila">
        {b && (
          <section className="panel pila">
            <div className="titular"><Riesgo n={b.risk_level} grande /><div><h2>{e(b.risk_level)}</h2><p className="tenue chico" style={{ marginTop: 4 }}>{b.career_name}, {b.study_year}.º año. {b.university_name}, ingresó en {b.cohort_year}.</p></div></div>
            {abiertas.length ? (
              <ul className="lista-alertas">{abiertas.map((x: any) => (
                <li key={x.id} data-s={x.severity}><b>{REGLAS[x.rule] ?? x.rule} <span className="tenue" style={{ fontWeight: 400 }}>({ALERTAS[x.alert_type].toLowerCase()}, desde el {dia(x.created_at)})</span></b><span>{x.detail}</span>
                  {x.plan_text && <span className="plan"><b>{x.severity === 'ROJO' ? 'Plan de intervención' : 'Seguimiento preventivo'}:</b> {x.plan_text} Lo lleva {x.plan_owner}. Revisión el {dia(x.plan_review_at)}.</span>}
                  <span className="fila" style={{ '--g': '14px' } as any}><button className="enlace chico" onClick={() => setPlan(x)}>{x.plan_text ? 'Editar el plan' : x.severity === 'ROJO' ? 'Abrir plan de intervención' : 'Abrir seguimiento preventivo'}</button>
                    <button className="enlace chico" onClick={() => { setRes(x); setNotaRes('') }}>Resolver</button></span></li>))}</ul>
            ) : <p className="tenue chico">Sin alertas abiertas.</p>}
          </section>
        )}
        {b && (
          <section className="panel pila">
            <h2>Camino a la renovación</h2>
            <div className="meta">
              <div><span>Materias cursadas en el año{esperado != null && <span className="tenue"> (a esta altura se esperan {esperado})</span>}</span><b>{cursadas ?? 'Sin dato'} de {u.materias_anuales}</b></div>
              <Medidor valor={cursadas ?? 0} meta={u.materias_anuales} tono={cursadas == null ? undefined : cursadas >= (esperado ?? 0) ? 'v' : cursadas >= ((esperado ?? 0) * u.margen_critico_pct) / 100 ? 'a' : 'r'} />
            </div>
            <div className="meta">
              <div><span>Promedio (mínimo {u.promedio_minimo})</span><b>{nota(b.gpa)}</b></div>
              <Medidor valor={b.gpa ?? 0} meta={10} tono={b.gpa == null ? undefined : b.gpa >= u.promedio_minimo ? 'v' : 'r'} />
            </div>
            <div className="meta">
              <div><span>Asistencia (mínimo {u.asistencia_minima} %)</span><b>{ult ? ult.attendance_pct + ' %' : 'Sin dato'}</b></div>
              <Medidor valor={ult?.attendance_pct ?? 0} meta={100} tono={!ult ? undefined : ult.attendance_pct >= u.asistencia_minima ? 'v' : 'a'} />
            </div>
            <div><button className="boton borde chico" onClick={() => irA('seguimiento')}>Ver reportes, fichas y bitácora</button></div>
          </section>
        )}
        {a && (
          <section className="panel pila" style={{ '--g': '10px' } as any}>
            <h2>{b ? 'Cómo llegó a la beca' : 'Postulación'}</h2>
            <div className="fila"><Sello k={a.status} /><span className="chico tenue">{a.career_name}, {a.university_name}, ingreso {a.year}</span></div>
            {a.rejection_reason && <p className="nota rojo">{MOTIVOS[a.rejection_reason]}{a.recontact && ' Quedó en la base de re-contacto.'}</p>}
            <Datos pares={[['Canal de llegada', a.referral_partner ?? CANALES[a.referral_channel]], ['Test de lectura', a.test?.score != null ? a.test.score + ' %' : 'Sin rendir'],
              ['Documentos aprobados', `${a.documents.filter((x: any) => x.status === 'APROBADO').length} de ${a.documents.length}`],
              ['Dictamen socioambiental', a.socio?.final_verdict ? e(a.socio.final_verdict) : a.socio ? 'Pendiente' : undefined]]} />
            <div><button className="boton borde chico" onClick={() => irA('postulacion')}>Ver la postulación completa</button></div>
          </section>
        )}
        {!a && !b && <div className="panel"><Vacio titulo="Sin postulaciones ni beca">Esta persona tiene cuenta, pero todavía no inició una postulación.</Vacio></div>}
      </div>

      <div className="pila">
        <section className="panel pila">
          <h2>Datos personales</h2>
          <Datos pares={[['DNI', p.dni], ['CUIL', p.cuil_cuit], ['Correo', p.email], ['Teléfono', p.phone], ['Domicilio', p.address], ['Localidad', p.locality], ['Escuela secundaria', p.school],
            ['Cuenta', p.email_verified ? 'Activa' : 'Todavía no ingresó']]} />
        </section>
        {b && (
          <section className="panel pila">
            <h2>Beca y acompañamiento</h2>
            <Datos pares={[['Cobertura', b.scholarship_pct + ' %'], ['Regularidad', b.is_regular == null ? 'Sin dato' : (b.is_regular ? 'Regular' : 'No regular') + (b.regular_confirmed_at ? `, confirmada el ${dia(b.regular_confirmed_at)}` : ', según planilla')],
              ['Materias aprobadas en la carrera', b.subjects_total], ['Tutor UADE', b.university_id === 'UADE' ? b.tutor_name ?? 'Sin asignar' : undefined], ['Voluntario de la Pastoral', b.volunteer_name ?? 'Sin asignar']]} />
            {b.history_notes && <p className="nota"><b>Antecedentes:</b> {b.history_notes}</p>}
            {(b.history_flags?.psicosocial || b.history_flags?.socioeconomica) && <p className="nota ambar">La planilla histórica registra {[b.history_flags.psicosocial && 'apoyo psicosocial', b.history_flags.socioeconomica && 'una alerta socioeconómica'].filter(Boolean).join(' y ')}.</p>}
            {!cerrada && <div className="fila"><button className="boton borde chico" onClick={() => setAsigna(true)}>Cambiar acompañantes</button>
              <button className="boton borde chico" onClick={() => setCierre({ status: 'EGRESADO', nota: '' })}>Registrar egreso o baja</button></div>}
          </section>
        )}
      </div>

      {res && (
        <Dialogo titulo={'Resolver: ' + (REGLAS[res.rule] ?? res.rule)} cerrar={() => setRes(null)}>
          <form className="pila" onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { await db.rpc('resolver_alerta', { p_id: res.id, p_note: notaRes }); setRes(null); recargar() }, 'Alerta resuelta.') }}>
            <p>{res.detail}</p>
            <Campo etiqueta="¿Cómo se resolvió?" ayuda="Queda en el historial del legajo.">{(q) => <textarea {...q} required value={notaRes} onChange={(ev) => setNotaRes(ev.target.value)} />}</Campo>
            <button className="boton" disabled={ocupado}>Marcar como resuelta</button>
          </form>
        </Dialogo>
      )}
      {asigna && <Acompanantes b={b} cerrar={() => setAsigna(false)} listo={() => { setAsigna(false); recargar() }} />}
      {plan && <PlanAlerta alerta={plan} nombre={p.full_name} cerrar={() => setPlan(null)} listo={() => { setPlan(null); recargar() }} />}
      {cierre && (
        <Dialogo titulo="Registrar egreso o baja" cerrar={() => setCierre(null)}>
          <form className="pila" onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { await db.rpc('cerrar_beca', { p_scholarship: b.id, p_status: cierre.status, p_note: cierre.nota }); setCierre(null); recargar() }, cierre.status === 'EGRESADO' ? 'Egreso registrado.' : 'Baja registrada.') }}>
            <fieldset className="campo"><legend className="titulo">¿Qué pasó?</legend>
              <div className="pila" style={{ '--g': '8px' } as any}>{([['EGRESADO', 'Egresó: terminó la carrera'], ['BAJA_ABANDONO', 'Abandonó la carrera o dejó la beca']] as const).map(([k, t]) => (
                <label key={k} className="opcion"><input type="radio" name="cierre" checked={cierre.status === k} onChange={() => setCierre({ ...cierre, status: k })} />{t}</label>))}</div></fieldset>
            <Campo etiqueta="Nota" ayuda="Fecha y motivo. Queda en el legajo.">{(q) => <textarea {...q} required minLength={5} value={cierre.nota} onChange={(ev) => setCierre({ ...cierre, nota: ev.target.value })} />}</Campo>
            <p className="nota ambar">No se puede deshacer desde la aplicación.</p>
            <button className={'boton' + (cierre.status === 'BAJA_ABANDONO' ? ' peligro' : '')} disabled={ocupado}>{cierre.status === 'EGRESADO' ? 'Registrar egreso' : 'Registrar baja'}</button>
          </form>
        </Dialogo>
      )}
    </div>
  )
}

/** Plan de intervención (alerta crítica) o seguimiento preventivo (alerta amarilla): qué se hace, quién y cuándo se revisa. */
export function PlanAlerta({ alerta, nombre, cerrar, listo }: { alerta: any; nombre: string; cerrar: () => void; listo: () => void }) {
  const { db, perfil } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const [f, setF] = useState({ plan: alerta.plan_text ?? '', quien: alerta.plan_owner ?? perfil!.full_name, revisar: alerta.plan_review_at ?? enDias(14) })
  const critica = alerta.severity === 'ROJO'
  return (
    <Dialogo titulo={critica ? 'Plan de intervención' : 'Seguimiento preventivo'} cerrar={cerrar}>
      <form className="pila" onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { await db.rpc('planificar_alerta', { p_id: alerta.id, p_plan: f.plan, p_owner: f.quien, p_review: f.revisar }); listo() }, 'Plan guardado. El voluntario de la Pastoral recibió el aviso.') }}>
        <p><b>{nombre}.</b> {REGLAS[alerta.rule] ?? alerta.rule}: {alerta.detail}</p>
        <Campo etiqueta="¿Qué se va a hacer?">{(q) => <textarea {...q} required minLength={10} value={f.plan} onChange={(ev) => setF({ ...f, plan: ev.target.value })} />}</Campo>
        <div className="grilla" style={{ '--min': '170px', '--g': '10px' } as any}>
          <Campo etiqueta="Responsable">{(q) => <input {...q} required minLength={3} value={f.quien} onChange={(ev) => setF({ ...f, quien: ev.target.value })} />}</Campo>
          <Campo etiqueta="Fecha de revisión">{(q) => <input {...q} type="date" required min={hoyISO()} value={f.revisar} onChange={(ev) => setF({ ...f, revisar: ev.target.value })} />}</Campo>
        </div>
        <button className="boton" disabled={ocupado}>Guardar plan</button>
      </form>
    </Dialogo>
  )
}

function Acompanantes({ b, cerrar, listo }: { b: any; cerrar: () => void; listo: () => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const r = usarDatos(async () => ({
    tutores: await db.listar<any>('users_profiles', { eq: { role: 'TUTOR_UADE', active: true }, orden: 'full_name' }),
    voluntarios: await db.listar<any>('users_profiles', { eq: { role: 'VOLUNTARIO_PASTORAL', active: true }, orden: 'full_name' }),
  }))
  const [f, setF] = useState({ tutor: b.tutor_id ?? '', voluntario: b.volunteer_id ?? '' })
  return (
    <Dialogo titulo="Acompañantes" cerrar={cerrar}>
      <Carga r={r}>{({ tutores, voluntarios }) => (
        <form className="pila" onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { await db.rpc('asignar_acompanantes', { p_scholarship: b.id, p_tutor: f.tutor || null, p_volunteer: f.voluntario || null }); listo() }, 'Acompañantes actualizados.') }}>
          {b.university_id === 'UADE' && <Campo etiqueta="Tutor UADE">{(q) => <select {...q} value={f.tutor} onChange={(ev) => setF({ ...f, tutor: ev.target.value })}><option value="">Sin asignar</option>{tutores.map((t: any) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select>}</Campo>}
          <Campo etiqueta="Voluntario de la Pastoral">{(q) => <select {...q} value={f.voluntario} onChange={(ev) => setF({ ...f, voluntario: ev.target.value })}><option value="">Sin asignar</option>{voluntarios.map((t: any) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select>}</Campo>
          <button className="boton" disabled={ocupado}>Guardar</button>
        </form>
      )}</Carga>
    </Dialogo>
  )
}

// ------------------------------------------------------------------ Postulación
function Postulacion({ d, recargar }: { d: any; recargar: () => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const [n, setN] = useState(0)
  const [cierra, setCierra] = useState(false)
  const a = d.postulaciones[n] ?? d.postulaciones[0]
  const per = a.personal_json ?? {}, edu = a.edu_data_json ?? {}, soc = a.initial_socio_json ?? {}
  const perCapita = soc.income != null && soc.household_size ? soc.income / soc.household_size : null
  const sinCupo = a.status === 'INGRESO_EN_EVALUACION' && a.universidad?.admission_status === 'ADMITIDO'
  return (
    <div className="pila">
      {d.postulaciones.length > 1 && <Campo etiqueta="Convocatoria">{(q) => <select {...q} value={n} onChange={(ev) => setN(Number(ev.target.value))} style={{ maxWidth: 320 }}>{d.postulaciones.map((x: any, i: number) => <option key={x.id} value={i}>{x.year}, {x.university_name}</option>)}</select>}</Campo>}
      {sinCupo && (
        <div className="panel pila" style={{ borderColor: 'var(--ambar-luz)' }}>
          <h2>Aprobó el ingreso, pero no hay cupo</h2>
          <p className="chico">La convocatoria ya cubrió sus {a.scholarship_quota} becas. Podés ampliar el cupo o cerrar el caso.</p>
          <div className="fila">
            <button className="boton agua" disabled={ocupado} onClick={() => hacer(async () => { await db.rpc('resolver_sin_cupo', { p_app: a.id, p_adjudicar: true }); recargar() }, 'Beca adjudicada.')}>Adjudicar la beca</button>
            <button className="boton peligro" disabled={ocupado} onClick={() => setCierra(true)}>Cerrar sin beca</button>
            <Link className="boton borde" to="/convocatorias">Ir a Convocatorias</Link>
          </div>
          {cierra && <Confirmar titulo="¿Cerrar sin beca?" boton="Cerrar sin beca" peligro ok="Caso cerrado sin cupo." cerrar={() => setCierra(false)} accion={async () => { await db.rpc('resolver_sin_cupo', { p_app: a.id, p_adjudicar: false }); recargar() }}>
            <p>{d.persona.full_name} recibe el aviso de que ya no quedaban becas. No se puede deshacer.</p></Confirmar>}
        </div>
      )}
      <div className="grilla" style={{ '--min': '340px', alignItems: 'start' } as any}>
        <section className="panel pila">
          <h2>Lo que declaró</h2>
          <Datos pares={[['Convocatoria', `${a.university_name}, ingreso ${a.year}`], ['Carrera', a.career_name], ['Enviada', a.submitted_at ? dia(a.submitted_at) : 'Sin enviar'],
            ['Declaración jurada', a.sworn_at ? 'Aceptada el ' + dia(a.sworn_at) : 'Pendiente'], ['Canal de llegada', a.referral_partner ?? CANALES[a.referral_channel]],
            ['Nacimiento', per.birth_date ? dia(per.birth_date) : null], ['Nacionalidad', NACIONALIDADES[per.nationality]], ['Localidad', a.locality_name],
            ['Escuela', edu.school], ['Promedio', edu.average && nota(leerMonto(edu.average))], ['Secundario', SECUNDARIO[edu.secondary_status]], ['Sanciones', edu.sanctions == null ? null : edu.sanctions ? 'Sí' : 'No'],
            ['Personas en el hogar', soc.household_size], ['Ingresos del hogar', soc.income == null ? null : pesos(soc.income)], ['Gastos del hogar', soc.expenses == null ? null : pesos(soc.expenses)],
            ['Ingreso por integrante', perCapita == null ? null : <>{pesos(perCapita)} <span className="tenue">(tope {pesos(a.tope_per_capita)})</span></>], ['Trabajo principal', EMPLEOS[soc.employment] ?? soc.employment]]} />
          {(soc.members ?? []).length > 0 && <p className="chico tenue">Conviven: {soc.members.map((m: any) => [m.relation, m.age && m.age + ' años', m.occupation].filter(Boolean).join(', ')).join('; ')}.</p>}
        </section>

        <div className="pila">
          <section className="panel pila">
            <h2>Pre-filtro</h2>
            <Datos pares={[['Resultado', <Sello key="s" k={a.status === 'POSTULACION_EN_CURSO' ? undefined : a.status === 'RECHAZADO_PREFILTRO' ? 'RECHAZADO_PREFILTRO' : 'PRE_APROBADO'}>{a.status === 'POSTULACION_EN_CURSO' ? 'Sin enviar' : a.status === 'RECHAZADO_PREFILTRO' ? 'No superó' : 'Superó'}</Sello>],
              ['Test de lectura', a.test?.score != null ? a.test.score + ' %' : 'Sin rendir'], ['Simulacros de ingreso', a.simulacros || undefined], ['Orientación vocacional', a.vocacional?.top_area]]} />
            {a.rejection_reason && <p className="nota rojo">{MOTIVOS[a.rejection_reason]}</p>}
            {a.test?.needs_workshop && (
              <div className="pila" style={{ '--g': '8px' } as any}>
                <p className="chico"><b>Derivado al taller de lectura y escritura.</b> {a.test.workshop_attended == null ? 'Todavía sin registro de asistencia.' : a.test.workshop_attended ? 'Asistió.' : 'No asistió.'}</p>
                <div className="fila" style={{ '--g': '8px' } as any}>
                  <button className="boton borde chico" disabled={ocupado} onClick={() => hacer(async () => { await db.rpc('registrar_taller', { p_app: a.id, p_attended: true, p_notes: null }); recargar() }, 'Asistencia registrada.')}>Registrar que asistió</button>
                  <button className="boton borde chico" disabled={ocupado} onClick={() => hacer(async () => { await db.rpc('registrar_taller', { p_app: a.id, p_attended: false, p_notes: null }); recargar() }, 'Registrado.')}>No asistió</button>
                </div>
              </div>
            )}
            {FUERA.includes(a.status) && (
              <label className="opcion"><input type="checkbox" checked={a.recontact} disabled={ocupado} onChange={(ev) => hacer(async () => { await db.rpc('marcar_recontacto', { p_app: a.id, p_valor: ev.target.checked }); recargar() })} />
                <span>Guardar en la base de re-contacto para la próxima convocatoria</span></label>
            )}
          </section>
          {a.documents.length > 0 && <section className="panel pila"><h2>Documentos</h2><Documentos docs={a.documents} revisar alCambiar={recargar} /></section>}
          {a.charla && (
            <section className="panel pila"><h2>Charla informativa</h2>
              <Datos pares={[['Turno', diaHora(a.charla.starts_at)], ['Lugar', a.charla.place], ['Asistencia', a.charla.attended ? 'Acreditada el ' + dia(a.charla.checked_in_at) : a.status === 'BAJA_INASISTENCIA' ? 'No asistió' : 'Reservada']]} /></section>
          )}
        </div>
      </div>

      {a.socio && <section className="panel pila"><h2>Evaluación socioambiental</h2><EvaluacionSocio a={a} recargar={recargar} /></section>}

      {a.universidad && (
        <section className="panel pila" style={{ maxWidth: 760 }}>
          <h2>Ingreso a la universidad</h2>
          <Datos pares={[...CHECK.map(([k, t]) => [t, a.universidad.uni_checklist_json?.[k] ? 'Recibido' : 'Falta'] as [string, string]), ['N.º de trámite', a.universidad.uni_checklist_json?.tramite || 'Sin asignar'],
            ['Condición', <Sello key="c" k={a.universidad.admission_status} />], ['Última carga de la universidad', a.universidad.updated_by_uni_at ? dia(a.universidad.updated_by_uni_at) : 'Sin cargas']]} />
          {a.universidad.uni_docs_missing && <p className="nota ambar">{a.universidad.uni_docs_missing}</p>}
          {Object.keys(a.universidad.exam_scores_json ?? {}).length > 0 && <p className="chico"><b>Notas:</b> {Object.entries(a.universidad.exam_scores_json).map(([m, v]) => `${m} ${nota(v)}`).join(', ')}.</p>}
        </section>
      )}
    </div>
  )
}

/** Cruce de coherencia (declarado, Nosis, visita), tabulación sugerida y dictamen de la Fundación. */
export function EvaluacionSocio({ a, recargar }: { a: any; recargar: () => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const s = a.socio, dec = a.initial_socio_json ?? {}, nos = s.nosis_summary_json, vis = s.field_visit_json
  const [f, setF] = useState({ veredicto: '', notas: '' })
  const desvio = (campo: string, fuente: string) => (s.discrepancies_json ?? []).find((x: any) => x.field === campo && x.source === fuente)
  const celda = (campo: string, fuente: string, v: unknown, fmt: (x: unknown) => string) => {
    const x = desvio(campo, fuente)
    return <td className={x ? 'desvio' : ''}>{v == null ? 'Sin dato' : fmt(v)}{x?.pct != null && ` (${x.pct > 0 ? '+' : ''}${x.pct} %)`}</td>
  }
  const dictaminable = !!s.visited_at && ['SOCIOAMBIENTAL_PENDIENTE', 'DICTAMEN_EN_DUDA'].includes(a.status)
  return (
    <div className="dos">
      <div className="pila">
        <div className="envuelve">
          <table className="cruce">
            <thead><tr><th>Dato</th><th>Declaró</th><th>Nosis</th><th>Visita</th></tr></thead>
            <tbody>
              <tr><td>Ingresos del hogar</td><td>{pesos(dec.income)}</td>{celda('income', 'nosis', nos?.income, pesos)}{celda('income', 'visita', vis?.income, pesos)}</tr>
              <tr><td>Gastos del hogar</td><td>{pesos(dec.expenses)}</td><td>No aplica</td>{celda('expenses', 'visita', vis?.expenses, pesos)}</tr>
              <tr><td>Personas en el hogar</td><td>{dec.household_size ?? 'Sin dato'}</td><td>No aplica</td>{celda('household_size', 'visita', vis?.household_size, String)}</tr>
            </tbody>
          </table>
        </div>
        <p className="mini tenue">En color, las diferencias mayores a la tolerancia.</p>
        {nos?.members?.length > 0 && <p className="chico"><b>Nosis, por CUIL:</b> {nos.members.map((m: any) => `${m.cuil}: ${pesos(m.income)}${m.credit_status ? ', situación ' + m.credit_status : ''}${m.assets ? ', ' + m.assets.toLowerCase() : ''}`).join('. ')}.</p>}
        {!nos && <p className="nota ambar">Todavía no se cargó el informe Nosis de este hogar.</p>}
        <div className="fila" style={{ '--g': '8px' } as any}>
          {s.nosis_doc && <button className="boton borde chico" disabled={ocupado} onClick={() => hacer(async () => { window.open(await db.enlace(s.nosis_doc.storage_path), '_blank', 'noopener') })}>Ver informe Nosis (PDF)</button>}
          <label className="boton borde chico">{s.nosis_doc ? 'Reemplazar el PDF' : 'Adjuntar informe Nosis (PDF)'}
            <input type="file" className="sr" accept="application/pdf,image/jpeg,image/png" disabled={ocupado} onChange={(ev) => { const a2 = ev.target.files?.[0]; ev.target.value = ''; if (a2) hacer(async () => {
              if (!FORMATOS.includes(a2.type)) throw new Error('El archivo tiene que ser PDF, JPG o PNG.')
              if (a2.size > TAMANO_MAX) throw new Error('El archivo pesa más de 5 MB.')
              await db.rpc('adjuntar_nosis', { p_app: a.id, p_path: await db.subir(a2, s.id), p_name: a2.name }); recargar()
            }, 'Informe adjuntado. Solo lo ve la Fundación.') }} /></label>
          {s.nosis_doc && <span className="mini tenue">{s.nosis_doc.file_name}</span>}
        </div>
        {vis ? (
          <div className="pila" style={{ '--g': '8px' } as any}>
            <h3>Relevamiento en el hogar</h3>
            <Datos pares={[['Visitó', `${s.visitador ?? 'Sin dato'}, el ${dia(s.visited_at)}`], ['Dupla', s.dupla], ['Vivienda', VIVIENDAS[vis.housing] ?? vis.housing], ['Ambientes', vis.rooms || undefined], ['Personas a cargo', vis.dependents || undefined],
              ['El aspirante trabaja', vis.works == null ? undefined : vis.works ? 'Sí' : 'No'], ['La familia puede sostener que estudie sin trabajar', vis.can_sustain == null ? undefined : vis.can_sustain ? 'Sí' : 'No'],
              ['Recomendación de la dupla', <Sello key="r" k={vis.recommendation} />]]} />
            <p className="nota">“{vis.opinion}”</p>
            {vis.observations && <p className="chico tenue">{vis.observations}</p>}
          </div>
        ) : <p className="nota">{s.dupla ? `Visita asignada a ${s.dupla}${s.scheduled_for ? ' para el ' + dia(s.scheduled_for) : ''}. Todavía no enviaron el relevamiento.` : 'Todavía no tiene dupla asignada. Se asigna desde Socioambiental.'}</p>}
      </div>
      <div className="pila">
        {s.score != null && (
          <div className="pila" style={{ '--g': '10px' } as any}>
            <div className="fila entre"><h3>Puntaje sugerido</h3><span className="cifra" style={{ fontSize: 'var(--t-2xl)', color: 'var(--tinta)' }}>{s.score}<span className="chico tenue"> de 100</span></span></div>
            {Object.entries(s.score_detail ?? {}).map(([k, v]) => <div key={k} className="meta"><div><span style={{ textTransform: 'capitalize' }}>{k}</span><b>{String(v)}</b></div><Medidor valor={Number(v)} meta={100} /></div>)}
            <p className="chico">Sugerencia del sistema: <Sello k={s.suggested_verdict} /></p>
          </div>
        )}
        {s.final_verdict && <div className="nota"><b>Dictamen: {e(s.final_verdict).toLowerCase()}.</b> {s.verdict_notes} <span className="tenue">{s.dictamino}, {dia(s.verdict_at)}.</span></div>}
        {dictaminable && (
          <Form ok="Dictamen registrado." enviar={async () => { await db.rpc('dictaminar', { p_app: a.id, p_verdict: f.veredicto, p_notes: f.notas }); recargar() }}
            revisar={() => ({ notas: f.veredicto && f.veredicto !== s.suggested_verdict && f.notas.trim().length < 5 ? 'Contá por qué difiere del sugerido.' : '' })}>{(ocupado) => <>
            <h3>{s.final_verdict ? 'Revisar el dictamen' : 'Emitir dictamen'}</h3>
            <Grupo etiqueta="¿Qué decide la Fundación?" n="ver">
              <div className="opciones">{['BECABLE', 'EN_DUDA', 'NO_BECABLE'].map((k) => (
                <label key={k} className="opcion"><input type="radio" name="ver" required checked={f.veredicto === k} onChange={() => setF({ ...f, veredicto: k })} />{e(k)}{k === s.suggested_verdict && <span className="tenue chico"> (sugerido)</span>}</label>))}</div>
            </Grupo>
            <Campo etiqueta="Fundamento" n="notas" ayuda={f.veredicto && f.veredicto !== s.suggested_verdict ? 'Obligatorio: el dictamen difiere del sugerido.' : 'Opcional si coincide con el sugerido.'}>{(q) => <textarea {...q} value={f.notas} onChange={(ev) => setF({ ...f, notas: ev.target.value })} />}</Campo>
            <button className="boton" disabled={ocupado}>Registrar dictamen</button>
          </>}</Form>
        )}
        {a.status === 'DICTAMEN_BECABLE' && (
          <div className="pila" style={{ '--g': '8px' } as any}>
            <p className="chico">Con todos los documentos aprobados, pasa a rendir el ingreso.</p>
            <div><button className="boton agua" disabled={ocupado} onClick={() => hacer(async () => { await db.rpc('derivar_a_universidad', { p_app: a.id }); recargar() }, 'Derivado a la universidad.')}>Derivar al ingreso</button></div>
          </div>
        )}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Seguimiento
function Seguimiento({ d }: { d: any }) {
  const { hacer } = usarAccion()
  const b = d.beca, p = d.persona
  const resueltas = b.alerts.filter((x: any) => x.resolved_at)
  return (
    <div className="pila">
      <section className="panel liso">
        <h2 style={{ padding: '18px 18px 12px' }}>Reportes del becado</h2>
        <Tabla filas={b.followups} clave={(f: any) => f.id} vacio={<Vacio titulo="Todavía no envió reportes" />} cols={[
          { t: 'Período', v: (f: any) => <><b>{f.period_name}</b><br /><span className="mini tenue">{diaCorto(f.created_at)}</span></> },
          { t: 'Asistencia', v: (f: any) => f.attendance_pct + ' %', num: true }, { t: 'Promedio', v: (f: any) => nota(f.gpa_partial), num: true },
          { t: 'Materias', v: (f: any) => `${f.subjects_passed} aprob., ${f.subjects_in_progress} en curso`, num: true },
          { t: 'Se evalúa', v: (f: any) => f.academic_self_rating + ' de 5', num: true },
          { t: 'Integración y ánimo', v: (f: any) => `${f.social_inclusion_json?.integracion ?? '?'} y ${f.social_inclusion_json?.animo ?? '?'} de 5`, num: true },
          { t: 'Hogar', v: (f: any) => f.socio_change === 'SIN_CAMBIOS' ? '' : <Sello k={f.socio_change === 'MEJORA' ? 'VERDE' : 'ROJO'}>{CAMBIOS[f.socio_change]}</Sello> },
          { t: 'Lo que le cuesta', v: (f: any) => f.difficulties ? <span className="chico" style={{ whiteSpace: 'normal' }}>{f.psychosocial_flag && <b>Pidió acompañamiento. </b>}{f.difficulties}</span> : f.psychosocial_flag ? <b className="chico">Pidió acompañamiento.</b> : '' },
        ]} />
      </section>
      {b.university_id === 'UADE' && (
        <section className="panel liso">
          <h2 style={{ padding: '18px 18px 12px' }}>Fichas del tutor UADE</h2>
          <Tabla filas={b.tutor_evaluations} clave={(t: any) => t.id} vacio={<Vacio titulo="El tutor todavía no cargó fichas" />} cols={[
            { t: 'Período', v: (t: any) => <b>{t.period_name}</b> }, { t: 'Rendimiento', v: (t: any) => t.academic_rating + ' de 5', num: true }, { t: 'Asistencia', v: (t: any) => t.attendance_rating + ' de 5', num: true },
            { t: 'Participación', v: (t: any) => t.participation_rating + ' de 5', num: true }, { t: 'Riesgo de abandono', v: (t: any) => t.dropout_risk_flag ? <Sello k="ROJO">Sí</Sello> : 'No' },
            { t: 'Observaciones', v: (t: any) => <span className="chico" style={{ whiteSpace: 'normal' }}>{t.observations}</span> },
          ]} />
        </section>
      )}
      <div className="grilla" style={{ '--min': '340px', alignItems: 'start' } as any}>
        <section className="panel pila">
          <h2>Bitácora pastoral</h2>
          {b.interventions.length ? (
            <ul className="bitacora">{b.interventions.map((i: any) => (
              <li key={i.id}><time>{dia(i.intervention_date)}, {INTERVENCIONES[i.category].toLowerCase()}{i.psychosocial_referred && ' con derivación psicosocial'}</time><span>{i.notes_private}</span><span className="quien">{i.volunteer_name}</span></li>))}</ul>
          ) : <p className="tenue chico">Sin contactos registrados.</p>}
        </section>
        <section className="panel pila">
          <h2>Alertas resueltas</h2>
          {resueltas.length ? (
            <ul className="bitacora">{resueltas.map((x: any) => (
              <li key={x.id}><time>{dia(x.created_at)} a {dia(x.resolved_at)}</time><b>{REGLAS[x.rule] ?? x.rule}</b><span className="chico">{x.detail}</span><span className="quien">{x.resolved_by_name ? `${x.resolved_by_name}: ` : ''}{x.resolution_note}</span></li>))}</ul>
          ) : <p className="tenue chico">Todavía no se resolvió ninguna alerta.</p>}
        </section>
        <section className="panel pila">
          <h2>Renovaciones</h2>
          {b.renewals.length ? (
            <ul className="bitacora">{b.renewals.map((r: any) => (
              <li key={r.id}><time>Ciclo {r.year}</time><span>{r.resolution ? <Sello k={r.resolution}>{r.automatic ? 'Automática' : e(r.resolution)}</Sello> : <Sello k="EN_REVISION">En curso</Sello>}</span>
                {r.notes && <span className="chico">{r.notes}</span>}
                {r.exception_letter && <span><button className="enlace chico" onClick={() => hacer(() => cartaExcepcion({ ...r, full_name: p.full_name, dni: p.dni, university_name: b.university_name, career_name: b.career_name, study_year: b.study_year }))}>Descargar carta de excepción</button></span>}</li>))}</ul>
          ) : <p className="tenue chico">Todavía no se abrió ninguna renovación. Se gestionan desde <Link to="/renovaciones">Renovaciones</Link>.</p>}
        </section>
      </div>
    </div>
  )
}
