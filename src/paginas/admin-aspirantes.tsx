import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { leerPlanilla } from '../lib/archivos'
import { CANALES, dia, diaCorto, diaHora, e, hora, hoyISO, MOTIVO_CORTO } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Campo, Carga, Confirmar, Dialogo, Encabezado, Exportar, Medidor, Persona, Pestanas, Resultado, Sello, Tabla, usarAccion, usarAviso, usarDatos, Vacio } from '../ui'
import { EvaluacionSocio } from './admin-legajo'

// ------------------------------------------------------------------ Aspirantes
const ETAPAS: [string, string, string[]][] = [
  ['curso', 'Completando el formulario', ['POSTULACION_EN_CURSO']],
  ['pre', 'Pre-aprobados', ['PRE_APROBADO', 'CHARLA_RESERVADA']],
  ['socio', 'En evaluación socioambiental', ['CHARLA_ASISTIDA', 'SOCIOAMBIENTAL_PENDIENTE', 'DICTAMEN_EN_DUDA', 'DICTAMEN_BECABLE']],
  ['ingreso', 'Rindiendo el ingreso', ['INGRESO_EN_EVALUACION']],
  ['becados', 'Ingresaron con beca', ['ADMITIDO_BECADO']],
  ['fuera', 'No continúan', ['RECHAZADO_PREFILTRO', 'BAJA_INASISTENCIA', 'DICTAMEN_NO_BECABLE', 'NO_INGRESANTE']],
]
export function Aspirantes() {
  const { db } = usarSesion()
  const nav = useNavigate()
  const r = usarDatos(() => db.rpc<any[]>('lista_aspirantes'))
  const deben = usarDatos(() => db.rpc<number>('contar_documentacion_pendiente'))
  const [avisar, setAvisar] = useState(false)
  const [f, setF] = useState({ etapa: '', q: '', uni: '', revisar: false })
  return (
    <Carga r={r}>{(lista) => {
      const unis = [...new Set(lista.map((x) => x.university_name))].sort()
      const base = lista.filter((x) => (!f.q || (x.full_name + ' ' + (x.dni ?? '')).toLowerCase().includes(f.q.toLowerCase())) && (!f.uni || x.university_name === f.uni) && (!f.revisar || x.docs_revision > 0))
      const estados = ETAPAS.find(([k]) => k === f.etapa)?.[2]
      const filas = base.filter((x) => !estados || estados.includes(x.status))
      const fuera = f.etapa === 'fuera'
      return (
        <>
          <Encabezado titulo="Aspirantes" bajada="Tocá una etapa para filtrar.">
            {!!deben.datos && <button className="boton borde" onClick={() => setAvisar(true)}>Recordar documentación</button>}
            <Exportar nombre={fuera ? 'base-recontacto' : 'aspirantes'} titulo={fuera ? 'No ingresantes y base de re-contacto' : 'Aspirantes'}
              columnas={['Nombre', 'DNI', 'Correo', 'Teléfono', 'Localidad', 'Escuela', 'Universidad', 'Carrera', 'Etapa', 'Motivo', 'Re-contacto', 'Canal', 'Aliado', 'Test', 'Dictamen']}
              filas={() => filas.map((x) => [x.full_name, x.dni, x.email, x.phone, x.locality, x.school, x.university_name, x.career_name, e(x.status), x.rejection_reason ? MOTIVO_CORTO[x.rejection_reason] : '', x.recontact ? 'Sí' : 'No',
                CANALES[x.referral_channel], x.referral_partner ?? '', x.test_score ?? '', x.final_verdict ? e(x.final_verdict) : ''])} />
          </Encabezado>
          {avisar && <Confirmar titulo="Recordar documentación" boton={`Avisar a ${deben.datos} ${deben.datos === 1 ? 'persona' : 'personas'}`} ok="Avisos enviados." cerrar={() => setAvisar(false)} accion={() => db.rpc('recordar_documentos')}>
            <p>Reciben un aviso en la plataforma los postulantes y becados con documentos sin subir o para corregir.</p></Confirmar>}
          <div className="embudo" style={{ marginBottom: 18 }}>
            {ETAPAS.map(([k, t, est]) => (
              <button key={k} aria-pressed={f.etapa === k} onClick={() => setF({ ...f, etapa: f.etapa === k ? '' : k })}><b className="cifra">{base.filter((x) => est.includes(x.status)).length}</b><span>{t}</span></button>
            ))}
          </div>
          <div className="filtros">
            <Campo etiqueta="Nombre o DNI">{(p) => <input {...p} type="search" value={f.q} onChange={(ev) => setF({ ...f, q: ev.target.value })} />}</Campo>
            <Campo etiqueta="Universidad">{(p) => <select {...p} value={f.uni} onChange={(ev) => setF({ ...f, uni: ev.target.value })}><option value="">Todas</option>{unis.map((u) => <option key={u}>{u}</option>)}</select>}</Campo>
            <label className="opcion" style={{ alignItems: 'center', minHeight: 44 }}><input type="checkbox" style={{ marginTop: 0 }} checked={f.revisar} onChange={(ev) => setF({ ...f, revisar: ev.target.checked })} />Con documentos para revisar</label>
          </div>
          <div className="panel liso">
            <Tabla filas={filas} clave={(x) => x.id} alAbrir={(x) => nav('/persona/' + x.applicant_id)} vacio={<Vacio titulo="Nadie coincide con esos filtros">Probá quitando alguno.</Vacio>} cols={[
              { t: 'Aspirante', v: (x) => <Persona nombre={x.full_name}>{x.career_name}, {x.university_name}</Persona> },
              { t: 'Etapa', v: (x) => <><Sello k={x.status} />{x.rejection_reason && <><br /><span className="mini tenue">{MOTIVO_CORTO[x.rejection_reason]}{x.recontact && ', en re-contacto'}</span></>}</> },
              { t: 'Test', pc: true, v: (x) => x.test_score == null ? '' : <>{x.test_score} %{x.needs_workshop && <><br /><span className="mini tenue">Taller{x.workshop_attended ? ' hecho' : ''}</span></>}</>, num: true },
              { t: 'Documentos', v: (x) => x.docs_total ? <>{x.docs_ok} de {x.docs_total}{x.docs_revision > 0 && <><br /><Sello k="EN_REVISION">{x.docs_revision} para revisar</Sello></>}</> : '', num: true },
              { t: 'Socioambiental', pc: true, v: (x) => x.final_verdict ? <Sello k={x.final_verdict} /> : x.socio_score != null ? <>{x.socio_score} pts.<br /><span className="mini tenue">Sugiere {e(x.suggested_verdict).toLowerCase()}</span></> : '' },
              { t: 'Universidad', pc: true, v: (x) => x.admission_status ? <>{x.uni_docs_complete ? 'Papeles completos' : 'Papeles incompletos'}{x.admission_status !== 'PENDIENTE' && <><br /><Sello k={x.admission_status} /></>}</> : '' },
            ]} />
          </div>
        </>
      )
    }}</Carga>
  )
}

