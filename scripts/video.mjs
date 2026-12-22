// Arma el video de avance (alrededor de un minuto) a partir de la aplicación real en modo demo:
// graba cada escena con Playwright, le pone un marco con el texto y une todo con ffmpeg.
//   npm run build && npm run preview &      (la app tiene que estar en http://127.0.0.1:4173)
//   node scripts/video.mjs                  → docs/video/avance-san-lucas-becas.mp4
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const BASE = process.env.BASE ?? 'http://127.0.0.1:4173/'
const TMP = resolve(process.env.TMP_VIDEO ?? '.video-tmp'), SALIDA = resolve('docs/video')
const W = 1280, H = 720, BARRA = 80                       // lienzo final y franja de texto
const ESC = { w: W, h: H - BARRA }                        // escritorio: ocupa todo el ancho
const CEL = { w: 390, h: 780, ancho: 300, alto: 600, x: 880, y: 20 }   // celular: se muestra a la derecha
const espera = (p, ms) => p.waitForTimeout(ms)
const fuente = (f) => 'data:font/woff2;base64,' + readFileSync(resolve('node_modules/@fontsource-variable/archivo/files/' + f)).toString('base64')

rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true }); mkdirSync(SALIDA, { recursive: true })
const navegador = await chromium.launch()
const opciones = { locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' }

/** Graba una sesión y devuelve el archivo con las marcas de tiempo de cada escena. */
async function grabar(nombre, tam, guion) {
  const ctx = await navegador.newContext({ ...opciones, viewport: { width: tam.w, height: tam.h }, recordVideo: { dir: TMP, size: { width: tam.w, height: tam.h } }, ...(tam === CEL ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) })
  const t0 = Date.now()
  const p = await ctx.newPage(); p.setDefaultTimeout(8000)
  const escenas = []
  // El video arranca unas décimas después que el reloj: se deja aire antes y después de cada escena para que el corte no muestre la pantalla siguiente.
  const escena = async (texto, f, extra = {}) => { await espera(p, 500); const ini = Date.now() - t0; await f(); escenas.push({ ...extra, texto, ini, dur: Date.now() - t0 - ini }); await espera(p, 800) }
  const entrar = async (email) => {
    await p.goto(BASE + '#/ingresar'); await p.getByLabel('Correo electrónico').fill(email); await p.getByLabel('Clave').fill('demo1234')
    await p.getByRole('button', { name: 'Ingresar', exact: true }).click(); await p.locator('.barra').waitFor({ timeout: 60000 })
    await p.locator('.cargando').waitFor({ state: 'detached' }).catch(() => {}); await p.addStyleTag({ content: '.demo{display:none}' }); await espera(p, 500)
  }
  const salir = async () => { await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Cerrar sesión' }).click(); await espera(p, 300) }
  const ir = async (ruta) => { await p.goto(BASE + '#' + ruta); await p.locator('.cargando').waitFor({ state: 'detached' }).catch(() => {}) }
  const bajar = async (px, ms = 1400) => { await p.evaluate(([y, d]) => new Promise((ok) => { const a = scrollY, t = performance.now(); const paso = (n) => { const k = Math.min(1, (n - t) / d); scrollTo(0, a + y * (0.5 - Math.cos(Math.PI * k) / 2)); k < 1 ? requestAnimationFrame(paso) : ok() }; requestAnimationFrame(paso) }), [px, ms]) }
  await guion({ p, escena, entrar, salir, ir, bajar })
  await ctx.close()
  return { archivo: await p.video().path(), escenas, tam, nombre }
}

// ---------------------------------------------------------------- guion
const celular = await grabar('celular', CEL, async ({ p, escena, entrar, salir, ir, bajar }) => {
  await entrar('postulante@demo.test')
  await escena('Postulante: se inscribe desde el celular, rinde un test de lectura con tiempo, sube sus documentos y reserva la charla con su código QR.', async () => {
    await espera(p, 1500); await bajar(260, 1200); await espera(p, 500)
    await ir('/charla'); await espera(p, 700)
    await p.getByRole('button', { name: /^Reservar: / }).first().click(); await p.getByAltText('Código QR de tu reserva').waitFor(); await espera(p, 400)
    await bajar(170, 800); await espera(p, 2000)
  }, { titulo: 'Postulante', puntos: ['Formulario en 5 pasos con guardado automático', 'Test de lectura cronometrado', 'Pre-filtro con respuesta en el momento', 'Charla con código QR'] })
  await salir(); await entrar('campo@demo.test')
  await escena('Voluntariado socioambiental: releva el hogar desde el teléfono. Sin señal, queda guardado y se envía solo al recuperar conexión.', async () => {
    await espera(p, 1300)
    await p.getByRole('link', { name: 'Empezar el relevamiento' }).first().click(); await espera(p, 900)
    await bajar(520, 1700); await p.getByText('Alquilada', { exact: true }).click(); await espera(p, 500); await bajar(520, 1500); await espera(p, 700)
  }, { titulo: 'Visita en campo', puntos: ['Formulario del hogar tabulado', 'Funciona sin conexión', 'La dupla no ve los montos declarados'] })
  await p.evaluate(() => localStorage.clear()); await salir(); await entrar('becado@demo.test')
  await escena('Becado: carga su reporte periódico y ve su propio semáforo y cuánto le falta para renovar.', async () => {
    await espera(p, 1700); await bajar(430, 1500); await espera(p, 1500)
  }, { titulo: 'Becado', puntos: ['Semáforo en regla, preventivo o crítico', 'Metas de renovación a la vista', 'Pedido de acompañamiento confidencial'] })
})

const escritorio = await grabar('escritorio', ESC, async ({ p, escena, entrar, salir, ir, bajar }) => {
  await p.goto(BASE); await p.getByText('Convocatorias abiertas').waitFor({ timeout: 60000 }); await espera(p, 400)
  await escena('Un solo sistema para todo el recorrido: de la preinscripción a la renovación de la beca.', async () => { await espera(p, 1700); await bajar(560, 1300); await espera(p, 700) })
  await entrar('fundacion@demo.test')
  await escena('Fundación: tablero de retención, con UADE frente a las demás universidades y la entrega de reportes.', async () => { await espera(p, 2300); await bajar(330, 1200); await espera(p, 1200) })
  await p.evaluate(() => scrollTo(0, 0))
  await escena('Legajo único: se busca a la persona por nombre y aparece toda su historia en un solo lugar.', async () => {
    await p.getByRole('searchbox').pressSequentially('joaquin ve', { delay: 95 }); await espera(p, 900)
    await p.locator('.buscador li button').first().click(); await p.getByRole('tab', { name: 'Seguimiento' }).waitFor(); await espera(p, 2000)
    await bajar(300, 1000); await espera(p, 900); await p.evaluate(() => scrollTo(0, 0))
    await p.getByRole('tab', { name: 'Seguimiento' }).click(); await espera(p, 1200); await bajar(280, 1000); await espera(p, 900)
  })
  await ir('/alertas')
  await escena('Alertas tempranas automáticas, agrupadas por persona. Cada una se atiende con un plan: qué se hace, quién y cuándo se revisa.', async () => { await espera(p, 1900); await p.getByRole('button', { name: /^Abrir plan: / }).first().click(); await espera(p, 2100) })
  await p.keyboard.press('Escape'); await ir('/socioambiental')
  await escena('Evaluación socioambiental: cruce entre lo declarado, Nosis y la visita, con puntaje y dictamen sugerido.', async () => {
    await espera(p, 1000); await p.locator('tr', { hasText: 'Emanuel Cáceres' }).click(); await p.getByRole('dialog').getByText('Puntaje sugerido').waitFor(); await espera(p, 3700)
  })
  await p.keyboard.press('Escape'); await ir('/aspirantes')
  await escena('Aspirantes: pre-filtro automático, documentos, charla con QR, ingreso y base de re-contacto.', async () => { await espera(p, 2900) })
  await ir('/cronograma')
  await escena('Además: renovaciones con carta de excepción, cronograma, importación desde Excel, exportación y auditoría.', async () => { await espera(p, 2700) })
  await salir(); await entrar('tutor@demo.test')
  await p.getByLabel('Período').selectOption({ label: 'Reporte de diciembre 2026' }); await espera(p, 600)
  await escena('Cada perfil ve solo lo suyo: el tutor UADE compara lo académico, sin datos socioeconómicos ni personales.', async () => {
    await espera(p, 1300); await p.locator('tr', { hasText: 'Joaquín Vera' }).click(); await espera(p, 3200)
  })
})

// ---------------------------------------------------------------- marcos y placas
const logo = 'data:image/webp;base64,' + readFileSync(new URL('../src/assets/logo-san-lucas.webp', import.meta.url)).toString('base64')
const marca = `<img src="${logo}" height="52" alt="">`
const estilo = `<style>
@font-face { font-family: Archivo; src: url('${fuente('archivo-latin-wdth-normal.woff2')}') format('woff2'); font-weight: 100 900; font-stretch: 62% 125%; }
* { margin: 0; box-sizing: border-box; } body { width: ${W}px; height: ${H}px; background: #f5f8f7; color: #25305b; font-family: Archivo, sans-serif; position: relative; overflow: hidden; }
.barra { position: absolute; inset: auto 0 0 0; height: ${BARRA}px; background: #fff; border-top: 2px solid #dde5e2; display: flex; align-items: center; gap: 18px; padding: 0 28px; }
.barra p { font-size: 24px; line-height: 1.25; font-weight: 500; text-wrap: balance; }
.lado { position: absolute; left: 72px; top: 96px; width: 700px; }
.lado small, .placa small { font-size: 21px; color: #2e7d6b; font-weight: 700; letter-spacing: .01em; }
h1 { font-size: 84px; font-stretch: 78%; font-weight: 820; letter-spacing: -0.005em; line-height: .98; margin: 14px 0 34px; text-transform: uppercase; }
ul { list-style: none; padding: 0; display: grid; gap: 16px; } li { font-size: 27px; color: #3d4563; padding-left: 26px; position: relative; }
li::before { content: ''; position: absolute; left: 0; top: .5em; width: 10px; height: 10px; border-radius: 50%; background: #418776; }
.marco { position: absolute; left: ${CEL.x - 12}px; top: ${CEL.y - 12}px; width: ${CEL.ancho + 24}px; height: ${CEL.alto + 24}px; border-radius: 30px; background: #25305b; box-shadow: 0 18px 40px -18px rgb(37 48 91 / .6); }
.placa { position: absolute; inset: 0; padding: 84px 88px; display: flex; flex-direction: column; } .placa h1 { font-size: 104px; margin: 18px 0 22px; } .placa h1 span { display: block; font-weight: 350; color: #418776; }
.emblema { position: absolute; right: 70px; top: 110px; width: 430px; height: 430px; border-radius: 50%; background: radial-gradient(closest-side, #e5f3ee 0 66%, #e7eff8 67% 84%, #f0f4fa 85% 100%); display: grid; place-items: center; } .emblema img { height: 370px; }
.placa .sub { font-size: 28px; color: #575f78; max-width: 680px; line-height: 1.3; } .pie { margin-top: auto; font-size: 22px; color: #575f78; font-weight: 600; display: flex; align-items: center; gap: 14px; }
.cols { display: grid; grid-template-columns: repeat(3, 1fr); gap: 40px; margin-top: 30px; } .cols h2 { font-size: 30px; font-stretch: 82%; font-weight: 800; text-transform: uppercase; margin-bottom: 16px; color: #25305b; }
.cols li { font-size: 20.5px; padding-left: 20px; line-height: 1.28; } .cols li::before { width: 8px; height: 8px; } .cols ul { gap: 11px; }
.cols .a li::before { background: #e6a700; } .cols .p li::before { background: #37659e; }
.cols > div { background: #fff; border: 1px solid #dde5e2; border-radius: 22px; padding: 26px 26px 30px; }
</style>`
const barra = (t) => `<div class="barra">${marca}<p>${t}</p></div>`
const lienzo = await navegador.newPage({ viewport: { width: W, height: H } })
const png = async (nombre, html) => { await lienzo.setContent(estilo + html); await lienzo.evaluate(() => document.fonts.ready); const f = `${TMP}/${nombre}.png`; await lienzo.screenshot({ path: f }); return f }
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: ['ignore', 'inherit', 'inherit'] })
const cod = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-r', '30', '-pix_fmt', 'yuv420p', '-an']
const partes = []
const placa = async (nombre, seg, html) => { const f = await png(nombre, html); const o = `${TMP}/${nombre}.mp4`; ff(['-loop', '1', '-framerate', '30', '-t', String(seg), '-i', f, ...cod, o]); partes.push(o) }
const clip = async (g, i) => {
  const e = g.escenas[i], cel = g.tam === CEL, nombre = `${g.nombre}-${i}`
  const f = await png(nombre, (cel ? `<div class="lado"><small>San Lucas Becas</small><h1>${e.titulo}</h1><ul>${e.puntos.map((x) => `<li>${x}</li>`).join('')}</ul></div><div class="marco"></div>` : '') + barra(e.texto))
  const [w, h, x, y] = cel ? [CEL.ancho, CEL.alto, CEL.x, CEL.y] : [ESC.w, ESC.h, 0, 0]
  const o = `${TMP}/${nombre}.mp4`
  ff(['-loop', '1', '-framerate', '30', '-i', f, '-ss', (e.ini / 1000).toFixed(2), '-t', (e.dur / 1000).toFixed(2), '-i', g.archivo,
    '-filter_complex', `[1:v]fps=30,scale=${w}:${h}:flags=lanczos[v];[0:v][v]overlay=${x}:${y}:shortest=1`, ...cod, o])
  partes.push(o)
}

