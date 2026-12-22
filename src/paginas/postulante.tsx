import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import QRCode from 'qrcode'
import { AREAS, CANALES, cuilValido, dia, diaHora, DOCS, EMPLEOS, fueraDe, leerMonto, montoMal, MOTIVOS_PERSONA, NACIONALIDADES, nota, pesos, primerNombre, QUE_HACER, SECUNDARIO } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Campo, Carga, Confirmar, Datos, Dialogo, Documentos, Encabezado, Escala, Form, Grupo, Monto, Sello, SiNo, usarAccion, usarBorrador, usarDatos, Vacio } from '../ui'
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
  const pasos: { t: string; c: string; i: string; ahora: React.ReactNode; hecho: React.ReactNode; accion?: [string, string][] }[] = [
    { t: 'Postulación y test de lectura', c: 'Postulación', i: 'formulario', ahora: 'Completá el formulario y el test. Podés hacerlo en varias veces.',
      hecho: `Enviada el ${dia(a.submitted_at)}.${d.test?.score != null ? ` Test de lectura: ${d.test.score} %.` : ''}`, accion: [['/postulacion', 'Seguir con mi postulación']] },
    { t: 'Documentos y reserva de charla', c: 'Documentos', i: 'carpeta', ahora: '¡Pasaste la primera etapa! Subí tus documentos y reservá la charla.',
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
          {corte && <p className="nota rojo"><b>Tu postulación no continúa.</b> {MOTIVOS_PERSONA[a.rejection_reason]} {QUE_HACER(a.rejection_reason)}</p>}
          {!corte && pasos[actual] && (
            <section className="panel pila ahora" style={{ '--g': '10px' } as any}>
              <span className="mini tenue">Paso {actual + 1} de 5</span>
              <h2>{pasos[actual].t}</h2>
              <p>{pasos[actual].ahora}</p>
              {pasos[actual].accion && <div className="fila" style={{ '--g': '8px' } as any}>{pasos[actual].accion!.map(([to, t], j) => <Link key={to} className={'boton ' + (j ? 'borde' : '')} to={to}>{t}</Link>)}</div>}
            </section>
          )}
          {actual > 0 && (
            <details className="panel mas">
              <summary>Lo que ya hiciste</summary>
              <ul className="hechos">{pasos.slice(0, Math.min(actual, 5)).map((p) => <li key={p.t}><span className="ficha-i"><Icono n="listo" t={16} /></span><div><b>{p.t}</b><span>{p.hecho}</span></div></li>)}</ul>
            </details>
          )}
        </div>
        <div className="pila">
          {habilitado(d) && !corte && (faltan.length > 0 || (d.test?.workshop && !d.test.workshop_attended)) && (
            <div className="panel pila" style={{ '--g': '10px' } as any}>
              <h2>Te falta</h2>
              {faltan.length > 0 && (
                <>
                  <ul className="chico pila" style={{ '--g': '4px' } as any}>{faltan.map((x: any) => <li key={x.id}>{DOCS[x.doc_type] ?? x.doc_type}{x.status === 'RECHAZADO' && <span className="tenue"> (para corregir)</span>}</li>)}</ul>
                  <div><Link className="boton borde chico" to="/documentos">Ir a documentos</Link></div>
                </>
              )}
              {d.test?.workshop && !d.test.workshop_attended && <p className="nota">Te anotamos en el taller de lectura y escritura. Te avisamos la fecha por acá.</p>}
            </div>
          )}
          {d.university && (
            <div className="panel pila" style={{ '--g': '10px' } as any}>
              <h2>En la universidad</h2>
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
          <Form className="panel pila" style={{ maxWidth: 680 }}
            enviar={async () => { await db.rpc('iniciar_postulacion', { p_convocation: f.conv, p_career: f.carrera, p_channel: f.canal, p_partner: f.canal === 'ALIADO' ? f.aliado : null }); recargar() }}>{(ocupado) => <>
            <Grupo etiqueta="Universidad" n="conv">
              <div className="opciones">
                {conv.map((x) => (
                  <label key={x.id} className="opcion">
                    <input type="radio" name="conv" required checked={f.conv === x.id} disabled={x.places_left === 0} onChange={() => setF({ ...f, conv: x.id, carrera: '' })} />
                    <span><b>{x.university_name}</b><br /><span className="chico tenue">{x.places_left === 0 ? 'Ya completó sus lugares.' : `Cierra el ${dia(x.close_at)}. Quedan ${x.places_left} lugares.`}</span></span>
                  </label>
                ))}
              </div>
            </Grupo>
            <Campo etiqueta="Carrera" ayuda={c ? undefined : 'Primero elegí la universidad.'}>{(p) => (
              <select {...p} required disabled={!c} value={f.carrera} onChange={(ev) => setF({ ...f, carrera: ev.target.value })}>
                <option value="">Elegí una carrera</option>
                {lista.map((k: any) => <option key={k.id} value={k.id}>{k.career_name}{k.is_compatible ? '' : ' (hoy sin beca)'}</option>)}
              </select>)}</Campo>
            {elegida && !elegida.is_compatible && <p className="nota ambar">Esta carrera hoy no tiene beca. Si seguís, te avisamos si se suma.</p>}
            <Campo etiqueta="¿Cómo te enteraste de la beca?">{(p) => (
              <select {...p} required value={f.canal} onChange={(ev) => setF({ ...f, canal: ev.target.value })}>
                <option value="">Elegí una opción</option>
                {Object.entries(CANALES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select>)}</Campo>
            {f.canal === 'ALIADO' && (
              <Campo etiqueta="¿Qué escuela o institución te lo contó?" ayuda="Si no está en la lista, elegí “Otro” arriba.">{(p) => (
                <select {...p} required value={f.aliado} onChange={(ev) => setF({ ...f, aliado: ev.target.value })}>
                  <option value="">Elegí una institución</option>
                  {aliados.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>)}</Campo>
            )}
            <div><button className="boton agua" disabled={ocupado}>Empezar la postulación</button></div>
          </>}</Form>
        )
      }}</Carga>
    </>
  )
}

const SECCIONES = ['Tus datos', 'Tus estudios', 'Tu hogar', 'Test de lectura', 'Enviar']
function Formulario({ d, recargar }: P) {
  const { db } = usarSesion()
  const a = d.application
  const completo = [!!a.personal?.dni, a.education?.school != null, a.socio?.household_size != null, !!d.test?.taken_at]
  const [paso, setPaso] = useState(() => { const i = completo.indexOf(false); return i < 0 ? 4 : i })
  const b = usarBorrador('slb.postulacion.' + a.id, {
    dni: a.personal?.dni ?? '', cuil: a.personal?.cuil ?? '', phone: a.personal?.phone ?? '', birth_date: a.personal?.birth_date ?? '', nationality: a.personal?.nationality ?? '',
    address: a.personal?.address ?? '', locality_id: a.personal?.locality_id ?? '',
    school: a.education?.school ?? '', average: a.education?.average ?? '', sanctions: (a.education?.sanctions ?? null) as boolean | null, secondary_status: a.education?.secondary_status ?? '',
    household_size: a.socio?.household_size ?? '', income: a.socio?.income ?? '', expenses: a.socio?.expenses ?? '', employment: a.socio?.employment ?? '',
    members: (a.socio?.members ?? []) as { relation: string; age: string; occupation: string; cuil: string }[],
  })
  const { v } = b
  const loc = usarDatos(() => db.listar<any>('localities', { orden: 'name' }))
  const zonas = useMemo(() => [...new Set((loc.datos ?? []).map((l) => l.zone))].sort(), [loc.datos])
  const texto = (k: keyof typeof v) => ({ value: v[k] as string, onChange: (ev: { target: { value: string } }) => b.cambiar({ [k]: ev.target.value } as any) })
  const guardar = async (seccion: string, datos: object) => { await db.rpc('guardar_postulacion', { p_seccion: seccion, p: datos }); recargar(); setPaso((p) => p + 1) }
  const titulo = useRef<HTMLHeadingElement>(null), primera = useRef(true)
  useEffect(() => { if (primera.current) { primera.current = false; return } window.scrollTo(0, 0); titulo.current?.focus({ preventScroll: true }) }, [paso])
  const [declaro, setDeclaro] = useState(false)
  const miembro = (i: number, p: object) => b.cambiar({ members: v.members.map((m, j) => (j === i ? { ...m, ...p } : m)) })

  return (
    <>
      <Encabezado titulo="Tu postulación" bajada={<>{d.career_name} en {d.convocation.university_name}.</>} />
      <h2 ref={titulo} tabIndex={-1} className="paso-n"><span>Paso {paso + 1} de 5:</span> {SECCIONES[paso]}</h2>
      <div className="pasos" aria-hidden="true">{SECCIONES.map((s, i) => <i key={s} className={i <= paso ? 'ya' : ''} />)}</div>
      <div className="pila" style={{ maxWidth: 720 }}>
        {b.hora && paso < 3 && <p className="mini tenue">Se guarda mientras escribís.</p>}

        {paso === 0 && (
          <Form key="personal" className="panel pila" ok="Sección guardada."
            enviar={() => guardar('personal', { dni: v.dni, cuil: v.cuil, phone: v.phone, birth_date: v.birth_date, nationality: v.nationality, address: v.address, locality_id: v.locality_id })}
            revisar={() => {
              const dni = v.dni.replace(/\D/g, ''), cuil = v.cuil.replace(/\D/g, '')
              return {
                dni: /^\d{7,8}$/.test(dni) ? '' : 'El DNI tiene 7 u 8 números.',
                cuil: !cuilValido(cuil) ? 'Revisá el CUIL: son 11 números.' : cuil.slice(2, 10).replace(/^0+/, '') !== dni.replace(/^0+/, '') ? 'Ese CUIL no corresponde al DNI que pusiste.' : '',
                phone: v.phone.replace(/\D/g, '').length < 8 ? 'Escribilo con código de área, por ejemplo 11 5555 0199.' : '',
                address: v.address.trim().length < 4 ? 'Escribí la calle y el número.' : '',
              }
            }}
            ubicar={[[/^El CUIL/, 'cuil'], [/DNI/, 'dni'], [/nacimiento/, 'birth_date'], [/nacionalidad/, 'nationality'], [/localidad/, 'locality_id']]}>{(ocupado) => <>
            <div className="grilla" style={{ '--min': '200px' } as any}>
              <Campo etiqueta="DNI" n="dni" ayuda="Solo números.">{(p) => <input {...p} inputMode="numeric" required {...texto('dni')} />}</Campo>
              <Campo etiqueta="CUIL" n="cuil" ayuda="Son 11 números. Está en Mi ANSES.">{(p) => <input {...p} inputMode="numeric" required {...texto('cuil')} />}</Campo>
              <Campo etiqueta="Fecha de nacimiento" n="birth_date">{(p) => <input {...p} type="date" required {...texto('birth_date')} />}</Campo>
              <Campo etiqueta="Nacionalidad" n="nationality">{(p) => <select {...p} required {...texto('nationality')}><option value="">Elegí una opción</option>{Object.entries(NACIONALIDADES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Campo>
              <Campo etiqueta="Teléfono celular" n="phone" ayuda="Con código de área.">{(p) => <input {...p} type="tel" autoComplete="tel" required {...texto('phone')} />}</Campo>
            </div>
            <Campo etiqueta="Domicilio" n="address" ayuda="Calle, número y piso.">{(p) => <input {...p} autoComplete="street-address" required {...texto('address')} />}</Campo>
            <Campo etiqueta="Localidad o barrio" n="locality_id" ayuda="Para saber si podemos visitarte.">{(p) => (
              <select {...p} required {...texto('locality_id')}>
                <option value="">Elegí tu localidad</option>
                {zonas.map((z) => <optgroup key={z} label={z}>{loc.datos!.filter((l) => l.zone === z).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>)}
              </select>)}</Campo>
            <div><button className="boton" disabled={ocupado}>Guardar y seguir</button></div>
          </>}</Form>
        )}

        {paso === 1 && (
          <Form key="educacion" className="panel pila" ok="Sección guardada."
            enviar={() => guardar('educacion', { school: v.school, average: String(v.average), sanctions: v.sanctions, secondary_status: v.secondary_status })}
            revisar={() => ({ school: v.school.trim().length < 3 ? 'Escribí el nombre de tu escuela.' : '', average: fueraDe(v.average, 1, 10) })}>{(ocupado) => <>
            <Campo etiqueta="Escuela secundaria" n="school">{(p) => <input {...p} required {...texto('school')} />}</Campo>
            <Campo etiqueta="Promedio general" n="average" ayuda="El de tu último boletín, de 1 a 10.">{(p) => <input {...p} inputMode="decimal" required style={{ maxWidth: 160 }} {...texto('average')} />}</Campo>
            <Campo etiqueta="¿Cómo está tu secundario?" n="secondary_status">{(p) => <select {...p} required {...texto('secondary_status')}><option value="">Elegí una opción</option>{Object.entries(SECUNDARIO).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Campo>
            <SiNo n="sanctions" etiqueta="¿Tuviste sanciones disciplinarias en los últimos tres años del colegio?" valor={v.sanctions} cambiar={(x) => b.cambiar({ sanctions: x })} />
            <div className="fila"><button type="button" className="boton borde" onClick={() => setPaso(0)}>Volver</button><button className="boton" disabled={ocupado}>Guardar y seguir</button></div>
          </>}</Form>
        )}

        {paso === 2 && (
          <Form key="socioeconomico" className="panel pila" ok="Sección guardada."
            enviar={() => guardar('socioeconomico', { household_size: String(v.household_size), income: String(v.income), expenses: String(v.expenses), employment: v.employment, members: v.members })}
            revisar={() => ({ household_size: fueraDe(v.household_size, 1, 30), income: montoMal(v.income), expenses: montoMal(v.expenses),
              ...Object.fromEntries(v.members.map((m, i) => ['cuil_' + i, m.cuil.trim() && !cuilValido(m.cuil) ? 'Revisá el CUIL: son 11 números.' : ''])) })}>{(ocupado) => <>
            <p className="tenue chico">Es confidencial: lo ve solo la Fundación.</p>
            <div className="grilla" style={{ '--min': '200px' } as any}>
              <Campo etiqueta="¿Cuántas personas viven en tu casa?" n="household_size" ayuda="Contándote a vos.">{(p) => <input {...p} inputMode="numeric" required {...texto('household_size')} />}</Campo>
              <Monto etiqueta="Ingresos del hogar por mes" n="income" ayuda="En pesos, sumando a todas las personas." valor={v.income} cambiar={(t) => b.cambiar({ income: t })} />
              <Monto etiqueta="Gastos del hogar por mes" n="expenses" ayuda="Alquiler, comida, servicios, transporte." valor={v.expenses} cambiar={(t) => b.cambiar({ expenses: t })} />
            </div>
            <Campo etiqueta="Trabajo de quien más aporta en tu casa" n="employment">{(p) => <select {...p} required {...texto('employment')}><option value="">Elegí una opción</option>{Object.entries(EMPLEOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Campo>
            <fieldset className="campo">
              <legend className="titulo">Personas adultas que viven con vos</legend>
              <span className="ayuda">Con el CUIL, la evaluación es más rápida.</span>
              <div className="pila" style={{ '--g': '10px', marginTop: 6 } as any}>
                {v.members.map((m, i) => (
                  <div key={i} className="integrante">
                    <Campo etiqueta="Vínculo" n={'vinculo_' + i}>{(p) => <input {...p} required placeholder="Madre, padre, tía…" value={m.relation} onChange={(ev) => miembro(i, { relation: ev.target.value })} />}</Campo>
                    <Campo etiqueta="Edad (opcional)">{(p) => <input {...p} inputMode="numeric" value={m.age} onChange={(ev) => miembro(i, { age: ev.target.value })} />}</Campo>
                    <Campo etiqueta="Ocupación (opcional)">{(p) => <input {...p} value={m.occupation} onChange={(ev) => miembro(i, { occupation: ev.target.value })} />}</Campo>
                    <Campo etiqueta="CUIL (opcional)" n={'cuil_' + i}>{(p) => <input {...p} inputMode="numeric" value={m.cuil} onChange={(ev) => miembro(i, { cuil: ev.target.value })} />}</Campo>
                    <button type="button" className="enlace chico" style={{ justifySelf: 'start' }} aria-label={'Quitar a ' + (m.relation || 'esta persona')} onClick={() => b.cambiar({ members: v.members.filter((_, j) => j !== i) })}>Quitar</button>
                  </div>
                ))}
                <div><button type="button" className="boton borde chico" onClick={() => b.cambiar({ members: [...v.members, { relation: '', age: '', occupation: '', cuil: '' }] })}>{v.members.length ? 'Agregar otra persona' : 'Agregar persona'}</button></div>
              </div>
            </fieldset>
            <div className="fila"><button type="button" className="boton borde" onClick={() => setPaso(1)}>Volver</button><button className="boton" disabled={ocupado}>Guardar y seguir</button></div>
          </>}</Form>
        )}

        {paso === 3 && <Test d={d} recargar={recargar} seguir={() => setPaso(4)} volver={() => setPaso(2)} />}

        {paso === 4 && (
          <Form key="enviar" className="panel pila" enviar={async () => {
            const falta = SECCIONES.filter((_, i) => completo[i] === false)
            if (falta.length) throw new Error('Antes de enviar completá: ' + falta.join(', ') + '.')
            await db.rpc('enviar_postulacion', { p_declaro: declaro }); b.limpiar(); recargar()
          }}>{(ocupado) => <>
            <ul className="pila" style={{ '--g': '8px' } as any}>
              {SECCIONES.slice(0, 4).map((s, i) => (
                <li key={s} className="fila entre"><span>{s}</span>{completo[i] ? <Sello k="APROBADO">Completo</Sello> : <button type="button" className="enlace" onClick={() => setPaso(i)}>Falta completar</button>}</li>
              ))}
            </ul>
            <Grupo etiqueta="Declaración jurada" n="declaro">
              <label className="opcion"><input type="checkbox" name="declaro" required checked={declaro} onChange={(ev) => setDeclaro(ev.target.checked)} />
                <span>Declaro que los datos que cargué son verdaderos. La Fundación los va a verificar.</span></label>
            </Grupo>
            <p className="chico tenue">Te decimos en el momento si seguís en el proceso. Después de enviar no se pueden cambiar los datos.</p>
            <div className="fila"><button type="button" className="boton borde" onClick={() => setPaso(2)}>Volver</button><button className="boton agua" disabled={ocupado}>Enviar postulación</button></div>
          </>}</Form>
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
  const [confirma, setConfirma] = useState(false)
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
        <p>Ya rendiste el test. Respondiste bien el <b>{d.test.score} %</b> de las preguntas.</p>
        {d.test.workshop && <p className="nota">Te vamos a invitar a un taller de lectura y escritura antes del ingreso.</p>}
        <div><button className="boton" onClick={seguir}>Seguir</button></div>
      </div>
    )
  if (!t)
    return (
      <div className="panel pila">
        <p>Leés un texto corto y respondés preguntas. Tenés <b>{minutos} minutos</b> y <b>un solo intento</b>.</p>
        <ul className="vinetas chico">
          <li>Buscá un lugar tranquilo, con batería y conexión.</li>
          <li>El tiempo sigue aunque cierres la página.</li>
          <li>Al terminar el tiempo, se envía lo que respondiste.</li>
        </ul>
        <div className="fila"><button type="button" className="boton borde" onClick={volver}>Volver</button><button className="boton agua" disabled={ocupado} onClick={empezar}>Empezar el test</button></div>
      </div>
    )
  const mm = String(Math.floor(quedan / 60)).padStart(2, '0'), ss = String(quedan % 60).padStart(2, '0')
  const faltan = t.questions.length - Object.keys(resp).length
  return (
    <form className="pila" onSubmit={(ev) => { ev.preventDefault(); if (faltan) setConfirma(true); else enviar() }}>
      <p className="sr" role="status">{quedan <= 60 ? 'Queda 1 minuto.' : quedan <= 300 ? 'Quedan 5 minutos.' : ''}</p>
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
      {confirma && <Confirmar titulo={faltan === 1 ? 'Te falta 1 pregunta' : `Te faltan ${faltan} preguntas`} boton="Enviar igual" cerrar={() => setConfirma(false)} accion={async () => enviar()}>
        <p>Las que no respondas cuentan como incorrectas. Hay un solo intento.</p></Confirmar>}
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
            <h2>¡Pasaste la primera etapa!</h2>
            <p>Ahora subí tus documentos y reservá la charla, que es obligatoria.</p>
            <div className="fila"><Link className="boton" to="/documentos">Subir documentos</Link><Link className="boton borde" to="/charla">Reservar charla</Link></div>
          </div>
        )}
        {!ok && <div className="nota rojo"><b>Tu postulación no continúa.</b> {MOTIVOS_PERSONA[a.rejection_reason]} {QUE_HACER(a.rejection_reason)}</div>}
        <div className="panel pila">
          <h2>Lo que declaraste</h2>
          <Datos pares={[['DNI', a.personal?.dni], ['CUIL', a.personal?.cuil], ['Nacimiento', dia(a.personal?.birth_date)], ['Nacionalidad', NACIONALIDADES[a.personal?.nationality]], ['Domicilio', a.personal?.address],
            ['Escuela', a.education?.school], ['Promedio', a.education?.average && nota(leerMonto(a.education.average))], ['Secundario', SECUNDARIO[a.education?.secondary_status]],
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
        : <div className="panel"><Vacio titulo="Todavía no hace falta">Primero completá y enviá tu postulación.</Vacio></div>}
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
    return <><Encabezado titulo="Preparación" /><div className="panel"><Vacio titulo="Se habilita cuando pasás la primera etapa">Acá vas a tener material de estudio y simulacros del ingreso.</Vacio></div></>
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
                  <details className="mas"><summary>Leer el material</summary><p style={{ whiteSpace: 'pre-line', maxWidth: '68ch' }}>{m.body}</p></details>
                  {m.mock_minutes && <div className="fila"><button className="boton borde chico" disabled={ocupado} aria-label={'Hacer el simulacro: ' + m.title} onClick={() => abrir(m)}>Hacer el simulacro</button>
                    {mejores.length > 0 && <span className="chico tenue">Tu mejor resultado: {Math.max(...mejores)} % en {mejores.length} {mejores.length === 1 ? 'intento' : 'intentos'}.</span>}</div>}
                </article>
              )
            })}
          </div>
        )}</Carga>
        <div className="panel pila">
          <h2>Orientación vocacional</h2>
          {d.vocational
            ? <p>Tu área más afín es <b>{AREAS[d.vocational.top_area] ?? d.vocational.top_area}</b>. Es una orientación, no una regla.</p>
            : <p className="tenue chico">Ocho preguntas. No influye en tu postulación.</p>}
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
          <Form ok="Resultado guardado." enviar={async () => { await db.rpc('guardar_vocacional', { p_answers: voc }); setVoc(null); recargar() }}>{(ocupado) => <>
            {VOCACIONAL.map(([k, t]) => <Escala key={k} n={k} etiqueta={t} valor={voc[k] ?? null} cambiar={(n) => setVoc({ ...voc, [k]: n })} bajo="Nada" alto="Mucho" />)}
            <button className="boton agua" disabled={ocupado}>Ver mi resultado</button>
          </>}</Form>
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
    return <><Encabezado titulo="Charla informativa" /><div className="panel"><Vacio titulo="Se habilita cuando pasás la primera etapa">Es obligatoria. Primero enviá tu postulación.</Vacio></div></>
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
              {estado === 'BAJA_INASISTENCIA' && <p className="nota rojo">No registramos tu asistencia y tu postulación no continúa. {QUE_HACER('NO_ASISTIO_CHARLA')}</p>}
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
                        : <button className="boton chico" disabled={ocupado || t.free <= 0} aria-label={(s ? 'Cambiar a este: ' : 'Reservar: ') + diaHora(t.starts_at)} onClick={() => hacer(async () => { await db.rpc('reservar_charla', { p_session: t.id }); recargar() }, 'Turno reservado.')}>{s ? 'Cambiar a este' : 'Reservar'}</button>}
                    </li>
                  ))}
                </ul>
              ) : <Vacio titulo="No hay turnos abiertos">Cuando la Fundación publique nuevas fechas las vas a ver acá.</Vacio>}</Carga>
            </div>
          )}
        </div>
        <div className="panel pila" style={{ '--g': '8px' } as any}>
          <h2>Qué llevar</h2>
          <ul className="vinetas"><li>Tu DNI</li><li>Tu código QR</li></ul>
        </div>
      </div>
    </>
  )
}
