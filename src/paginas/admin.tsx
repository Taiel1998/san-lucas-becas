import { useMemo, useState } from 'react'
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { exportar, leerPlanilla, type Fila } from '../lib/archivos'
import { cartaExcepcion } from '../lib/carta'
import { ALERTAS, dia, diaCorto, diasHasta, e, nota, REGLAS } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Campo, Carga, Confirmar, Dialogo, Documentos, Encabezado, Exportar, Kpi, Medidor, Persona, Pestanas, Resultado, Riesgo, Sello, Tabla, usarAccion, usarDatos, Vacio } from '../ui'
import { Aliados, Aspirantes, Charlas, Indicadores, Socioambiental } from './admin-aspirantes'
import { Legajo, PlanAlerta } from './admin-legajo'
import { Auditoria, Configuracion, Convocatorias, Cronograma, Usuarios } from './admin-programa'

export default function Admin() {
  return (
    <Routes>
      <Route path="/" element={<Tablero />} />
      <Route path="/becados" element={<Becados />} />
      <Route path="/persona/:id" element={<Legajo />} />
      <Route path="/alertas" element={<Alertas />} />
      <Route path="/renovaciones" element={<Renovaciones />} />
      <Route path="/importar" element={<Importar />} />
      <Route path="/aspirantes" element={<Aspirantes />} />
      <Route path="/charlas" element={<Charlas />} />
      <Route path="/socioambiental" element={<Socioambiental />} />
      <Route path="/aliados" element={<Aliados />} />
      <Route path="/indicadores" element={<Indicadores />} />
      <Route path="/cronograma" element={<Cronograma />} />
      <Route path="/convocatorias" element={<Convocatorias />} />
      <Route path="/configuracion" element={<Configuracion />} />
      <Route path="/usuarios" element={<Usuarios />} />
      <Route path="/auditoria" element={<Auditoria />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

// ------------------------------------------------------------------ Tablero macro (4.1)
type Ret = { dim: string; clave: string; total: number; continuan: number; pct: number; verde: number; amarillo: number; rojo: number }
const DIM: [string, string][] = [['universidad', 'Por universidad'], ['cohorte', 'Por cohorte'], ['anio', 'Por año de cursada']]

/** Una fila de la comparación: cómo está hoy cada becado que alguna vez entró al grupo. */
function Tira({ x }: { x: Ret }) {
  const egresados = x.continuan - x.verde - x.amarillo - x.rojo, bajas = x.total - x.continuan
  const partes: [string, number, string][] = [['v', x.verde, 'en regla'], ['a', x.amarillo, 'en seguimiento preventivo'], ['r', x.rojo, 'con alerta crítica'], ['b', egresados, 'egresados'], ['c', bajas, 'bajas']]
  return (
    <div className="tira" role="img" aria-label={partes.filter((p) => p[1]).map((p) => `${p[1]} ${p[2]}`).join(', ')}>
      {partes.map(([c, n, t], i) => n > 0 && <i key={i} className={c} style={{ flex: n }} title={`${n} ${t}`}>{n}</i>)}
    </div>
  )
}

function Tablero() {
  const { db } = usarSesion()
  const r = usarDatos(() => db.rpc<any>('tablero_retencion'))
  const [dim, setDim] = useState('universidad')
  return (
    <Carga r={r}>{(d) => {
      const ret: Ret[] = d.retencion
      const grupo = (k: string) => ret.find((x) => x.dim === 'grupo' && x.clave === k)
      const uade = grupo('UADE'), otras = grupo('OTRAS')
      const todos = ret.filter((x) => x.dim === 'grupo')
      const suma = (k: keyof Ret) => todos.reduce((a, x) => a + Number(x[k]), 0)
      const filas = ret.filter((x) => x.dim === dim)
      const criticas = d.alertas.filter((a: any) => a.severity === 'ROJO').reduce((a: number, x: any) => a + x.n, 0)
      return (
        <>
          <Encabezado titulo="Tablero de retención">
            <Exportar nombre="retencion" titulo="Retención de becados" columnas={['Dimensión', 'Grupo', 'Becados', 'Continúan', 'Retención %', 'En regla', 'Seguimiento preventivo', 'Alerta crítica']}
              filas={() => ret.map((x) => [x.dim, x.clave, x.total, x.continuan, x.pct, x.verde, x.amarillo, x.rojo])} />
          </Encabezado>
          <div className="grilla kpis" style={{ '--min': '190px', marginBottom: 20 } as any}>
            <Kpi icono="becados" tono="indigo" valor={suma('verde') + suma('amarillo') + suma('rojo')} texto="becados cursando hoy" />
            <Kpi icono="tendencia" valor={Math.round((100 * suma('continuan')) / (suma('total') || 1)) + ' %'} texto="retención general" />
            <Kpi icono="alertas" tono="rojo" valor={criticas} texto="alertas críticas abiertas" a="/alertas" rojo={criticas > 0} />
            <Kpi icono="reloj" tono="ambar" valor={suma('amarillo')} texto="en seguimiento preventivo" />
          </div>

          <section className="panel pila" style={{ marginBottom: 20 }}>
            <h2>UADE frente a las demás universidades</h2>
            <div className="comparacion">
              {([['UADE', uade], ['Otras universidades', otras]] as [string, Ret | undefined][]).map(([t, x]) => x && (
                <div key={t} className="renglon"><b>{t}<br /><span className="mini tenue" style={{ fontWeight: 400 }}>{x.total} becados</span></b><Tira x={x} /><span className="pct">{x.pct} %</span></div>
              ))}
            </div>
            <div className="leyenda">
              <span><i style={{ background: 'var(--verde)' }} />En regla</span><span><i style={{ background: 'var(--ambar-luz)' }} />Seguimiento preventivo</span>
              <span><i style={{ background: 'var(--rojo)' }} />Alerta crítica</span><span><i style={{ background: 'var(--tinta-3)' }} />Egresados</span><span><i style={{ background: '#d5d9e6' }} />Bajas y no renovados</span>
            </div>
          </section>

          <div className="pila" style={{ '--g': '20px' } as any}>
            <details className="panel liso mas">
              <summary>Retención en detalle</summary>
              <div style={{ padding: '0 18px' }}><Pestanas opciones={DIM as any} valor={dim} cambiar={setDim} /></div>
              <Tabla filas={filas} clave={(x) => x.clave} vacio={<Vacio titulo="Sin datos" />} cols={[
                { t: dim === 'anio' ? 'Año de cursada' : dim === 'cohorte' ? 'Cohorte' : 'Universidad', v: (x) => <b>{dim === 'anio' ? x.clave + '.º año' : x.clave}</b> },
                { t: 'Becados', v: (x) => x.total, num: true }, { t: 'Continúan', v: (x) => x.continuan, num: true }, { t: 'Retención', v: (x) => x.pct + ' %', num: true },
                { t: 'En regla', v: (x) => x.verde, num: true }, { t: 'Seguimiento preventivo', v: (x) => x.amarillo, num: true }, { t: 'Alerta crítica', v: (x) => x.rojo, num: true },
              ]} />
            </details>
            <div className="grilla" style={{ '--min': '340px', '--g': '20px', alignItems: 'start' } as any}>
              <section className="panel pila">
                <h2>Entrega de reportes</h2>
                {d.periodos.map((p: any) => (
                  <div key={p.id} className="meta">
                    <div><span>{p.name}<br /><span className="mini tenue">{diasHasta(p.due_at) >= 0 ? 'Vence' : 'Venció'} el {dia(p.due_at)}</span></span><b>{p.entregados} de {p.esperados}</b></div>
                    <Medidor valor={p.entregados} meta={p.esperados} tono={p.entregados >= p.esperados ? 'v' : diasHasta(p.due_at) < 0 ? 'a' : undefined} />
                    <span className="mini tenue">Fichas de tutores UADE: {p.fichas_tutor} de {p.fichas_esperadas}</span>
                  </div>
                ))}
              </section>
              <section className="panel pila" style={{ '--g': '10px' } as any}>
                <h2>Alertas abiertas por tipo</h2>
                {d.alertas.length ? (
                  <ul className="pila" style={{ '--g': '8px' } as any}>{d.alertas.map((a: any) => (
                    <li key={a.tipo + a.severity} className="fila entre chico"><span>{ALERTAS[a.tipo]}</span><span className="fila" style={{ '--g': '8px' } as any}><Sello k={a.severity} /><b>{a.n}</b></span></li>))}</ul>
                ) : <p className="tenue chico">No hay alertas abiertas.</p>}
                <div><Link className="boton borde chico" to="/alertas">Ver la bandeja</Link></div>
              </section>
            </div>
          </div>
        </>
      )
    }}</Carga>
  )
}

// ------------------------------------------------------------------ Becados
function Becados() {
  const { db } = usarSesion()
  const nav = useNavigate()
  const r = usarDatos(() => db.rpc<any[]>('lista_becados'))
  const [f, setF] = useState({ q: '', uni: '', riesgo: '', estado: 'ACTIVOS' })
  return (
    <Carga r={r}>{(lista) => {
      const unis = [...new Set(lista.map((x) => x.university_name))].sort()
      const fuera = (x: any) => ['NO_RENOVADA', 'EGRESADO', 'BAJA_ABANDONO'].includes(x.status)
      const filas = lista.filter((x) => (!f.q || (x.full_name + ' ' + x.dni).toLowerCase().includes(f.q.toLowerCase())) && (!f.uni || x.university_name === f.uni)
        && (!f.riesgo || (x.risk_level === f.riesgo && !fuera(x))) && (f.estado === 'TODOS' || (f.estado === 'ACTIVOS') !== fuera(x)))
      return (
        <>
          <Encabezado titulo="Becados" bajada={`${filas.length} de ${lista.length} personas`}>
            <Exportar nombre="becados" titulo="Becados" columnas={['Nombre', 'DNI', 'Correo', 'Universidad', 'Carrera', 'Cohorte', 'Año', 'Beca %', 'Promedio', 'Estado', 'Semáforo', 'Alertas abiertas', 'Tutor', 'Voluntario']}
              filas={() => filas.map((x) => [x.full_name, x.dni, x.email, x.university_name, x.career_name, x.cohort_year, x.study_year, x.scholarship_pct, x.gpa, e(x.status), e(x.risk_level), x.open_alerts, x.tutor_name ?? '', x.volunteer_name ?? ''])} />
          </Encabezado>
          <div className="filtros">
            <Campo etiqueta="Nombre o DNI">{(p) => <input {...p} type="search" value={f.q} onChange={(ev) => setF({ ...f, q: ev.target.value })} />}</Campo>
            <Campo etiqueta="Universidad">{(p) => <select {...p} value={f.uni} onChange={(ev) => setF({ ...f, uni: ev.target.value })}><option value="">Todas</option>{unis.map((u) => <option key={u}>{u}</option>)}</select>}</Campo>
            <Campo etiqueta="Semáforo">{(p) => <select {...p} value={f.riesgo} onChange={(ev) => setF({ ...f, riesgo: ev.target.value })}><option value="">Todos</option><option value="ROJO">Alerta crítica</option><option value="AMARILLO">Seguimiento preventivo</option><option value="VERDE">En regla</option></select>}</Campo>
            <Campo etiqueta="Situación">{(p) => <select {...p} value={f.estado} onChange={(ev) => setF({ ...f, estado: ev.target.value })}><option value="ACTIVOS">Cursando</option><option value="FUERA">Egresados y bajas</option><option value="TODOS">Todos</option></select>}</Campo>
          </div>
          <div className="panel liso">
            <Tabla filas={filas} clave={(x) => x.id} alAbrir={(x) => nav('/persona/' + x.scholar_id)} vacio={<Vacio titulo="Nadie coincide con esos filtros">Probá quitando alguno.</Vacio>} cols={[
              { t: 'Becado', v: (x) => <Persona nombre={x.full_name}>{x.career_name}</Persona> },
              { t: 'Universidad', pc: true, v: (x) => <>{x.university_name}<br /><span className="mini tenue">{x.study_year}.º año, ingresó en {x.cohort_year}</span></> },
              { t: 'Situación', v: (x) => fuera(x) ? <Sello k={x.status} /> : <Riesgo n={x.risk_level} /> },
              { t: 'Promedio', v: (x) => nota(x.gpa), num: true, pc: true },
              { t: 'Materias del año', pc: true, v: (x) => x.last_report ? x.last_report.cursadas : '', num: true },
              { t: 'Alertas', v: (x) => x.open_alerts || '', num: true },
            ]} />
          </div>
        </>
      )
    }}</Carga>
  )
}

// ------------------------------------------------------------------ Alertas (4.3)
function Alertas() {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const r = usarDatos(() => db.rpc<any[]>('bandeja_alertas'))
  const [tipo, setTipo] = useState('')
  const [res, setRes] = useState<any>(null)
  const [notaRes, setNotaRes] = useState('')
  const [plan, setPlan] = useState<any>(null)
  return (
    <Carga r={r}>{(lista) => {
      const filas = lista.filter((a) => !tipo || a.alert_type === tipo || a.severity === tipo || (tipo === 'SIN_PLAN' && a.severity === 'ROJO' && !a.plan_text))
      const personas = [...filas.reduce((m, a) => m.set(a.scholar_id, [...(m.get(a.scholar_id) ?? []), a]), new Map<string, any[]>()).values()] as any[][]
      return (
        <>
          <Encabezado titulo="Alertas tempranas" bajada={`${lista.length} abiertas, las críticas primero`}>
            <button className="boton borde" disabled={ocupado} onClick={() => hacer(async () => { await db.rpc('verificar_atrasos'); r.recargar() }, 'Semáforos recalculados.')}>Buscar reportes vencidos</button>
          </Encabezado>
          <div className="filtros"><Campo etiqueta="Mostrar">{(p) => (
            <select {...p} value={tipo} onChange={(ev) => setTipo(ev.target.value)}><option value="">Todas</option><option value="ROJO">Solo críticas</option><option value="AMARILLO">Solo seguimiento preventivo</option><option value="SIN_PLAN">Críticas sin plan</option>
              {Object.entries(ALERTAS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>)}</Campo></div>
          {!filas.length && <div className="panel"><Vacio titulo="No hay alertas abiertas">Cuando un becado quede por debajo de un umbral, aparece acá.</Vacio></div>}
          <div className="pila">
            {personas.map((suyas) => {
              const x = suyas[0]
              return (
                <section key={x.scholar_id} className="panel pila alertas-de" style={{ '--g': '10px' } as any}>
                  <div className="fila entre"><div><h2><Link to={'/persona/' + x.scholar_id}>{x.full_name}</Link></h2><span className="chico tenue">{x.university_name}, {x.study_year}.º año</span></div>
                    <Riesgo n={suyas.some((a) => a.severity === 'ROJO') ? 'ROJO' : 'AMARILLO'} /></div>
                  <ul className="lista-alertas">{suyas.map((a) => (
                    <li key={a.id} data-s={a.severity}>
                      <div className="fila entre">
                        <div className="crece"><b>{REGLAS[a.rule] ?? a.rule}</b><span>{a.detail}</span><span className="mini tenue">Desde el {diaCorto(a.created_at)}</span></div>
                        <div className="fila" style={{ '--g': '8px' } as any}>
                          <button className={'boton chico ' + (a.severity === 'ROJO' && !a.plan_text ? 'agua' : 'borde')} aria-label={(a.plan_text ? 'Ver plan: ' : a.severity === 'ROJO' ? 'Abrir plan: ' : 'Abrir seguimiento: ') + (REGLAS[a.rule] ?? a.rule)} onClick={() => setPlan(a)}>{a.plan_text ? 'Ver plan' : a.severity === 'ROJO' ? 'Abrir plan' : 'Abrir seguimiento'}</button>
                          <button className="boton borde chico" aria-label={'Resolver: ' + (REGLAS[a.rule] ?? a.rule)} onClick={() => { setRes(a); setNotaRes('') }}>Resolver</button>
                        </div>
                      </div>
                      {a.plan_text && <span className="mini" style={{ color: diasHasta(a.plan_review_at) < 0 ? 'var(--rojo)' : 'var(--texto-2)' }}>Lo lleva {a.plan_owner}. {diasHasta(a.plan_review_at) < 0 ? 'Revisión vencida el ' : 'Revisión el '}{diaCorto(a.plan_review_at)}.</span>}
                    </li>))}</ul>
                </section>
              )
            })}
          </div>
          {res && (
            <Dialogo titulo={'Resolver: ' + (REGLAS[res.rule] ?? res.rule)} cerrar={() => setRes(null)}>
              <form className="pila" onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { await db.rpc('resolver_alerta', { p_id: res.id, p_note: notaRes }); setRes(null); r.recargar() }, 'Alerta resuelta.') }}>
                <p><b>{res.full_name}.</b> {res.detail}</p>
                <Campo etiqueta="¿Cómo se resolvió?" ayuda="Queda en el historial del legajo.">{(p) => <textarea {...p} required value={notaRes} onChange={(ev) => setNotaRes(ev.target.value)} />}</Campo>
                <button className="boton" disabled={ocupado}>Marcar como resuelta</button>
              </form>
            </Dialogo>
          )}
          {plan && <PlanAlerta alerta={plan} nombre={plan.full_name} cerrar={() => setPlan(null)} listo={() => { setPlan(null); r.recargar() }} />}
        </>
      )
    }}</Carga>
  )
}

// ------------------------------------------------------------------ Renovaciones (4.4)
const RESOLUCIONES: [string, string][] = [['RENOVADA', 'Renovar'], ['RENOVADA_CON_CONDICION', 'Renovar con condición'], ['NO_RENOVADA', 'No renovar'], ['BAJA_VOLUNTARIA', 'Registrar baja voluntaria']]
function Renovaciones() {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const r = usarDatos(() => db.rpc<any[]>('lista_renovaciones'))
  const cfg = usarDatos(() => db.listar<any>('settings', { eq: { id: 'umbrales_renovacion' } }))
  const [anio, setAnio] = useState(String(new Date().getFullYear() + (new Date().getMonth() >= 6 ? 1 : 0)))
  const [ver, setVer] = useState<'PENDIENTES' | 'RESUELTAS'>('PENDIENTES')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [abrir, setAbrir] = useState(false)
  const [f, setF] = useState({ resolucion: 'RENOVADA', notas: '', excepcion: false, motivo: '' })
  const meta = cfg.datos?.[0]?.value?.materias_anuales ?? 10
  return (
    <Carga r={r}>{(lista) => {
      const filas = lista.filter((x) => (ver === 'PENDIENTES') === !x.resolution)
      const x = lista.find((y) => y.id === abierta)
      const docsOk = (y: any) => y.documents.filter((d: any) => d.status === 'APROBADO').length
      const cumple = x && { docs: docsOk(x) === x.documents.length, regular: x.is_regular === true, riesgo: x.risk_level !== 'ROJO' }
      return (
        <>
          <Encabezado titulo="Renovaciones" bajada="Documentación, regularidad y resolución de cada becado.">
            <form className="fila" onSubmit={(ev) => { ev.preventDefault(); setAbrir(true) }}>
              <Campo etiqueta="Ciclo">{(p) => <input {...p} inputMode="numeric" value={anio} onChange={(ev) => setAnio(ev.target.value)} style={{ width: 96 }} />}</Campo>
              <button className="boton" disabled={ocupado} style={{ alignSelf: 'end' }}>Abrir renovaciones</button>
            </form>
          </Encabezado>
          {abrir && <Confirmar titulo={`¿Abrir las renovaciones ${anio}?`} boton="Abrir y avisar" ok={`Renovaciones ${anio} abiertas.`} cerrar={() => setAbrir(false)}
            accion={async () => { const n = await db.rpc<number>('abrir_renovaciones', { p_year: Number(anio) }); r.recargar(); setAbrir(false); if (!n) throw new Error(`Ya estaban abiertas todas las renovaciones ${anio}.`) }}><p>Cada becado activo recibe un aviso con la documentación que tiene que subir.</p></Confirmar>}
          <div className="fila entre" style={{ marginBottom: 4 }}>
            <Pestanas opciones={[['PENDIENTES', `Por resolver (${lista.filter((y) => !y.resolution).length})`], ['RESUELTAS', `Resueltas (${lista.filter((y) => y.resolution).length})`]]} valor={ver} cambiar={setVer} />
            <Exportar nombre="renovaciones" titulo="Renovaciones" columnas={['Nombre', 'DNI', 'Universidad', 'Año', 'Materias del año', 'Promedio', 'Regular', 'Documentos', 'Semáforo', 'Resolución', 'Automática', 'Carta de excepción', 'Notas']}
              filas={() => lista.map((y) => [y.full_name, y.dni, y.university_name, y.study_year, y.cursadas, y.gpa, y.is_regular == null ? '' : y.is_regular ? 'Sí' : 'No', `${docsOk(y)}/${y.documents.length}`, e(y.risk_level), y.resolution ? e(y.resolution) : 'Pendiente', y.automatic ? 'Sí' : 'No', y.exception_letter ? 'Sí' : 'No', y.notes ?? ''])} />
          </div>
          <div className="panel liso">
            <Tabla filas={filas} clave={(y) => y.id} alAbrir={(y) => { setAbierta(y.id); setF({ resolucion: 'RENOVADA', notas: '', excepcion: false, motivo: '' }) }}
              vacio={<Vacio titulo={ver === 'PENDIENTES' ? 'No hay renovaciones por resolver' : 'Todavía no hay renovaciones resueltas'}>{lista.length === 0 && 'Abrí el ciclo con el botón de arriba.'}</Vacio>} cols={[
              { t: 'Becado', v: (y) => <Persona nombre={y.full_name}>{y.university_name}, {y.study_year}.º año</Persona> },
              { t: 'Materias del año', pc: true, v: (y) => y.cursadas == null ? 'Sin dato' : `${y.cursadas} de ${meta}`, num: true },
              { t: 'Promedio', pc: true, v: (y) => nota(y.gpa), num: true },
              { t: 'Regularidad', v: (y) => y.is_regular == null || !y.regular_confirmed_at ? <Sello>Sin confirmar</Sello> : <Sello k={y.is_regular ? 'APROBADO' : 'RECHAZADO'}>{y.is_regular ? 'Regular' : 'No regular'}</Sello> },
              { t: 'Documentos', v: (y) => y.automatic ? 'No requiere' : `${docsOk(y)} de ${y.documents.length}`, num: true },
              { t: 'Semáforo', v: (y) => <Riesgo n={y.risk_level} /> },
              { t: 'Resolución', v: (y) => y.resolution ? <Sello k={y.resolution}>{y.automatic ? 'Automática' : e(y.resolution)}</Sello> : <Sello k="EN_REVISION">Pendiente</Sello> },
            ]} />
          </div>
          {x && cumple && (
            <Dialogo titulo={`${x.full_name}, renovación ${x.year}`} cerrar={() => setAbierta(null)} ancho>
              <div className="dos">
                <div className="pila">
                  <p className="tenue chico">{x.career_name}, {x.study_year}.º año. {x.university_name}. <Link to={'/persona/' + x.scholar_id}>Abrir legajo completo</Link></p>
                  <ul className="pila" style={{ '--g': '8px' } as any}>
                    <li className="fila entre"><span>Documentación aprobada</span><Sello k={cumple.docs ? 'APROBADO' : 'EN_REVISION'}>{docsOk(x)} de {x.documents.length}</Sello></li>
                    <li className="fila entre"><span>Regularidad confirmada por la universidad</span><Sello k={cumple.regular ? 'APROBADO' : 'EN_REVISION'}>{cumple.regular ? 'Sí' : x.is_regular === false ? 'No regular' : 'Falta'}</Sello></li>
                    <li className="fila entre"><span>Sin alertas críticas</span><Sello k={cumple.riesgo ? 'APROBADO' : 'RECHAZADO'}>{cumple.riesgo ? 'Cumple' : 'Tiene alertas'}</Sello></li>
                    <li className="fila entre"><span>Materias cursadas en el año</span><b>{x.cursadas ?? 'Sin dato'} de {meta}</b></li>
                  </ul>
                  {!x.automatic && <><h3>Documentos</h3><Documentos docs={x.documents} revisar alCambiar={r.recargar} /></>}
                </div>
                {x.resolution ? (
                  <div className="pila">
                    <h3>Resolución</h3>
                    <p><Sello k={x.resolution} /> el {dia(x.resolved_at)}.</p>
                    {x.notes && <p className="nota">{x.notes}</p>}
                    {x.exception_letter && <><p className="chico"><b>Fundamento de la excepción:</b> {x.exception_reason}</p><div><button className="boton borde" onClick={() => hacer(() => cartaExcepcion(x))}>Descargar carta de excepción</button></div></>}
                  </div>
                ) : (
                  <form className="pila" onSubmit={(ev) => {
                    ev.preventDefault()
                    hacer(async () => { await db.rpc('resolver_renovacion', { p_id: x.id, p_resolution: f.resolucion, p_notes: f.notas, p_exception: f.excepcion, p_exception_reason: f.motivo }); r.recargar() }, 'Renovación resuelta. La persona recibió el aviso.')
                  }}>
                    <h3>Resolver</h3>
                    <fieldset className="campo"><legend className="sr">Resolución</legend>
                      <div className="opciones">{RESOLUCIONES.map(([k, t]) => (
                        <label key={k} className="opcion"><input type="radio" name="res" checked={f.resolucion === k} onChange={() => setF({ ...f, resolucion: k, excepcion: k === 'RENOVADA_CON_CONDICION' && f.excepcion })} />{t}</label>))}</div>
                    </fieldset>
                    {f.resolucion === 'RENOVADA' && !(cumple.docs && cumple.regular && cumple.riesgo) && <p className="nota ambar">Todavía no cumple los tres requisitos. Podés renovar con condición.</p>}
                    {f.resolucion !== 'RENOVADA' && <Campo etiqueta={f.resolucion === 'RENOVADA_CON_CONDICION' ? 'Condición' : 'Motivo'} ayuda="La persona lo lee en su aviso.">{(p) => <textarea {...p} required value={f.notas} onChange={(ev) => setF({ ...f, notas: ev.target.value })} />}</Campo>}
                    {f.resolucion === 'RENOVADA_CON_CONDICION' && (
                      <>
                        <label className="opcion"><input type="checkbox" checked={f.excepcion} onChange={(ev) => setF({ ...f, excepcion: ev.target.checked })} /><span>Emitir carta de excepción académica para la universidad</span></label>
                        {f.excepcion && <Campo etiqueta="Fundamento de la excepción" ayuda="Va en la carta. Contá la historia que justifica el pedido.">{(p) => <textarea {...p} required minLength={20} value={f.motivo} onChange={(ev) => setF({ ...f, motivo: ev.target.value })} />}</Campo>}
                      </>
                    )}
                    <button className="boton" disabled={ocupado}>Confirmar resolución</button>
                  </form>
                )}
              </div>
            </Dialogo>
          )}
        </>
      )
    }}</Carga>
  )
}

// ------------------------------------------------------------------ Migración histórica (7.3)
const COLUMNAS = ['nombre', 'dni', 'cuil', 'email', 'telefono', 'domicilio', 'localidad', 'escuela', 'universidad', 'carrera', 'cohorte', 'anio_cursada', 'porcentaje', 'promedio', 'materias_total',
  'materias_cuatrimestre', 'regular', 'historial', 'apoyo_psicosocial', 'alerta_socioeconomica', 'tutor_email', 'voluntario_email']
const OBLIGATORIAS = ['nombre', 'dni', 'cuil', 'email', 'universidad', 'carrera', 'cohorte', 'anio_cursada']
const EJEMPLO = ['Ana Ejemplo', '40111222', '27401112226', 'ana@correo.test', '11 5555-0000', 'Calle 123', 'Lanús', 'Escuela N.º 1', 'UADE', 'Contador Público', '2025', '2', '100', '7,5', '13', '4', 'si', '', 'no', 'no', 'tutor@demo.test', 'pastoral@demo.test']
const ALIAS: Record<string, string> = { nombre_y_apellido: 'nombre', apellido_y_nombre: 'nombre', correo: 'email', mail: 'email', e_mail: 'email', correo_electronico: 'email', ano_cursada: 'anio_cursada',
  ano_de_cursada: 'anio_cursada', anio: 'anio_cursada', ano: 'anio_cursada', beca: 'porcentaje', porcentaje_beca: 'porcentaje', porcentaje_de_beca: 'porcentaje', direccion: 'domicilio', celular: 'telefono', colegio: 'escuela' }
function Importar() {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const [filas, setFilas] = useState<Fila[] | null>(null)
  const [res, setRes] = useState<any[] | null>(null)
  const faltan = useMemo(() => (filas?.length ? OBLIGATORIAS.filter((c) => !(c in filas[0])) : []), [filas])
  const leer = (archivo?: File) => archivo && hacer(async () => {
    const leidas = await leerPlanilla(archivo)
    setRes(null); setFilas(leidas.map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [ALIAS[k] ?? k, v]))))
  })
  return (
    <>
      <Encabezado titulo="Importar becados históricos" bajada="Cada fila crea o actualiza a una persona por su DNI." />
      <div className="pila" style={{ maxWidth: 860 }}>
        <section className="panel pila">
          <h2>1. Prepará la planilla</h2>
          <p className="tenue">Descargá la plantilla y completala, con una fila por becado.</p>
          <div className="fila">
            <button className="boton borde chico" onClick={() => hacer(() => exportar('xlsx', 'plantilla-becados', '', COLUMNAS, [EJEMPLO]))}>Descargar plantilla Excel</button>
            <button className="boton borde chico" onClick={() => hacer(() => exportar('csv', 'plantilla-becados', '', COLUMNAS, [EJEMPLO]))}>Descargar plantilla CSV</button>
          </div>
          <details className="mas"><summary>Ver las columnas</summary>
            <p className="chico"><b>Obligatorias:</b> {OBLIGATORIAS.join(', ')}.</p>
            <p className="chico" style={{ overflowWrap: 'anywhere', marginTop: 6 }}><b>Opcionales:</b> {COLUMNAS.filter((c) => !OBLIGATORIAS.includes(c)).join(', ')}.</p>
          </details>
        </section>
        <section className="panel pila">
          <h2>2. Subí el archivo</h2>
          <div><label className="boton">Elegir archivo CSV o Excel<input type="file" className="sr" accept=".csv,.xlsx" disabled={ocupado} onChange={(ev) => { leer(ev.target.files?.[0]); ev.target.value = '' }} /></label></div>
          {filas && (
            <>
              <p>Se leyeron <b>{filas.length}</b> filas.</p>
              {faltan.length > 0 && <p className="nota rojo">A la planilla le faltan estas columnas: {faltan.join(', ')}. Agregalas y volvé a subirla.</p>}
              <div className="tabla-envuelta"><table className="cruce"><thead><tr>{['nombre', 'dni', 'universidad', 'carrera', 'cohorte', 'anio_cursada'].map((c) => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>{filas.slice(0, 5).map((x, i) => <tr key={i}>{['nombre', 'dni', 'universidad', 'carrera', 'cohorte', 'anio_cursada'].map((c) => <td key={c}>{x[c] ?? ''}</td>)}</tr>)}</tbody></table></div>
              {filas.length > 5 && <p className="mini tenue">Se muestran las primeras 5 filas.</p>}
              <div><button className="boton agua" disabled={ocupado || faltan.length > 0 || !filas.length} onClick={() => hacer(async () => setRes(await db.rpc('importar_becados', { p_rows: filas })))}>Importar {filas.length} filas</button></div>
            </>
          )}
          {res && <Resultado filas={res} />}
        </section>
      </div>
    </>
  )
}
