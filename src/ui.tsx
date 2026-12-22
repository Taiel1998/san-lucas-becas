import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { DOCS, e, leerMonto, pesos } from './lib/formato'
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

// ---------- formularios: el error queda escrito en el campo que hay que corregir
const CtxErrores = createContext<Record<string, string>>({})
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
const claveDe = (el: Control) => el.name || el.id
function loQueFalta(el: Control) {
  const v = el.validity
  if (v.valueMissing) return el.tagName === 'SELECT' || el.type === 'radio' ? 'Elegí una opción.' : el.type === 'checkbox' ? 'Marcalo para seguir.' : 'Completá este dato.'
  if (v.typeMismatch && el.type === 'email') return 'Revisá el correo. Tiene que ser como nombre@correo.com.'
  if (v.tooShort) return `Escribí al menos ${(el as HTMLInputElement).minLength} caracteres.`
  return el.validationMessage
}
/** Formulario que marca lo que falta en cada campo y lleva el foco al primero.
 *  `revisar` suma controles propios (por nombre de campo) y `ubicar` dice a qué campo corresponde un error de la base. */
export function Form({ enviar, ok, revisar, ubicar = [], children, className = 'pila', style }: {
  enviar: () => Promise<unknown>; ok?: string; revisar?: () => Record<string, string>; ubicar?: [RegExp, string][]
  children: (ocupado: boolean) => ReactNode; className?: string; style?: object
}) {
  const ref = useRef<HTMLFormElement>(null)
  const avisar = usarAviso()
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [general, setGeneral] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [intento, setIntento] = useState(0)
  useEffect(() => {
    if (!intento) return
    const el = ref.current?.querySelector<HTMLElement>('.campo.mal :is(input, select, textarea)') ?? ref.current?.querySelector<HTMLElement>('.error-general')
    el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'center' })
  }, [intento])
  const fallar = (campos: Record<string, string>, resto = '') => { setErrores(campos); setGeneral(resto); setIntento((n) => n + 1) }
  const alEnviar = async () => {
    const mal: Record<string, string> = {}
    for (const el of [...ref.current!.elements] as Control[]) if (el.willValidate && !el.validity.valid && !mal[claveDe(el)]) mal[claveDe(el)] = loQueFalta(el)
    for (const [k, m] of Object.entries(revisar?.() ?? {})) if (m && !mal[k]) mal[k] = m
    if (Object.keys(mal).length) return fallar(mal)
    setErrores({}); setGeneral(''); setOcupado(true)
    try { await enviar(); if (ok) avisar(ok) }
    catch (err: any) {
      const m = err.message ?? 'No se pudo guardar. Probá de nuevo.', campo = ubicar.find(([r]) => r.test(m))?.[1]
      if (campo && ref.current?.elements.namedItem(campo)) fallar({ [campo]: m }); else fallar({}, m)
    }
    finally { setOcupado(false) }
  }
  return (
    <CtxErrores.Provider value={errores}>
      <form ref={ref} className={className} style={style} noValidate onSubmit={(ev) => { ev.preventDefault(); ev.stopPropagation(); if (!ocupado) alEnviar() }}
        onChange={(ev) => { const k = claveDe(ev.target as unknown as Control); if (errores[k]) setErrores(({ [k]: _, ...o }) => o); if (general) setGeneral('') }}>
        {children(ocupado)}
        {general && <p className="nota rojo error-general" role="alert" tabIndex={-1}>{general}</p>}
      </form>
    </CtxErrores.Provider>
  )
}
export function Campo({ etiqueta, ayuda, error, n, children }: { etiqueta: string; ayuda?: ReactNode; error?: string; n?: string; children: (p: { id: string; name?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode }) {
  const id = useId()
  const mal = useContext(CtxErrores)[n ?? id] ?? error
  return (
    <div className={'campo' + (mal ? ' mal' : '')}>
      <label htmlFor={id}>{etiqueta}</label>
      {children({ id, name: n, 'aria-describedby': ayuda || mal ? id + 'd' : undefined, 'aria-invalid': mal ? true : undefined })}
      {(mal || ayuda) && <span id={id + 'd'} className={mal ? 'error' : 'ayuda'}>{mal ?? ayuda}</span>}
    </div>
  )
}
/** Clave con botón para verla mientras se escribe. */
export function Clave({ etiqueta, ayuda, autoComplete, valor, cambiar }: { etiqueta: string; ayuda?: string; autoComplete: string; valor: string; cambiar: (ev: { target: { value: string } }) => void }) {
  const [ver, setVer] = useState(false)
  return (
    <Campo etiqueta={etiqueta} n="clave" ayuda={ayuda}>{(p) => (
      <span className="con-boton"><input {...p} type={ver ? 'text' : 'password'} autoComplete={autoComplete} value={valor} onChange={cambiar} required autoCapitalize="none" spellCheck={false} />
        <button type="button" aria-pressed={ver} onClick={() => setVer(!ver)}>{ver ? 'Ocultar' : 'Mostrar'}</button></span>)}</Campo>
  )
}
/** Monto en pesos: muestra debajo el valor que se va a guardar. */
export function Monto({ etiqueta, n, ayuda, valor, cambiar }: { etiqueta: string; n: string; ayuda: string; valor: string | number; cambiar: (t: string) => void }) {
  const leido = leerMonto(valor)
  return (
    <Campo etiqueta={etiqueta} n={n} ayuda={leido == null ? ayuda : <>Son <b>{pesos(leido)}</b> por mes.</>}>{(p) => (
      <input {...p} inputMode="decimal" required placeholder="950.000" value={valor} onChange={(ev) => cambiar(ev.target.value)} />)}</Campo>
  )
}
/** Grupo de opciones con su error: tipo de vivienda, recomendación. */
export function Grupo({ etiqueta, n, ayuda, children }: { etiqueta: string; n: string; ayuda?: ReactNode; children: ReactNode }) {
  const mal = useContext(CtxErrores)[n]
  const id = useId()
  return (
    <fieldset className={'campo' + (mal ? ' mal' : '')} aria-describedby={mal || ayuda ? id : undefined}>
      <legend className="titulo">{etiqueta}</legend>
      {children}
      {(mal || ayuda) && <span id={id} className={mal ? 'error' : 'ayuda'}>{mal ?? ayuda}</span>}
    </fieldset>
  )
}
export function Escala({ etiqueta, valor, cambiar, bajo = 'Muy bajo', alto = 'Muy alto', n }: { etiqueta: string; valor: number | null; cambiar: (n: number) => void; bajo?: string; alto?: string; n?: string }) {
  const propio = useId(), nombre = n ?? propio
  return (
    <Grupo etiqueta={etiqueta} n={nombre}>
      <div className="escala">{[1, 2, 3, 4, 5].map((x) => <label key={x}><input type="radio" name={nombre} required={!!n} checked={valor === x} onChange={() => cambiar(x)} /><span>{x}</span></label>)}</div>
      <div className="extremos"><span>{bajo}</span><span>{alto}</span></div>
    </Grupo>
  )
}
/** Pide confirmación antes de algo que avisa a varias personas o no se puede deshacer. */
export function Confirmar({ titulo, children, boton, peligro, ok, accion, cerrar }: { titulo: string; children: ReactNode; boton: string; peligro?: boolean; ok?: string; accion: () => Promise<unknown>; cerrar: () => void }) {
  const { hacer, ocupado } = usarAccion()
  return (
    <Dialogo titulo={titulo} cerrar={cerrar}>
      <div className="pila">
        <div>{children}</div>
        <div className="fila"><button className={'boton' + (peligro ? ' peligro' : '')} disabled={ocupado} onClick={async () => { if (await hacer(accion, ok)) cerrar() }}>{boton}</button>
          <button className="boton borde" disabled={ocupado} onClick={cerrar}>Cancelar</button></div>
      </div>
    </Dialogo>
  )
}
export function Dialogo({ titulo, cerrar, ancho, children }: { titulo: string; cerrar: () => void; ancho?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  // de disposición, para cerrar antes de que React lo saque de la página: así el foco vuelve al botón que lo abrió
  useLayoutEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); d.querySelector<HTMLElement>('h2')?.focus(); return () => d.close() }, [])
  return (
    <dialog ref={ref} className={ancho ? 'ancho' : ''} onCancel={(ev) => { ev.preventDefault(); cerrar() }} onClick={(ev) => ev.target === ref.current && cerrar()} aria-label={titulo}>
      <header><h2 tabIndex={-1}>{titulo}</h2><button className="cerrar" onClick={cerrar} aria-label="Cerrar">×</button></header>
      <div>{children}</div>
    </dialog>
  )
}
export function Pestanas<T extends string>({ opciones, valor, cambiar }: { opciones: [T, string][]; valor: T; cambiar: (v: T) => void }) {
  const mover = (ev: KeyboardEvent<HTMLDivElement>) => {
    const paso = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0
    if (!paso) return
    const i = (opciones.findIndex(([k]) => k === valor) + paso + opciones.length) % opciones.length
    cambiar(opciones[i][0]); (ev.currentTarget.children[i] as HTMLElement).focus()
  }
  return <div className="pestanas" role="tablist" onKeyDown={mover}>{opciones.map(([k, t]) => <button key={k} role="tab" aria-selected={valor === k} tabIndex={valor === k ? 0 : -1} onClick={() => cambiar(k)}>{t}</button>)}</div>
}
/** `pc`: la columna se muestra solo en pantallas anchas. */
export type Col<T> = { t: string; v: (f: T) => ReactNode; num?: boolean; pc?: boolean }
export function Tabla<T>({ cols, filas, clave, alAbrir, vacio }: { cols: Col<T>[]; filas: T[]; clave: (f: T) => string; alAbrir?: (f: T) => void; vacio: ReactNode }) {
  if (!filas.length) return <>{vacio}</>
  const principal = cols.find((c) => !c.num)      // la celda que lleva el botón para abrir la fila
  return (
    <table className="tabla">
      <thead><tr>{cols.map((c) => <th key={c.t} className={c.num ? 'num' : ''}>{c.t || <span className="sr">Acción</span>}</th>)}</tr></thead>
      <tbody>
        {filas.map((f) => (
          <tr key={clave(f)} className={alAbrir ? 'clic' : ''} onClick={alAbrir && (() => alAbrir(f))}>
            {cols.map((c) => {
              const v = c.v(f), nada = v == null || v === '' || v === false
              return <td key={c.t} data-t={c.t} className={(c.num ? 'num' : '') + (nada ? ' nada' : '') + (c.pc ? ' pc' : '')}>
                <div className="celda">{alAbrir && c === principal ? <button type="button" className="abrir" onClick={(ev) => { ev.stopPropagation(); alAbrir(f) }}><span>{v}</span></button> : v}</div></td>
            })}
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
export function SiNo({ etiqueta, valor, cambiar, ayuda, n }: { etiqueta: string; valor: boolean | null | undefined; cambiar: (v: boolean) => void; ayuda?: string; n?: string }) {
  const propio = useId(), nombre = n ?? propio
  return (
    <Grupo etiqueta={etiqueta} n={nombre} ayuda={ayuda}>
      <div className="sino">{([[true, 'Sí'], [false, 'No']] as const).map(([v, t]) => (
        <label key={t} className="opcion"><input type="radio" name={nombre} required={!!n} checked={valor === v} onChange={() => cambiar(v)} />{t}</label>))}</div>
    </Grupo>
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
  const [subiendo, setSubiendo] = useState('')
  const nombre = (d: Doc) => DOCS[d.doc_type] ?? d.doc_type
  const subir = (d: Doc, archivo?: File) => archivo && (setSubiendo(d.id), hacer(async () => {
    if (!FORMATOS.includes(archivo.type)) throw new Error('El archivo tiene que ser PDF, JPG o PNG.')
    if (archivo.size > TAMANO_MAX) throw new Error('El archivo pesa más de 5 MB. Probá con una foto más liviana.')
    const ruta = await db.subir(archivo, d.id)
    await db.rpc('registrar_documento', { p_id: d.id, p_path: ruta, p_name: archivo.name })
    alCambiar()
  }, 'Documento enviado a revisión.').finally(() => setSubiendo('')))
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
              <b>{nombre(d)}</b>
              {d.file_name && <span className="mini tenue">{d.file_name}</span>}
              {d.status === 'RECHAZADO' && d.reviewer_notes && <span className="error">Para corregir: {d.reviewer_notes}</span>}
            </div>
            <Sello k={d.status} />
            <div className="fila" style={{ '--g': '6px' } as any}>
              {d.storage_path && <button className="boton borde chico" disabled={ocupado} aria-label={'Ver ' + nombre(d)} onClick={() => ver(d)}>Ver</button>}
              {!revisar && d.status !== 'APROBADO' && (
                <label className="boton borde chico" aria-busy={subiendo === d.id}>{subiendo === d.id ? 'Subiendo…' : d.storage_path ? 'Reemplazar' : 'Subir archivo'}
                  <input type="file" className="sr" aria-label={(d.storage_path ? 'Reemplazar: ' : 'Subir archivo: ') + nombre(d)} accept="application/pdf,image/jpeg,image/png" disabled={ocupado} onChange={(ev) => { subir(d, ev.target.files?.[0]); ev.target.value = '' }} />
                </label>)}
              {revisar && d.status === 'EN_REVISION' && <>
                <button className="boton agua chico" disabled={ocupado} aria-label={'Aprobar ' + nombre(d)} onClick={() => resolver(d, true, null)}>Aprobar</button>
                <button className="boton peligro chico" disabled={ocupado} aria-label={'Pedir corrección: ' + nombre(d)} onClick={() => setCorrige(d)}>Pedir corrección</button>
              </>}
            </div>
          </li>
        ))}
      </ul>
      {corrige && (
        <Dialogo titulo={'Pedir corrección: ' + nombre(corrige)} cerrar={() => setCorrige(null)}>
          <form className="pila" onSubmit={(ev) => { ev.preventDefault(); resolver(corrige, false, nota) }}>
            <Campo etiqueta="¿Qué tiene que corregir?" ayuda="La persona lo lee tal cual lo escribas.">{(p) => <textarea {...p} value={nota} onChange={(ev) => setNota(ev.target.value)} required />}</Campo>
            <button className="boton" disabled={ocupado}>Enviar pedido</button>
          </form>
        </Dialogo>)}
    </>
  )
}
