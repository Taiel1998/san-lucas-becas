// Genera los PDF de docs/pdf a partir de los .md: portada con el logo, índice y capturas.
// Uso: npm run documentos            (todos)
//      npm run documentos -- MANUAL-DE-USUARIO
import { readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { marked } from 'marked'
import { chromium } from 'playwright'

const RAIZ = resolve(import.meta.dirname, '..'), url = (p) => pathToFileURL(resolve(RAIZ, p)).href
const DOCS = {
  'MANUAL-DE-USUARIO': ['Manual de usuario', 'Los ocho perfiles, pantalla por pantalla.', 'Manual de usuario.pdf'],
  'MANUAL-TECNICO': ['Manual técnico', 'Arquitectura, datos, seguridad, reglas y pruebas.', 'Manual tecnico.pdf'],
  'DESPLIEGUE-SUPABASE': ['Puesta en línea', 'Base de datos, correo, ingreso y sitio.', 'Puesta en linea sobre Supabase.pdf'],
}
const EQUIPO = ['Maria Paz Traversi', 'Julieta Tatiana Castillo', 'Valentina Castillo', 'Melinda Selles', 'Taiel Vinograd']
const FECHA = new Date().toLocaleDateString('es-AR', { month: 'long', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' })
const ancla = (t) => t.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const ESTILO = `
@font-face { font-family: Archivo; src: url(${url('node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2')}); font-weight: 100 900; font-stretch: 62% 125%; }
@page { size: A4; margin: 20mm 18mm 20mm; } @page :first { margin: 0; }
* { box-sizing: border-box; } body { margin: 0; font: 10.5pt/1.55 Archivo, sans-serif; color: #2b3252; }
.tapa { height: 297mm; padding: 22mm 20mm; display: flex; flex-direction: column; break-after: page; }
.tapa .marca { display: flex; align-items: center; gap: 4mm; text-transform: uppercase; font-stretch: 76%; line-height: 1.05; color: #25305b; font-size: 12pt; } .tapa .marca img { height: 16mm; } .tapa .marca b, .tapa .marca span { display: block; }
.tapa .logo { flex: 1; display: grid; place-items: center; } .tapa .logo div { width: 118mm; height: 118mm; border-radius: 50%; background: radial-gradient(circle, #e2f1ec 0 62%, #eef3fb 62%); display: grid; place-items: center; } .tapa .logo img { width: 96mm; }
.tapa h1 { font-size: 40pt; font-weight: 820; font-stretch: 76%; line-height: 0.98; text-transform: uppercase; color: #25305b; margin: 0; } .tapa h1 span { display: block; font-weight: 350; color: #2e7d6b; }
.tapa p { font-size: 13pt; margin: 5mm 0 7mm; color: #55607f; } .tapa .pie { border-top: 0.5mm solid #2e7d6b; padding-top: 5mm; display: grid; grid-template-columns: 1.3fr 1fr; gap: 8mm; font-size: 10.5pt; } .tapa .pie b { display: block; color: #2e7d6b; margin-bottom: 1mm; }
.indice { break-after: page; } .indice h2 { margin-top: 0; border: 0; } .indice ol { list-style: none; padding: 0; margin: 0; } .indice li { border-bottom: 0.2mm solid #dfe5e8; } .indice a { display: block; padding: 2.4mm 0; color: #25305b; text-decoration: none; font-size: 12pt; font-weight: 550; } .indice li.sub { border: 0; } .indice li.sub a { padding: 0.8mm 0 0.8mm 6mm; font-size: 10.5pt; font-weight: 400; color: #55607f; }
h2, h3, h4 { color: #25305b; font-stretch: 86%; line-height: 1.2; break-after: avoid; } h2 { font-size: 19pt; font-weight: 780; margin: 11mm 0 3.5mm; padding-bottom: 2mm; border-bottom: 0.5mm solid #2e7d6b; } h3 { font-size: 13.5pt; font-weight: 700; margin: 7mm 0 2mm; }
p, ul, ol { margin: 0 0 3mm; } ul, ol { padding-left: 6mm; } li { margin-bottom: 1.2mm; } li::marker { color: #2e7d6b; } p, li { orphans: 3; widows: 3; } a { color: #1f6353; } hr { display: none; }
p:has(+ p > img:only-child):not(:has(> img)) { break-after: avoid; break-inside: avoid; } p:has(> img:only-child) { break-inside: avoid; margin: 4mm 0 6mm; } p > img { display: block; width: 100%; border: 0.3mm solid #dfe5e8; border-radius: 2.5mm; }
.pasos p > img { width: 74%; margin: auto; } .indice.largo ol { columns: 2; column-gap: 10mm; } .indice.largo li { break-inside: avoid; } .indice.largo li.con { break-after: avoid; border: 0; }
table { width: 100%; border-collapse: collapse; margin: 2mm 0 5mm; font-size: 9.3pt; line-height: 1.4; } th { text-align: left; color: #25305b; border-bottom: 0.4mm solid #25305b; padding: 1.8mm 2mm; } td { border-bottom: 0.2mm solid #dfe5e8; padding: 1.8mm 2mm; vertical-align: top; } tr { break-inside: avoid; } thead { display: table-header-group; }
code { font: 0.88em/1.4 'DejaVu Sans Mono', Consolas, monospace; background: #eef4f2; border-radius: 1mm; padding: 0.2mm 1mm; overflow-wrap: anywhere; } pre { background: #f4f7f6; border: 0.2mm solid #dfe5e8; border-radius: 2mm; padding: 3.5mm; break-inside: avoid; white-space: pre-wrap; font-size: 8.6pt; } pre code { background: none; padding: 0; }
`
const pedidos = process.argv.slice(2), lista = Object.entries(DOCS).filter(([n]) => !pedidos.length || pedidos.includes(n))
mkdirSync(resolve(RAIZ, 'docs/pdf'), { recursive: true })
const nav = await chromium.launch()
await Promise.all(lista.map(async ([nombre, [titulo, bajada, salida]]) => {
  // El título del documento va en la portada; los títulos llevan ancla para el índice.
  const md = readFileSync(resolve(RAIZ, `docs/${nombre}.md`), 'utf8').replace(/^# .*\n/, '')
  const indice = [...md.replace(/```[\s\S]*?```/g, '').matchAll(/^(##|###) (.+)$/gm)].map(([, n, t]) => [n.length, t])
  const cuerpo = marked.parse(md).replace(/<(h[23])>(.*?)<\/\1>/g, (_, h, t) => `<${h} id="${ancla(t)}">${t}</${h}>`)
  const logo = url('src/assets/logo-san-lucas.webp')
  const html = `<!doctype html><html lang="es"><meta charset="utf-8"><title>${titulo}</title><style>${ESTILO}</style>
<section class="tapa"><div class="marca"><img src="${logo}" alt=""><span><b>Fundación Pastoral</b>Universitaria San Lucas</span></div><div class="logo"><div><img src="${logo}" alt=""></div></div>
<h1>${titulo}<span>San Lucas Becas</span></h1><p>${bajada}</p>
<div class="pie"><div><b>Equipo 1, Impulso</b>${EQUIPO.join('<br>')}</div><div><b>Referente de la Pastoral</b>Mauricio Cuellar<br><br><b>Versión en revisión</b>${FECHA[0].toUpperCase() + FECHA.slice(1)}</div></div></section>
<nav class="indice${indice.length > 20 ? ' largo' : ''}"><h2>Contenido</h2><ol>${indice.filter(([n]) => n === 2 || nombre === 'MANUAL-DE-USUARIO').map(([n, t], i, l) => `<li class="${n === 3 ? 'sub' : l[i + 1]?.[0] === 3 ? 'con' : ''}"><a href="#${ancla(t)}">${t}</a></li>`).join('')}</ol></nav>
<main class="${nombre === 'MANUAL-DE-USUARIO' ? 'pasos' : ''}">${cuerpo}</main></html>`
  const temporal = resolve(RAIZ, `docs/.${nombre}.html`)               // al lado de las capturas, para que las rutas relativas anden
  writeFileSync(temporal, html)
  try {
    const p = await nav.newPage(); await p.goto(pathToFileURL(temporal).href, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready)
    const rotas = await p.$$eval('img', (is) => is.filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src')))
    if (rotas.length) throw new Error(`Imágenes que faltan en ${nombre}: ${rotas.join(', ')}`)
    const pie = 'font: 8px Archivo, Arial, sans-serif; color: #6b7590; width: 100%; padding: 0 18mm; display: flex; justify-content: space-between;'
    await p.pdf({ path: resolve(RAIZ, 'docs/pdf', salida), preferCSSPageSize: true, printBackground: true, tagged: true, outline: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
      footerTemplate: `<div style="${pie}"><span>San Lucas Becas, ${titulo.toLowerCase()}</span><span><span class="pageNumber"></span> de <span class="totalPages"></span></span></div>` })
    console.log('✓', salida)
  } finally { rmSync(temporal, { force: true }) }
}))
await nav.close()
