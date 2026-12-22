import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { dia, pesos } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Avatar, Campo, Clave, Form, Marca, usarAccion, usarAviso, usarDatos } from '../ui'
import { Icono } from '../iconos'
import logo from '../assets/logo-san-lucas.webp'

const PASOS: [string, string, string, string][] = [
  ['formulario', 'indigo', 'Postulación y test', '30 minutos, desde el celular'],
  ['carpeta', 'azul', 'Documentos', 'Foto o PDF de cada uno'],
  ['calendario', 'azul', 'Charla informativa', 'Obligatoria, con código QR'],
  ['casa', '', 'Visita a tu casa', 'Con dos voluntarios'],
  ['becados', '', 'Ingreso a la universidad', 'Y empieza tu beca'],
]
const REQUISITOS = ['Menos de 21 años', 'Nacionalidad argentina', 'Secundario sin materias pendientes', 'Sin sanciones en los últimos 3 años', 'Una familia que acompañe tus estudios']
const FAQ: [string, string][] = [
  ['¿Cuánto cuesta postularme?', 'Nada. La postulación y todo el proceso son gratuitos.'],
  ['¿Qué necesito para empezar?', 'Tu correo, tu DNI, tu CUIL y saber cuánto ingresa por mes en tu casa.'],
  ['¿Puedo completar el formulario en varias veces?', 'Sí, cada sección se guarda. El test de lectura no: se rinde una sola vez y tiene tiempo límite.'],
  ['¿Qué pasa si no quedo?', 'Te decimos el motivo. En varios casos podés volver a postularte en la convocatoria siguiente.'],
  ['¿Quién ve mis datos?', 'El equipo de la Fundación. La universidad ve tu nombre, tu DNI y lo que le entregás a ella, nunca los ingresos de tu familia.'],
]

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
type Carrera = { id: string; career_name: string; university_name: string; university_id: string; abierta: boolean }