// ------------------------------------------------------------------ Charlas y acreditación
export function Charlas() {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const r = usarDatos(() => db.rpc<any[]>('charlas_admin'))
  const conv = usarDatos(async () => {
    const [c, u] = await Promise.all([db.listar<any>('convocations', { eq: { active: true } }), db.listar<any>('universities')])
    return c.map((x) => ({ ...x, nombre: `${u.find((y) => y.id === x.university_id)?.name}, ingreso ${x.year}` })).sort((a, b) => a.nombre.localeCompare(b.nombre))
  })
  const [lector, setLector] = useState(false)
  const [nueva, setNueva] = useState<null | { conv: string; cuando: string; lugar: string; cupo: string }>(null)
  const [verPasadas, setVerPasadas] = useState(false)
  const [cierra, setCierra] = useState<any>(null)
  const [recuerda, setRecuerda] = useState(false)
  const acreditar = (token: string) => hacer(async () => { const x = await db.rpc<any>('acreditar', { p_token: token }); r.recargar(); if (x.repeated) throw new Error(`${x.name} ya estaba acreditado.`) }, 'Presente registrado.')
  return (
    <Carga r={r}>{(lista) => {
      const abiertas = lista.filter((s) => verPasadas || !s.closed)
      const visibles = abiertas.filter((s) => s.attendees.length || new Date(s.starts_at) <= new Date()), vacias = abiertas.filter((s) => !visibles.includes(s))
      const proximas = lista.filter((s) => !s.closed && +new Date(s.starts_at) > Date.now() && +new Date(s.starts_at) <= Date.now() + 2 * 864e5).reduce((n, s) => n + s.attendees.length, 0)
      return (
        <>
          <Encabezado titulo="Charlas informativas" bajada="Quien no asiste queda fuera del proceso.">
            <button className="boton agua" onClick={() => setLector(true)}>Acreditar con QR</button>
            <button className="boton borde" onClick={() => setNueva({ conv: conv.datos?.[0]?.id ?? '', cuando: '', lugar: '', cupo: '40' })}>Nueva charla</button>
            {proximas > 0 && <button className="boton borde" onClick={() => setRecuerda(true)}>Recordar a los inscriptos</button>}
          </Encabezado>
          {recuerda && <Confirmar titulo="Recordar a los inscriptos" boton="Enviar recordatorio" ok="Recordatorios enviados." cerrar={() => setRecuerda(false)}
            accion={async () => { if (!await db.rpc<number>('recordar_charlas')) { setRecuerda(false); throw new Error('Ya estaban todos avisados.') } }}>
            <p>{proximas === 1 ? 'Hay 1 persona con turno' : `Hay ${proximas} personas con turno`} en los próximos dos días. Quien ya recibió el recordatorio no lo recibe de nuevo.</p></Confirmar>}
          {cierra && <Confirmar titulo="¿Cerrar la charla?" boton="Cerrar charla" peligro ok="Charla cerrada." cerrar={() => setCierra(null)} accion={async () => { await db.rpc('cerrar_charla', { p_session: cierra.id }); r.recargar() }}>
            <p>{cierra.faltaron === 0 ? 'Vinieron todos los inscriptos.' : <><b>{cierra.faltaron === 1 ? '1 persona' : `${cierra.faltaron} personas`}</b> sin acreditar {cierra.faltaron === 1 ? 'queda' : 'quedan'} fuera del proceso por no asistir. No se puede deshacer.</>}</p></Confirmar>}
          <label className="opcion" style={{ maxWidth: 320, marginBottom: 16, alignItems: 'center' }}><input type="checkbox" style={{ marginTop: 0 }} checked={verPasadas} onChange={(ev) => setVerPasadas(ev.target.checked)} />Mostrar también las cerradas</label>
          <div className="pila">
            {visibles.map((s) => {
              const presentes = s.attendees.filter((a: any) => a.attended).length
              const empezo = new Date(s.starts_at) <= new Date()
              return (
                <section key={s.id} className="panel liso">
                  <div className="fila entre" style={{ padding: 18 }}>
                    <div><h2>{diaHora(s.starts_at)}</h2><p className="chico tenue" style={{ marginTop: 4 }}>{s.university_name}, ingreso {s.year}. {s.place}</p></div>
                    <div className="fila">
                      <span className="chico"><b>{s.attendees.length}</b> de {s.capacity} lugares reservados, <b>{presentes}</b> presentes</span>
                      {s.closed ? <Sello>Cerrada</Sello> : empezo && <button className="boton peligro chico" onClick={() => setCierra({ id: s.id, faltaron: s.attendees.length - presentes })}>Cerrar charla</button>}
                    </div>
                  </div>
                  <Tabla filas={s.attendees} clave={(a: any) => a.application_id} vacio={<p className="tenue chico" style={{ padding: '0 18px 18px' }}>Nadie reservó este turno.</p>} cols={[
                    { t: 'Persona', v: (a: any) => <b>{a.full_name}</b> }, { t: 'DNI', v: (a: any) => a.dni },
                    { t: 'Asistencia', v: (a: any) => a.attended ? <Sello k="APROBADO">Presente, {hora(a.checked_in_at)} h</Sello> : a.status === 'BAJA_INASISTENCIA' ? <Sello k="RECHAZADO">Ausente</Sello> : <Sello>Reservó</Sello> },
                    { t: '', v: (a: any) => !a.attended && a.status === 'CHARLA_RESERVADA' && <button className="boton borde chico" disabled={ocupado} aria-label={'Marcar presente a ' + a.full_name} onClick={() => acreditar(a.qr_token)}>Marcar presente</button> },
                  ]} />
                </section>
              )
            })}
            {vacias.length > 0 && (
              <section className="panel pila" style={{ '--g': '10px' } as any}>
                <h2>Sin reservas todavía</h2>
                <ul className="pila" style={{ '--g': '8px' } as any}>{vacias.map((s) => <li key={s.id} className="fila entre"><span><b>{diaHora(s.starts_at)}</b> <span className="chico tenue">{s.university_name}. {s.place}</span></span><span className="chico tenue">{s.capacity} lugares</span></li>)}</ul>
              </section>
            )}
            {!abiertas.length && <div className="panel"><Vacio titulo="No hay charlas abiertas">Creá una con «Nueva charla».</Vacio></div>}
          </div>
          {lector && <Lector cerrar={() => setLector(false)} alLeer={async (t) => { const x = await db.rpc<any>('acreditar', { p_token: t }); r.recargar(); return x }} />}
          {nueva && (
            <Dialogo titulo="Nueva charla" cerrar={() => setNueva(null)}>
              <form className="pila" onSubmit={(ev) => {
                ev.preventDefault()
                hacer(async () => { await db.insertar('info_sessions', { convocation_id: nueva.conv, starts_at: new Date(nueva.cuando).toISOString(), place: nueva.lugar.trim(), capacity: Number(nueva.cupo) }); setNueva(null); r.recargar() }, 'Charla creada.')
              }}>
                <Campo etiqueta="Convocatoria">{(p) => <select {...p} required value={nueva.conv} onChange={(ev) => setNueva({ ...nueva, conv: ev.target.value })}>{(conv.datos ?? []).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>}</Campo>
                <Campo etiqueta="Día y hora">{(p) => <input {...p} type="datetime-local" required min={hoyISO() + 'T00:00'} value={nueva.cuando} onChange={(ev) => setNueva({ ...nueva, cuando: ev.target.value })} />}</Campo>
                <Campo etiqueta="Lugar" ayuda="Dirección y aula, o «Encuentro virtual».">{(p) => <input {...p} required minLength={4} value={nueva.lugar} onChange={(ev) => setNueva({ ...nueva, lugar: ev.target.value })} />}</Campo>
                <Campo etiqueta="Lugares">{(p) => <input {...p} inputMode="numeric" required pattern="[1-9][0-9]*" value={nueva.cupo} onChange={(ev) => setNueva({ ...nueva, cupo: ev.target.value })} style={{ maxWidth: 120 }} />}</Campo>
                <button className="boton" disabled={ocupado}>Crear charla</button>
              </form>
            </Dialogo>
          )}
        </>
      )
    }}</Carga>
  )
}

/** Lector de QR con la cámara. Si no hay cámara o permiso, queda el ingreso manual del código. */
function Lector({ cerrar, alLeer }: { cerrar: () => void; alLeer: (token: string) => Promise<{ name: string; repeated: boolean }> }) {
  const avisar = usarAviso()
  const video = useRef<HTMLVideoElement>(null)
  const [camara, setCamara] = useState<'pidiendo' | 'lista' | 'sin'>('pidiendo')
  const [codigo, setCodigo] = useState('')
  const [ultimo, setUltimo] = useState<{ texto: string; mal?: boolean } | null>(null)
  const leyendo = useRef(false)
  const visto = useRef({ token: '', hora: 0 })
  const procesar = async (token: string) => {
    if (leyendo.current) return
    leyendo.current = true
    try { const x = await alLeer(token); setUltimo({ texto: x.repeated ? `${x.name} ya estaba acreditado.` : `Presente: ${x.name}`, mal: x.repeated }) }
    catch (err: any) { setUltimo({ texto: err.message, mal: true }) }
    finally { leyendo.current = false }
  }
  useEffect(() => {
    let flujo: MediaStream | undefined, vivo = true, reloj: ReturnType<typeof setInterval>
    ;(async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (!vivo) return flujo.getTracks().forEach((t) => t.stop())
        const v = video.current!
        v.srcObject = flujo; await v.play(); setCamara('lista')
        const { default: jsQR } = await import('jsqr')
        const lienzo = document.createElement('canvas'), ctx = lienzo.getContext('2d', { willReadFrequently: true })!
        reloj = setInterval(() => {
          if (!v.videoWidth) return
          lienzo.width = v.videoWidth; lienzo.height = v.videoHeight; ctx.drawImage(v, 0, 0)
          const r = jsQR(ctx.getImageData(0, 0, lienzo.width, lienzo.height).data, lienzo.width, lienzo.height)
          // el mismo código no se vuelve a procesar durante unos segundos
          if (r?.data && (r.data !== visto.current.token || Date.now() - visto.current.hora > 4000)) { visto.current = { token: r.data, hora: Date.now() }; procesar(r.data) }
        }, 300)
      } catch { if (vivo) setCamara('sin') }
    })()
    return () => { vivo = false; clearInterval(reloj); flujo?.getTracks().forEach((t) => t.stop()) }
  }, []) // eslint-disable-line
  return (
    <Dialogo titulo="Acreditar asistencia" cerrar={cerrar}>
      <div className="pila">
        {camara !== 'sin' && <video ref={video} className="camara" muted playsInline aria-label="Cámara para leer el código QR" />}
        {camara === 'sin' && <p className="nota ambar">No pudimos usar la cámara. Escribí el código o marcá presente desde la lista.</p>}
        {camara === 'lista' && <p className="chico tenue">Apuntá al código QR.</p>}
        {ultimo && <p className={'nota ' + (ultimo.mal ? 'rojo' : 'verde')} role="status"><b>{ultimo.texto}</b></p>}
        <form className="fila" onSubmit={(ev) => { ev.preventDefault(); if (codigo.trim().length < 8) return avisar('El código tiene al menos 8 caracteres.', true); procesar(codigo.trim()).then(() => setCodigo('')) }}>
          <div className="crece"><Campo etiqueta="O escribí el código">{(p) => <input {...p} value={codigo} onChange={(ev) => setCodigo(ev.target.value)} autoCapitalize="characters" autoComplete="off" />}</Campo></div>
          <button className="boton" style={{ alignSelf: 'end' }}>Acreditar</button>
        </form>
      </div>
    </Dialogo>
  )
}

