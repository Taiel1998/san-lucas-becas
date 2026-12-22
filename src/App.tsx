import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type KeyboardEvent, type ReactNode } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import type { Rol } from './lib/backend'
import { e, fechaHora, ROLES } from './lib/formato'
import { Acceso, ClaveNueva, Portada } from './paginas/publico'
import { usarSesion } from './sesion'
import { Avatar, Confirmar, Dialogo, Marca, Riesgo, usarDatos, Vacio } from './ui'
import { Icono } from './iconos'

// Cada perfil carga solo sus pantallas.
const MODULOS: Record<Rol, ComponentType> = {
  ADMIN_FUNDACION: lazy(() => import('./paginas/admin')),
  BECADO: lazy(() => import('./paginas/becado')),
  POSTULANTE: lazy(() => import('./paginas/postulante')),
  TUTOR_UADE: lazy(() => import('./paginas/tutor')),
  VOLUNTARIO_PASTORAL: lazy(() => import('./paginas/pastoral')),
  VOLUNTARIO_CAMPO: lazy(() => import('./paginas/campo')),
  REFERENTE_UNIVERSITARIO: lazy(() => import('./paginas/referente')),
  ALIADO_ESTRATEGICO: lazy(() => import('./paginas/aliado')),
}
/** [ruta, nombre, grupo en el menú lateral, aparece en la barra inferior del celular] */
type Item = [string, string, string?, boolean?]
const PLEGADO = 'Administración'       // lo que se toca cada tanto: arranca cerrado
const MENU: Record<Rol, Item[]> = {
  ADMIN_FUNDACION: [
    ['/', 'Tablero', 'Becados', true], ['/becados', 'Becados', 'Becados', true], ['/alertas', 'Alertas', 'Becados', true], ['/renovaciones', 'Renovaciones', 'Becados'],
    ['/aspirantes', 'Aspirantes', 'Aspirantes', true], ['/charlas', 'Charlas', 'Aspirantes'], ['/socioambiental', 'Socioambiental', 'Aspirantes'], ['/aliados', 'Aliados', 'Aspirantes'],
    ['/indicadores', 'Indicadores', 'Programa'], ['/cronograma', 'Cronograma', 'Programa'],
    ['/convocatorias', 'Convocatorias', PLEGADO], ['/configuracion', 'Configuración', PLEGADO], ['/usuarios', 'Usuarios', PLEGADO], ['/importar', 'Importar histórico', PLEGADO], ['/auditoria', 'Auditoría', PLEGADO],
  ],
  BECADO: [['/', 'Mi beca', '', true], ['/reporte', 'Reporte', '', true], ['/renovacion', 'Renovación', '', true]],
  POSTULANTE: [['/', 'Mi estado', '', true], ['/postulacion', 'Postulación', '', true], ['/documentos', 'Documentos', '', true], ['/preparacion', 'Preparación', '', true], ['/charla', 'Charla', '', true]],
  TUTOR_UADE: [['/', 'Mi cartera']],
  VOLUNTARIO_PASTORAL: [['/', 'Mi célula']],
  VOLUNTARIO_CAMPO: [['/', 'Mis visitas']],
  REFERENTE_UNIVERSITARIO: [['/', 'Ingreso', '', true], ['/becados', 'Becados', '', true]],
  ALIADO_ESTRATEGICO: [['/', 'Mis referidos']],
}

const ICONOS: Record<string, string> = {
  Tablero: 'tablero', Becados: 'becados', Alertas: 'alertas', Renovaciones: 'renovar', 'Importar histórico': 'subir', Aspirantes: 'personas', Charlas: 'calendario',
  Socioambiental: 'casa', Aliados: 'edificio', Indicadores: 'barras', Cronograma: 'cronograma', Convocatorias: 'bandera', Configuración: 'ajustes', Usuarios: 'persona',
  Auditoría: 'historial', 'Mi beca': 'beca', Reporte: 'reporte', Renovación: 'renovar', 'Mi estado': 'camino', Postulación: 'formulario', Documentos: 'carpeta',
  Preparación: 'libro', Charla: 'calendario', 'Mi cartera': 'personas', 'Mi célula': 'corazon', 'Mis visitas': 'lugar', Ingreso: 'entrar', 'Mis referidos': 'personas',
}

