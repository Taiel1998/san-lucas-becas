import { bajar } from './archivos'

/** Carta de excepción académica en PDF, lista para firmar y presentar en la universidad. */
export async function cartaExcepcion(x: { full_name: string; dni: string; university_name: string; career_name: string; study_year: number; year: number; exception_reason: string; notes: string }) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF()
  const hoy = new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Fundación Pastoral Universitaria San Lucas', 20, 24)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.text('Buenos Aires, ' + hoy, 190, 36, { align: 'right' })
  doc.text(['A las autoridades de', x.university_name], 20, 50)
  doc.setFont('helvetica', 'bold'); doc.text(`Ref.: solicitud de excepción académica, renovación ${x.year}`, 20, 68)
  doc.setFont('helvetica', 'normal')
  const cuerpo = [
    `Nos dirigimos a ustedes para solicitar que se considere en forma excepcional la continuidad de la beca de ${x.full_name}, DNI ${x.dni}, estudiante de ${x.study_year}.º año de ${x.career_name}.`,
    `Fundamento: ${x.exception_reason}`,
    `Condición acordada con la persona becada: ${x.notes}`,
    'La Fundación se compromete a acompañar el cumplimiento de esta condición durante el próximo ciclo y a informar su evolución.',
    'Sin otro particular, saludamos atentamente.',
  ]
  let y = 82
  for (const p of cuerpo) { const l = doc.splitTextToSize(p, 170); doc.text(l, 20, y); y += l.length * 6 + 6 }
  doc.line(20, y + 22, 90, y + 22)
  doc.text('Presidencia', 20, y + 28); doc.text('Fundación Pastoral Universitaria San Lucas', 20, y + 34)
  const nombre = x.full_name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  bajar(doc.output('blob'), `carta-excepcion-${nombre}.pdf`)
}
