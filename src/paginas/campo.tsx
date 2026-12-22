import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import type { Backend } from '../lib/backend'
import { dia, diaCorto, EMPLEOS, fueraDe, montoMal, VIVIENDAS } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Campo, Carga, Confirmar, Datos, Encabezado, Form, Grupo, Monto, Sello, SiNo, usarAviso, usarBorrador, usarDatos, Vacio } from '../ui'

// Lo cargado en una visita vive en el teléfono y se borra recién cuando la base confirma que lo recibió.
// COLA: terminado, esperando señal. RECHAZOS: la base lo devolvió, con el motivo; vuelve a ser borrador.
// CARGADO: de quién es la visita y quién la cargó, para avisar si después se la asignan a otra dupla.
const COLA = 'slb.visitas.cola', RECHAZOS = 'slb.visitas.rechazos', COPIA = 'slb.visitas.copia', CARGADO = 'slb.visitas.cargado', borrador = (id: string) => 'slb.visita.' + id
const leer = (k: string): Record<string, any> => { try { return JSON.parse(localStorage.getItem(k) ?? '{}') } catch { return {} } }
const poner = (k: string, id: string, v?: unknown) => { const { [id]: _, ...o } = leer(k); localStorage.setItem(k, JSON.stringify(v === undefined ? o : { ...o, [id]: v })) }
const olvidar = (id: string) => { poner(COLA, id); poner(RECHAZOS, id); poner(CARGADO, id); localStorage.removeItem(borrador(id)) }

/** Las visitas asignadas; sin señal, la última lista que se bajó. */
async function traerVisitas(db: Backend) {
  try {
    const lista = await db.rpc<any[]>('visitas_asignadas')
    localStorage.setItem(COPIA, JSON.stringify(lista.filter((x) => !x.visited_at)))
    return lista
  } catch (err: any) {
    const copia = localStorage.getItem(COPIA)
    if (err.rechazo || !copia) throw err
    return JSON.parse(copia) as any[]
  }
}

