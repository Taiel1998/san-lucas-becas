import { useState } from 'react'
import { ALERTAS, dia, diasHasta, hoyISO, INTERVENCIONES } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Campo, Carga, Datos, Dialogo, Encabezado, Riesgo, Sello, usarAccion, usarDatos, Vacio } from '../ui'

export default function Pastoral() {
  const { db } = usarSesion()
  const r = usarDatos(() => db.rpc<any[]>('cartera_pastoral'))
  const [abierto, setAbierto] = useState<string | null>(null)
  return (
    <Carga r={r}>{(lista) => {
      const s = lista.find((x) => x.id === abierto)
      const criticos = lista.filter((x) => x.risk_level === 'ROJO').length
      return (
        <>
          <Encabezado titulo="Mi célula" bajada={<>{lista.length} becados a tu cargo{criticos > 0 && <>, {criticos} con alerta crítica</>}. La bitácora es privada.</>} />
          {lista.length === 0 && <div className="panel"><Vacio titulo="Todavía no tenés becados asignados">La Fundación arma las células de acompañamiento.</Vacio></div>}
          <div className="grilla" style={{ '--min': '300px' } as any}>
            {lista.map((x) => {
              const ult = x.interventions[0]
              const dias = ult ? -diasHasta(ult.intervention_date) : null
              return (
                <button key={x.id} className="panel tarjeta" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setAbierto(x.id)}>
                  <div className="fila entre"><b style={{ fontSize: 'var(--t-l)', color: 'var(--tinta)' }}>{x.full_name}</b><Riesgo n={x.risk_level} /></div>
                  <span className="chico tenue">{x.career_name}, {x.study_year}.º año. {x.university_name}</span>
                  <div className="chips">{x.alerts.map((a: any, i: number) => <Sello key={i} k={a.severity}>{ALERTAS[a.type]}</Sello>)}</div>
                  <span className="chico">{dias == null ? 'Sin contactos registrados' : dias === 0 ? 'Último contacto: hoy' : `Último contacto: hace ${dias} ${dias === 1 ? 'día' : 'días'}`}</span>
                </button>
              )
            })}
          </div>
          {s && <Legajo s={s} cerrar={() => setAbierto(null)} recargar={r.recargar} />}
        </>
      )
    }}</Carga>
  )
}

function Legajo({ s, cerrar, recargar }: { s: any; cerrar: () => void; recargar: () => void }) {
  const { db } = usarSesion()
  const { hacer, ocupado } = usarAccion()
  const [f, setF] = useState({ category: 'LLAMADO', date: hoyISO(), notes: '', referred: false })
  const u = s.followups[0]
  return (
    <Dialogo titulo={s.full_name} cerrar={cerrar} ancho>
      <div className="dos">
        <div className="pila">
          <div className="fila"><Riesgo n={s.risk_level} />{s.phone && <a className="boton borde chico" href={'tel:' + s.phone.replace(/[^\d+]/g, '')}>Llamar</a>}<a className="boton borde chico" href={'mailto:' + s.email}>Escribir</a></div>
          {s.alerts.length > 0 && <ul className="lista-alertas">{s.alerts.map((a: any, i: number) => <li key={i} data-s={a.severity}><b>{ALERTAS[a.type]}</b><span>{a.detail}</span></li>)}</ul>}
          <div>
            <h3 style={{ marginBottom: 8 }}>Bitácora de acompañamiento</h3>
            {s.interventions.length ? (
              <ul className="bitacora">{s.interventions.map((i: any) => (
                <li key={i.id}><time>{dia(i.intervention_date)}, {INTERVENCIONES[i.category].toLowerCase()}{i.psychosocial_referred && ' con derivación'}</time><span>{i.notes_private}</span></li>))}</ul>
            ) : <p className="tenue chico">Todavía no hay contactos registrados.</p>}
          </div>
        </div>
        <div className="pila">
          {u ? (
            <div className="panel pila" style={{ '--g': '8px' } as any}>
              <h3>Su último reporte</h3>
              <Datos pares={[['Integración', u.social?.integracion ? u.social.integracion + ' de 5' : null], ['Ánimo', u.social?.animo ? u.social.animo + ' de 5' : null],
                ['Grupo de estudio', u.study_groups ? 'Participa' : 'No participa'], ['Pidió acompañamiento', u.psychosocial_flag ? 'Sí' : 'No'], ['Enviado', dia(u.created_at)]]} />
              {u.difficulties && <p className="nota">“{u.difficulties}”</p>}
            </div>
          ) : <p className="tenue chico">Todavía no envió reportes.</p>}
          <form className="panel pila" onSubmit={(ev) => {
            ev.preventDefault()
            hacer(async () => { await db.rpc('registrar_intervencion', { p_scholarship: s.id, p_category: f.category, p_notes: f.notes, p_referred: f.referred, p_date: f.date }); setF({ ...f, notes: '', referred: false }); recargar() }, 'Contacto registrado.')
          }}>
            <h3>Registrar un contacto</h3>
            <div className="grilla" style={{ '--min': '130px', '--g': '10px' } as any}>
              <Campo etiqueta="Tipo">{(q) => <select {...q} value={f.category} onChange={(ev) => setF({ ...f, category: ev.target.value })}>{Object.entries(INTERVENCIONES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Campo>
              <Campo etiqueta="Fecha">{(q) => <input {...q} type="date" max={hoyISO()} value={f.date} onChange={(ev) => setF({ ...f, date: ev.target.value })} required />}</Campo>
            </div>
            <Campo etiqueta="¿Qué conversaron?" ayuda="Nota privada.">{(q) => <textarea {...q} value={f.notes} onChange={(ev) => setF({ ...f, notes: ev.target.value })} required />}</Campo>
            <label className="opcion"><input type="checkbox" checked={f.referred} onChange={(ev) => setF({ ...f, referred: ev.target.checked })} />
              <span>Pido una derivación psicosocial. <span className="tenue">Avisa a la Fundación como alerta crítica.</span></span></label>
            <button className="boton agua" disabled={ocupado}>Guardar en la bitácora</button>
          </form>
        </div>
      </div>
    </Dialogo>
  )
}
