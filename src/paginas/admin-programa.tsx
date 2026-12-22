import { useState } from 'react'
import { dia, diaCorto, diasHasta, fechaHora, e, hoyISO, pesos, ROLES, TABLAS } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Campo, Carga, Dialogo, Encabezado, Exportar, Sello, SiNo, Tabla, usarAccion, usarDatos, Vacio } from '../ui'

const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')))

// ------------------------------------------------------------------ Cronograma (sección 6)
export function Cronograma() {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const r = usarDatos(async () => {
    const [fases, tareas, conv, unis] = await Promise.all([db.listar<any>('program_phases', { orden: 'starts_at' }), db.listar<any>('tasks', { orden: 'due_at' }), db.listar<any>('convocations'), db.listar<any>('universities')])
    return { fases, tareas, conv: conv.map((c) => ({ id: c.id, nombre: `${unis.find((u) => u.id === c.university_id)?.name ?? c.university_id} ${c.year}` })).sort((a, b) => a.nombre.localeCompare(b.nombre)) }
  })
  const [fase, setFase] = useState<any>(null)
  const VACIA = { title: '', assignee: '', due_at: '', priority: 'MEDIA', convocation_id: '' }
  const [t, setT] = useState(VACIA)
  return (
    <Carga r={r}>{({ fases, tareas, conv }) => {
      const ini = Math.min(...fases.map((f: any) => +new Date(f.starts_at)), Date.now()), fin = Math.max(...fases.map((f: any) => +new Date(f.ends_at)), Date.now())
      const pos = (v: string | number) => ((+new Date(v) - ini) / (fin - ini || 1)) * 100
      const hoy = pos(hoyISO())
      const pendientes = tareas.filter((x: any) => !x.done)
      return (
        <>
          <Encabezado titulo="Cronograma del programa" bajada="La línea roja marca hoy.">
            <button className="boton borde" onClick={() => setFase({ name: '', starts_at: hoyISO(), ends_at: hoyISO(), progress: 0 })}>Agregar fase</button>
          </Encabezado>
          <section className="panel pila" style={{ marginBottom: 20 }}>
            <div className="fila entre mini tenue"><span>{dia(new Date(ini).toISOString().slice(0, 10))}</span><span>{dia(new Date(fin).toISOString().slice(0, 10))}</span></div>
            <div className="gantt">
              {fases.map((f: any) => {
                const esperado = Math.max(0, Math.min(100, ((Date.now() - +new Date(f.starts_at)) / (+new Date(f.ends_at) - +new Date(f.starts_at) || 1)) * 100))
                const atraso = f.progress < 100 && esperado - f.progress > 20
                return (
                  <div key={f.id} className="fase">
                    <button className="enlace" style={{ textAlign: 'left', textDecoration: 'none' }} onClick={() => setFase(f)}><b>{f.name}</b><br /><span className="mini tenue">{diaCorto(f.starts_at)} al {diaCorto(f.ends_at)}, {f.progress} %{atraso && ', con atraso'}</span></button>
                    <div className="pista"><div className={'tramo' + (atraso ? ' atraso' : '')} style={{ left: pos(f.starts_at) + '%', width: Math.max(1, pos(f.ends_at) - pos(f.starts_at)) + '%' }}><i style={{ width: f.progress + '%' }} /></div><div className="hoy" style={{ left: hoy + '%' }} /></div>
                  </div>
                )
              })}
            </div>
          </section>
          <section className="panel liso">
            <h2 style={{ padding: '18px 18px 12px' }}>Tareas del equipo ({pendientes.length} pendientes)</h2>
            <Tabla filas={tareas} clave={(x: any) => x.id} vacio={<Vacio titulo="No hay tareas cargadas" />} cols={[
              { t: 'Tarea', v: (x: any) => <label className="fila" style={{ '--g': '10px', flexWrap: 'nowrap', cursor: 'pointer' } as any}><input type="checkbox" checked={x.done} disabled={ocupado} style={{ width: 20, height: 20, flex: 'none', accentColor: 'var(--agua)' }}
                onChange={(ev) => hacer(async () => { await db.actualizar('tasks', x.id, { done: ev.target.checked }); r.recargar() })} /><span style={x.done ? { textDecoration: 'line-through', color: 'var(--texto-3)' } : { fontWeight: 600, color: 'var(--tinta)' }}>{x.title}</span></label> },
              { t: 'Responsable', v: (x: any) => x.assignee },
              { t: 'Convocatoria', v: (x: any) => conv.find((c) => c.id === x.convocation_id)?.nombre ?? <span className="tenue">General</span> },
              { t: 'Vence', v: (x: any) => x.done ? dia(x.due_at) : diasHasta(x.due_at) < 0 ? <Sello k="ROJO">Venció el {diaCorto(x.due_at)}</Sello> : dia(x.due_at) },
              { t: 'Prioridad', v: (x: any) => <Sello k={x.priority === 'ALTA' ? 'AMARILLO' : undefined}>{x.priority === 'ALTA' ? 'Alta' : x.priority === 'MEDIA' ? 'Media' : 'Baja'}</Sello> },
            ]} />
            <form className="filtros" style={{ padding: 18, margin: 0, borderTop: '1px solid var(--linea)' }} onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { await db.insertar('tasks', { ...t, convocation_id: t.convocation_id || null }); setT(VACIA); r.recargar() }, 'Tarea agregada.') }}>
              <Campo etiqueta="Nueva tarea">{(p) => <input {...p} required minLength={3} value={t.title} onChange={(ev) => setT({ ...t, title: ev.target.value })} />}</Campo>
              <Campo etiqueta="Responsable">{(p) => <input {...p} required value={t.assignee} onChange={(ev) => setT({ ...t, assignee: ev.target.value })} />}</Campo>
              <Campo etiqueta="Vence">{(p) => <input {...p} type="date" required value={t.due_at} onChange={(ev) => setT({ ...t, due_at: ev.target.value })} />}</Campo>
              <Campo etiqueta="Prioridad">{(p) => <select {...p} value={t.priority} onChange={(ev) => setT({ ...t, priority: ev.target.value })}><option value="ALTA">Alta</option><option value="MEDIA">Media</option><option value="BAJA">Baja</option></select>}</Campo>
              <Campo etiqueta="Convocatoria">{(p) => <select {...p} value={t.convocation_id} onChange={(ev) => setT({ ...t, convocation_id: ev.target.value })}><option value="">General</option>{conv.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>}</Campo>
              <button className="boton" disabled={ocupado}>Agregar</button>
            </form>
          </section>
          {fase && (
            <Dialogo titulo={fase.id ? 'Editar fase' : 'Agregar fase'} cerrar={() => setFase(null)}>
              <form className="pila" onSubmit={(ev) => {
                ev.preventDefault()
                const datos = { name: fase.name.trim(), starts_at: fase.starts_at, ends_at: fase.ends_at, progress: Number(fase.progress) }
                hacer(async () => { await (fase.id ? db.actualizar('program_phases', fase.id, datos) : db.insertar('program_phases', datos)); setFase(null); r.recargar() }, 'Fase guardada.')
              }}>
                <Campo etiqueta="Nombre">{(p) => <input {...p} required minLength={3} value={fase.name} onChange={(ev) => setFase({ ...fase, name: ev.target.value })} />}</Campo>
                <div className="grilla" style={{ '--min': '150px', '--g': '10px' } as any}>
                  <Campo etiqueta="Empieza">{(p) => <input {...p} type="date" required value={fase.starts_at} onChange={(ev) => setFase({ ...fase, starts_at: ev.target.value })} />}</Campo>
                  <Campo etiqueta="Termina">{(p) => <input {...p} type="date" required min={fase.starts_at} value={fase.ends_at} onChange={(ev) => setFase({ ...fase, ends_at: ev.target.value })} />}</Campo>
                </div>
                <Campo etiqueta={`Avance: ${fase.progress} %`}>{(p) => <input {...p} type="range" min={0} max={100} step={5} value={fase.progress} onChange={(ev) => setFase({ ...fase, progress: Number(ev.target.value) })} />}</Campo>
                <button className="boton" disabled={ocupado}>Guardar</button>
              </form>
            </Dialogo>
          )}
        </>
      )
    }}</Carga>
  )
}

