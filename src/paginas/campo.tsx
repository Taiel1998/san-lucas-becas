import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import type { Backend } from '../lib/backend'
import { dia, EMPLEOS, VIVIENDAS } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Campo, Carga, Datos, Encabezado, Sello, SiNo, usarAviso, usarBorrador, usarDatos, Vacio } from '../ui'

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
      {!enLinea && <p className="nota ambar" style={{ marginBottom: 16 }}>Estás sin conexión. Podés completar el relevamiento igual: queda guardado en este teléfono y se envía solo cuando vuelva la señal.</p>}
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
  const pendientes = lista.filter((x) => !x.visited_at)
  return (
    <>
      <Encabezado titulo="Mis visitas" bajada={pendientes.length ? `Tenés ${pendientes.length} ${pendientes.length === 1 ? 'visita asignada' : 'visitas asignadas'}.` : 'No tenés visitas pendientes.'} />
      {lista.length === 0 && <div className="panel"><Vacio titulo="Sin visitas asignadas">Cuando la Fundación te asigne una entrevista la vas a ver acá con la dirección y la fecha.</Vacio></div>}
      <div className="grilla" style={{ '--min': '310px' } as any}>
        {lista.map((x) => (
          <article key={x.id} className="panel tarjeta">
            <div className="fila entre"><h2>{x.full_name}</h2>{x.visited_at ? <Sello k="APROBADO">Enviada</Sello> : cola[x.id] ? <Sello k="EN_REVISION">En espera de conexión</Sello> : <Sello k="PRE_APROBADO">Pendiente</Sello>}</div>
            <Datos pares={[['Fecha', x.scheduled_for ? dia(x.scheduled_for) : 'A coordinar'], ['Dirección', x.address], ['Localidad', x.locality], ['Zona', x.zone], ['Dupla', x.partner ?? 'Sin asignar'],
              ['Personas en el hogar', x.household_size], ['Escuela', x.school]]} />
            {!x.visited_at && !cola[x.id] && (
              <div className="fila">
                <Link className="boton agua" to={'/visita/' + x.id}>Empezar el relevamiento</Link>
                {x.phone && <a className="boton borde" href={'tel:' + x.phone.replace(/[^\d+]/g, '')}>Llamar</a>}
              </div>
            )}
          </article>
        ))}
      </div>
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
  const [ocupado, setOcupado] = useState(false)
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
    avisar('Sin conexión. El relevamiento quedó guardado en este teléfono y se envía solo cuando vuelva la señal.')
    nav('/')
  }
  const enviar = async () => {
    if (!navigator.onLine) return encolar()
    setOcupado(true)
    try { await db.rpc('enviar_visita', { p_app: x.id, p: v }); b.limpiar(); avisar('Relevamiento enviado a la Fundación.'); recargar(); nav('/') }
    catch (err: any) { if (sinRed(err.message ?? '')) encolar(); else avisar(err.message ?? 'No se pudo enviar.', true) }
    finally { setOcupado(false) }
  }
  return (
    <>
      <Encabezado titulo={x.full_name} bajada={<>{x.address}, {x.locality}.{x.partner && <> Dupla: vos y {x.partner}.</>}</>} />
      <form className="pila" style={{ maxWidth: 680 }} onSubmit={(ev) => { ev.preventDefault(); enviar() }}>
        <p className="mini tenue" role="status">{b.hora ? `Guardado en este teléfono${b.hora === 'antes' ? '' : ' a las ' + b.hora}. Podés cerrar y seguir después.` : 'Lo que completes se guarda en este teléfono mientras escribís.'}</p>
        <section className="panel pila">
          <h2>Lo que declaró la familia</h2>
          <Datos pares={[['Personas en el hogar', x.household_size], ['Trabajo principal', EMPLEOS[x.employment] ?? x.employment],
            ...x.members.map((m: any, i: number) => [m.relation || 'Integrante ' + (i + 1), [m.age && m.age + ' años', m.occupation].filter(Boolean).join(', ') || 'Sin detalle'] as [string, string])]} />
          <p className="mini tenue">No ves los montos que declararon: anotá lo que puedan mostrarte en la visita.</p>
        </section>
        <section className="panel pila">
          <h2>Vivienda</h2>
          <fieldset className="campo">
            <legend className="titulo">Tipo de vivienda</legend>
            <div className="opciones">{Object.entries(VIVIENDAS).map(([k, n]) => (
              <label key={k} className="opcion"><input type="radio" name="housing" required checked={v.housing === k} onChange={() => b.cambiar({ housing: k })} />{n}</label>))}</div>
          </fieldset>
          <div className="grilla" style={{ '--min': '180px' } as any}>
            <Campo etiqueta="Ambientes">{(q) => <input {...q} inputMode="numeric" {...t('rooms')} />}</Campo>
            <Campo etiqueta="Personas que conviven">{(q) => <input {...q} inputMode="numeric" required {...t('household_size')} />}</Campo>
            <Campo etiqueta="Personas a cargo" ayuda="Menores, mayores o personas que no trabajan.">{(q) => <input {...q} inputMode="numeric" {...t('dependents')} />}</Campo>
          </div>
        </section>
        <section className="panel pila">
          <h2>Ingresos y gastos</h2>
          <div className="grilla" style={{ '--min': '220px' } as any}>
            <Campo etiqueta="Ingresos del hogar por mes" ayuda="En pesos, según los comprobantes que vean.">{(q) => <input {...q} inputMode="numeric" required {...t('income')} />}</Campo>
            <Campo etiqueta="Gastos del hogar por mes" ayuda="Alquiler, comida, servicios, transporte.">{(q) => <input {...q} inputMode="numeric" required {...t('expenses')} />}</Campo>
          </div>
          <SiNo etiqueta="¿El aspirante trabaja hoy?" valor={v.works} cambiar={(z) => b.cambiar({ works: z })} />
          <SiNo etiqueta="¿La familia puede sostener que estudie sin trabajar?" valor={v.can_sustain} cambiar={(z) => b.cambiar({ can_sustain: z })} />
          <Campo etiqueta="Observaciones (opcional)" ayuda="Estado de la vivienda, servicios, situaciones de salud, lo que ayude a entender.">{(q) => <textarea {...q} {...t('observations')} />}</Campo>
        </section>
        <section className="panel pila">
          <h2>Opinión de la dupla</h2>
          <fieldset className="campo">
            <legend className="titulo">Recomendación</legend>
            <div className="opciones">{RECOMENDACION.map(([k, n, d]) => (
              <label key={k} className="opcion"><input type="radio" name="rec" required checked={v.recommendation === k} onChange={() => b.cambiar({ recommendation: k })} /><span><b>{n}</b><br /><span className="chico tenue">{d}</span></span></label>))}</div>
          </fieldset>
          <Campo etiqueta="¿Por qué?" ayuda="La Fundación lee esta opinión junto al cruce de datos antes de decidir.">{(q) => <textarea {...q} required minLength={10} {...t('opinion')} />}</Campo>
        </section>
        <div className="fila"><Link className="boton borde" to="/">Seguir después</Link><button className="boton agua" disabled={ocupado}>Enviar a la Fundación</button></div>
      </form>
    </>
  )
}