export default function App() {
  const { db, perfil } = usarSesion()
  const { pathname } = useLocation()
  const [enlace, setEnlace] = useState(db.enlaceAbierto)
  useEffect(() => { if (perfil && enlace === 'vencido') setEnlace(undefined) }, [perfil, enlace])
  const primera = useRef(true)
  useEffect(() => {
    window.scrollTo(0, 0)
    if (primera.current) { primera.current = false; return }
    document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true })     // el lector de pantalla anuncia la pantalla nueva
  }, [pathname])
  if (!perfil)
    return (
      <Routes>
        <Route path="/" element={<Portada />} />
        <Route path="/ingresar" element={<Acceso vencido={enlace === 'vencido'} />} />
        <Route path="/registro" element={<Acceso registro />} />
        <Route path="*" element={<Navigate to={enlace ? '/ingresar' : '/'} replace />} />
      </Routes>
    )
  if (enlace === 'clave') return <ClaveNueva listo={() => setEnlace(undefined)} />
  return <Armazon />
}

function Armazon() {
  const { db, perfil, salir } = usarSesion()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const [cajon, setCajon] = useState(false)
  const [reinicia, setReinicia] = useState(false)
  useEffect(() => setCajon(false), [pathname])
  const menu = MENU[perfil!.role]
  const Modulo = MODULOS[perfil!.role]
  const grupos = [...new Set(menu.map((m) => m[2] ?? ''))]
  const abajo = menu.filter((m) => m[3])
  const aqui = menu.find((m) => m[0] === pathname)?.[1] ?? 'San Lucas Becas'
  useEffect(() => { document.title = aqui === 'San Lucas Becas' ? aqui : aqui + ' · San Lucas Becas'; return () => { document.title = 'San Lucas Becas' } }, [aqui])
  const enlaces = (
    <nav className="nav" aria-label="Secciones">
      {grupos.map((g) => {
        const items = menu.filter((m) => (m[2] ?? '') === g)
        const lista = items.map(([a, t]) => <NavLink key={a} to={a} end={a === '/'}><Icono n={ICONOS[t]} />{t}</NavLink>)
        return g === PLEGADO ? <details key={g + items.some((m) => m[0] === pathname)} open={items.some((m) => m[0] === pathname)}><summary>{g}</summary>{lista}</details>
          : <div key={g}>{g && <h2>{g}</h2>}{lista}</div>
      })}
    </nav>
  )
  return (
    <div className="app">
      <a className="boton salto" href="#contenido" onClick={(ev) => { ev.preventDefault(); document.querySelector<HTMLElement>('main')?.focus() }}>Ir al contenido</a>
      {db.modo === 'demo' && (
        <div className="demo" role="region" aria-label="Modo demo">Modo demo, con datos ficticios. <button onClick={() => setReinicia(true)}>Reiniciar datos</button></div>
      )}
      <header className="barra">
        <Marca />
        {perfil!.role === 'ADMIN_FUNDACION' && <Buscador />}
        <div className="quien"><div><b>{perfil!.full_name}</b><span>{ROLES[perfil!.role]}</span></div><Avatar nombre={perfil!.full_name} /></div>
        <Campana />
        <button className="icono-b" onClick={async () => { await salir(); nav('/') }} aria-label="Cerrar sesión" title="Cerrar sesión">
          <Icono n="salir" t={22} />
        </button>
      </header>
      <div className="cuerpo">
        <aside className="lateral">{enlaces}</aside>
        <main id="contenido" className="principal" tabIndex={-1}>
          <Suspense fallback={<div className="cargando"><div className="rueda" /><span>Cargando…</span></div>}><Modulo /></Suspense>
        </main>
      </div>
      {abajo.length > 1 && (
        <nav className="pie-nav" aria-label="Secciones principales">
          {abajo.map(([a, t]) => <NavLink key={a} to={a} end={a === '/'}><Icono n={ICONOS[t]} t={22} />{t}</NavLink>)}
          {menu.length > abajo.length && <button type="button" aria-haspopup="dialog" onClick={() => setCajon(true)}><Icono n="menu" t={22} />Más</button>}
        </nav>
      )}
      {reinicia && <Confirmar titulo="¿Reiniciar la demo?" boton="Reiniciar datos" peligro cerrar={() => setReinicia(false)} accion={async () => db.reiniciarDemo?.()}><p>Se borran los cambios que hiciste.</p></Confirmar>}
      {cajon && <Cajon cerrar={() => setCajon(false)}>{enlaces}</Cajon>}
    </div>
  )
}