// ------------------------------------------------------------------ Convocatorias y carreras
const REGLAS_BASE = { edad_min: 16, edad_max: 20, requiere_argentino: true, ingreso_per_capita_max: 600000, radio_km: 40, test_minutos: 15, test_corte: 50, test_taller: 80 }
export function Convocatorias() {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const r = usarDatos(async () => {
    const [conv, unis, carreras, priv, apps] = await Promise.all([db.listar<any>('convocations', { orden: 'year', desc: true }), db.listar<any>('universities', { orden: 'name' }),
      db.listar<any>('universities_careers', { orden: 'career_name' }), db.listar<any>('convocation_private'), db.listar<any>('applications', { columnas: 'convocation_id,status' })])
    return { conv, unis, carreras, priv, apps }
  })
  const [c, setC] = useState<any>(null)
  const [carrera, setCarrera] = useState({ uni: '', nombre: '' })
  return (
    <Carga r={r}>{({ conv, unis, carreras, priv, apps }) => {
      const uni = (id: string) => unis.find((u: any) => u.id === id)?.name ?? id
      const abrir = (x?: any) => setC(x ? { ...x, r: Object.fromEntries(Object.entries({ ...REGLAS_BASE, promedio_min: '', ...x.rules_json }).map(([k, v]) => [k, typeof v === 'boolean' ? v : String(v ?? '')])), whatsapp: priv.find((p: any) => p.id === x.id)?.whatsapp_url ?? '' }
        : { university_id: unis[0]?.id, year: new Date().getFullYear() + 1, max_applicants: 200, scholarship_quota: 50, open_at: hoyISO(), close_at: '', active: true,
            r: Object.fromEntries(Object.entries({ ...REGLAS_BASE, promedio_min: '' }).map(([k, v]) => [k, typeof v === 'boolean' ? v : String(v)])), whatsapp: '' })
      const guardar = () => hacer(async () => {
        const rules_json: Record<string, unknown> = { requiere_argentino: !!c.r.requiere_argentino }
        for (const k of ['edad_min', 'edad_max', 'promedio_min', 'ingreso_per_capita_max', 'radio_km', 'test_minutos', 'test_corte', 'test_taller']) { const v = num(String(c.r[k] ?? '')); if (v != null) rules_json[k] = v }
        const datos = { max_applicants: Number(c.max_applicants), scholarship_quota: Number(c.scholarship_quota), open_at: c.open_at, close_at: c.close_at, active: c.active, rules_json }
        if (c.id) await db.actualizar('convocations', c.id, datos)
        else await db.insertar('convocations', { ...datos, university_id: c.university_id, year: Number(c.year) })
        const id = c.id ?? (await db.listar<any>('convocations', { eq: { university_id: c.university_id, year: Number(c.year) } }))[0].id
        if (c.whatsapp.trim()) {
          if (priv.some((p: any) => p.id === id)) await db.actualizar('convocation_private', id, { whatsapp_url: c.whatsapp.trim() })
          else await db.insertar('convocation_private', { id, whatsapp_url: c.whatsapp.trim() })
        }
        setC(null); r.recargar()
      }, 'Convocatoria guardada.')
      const regla = (k: string, etiqueta: string, ayuda?: string) => <Campo key={k} etiqueta={etiqueta} ayuda={ayuda}>{(p) => <input {...p} inputMode="decimal" value={c.r[k] ?? ''} onChange={(ev) => setC({ ...c, r: { ...c.r, [k]: ev.target.value } })} />}</Campo>
      return (
        <>
          <Encabezado titulo="Convocatorias" bajada="Cupo y requisitos de cada universidad.">
            <button className="boton" onClick={() => abrir()}>Nueva convocatoria</button>
          </Encabezado>
          <div className="panel liso">
            <Tabla filas={conv} clave={(x: any) => x.id} alAbrir={abrir} vacio={<Vacio titulo="Todavía no hay convocatorias" />} cols={[
              { t: 'Convocatoria', v: (x: any) => <><b>{uni(x.university_id)}</b><br /><span className="mini tenue">Ingreso {x.year}. Del {diaCorto(x.open_at)} al {dia(x.close_at)}</span></> },
              { t: 'Estado', v: (x: any) => !x.active ? <Sello>Pausada</Sello> : diasHasta(x.close_at) < 0 ? <Sello>Cerrada</Sello> : diasHasta(x.open_at) > 0 ? <Sello k="EN_REVISION">Todavía no abre</Sello> : <Sello k="APROBADO">Abierta</Sello> },
              { t: 'Inscripciones', v: (x: any) => `${apps.filter((a: any) => a.convocation_id === x.id).length} de ${x.max_applicants}`, num: true },
              { t: 'Becas adjudicadas', v: (x: any) => `${apps.filter((a: any) => a.convocation_id === x.id && a.status === 'ADMITIDO_BECADO').length} de ${x.scholarship_quota}`, num: true },
              { t: 'Requisitos', v: (x: any) => <span className="chico" style={{ whiteSpace: 'normal' }}>{x.rules_json.edad_min} a {x.rules_json.edad_max} años, {x.rules_json.promedio_min ? `promedio ${x.rules_json.promedio_min}` : 'sin promedio mínimo'}, hasta {pesos(x.rules_json.ingreso_per_capita_max)} por integrante, {x.rules_json.radio_km} km</span> },
            ]} />
          </div>

          <section className="panel pila" style={{ marginTop: 20 }}>
            <h2>Carreras por universidad</h2>
            <p className="chico tenue">Quien elige una carrera marcada como «sin beca» queda fuera en el pre-filtro y pasa a la base de re-contacto.</p>
            <div className="grilla" style={{ '--min': '280px', alignItems: 'start' } as any}>
              {unis.filter((u: any) => carreras.some((k: any) => k.university_id === u.id)).map((u: any) => (
                <div key={u.id} className="pila" style={{ '--g': '6px' } as any}>
                  <h3>{u.name}</h3>
                  {carreras.filter((k: any) => k.university_id === u.id).map((k: any) => (
                    <label key={k.id} className="fila chico" style={{ '--g': '8px', flexWrap: 'nowrap', cursor: 'pointer' } as any}>
                      <input type="checkbox" checked={k.is_compatible} disabled={ocupado} style={{ width: 18, height: 18, flex: 'none', accentColor: 'var(--agua)' }} onChange={(ev) => hacer(async () => { await db.actualizar('universities_careers', k.id, { is_compatible: ev.target.checked }); r.recargar() })} />
                      <span>{k.career_name}{!k.is_compatible && <span className="tenue"> (sin beca)</span>}</span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
            <form className="filtros" style={{ marginBottom: 0 }} onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { await db.insertar('universities_careers', { university_id: carrera.uni, university_name: uni(carrera.uni), career_name: carrera.nombre.trim() }); setCarrera({ uni: carrera.uni, nombre: '' }); r.recargar() }, 'Carrera agregada.') }}>
              <Campo etiqueta="Universidad">{(p) => <select {...p} required value={carrera.uni} onChange={(ev) => setCarrera({ ...carrera, uni: ev.target.value })}><option value="">Elegí</option>{unis.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}</Campo>
              <Campo etiqueta="Nueva carrera">{(p) => <input {...p} required minLength={3} value={carrera.nombre} onChange={(ev) => setCarrera({ ...carrera, nombre: ev.target.value })} />}</Campo>
              <button className="boton borde" disabled={ocupado}>Agregar carrera</button>
            </form>
          </section>

          {c && (
            <Dialogo titulo={c.id ? `${uni(c.university_id)}, ingreso ${c.year}` : 'Nueva convocatoria'} cerrar={() => setC(null)} ancho>
              <form className="pila" onSubmit={(ev) => { ev.preventDefault(); guardar() }}>
                {!c.id && (
                  <div className="grilla" style={{ '--min': '200px', '--g': '12px' } as any}>
                    <Campo etiqueta="Universidad">{(p) => <select {...p} value={c.university_id} onChange={(ev) => setC({ ...c, university_id: ev.target.value })}>{unis.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}</Campo>
                    <Campo etiqueta="Año de ingreso">{(p) => <input {...p} inputMode="numeric" required value={c.year} onChange={(ev) => setC({ ...c, year: ev.target.value })} />}</Campo>
                  </div>
                )}
                <div className="grilla" style={{ '--min': '180px', '--g': '12px' } as any}>
                  <Campo etiqueta="Abre">{(p) => <input {...p} type="date" required value={c.open_at} onChange={(ev) => setC({ ...c, open_at: ev.target.value })} />}</Campo>
                  <Campo etiqueta="Cierra">{(p) => <input {...p} type="date" required min={c.open_at} value={c.close_at} onChange={(ev) => setC({ ...c, close_at: ev.target.value })} />}</Campo>
                  <Campo etiqueta="Máximo de inscripciones" ayuda="Al llegar al tope, cierra sola.">{(p) => <input {...p} inputMode="numeric" required value={c.max_applicants} onChange={(ev) => setC({ ...c, max_applicants: ev.target.value })} />}</Campo>
                  <Campo etiqueta="Cupo de becas">{(p) => <input {...p} inputMode="numeric" required value={c.scholarship_quota} onChange={(ev) => setC({ ...c, scholarship_quota: ev.target.value })} />}</Campo>
                </div>
                <h3>Reglas del pre-filtro</h3>
                <div className="grilla" style={{ '--min': '180px', '--g': '12px' } as any}>
                  {regla('edad_min', 'Edad mínima')}{regla('edad_max', 'Edad máxima')}
                  {regla('promedio_min', 'Promedio mínimo', 'Vacío: no se exige.')}
                  {regla('ingreso_per_capita_max', 'Ingreso máximo por integrante', 'En pesos por mes.')}
                  {regla('radio_km', 'Radio de visitas', 'En kilómetros desde la sede.')}
                  {regla('test_minutos', 'Minutos del test de lectura')}
                  {regla('test_corte', 'Puntaje de corte del test', 'De 0 a 100. Por debajo, queda fuera.')}
                  {regla('test_taller', 'Puntaje que deriva al taller', 'Entre el corte y este valor va al taller.')}
                </div>
                <SiNo etiqueta="¿Exige nacionalidad argentina o naturalización?" valor={!!c.r.requiere_argentino} cambiar={(v) => setC({ ...c, r: { ...c.r, requiere_argentino: v } })} />
                <Campo etiqueta="Enlace del grupo de WhatsApp" ayuda="Lo ven solo quienes superan el pre-filtro.">{(p) => <input {...p} type="url" value={c.whatsapp} onChange={(ev) => setC({ ...c, whatsapp: ev.target.value })} />}</Campo>
                <SiNo etiqueta="¿Está activa?" valor={c.active} cambiar={(v) => setC({ ...c, active: v })} ayuda="Una convocatoria pausada no recibe postulaciones aunque esté dentro de las fechas." />
                <div><button className="boton" disabled={ocupado}>Guardar convocatoria</button></div>
              </form>
            </Dialogo>
          )}
        </>
      )
    }}</Carga>
  )
}

// ------------------------------------------------------------------ Configuración
const UMBRALES: [string, string, string][] = [
  ['materias_anuales', 'Materias por año', 'La meta que exige la renovación. El ritmo esperado se calcula sobre este número.'],
  ['margen_critico_pct', 'Margen crítico del ritmo (%)', 'Por debajo de este porcentaje del ritmo esperado, la alerta pasa de preventiva a crítica.'],
  ['promedio_minimo', 'Promedio mínimo', 'Por debajo, alerta crítica.'], ['asistencia_minima', 'Asistencia mínima (%)', 'Por debajo, alerta preventiva.'],
  ['caida_promedio', 'Caída de promedio que alerta', 'Puntos que tiene que bajar entre dos reportes.'], ['integracion_minima', 'Integración o ánimo que alerta', 'De 1 a 5. Con este valor o menos, alerta preventiva.'],
]
const MATRIZ: [string, string, string][] = [
  ['peso_ingresos', 'Peso de los ingresos', ''], ['peso_vivienda', 'Peso de la vivienda', ''], ['peso_familia', 'Peso de la composición familiar', ''], ['peso_gastos', 'Peso de los gastos', ''],
  ['corte_becable', 'Puntaje desde el que sugiere «becable»', 'De 0 a 100.'], ['corte_duda', 'Puntaje desde el que sugiere «en duda»', 'Por debajo sugiere «no becable».'],
  ['tolerancia_pct', 'Tolerancia del cruce (%)', 'Diferencia entre lo declarado, Nosis y la visita que se marca como inconsistencia.'],
]
export function Configuracion() {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const r = usarDatos(async () => ({ cfg: await db.listar<any>('settings'), periodos: await db.listar<any>('followup_periods', { orden: 'due_at', desc: true }) }))
  const [edit, setEdit] = useState<Record<string, Record<string, string>>>({})
  const [p, setP] = useState({ name: '', kind: 'BIMESTRAL', applies_to: 'TODAS', opens_at: hoyISO(), due_at: '', cycle_progress_pct: '50' })
  const [video, setVideo] = useState<string | null>(null)
  return (
    <Carga r={r}>{({ cfg, periodos }) => {
      const bloque = (id: string, titulo: string, bajada: string, campos: [string, string, string][], despues?: () => Promise<unknown>) => {
        const actual = cfg.find((c: any) => c.id === id)?.value ?? {}
        const v = edit[id] ?? Object.fromEntries(Object.entries(actual).map(([k, x]) => [k, String(x)]))
        return (
          <form className="panel pila" onSubmit={(ev) => {
            ev.preventDefault()
            hacer(async () => {
              const value = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, num(x)]))
              if (Object.values(value).some((x) => x == null || isNaN(x as number) || (x as number) < 0)) throw new Error('Completá todos los valores con números.')
              await db.actualizar('settings', id, { value }); await despues?.(); setEdit({ ...edit, [id]: undefined as any }); r.recargar()
            }, 'Configuración guardada.')
          }}>
            <div><h2>{titulo}</h2><p className="chico tenue" style={{ marginTop: 4 }}>{bajada}</p></div>
            <div className="grilla" style={{ '--min': '210px', '--g': '12px' } as any}>
              {campos.map(([k, t, a]) => <Campo key={k} etiqueta={t} ayuda={a || undefined}>{(q) => <input {...q} inputMode="decimal" required value={v[k] ?? ''} onChange={(ev) => setEdit({ ...edit, [id]: { ...v, [k]: ev.target.value } })} />}</Campo>)}
            </div>
            <div><button className="boton" disabled={ocupado || !edit[id]}>Guardar</button></div>
          </form>
        )
      }
      return (
        <>
          <Encabezado titulo="Configuración" bajada="Hoy tienen valores de ejemplo." />
          <div className="pila" style={{ maxWidth: 900 }}>
            {bloque('umbrales_renovacion', 'Semáforo y renovación', 'Se toma el estándar de UADE para todas las universidades. Al guardar se recalculan los semáforos de todos los becados.', UMBRALES, () => db.rpc('verificar_atrasos'))}
            {bloque('matriz_socioambiental', 'Matriz socioambiental', 'Cómo se pondera cada aspecto del relevamiento para sugerir un dictamen. El dictamen final siempre lo decide una persona.', MATRIZ)}
            <form className="panel pila" onSubmit={(ev) => {
              ev.preventDefault()
              hacer(async () => {
                const value = { video_url: (video ?? '').trim() }
                await (cfg.some((c: any) => c.id === 'portada') ? db.actualizar('settings', 'portada', { value }) : db.insertar('settings', { id: 'portada', value, description: 'Video explicativo de la página de inicio' }))
                setVideo(null); r.recargar()
              }, 'Video de la página de inicio guardado.')
            }}>
              <div><h2>Página de inicio</h2><p className="chico tenue" style={{ marginTop: 4 }}>Video explicativo que ven quienes todavía no se registraron.</p></div>
              <Campo etiqueta="Enlace del video" ayuda="De YouTube o Vimeo, o la dirección de un archivo MP4. Vacío, la sección no se muestra.">{(q) => <input {...q} type="text" inputMode="url" placeholder="https://www.youtube.com/watch?v=…" value={video ?? cfg.find((c: any) => c.id === 'portada')?.value?.video_url ?? ''} onChange={(ev) => setVideo(ev.target.value)} />}</Campo>
              <div><button className="boton" disabled={ocupado || video === null}>Guardar</button></div>
            </form>
            <section className="panel liso">
              <div style={{ padding: 18 }}><h2>Períodos de seguimiento</h2><p className="chico tenue" style={{ marginTop: 4 }}>Cada período abre un reporte para los becados y una ficha para los tutores. El avance del ciclo indica qué parte de la meta anual de materias debería estar cumplida.</p></div>
              <Tabla filas={periodos} clave={(x: any) => x.id} vacio={<Vacio titulo="Todavía no hay períodos" />} cols={[
                { t: 'Período', v: (x: any) => <b>{x.name}</b> }, { t: 'Para', v: (x: any) => x.applies_to === 'TODAS' ? 'Todas' : x.applies_to === 'UADE' ? 'UADE' : 'Otras universidades' },
                { t: 'Abre', v: (x: any) => dia(x.opens_at) }, { t: 'Vence', v: (x: any) => dia(x.due_at) }, { t: 'Avance del ciclo', v: (x: any) => x.cycle_progress_pct + ' %', num: true },
              ]} />
              <form className="filtros" style={{ padding: 18, margin: 0, borderTop: '1px solid var(--linea)' }} onSubmit={(ev) => {
                ev.preventDefault()
                hacer(async () => { await db.insertar('followup_periods', { ...p, id: 'P' + p.due_at.replace(/-/g, '') + (p.applies_to === 'TODAS' ? '' : p.applies_to[0]), name: p.name.trim(), cycle_progress_pct: Number(p.cycle_progress_pct) }); setP({ ...p, name: '', due_at: '' }); r.recargar() }, 'Período creado.')
              }}>
                <Campo etiqueta="Nombre">{(q) => <input {...q} required minLength={4} placeholder="Reporte de abril" value={p.name} onChange={(ev) => setP({ ...p, name: ev.target.value })} />}</Campo>
                <Campo etiqueta="Tipo">{(q) => <select {...q} value={p.kind} onChange={(ev) => setP({ ...p, kind: ev.target.value })}><option value="MENSUAL">Mensual</option><option value="BIMESTRAL">Bimestral</option><option value="CUATRIMESTRAL">Cuatrimestral</option></select>}</Campo>
                <Campo etiqueta="Para">{(q) => <select {...q} value={p.applies_to} onChange={(ev) => setP({ ...p, applies_to: ev.target.value })}><option value="TODAS">Todas</option><option value="UADE">UADE</option><option value="OTRAS">Otras universidades</option></select>}</Campo>
                <Campo etiqueta="Abre">{(q) => <input {...q} type="date" required value={p.opens_at} onChange={(ev) => setP({ ...p, opens_at: ev.target.value })} />}</Campo>
                <Campo etiqueta="Vence">{(q) => <input {...q} type="date" required min={p.opens_at} value={p.due_at} onChange={(ev) => setP({ ...p, due_at: ev.target.value })} />}</Campo>
                <Campo etiqueta="Avance del ciclo (%)">{(q) => <input {...q} inputMode="numeric" required pattern="[1-9][0-9]?|100" value={p.cycle_progress_pct} onChange={(ev) => setP({ ...p, cycle_progress_pct: ev.target.value })} />}</Campo>
                <button className="boton" disabled={ocupado}>Crear período</button>
              </form>
            </section>
          </div>
        </>
      )
    }}</Carga>
  )
}

// ------------------------------------------------------------------ Usuarios y roles
export function Usuarios() {
  const { db, perfil } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const r = usarDatos(async () => ({ personas: await db.listar<any>('users_profiles', { orden: 'full_name' }), unis: await db.listar<any>('universities', { orden: 'name' }), aliados: await db.listar<any>('partner_schools', { orden: 'name' }) }))
  const [f, setF] = useState({ q: '', rol: 'EQUIPO' })
  const [u, setU] = useState<any>(null)
  return (
    <Carga r={r}>{({ personas, unis, aliados }) => {
      const filas = personas.filter((x: any) => (f.rol === 'TODOS' || (f.rol === 'EQUIPO' ? !['POSTULANTE', 'BECADO'].includes(x.role) : x.role === f.rol))
        && (!f.q || (x.full_name + ' ' + x.email).toLowerCase().includes(f.q.toLowerCase())))
      return (
        <>
          <Encabezado titulo="Usuarios y perfiles" bajada="Toda cuenta nace como postulante. Acá se le asigna su perfil." />
          <div className="filtros">
            <Campo etiqueta="Nombre o correo">{(p) => <input {...p} type="search" value={f.q} onChange={(ev) => setF({ ...f, q: ev.target.value })} />}</Campo>
            <Campo etiqueta="Perfil">{(p) => <select {...p} value={f.rol} onChange={(ev) => setF({ ...f, rol: ev.target.value })}><option value="EQUIPO">Equipo y aliados</option><option value="TODOS">Todos</option>{Object.entries(ROLES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Campo>
          </div>
          <div className="panel liso">
            <Tabla filas={filas} clave={(x: any) => x.id} alAbrir={(x: any) => x.id !== perfil!.id && setU({ ...x, university_id: x.university_id ?? '', partner_id: x.partner_id ?? '' })} vacio={<Vacio titulo="Nadie coincide con esa búsqueda" />} cols={[
              { t: 'Persona', v: (x: any) => <><b>{x.full_name}</b>{x.id === perfil!.id && <span className="tenue"> (vos)</span>}<br /><span className="mini tenue">{x.email}</span></> },
              { t: 'Perfil', v: (x: any) => <Sello>{ROLES[x.role]}</Sello> },
              { t: 'Pertenece a', v: (x: any) => unis.find((y: any) => y.id === x.university_id)?.name ?? aliados.find((y: any) => y.id === x.partner_id)?.name ?? '' },
              { t: 'Cuenta', v: (x: any) => x.email_verified ? 'Activa' : <Sello k="EN_REVISION">Sin ingresar</Sello> },
            ]} />
          </div>
          {u && (
            <Dialogo titulo={u.full_name} cerrar={() => setU(null)}>
              <form className="pila" onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { await db.rpc('asignar_rol', { p_profile: u.id, p_role: u.role, p_university: u.university_id || null, p_partner: u.partner_id || null }); setU(null); r.recargar() }, 'Perfil actualizado.') }}>
                <p className="tenue chico">{u.email}</p>
                <Campo etiqueta="Perfil">{(p) => <select {...p} value={u.role} onChange={(ev) => setU({ ...u, role: ev.target.value })}>{Object.entries(ROLES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Campo>
                {u.role === 'REFERENTE_UNIVERSITARIO' && <Campo etiqueta="Universidad" ayuda="Va a ver solo a los aspirantes y becados de esta universidad.">{(p) => <select {...p} required value={u.university_id} onChange={(ev) => setU({ ...u, university_id: ev.target.value })}><option value="">Elegí</option>{unis.map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}</select>}</Campo>}
                {u.role === 'ALIADO_ESTRATEGICO' && <Campo etiqueta="Institución aliada" ayuda="Va a ver solo la etapa de las personas que derivó.">{(p) => <select {...p} required value={u.partner_id} onChange={(ev) => setU({ ...u, partner_id: ev.target.value })}><option value="">Elegí</option>{aliados.map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}</select>}</Campo>}
                <button className="boton" disabled={ocupado}>Guardar perfil</button>
              </form>
            </Dialogo>
          )}
        </>
      )
    }}</Carga>
  )
}

// ------------------------------------------------------------------ Auditoría
const ACCION: Record<string, string> = { INSERT: 'Alta', UPDATE: 'Cambio', DELETE: 'Baja' }
const corto = (v: unknown) => { const s = v == null ? 'vacío' : typeof v === 'object' ? JSON.stringify(v) : String(v); return s.length > 60 ? s.slice(0, 57) + '…' : s }
const cambios = (x: any) => Object.entries(x.diff_json as Record<string, { antes: unknown; despues: unknown }>).filter(([k]) => !['id', 'created_at'].includes(k))
export function Auditoria() {
  const { db } = usarSesion()
  const r = usarDatos(() => db.rpc<any[]>('auditoria', { p_limite: 400 }))
  const [ent, setEnt] = useState('')
  const [ver, setVer] = useState(50)
  return (
    <Carga r={r}>{(lista) => {
      const filas = lista.filter((x) => !ent || x.entity === ent)
      const entidades = [...new Set(lista.map((x) => x.entity))].sort((a, b) => (TABLAS[a] ?? a).localeCompare(TABLAS[b] ?? b))
      return (
        <>
          <Encabezado titulo="Auditoría" bajada="Últimos 400 movimientos. No se puede editar ni borrar.">
            <Exportar nombre="auditoria" titulo="Auditoría" columnas={['Fecha', 'Quién', 'Perfil', 'Qué', 'Acción', 'Detalle']}
              filas={() => filas.map((x) => [new Date(x.created_at).toLocaleString('es-AR'), x.actor, ROLES[x.actor_role] ?? 'Sistema', TABLAS[x.entity] ?? x.entity, ACCION[x.action], cambios(x).map(([k, v]) => `${k}: ${corto(v.antes)} > ${corto(v.despues)}`).join('; ')])} />
          </Encabezado>
          <div className="filtros"><Campo etiqueta="Mostrar">{(p) => <select {...p} value={ent} onChange={(ev) => { setEnt(ev.target.value); setVer(50) }}><option value="">Todo</option>{entidades.map((k) => <option key={k} value={k}>{TABLAS[k] ?? k}</option>)}</select>}</Campo></div>
          <div className="panel liso">
            <Tabla filas={filas.slice(0, ver)} clave={(x) => String(x.id)} vacio={<Vacio titulo="Sin movimientos" />} cols={[
              { t: 'Cuándo', v: (x) => <span style={{ whiteSpace: 'nowrap' }}>{fechaHora(x.created_at)}</span> },
              { t: 'Quién', v: (x) => <><b>{x.actor}</b><br /><span className="mini tenue">{ROLES[x.actor_role] ?? 'Proceso automático'}</span></> },
              { t: 'Qué', v: (x) => <>{TABLAS[x.entity] ?? x.entity}<br /><span className="mini tenue">{ACCION[x.action]}</span></> },
              { t: 'Detalle', v: (x) => { const c = cambios(x); return <span className="diff" style={{ whiteSpace: 'normal' }}>{c.slice(0, 3).map(([k, v]) => <span key={k}><b>{k}</b>: {x.action === 'UPDATE' ? `${e(String(v.antes ?? 'vacío'))} a ${e(corto(v.despues))}` : corto(x.action === 'DELETE' ? v.antes : v.despues)}. </span>)}{c.length > 3 && `y ${c.length - 3} campos más`}</span> } },
            ]} />
          </div>
          {filas.length > ver && <p style={{ marginTop: 14 }}><button className="boton borde" onClick={() => setVer(ver + 50)}>Ver 50 más</button> <span className="mini tenue" style={{ marginLeft: 8 }}>Se ven {ver} de {filas.length}. La descarga los incluye todos.</span></p>}
        </>
      )
    }}</Carga>
  )
}