await placa('inicio', 3.2, `<div class="placa"><div class="emblema"><img src="${logo}" alt=""></div><small>Competencia UADE y Fundación Pastoral Universitaria San Lucas</small><h1>San Lucas <span>Becas</span></h1>
  <p class="sub">Avance del desarrollo al 22 de diciembre de 2026.<br>Todo lo que se ve es la aplicación funcionando, con datos ficticios.</p><div class="pie"><span>Equipo 1, Impulso</span></div></div>`)
await clip(escritorio, 0)
for (let i = 0; i < celular.escenas.length; i++) await clip(celular, i)
for (let i = 1; i < escritorio.escenas.length; i++) await clip(escritorio, i)
await placa('cierre', 6.5, `<div class="placa" style="padding-top:64px"><small>Dónde estamos</small><div class="cols" style="gap:22px">
  <div><h2>Funciona hoy</h2><ul><li>Seguimiento de becados, alertas y renovaciones</li><li>Convocatoria completa, de la inscripción al ingreso</li><li>Legajo único por persona</li><li>8 perfiles con permisos en la base de datos</li><li>89 pruebas de la base y 15 recorridos completos</li></ul></div>
  <div class="a"><h2>En desarrollo</h2><ul><li>Publicación del sitio: la base ya está en Supabase</li><li>Envío real de correos y recordatorios</li><li>Ajuste de umbrales, cupos y carreras con los datos de la Fundación</li></ul></div>
  <div class="p"><h2>Próximos pasos</h2><ul><li>Cargar las planillas históricas reales</li><li>Prueba con usuarios de cada perfil</li><li>Capacitación y manuales finales</li><li>Demo del 5 de febrero</li></ul></div></div>
  <div class="pie">${marca}<span>San Lucas Becas. Equipo 1, Impulso.</span></div></div>`)
await navegador.close()

writeFileSync(`${TMP}/lista.txt`, partes.map((f) => `file '${f}'`).join('\n'))
const final = `${SALIDA}/avance-san-lucas-becas.mp4`
ff(['-f', 'concat', '-safe', '0', '-i', `${TMP}/lista.txt`, '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-shortest',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', final])
const seg = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', final]).toString().trim()
console.log(`${final}: ${Number(seg).toFixed(1)} s`)
console.log([celular, escritorio].flatMap((g) => g.escenas.map((e) => `  ${g.nombre} ${(e.dur / 1000).toFixed(1)} s  ${e.texto.slice(0, 60)}`)).join('\n'))
if (!process.env.CONSERVAR) rmSync(TMP, { recursive: true, force: true })