// ------------------------------------------------------------------ Socioambiental
const situacion = (x: any): [string, string] =>
  x.status === 'DICTAMEN_BECABLE' ? ['APROBADO', 'Becable: falta derivar al ingreso'] : x.status === 'DICTAMEN_EN_DUDA' ? ['EN_DUDA', 'En duda: revisar']
    : x.visited_at ? ['PRE_APROBADO', 'Visitado: falta el dictamen'] : x.dupla ? ['', x.scheduled_for ? `Visita el ${diaCorto(x.scheduled_for)}` : 'Visita a coordinar'] : ['EN_REVISION', 'Sin dupla asignada']
export function Socioambiental() {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const r = usarDatos(() => db.rpc<any[]>('cola_socioambiental'))
  const [abierto, setAbierto] = useState<any>(null)
  const [nosis, setNosis] = useState<any[] | null>(null)
  const importar = (archivo?: File) => archivo && hacer(async () => { setNosis(await db.rpc('cargar_nosis', { p_rows: await leerPlanilla(archivo) })); r.recargar() })
  return (
    <Carga r={r}>{(lista) => (
      <>
        <Encabezado titulo="Evaluación socioambiental" bajada="Primero, quienes ya fueron visitados y esperan dictamen." />
        <div className="panel liso">
          <Tabla filas={lista} clave={(x) => x.id} alAbrir={setAbierto} vacio={<Vacio titulo="No hay evaluaciones en curso">Aparecen después de la charla informativa.</Vacio>} cols={[
            { t: 'Aspirante', v: (x) => <Persona nombre={`${x.orden}. ${x.full_name}`}>{x.locality}{x.zone && `, ${x.zone}`}</Persona> },
            { t: 'Antes de la visita', v: (x) => <span className="chips"><Sello k={x.docs_ok ? 'APROBADO' : 'EN_REVISION'}>{x.docs_ok ? 'Documentos al día' : 'Faltan documentos'}</Sello><Sello k={x.nosis ? 'APROBADO' : 'EN_REVISION'}>{x.nosis ? 'Nosis cruzado' : 'Sin Nosis'}</Sello></span> },
            { t: 'Dupla', pc: true, v: (x) => x.dupla ?? '' },
            { t: 'Situación', v: (x) => { const [k, t] = situacion(x); return <Sello k={k}>{t}</Sello> } },
            { t: 'Puntaje', v: (x) => x.score == null ? '' : <>{x.score}{x.desvios > 0 && <><br /><span className="mini" style={{ color: 'var(--ambar)' }}>{x.desvios} {x.desvios === 1 ? 'diferencia' : 'diferencias'}</span></>}</>, num: true },
          ]} />
        </div>
        <section className="panel pila" style={{ marginTop: 20, maxWidth: 760 }}>
          <h2>Cruce con Nosis</h2>
          <p className="tenue">Subí la planilla y se marcan las diferencias con lo declarado.</p>
          <details className="mas"><summary>Ver las columnas</summary><p className="chico"><b>Obligatorias:</b> cuil, ingresos. <b>Opcionales:</b> situacion, bienes. Se busca el CUIL del aspirante o de quienes viven con él.</p></details>
          <div><label className="boton borde">Elegir planilla de Nosis<input type="file" className="sr" accept=".csv,.xlsx" disabled={ocupado} onChange={(ev) => { importar(ev.target.files?.[0]); ev.target.value = '' }} /></label></div>
          {nosis && <Resultado filas={nosis} />}
        </section>
        {abierto && <Evaluacion x={abierto} cerrar={() => setAbierto(null)} recargar={r.recargar} />}
      </>
    )}</Carga>
  )
}