export default function ModuloCampo() {
  const { db } = usarSesion()
  const avisar = usarAviso()
  const r = usarDatos(() => traerVisitas(db))
  const [enLinea, setEnLinea] = useState(navigator.onLine)
  const enviando = useRef(false)
  const { datos: lista, recargar } = r
  const sincronizar = useCallback(async () => {
    if (!lista || enviando.current || !navigator.onLine) return
    enviando.current = true
    let enviados = 0, cambios = false
    try {
      for (const x of lista) {
        const p = leer(COLA)[x.id]
        if (x.visited_at) { if (p) avisar(`El relevamiento de ${x.full_name} ya estaba enviado.`); olvidar(x.id); continue }
        if (!p) continue
        try { await db.rpc('enviar_visita', { p_app: x.id, p }); olvidar(x.id); enviados++; cambios = true }
        catch (err: any) {
          if (!err.rechazo) { if (!/conexión/.test(err.message)) avisar(err.message, true); break }   // sigue en espera
          // pudo haber llegado en un intento anterior que se cortó antes de la respuesta
          const ya = (await db.rpc<any[]>('visitas_asignadas').catch(() => [])).find((v) => v.id === x.id)?.visited_at
          cambios = true
          if (ya) { olvidar(x.id); enviados++; continue }
          localStorage.setItem(borrador(x.id), JSON.stringify(p)); poner(RECHAZOS, x.id, err.message); poner(COLA, x.id)
          avisar(`No se pudo enviar la visita de ${x.full_name}. Revisala.`, true)
        }
      }
    } finally { enviando.current = false }
    if (enviados) avisar(enviados === 1 ? 'Se envió el relevamiento que estaba en espera.' : `Se enviaron ${enviados} relevamientos que estaban en espera.`)
    if (cambios) recargar()
  }, [db, lista, recargar, avisar])
  useEffect(() => { sincronizar() }, [sincronizar])
  useEffect(() => {
    const cambio = () => { setEnLinea(navigator.onLine); if (navigator.onLine) recargar() }          // la lista nueva dispara el envío
    const vuelve = () => { if (document.visibilityState === 'visible' && Object.keys(leer(COLA)).length) sincronizar() }
    window.addEventListener('online', cambio); window.addEventListener('offline', cambio); document.addEventListener('visibilitychange', vuelve)
    return () => { window.removeEventListener('online', cambio); window.removeEventListener('offline', cambio); document.removeEventListener('visibilitychange', vuelve) }
  }, [recargar, sincronizar])
  return (
    <>
      {!enLinea && <p className="nota ambar" style={{ marginBottom: 16 }}>Sin conexión. Completá el relevamiento igual: se envía solo cuando vuelva la señal.</p>}
      <Carga r={r}>{(lista) => (
        <Routes>
          <Route path="/" element={<Visitas lista={lista} enLinea={enLinea} enviar={sincronizar} />} />
          <Route path="/visita/:id" element={<Relevamiento lista={lista} recargar={recargar} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}</Carga>
    </>
  )
}

function Visitas({ lista, enLinea, enviar }: { lista: any[]; enLinea: boolean; enviar: () => void }) {
  const { perfil } = usarSesion()
  const [borra, setBorra] = useState<[string, string] | null>(null)
  const cola = leer(COLA), rechazos = leer(RECHAZOS)
  const ajenas = Object.entries(leer(CARGADO)).filter(([id, c]) => c.de === perfil!.id && !lista.some((x) => x.id === id)).map(([id, c]): [string, string] => [id, c.nombre])
  const pendientes = lista.filter((x) => !x.visited_at), enviadas = lista.filter((x) => x.visited_at)
  return (
    <>
      <Encabezado titulo="Mis visitas" bajada={pendientes.length ? `Tenés ${pendientes.length} ${pendientes.length === 1 ? 'visita asignada' : 'visitas asignadas'}.` : 'No tenés visitas pendientes.'} />
      {ajenas.map(([id, nombre]) => (
        <section key={id} className="nota ambar pila" style={{ marginBottom: 16, '--g': '10px' } as any}>
          <h2>La visita de {nombre} ya no está asignada a vos</h2>
          <p>Lo que cargaste no se envió y sigue en este teléfono. Si ya hiciste la visita, avisale a la Fundación.</p>
          <div><button className="boton borde" onClick={() => setBorra([id, nombre])}>Borrar lo cargado</button></div>
        </section>
      ))}
      {borra && <Confirmar titulo={`¿Borrar lo que cargaste de ${borra[1]}?`} boton="Borrar" peligro ok="Se borró de este teléfono." cerrar={() => setBorra(null)} accion={async () => olvidar(borra[0])}><p>No se puede recuperar.</p></Confirmar>}
      {lista.length === 0 && <div className="panel"><Vacio titulo="Sin visitas asignadas">Cuando la Fundación te asigne una, la vas a ver acá.</Vacio></div>}
      <div className="grilla" style={{ '--min': '310px' } as any}>
        {pendientes.map((x) => (
          <article key={x.id} className="panel tarjeta">
            <div className="fila entre"><h2>{x.full_name}</h2>{cola[x.id] ? <Sello k="EN_REVISION">{enLinea ? 'En espera de envío' : 'En espera de conexión'}</Sello> : rechazos[x.id] ? <Sello k="ROJO">No se envió</Sello> : <Sello k="PRE_APROBADO">Pendiente</Sello>}</div>
            {!cola[x.id] && rechazos[x.id] && <p className="nota rojo">{rechazos[x.id]} Lo que cargaste sigue guardado.</p>}
            <Datos pares={[['Fecha', x.scheduled_for ? dia(x.scheduled_for) : 'A coordinar'], ['Dirección', x.address], ['Localidad', x.locality], ['Zona', x.zone], ['Dupla', x.partner ?? 'Sin asignar'],
              ['Personas en el hogar', x.household_size], ['Escuela', x.school]]} />
            {cola[x.id] ? enLinea && <div className="fila"><button className="boton" onClick={enviar}>Enviar ahora</button></div> : (
              <div className="fila">
                <Link className="boton agua" to={'/visita/' + x.id}>{rechazos[x.id] ? 'Revisar y enviar' : localStorage.getItem(borrador(x.id)) ? 'Seguir el relevamiento' : 'Empezar el relevamiento'}</Link>
                <a className="boton borde" href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${x.address}, ${x.locality}, Argentina`)} target="_blank" rel="noreferrer">Cómo llegar</a>
                {x.phone && <a className="boton borde" href={'tel:' + x.phone.replace(/[^\d+]/g, '')}>Llamar</a>}
              </div>
            )}
          </article>
        ))}
      </div>
      {enviadas.length > 0 && (
        <section className="panel pila" style={{ marginTop: 20, maxWidth: 640, '--g': '10px' } as any}>
          <h2>Enviadas</h2>
          <ul className="pila" style={{ '--g': '8px' } as any}>{enviadas.map((x) => <li key={x.id} className="fila entre"><span>{x.full_name}</span><span className="chico tenue">{diaCorto(x.visited_at)}</span></li>)}</ul>
        </section>
      )}
    </>
  )
}

const RECOMENDACION: [string, string, string][] = [
  ['BECABLE', 'Becable', 'La familia necesita la beca y puede acompañar el estudio.'],
  ['EN_DUDA', 'En duda', 'Hay algo que no cierra o falta un comprobante.'],
  ['NO_BECABLE', 'No becable', 'La situación no corresponde al perfil del programa.'],
]
function Relevamiento({ lista, recargar }: { lista: any[]; recargar: () => void }) {
  const { id } = useParams()
  const { db, perfil } = usarSesion()
  const nav = useNavigate()
  const avisar = usarAviso()
  const x = lista.find((v) => v.id === id)
  const b = usarBorrador(borrador(id!), {
    housing: '', rooms: '', household_size: '', dependents: '', income: '', expenses: '', works: null as boolean | null, can_sustain: null as boolean | null,
    observations: '', recommendation: '', opinion: '',
  })
  const { v } = b, rechazo = leer(RECHAZOS)[id!], empezado = b.hora !== null, nombre = x?.full_name
  useEffect(() => { if (empezado && nombre) try { poner(CARGADO, id!, { nombre, de: perfil!.id }) } catch { /* almacenamiento lleno */ } }, [empezado, nombre, id, perfil])
  if (!x || x.visited_at) return <Navigate to="/" replace />
  const t = (k: keyof typeof v) => ({ value: v[k] as string, onChange: (ev: { target: { value: string } }) => b.cambiar({ [k]: ev.target.value } as any) })
  const encolar = (motivo = '') => {
    poner(COLA, x.id, v); poner(RECHAZOS, x.id)
    avisar(!motivo || /conexión/.test(motivo) ? 'Sin conexión. Quedó guardado y se envía solo cuando vuelva la señal.' : `${motivo} El relevamiento quedó guardado en este teléfono.`)
    nav('/')
  }
  const enviar = async () => {
    if (!navigator.onLine) return encolar()
    try { await db.rpc('enviar_visita', { p_app: x.id, p: v }) }
    catch (err: any) { if (err.rechazo) throw err; return encolar(err.message) }
    olvidar(x.id); avisar('Relevamiento enviado a la Fundación.'); recargar(); nav('/')
  }
  return (
    <>
      <Encabezado titulo={x.full_name} bajada={<>{x.address}, {x.locality}.{x.partner && <> Dupla: vos y {x.partner}.</>}</>} />
      <Form style={{ maxWidth: 680 }} enviar={enviar}
        revisar={() => ({ household_size: fueraDe(v.household_size, 1, 30), income: montoMal(v.income), expenses: montoMal(v.expenses), opinion: v.opinion.trim().length < 10 ? 'Contalo en una o dos oraciones.' : '' })}>{(ocupado) => <>
        {rechazo ? <p className="nota rojo">No se pudo enviar. {rechazo}</p> : <p className="mini tenue">Se guarda en este teléfono mientras escribís.</p>}
        <section className="panel pila">
          <h2>Lo que declaró la familia</h2>
          <Datos pares={[['Personas en el hogar', x.household_size], ['Trabajo principal', EMPLEOS[x.employment] ?? x.employment],
            ...x.members.map((m: any, i: number) => [m.relation || 'Integrante ' + (i + 1), [m.age && m.age + ' años', m.occupation].filter(Boolean).join(', ') || 'Sin detalle'] as [string, string])]} />
          <p className="mini tenue">Los montos declarados no se muestran.</p>
        </section>
        <section className="panel pila">
          <h2>Vivienda</h2>
          <Grupo etiqueta="Tipo de vivienda" n="housing">
            <div className="opciones">{Object.entries(VIVIENDAS).map(([k, n]) => (
              <label key={k} className="opcion"><input type="radio" name="housing" required checked={v.housing === k} onChange={() => b.cambiar({ housing: k })} />{n}</label>))}</div>
          </Grupo>
          <div className="grilla" style={{ '--min': '180px' } as any}>
            <Campo etiqueta="Ambientes (opcional)">{(q) => <input {...q} inputMode="numeric" {...t('rooms')} />}</Campo>
            <Campo etiqueta="Personas que conviven" n="household_size">{(q) => <input {...q} inputMode="numeric" required {...t('household_size')} />}</Campo>
            <Campo etiqueta="Personas a cargo (opcional)" ayuda="Menores, mayores o quienes no trabajan.">{(q) => <input {...q} inputMode="numeric" {...t('dependents')} />}</Campo>
          </div>
        </section>
        <section className="panel pila">
          <h2>Ingresos y gastos</h2>
          <div className="grilla" style={{ '--min': '220px' } as any}>
            <Monto etiqueta="Ingresos del hogar por mes" n="income" ayuda="En pesos, según los comprobantes." valor={v.income} cambiar={(x) => b.cambiar({ income: x })} />
            <Monto etiqueta="Gastos del hogar por mes" n="expenses" ayuda="Alquiler, comida, servicios, transporte." valor={v.expenses} cambiar={(x) => b.cambiar({ expenses: x })} />
          </div>
          <SiNo n="works" etiqueta="¿El aspirante trabaja hoy?" valor={v.works} cambiar={(z) => b.cambiar({ works: z })} />
          <SiNo n="can_sustain" etiqueta="¿La familia puede sostener que estudie sin trabajar?" valor={v.can_sustain} cambiar={(z) => b.cambiar({ can_sustain: z })} />
          <Campo etiqueta="Observaciones (opcional)" ayuda="Vivienda, servicios, salud.">{(q) => <textarea {...q} {...t('observations')} />}</Campo>
        </section>
        <section className="panel pila">
          <h2>Opinión de la dupla</h2>
          <Grupo etiqueta="Recomendación" n="rec">
            <div className="opciones">{RECOMENDACION.map(([k, n, d]) => (
              <label key={k} className="opcion"><input type="radio" name="rec" required checked={v.recommendation === k} onChange={() => b.cambiar({ recommendation: k })} /><span><b>{n}</b><br /><span className="chico tenue">{d}</span></span></label>))}</div>
          </Grupo>
          <Campo etiqueta="¿Por qué?" n="opinion" ayuda="La Fundación lo lee antes de decidir.">{(q) => <textarea {...q} required minLength={10} {...t('opinion')} />}</Campo>
        </section>
        <div className="fila"><Link className="boton borde" to="/">Seguir después</Link><button className="boton agua" disabled={ocupado}>Enviar a la Fundación</button></div>
      </>}</Form>
    </>
  )
}
