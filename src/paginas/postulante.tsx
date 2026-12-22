import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import QRCode from 'qrcode'
import { AREAS, CANALES, dia, diaHora, DOCS, EMPLEOS, MOTIVOS, NACIONALIDADES, pesos, primerNombre, SECUNDARIO } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Campo, Carga, Datos, Dialogo, Documentos, Encabezado, Escala, Sello, SiNo, usarAccion, usarBorrador, usarDatos, Vacio } from '../ui'
import { Icono } from '../iconos'

type P = { d: any; recargar: () => void }
/** En qué paso del recorrido está cada estado y si el proceso se cortó ahí. */
const PASO: Record<string, [number, boolean]> = {
  POSTULACION_EN_CURSO: [0, false], RECHAZADO_PREFILTRO: [0, true], PRE_APROBADO: [1, false], CHARLA_RESERVADA: [2, false], BAJA_INASISTENCIA: [2, true],
  CHARLA_ASISTIDA: [3, false], SOCIOAMBIENTAL_PENDIENTE: [3, false], DICTAMEN_EN_DUDA: [3, false], DICTAMEN_NO_BECABLE: [3, true],
  DICTAMEN_BECABLE: [4, false], INGRESO_EN_EVALUACION: [4, false], NO_INGRESANTE: [4, true], ADMITIDO_BECADO: [5, false],
}
const habilitado = (d: any) => !!d && !['POSTULACION_EN_CURSO', 'RECHAZADO_PREFILTRO'].includes(d.application.status)
const CHECK: [string, string][] = [['inscripcion', 'Inscripción'], ['documentacion', 'Documentación personal'], ['titulo', 'Título o constancia del secundario'], ['carta', 'Carta de recomendación']]