function Evaluacion({ x, cerrar, recargar }: { x: any; cerrar: () => void; recargar: () => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const leg = usarDatos(() => db.rpc<any>('legajo', { p_profile: x.applicant_id }), [x.applicant_id])
  const vol = usarDatos(() => db.listar<any>('users_profiles', { eq: { role: 'VOLUNTARIO_CAMPO', active: true }, orden: 'full_name' }))
  const [f, setF] = useState({ v1: x.volunteer_pair_ids?.[0] ?? '', v2: x.volunteer_pair_ids?.[1] ?? '', fecha: x.scheduled_for ?? '' })
  const todo = () => { leg.recargar(); recargar() }
  return (
    <Dialogo titulo={x.full_name} cerrar={cerrar} ancho>
      <Carga r={leg}>{(d) => {
        const a = d.postulaciones.find((p: any) => p.id === x.id)
        if (!a?.socio) return <p className="tenue">Esta evaluación ya no está en curso.</p>
        return (
          <div className="pila">
            <p className="tenue chico">{x.address}, {x.locality}. {a.career_name}, {a.university_name}.</p>
            {!a.socio.visited_at && (
              <form className="panel pila" onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { await db.rpc('asignar_dupla', { p_app: x.id, p_v1: f.v1 || null, p_v2: f.v2 || null, p_date: f.fecha || null }); todo() }, 'Dupla asignada. Los voluntarios recibieron el aviso.') }}>
                <h3>{a.socio.dupla ? 'Cambiar la dupla o la fecha' : 'Asignar dupla y fecha'}</h3>
                <div className="grilla" style={{ '--min': '170px', '--g': '10px' } as any}>
                  {(['v1', 'v2'] as const).map((k, i) => (
                    <Campo key={k} etiqueta={`Voluntario ${i + 1}`}>{(p) => <select {...p} required value={f[k]} onChange={(ev) => setF({ ...f, [k]: ev.target.value })}><option value="">Elegí</option>{(vol.datos ?? []).map((v) => <option key={v.id} value={v.id}>{v.full_name}</option>)}</select>}</Campo>))}
                  <Campo etiqueta="Fecha de la visita">{(p) => <input {...p} type="date" required min={hoyISO()} value={f.fecha} onChange={(ev) => setF({ ...f, fecha: ev.target.value })} />}</Campo>
                </div>
                <div><button className="boton" disabled={ocupado}>Guardar</button></div>
              </form>
            )}
            <EvaluacionSocio key={a.socio.verdict_at ?? a.socio.visited_at ?? 'x'} a={a} recargar={todo} />
          </div>
        )
      }}</Carga>
    </Dialogo>
  )
}

