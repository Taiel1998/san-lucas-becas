import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { dia, pesos } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Avatar, Campo, Marca, usarDatos } from '../ui'
import { Icono } from '../iconos'
import logo from '../assets/logo-san-lucas.webp'

const PASOS: [string, string, string, string][] = [
  ['formulario', 'indigo', 'Postulación y test', '30 minutos, desde el celular'],
  ['carpeta', 'azul', 'Documentos', 'Foto o PDF de cada uno'],
  ['calendario', 'azul', 'Charla informativa', 'Obligatoria, con código QR'],
  ['casa', '', 'Visita a tu casa', 'Con dos voluntarios'],
  ['becados', '', 'Ingreso a la universidad', 'Y empieza tu beca'],
]
const REQUISITOS = ['Menos de 21 años', 'Argentina o argentino, nativo o naturalizado', 'Secundario sin materias pendientes', 'Sin sanciones en los últimos 3 años', 'Una familia que acompañe tus estudios']
const FAQ: [string, string][] = [
  ['¿Cuánto cuesta postularme?', 'Nada. La postulación y todo el proceso son gratuitos.'],
  ['¿Qué necesito para empezar?', 'Un correo electrónico que revises seguido, tu DNI y tu CUIL. Para el final del formulario vas a necesitar saber cuánto ingresa por mes en tu casa.'],
  ['¿Puedo completar el formulario en varias veces?', 'Sí. Cada sección se guarda. El test de lectura es distinto: se rinde una sola vez y tiene tiempo límite, así que empezalo cuando tengas un rato tranquilo.'],
  ['¿Qué pasa si no quedo?', 'Te decimos el motivo apenas enviás la postulación o cuando termina cada etapa. En varios casos podés volver a postularte en la convocatoria siguiente.'],
  ['¿Quién ve mis datos?', 'Solo el equipo de la Fundación que evalúa tu postulación. La universidad ve tu nombre, tu DNI y lo que le entregás a ella. Nunca ve los ingresos de tu familia.'],
]

const Emblema = () => <div className="emblema"><img src={logo} alt="Logo de la Fundación Pastoral Universitaria San Lucas: manos de colores alrededor de una cruz" /></div>

export function Portada() {
  const { db } = usarSesion()
  const conv = usarDatos(() => db.rpc<any[]>('convocatorias_publicas'))
  return (
    <>
      <div className="portada">
        <header className="dentro"><Marca /><Link className="boton borde" to="/ingresar">Ingresar</Link></header>
        <div className="dentro heroe">
          <div>
            <h1>Tu beca universitaria <span>paso a paso</span></h1>
            <p className="bajada">Postulate desde el celular y seguí tu recorrido. Si ingresás, tu beca continúa en esta misma cuenta.</p>
            <div className="fila" style={{ marginTop: 26, '--g': '18px' } as any}>
              <Link className="boton" to="/registro">Empezar mi postulación <Icono n="flecha" t={18} /></Link>
              <Link className="enlace" to="/ingresar">Ya tengo cuenta</Link>
            </div>
          </div>
          <Emblema />
        </div>
      </div>

      <section className="seccion">
        <h2>El recorrido</h2>
        <ol className="camino">
          {PASOS.map(([i, tono, t, d]) => <li key={t}><span className={'ficha-i lleno ' + tono}><Icono n={i} t={22} /></span><b>{t}</b><span className="d">{d}</span></li>)}
        </ol>
      </section>

      <section className="seccion">
        <h2>Convocatorias abiertas</h2>
        <div className="grilla" style={{ '--min': '250px' } as any}>
          {(conv.datos ?? []).map((c) => (
            <article key={c.id} className="panel tarjeta-conv">
              <div className="fila" style={{ flexWrap: 'nowrap' }}><span className="ficha-i azul"><Icono n="edificio" t={22} /></span><div><h3>{c.university_name}</h3><p className="mini tenue">Cierra el {dia(c.close_at)}</p></div></div>
              <p><span className="cifra" style={{ fontSize: '2.25rem', color: 'var(--tinta)', lineHeight: 1 }}>{c.places_left}</span> <span className="chico tenue">lugares</span></p>
              <div className="chips">
                <span className="chip"><Icono n="persona" t={15} />{c.rules.edad_min} a {c.rules.edad_max} años</span>
                <span className="chip"><Icono n="estudio" t={15} />{c.rules.promedio_min ? `Promedio ${c.rules.promedio_min}+` : 'Sin promedio mínimo'}</span>
                <span className="chip"><Icono n="lugar" t={15} />Hasta {c.rules.radio_km} km</span>
                <span className="chip"><Icono n="casa" t={15} />Hasta {pesos(c.rules.ingreso_per_capita_max)} por integrante</span>
              </div>
            </article>
          ))}
          {conv.datos?.length === 0 && <p className="tenue">En este momento no hay convocatorias abiertas.</p>}
          {conv.error && <p className="nota rojo">No se pudieron cargar las convocatorias. {conv.error}</p>}
        </div>
      </section>

      <section className="seccion">
        <h2>Requisitos</h2>
        <ul className="requisitos">{REQUISITOS.map((t) => <li key={t}><span className="ficha-i"><Icono n="listo" t={18} /></span>{t}</li>)}</ul>
      </section>

      <section className="seccion">
        <h2>Preguntas frecuentes</h2>
        <div>{FAQ.map(([p, r]) => <details key={p} className="faq"><summary>{p}</summary><p>{r}</p></details>)}</div>
      </section>
      <footer className="pie"><Marca /><span>Plataforma desarrollada por el equipo Impulso de UADE para la competencia 2026.</span></footer>
    </>
  )
}