/** Buscador de carreras compatibles: evita que alguien se registre para algo que la beca no cubre. */
function Carreras({ lista }: { lista: Carrera[] }) {
  const [q, setQ] = useState('')
  const [uni, setUni] = useState('')
  const unis = useMemo(() => [...new Map(lista.map((c) => [c.university_id, c.university_name])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [lista])
  const filtradas = lista.filter((c) => (!uni || c.university_id === uni) && (!q.trim() || sinTildes(c.career_name).includes(sinTildes(q.trim()))))
  const buscando = q.trim().length > 0 || uni !== ''
  return (
    <div className="carreras">
      <div className="filtros" role="search">
        <Campo etiqueta="Carrera">{(p) => <input {...p} type="search" placeholder="Por ejemplo, Enfermería" value={q} onChange={(ev) => setQ(ev.target.value)} />}</Campo>
        <Campo etiqueta="Universidad">{(p) => <select {...p} value={uni} onChange={(ev) => setUni(ev.target.value)}><option value="">Todas</option>{unis.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>}</Campo>
      </div>
      <p className="chico tenue" role="status">{buscando ? (filtradas.length ? `${filtradas.length} ${filtradas.length === 1 ? 'carrera' : 'carreras'} con beca` : 'Esa carrera no está entre las que cubre la beca. Probá con otro nombre.') : `${lista.length} carreras en ${unis.length} universidades`}</p>
      {buscando && filtradas.length > 0 && (
        <ul>{filtradas.slice(0, 12).map((c) => (
          <li key={c.id}><span className="ficha-i azul"><Icono n="estudio" t={18} /></span><span><b>{c.career_name}</b><span className="mini tenue">{c.university_name}</span></span>
            {c.abierta ? <span className="sello verde">Convocatoria abierta</span> : <span className="sello">Sin convocatoria hoy</span>}</li>))}
          {filtradas.length > 12 && <li className="mini tenue">Y {filtradas.length - 12} más. Escribí el nombre para acotar.</li>}
        </ul>
      )}
    </div>
  )
}

/** Video explicativo: acepta un enlace de YouTube o Vimeo, o un archivo de video. */
function Video({ url }: { url: string }) {
  const yt = url.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/)
  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/)
  const marco = yt ? 'https://www.youtube-nocookie.com/embed/' + yt[1] : vimeo ? 'https://player.vimeo.com/video/' + vimeo[1] : null
  return (
    <div className="video">
      {marco ? <iframe src={marco} title="Video: cómo es el proceso de la beca" allow="encrypted-media; picture-in-picture; fullscreen" loading="lazy" />
        : <video src={url} poster={url.replace(/\.\w+$/, '.jpg')} controls preload="metadata" playsInline aria-label="Video: cómo es el proceso de la beca" />}
    </div>
  )
}

const Emblema = () => <div className="emblema"><img src={logo} alt="Logo de la Fundación Pastoral Universitaria San Lucas: manos de colores alrededor de una cruz" /></div>

export function Portada() {
  const { db } = usarSesion()
  const conv = usarDatos(() => db.rpc<any[]>('convocatorias_publicas'))
  const portada = usarDatos(() => db.rpc<{ video_url: string; carreras: Carrera[] }>('portada_publica'))
  return (
    <>
      <div className="portada arriba"><header className="dentro"><Marca /><Link className="boton borde" to="/ingresar">Ingresar</Link></header></div>
      <main>
      <div className="portada">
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

      {portada.datos?.video_url && (
        <section className="seccion">
          <h2>Miralo en un minuto</h2>
          <Video url={portada.datos.video_url} />
        </section>
      )}

      {(portada.datos?.carreras.length ?? 0) > 0 && (
        <section className="seccion">
          <h2>¿Qué podés estudiar?</h2>
          <Carreras lista={portada.datos!.carreras} />
        </section>
      )}

      <section className="seccion">
        <h2>Convocatorias abiertas</h2>
        <div className="grilla" style={{ '--min': '250px' } as any}>
          {(conv.datos ?? []).map((c) => (
            <article key={c.id} className="panel tarjeta-conv">
              <div className="fila" style={{ flexWrap: 'nowrap' }}><span className="ficha-i azul"><Icono n="edificio" t={22} /></span><div><h3>{c.university_name}</h3><p className="mini tenue">Cierra el {dia(c.close_at)}</p></div></div>
              <p><span className="cifra" style={{ fontSize: '2.25rem', color: 'var(--tinta)', lineHeight: 1 }}>{c.places_left}</span> <span className="chico tenue">lugares</span></p>
              <div className="chips">
                <span className="chip"><Icono n="estudio" t={16} />{c.rules.promedio_min ? `Promedio de ${c.rules.promedio_min} o más` : 'Sin promedio mínimo'}</span>
              </div>
              <details className="mas"><summary>Ver requisitos</summary>
                <ul className="vinetas chico"><li>De {c.rules.edad_min} a {c.rules.edad_max} años</li><li>Vivir a menos de {c.rules.radio_km} km</li><li>Ingreso por persona de tu casa: hasta {pesos(c.rules.ingreso_per_capita_max)}</li></ul>
              </details>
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
      </main>
      <footer className="pie"><Marca /><span>Plataforma desarrollada por el equipo Impulso de UADE para la competencia 2026.</span></footer>
    </>
  )
}

// Accesos directos del modo demo. Con Supabase configurado ni siquiera viajan en el código compilado.
const CUENTAS: [string, string, string][] = import.meta.env.VITE_SUPABASE_URL ? [] : [
  ['Fundación', 'Clara', 'fundacion@demo.test'], ['Becada', 'Lucía', 'becado@demo.test'],
  ['Postulante', 'Martina', 'postulante@demo.test'], ['Tutor UADE', 'Hernán', 'tutor@demo.test'],
  ['Voluntaria pastoral', 'Rocío', 'pastoral@demo.test'], ['Voluntaria de campo', 'Marta', 'campo@demo.test'],
  ['Referente UADE', 'Paula', 'uade@demo.test'], ['Aliado', 'Sergio', 'aliado@demo.test'],
]

function Marco({ children }: { children: ReactNode }) {
  return (
    <main className="acceso">
      <aside className="lado">
        <Emblema />
        <p className="lema"><b>Fundación Pastoral</b><span>Universitaria San Lucas</span></p>
        <p className="tenue">Plataforma de becas</p>
      </aside>
      <div className="formulario">
      <div className="pila" style={{ width: 'min(440px, 100%)', '--g': '18px' } as any}>
        <div className="solo-angosto"><Marca /></div>
        {children}
      </div>
      </div>
    </main>
  )
}

/** Se llega con el enlace del correo de recuperación: la sesión ya está iniciada y solo falta la clave. */
export function ClaveNueva({ listo }: { listo: () => void }) {
  const { db, perfil } = usarSesion()
  const nav = useNavigate()
  const avisar = usarAviso()
  const [clave, setClave] = useState('')
  return (
    <Marco>
      <Form className="panel pila" revisar={() => claveCorta(clave)} enviar={async () => { await db.cambiarClave!(clave); nav('/', { replace: true }); listo(); avisar('Clave cambiada.') }}>{(ocupado) => <>
        <h1>Elegí una clave nueva</h1>
        <p className="tenue chico">Para la cuenta <b>{perfil!.email}</b>.</p>
        <input type="email" autoComplete="username" value={perfil!.email} readOnly hidden />
        <Clave etiqueta="Clave nueva" ayuda="Al menos 8 caracteres." autoComplete="new-password" valor={clave} cambiar={(ev) => setClave(ev.target.value)} />
        <button className="boton ancho" disabled={ocupado}>Guardar y entrar</button>
      </>}</Form>
    </Marco>
  )
}

const claveCorta = (clave: string) => ({ clave: clave.length < 8 ? 'Tiene que tener al menos 8 caracteres.' : '' })

export function Acceso({ registro = false, vencido = false }: { registro?: boolean; vencido?: boolean }) {
  const { db, recargar } = usarSesion()
  const nav = useNavigate()
  const avisar = usarAviso()
  const { hacer, ocupado: entrando } = usarAccion()
  const [paso, setPaso] = useState<'datos' | 'codigo' | 'olvido' | 'nueva'>('datos')
  const [f, setF] = useState({ nombre: '', email: '', clave: '', codigo: '' })
  const [codigoDemo, setCodigoDemo] = useState<string>()
  const c = (k: keyof typeof f) => (ev: { target: { value: string } }) => setF({ ...f, [k]: ev.target.value })
  const donde: [RegExp, string][] = [[/código/i, 'codigo'], [/cuenta con ese correo/i, 'email']]

  const entrar = async (email: string, clave: string, destino = '/') => { await db.ingresar(email, clave); await recargar(); nav(destino) }
  const ingresar = async () => {
    try { await entrar(f.email, f.clave) } catch (err: any) {
      if (err.message !== 'SIN_VERIFICAR') throw err
      setCodigoDemo((await db.reenviar(f.email).catch(() => ({} as any))).codigoDemo); setPaso('codigo')
    }
  }
  const demo = (texto: ReactNode) => db.modo === 'demo' && <p className="nota ambar">{texto}</p>
  const codigo = (etiqueta: string) => <Campo etiqueta={etiqueta} n="codigo">{(p) => <input {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={f.codigo} onChange={c('codigo')} required autoFocus />}</Campo>
  const correo = <Campo etiqueta="Correo electrónico" n="email">{(p) => <input {...p} type="email" autoComplete="email" value={f.email} onChange={c('email')} required />}</Campo>

  return (
    <Marco>
        {paso === 'codigo' ? (
          <Form key="codigo" className="panel pila" ubicar={donde} enviar={async () => { await db.verificar(f.email, f.codigo); await entrar(f.email, f.clave, '/postulacion') }}>{(ocupado) => <>
            <h1>Confirmá tu correo</h1>
            <p className="tenue chico">Te enviamos un código de 6 números a <b>{f.email}</b>.{db.modo === 'supabase' && ' Si el correo trae un enlace en vez de un código, tocalo.'}</p>
            {codigoDemo && demo(<>Modo demo: no se envían correos. Tu código es <b>{codigoDemo}</b>.</>)}
            {codigo('Código de verificación')}
            <button className="boton ancho" disabled={ocupado}>Confirmar y entrar</button>
            <div className="fila entre chico"><button type="button" className="enlace" disabled={entrando} onClick={() => hacer(async () => { setCodigoDemo((await db.reenviar(f.email)).codigoDemo) }, 'Te enviamos un código nuevo.')}>Enviar de nuevo</button>
              <button type="button" className="enlace" onClick={() => { setF({ ...f, codigo: '' }); setPaso('datos') }}>Cambiar el correo</button></div>
          </>}</Form>
        ) : paso === 'olvido' ? (
          <Form key="olvido" className="panel pila" enviar={async () => { setCodigoDemo((await db.recuperar(f.email)).codigoDemo); setF({ ...f, clave: '', codigo: '' }); setPaso('nueva') }}>{(ocupado) => <>
            <h1>Recuperá tu clave</h1>
            <p className="tenue chico">Te enviamos un código a tu correo.</p>
            {correo}
            <button className="boton ancho" disabled={ocupado}>Enviarme el código</button>
            <p className="chico"><button type="button" className="enlace" onClick={() => setPaso('datos')}>Volver a ingresar</button></p>
          </>}</Form>
        ) : paso === 'nueva' ? (
          <Form key="nueva" className="panel pila" ubicar={donde} revisar={() => claveCorta(f.clave)} enviar={async () => { await db.restablecer(f.email, f.codigo, f.clave); await entrar(f.email, f.clave); avisar('Clave cambiada.') }}>{(ocupado) => <>
            <h1>Elegí una clave nueva</h1>
            <p className="tenue chico">Si <b>{f.email}</b> tiene cuenta, ya le llegó un código de 6 números.{db.modo === 'supabase' && ' Si el correo trae un enlace en vez de un código, tocalo.'}</p>
            {demo(codigoDemo ? <>Modo demo: no se envían correos. Tu código es <b>{codigoDemo}</b>.</> : 'Modo demo: no hay una cuenta confirmada con ese correo.')}
            {codigo('Código recibido')}
            <Clave etiqueta="Clave nueva" ayuda="Al menos 8 caracteres." autoComplete="new-password" valor={f.clave} cambiar={c('clave')} />
            <button className="boton ancho" disabled={ocupado}>Guardar y entrar</button>
            <p className="chico"><button type="button" className="enlace" onClick={() => setPaso('datos')}>Volver a ingresar</button></p>
          </>}</Form>
        ) : registro ? (
          <Form key="registro" className="panel pila" ubicar={donde}
            revisar={() => ({ ...claveCorta(f.clave), nombre: f.nombre.trim().split(/\s+/).length < 2 ? 'Escribí tu nombre y tu apellido, como en tu DNI.' : '' })}
            enviar={async () => { setCodigoDemo((await db.registrar(f.email, f.clave, f.nombre.trim())).codigoDemo); setPaso('codigo') }}>{(ocupado) => <>
            <h1>Creá tu cuenta</h1>
            <Campo etiqueta="Nombre y apellido" n="nombre">{(p) => <input {...p} autoComplete="name" value={f.nombre} onChange={c('nombre')} required />}</Campo>
            {correo}
            <Clave etiqueta="Clave" ayuda="Al menos 8 caracteres." autoComplete="new-password" valor={f.clave} cambiar={c('clave')} />
            <button className="boton ancho" disabled={ocupado}>Crear cuenta</button>
            <p className="chico tenue">¿Ya tenés cuenta? <Link to="/ingresar">Ingresá</Link></p>
          </>}</Form>
        ) : (
          <Form key="ingreso" className="panel pila" enviar={ingresar}>{(ocupado) => <>
            <h1>Ingresá</h1>
            {vencido && <p className="nota ambar">Ese enlace ya se usó o venció. Ingresá con tu clave, o pedí un correo nuevo con «Olvidé mi clave».</p>}
            {correo}
            <Clave etiqueta="Clave" autoComplete="current-password" valor={f.clave} cambiar={c('clave')} />
            <button className="boton ancho" disabled={ocupado}>Ingresar</button>
            <div className="fila entre chico alto"><button type="button" className="enlace" onClick={() => setPaso('olvido')}>Olvidé mi clave</button><Link className="enlace" to="/registro">Crear una cuenta</Link></div>
          </>}</Form>
        )}
        {!import.meta.env.VITE_SUPABASE_URL && db.modo === 'demo' && paso === 'datos' && !registro && (
          <div className="panel pila" style={{ '--g': '12px' } as any}>
            <div><h2 style={{ fontSize: '1.0625rem' }}>Probar la demo</h2><p className="mini tenue">Solo en modo demo. Personas ficticias, clave demo1234.</p></div>
            <div className="cuentas-demo">
              {CUENTAS.map(([t, d, email]) => <button key={email} type="button" disabled={entrando} onClick={() => hacer(() => entrar(email, 'demo1234'))}><Avatar nombre={d + ' ' + t} /><span>{t}<span>{d}</span></span></button>)}
            </div>
          </div>
        )}
        <p className="chico" style={{ textAlign: 'center' }}><Link className="enlace" to="/">Volver al inicio</Link></p>
    </Marco>
  )
}
