// Importación y exportación de planillas. Las librerías pesadas se cargan solo al usarlas.
import Papa from 'papaparse'
import { dia, hoyISO } from './formato'

export type Fila = Record<string, string>
const limpia = (s: unknown) => String(s ?? '').trim()
const clave = (s: unknown) => limpia(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

/** Lee CSV o XLSX y devuelve filas con encabezados normalizados (sin tildes, en minúscula). */
export async function leerPlanilla(archivo: File): Promise<Fila[]> {
  let filas: unknown[][]
  if (/\.xlsx$/i.test(archivo.name)) {
    const { readSheet } = await import('read-excel-file/browser')
    filas = (await readSheet(archivo)) as unknown[][]
  } else {
    const r = Papa.parse<string[]>(await archivo.text(), { skipEmptyLines: true })
    filas = r.data
  }
  const [cab, ...resto] = filas
  if (!cab) throw new Error('El archivo está vacío.')
  const cols = cab.map(clave)
  return resto.filter((f) => f.some((c) => limpia(c))).map((f) => Object.fromEntries(cols.map((c, i) => [c, limpia(f[i])])))
}

export function bajar(blob: Blob, nombre: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = nombre; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
// Una celda que empieza con = + - @ se ejecuta como fórmula al abrir la planilla.
const segura = (v: unknown) => { const s = v == null ? '' : String(v); return /^[=+\-@\t\r]/.test(s) && isNaN(Number(s)) ? "'" + s : s }

export async function exportar(formato: 'csv' | 'xlsx' | 'pdf', nombre: string, titulo: string, columnas: string[], filas: unknown[][]) {
  const datos = filas.map((f) => f.map(segura))
  if (formato === 'csv') return bajar(new Blob(['\ufeff' + Papa.unparse({ fields: columnas, data: datos })], { type: 'text/csv;charset=utf-8' }), nombre + '.csv')
  if (formato === 'xlsx') {
    const { default: writeXlsxFile } = await import('write-excel-file/browser')
    const hoja = [columnas.map((c) => ({ value: c, fontWeight: 'bold' as const })), ...datos.map((f) => f.map((v) => ({ value: v, type: String })))]
    const blob = await (writeXlsxFile as any)(hoja, {}).toBlob()
    return bajar(blob, nombre + '.xlsx')
  }
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ orientation: 'landscape' })
  doc.setFontSize(14); doc.text(titulo, 14, 16)
  doc.setFontSize(9); doc.text('San Lucas Becas, ' + dia(hoyISO()), 14, 22)
  autoTable(doc, { head: [columnas], body: datos, startY: 27, styles: { fontSize: 8 }, headStyles: { fillColor: [20, 38, 63] } })
  bajar(doc.output('blob'), nombre + '.pdf')
}
