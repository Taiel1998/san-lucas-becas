import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { DOCS, e } from './lib/formato'
import { exportar } from './lib/archivos'
import { FORMATOS, TAMANO_MAX } from './lib/backend'
import { usarSesion } from './sesion'
import { Icono } from './iconos'
import logoChico from './assets/logo-san-lucas-chico.webp'

// ---------- avisos
type Aviso = { id: number; texto: string; mal?: boolean }
const CtxAvisos = createContext<(texto: string, mal?: boolean) => void>(() => {})
export const usarAviso = () => useContext(CtxAvisos)
export function Avisos({ children }: { children: ReactNode }) {
  const [lista, setLista] = useState<Aviso[]>([])
  const avisar = useCallback((texto: string, mal = false) => {
    const id = Date.now() + Math.random()
    setLista((l) => [...l.slice(-2), { id, texto, mal }])      // a lo sumo tres a la vez
    setTimeout(() => setLista((l) => l.filter((a) => a.id !== id)), mal ? 7000 : 3800)
  }, [])
  // Un <dialog> modal tapa todo lo demás: los avisos se muestran como popover para quedar encima.
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = caja.current as any
    if (!el?.showPopover) return
    try { if (el.matches(':popover-open')) el.hidePopover(); if (lista.length) el.showPopover() } catch { /* sin soporte: quedan como capa fija */ }
  }, [lista])
  return (
    <CtxAvisos.Provider value={avisar}>
      {children}
      <div ref={caja} popover="manual" className="avisos" role="status" aria-live="polite">
        {lista.map((a) => <div key={a.id} className={'aviso' + (a.mal ? ' mal' : '')}>{a.texto}</div>)}
      </div>
    </CtxAvisos.Provider>
  )
}

// ---------- datos
export function usarDatos<T>(cargar: () => Promise<T>, deps: unknown[] = []) {
  const [estado, setEstado] = useState<{ datos?: T; error?: string; cargando: boolean }>({ cargando: true })
  const [n, setN] = useState(0)
  useEffect(() => {
    let vivo = true
    setEstado((s) => ({ ...s, cargando: true }))
    cargar().then((datos) => vivo && setEstado({ datos, cargando: false }), (err) => vivo && setEstado({ error: err.message ?? String(err), cargando: false }))
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n])
  return { ...estado, recargar: useCallback(() => setN((x) => x + 1), []) }
}
/** Ejecuta una acción mostrando el resultado; devuelve true si salió bien. */
export function usarAccion() {
  const avisar = usarAviso()
  const [ocupado, setOcupado] = useState(false)
  const hacer = useCallback(async (f: () => Promise<unknown>, ok?: string) => {
    setOcupado(true)
    try { await f(); if (ok) avisar(ok); return true }
    catch (err: any) { avisar(err.message ?? 'No se pudo completar la acción.', true); return false }
    finally { setOcupado(false) }
  }, [avisar])
  return { hacer, ocupado }
}
export function Carga<T>({ r, children }: { r: { datos?: T; error?: string; cargando: boolean }; children: (d: T) => ReactNode }) {
  if (r.error) return <div className="nota rojo" role="alert">No se pudieron cargar los datos. {r.error}</div>
  if (r.datos === undefined) return <div className="cargando"><div className="rueda" /><span>Cargando…</span></div>
  return <>{children(r.datos)}</>
}

// ---------- piezas
export const Encabezado = ({ titulo, bajada, children }: { titulo: string; bajada?: ReactNode; children?: ReactNode }) => (
  <div className="encabezado"><div><h1>{titulo}</h1>{bajada && <p>{bajada}</p>}</div>{children && <div className="fila">{children}</div>}</div>
)
const TONOS: Record<string, string> = {
  VERDE: 'verde', AMARILLO: 'ambar', ROJO: 'rojo', APROBADO: 'verde', RECHAZADO: 'rojo', EN_REVISION: 'ambar', BECABLE: 'verde', EN_DUDA: 'ambar', NO_BECABLE: 'rojo',
  PRE_APROBADO: 'agua', CHARLA_RESERVADA: 'agua', CHARLA_ASISTIDA: 'agua', SOCIOAMBIENTAL_PENDIENTE: 'ambar', DICTAMEN_BECABLE: 'verde', DICTAMEN_EN_DUDA: 'ambar', DICTAMEN_NO_BECABLE: 'rojo',
  INGRESO_EN_EVALUACION: 'agua', ADMITIDO_BECADO: 'verde', ADMITIDO: 'verde', NO_ADMITIDO: 'rojo', NO_INGRESANTE: 'rojo', RECHAZADO_PREFILTRO: 'rojo', BAJA_INASISTENCIA: 'rojo',
  RENOVADA: 'verde', RENOVADA_CONDICIONADA: 'ambar', RENOVADA_CON_CONDICION: 'ambar', NO_RENOVADA: 'rojo', BAJA_ABANDONO: 'rojo', BAJA_VOLUNTARIA: 'rojo', EN_RENOVACION: 'agua', EGRESADO: 'verde',
  BECADO_ACTIVO_VERDE: 'verde', BECADO_SEGUIMIENTO_AMARILLO: 'ambar', BECADO_RIESGO_ROJO: 'rojo',
}
export const Sello = ({ k, children }: { k?: string | null; children?: ReactNode }) => <span className={'sello ' + (TONOS[k ?? ''] ?? '')}>{children ?? e(k)}</span>
export const Riesgo = ({ n, grande }: { n: string; grande?: boolean }) => (
  <span className="riesgo"><span className={'semaforo' + (grande ? ' grande' : '')} data-n={n} aria-hidden="true"><i /><i /><i /></span>{!grande && e(n)}</span>
)
export const Vacio = ({ titulo, children }: { titulo: string; children?: ReactNode }) => <div className="vacio"><b>{titulo}</b>{children}</div>