export default function Postulante() {
  const { db } = usarSesion()
  const t = usarDatos(() => db.rpc<any>('mi_tablero'))
  return (
    <Carga r={t}>{(d) => (
      <Routes>
        <Route path="/" element={<Estado d={d} />} />
        <Route path="/postulacion" element={<Postulacion d={d} recargar={t.recargar} />} />
        <Route path="/documentos" element={<MisDocumentos d={d} recargar={t.recargar} />} />
        <Route path="/preparacion" element={<Preparacion d={d} recargar={t.recargar} />} />
        <Route path="/charla" element={<Charla d={d} recargar={t.recargar} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    )}</Carga>
  )
}

// ------------------------------------------------------------------ Mi estado
function Estado({ d }: { d: any }) {
  const { perfil } = usarSesion()
  const hola = `Hola, ${primerNombre(perfil!.full_name)}`
  if (!d)
    return (
      <>
        <Encabezado titulo={hola} />
        <section className="llamado" style={{ maxWidth: 680 }}>
          <span className="ficha-i"><Icono n="formulario" t={24} /></span>
          <div className="crece"><h2>Empezá tu postulación</h2><p>Unos 30 minutos. Podés hacerla en varias veces.</p></div>
          <Link className="boton" to="/postulacion">Empezar</Link>
        </section>
      </>
    )
  const a = d.application
  const [actual, corte] = PASO[a.status] ?? [0, false]
  const faltan = d.documents.filter((x: any) => x.status === 'PENDIENTE' || x.status === 'RECHAZADO')
  const aprobados = d.documents.filter((x: any) => x.status === 'APROBADO').length
  const motivo = a.rejection_reason ? MOTIVOS[a.rejection_reason] : ''
  const pasos: { t: string; c: string; i: string; ahora: React.ReactNode; hecho: React.ReactNode; accion?: [string, string][] }[] = [
    { t: 'Postulación y test de lectura', c: 'Postulación', i: 'formulario', ahora: 'Completá el formulario y el test. Podés hacerlo en varias veces.',
      hecho: `Enviada el ${dia(a.submitted_at)}.${d.test?.score != null ? ` Test de lectura: ${d.test.score} %.` : ''}`, accion: [['/postulacion', 'Seguir con mi postulación']] },
    { t: 'Documentos y reserva de charla', c: 'Documentos', i: 'carpeta', ahora: 'Superaste el pre-filtro. Subí tus documentos y reservá la charla.',
      hecho: `${aprobados} de ${d.documents.length} documentos aprobados.${faltan.length ? ` Te falta subir o corregir ${faltan.length}.` : ''}`, accion: [['/documentos', 'Subir documentos'], ['/charla', 'Reservar charla']] },
    { t: 'Charla informativa', c: 'Charla', i: 'calendario', ahora: d.session ? `Te esperamos el ${diaHora(d.session.starts_at)}. Lugar: ${d.session.place}. Llevá tu código QR.` : '',
      hecho: d.session?.checked_in_at ? `Asististe el ${dia(d.session.checked_in_at)}.` : 'Asistencia registrada.', accion: [['/charla', 'Ver mi código QR']] },
    { t: 'Visita socioambiental', c: 'Visita', i: 'casa',
      ahora: a.status === 'DICTAMEN_EN_DUDA' ? 'La Fundación está revisando tu caso y puede pedirte más información.'
        : d.socio?.visited ? 'Ya te visitamos. La Fundación está evaluando lo relevado.'
        : d.socio?.scheduled_for ? `Una dupla de voluntarios te visita el ${dia(d.socio.scheduled_for)}. Tené a mano los comprobantes de ingresos de tu casa.`
        : 'Estamos coordinando la visita a tu casa. Te avisamos la fecha por acá.',
      hecho: 'La evaluación fue favorable.' },
    { t: 'Ingreso a la universidad', c: 'Ingreso', i: 'becados',
      ahora: a.status === 'DICTAMEN_BECABLE' ? 'Tu evaluación fue favorable. En breve pasás a la etapa de ingreso.' : `Rendí el ingreso en ${d.convocation.university_name}. Las notas aparecen acá cuando la universidad las carga.`,
      hecho: 'Ingresaste y tenés tu beca.' },
  ]
  return (
    <>
      <Encabezado titulo={hola} bajada={<>{d.career_name} en {d.convocation.university_name}, ingreso {d.convocation.year}.</>}><Sello k={a.status} /></Encabezado>
      <div className="dos">
        <div className="pila">
          <ol className="etapas panel" aria-label="Tu recorrido">
            {pasos.map((p, i) => {
              const estado = i < actual ? 'hecho' : i > actual ? 'luego' : corte ? 'corte' : 'ahora'
              return <li key={p.t} data-e={estado} aria-current={estado === 'ahora' ? 'step' : undefined}><span className="ficha-i"><Icono n={estado === 'hecho' ? 'listo' : p.i} t={22} /></span><b>{p.c}</b></li>
            })}
          </ol>
          {corte && <p className="nota rojo"><b>Tu postulación no continúa.</b> {motivo} {['FUERA_RADIO_GEOGRAFICO', 'LECTOCOMPRENSION', 'ADEUDA_MATERIAS', 'INCOMPATIBILIDAD_CARRERA', 'NO_ASISTIO_CHARLA', 'NO_APROBO_INGRESO', 'SIN_CUPO'].includes(a.rejection_reason) && 'Guardamos tus datos para avisarte de la próxima convocatoria.'}</p>}
          {!corte && pasos[actual] && (
            <section className="panel pila ahora" style={{ '--g': '10px' } as any}>
              <span className="mini tenue">Paso {actual + 1} de 5</span>
              <h2>{pasos[actual].t}</h2>
              <p>{pasos[actual].ahora}</p>
              {pasos[actual].accion && <div className="fila" style={{ '--g': '8px' } as any}>{pasos[actual].accion!.map(([to, t], j) => <Link key={to} className={'boton ' + (j ? 'borde' : '')} to={to}>{t}</Link>)}</div>}
            </section>
          )}
          {actual > 0 && (
            <section className="panel pila" style={{ '--g': '12px' } as any}>
              <h2>Lo que ya hiciste</h2>
              <ul className="hechos">{pasos.slice(0, Math.min(actual, 5)).map((p) => <li key={p.t}><span className="ficha-i"><Icono n="listo" t={16} /></span><div><b>{p.t}</b><span>{p.hecho}</span></div></li>)}</ul>
            </section>
          )}
        </div>
        <div className="pila">
          {habilitado(d) && (
            <div className="panel pila" style={{ '--g': '10px' } as any}>
              <h2>Pendientes con la Fundación</h2>
              {faltan.length ? (
                <>
                  <ul className="chico pila" style={{ '--g': '4px' } as any}>{faltan.map((x: any) => <li key={x.id}>{DOCS[x.doc_type] ?? x.doc_type}{x.status === 'RECHAZADO' && <span className="tenue"> (para corregir)</span>}</li>)}</ul>
                  <div><Link className="boton borde chico" to="/documentos">Ir a documentos</Link></div>
                </>
              ) : <p className="chico tenue">No tenés documentación pendiente.</p>}
              {d.test?.workshop && !d.test.workshop_attended && <p className="nota">Te anotamos en el taller de lectura y escritura. Te avisamos la fecha por acá.</p>}
            </div>
          )}
          {d.university && (
            <div className="panel pila" style={{ '--g': '10px' } as any}>
              <h2>Pendientes con la universidad</h2>
              <Datos pares={[...CHECK.map(([k, t]) => [t, d.university.checklist?.[k] ? 'Recibido' : 'Falta'] as [string, string]),
                ['N.º de trámite', d.university.checklist?.tramite || 'Sin asignar']]} />
              {d.university.missing && <p className="nota ambar">{d.university.missing}</p>}
              {Object.keys(d.university.scores ?? {}).length > 0 && <>
                <h3>Notas del ingreso</h3>
                <Datos pares={[...Object.entries(d.university.scores).map(([m, n]) => [m, String(n)] as [string, string]), ['Condición', <Sello key="c" k={d.university.admission} />]]} />
              </>}
            </div>
          )}
          {d.whatsapp && (
            <div className="panel agua pila" style={{ '--g': '8px' } as any}>
              <h2>Grupo de WhatsApp</h2>
              <p className="chico">Avisos y consultas de tu convocatoria. No compartas el enlace.</p>
              <div><a className="boton chico" href={d.whatsapp} target="_blank" rel="noreferrer">Entrar al grupo</a></div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

// ------------------------------------------------------------------ Postulación
function Postulacion({ d, recargar }: P) {
  if (!d) return <Inicio recargar={recargar} />
  if (d.application.status !== 'POSTULACION_EN_CURSO') return <Enviada d={d} />
  return <Formulario d={d} recargar={recargar} />
}

function Inicio({ recargar }: { recargar: () => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const r = usarDatos(async () => ({
    conv: await db.rpc<any[]>('convocatorias_publicas'),
    carreras: await db.listar<any>('universities_careers', { eq: { active: true }, orden: 'career_name' }),
    aliados: await db.rpc<any[]>('aliados_publicos'),
  }))
  const [f, setF] = useState({ conv: '', carrera: '', canal: '', aliado: '' })
  return (
    <>
      <Encabezado titulo="Elegí dónde querés estudiar" bajada="Una universidad por año. Después de este paso no se cambia." />
      <Carga r={r}>{({ conv, carreras, aliados }) => {
        const c = conv.find((x) => x.id === f.conv)
        const lista = carreras.filter((k: any) => k.university_id === c?.university_id)
        const elegida = lista.find((k: any) => k.id === f.carrera)
        return (
          <form className="panel pila" style={{ maxWidth: 680 }} onSubmit={(ev) => {
            ev.preventDefault()
            hacer(async () => { await db.rpc('iniciar_postulacion', { p_convocation: f.conv, p_career: f.carrera, p_channel: f.canal, p_partner: f.canal === 'ALIADO' ? f.aliado : null }); recargar() })
          }}>
            <fieldset className="campo">
              <legend className="titulo">Universidad</legend>
              <div className="opciones">
                {conv.map((x) => (
                  <label key={x.id} className="opcion">
                    <input type="radio" name="conv" required checked={f.conv === x.id} disabled={x.places_left === 0} onChange={() => setF({ ...f, conv: x.id, carrera: '' })} />
                    <span><b>{x.university_name}</b><br /><span className="chico tenue">{x.places_left === 0 ? 'Ya completó sus lugares.' : `Cierra el ${dia(x.close_at)}. Quedan ${x.places_left} lugares.`}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Campo etiqueta="Carrera" ayuda={c ? undefined : 'Primero elegí la universidad.'}>{(p) => (
              <select {...p} required disabled={!c} value={f.carrera} onChange={(ev) => setF({ ...f, carrera: ev.target.value })}>
                <option value="">Elegí una carrera</option>
                {lista.map((k: any) => <option key={k.id} value={k.id}>{k.career_name}{k.is_compatible ? '' : ' (hoy sin beca)'}</option>)}
              </select>)}</Campo>
            {elegida && !elegida.is_compatible && <p className="nota ambar">Esta carrera hoy no tiene beca en el programa. Podés elegir otra. Si seguís con esta, tu postulación queda registrada para avisarte si se suma.</p>}
            <Campo etiqueta="¿Cómo te enteraste de la beca?">{(p) => (
              <select {...p} required value={f.canal} onChange={(ev) => setF({ ...f, canal: ev.target.value })}>
                <option value="">Elegí una opción</option>
                {Object.entries(CANALES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select>)}</Campo>
            {f.canal === 'ALIADO' && (
              <Campo etiqueta="¿Qué escuela o institución te lo contó?" ayuda="Si no está en la lista, volvé atrás y elegí “Otro”.">{(p) => (
                <select {...p} required value={f.aliado} onChange={(ev) => setF({ ...f, aliado: ev.target.value })}>
                  <option value="">Elegí una institución</option>
                  {aliados.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>)}</Campo>
            )}
            <div><button className="boton agua" disabled={ocupado}>Empezar la postulación</button></div>
          </form>
        )
      }}</Carga>
    </>
  )
}

const SECCIONES = ['Tus datos', 'Tus estudios', 'Tu hogar', 'Test de lectura', 'Enviar']
function Formulario({ d, recargar }: P) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const a = d.application
  const completo = [!!a.personal?.dni, a.education?.school != null, a.socio?.household_size != null, !!d.test?.taken_at]
  const [paso, setPaso] = useState(() => { const i = completo.indexOf(false); return i < 0 ? 4 : i })
  const b = usarBorrador('slb.postulacion.' + a.id, {
    dni: a.personal?.dni ?? '', cuil: a.personal?.cuil ?? '', phone: a.personal?.phone ?? '', birth_date: a.personal?.birth_date ?? '', nationality: a.personal?.nationality ?? '',
    address: a.personal?.address ?? '', locality_id: a.personal?.locality_id ?? '',
    school: a.education?.school ?? '', average: a.education?.average ?? '', sanctions: (a.education?.sanctions ?? null) as boolean | null, secondary_status: a.education?.secondary_status ?? '',
    household_size: a.socio?.household_size ?? '', income: a.socio?.income ?? '', expenses: a.socio?.expenses ?? '', employment: a.socio?.employment ?? '',
    members: (a.socio?.members ?? [{ relation: '', age: '', occupation: '', cuil: '' }]) as { relation: string; age: string; occupation: string; cuil: string }[],
  })
  const { v } = b
  const loc = usarDatos(() => db.listar<any>('localities', { orden: 'name' }))
  const zonas = useMemo(() => [...new Set((loc.datos ?? []).map((l) => l.zone))].sort(), [loc.datos])
  const texto = (k: keyof typeof v) => ({ value: v[k] as string, onChange: (ev: { target: { value: string } }) => b.cambiar({ [k]: ev.target.value } as any) })
  const guardar = (seccion: string, datos: object) => hacer(async () => { await db.rpc('guardar_postulacion', { p_seccion: seccion, p: datos }); recargar(); setPaso((p) => p + 1) }, 'Sección guardada.')
  const [declaro, setDeclaro] = useState(false)
  const miembro = (i: number, p: object) => b.cambiar({ members: v.members.map((m, j) => (j === i ? { ...m, ...p } : m)) })

  return (
    <>
      <Encabezado titulo="Tu postulación" bajada={<>{d.career_name} en {d.convocation.university_name}. Paso {paso + 1} de 5: {SECCIONES[paso].toLowerCase()}.</>} />
      <div className="pasos" aria-hidden="true">{SECCIONES.map((s, i) => <i key={s} className={i <= paso ? 'ya' : ''} />)}</div>
      <div className="pila" style={{ maxWidth: 720 }}>
        {b.hora && paso < 3 && <p className="mini tenue">Lo que escribís queda guardado en este dispositivo{b.hora !== 'antes' && ` (${b.hora})`}. Al tocar “Guardar y seguir” se guarda en tu cuenta.</p>}

        {paso === 0 && (
          <form className="panel pila" onSubmit={(ev) => { ev.preventDefault(); guardar('personal', { dni: v.dni, cuil: v.cuil, phone: v.phone, birth_date: v.birth_date, nationality: v.nationality, address: v.address, locality_id: v.locality_id }) }}>
            <h2>Tus datos</h2>
            <div className="grilla" style={{ '--min': '200px' } as any}>
              <Campo etiqueta="DNI" ayuda="Solo números.">{(p) => <input {...p} inputMode="numeric" required {...texto('dni')} />}</Campo>
              <Campo etiqueta="CUIL" ayuda="Los 11 números. Lo encontrás en Mi ANSES.">{(p) => <input {...p} inputMode="numeric" required {...texto('cuil')} />}</Campo>
              <Campo etiqueta="Fecha de nacimiento">{(p) => <input {...p} type="date" required {...texto('birth_date')} />}</Campo>
              <Campo etiqueta="Nacionalidad">{(p) => <select {...p} required {...texto('nationality')}><option value="">Elegí una opción</option>{Object.entries(NACIONALIDADES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Campo>
              <Campo etiqueta="Teléfono celular" ayuda="Con código de área.">{(p) => <input {...p} type="tel" autoComplete="tel" required {...texto('phone')} />}</Campo>
            </div>
            <Campo etiqueta="Domicilio" ayuda="Calle, número y, si corresponde, piso o manzana.">{(p) => <input {...p} autoComplete="street-address" required {...texto('address')} />}</Campo>
            <Campo etiqueta="Localidad o barrio" ayuda="La usamos para saber si podemos visitarte.">{(p) => (
              <select {...p} required {...texto('locality_id')}>
                <option value="">Elegí tu localidad</option>
                {zonas.map((z) => <optgroup key={z} label={z}>{loc.datos!.filter((l) => l.zone === z).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>)}
              </select>)}</Campo>
            <div><button className="boton" disabled={ocupado}>Guardar y seguir</button></div>
          </form>
        )}

        {paso === 1 && (
          <form className="panel pila" onSubmit={(ev) => { ev.preventDefault(); guardar('educacion', { school: v.school, average: String(v.average), sanctions: v.sanctions, secondary_status: v.secondary_status }) }}>
            <h2>Tus estudios</h2>
            <Campo etiqueta="Escuela secundaria">{(p) => <input {...p} required {...texto('school')} />}</Campo>
            <Campo etiqueta="Promedio general" ayuda="De 1 a 10, el que figura en tu último boletín. Después lo verificamos con el boletín que subas.">{(p) => <input {...p} inputMode="decimal" required style={{ maxWidth: 160 }} {...texto('average')} />}</Campo>
            <Campo etiqueta="¿Cómo está tu secundario?">{(p) => <select {...p} required {...texto('secondary_status')}><option value="">Elegí una opción</option>{Object.entries(SECUNDARIO).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Campo>
            <SiNo etiqueta="¿Tuviste sanciones disciplinarias en los últimos tres años del colegio?" valor={v.sanctions} cambiar={(x) => b.cambiar({ sanctions: x })} />
            <div className="fila"><button type="button" className="boton borde" onClick={() => setPaso(0)}>Volver</button><button className="boton" disabled={ocupado}>Guardar y seguir</button></div>
          </form>
        )}

        {paso === 2 && (
          <form className="panel pila" onSubmit={(ev) => { ev.preventDefault(); guardar('socioeconomico', { household_size: String(v.household_size), income: String(v.income), expenses: String(v.expenses), employment: v.employment, members: v.members.filter((m) => m.relation.trim()) }) }}>
            <h2>Tu hogar</h2>
            <p className="tenue chico">Estos datos son confidenciales: los ve solo el equipo de la Fundación y se verifican en la visita a tu casa.</p>
            <div className="grilla" style={{ '--min': '200px' } as any}>
              <Campo etiqueta="¿Cuántas personas viven en tu casa?" ayuda="Contándote a vos.">{(p) => <input {...p} inputMode="numeric" required {...texto('household_size')} />}</Campo>
              <Campo etiqueta="Ingresos del hogar por mes" ayuda="En pesos, sumando a todas las personas.">{(p) => <input {...p} inputMode="numeric" required {...texto('income')} />}</Campo>
              <Campo etiqueta="Gastos del hogar por mes" ayuda="Alquiler, comida, servicios, transporte.">{(p) => <input {...p} inputMode="numeric" required {...texto('expenses')} />}</Campo>
            </div>
            <Campo etiqueta="Trabajo de quien más aporta en tu casa">{(p) => <select {...p} required {...texto('employment')}><option value="">Elegí una opción</option>{Object.entries(EMPLEOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Campo>
            <fieldset className="campo">
              <legend className="titulo">Personas adultas que viven con vos</legend>
              <span className="ayuda">El CUIL es opcional, pero ayuda a que la evaluación sea más rápida.</span>
              <div className="pila" style={{ '--g': '10px', marginTop: 6 } as any}>
                {v.members.map((m, i) => (
                  <div key={i} className="integrante">
                    <Campo etiqueta="Vínculo">{(p) => <input {...p} placeholder="Madre, padre, tía…" value={m.relation} onChange={(ev) => miembro(i, { relation: ev.target.value })} />}</Campo>
                    <Campo etiqueta="Edad">{(p) => <input {...p} inputMode="numeric" value={m.age} onChange={(ev) => miembro(i, { age: ev.target.value })} />}</Campo>
                    <Campo etiqueta="Ocupación">{(p) => <input {...p} value={m.occupation} onChange={(ev) => miembro(i, { occupation: ev.target.value })} />}</Campo>
                    <Campo etiqueta="CUIL (opcional)">{(p) => <input {...p} inputMode="numeric" value={m.cuil} onChange={(ev) => miembro(i, { cuil: ev.target.value })} />}</Campo>
                    {v.members.length > 1 && <button type="button" className="enlace chico" style={{ justifySelf: 'start' }} onClick={() => b.cambiar({ members: v.members.filter((_, j) => j !== i) })}>Quitar</button>}
                  </div>
                ))}
                <div><button type="button" className="boton borde chico" onClick={() => b.cambiar({ members: [...v.members, { relation: '', age: '', occupation: '', cuil: '' }] })}>Agregar otra persona</button></div>
              </div>
            </fieldset>
            <div className="fila"><button type="button" className="boton borde" onClick={() => setPaso(1)}>Volver</button><button className="boton" disabled={ocupado}>Guardar y seguir</button></div>
          </form>
        )}

        {paso === 3 && <Test d={d} recargar={recargar} seguir={() => setPaso(4)} volver={() => setPaso(2)} />}

        {paso === 4 && (
          <form className="panel pila" onSubmit={(ev) => {
            ev.preventDefault()
            hacer(async () => { await db.rpc('enviar_postulacion', { p_declaro: declaro }); b.limpiar(); recargar() })
          }}>
            <h2>Revisá y enviá</h2>
            <ul className="pila" style={{ '--g': '8px' } as any}>
              {SECCIONES.slice(0, 4).map((s, i) => (
                <li key={s} className="fila entre"><span>{s}</span>{completo[i] ? <Sello k="APROBADO">Completo</Sello> : <button type="button" className="enlace" onClick={() => setPaso(i)}>Falta completar</button>}</li>
              ))}
            </ul>
            <label className="opcion"><input type="checkbox" checked={declaro} onChange={(ev) => setDeclaro(ev.target.checked)} />
              <span>Declaro que los datos que cargué son verdaderos. Entiendo que esta preinscripción tiene carácter de declaración jurada y que la Fundación los va a verificar.</span></label>
            <p className="chico tenue">Al enviar, el sistema revisa los requisitos de la convocatoria y te dice en el momento si seguís en el proceso. Después de enviar no se pueden cambiar los datos.</p>
            <div className="fila"><button type="button" className="boton borde" onClick={() => setPaso(2)}>Volver</button><button className="boton agua" disabled={ocupado || !declaro || completo.includes(false)}>Enviar postulación</button></div>
          </form>
        )}
      </div>
    </>
  )
}

function Test({ d, recargar, seguir, volver }: P & { seguir: () => void; volver: () => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const [t, setT] = useState<any>(null)
  const [resp, setResp] = useState<Record<string, number>>({})
  const [quedan, setQuedan] = useState(0)
  const fin = useRef(0)
  const enviado = useRef(false)
  const respRef = useRef(resp)
  respRef.current = resp
  const empezar = () => hacer(async () => { const x = await db.rpc<any>('iniciar_test'); fin.current = Date.now() + x.seconds_left * 1000; setQuedan(x.seconds_left); setT(x) })
  const enviar = () => { if (enviado.current) return; enviado.current = true; hacer(async () => { await db.rpc('enviar_test', { p_answers: respRef.current }); setT(null); recargar() }, 'Test enviado.') }
  // si ya lo había empezado, el reloj del servidor siguió corriendo: se retoma solo
  useEffect(() => { if (d.test && !d.test.taken_at) empezar() }, []) // eslint-disable-line
  useEffect(() => {
    if (!t) return
    const i = setInterval(() => { const s = Math.max(0, Math.round((fin.current - Date.now()) / 1000)); setQuedan(s); if (s === 0) enviar() }, 1000)
    return () => clearInterval(i)
  }, [t]) // eslint-disable-line
  const minutos = d.convocation.rules.test_minutos

  if (d.test?.taken_at)
    return (
      <div className="panel pila">
        <h2>Test de lectura</h2>
        <p>Ya rendiste el test. Respondiste bien el <b>{d.test.score} %</b> de las preguntas.</p>
        {d.test.workshop && <p className="nota">Con este resultado te vamos a invitar a un taller de lectura y escritura antes del ingreso.</p>}
        <div><button className="boton" onClick={seguir}>Seguir</button></div>
      </div>
    )
  if (!t)
    return (
      <div className="panel pila">
        <h2>Test de lectura</h2>
        <p>Vas a leer un texto corto y responder {`preguntas de opción múltiple`}. Tenés <b>{minutos} minutos</b> y <b>un solo intento</b>.</p>
        <ul className="requisitos chico">
          <li>El tiempo empieza cuando tocás el botón y sigue corriendo aunque cierres la página.</li>
          <li>Buscá un lugar tranquilo y revisá que tengas batería y conexión.</li>
          <li>Cuando se termina el tiempo, se envía lo que hayas respondido.</li>
        </ul>
        <div className="fila"><button type="button" className="boton borde" onClick={volver}>Volver</button><button className="boton agua" disabled={ocupado} onClick={empezar}>Empezar el test</button></div>
      </div>
    )
  const mm = String(Math.floor(quedan / 60)).padStart(2, '0'), ss = String(quedan % 60).padStart(2, '0')
  return (
    <form className="pila" onSubmit={(ev) => { ev.preventDefault(); enviar() }}>
      <div className={'pegado' + (quedan < 60 ? ' poco' : '')} role="timer" aria-live="off"><span>Te quedan</span><span className="cifra" style={{ fontSize: 'var(--t-l)' }}>{mm}:{ss}</span></div>
      <div className="panel lectura">{String(t.text).split(/\n\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>
      {t.questions.map((q: any, i: number) => (
        <fieldset key={q.id} className="panel pregunta">
          <legend>{i + 1}. {q.prompt}</legend>
          <div className="opciones">{q.options.map((o: string, j: number) => (
            <label key={j} className="opcion"><input type="radio" name={'q' + q.id} checked={resp[q.id] === j} onChange={() => setResp({ ...resp, [q.id]: j })} />{o}</label>))}</div>
        </fieldset>
      ))}
      <div className="fila entre"><span className="chico tenue">Respondiste {Object.keys(resp).length} de {t.questions.length}.</span><button className="boton agua" disabled={ocupado}>Enviar el test</button></div>
    </form>
  )
}

function Enviada({ d }: { d: any }) {
  const a = d.application
  const ok = a.status !== 'RECHAZADO_PREFILTRO'
  return (
    <>
      <Encabezado titulo="Tu postulación" bajada={<>Enviada el {dia(a.submitted_at)}. {d.career_name} en {d.convocation.university_name}.</>}><Sello k={a.status} /></Encabezado>
      <div className="pila" style={{ maxWidth: 720 }}>
        {a.status === 'PRE_APROBADO' && (
          <div className="panel agua pila" style={{ '--g': '10px' } as any}>
            <h2>Superaste el pre-filtro</h2>
            <p>Ahora subí tus documentos y reservá tu charla informativa, que es obligatoria para seguir.</p>
            <div className="fila"><Link className="boton" to="/documentos">Subir documentos</Link><Link className="boton borde" to="/charla">Reservar charla</Link></div>
          </div>
        )}
        {!ok && <div className="nota rojo"><b>Tu postulación no continúa.</b> {MOTIVOS[a.rejection_reason]} Si creés que cargaste un dato mal, escribinos y lo revisamos.</div>}
        <div className="panel pila">
          <h2>Lo que declaraste</h2>
          <Datos pares={[['DNI', a.personal?.dni], ['CUIL', a.personal?.cuil], ['Nacimiento', dia(a.personal?.birth_date)], ['Nacionalidad', NACIONALIDADES[a.personal?.nationality]], ['Domicilio', a.personal?.address],
            ['Escuela', a.education?.school], ['Promedio', a.education?.average], ['Secundario', SECUNDARIO[a.education?.secondary_status]],
            ['Personas en el hogar', a.socio?.household_size], ['Ingresos por mes', pesos(a.socio?.income)], ['Gastos por mes', pesos(a.socio?.expenses)],
            ['Test de lectura', d.test?.score != null ? d.test.score + ' %' : null]]} />
        </div>
      </div>
    </>
  )
}

// ------------------------------------------------------------------ Documentos
function MisDocumentos({ d, recargar }: P) {
  return (
    <>
      <Encabezado titulo="Documentos" bajada="Foto clara o PDF, de hasta 5 MB cada uno." />
      {habilitado(d)
        ? <div className="panel" style={{ maxWidth: 760 }}><Documentos docs={d.documents} alCambiar={recargar} /></div>
        : <div className="panel"><Vacio titulo="Todavía no hace falta">Los documentos se piden cuando superás el pre-filtro. Primero completá y enviá tu postulación.</Vacio></div>}
    </>
  )
}

// ------------------------------------------------------------------ Preparación
const VOCACIONAL: [string, string][] = [
  ['TECNOLOGIA_1', 'Me gusta entender cómo funcionan los programas y los aparatos.'], ['SALUD_1', 'Me interesa cuidar la salud de otras personas.'],
  ['SOCIALES_1', 'Me gusta escuchar a la gente y ayudar a resolver conflictos.'], ['GESTION_1', 'Me gusta organizar, planificar y manejar números.'],
  ['TECNOLOGIA_2', 'Disfruto resolver problemas de lógica o de matemática.'], ['SALUD_2', 'Me atraen la biología y el cuerpo humano.'],
  ['SOCIALES_2', 'Me interesa cómo funcionan las leyes y la sociedad.'], ['GESTION_2', 'Me imagino llevando adelante un negocio o un proyecto.'],
]
function Preparacion({ d, recargar }: P) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const mat = usarDatos(() => db.listar<any>('preparation_materials', { orden: 'subject' }))
  const [sim, setSim] = useState<{ m: any; preguntas: any[]; resp: Record<string, number>; res?: any } | null>(null)
  const [voc, setVoc] = useState<Record<string, number> | null>(null)
  if (!habilitado(d))
    return <><Encabezado titulo="Preparación" /><div className="panel"><Vacio titulo="Se habilita al superar el pre-filtro">Acá vas a encontrar material de estudio, simulacros del ingreso y un test de orientación vocacional.</Vacio></div></>
  const abrir = (m: any) => hacer(async () => setSim({ m, preguntas: await db.rpc('preguntas_simulacro', { p_material: m.id }), resp: {} }))
  return (
    <>
      <Encabezado titulo="Preparación" bajada={`Para el ingreso a ${d.convocation.university_name}. Los simulacros son solo para practicar.`} />
      <div className="dos">
        <Carga r={mat}>{(lista) => (
          <div className="pila">
            {lista.filter((m) => !m.university_id || m.university_id === d.convocation.university_id).map((m) => {
              const mejores = d.mocks.filter((x: any) => x.material_id === m.id).map((x: any) => x.score)
              return (
                <article key={m.id} className="panel pila" style={{ '--g': '10px' } as any}>
                  <div><span className="chico tenue">{m.subject}</span><h2>{m.title}</h2></div>
                  <p style={{ whiteSpace: 'pre-line', maxWidth: '68ch' }}>{m.body}</p>
                  {m.mock_minutes && <div className="fila"><button className="boton borde chico" disabled={ocupado} onClick={() => abrir(m)}>Hacer el simulacro</button>
                    {mejores.length > 0 && <span className="chico tenue">Tu mejor resultado: {Math.max(...mejores)} % en {mejores.length} {mejores.length === 1 ? 'intento' : 'intentos'}.</span>}</div>}
                </article>
              )
            })}
          </div>
        )}</Carga>
        <div className="panel pila">
          <h2>Orientación vocacional</h2>
          {d.vocational
            ? <p>Tu área más afín es <b>{AREAS[d.vocational.top_area] ?? d.vocational.top_area}</b>. Es una orientación para conversar con tu familia y tu escuela, no una regla.</p>
            : <p className="tenue chico">Ocho afirmaciones para pensar qué área te atrae más. No influye en tu postulación.</p>}
          <div><button className="boton borde chico" onClick={() => setVoc({})}>{d.vocational ? 'Volver a hacerlo' : 'Hacer el test'}</button></div>
        </div>
      </div>

      {sim && (
        <Dialogo titulo={'Simulacro: ' + sim.m.title} cerrar={() => setSim(null)} ancho>
          <form className="pila" onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { const res = await db.rpc('enviar_simulacro', { p_material: sim.m.id, p_answers: sim.resp }); setSim({ ...sim, res }); recargar() }) }}>
            {sim.res && <p className={'nota ' + (sim.res.score >= 60 ? 'verde' : 'ambar')}>Respondiste bien el <b>{sim.res.score} %</b>. Abajo ves la respuesta correcta de cada pregunta.</p>}
            {sim.preguntas.map((q: any, i: number) => (
              <fieldset key={q.id} className="pregunta" disabled={!!sim.res}>
                <legend>{i + 1}. {q.prompt}</legend>
                <div className="opciones">{q.options.map((o: string, j: number) => (
                  <label key={j} className="opcion"><input type="radio" name={'s' + q.id} checked={sim.resp[q.id] === j} onChange={() => setSim({ ...sim, resp: { ...sim.resp, [q.id]: j } })} />
                    <span>{o}{sim.res && sim.res.correct[q.id] === j && <b style={{ color: 'var(--verde)' }}> (correcta)</b>}</span></label>))}</div>
              </fieldset>
            ))}
            {!sim.res && <div><button className="boton agua" disabled={ocupado}>Corregir</button></div>}
          </form>
        </Dialogo>
      )}
      {voc && (
        <Dialogo titulo="Orientación vocacional" cerrar={() => setVoc(null)}>
          <form className="pila" onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { await db.rpc('guardar_vocacional', { p_answers: voc }); setVoc(null); recargar() }, 'Resultado guardado.') }}>
            {VOCACIONAL.map(([k, t]) => <Escala key={k} etiqueta={t} valor={voc[k] ?? null} cambiar={(n) => setVoc({ ...voc, [k]: n })} bajo="Nada" alto="Mucho" />)}
            <button className="boton agua" disabled={ocupado || Object.keys(voc).length < VOCACIONAL.length}>Ver mi resultado</button>
          </form>
        </Dialogo>
      )}
    </>
  )
}

// ------------------------------------------------------------------ Charla
function Charla({ d, recargar }: P) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const estado = d?.application.status
  const reservable = estado === 'PRE_APROBADO' || estado === 'CHARLA_RESERVADA'
  const turnos = usarDatos(() => (reservable ? db.rpc<any[]>('charlas_disponibles') : Promise.resolve([])), [estado, d?.session?.id])
  const [qr, setQr] = useState('')
  useEffect(() => { if (d?.session?.qr_token) QRCode.toDataURL(d.session.qr_token, { width: 260, margin: 0, color: { dark: '#25305b' } }).then(setQr) }, [d?.session?.qr_token])
  if (!habilitado(d))
    return <><Encabezado titulo="Charla informativa" /><div className="panel"><Vacio titulo="Se habilita al superar el pre-filtro">La charla es obligatoria para seguir en el proceso. Vas a poder reservar tu turno apenas envíes la postulación y quedes pre-aprobado.</Vacio></div></>
  const s = d.session
  return (
    <>
      <Encabezado titulo="Charla informativa" bajada="Es obligatoria. Quien no asiste queda fuera del proceso." />
      <div className="dos">
        <div className="pila">
          {s && (
            <div className="panel pila">
              <h2>{s.attended ? 'Asististe a la charla' : 'Tu reserva'}</h2>
              <Datos pares={[['Cuándo', diaHora(s.starts_at)], ['Dónde', s.place], ...(s.attended ? [['Acreditación', dia(s.checked_in_at)] as [string, string]] : [])]} />
              {!s.attended && estado === 'CHARLA_RESERVADA' && (
                <div className="pila" style={{ '--g': '10px', alignItems: 'center', textAlign: 'center' } as any}>
                  {qr && <div className="qr"><img src={qr} width={220} height={220} alt="Código QR de tu reserva" /></div>}
                  <p className="chico">Mostrá este código en la entrada. Si no podés escanearlo, decí este número:<br /><b className="cifra" style={{ fontSize: 'var(--t-l)', letterSpacing: '0.04em' }}>{s.qr_token.slice(0, 8).toUpperCase()}</b></p>
                </div>
              )}
              {estado === 'BAJA_INASISTENCIA' && <p className="nota rojo">No registramos tu asistencia, así que tu postulación quedó dada de baja. Guardamos tus datos para la próxima convocatoria.</p>}
            </div>
          )}
          {reservable && (
            <div className="panel pila">
              <h2>{s ? 'Cambiar de turno' : 'Elegí un turno'}</h2>
              <Carga r={turnos}>{(lista) => lista.length ? (
                <ul className="pila" style={{ '--g': '10px' } as any}>
                  {lista.map((t) => (
                    <li key={t.id} className="fila entre" style={{ paddingBottom: 10, borderBottom: '1px solid var(--linea-suave)' }}>
                      <div><b>{diaHora(t.starts_at)}</b><br /><span className="chico tenue">{t.place}. {t.free > 0 ? `Quedan ${t.free} lugares.` : 'Sin lugares.'}</span></div>
                      {s?.id === t.id ? <Sello k="APROBADO">Tu turno</Sello>
                        : <button className="boton chico" disabled={ocupado || t.free <= 0} onClick={() => hacer(async () => { await db.rpc('reservar_charla', { p_session: t.id }); recargar() }, 'Turno reservado.')}>{s ? 'Cambiar a este' : 'Reservar'}</button>}
                    </li>
                  ))}
                </ul>
              ) : <Vacio titulo="No hay turnos abiertos">Cuando la Fundación publique nuevas fechas las vas a ver acá.</Vacio>}</Carga>
            </div>
          )}
        </div>
        <div className="panel pila" style={{ '--g': '8px' } as any}>
          <h2>Qué llevar</h2>
          <ul className="requisitos chico"><li>Tu DNI.</li><li>El código QR de esta pantalla, en el celular o impreso.</li><li>Tus dudas: hay tiempo para preguntas sobre la beca y el ingreso.</li></ul>
        </div>
      </div>
    </>
  )
}
