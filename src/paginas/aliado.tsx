import { dia, e } from '../lib/formato'
import { usarSesion } from '../sesion'
import { Carga, Encabezado, Persona, Sello, Tabla, usarDatos, Vacio } from '../ui'

const FUERA = ['RECHAZADO_PREFILTRO', 'BAJA_INASISTENCIA', 'DICTAMEN_NO_BECABLE', 'NO_INGRESANTE']
export default function Aliado() {
  const { db } = usarSesion()
  const r = usarDatos(() => db.rpc<any>('seguimiento_aliado'))
  return (
    <Carga r={r}>{({ partner, referidos }) => {
      const en = referidos.filter((x: any) => !FUERA.includes(x.status) && x.status !== 'ADMITIDO_BECADO').length
      const becados = referidos.filter((x: any) => x.status === 'ADMITIDO_BECADO').length
      return (
        <>
          <Encabezado titulo="Mis referidos" bajada={partner} />
          <div className="grilla" style={{ '--min': '160px', marginBottom: 20 } as any}>
            <div className="panel kpi"><b className="cifra">{referidos.length}</b><span>postulaciones enviadas</span></div>
            <div className="panel kpi"><b className="cifra">{en}</b><span>siguen en proceso</span></div>
            <div className="panel kpi"><b className="cifra">{becados}</b><span>ingresaron con beca</span></div>
          </div>
          <div className="panel liso">
            <Tabla filas={referidos} clave={(x: any) => x.full_name} vacio={<Vacio titulo="Todavía no hay postulaciones enviadas">Aparecen cuando alguien elige tu institución al postularse y envía el formulario.</Vacio>} cols={[
              { t: 'Persona', v: (x: any) => <Persona nombre={x.full_name}>{x.career_name}, {x.university_name}</Persona> },
              { t: 'Etapa', v: (x: any) => <Sello k={x.status}>{FUERA.includes(x.status) ? 'No continúa' : e(x.status)}</Sello> },
              { t: 'Documentos por entregar', v: (x: any) => FUERA.includes(x.status) ? '' : x.docs_pendientes > 0 ? x.docs_pendientes : 'Al día', num: true },
              { t: 'Charla', v: (x: any) => x.asistio_charla == null ? 'Sin reserva' : x.asistio_charla ? 'Asistió' : 'Reservada' },
              { t: 'Última novedad', v: (x: any) => dia(x.updated_at) },
            ]} />
          </div>
          <p className="mini tenue" style={{ marginTop: 12, maxWidth: '70ch' }}>Para cuidar a cada persona no mostramos sus datos personales, sus ingresos ni el motivo por el que alguien no continúa. Si necesitás ayudar a un estudiante con su documentación, pedile que entre a su cuenta.</p>
        </>
      )
    }}</Carga>
  )
}