/** Menú completo en el celular: un <dialog> atrapa el foco, cierra con Escape y devuelve el foco a «Más». */
function Cajon({ cerrar, children }: { cerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} className="cajon solo-movil" aria-label="Todas las secciones" onCancel={(ev) => { ev.preventDefault(); cerrar() }}>
      <div><div className="fila entre"><Marca /><button className="icono-b" onClick={cerrar} aria-label="Cerrar menú" style={{ fontSize: '1.6rem' }}>×</button></div>{children}</div>
    </dialog>
  )
}

/** Avisos personales: quedan marcados como leídos al cerrar la lista. */
function Campana() {
  const { db } = usarSesion()
  const { pathname } = useLocation()
  const r = usarDatos(() => db.listar<any>('notifications', { orden: 'created_at', desc: true, limite: 30 }), [pathname])
  const [abierto, setAbierto] = useState(false)
  const nuevas = (r.datos ?? []).filter((n) => !n.read_at).length
  const cerrar = async () => { setAbierto(false); if (nuevas) { await db.rpc('marcar_notificaciones_leidas'); r.recargar() } }
  return (
    <>
      <button className="icono-b" onClick={() => setAbierto(true)} aria-label={nuevas ? `Avisos: ${nuevas} sin leer` : 'Avisos'} title="Avisos">
        <Icono n="campana" t={22} />
        {nuevas > 0 && <span className="globo">{nuevas}</span>}
      </button>
      {abierto && (
        <Dialogo titulo="Avisos" cerrar={cerrar}>
          {r.datos?.length ? (
            <ul className="bitacora">{r.datos.map((n) => (
              <li key={n.id} style={n.read_at ? undefined : { borderColor: 'var(--ambar-luz)' }}><time>{fechaHora(n.created_at)}</time><b>{n.title}</b><span className="chico">{n.body}</span></li>))}</ul>
          ) : <Vacio titulo="No tenés avisos">Las novedades aparecen acá.</Vacio>}
        </Dialogo>
      )}
    </>
  )
}

/** El pedido central de la Fundación: escribir un nombre y llegar a toda la historia de esa persona. */
function Buscador() {
  const { db } = usarSesion()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [res, setRes] = useState<any[] | null>(null)
  const turno = useRef(0)
  useEffect(() => {
    if (q.trim().length < 2) { setRes(null); return }
    const n = ++turno.current
    const t = setTimeout(() => db.rpc<any[]>('buscar_personas', { p_q: q }).then((r) => n === turno.current && setRes(r), () => {}), 220)
    return () => clearTimeout(t)
  }, [q, db])
  const mover = (ev: KeyboardEvent<HTMLFormElement>) => {
    const paso = ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0
    if (ev.key === 'Escape') { setQ(''); return ev.currentTarget.querySelector('input')?.focus() }
    if (!paso || !res?.length) return
    ev.preventDefault()
    const puntos = [...ev.currentTarget.querySelectorAll<HTMLElement>('input, li button')]
    puntos[Math.max(0, Math.min(puntos.length - 1, puntos.indexOf(document.activeElement as HTMLElement) + paso))]?.focus()
  }
  const ir = (id: string) => { setQ(''); setRes(null); nav('/persona/' + id) }
  return (
    <form className="buscador" role="search" onKeyDown={mover} onSubmit={(ev) => { ev.preventDefault(); if (res?.[0]) ir(res[0].id) }}>
      <label className="sr" htmlFor="buscar">Buscar a una persona por nombre, DNI o correo</label>
      <Icono n="buscar" />
      <input id="buscar" type="search" autoComplete="off" placeholder="Nombre o DNI" value={q} onChange={(ev) => setQ(ev.target.value)} />
      <span className="sr" role="status">{res && (res.length === 1 ? '1 resultado' : res.length + ' resultados')}</span>
      {res && (
        <ul>
          {res.map((p) => (
            <li key={p.id}><button type="button" onClick={() => ir(p.id)}>
              <b>{p.full_name}</b>
              <span className="mini tenue">{[p.dni && 'DNI ' + p.dni, p.university_name].filter(Boolean).join(', ')}</span>
              <span className="mini">{p.risk_level ? <Riesgo n={p.risk_level} /> : e(p.app_status ?? p.beca_status)}</span>
            </button></li>
          ))}
          {!res.length && <li className="nada">No encontramos a nadie con “{q.trim()}”. Probá con el apellido o el DNI.</li>}
        </ul>
      )}
    </form>
  )
}
