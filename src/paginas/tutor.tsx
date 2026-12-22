import { useState } from 'react'
import { dia, nota } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Campo, Carga, Dialogo, Encabezado, Escala, Persona, Riesgo, Sello, Tabla, usarAccion, usarDatos, Vacio } from '../ui'

export default function Tutor() {
  const { db } = usarSesion()
  const r = usarDatos(() => db.rpc<any>('cartera_tutor'))
  const [periodo, setPeriodo] = useState('')
  const [abierto, setAbierto] = useState<string | null>(null)
  return (
    <Carga r={r}>{({ periods, scholars }) => {
      const p = periods.find((x: any) => x.id === periodo) ?? periods[0]
      const de = (s: any) => ({ rep: s.followups.find((f: any) => f.period === p?.id), ficha: s.evaluations.find((x: any) => x.period === p?.id) })
      const faltan = scholars.filter((s: any) => !de(s).ficha).length
      const s = scholars.find((x: any) => x.id === abierto)
      return (
        <>
          <Encabezado titulo="Mi cartera" bajada={p ? <>{scholars.length} becados de UADE. Te faltan {faltan} fichas de «{p.name}», que vence el {dia(p.due_at)}.</> : 'Todavía no hay períodos de seguimiento abiertos.'}>
            {periods.length > 1 && <Campo etiqueta="Período">{(q) => <select {...q} value={p.id} onChange={(ev) => setPeriodo(ev.target.value)}>{periods.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Campo>}
          </Encabezado>
          <p className="nota" style={{ marginBottom: 16 }}>Ves el desempeño académico de cada becado. Los datos socioeconómicos y de acompañamiento personal son confidenciales y no forman parte de esta vista.</p>
          <div className="panel liso">
            <Tabla filas={scholars} clave={(x: any) => x.id} alAbrir={(x: any) => setAbierto(x.id)} vacio={<Vacio titulo="No tenés becados asignados">La Fundación asigna la cartera de cada tutor.</Vacio>} cols={[
              { t: 'Becado', v: (x: any) => <Persona nombre={x.full_name}>{x.career_name}, {x.study_year}.º año</Persona> },
              { t: 'Promedio', v: (x: any) => nota(x.gpa), num: true },
              { t: 'Situación académica', v: (x: any) => <Riesgo n={x.risk_level} /> },
              { t: 'Reporte del becado', v: (x: any) => de(x).rep ? <Sello k="APROBADO">Entregado</Sello> : <Sello k="EN_REVISION">Sin entregar</Sello> },
              { t: 'Tu ficha', v: (x: any) => de(x).ficha ? <Sello k="APROBADO">Cargada</Sello> : <Sello>Pendiente</Sello> },
            ]} />
          </div>
          {s && p && <Ficha s={s} p={p} {...de(s)} cerrar={() => setAbierto(null)} listo={() => { setAbierto(null); r.recargar() }} />}
        </>
      )
    }}</Carga>
  )
}

function Ficha({ s, p, rep, ficha, cerrar, listo }: { s: any; p: any; rep?: any; ficha?: any; cerrar: () => void; listo: () => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const [f, setF] = useState({ academic_rating: ficha?.academic_rating ?? null, attendance_rating: ficha?.attendance_rating ?? null, participation_rating: ficha?.participation_rating ?? null,
    dropout_risk_flag: ficha?.dropout_risk_flag ?? false, observations: ficha?.observations ?? '' })
  const asistencia5 = rep ? Math.round(rep.attendance_pct / 20) : null
  const desvio = (a: number | null, b: number | null) => (a != null && b != null && Math.abs(a - b) >= 2 ? 'desvio' : '')
  return (
    <Dialogo titulo={s.full_name} cerrar={cerrar} ancho>
      <div className="pila">
        <p className="tenue chico">{s.career_name}, {s.study_year}.º año. Promedio {nota(s.gpa)}. Período: {p.name}.</p>
        {s.alerts.length > 0 && <ul className="lista-alertas">{s.alerts.map((a: any, i: number) => <li key={i} data-s={a.severity}><span>{a.detail}</span></li>)}</ul>}
        <div>
          <h3 style={{ marginBottom: 8 }}>Lo que dice el becado y lo que ves vos</h3>
          <div className="envuelve">
            <table className="cruce">
              <thead><tr><th>Aspecto</th><th>Autoevaluación del becado</th><th>Tu ficha</th></tr></thead>
              <tbody>
                <tr><td>Rendimiento académico</td><td>{rep ? rep.academic_self_rating + ' de 5' : 'Sin reporte'}</td><td className={desvio(rep?.academic_self_rating ?? null, f.academic_rating)}>{f.academic_rating ? f.academic_rating + ' de 5' : 'Sin cargar'}</td></tr>
                <tr><td>Asistencia</td><td>{rep ? rep.attendance_pct + ' %' : 'Sin reporte'}</td><td className={desvio(asistencia5, f.attendance_rating)}>{f.attendance_rating ? f.attendance_rating + ' de 5' : 'Sin cargar'}</td></tr>
                <tr><td>Grupos de estudio y participación</td><td>{rep ? (rep.study_groups ? 'Participa' : 'No participa') : 'Sin reporte'}</td><td>{f.participation_rating ? f.participation_rating + ' de 5' : 'Sin cargar'}</td></tr>
                <tr><td>Materias del año</td><td>{rep ? `${rep.subjects_passed} aprobadas, ${rep.subjects_in_progress} en curso` : 'Sin reporte'}</td><td>Promedio {rep ? nota(rep.gpa_partial) : nota(s.gpa)}</td></tr>
              </tbody>
            </table>
          </div>
          <p className="mini tenue" style={{ marginTop: 6 }}>Una diferencia de dos puntos o más se marca y genera una alerta preventiva para la Fundación.</p>
        </div>
        <form className="pila" onSubmit={(ev) => { ev.preventDefault(); hacer(async () => { await db.rpc('enviar_ficha_tutor', { p_scholarship: s.id, p_period: p.id, p: f }); listo() }, 'Ficha guardada.') }}>
          <h3>Tu ficha del período</h3>
          <Escala etiqueta="Rendimiento académico" valor={f.academic_rating} cambiar={(n) => setF({ ...f, academic_rating: n })} />
          <Escala etiqueta="Asistencia a clases y tutorías" valor={f.attendance_rating} cambiar={(n) => setF({ ...f, attendance_rating: n })} />
          <Escala etiqueta="Participación" valor={f.participation_rating} cambiar={(n) => setF({ ...f, participation_rating: n })} />
          <label className="opcion"><input type="checkbox" checked={f.dropout_risk_flag} onChange={(ev) => setF({ ...f, dropout_risk_flag: ev.target.checked })} />
            <span><b>Veo riesgo de abandono.</b> <span className="tenue">Abre una alerta crítica para la Fundación.</span></span></label>
          <Campo etiqueta="Observaciones (opcional)">{(q) => <textarea {...q} value={f.observations} onChange={(ev) => setF({ ...f, observations: ev.target.value })} />}</Campo>
          <div><button className="boton agua" disabled={ocupado || !f.academic_rating || !f.attendance_rating || !f.participation_rating}>{ficha ? 'Actualizar ficha' : 'Guardar ficha'}</button></div>
        </form>
      </div>
    </Dialogo>
  )
}