// ------------------------------------------------------------------ Aliados estratégicos
const TIPOS: Record<string, string> = { COLEGIO: 'Colegio', VICARIA: 'Vicaría', OTRO: 'Otra institución' }
type Aliado = { id?: string; name: string; kind: string; zone: string; contact_email: string; visitas: string[]; historia: { anio: string; referidos: string; becados: string }[]; active: boolean }
export function Aliados() {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const r = usarDatos(() => db.rpc<any[]>('rendimiento_aliados'))
  const [f, setF] = useState<Aliado | null>(null)
  const [fecha, setFecha] = useState('')
  const [recuerda, setRecuerda] = useState(false)
  const editar = (x: any) => { setFecha(''); setF({ id: x.id, name: x.name, kind: x.kind, zone: x.zone, contact_email: x.contact_email, visitas: [...(x.visit_dates ?? [])].sort(), active: x.active,
    historia: Object.entries(x.historical_yield ?? {}).sort().map(([anio, v]: [string, any]) => ({ anio, referidos: String(v.referidos ?? ''), becados: String(v.becados ?? '') })) }) }
  const proxima = (x: any) => [...(x.visit_dates ?? [])].sort().find((d: string) => d >= hoyISO())
  const guardar = () => hacer(async () => {
    const hist = Object.fromEntries(f!.historia.filter((h) => /^\d{4}$/.test(h.anio.trim())).map((h) => [h.anio.trim(), { referidos: Number(h.referidos) || 0, becados: Number(h.becados) || 0 }]))
    const datos = { name: f!.name.trim(), kind: f!.kind, zone: f!.zone.trim(), contact_email: f!.contact_email.trim().toLowerCase(), visit_dates: `{${f!.visitas.join(',')}}`, historical_yield: hist, active: f!.active }
    await (f!.id ? db.actualizar('partner_schools', f!.id, datos) : db.insertar('partner_schools', datos))
    setF(null); r.recargar()
  }, 'Aliado guardado.')
  return (
    <Carga r={r}>{(lista) => {
      const sinAviso = lista.filter((x) => x.active && (!x.reminder_sent_at || new Date(x.reminder_sent_at).getFullYear() < new Date().getFullYear())).length
      return (
        <>
          <Encabezado titulo="Aliados estratégicos" bajada="Colegios, vicarías y organizaciones que acercan postulantes.">
            <button className="boton" onClick={() => { setFecha(''); setF({ name: '', kind: 'COLEGIO', zone: '', contact_email: '', visitas: [], historia: [], active: true }) }}>Agregar aliado</button>
            {sinAviso > 0 && <button className="boton borde" onClick={() => setRecuerda(true)}>Enviar recordatorio anual</button>}
            <Exportar nombre="aliados" titulo="Rendimiento de aliados" columnas={['Aliado', 'Tipo', 'Zona', 'Contacto', 'Referidos', 'Pre-aprobados', 'Fueron a la charla', 'Becados', 'Próxima visita', 'Recordatorio']}
              filas={() => lista.map((x) => [x.name, TIPOS[x.kind], x.zone, x.contact_email, x.referidos, x.preaprobados, x.asistieron, x.becados, proxima(x) ?? '', x.reminder_sent_at ? dia(x.reminder_sent_at) : ''])} />
          </Encabezado>
          <div className="panel liso">
            <Tabla filas={lista} clave={(x) => x.id} alAbrir={editar} vacio={<Vacio titulo="Todavía no cargaste aliados" />} cols={[
              { t: 'Aliado', v: (x) => <><b>{x.name}</b>{!x.active && <> <Sello>Inactivo</Sello></>}<br /><span className="mini tenue">{TIPOS[x.kind]}, {x.zone}. {x.contact_email}</span></> },
              { t: 'Referidos', v: (x) => x.referidos, num: true }, { t: 'Pre-aprobados', pc: true, v: (x) => x.preaprobados, num: true },
              { t: 'Fueron a la charla', pc: true, v: (x) => x.asistieron, num: true }, { t: 'Becados', v: (x) => x.becados, num: true },
              { t: 'Años anteriores', pc: true, v: (x) => { const h = Object.entries(x.historical_yield ?? {}).sort().reverse() as [string, any][]; return h.length ? <span className="mini">{h.slice(0, 2).map(([a, v]) => `${a}: ${v.becados} de ${v.referidos}`).join(', ')}</span> : <span className="mini tenue">Sin historial</span> } },
              { t: 'Próxima visita', v: (x) => proxima(x) ? diaCorto(proxima(x)) : <span className="tenue">Sin fecha</span> },
              { t: 'Recordatorio anual', v: (x) => x.reminder_sent_at ? <span className="chico">Enviado el {diaCorto(x.reminder_sent_at)}</span> : <Sello k="EN_REVISION">Pendiente</Sello> },
            ]} />
          </div>
          {recuerda && <Confirmar titulo="Recordatorio anual" boton={`Avisar a ${sinAviso} ${sinAviso === 1 ? 'aliado' : 'aliados'}`} ok="Recordatorio anual enviado." cerrar={() => setRecuerda(false)}
            accion={async () => { const n = await db.rpc<number>('recordar_aliados'); r.recargar(); if (!n) { setRecuerda(false); throw new Error('Ya estaban todos avisados este año.') } }}><p>Reciben un aviso en la plataforma con la fecha de cierre de la convocatoria. Se envía una vez por año.</p></Confirmar>}
          {f && (
            <Dialogo titulo={f.id ? 'Editar aliado' : 'Agregar aliado'} cerrar={() => setF(null)}>
              <form className="pila" onSubmit={(ev) => { ev.preventDefault(); guardar() }}>
                <Campo etiqueta="Nombre de la institución">{(p) => <input {...p} required minLength={3} value={f.name} onChange={(ev) => setF({ ...f, name: ev.target.value })} />}</Campo>
                <div className="grilla" style={{ '--min': '150px', '--g': '10px' } as any}>
                  <Campo etiqueta="Tipo">{(p) => <select {...p} value={f.kind} onChange={(ev) => setF({ ...f, kind: ev.target.value })}>{Object.entries(TIPOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Campo>
                  <Campo etiqueta="Zona">{(p) => <input {...p} required value={f.zone} onChange={(ev) => setF({ ...f, zone: ev.target.value })} />}</Campo>
                </div>
                <Campo etiqueta="Correo de contacto">{(p) => <input {...p} type="email" required value={f.contact_email} onChange={(ev) => setF({ ...f, contact_email: ev.target.value })} />}</Campo>
                <fieldset className="campo"><legend className="titulo">Agenda de visitas</legend>
                  {f.visitas.length > 0 && <div className="chips">{f.visitas.map((d) => (
                    <span key={d} className="chip" style={d < hoyISO() ? { opacity: 0.65 } : undefined}>{diaCorto(d)}<button type="button" className="quitar" aria-label={'Quitar la visita del ' + dia(d)} onClick={() => setF({ ...f, visitas: f.visitas.filter((v) => v !== d) })}>×</button></span>))}</div>}
                  <div className="fila" style={{ '--g': '8px' } as any}><input type="date" aria-label="Fecha de la visita" value={fecha} onChange={(ev) => setFecha(ev.target.value)} style={{ flex: '1 1 150px' }} />
                    <button type="button" className="boton borde chico" disabled={!fecha || f.visitas.includes(fecha)} onClick={() => { setF({ ...f, visitas: [...f.visitas, fecha].sort() }); setFecha('') }}>Agregar fecha</button></div>
                </fieldset>
                <fieldset className="campo"><legend className="titulo">Resultados de años anteriores</legend>
                  {f.historia.map((h, i) => (
                    <div key={i} className="grilla" style={{ '--min': '80px', '--g': '8px' } as any}>
                      {([['anio', 'Año'], ['referidos', 'Referidos'], ['becados', 'Becados']] as const).map(([k, t]) => (
                        <input key={k} aria-label={t + ', fila ' + (i + 1)} placeholder={t} inputMode="numeric" value={h[k]} onChange={(ev) => setF({ ...f, historia: f.historia.map((y, n) => n === i ? { ...y, [k]: ev.target.value } : y) })} />))}
                    </div>))}
                  <div><button type="button" className="boton borde chico" onClick={() => setF({ ...f, historia: [...f.historia, { anio: '', referidos: '', becados: '' }] })}>Agregar un año</button></div>
                </fieldset>
                {f.id && <label className="opcion"><input type="checkbox" checked={f.active} onChange={(ev) => setF({ ...f, active: ev.target.checked })} />Aliado activo</label>}
                <button className="boton" disabled={ocupado}>Guardar</button>
              </form>
            </Dialogo>
          )}
        </>
      )
    }}</Carga>
  )
}

// ------------------------------------------------------------------ Indicadores de origen
const ORIGEN: [string, string][] = [['escuela', 'Por escuela'], ['zona', 'Por zona'], ['canal', 'Por canal de llegada']]
export function Indicadores() {
  const { db } = usarSesion()
  const r = usarDatos(() => db.rpc<any[]>('indicadores_origen'))
  const [dim, setDim] = useState('escuela')
  return (
    <Carga r={r}>{(todo) => {
      const filas = todo.filter((x) => x.dim === dim)
      const max = Math.max(1, ...filas.map((x) => x.personas))
      const nombre = (x: any) => (dim === 'canal' ? CANALES[x.clave] ?? x.clave : x.clave)
      return (
        <>
          <Encabezado titulo="De dónde vienen" bajada="Postulantes y becados según su origen.">
            <Exportar nombre="origen" titulo="Indicadores de origen" columnas={['Dimensión', 'Grupo', 'Personas', 'Postularon', 'Pre-aprobados', 'Becados']} filas={() => todo.map((x) => [x.dim, x.dim === 'canal' ? CANALES[x.clave] ?? x.clave : x.clave, x.personas, x.postulantes, x.preaprobados, x.becados])} />
          </Encabezado>
          <Pestanas opciones={ORIGEN as any} valor={dim} cambiar={setDim} />
          <div className="panel liso">
            <Tabla filas={filas} clave={(x) => x.clave} vacio={<Vacio titulo="Sin datos todavía" />} cols={[
              { t: dim === 'escuela' ? 'Escuela' : dim === 'zona' ? 'Zona' : 'Canal', v: (x) => <><b>{nombre(x)}</b><div style={{ marginTop: 6, maxWidth: 260 }}><Medidor valor={x.personas} meta={max} /></div></> },
              { t: 'Personas', v: (x) => x.personas, num: true }, { t: 'Postularon', v: (x) => x.postulantes, num: true },
              { t: 'Pre-aprobados', v: (x) => x.preaprobados, num: true }, { t: 'Becados', v: (x) => x.becados, num: true },
              { t: 'Becados sobre el total', v: (x) => Math.round((100 * x.becados) / x.personas) + ' %', num: true },
            ]} />
          </div>
        </>
      )
    }}</Carga>
  )
}