// Accesos directos del modo demo. No existen cuando la aplicación está conectada a Supabase.
const CUENTAS: [string, string, string][] = [
  ['Fundación', 'Clara', 'fundacion@demo.test'], ['Becada', 'Lucía', 'becado@demo.test'],
  ['Postulante', 'Martina', 'postulante@demo.test'], ['Tutor UADE', 'Hernán', 'tutor@demo.test'],
  ['Voluntaria pastoral', 'Rocío', 'pastoral@demo.test'], ['Voluntaria de campo', 'Marta', 'campo@demo.test'],
  ['Referente UADE', 'Paula', 'uade@demo.test'], ['Aliado', 'Sergio', 'aliado@demo.test'],
]

export function Acceso({ registro = false }: { registro?: boolean }) {
  const { db, recargar } = usarSesion()
  const nav = useNavigate()
  const [paso, setPaso] = useState<'datos' | 'codigo'>('datos')
  const [f, setF] = useState({ nombre: '', email: '', clave: '', codigo: '' })
  const [codigoDemo, setCodigoDemo] = useState<string>()
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const c = (k: keyof typeof f) => (ev: { target: { value: string } }) => setF({ ...f, [k]: ev.target.value })

  async function intentar(accion: () => Promise<void>) {
    setError(''); setOcupado(true)
    try { await accion() } catch (err: any) {
      if (err.message === 'SIN_VERIFICAR') { setCodigoDemo((await db.reenviar(f.email).catch(() => ({} as any))).codigoDemo); setPaso('codigo') }
      else setError(err.message ?? 'No se pudo completar. Probá de nuevo.')
    } finally { setOcupado(false) }
  }
  const entrar = async (email: string, clave: string, destino = '/') => { await db.ingresar(email, clave); await recargar(); nav(destino) }
  const enviar = (ev: FormEvent) => {
    ev.preventDefault()
    if (paso === 'codigo') return intentar(async () => { await db.verificar(f.email, f.codigo); await entrar(f.email, f.clave, '/postulacion') })
    if (!registro) return intentar(() => entrar(f.email, f.clave))
    if (f.nombre.trim().split(/\s+/).length < 2) return setError('Escribí tu nombre y tu apellido, como figuran en tu DNI.')
    if (f.clave.length < 8) return setError('La clave tiene que tener al menos 8 caracteres.')
    return intentar(async () => { setCodigoDemo((await db.registrar(f.email, f.clave, f.nombre.trim())).codigoDemo); setPaso('codigo') })
  }

  return (
    <div className="acceso">
      <aside className="lado">
        <Emblema />
        <p className="lema"><b>Fundación Pastoral</b><span>Universitaria San Lucas</span></p>
        <p className="tenue">Plataforma de becas</p>
      </aside>
      <div className="formulario">
      <div className="pila" style={{ width: 'min(440px, 100%)', '--g': '18px' } as any}>
        <div className="solo-angosto"><Marca /></div>
        <form className="panel pila" onSubmit={enviar} noValidate={false}>
          {paso === 'codigo' ? (
            <>
              <h1>Confirmá tu correo</h1>
              <p className="tenue chico">Te enviamos un código de 6 números a {f.email}.</p>
              {codigoDemo && <p className="nota ambar">Modo demo: no se envían correos. Tu código es <b>{codigoDemo}</b>.</p>}
              <Campo etiqueta="Código de verificación" error={error || undefined}>{(p) => <input {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={f.codigo} onChange={c('codigo')} required autoFocus />}</Campo>
              <button className="boton ancho" disabled={ocupado}>Confirmar y entrar</button>
            </>
          ) : (
            <>
              <h1>{registro ? 'Creá tu cuenta' : 'Ingresá'}</h1>
              {registro && <Campo etiqueta="Nombre y apellido">{(p) => <input {...p} autoComplete="name" value={f.nombre} onChange={c('nombre')} required />}</Campo>}
              <Campo etiqueta="Correo electrónico">{(p) => <input {...p} type="email" autoComplete="email" value={f.email} onChange={c('email')} required />}</Campo>
              <Campo etiqueta="Clave" ayuda={registro ? 'Al menos 8 caracteres.' : undefined}>{(p) => <input {...p} type="password" autoComplete={registro ? 'new-password' : 'current-password'} value={f.clave} onChange={c('clave')} required />}</Campo>
              {error && <p className="nota rojo" role="alert">{error}</p>}
              <button className="boton ancho" disabled={ocupado}>{registro ? 'Crear cuenta' : 'Ingresar'}</button>
              <p className="chico tenue">{registro ? <>¿Ya tenés cuenta? <Link to="/ingresar">Ingresá</Link></> : <>¿Querés postularte? <Link to="/registro">Creá tu cuenta</Link></>}</p>
            </>
          )}
        </form>
        {db.modo === 'demo' && paso === 'datos' && !registro && (
          <div className="panel pila" style={{ '--g': '12px' } as any}>
            <div><h2 style={{ fontSize: '1.0625rem' }}>Probar la demo</h2><p className="mini tenue">Solo en modo demo. Personas ficticias, clave demo1234.</p></div>
            <div className="cuentas-demo">
              {CUENTAS.map(([t, d, email]) => <button key={email} type="button" disabled={ocupado} onClick={() => intentar(() => entrar(email, 'demo1234'))}><Avatar nombre={d + ' ' + t} /><span>{t}<span>{d}</span></span></button>)}
            </div>
          </div>
        )}
        <p className="chico" style={{ textAlign: 'center' }}><Link className="enlace" to="/">Volver al inicio</Link></p>
      </div>
      </div>
    </div>
  )
}
