import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import type { Backend } from '../lib/backend'
import { dia, diaCorto, EMPLEOS, fueraDe, montoMal, VIVIENDAS } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Campo, Carga, Datos, Encabezado, Form, Grupo, Monto, Sello, SiNo, usarAviso, usarBorrador, usarDatos, Vacio } from '../ui'

// Relevamientos terminados sin señal: quedan en el teléfono y se envían al recuperar conexión.
const COLA = 'slb.visitas.cola'
const leerCola = (): Record<string, object> => { try { return JSON.parse(localStorage.getItem(COLA) ?? '{}') } catch { return {} } }
const sinRed = (m: string) => /failed to fetch|networkerror|network request|load failed/i.test(m)
async function vaciarCola(db: Backend) {
  const cola = leerCola()
  let enviados = 0
  for (const [id, p] of Object.entries(cola)) {
    try { await db.rpc('enviar_visita', { p_app: id, p }); enviados++ }
    catch (err: any) { if (sinRed(err.message ?? '')) continue }   // otro error (ya enviada, reasignada): no tiene sentido reintentar
    delete cola[id]; localStorage.removeItem('slb.visita.' + id)
  }
  localStorage.setItem(COLA, JSON.stringify(cola))
  return enviados
}

export default function ModuloCampo() {
  const { db } = usarSesion()
  const avisar = usarAviso()
  const r = usarDatos(() => db.rpc<any[]>('visitas_asignadas'))
  const [enLinea, setEnLinea] = useState(navigator.onLine)
  const sincronizar = useCallback(async () => {
    if (!navigator.onLine || !Object.keys(leerCola()).length) return
    const n = await vaciarCola(db)
    if (n) { avisar(n === 1 ? 'Se envió el relevamiento que estaba en espera.' : `Se enviaron ${n} relevamientos que estaban en espera.`); r.recargar() }
  }, [db]) // eslint-disable-line
  useEffect(() => {
    const cambio = () => { setEnLinea(navigator.onLine); sincronizar() }
    window.addEventListener('online', cambio); window.addEventListener('offline', cambio)
    sincronizar()
    return () => { window.removeEventListener('online', cambio); window.removeEventListener('offline', cambio) }
  }, [sincronizar])
  return (
    <>
      {!enLinea && <p className="nota ambar" style={{ marginBottom: 16 }}>Sin conexión. Completá el relevamiento igual: se envía solo cuando vuelva la señal.</p>}
      <Carga r={r}>{(lista) => (
        <Routes>
          <Route path="/" element={<Visitas lista={lista} />} />
          <Route path="/visita/:id" element={<Relevamiento lista={lista} recargar={r.recargar} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}</Carga>
    </>
  )
}

function Visitas({ lista }: { lista: any[] }) {
  const cola = leerCola()
  const pendientes = lista.filter((x) => !x.visited_at), enviadas = lista.filter((x) => x.visited_at)
  return (
    <>
      <Encabezado titulo="Mis visitas" bajada={pendientes.length ? `Tenés ${pendientes.length} ${pendientes.length === 1 ? 'visita asignada' : 'visitas asignadas'}.` : 'No tenés visitas pendientes.'} />
      {lista.length === 0 && <div className="panel"><Vacio titulo="Sin visitas asignadas">Cuando la Fundación te asigne una, la vas a ver acá.</Vacio></div>}
      <div className="grilla" style={{ '--min': '310px' } as any}>
        {pendientes.map((x) => (
          <article key={x.id} className="panel tarjeta">
            <div className="fila entre"><h2>{x.full_name}</h2>{cola[x.id] ? <Sello k="EN_REVISION">En espera de conexión</Sello> : <Sello k="PRE_APROBADO">Pendiente</Sello>}</div>
            <Datos pares={[['Fecha', x.scheduled_for ? dia(x.scheduled_for) : 'A coordinar'], ['Dirección', <a key="d" href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${x.address}, ${x.locality}, Argentina`)} target="_blank" rel="noreferrer">{x.address}</a>], ['Localidad', x.locality], ['Zona', x.zone], ['Dupla', x.partner ?? 'Sin asignar'],
              ['Personas en el hogar', x.household_size], ['Escuela', x.school]]} />
            {!cola[x.id] && (
              <div className="fila">
                <Link className="boton agua" to={'/visita/' + x.id}>Empezar el relevamiento</Link>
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
  const { db } = usarSesion()
  const nav = useNavigate()
  const avisar = usarAviso()
  const x = lista.find((v) => v.id === id)
  const b = usarBorrador('slb.visita.' + id, {
    housing: '', rooms: '', household_size: '', dependents: '', income: '', expenses: '', works: null as boolean | null, can_sustain: null as boolean | null,
    observations: '', recommendation: '', opinion: '',
  })
  const { v } = b
  if (!x || x.visited_at) return <Navigate to="/" replace />
  const t = (k: keyof typeof v) => ({ value: v[k] as string, onChange: (ev: { target: { value: string } }) => b.cambiar({ [k]: ev.target.value } as any) })
  const encolar = () => {
    localStorage.setItem(COLA, JSON.stringify({ ...leerCola(), [x.id]: v }))
    avisar('Sin conexión. Quedó guardado y se envía solo cuando vuelva la señal.')
    nav('/')
  }
  const enviar = async () => {
    if (!navigator.onLine) return encolar()
    try { await db.rpc('enviar_visita', { p_app: x.id, p: v }); b.limpiar(); avisar('Relevamiento enviado a la Fundación.'); recargar(); nav('/') }
    catch (err: any) { if (sinRed(err.message ?? '')) encolar(); else throw err }
  }
  return (
    <>
      <Encabezado titulo={x.full_name} bajada={<>{x.address}, {x.locality}.{x.partner && <> Dupla: vos y {x.partner}.</>}</>} />
      <Form style={{ maxWidth: 680 }} enviar={enviar}
        revisar={() => ({ household_size: fueraDe(v.household_size, 1, 30), income: montoMal(v.income), expenses: montoMal(v.expenses), opinion: v.opinion.trim().length < 10 ? 'Contalo en una o dos oraciones.' : '' })}>{(ocupado) => <>
        <p className="mini tenue">Se guarda en este teléfono mientras escribís.</p>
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
