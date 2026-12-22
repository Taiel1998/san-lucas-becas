const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-AR', o)
function aFecha(v: string | null | undefined): Date | null {
  if (!v) return null
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v)           // fecha sin hora: no se corre por huso
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v)
  return isNaN(+d) ? null : d
}
export const dia = (v?: string | null) => { const d = aFecha(v); return d ? f({ day: 'numeric', month: 'long', year: 'numeric' }).format(d) : 'Sin fecha' }
/** Para tablas: «5 ene», y con el año si no es el actual. */
export const diaCorto = (v?: string | null) => {
  const d = aFecha(v)
  return d ? `${d.getDate()} ${f({ month: 'short' }).format(d).replace('.', '')}${d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear()}` : ''
}
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
export const diaHora = (v?: string | null) => { const d = aFecha(v); return d ? mayuscula(f({ weekday: 'long', day: 'numeric', month: 'long' }).format(d)) + ', ' + hora(v) + ' h' : 'Sin fecha' }
export const hora = (v?: string | null) => { const d = aFecha(v); return d ? f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) : '' }
export const fechaHora = (v?: string | null) => { const d = aFecha(v); return d ? diaCorto(v) + ', ' + hora(v) : 'Sin fecha' }
export const pesos = (n: unknown) => n == null || n === '' || isNaN(Number(n)) ? 'Sin dato' : new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(Number(n))
/** Lee un monto como se escribe acá: «950.000», «$ 1.650.000», «950000,50». Misma regla que monto() en la base. */
export function leerMonto(t: unknown): number | null {
  const x = String(t ?? '').replace(/[$\s]/g, '')
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(x)) return Number(x.replace(/\./g, '').replace(',', '.'))
  return /^\d+([.,]\d{1,2})?$/.test(x) ? Number(x.replace(',', '.')) : null
}
/** Mensaje si el número falta o queda fuera del rango; vacío si está bien. */
export const fueraDe = (t: unknown, min: number, max: number) => {
  const x = String(t ?? '').trim().replace(',', '.')
  return /^\d+(\.\d+)?$/.test(x) && +x >= min && +x <= max ? '' : `Escribí un número de ${min} a ${max}.`
}
export const montoMal = (t: unknown) => leerMonto(t) == null ? 'Escribí el monto en pesos, por ejemplo 950.000.' : ''
export function cuilValido(t: string) {
  const c = t.replace(/\D/g, '')
  if (c.length !== 11) return false
  const r = 11 - ([5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((s, p, i) => s + p * +c[i], 0) % 11)
  return r !== 10 && +c[10] === r % 11
}
export const nota = (n: unknown) => n == null ? 'Sin dato' : Number(n).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
export const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
/** Fecha ISO local dentro de n días. */
export const enDias = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const diasHasta = (v: string) => Math.round((+aFecha(v)! - +aFecha(hoyISO())!) / 864e5)

export const ROLES: Record<string, string> = {
  ADMIN_FUNDACION: 'Fundación San Lucas', BECADO: 'Becado', TUTOR_UADE: 'Tutor UADE', VOLUNTARIO_PASTORAL: 'Voluntariado de seguimiento',
  POSTULANTE: 'Postulante', VOLUNTARIO_CAMPO: 'Voluntariado socioambiental', REFERENTE_UNIVERSITARIO: 'Referente universitario', ALIADO_ESTRATEGICO: 'Aliado estratégico',
}
export const ESTADOS: Record<string, string> = {
  REGISTRADO_SIN_VERIFICAR: 'Sin verificar', POSTULACION_EN_CURSO: 'Postulación en curso', RECHAZADO_PREFILTRO: 'No superó el pre-filtro', PRE_APROBADO: 'Pre-aprobado',
  CHARLA_RESERVADA: 'Charla reservada', CHARLA_ASISTIDA: 'Asistió a la charla', BAJA_INASISTENCIA: 'Baja por inasistencia', SOCIOAMBIENTAL_PENDIENTE: 'Evaluación socioambiental',
  DICTAMEN_BECABLE: 'Becable', DICTAMEN_EN_DUDA: 'En duda', DICTAMEN_NO_BECABLE: 'No becable', INGRESO_EN_EVALUACION: 'Ingreso en evaluación', ADMITIDO_BECADO: 'Ingresó con beca', NO_INGRESANTE: 'No ingresó',
  BECADO_ACTIVO_VERDE: 'En regla', BECADO_SEGUIMIENTO_AMARILLO: 'Seguimiento preventivo', BECADO_RIESGO_ROJO: 'Alerta crítica', EN_RENOVACION: 'En renovación',
  RENOVADA: 'Renovada', RENOVADA_CONDICIONADA: 'Renovada con condición', RENOVADA_CON_CONDICION: 'Renovada con condición', NO_RENOVADA: 'No renovada', EGRESADO: 'Egresó',
  BAJA_ABANDONO: 'Baja', BAJA_VOLUNTARIA: 'Baja voluntaria',
  PENDIENTE: 'Falta subir', EN_REVISION: 'En revisión', APROBADO: 'Aprobado', RECHAZADO: 'Para corregir', ADMITIDO: 'Admitido', NO_ADMITIDO: 'No admitido',
  BECABLE: 'Becable', EN_DUDA: 'En duda', NO_BECABLE: 'No becable', VERDE: 'En regla', AMARILLO: 'Seguimiento preventivo', ROJO: 'Alerta crítica',
}
export const MOTIVOS: Record<string, string> = {
  EDAD: 'La edad está fuera del rango de la convocatoria.', NACIONALIDAD: 'La convocatoria es para personas argentinas o naturalizadas.', ADEUDA_MATERIAS: 'Adeuda materias del secundario.',
  SIN_CUPO: 'Aprobó el ingreso, pero la convocatoria ya había cubierto su cupo.', REQUISITO_ACADEMICO: 'El promedio no alcanza el mínimo.', SANCION_DISCIPLINARIA: 'Registra sanciones disciplinarias.',
  INCOMPATIBILIDAD_CARRERA: 'La carrera elegida no es compatible con el programa.', CORTE_SOCIOECONOMICO: 'El ingreso por integrante supera el tope.',
  FUERA_RADIO_GEOGRAFICO: 'El domicilio queda fuera de la zona donde hacemos visitas.', LECTOCOMPRENSION: 'El test de lectocomprensión no alcanzó el puntaje mínimo.',
  NO_ASISTIO_CHARLA: 'No asistió a la charla informativa.', DICTAMEN_NO_BECABLE: 'El dictamen socioambiental fue no becable.', NO_APROBO_INGRESO: 'No aprobó el ingreso a la universidad.', ABANDONO: 'Abandonó el proceso.',
}
/** Los mismos motivos, dichos a quien se postuló. */
export const MOTIVOS_PERSONA: Record<string, string> = {
  EDAD: 'Tu edad está fuera del rango de esta convocatoria.', NACIONALIDAD: 'Esta convocatoria pide nacionalidad argentina.', ADEUDA_MATERIAS: 'Para esta beca no podés deber materias del secundario.',
  REQUISITO_ACADEMICO: 'Tu promedio no llega al mínimo que pide la universidad.', SANCION_DISCIPLINARIA: 'Esta beca pide no tener sanciones en los últimos tres años.',
  INCOMPATIBILIDAD_CARRERA: 'La carrera que elegiste hoy no tiene beca.', CORTE_SOCIOECONOMICO: 'El ingreso por persona de tu casa supera el tope de la beca.',
  FUERA_RADIO_GEOGRAFICO: 'Vivís fuera de la zona que podemos visitar.', LECTOCOMPRENSION: 'El resultado del test de lectura no alcanzó el mínimo.',
  NO_ASISTIO_CHARLA: 'No registramos tu asistencia a la charla.', DICTAMEN_NO_BECABLE: 'Después de la visita, la Fundación decidió no otorgar la beca.',
  NO_APROBO_INGRESO: 'No aprobaste el ingreso a la universidad.', SIN_CUPO: 'Aprobaste el ingreso, pero ya no quedaban becas.', ABANDONO: 'Dejaste el proceso.',
}
/** Qué puede hacer después: volver a postularse o pedir que revisen un dato. */
export const QUE_HACER = (motivo?: string | null) =>
  ['FUERA_RADIO_GEOGRAFICO', 'LECTOCOMPRENSION', 'ADEUDA_MATERIAS', 'INCOMPATIBILIDAD_CARRERA', 'NO_ASISTIO_CHARLA', 'NO_APROBO_INGRESO', 'SIN_CUPO'].includes(motivo ?? '')
    ? 'Podés volver a postularte: guardamos tus datos y te avisamos de la próxima convocatoria.' : 'Si creés que hay un error, escribile a la Fundación y lo revisamos.'
export const DOCS: Record<string, string> = {
  DNI: 'DNI, frente y dorso', BOLETIN: 'Boletín del último año', CERTIFICADO_ESCOLAR: 'Certificado de alumno regular o de título en trámite', COMPROBANTE_INGRESOS: 'Comprobante de ingresos del hogar',
  CERTIFICADO_REGULAR: 'Certificado de alumno regular', ANALITICO_PARCIAL: 'Analítico parcial', INGRESOS_ACTUALIZADOS: 'Comprobante de ingresos actualizado',
}
export const ALERTAS: Record<string, string> = { ACADEMICO: 'Académico', SOCIOECONOMICO: 'Socioeconómico', PSICOSOCIAL: 'Psicosocial', SEGUIMIENTO: 'Seguimiento' }
export const VIVIENDAS: Record<string, string> = { PROPIA: 'Propia', ALQUILADA: 'Alquilada', PRESTADA: 'Prestada o cedida', INQUILINATO: 'Inquilinato o pensión', PRECARIA: 'Precaria' }
export const e = (k?: string | null) => (k ? ESTADOS[k] ?? k : 'Sin dato')
export const MOTIVO_CORTO: Record<string, string> = {
  EDAD: 'Edad', NACIONALIDAD: 'Nacionalidad', REQUISITO_ACADEMICO: 'Promedio', ADEUDA_MATERIAS: 'Adeuda materias', SANCION_DISCIPLINARIA: 'Sanciones', INCOMPATIBILIDAD_CARRERA: 'Carrera no compatible',
  CORTE_SOCIOECONOMICO: 'Ingreso por integrante', FUERA_RADIO_GEOGRAFICO: 'Fuera de zona', LECTOCOMPRENSION: 'Test de lectura', NO_ASISTIO_CHARLA: 'No fue a la charla',
  DICTAMEN_NO_BECABLE: 'Dictamen no becable', NO_APROBO_INGRESO: 'No aprobó el ingreso', SIN_CUPO: 'Sin cupo', ABANDONO: 'Abandonó',
}
export const REGLAS: Record<string, string> = {
  RITMO_MATERIAS: 'Ritmo de materias', PROMEDIO_BAJO: 'Promedio bajo', NO_REGULAR: 'Perdió la regularidad', RIESGO_ABANDONO: 'Riesgo de abandono', PERDIDA_INGRESOS: 'Pérdida de ingresos',
  APOYO_PSICOSOCIAL: 'Pedido de acompañamiento', DERIVACION_PASTORAL: 'Derivación pastoral', REPORTE_ATRASADO: 'Reporte atrasado', ASISTENCIA_BAJA: 'Asistencia baja',
  SIN_GRUPO_ESTUDIO: 'Sin grupo de estudio', CAIDA_NOTAS: 'Caída de notas', INTEGRACION_BAJA: 'Integración o ánimo', DISCREPANCIA_TUTOR: 'Diferencia con el tutor',
}
export const CANALES: Record<string, string> = { ALIADO: 'Una escuela o institución', REDES: 'Redes sociales', BOCA_A_BOCA: 'Alguien que conozco', MEDIOS: 'Medios de comunicación', OTRO: 'Otro' }
export const SECUNDARIO: Record<string, string> = { CURSANDO: 'Cursando el último año', EGRESADO: 'Terminado, sin materias pendientes', ADEUDA_MATERIAS: 'Terminado, con materias pendientes' }
export const NACIONALIDADES: Record<string, string> = { ARGENTINA: 'Argentina', NATURALIZADA: 'Argentina por naturalización', EXTRANJERA: 'Otra' }
export const EMPLEOS: Record<string, string> = { FORMAL: 'Trabajo registrado', INFORMAL: 'Trabajo no registrado o changas', INDEPENDIENTE: 'Trabajo por cuenta propia', DESOCUPADO: 'Sin trabajo', JUBILACION: 'Jubilación o pensión' }
export const INTERVENCIONES: Record<string, string> = { ENTREVISTA: 'Entrevista', LLAMADO: 'Llamado', VISITA: 'Visita', DERIVACION: 'Derivación' }
export const CAMBIOS: Record<string, string> = { SIN_CAMBIOS: 'Sin cambios', MEJORA: 'Mejoró', PERDIDA_INGRESOS: 'Se perdieron ingresos' }
export const AREAS: Record<string, string> = { TECNOLOGIA: 'Tecnología e ingeniería', SALUD: 'Salud', SOCIALES: 'Ciencias sociales y humanas', GESTION: 'Economía y gestión' }
export const TABLAS: Record<string, string> = {
  users_profiles: 'Persona', applications: 'Postulación', documents: 'Documento', info_sessions_attendance: 'Asistencia a charla', comprehension_tests: 'Test de lectura',
  socioeconomic_evaluations: 'Evaluación socioambiental', university_exam_records: 'Registro de la universidad', scholarships: 'Beca', scholar_followups: 'Reporte del becado',
  tutor_evaluations: 'Ficha del tutor', pastoral_interventions: 'Bitácora pastoral', risk_alerts: 'Alerta', renewals: 'Renovación', convocations: 'Convocatoria', universities: 'Universidad',
  universities_careers: 'Carrera', settings: 'Configuración', tasks: 'Tarea', program_phases: 'Fase del cronograma', partner_schools: 'Aliado', info_sessions: 'Charla', followup_periods: 'Período de seguimiento',
}
export const num = (n: unknown) => n == null || n === '' ? 'Sin dato' : Number(n).toLocaleString('es-AR')
export const primerNombre = (s: string) => s.trim().split(/\s+/)[0]