export function Campo({ etiqueta, ayuda, error, children }: { etiqueta: string; ayuda?: ReactNode; error?: string; children: (p: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode }) {
  const id = useId()
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      {children({ id, 'aria-describedby': ayuda || error ? id + 'd' : undefined, 'aria-invalid': error ? true : undefined })}
      {(error || ayuda) && <span id={id + 'd'} className={error ? 'error' : 'ayuda'}>{error ?? ayuda}</span>}
    </div>
  )
}
export function Escala({ etiqueta, valor, cambiar, bajo = 'Muy bajo', alto = 'Muy alto' }: { etiqueta: string; valor: number | null; cambiar: (n: number) => void; bajo?: string; alto?: string }) {
  const nombre = useId()
  return (
    <fieldset className="campo">
      <legend className="titulo">{etiqueta}</legend>
      <div className="escala">{[1, 2, 3, 4, 5].map((n) => <label key={n}><input type="radio" name={nombre} checked={valor === n} onChange={() => cambiar(n)} /><span>{n}</span></label>)}</div>
      <div className="extremos"><span>{bajo}</span><span>{alto}</span></div>
    </fieldset>
  )
}
export function Dialogo({ titulo, cerrar, ancho, children }: { titulo: string; cerrar: () => void; ancho?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} className={ancho ? 'ancho' : ''} onCancel={(ev) => { ev.preventDefault(); cerrar() }} onClick={(ev) => ev.target === ref.current && cerrar()} aria-label={titulo}>
      <header><h2>{titulo}</h2><button className="cerrar" onClick={cerrar} aria-label="Cerrar">×</button></header>
      <div>{children}</div>
    </dialog>
  )
}
export function Pestanas<T extends string>({ opciones, valor, cambiar }: { opciones: [T, string][]; valor: T; cambiar: (v: T) => void }) {
  return <div className="pestanas" role="tablist">{opciones.map(([k, t]) => <button key={k} role="tab" aria-selected={valor === k} onClick={() => cambiar(k)}>{t}</button>)}</div>
}
export type Col<T> = { t: string; v: (f: T) => ReactNode; num?: boolean }
export function Tabla<T>({ cols, filas, clave, alAbrir, vacio }: { cols: Col<T>[]; filas: T[]; clave: (f: T) => string; alAbrir?: (f: T) => void; vacio: ReactNode }) {
  if (!filas.length) return <>{vacio}</>
  return (
    <table className="tabla">
      <thead><tr>{cols.map((c) => <th key={c.t} className={c.num ? 'num' : ''}>{c.t}</th>)}</tr></thead>
      <tbody>
        {filas.map((f) => (
          <tr key={clave(f)} className={alAbrir ? 'clic' : ''} onClick={alAbrir && (() => alAbrir(f))} tabIndex={alAbrir ? 0 : undefined}
            onKeyDown={alAbrir && ((ev) => { if (ev.key === 'Enter' && ev.target === ev.currentTarget) alAbrir(f) })}>
            {cols.map((c) => <td key={c.t} data-t={c.t} className={c.num ? 'num' : ''}>{c.v(f)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
export function Exportar({ nombre, titulo, columnas, filas }: { nombre: string; titulo: string; columnas: string[]; filas: () => unknown[][] }) {
  const { hacer } = usarAccion()
  return (
    <div className="descargar" role="group" aria-label="Descargar">
      <span className="mini tenue">Descargar</span>
      {(['csv', 'xlsx', 'pdf'] as const).map((f) => (
        <button key={f} aria-label={'Descargar ' + f.toUpperCase()} onClick={() => hacer(() => exportar(f, nombre, titulo, columnas, filas()), 'Descarga lista.')}>{f === 'xlsx' ? 'Excel' : f.toUpperCase()}</button>
      ))}
    </div>
  )
}
/** Resultado fila por fila de una importación. */
export function Resultado({ filas }: { filas: { fila: number; ok: boolean; mensaje: string }[] }) {
  const mal = filas.filter((f) => !f.ok)
  return (
    <div className="pila" style={{ '--g': '10px' } as any}>
      <div className={'nota ' + (mal.length ? 'ambar' : 'verde')}>Se cargaron {filas.length - mal.length} de {filas.length} filas.{mal.length > 0 && ' Corregí las que siguen y volvé a subir solo esas.'}</div>
      {mal.length > 0 && <ul className="chico pila" style={{ '--g': '4px' } as any}>{mal.map((f) => <li key={f.fila}><b>Fila {f.fila + 1}:</b> {f.mensaje}</li>)}</ul>}
    </div>
  )
}

// ---------- más piezas
export const Marca = ({ a = '/', grande }: { a?: string; grande?: boolean }) => (
  <Link to={a} className={'marca' + (grande ? ' grande' : '')} aria-label="San Lucas Becas, Fundación Pastoral Universitaria San Lucas">
    <img src={logoChico} alt="" width="34" height="44" />
    <span><b>San Lucas Becas</b><small>Fundación Pastoral Universitaria</small></span>
  </Link>
)
/** Círculo con las iniciales; el color sale del nombre para que cada persona conserve el suyo. */
export const Avatar = ({ nombre, grande }: { nombre: string; grande?: boolean }) => {
  const p = nombre.trim().split(/\s+/)
  const ini = ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase()
  return <span className={'avatar' + (grande ? ' grande' : '')} data-c={[...nombre].reduce((a, c) => a + c.charCodeAt(0), 0) % 3} aria-hidden="true">{ini}</span>
}
export const Persona = ({ nombre, children }: { nombre: string; children?: ReactNode }) => (
  <span className="con-avatar"><Avatar nombre={nombre} /><span style={{ display: 'grid', minWidth: 0 }}><b>{nombre}</b>{children && <span className="mini tenue">{children}</span>}</span></span>
)
export const Kpi = ({ icono, tono = '', valor, texto, a, rojo }: { icono: string; tono?: string; valor: ReactNode; texto: string; a?: string; rojo?: boolean }) => {
  const c = <><span className={'ficha-i ' + tono}><Icono n={icono} t={22} /></span><div><b className="cifra" style={rojo ? { color: 'var(--rojo)' } : undefined}>{valor}</b><span>{texto}</span></div></>
  return a ? <Link to={a} className="panel kpi">{c}</Link> : <div className="panel kpi">{c}</div>
}
/** Avance contra una meta, en forma de anillo. */
export const Anillo = ({ valor, meta, centro, texto, detalle, tono }: { valor: number; meta: number; centro: ReactNode; texto: string; detalle?: string; tono?: 'a' | 'r' | 'azul' }) => {
  const largo = 2 * Math.PI * 44, pct = Math.max(0, Math.min(1, valor / (meta || 1)))
  return (
    <div className="anillo" data-t={tono} role="img" aria-label={`${texto}: ${valor} de ${meta}`}>
      <svg viewBox="0 0 104 104" aria-hidden="true"><circle cx="52" cy="52" r="44" /><circle cx="52" cy="52" r="44" strokeDasharray={largo} strokeDashoffset={largo * (1 - pct)} /></svg>
      <div className="centro"><b>{centro}</b></div>
      <span>{texto}{detalle && <small>{detalle}</small>}</span>
    </div>
  )
}
export const Datos = ({ pares }: { pares: [string, ReactNode][] }) => (
  <dl className="dl">{pares.filter(([, v]) => v !== undefined).map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v ?? 'Sin dato'}</dd></div>)}</dl>
)
export function SiNo({ etiqueta, valor, cambiar, ayuda }: { etiqueta: string; valor: boolean | null | undefined; cambiar: (v: boolean) => void; ayuda?: string }) {
  const nombre = useId()
  return (
    <fieldset className="campo">
      <legend className="titulo">{etiqueta}</legend>
      <div className="sino">{([[true, 'Sí'], [false, 'No']] as const).map(([v, t]) => (
        <label key={t} className="opcion"><input type="radio" name={nombre} checked={valor === v} onChange={() => cambiar(v)} />{t}</label>))}</div>
      {ayuda && <span className="ayuda">{ayuda}</span>}
    </fieldset>
  )
}
/** Barra de avance contra una meta. */
export const Medidor = ({ valor, meta, tono }: { valor: number; meta: number; tono?: 'v' | 'a' | 'r' }) => (
  <div className="medidor" role="img" aria-label={`${valor} de ${meta}`}><i className={tono} style={{ width: Math.max(0, Math.min(100, (100 * valor) / (meta || 1))) + '%' }} /></div>
)
/** Estado de un formulario que se guarda en el dispositivo mientras se escribe (sirve sin conexión). */
export function usarBorrador<T extends object>(clave: string, inicial: T) {
  const [v, setV] = useState<T>(() => { try { return { ...inicial, ...JSON.parse(localStorage.getItem(clave) ?? '{}') } } catch { return inicial } })
  const [hora, setHora] = useState<string | null>(() => (localStorage.getItem(clave) ? 'antes' : null))
  const cambiar = (p: Partial<T>) => {
    const n = { ...v, ...p }
    setV(n)
    try { localStorage.setItem(clave, JSON.stringify(n)) } catch { /* almacenamiento lleno: sigue en memoria */ }
    setHora(new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }))
  }
  const limpiar = () => { localStorage.removeItem(clave); setHora(null) }
  return { v, cambiar, limpiar, hora }
}

export type Doc = { id: string; doc_type: string; status: string; file_name: string | null; storage_path: string | null; reviewer_notes: string | null }
/** Lista de documentos: quien los debe los sube; la Fundación los revisa. */
export function Documentos({ docs, revisar, alCambiar }: { docs: Doc[]; revisar?: boolean; alCambiar: () => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const [corrige, setCorrige] = useState<Doc | null>(null)
  const [nota, setNota] = useState('')
  const subir = (d: Doc, archivo?: File) => archivo && hacer(async () => {
    if (!FORMATOS.includes(archivo.type)) throw new Error('El archivo tiene que ser PDF, JPG o PNG.')
    if (archivo.size > TAMANO_MAX) throw new Error('El archivo pesa más de 5 MB. Probá con una foto más liviana.')
    const ruta = await db.subir(archivo, d.id)
    await db.rpc('registrar_documento', { p_id: d.id, p_path: ruta, p_name: archivo.name })
    alCambiar()
  }, 'Documento enviado a revisión.')
  const ver = (d: Doc) => hacer(async () => { window.open(await db.enlace(d.storage_path!), '_blank', 'noopener') })
  const resolver = (d: Doc, ok: boolean, notas: string | null) => hacer(async () => {
    await db.rpc('revisar_documento', { p_id: d.id, p_ok: ok, p_notes: notas })
    setCorrige(null); setNota(''); alCambiar()
  }, ok ? 'Documento aprobado.' : 'Se pidió la corrección.')
  if (!docs.length) return <p className="tenue chico">No hay documentos pedidos.</p>
  return (
    <>
      <ul className="docs">
        {docs.map((d) => (
          <li key={d.id}>
            <div className="crece">
              <b>{DOCS[d.doc_type] ?? d.doc_type}</b>
              {d.file_name && <span className="mini tenue">{d.file_name}</span>}
              {d.status === 'RECHAZADO' && d.reviewer_notes && <span className="error">Para corregir: {d.reviewer_notes}</span>}
            </div>
            <Sello k={d.status} />
            <div className="fila" style={{ '--g': '6px' } as any}>
              {d.storage_path && <button className="boton borde chico" disabled={ocupado} onClick={() => ver(d)}>Ver</button>}
              {!revisar && d.status !== 'APROBADO' && (
                <label className="boton borde chico">{d.storage_path ? 'Reemplazar' : 'Subir archivo'}
                  <input type="file" className="sr" accept="application/pdf,image/jpeg,image/png" disabled={ocupado} onChange={(ev) => { subir(d, ev.target.files?.[0]); ev.target.value = '' }} />
                </label>)}
              {revisar && d.status === 'EN_REVISION' && <>
                <button className="boton agua chico" disabled={ocupado} onClick={() => resolver(d, true, null)}>Aprobar</button>
                <button className="boton peligro chico" disabled={ocupado} onClick={() => setCorrige(d)}>Pedir corrección</button>
              </>}
            </div>
          </li>
        ))}
      </ul>
      {corrige && (
        <Dialogo titulo={'Pedir corrección: ' + (DOCS[corrige.doc_type] ?? corrige.doc_type)} cerrar={() => setCorrige(null)}>
          <form className="pila" onSubmit={(ev) => { ev.preventDefault(); resolver(corrige, false, nota) }}>
            <Campo etiqueta="¿Qué tiene que corregir?" ayuda="La persona lo lee tal cual lo escribas.">{(p) => <textarea {...p} value={nota} onChange={(ev) => setNota(ev.target.value)} required />}</Campo>
            <button className="boton" disabled={ocupado}>Enviar pedido</button>
          </form>
        </Dialogo>)}
    </>
  )
}
