import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { exportar, leerPlanilla } from '../lib/archivos'
import { dia, diaCorto, e, fueraDe, nota } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Campo, Carga, Dialogo, Encabezado, Exportar, Form, Persona, Resultado, Sello, SiNo, Tabla, usarAccion, usarDatos, Vacio } from '../ui'

const CHECK: [string, string][] = [['inscripcion', 'Inscripción'], ['documentacion', 'Documentación personal'], ['titulo', 'Título o constancia del secundario'], ['carta', 'Carta de recomendación']]
const CONDICION: Record<string, string> = { PENDIENTE: 'Todavía rindiendo', ADMITIDO: 'Aprobó el ingreso', NO_ADMITIDO: 'No aprobó el ingreso' }

export default function Referente() {
  const { db } = usarSesion()
  const r = usarDatos(() => db.rpc<any>('nomina_universidad'))
  return (
    <Carga r={r}>{(d) => (
      <Routes>
        <Route path="/" element={<Ingreso d={d} recargar={r.recargar} />} />
        <Route path="/becados" element={<Becados d={d} recargar={r.recargar} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    )}</Carga>
  )
}

function Ingreso({ d, recargar }: { d: any; recargar: () => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const [abierto, setAbierto] = useState<string | null>(null)
  const [importe, setImporte] = useState<any[] | null>(null)
  const p = d.postulantes.find((x: any) => x.id === abierto)
  const importar = (archivo?: File) => archivo && hacer(async () => { setImporte(await db.rpc('importar_notas', { p_rows: await leerPlanilla(archivo) })); recargar() })
  return (
    <>
      <Encabezado titulo={'Ingreso a ' + d.university.name} bajada="Aspirantes que ya pasaron por la charla informativa.">
        <Exportar nombre="ingreso" titulo={'Aspirantes a beca, ' + d.university.name} columnas={['Nombre', 'DNI', 'Carrera', 'Etapa', 'Documentación', 'N.º de trámite', 'Condición']}
          filas={() => d.postulantes.map((x: any) => [x.full_name, x.dni, x.career_name, e(x.status), x.uni_docs_complete ? 'Completa' : 'Incompleta', x.checklist?.tramite ?? '', CONDICION[x.admission_status]])} />
      </Encabezado>
      <div className="panel liso">
        <Tabla filas={d.postulantes} clave={(x: any) => x.id} alAbrir={(x: any) => setAbierto(x.id)} vacio={<Vacio titulo="Todavía no hay aspirantes para tu universidad">Aparecen después de la charla informativa.</Vacio>} cols={[
          { t: 'Aspirante', v: (x: any) => <Persona nombre={x.full_name}>DNI {x.dni}. {x.career_name}</Persona> },
          { t: 'Etapa', v: (x: any) => <Sello k={x.status} /> },
          { t: 'Documentación', v: (x: any) => x.uni_docs_complete ? <Sello k="APROBADO">Completa</Sello> : <Sello k="EN_REVISION">{CHECK.filter(([k]) => x.checklist?.[k]).length} de 4</Sello> },
          { t: 'Notas', v: (x: any) => Object.keys(x.exam_scores_json ?? {}).length || '', num: true },
          { t: 'Condición', v: (x: any) => x.status === 'ADMITIDO_BECADO' ? <Sello k="ADMITIDO">Ingresó</Sello> : x.admission_status === 'PENDIENTE' && x.status !== 'INGRESO_EN_EVALUACION' ? <span className="mini tenue">Todavía no rinde</span> : <Sello k={x.admission_status}>{CONDICION[x.admission_status]}</Sello> },
        ]} />
      </div>
      <section className="panel pila" style={{ marginTop: 20, maxWidth: 720 }}>
        <h2>Cargar notas desde una planilla</h2>
        <p className="tenue">Descargá la plantilla, completala y subila.</p>
        <div className="fila"><button className="boton borde" onClick={() => hacer(() => exportar('xlsx', 'plantilla-notas', '', ['dni', 'materia', 'nota', 'condicion'], [['40111222', 'Matemática', '8,5', 'admitido']]))}>Descargar plantilla</button>
          <label className="boton">Subir planilla<input type="file" className="sr" accept=".csv,.xlsx" disabled={ocupado} onChange={(ev) => { importar(ev.target.files?.[0]); ev.target.value = '' }} /></label></div>
        {importe && <Resultado filas={importe} />}
      </section>
      {p && <Aspirante p={p} cerrar={() => setAbierto(null)} recargar={recargar} />}
    </>
  )
}

function Aspirante({ p, cerrar, recargar }: { p: any; cerrar: () => void; recargar: () => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const [c, setC] = useState<any>({ inscripcion: false, documentacion: false, titulo: false, carta: false, tramite: '', ...p.checklist })
  const [falta, setFalta] = useState(p.uni_docs_missing ?? '')
  const [n, setN] = useState({ materia: '', nota: '', condicion: p.admission_status as string })
  const completo = CHECK.every(([k]) => c[k])
  const enIngreso = p.status === 'INGRESO_EN_EVALUACION'
  const notas = Object.entries(p.exam_scores_json ?? {})
  return (
    <Dialogo titulo={p.full_name} cerrar={cerrar} ancho>
      <div className="dos">
        <form className="pila" onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { await db.rpc('marcar_checklist_universidad', { p_app: p.id, p_checklist: c, p_missing: falta }); recargar() }, 'Documentación actualizada.') }}>
          <p className="tenue chico">DNI {p.dni}. {p.career_name}. {p.email}</p>
          <fieldset className="campo">
            <legend className="titulo">Lo que recibió la universidad</legend>
            <div className="opciones">{CHECK.map(([k, t]) => (
              <label key={k} className="opcion"><input type="checkbox" checked={!!c[k]} onChange={(ev) => setC({ ...c, [k]: ev.target.checked })} />{t}</label>))}</div>
          </fieldset>
          <Campo etiqueta="N.º de trámite (opcional)">{(q) => <input {...q} value={c.tramite ?? ''} onChange={(ev) => setC({ ...c, tramite: ev.target.value })} style={{ maxWidth: 220 }} />}</Campo>
          {!completo && <Campo etiqueta="¿Qué le falta entregar?" ayuda="El aspirante recibe un aviso.">{(q) => <textarea {...q} value={falta} onChange={(ev) => setFalta(ev.target.value)} />}</Campo>}
          <div><button className="boton" disabled={ocupado || ['ADMITIDO_BECADO', 'NO_INGRESANTE'].includes(p.status)}>Guardar documentación</button></div>
        </form>
        <div className="pila">
          <h3>Examen de ingreso</h3>
          {notas.length > 0 && <table className="cruce"><thead><tr><th>Materia</th><th>Nota</th></tr></thead><tbody>{notas.map(([m, v]) => <tr key={m}><td>{m}</td><td>{nota(v)}</td></tr>)}</tbody></table>}
          {enIngreso ? (
            <Form ok={n.condicion === 'ADMITIDO' ? 'Ingreso registrado. La Fundación ya lo ve.' : 'Resultado guardado.'}
              revisar={() => ({ materia: n.nota.trim() && !n.materia.trim() ? 'Escribí la materia.' : '', nota: n.materia.trim() ? fueraDe(n.nota, 0, 10) : '' })}
              enviar={async () => {
                await db.rpc('cargar_resultado', { p_app: p.id, p_scores: n.materia.trim() ? { [n.materia.trim()]: n.nota.replace(',', '.') } : {}, p_status: n.condicion })
                setN({ ...n, materia: '', nota: '' }); recargar(); if (n.condicion !== 'PENDIENTE') cerrar()
              }}>{(ocupado) => <>
              <div className="grilla" style={{ '--min': '120px', '--g': '10px' } as any}>
                <Campo etiqueta="Materia" n="materia">{(q) => <input {...q} value={n.materia} onChange={(ev) => setN({ ...n, materia: ev.target.value })} />}</Campo>
                <Campo etiqueta="Nota" n="nota" ayuda="De 0 a 10.">{(q) => <input {...q} inputMode="decimal" value={n.nota} onChange={(ev) => setN({ ...n, nota: ev.target.value })} />}</Campo>
              </div>
              <Campo etiqueta="Condición" ayuda="Si aprobó y hay cupo, pasa a ser becado.">{(q) => (
                <select {...q} value={n.condicion} onChange={(ev) => setN({ ...n, condicion: ev.target.value })}>{Object.entries(CONDICION).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>)}</Campo>
              <div><button className="boton agua" disabled={ocupado}>Guardar resultado</button></div>
            </>}</Form>
          ) : (
            <p className="nota">{p.status === 'ADMITIDO_BECADO' ? 'Ingresó y ya es becado.' : p.status === 'NO_INGRESANTE' ? 'No ingresó.' : 'Las notas se cargan cuando la Fundación lo derive al ingreso.'}</p>
          )}
        </div>
      </div>
    </Dialogo>
  )
}

function Becados({ d, recargar }: { d: any; recargar: () => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const [s, setS] = useState<any>(null)
  const [f, setF] = useState({ regular: null as boolean | null, materias: '', promedio: '' })
  const abrir = (x: any) => { setS(x); setF({ regular: x.is_regular, materias: String(x.subjects_last_term ?? ''), promedio: x.gpa == null ? '' : String(x.gpa) }) }
  const sin = d.becados.filter((x: any) => !x.regular_confirmed_at).length
  const [importe, setImporte] = useState<any[] | null>(null)
  const importar = (archivo?: File) => archivo && hacer(async () => { setImporte(await db.rpc('importar_regularidad', { p_rows: await leerPlanilla(archivo) })); recargar() })
  return (
    <>
      <Encabezado titulo="Becados" bajada={sin > 0 ? `Regularidad: faltan ${sin} por confirmar.` : 'Regularidad: están todos confirmados.'}>
        <Exportar nombre="becados" titulo={'Becados en ' + d.university.name} columnas={['Nombre', 'DNI', 'Carrera', 'Año', 'Promedio', 'Regular', 'Confirmado']}
          filas={() => d.becados.map((x: any) => [x.full_name, x.dni, x.career_name, x.study_year, x.gpa, x.is_regular == null ? '' : x.is_regular ? 'Sí' : 'No', x.regular_confirmed_at ? dia(x.regular_confirmed_at) : ''])} />
      </Encabezado>
      <div className="panel liso">
        <Tabla filas={d.becados} clave={(x: any) => x.id} alAbrir={abrir} vacio={<Vacio titulo="No hay becados activos en tu universidad" />} cols={[
          { t: 'Becado', v: (x: any) => <Persona nombre={x.full_name}>DNI {x.dni}. {x.career_name}</Persona> },
          { t: 'Año', v: (x: any) => x.study_year + '.º', num: true }, { t: 'Promedio', v: (x: any) => nota(x.gpa), num: true },
          { t: 'Regularidad', v: (x: any) => x.is_regular == null ? <Sello>Sin dato</Sello> : <Sello k={x.is_regular ? 'APROBADO' : 'RECHAZADO'}>{x.is_regular ? 'Regular' : 'No regular'}</Sello> },
          { t: 'Confirmado', v: (x: any) => x.regular_confirmed_at ? diaCorto(x.regular_confirmed_at) : 'Pendiente' },
        ]} />
      </div>
      <section className="panel pila" style={{ marginTop: 20, maxWidth: 720 }}>
        <h2>Confirmar desde una planilla</h2>
        <p className="tenue">Descargá la plantilla, completala y subila.</p>
        <div className="fila"><button className="boton borde" onClick={() => hacer(() => exportar('xlsx', 'plantilla-regularidad', '', ['dni', 'regular', 'materias', 'promedio'], [['40111222', 'sí', '4', '7,5']]))}>Descargar plantilla</button>
          <label className="boton">Subir planilla<input type="file" className="sr" accept=".csv,.xlsx" disabled={ocupado} onChange={(ev) => { importar(ev.target.files?.[0]); ev.target.value = '' }} /></label></div>
        {importe && <Resultado filas={importe} />}
      </section>
      {s && (
        <Dialogo titulo={s.full_name} cerrar={() => setS(null)}>
          <Form ok="Regularidad confirmada." revisar={() => ({ materias: fueraDe(f.materias, 0, 20), promedio: fueraDe(f.promedio, 0, 10) })}
            enviar={async () => { await db.rpc('confirmar_regularidad', { p_scholarship: s.id, p_regular: f.regular, p_subjects: Number(f.materias), p_gpa: Number(f.promedio.replace(',', '.')) }); setS(null); recargar() }}>{(ocupado) => <>
            <p className="tenue chico">{s.career_name}, {s.study_year}.º año.</p>
            <SiNo n="regular" etiqueta="¿Es alumno regular?" valor={f.regular} cambiar={(v) => setF({ ...f, regular: v })} ayuda="Si no, la Fundación recibe una alerta." />
            <div className="grilla" style={{ '--min': '150px' } as any}>
              <Campo etiqueta="Materias aprobadas en el cuatrimestre" n="materias">{(q) => <input {...q} inputMode="numeric" required value={f.materias} onChange={(ev) => setF({ ...f, materias: ev.target.value })} />}</Campo>
              <Campo etiqueta="Promedio general" n="promedio">{(q) => <input {...q} inputMode="decimal" required value={f.promedio} onChange={(ev) => setF({ ...f, promedio: ev.target.value })} />}</Campo>
            </div>
            <button className="boton agua" disabled={ocupado}>Confirmar</button>
          </>}</Form>
        </Dialogo>
      )}
    </>
  )
}
