// Video explicativo de ejemplo para la página de inicio (unos 25 segundos, sin sonido): una
// placa por cada paso del recorrido. La Fundación puede reemplazarlo por el suyo desde
// Configuración, con un enlace de YouTube o Vimeo.
//   node scripts/video-portada.mjs          → public/video/como-funciona.mp4
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const TMP = resolve('.video-tmp'), SALIDA = resolve('public/video')
const W = 1280, H = 720
const b64 = (f, tipo) => `data:${tipo};base64,` + readFileSync(resolve(f)).toString('base64')
const fuente = b64('node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2', 'font/woff2')
const logo = b64('src/assets/logo-san-lucas.webp', 'image/webp')

const PASOS = [
  ['Postulate', 'Completá el formulario y el test de lectura desde el celular. Lleva unos 30 minutos.'],
  ['Subí tus documentos', 'Una foto clara o un PDF de cada uno. Te avisamos si hay algo para corregir.'],
  ['Vení a la charla', 'Es obligatoria. Reservá tu turno y mostrá tu código QR en la entrada.'],
  ['Recibí la visita', 'Dos voluntarios van a tu casa a conocer a tu familia.'],
  ['Rendí el ingreso', 'Si ingresás a la universidad, tu beca empieza en esta misma cuenta.'],
]
const estilo = `<style>
@font-face { font-family: A; src: url(${fuente}) format('woff2'); font-weight: 100 900; font-stretch: 62% 125%; }
* { box-sizing: border-box; margin: 0; } body { width: ${W}px; height: ${H}px; background: #f5f8f7; font-family: A, sans-serif; color: #25305b; overflow: hidden; }
.placa { position: absolute; inset: 0; padding: 80px 96px; display: flex; flex-direction: column; justify-content: center; }
.marca { position: absolute; left: 96px; top: 56px; display: flex; align-items: center; gap: 14px; font-size: 24px; font-weight: 750; font-stretch: 84%; } .marca img { height: 54px; }
.num { width: 132px; height: 132px; border-radius: 50%; background: #2e7d6b; color: #fff; font-size: 76px; font-weight: 800; font-stretch: 78%; display: grid; place-items: center; margin-bottom: 34px; }
h1 { font-size: 104px; font-stretch: 76%; font-weight: 820; line-height: .96; text-transform: uppercase; max-width: 900px; } h1 span { display: block; font-weight: 350; color: #418776; }
p { font-size: 36px; line-height: 1.28; color: #4a5270; max-width: 820px; margin-top: 26px; }
.puntos { position: absolute; left: 96px; bottom: 60px; display: flex; gap: 12px; } .puntos i { width: 44px; height: 10px; border-radius: 99px; background: #dde5e2; } .puntos i.s { background: #2e7d6b; }
.emblema { position: absolute; right: 84px; top: 50%; translate: 0 -50%; width: 400px; height: 400px; border-radius: 50%; background: radial-gradient(closest-side, #e5f3ee 0 66%, #e7eff8 67% 84%, #f0f4fa 85% 100%); display: grid; place-items: center; } .emblema img { height: 340px; }
</style>`
const marca = `<div class="marca"><img src="${logo}" alt=""><span>San Lucas Becas</span></div>`

rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true }); mkdirSync(SALIDA, { recursive: true })
const navegador = await chromium.launch()
const lienzo = await navegador.newPage({ viewport: { width: W, height: H } })
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: ['ignore', 'inherit', 'inherit'] })
const partes = []
async function placa(nombre, seg, html) {
  await lienzo.setContent(estilo + html); await lienzo.evaluate(() => document.fonts.ready)
  const f = `${TMP}/${nombre}.png`, o = `${TMP}/${nombre}.mp4`
  await lienzo.screenshot({ path: f })
  ff(['-loop', '1', '-framerate', '30', '-t', String(seg), '-i', f, '-vf', `fade=t=in:st=0:d=0.35,fade=t=out:st=${seg - 0.35}:d=0.35:color=0xf5f8f7`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-r', '30', '-pix_fmt', 'yuv420p', '-an', o])
  partes.push(o)
}

await placa('inicio', 3.5, `<div class="placa"><div class="emblema"><img src="${logo}" alt=""></div><h1>Tu beca <span>en cinco pasos</span></h1><p style="max-width:640px">Así es el recorrido, desde la postulación hasta el primer día de clases.</p></div>`)
for (const [i, [t, d]] of PASOS.entries())
  await placa('paso' + i, 3.8, `<div class="placa">${marca}<div class="num">${i + 1}</div><h1>${t}</h1><p>${d}</p><div class="puntos">${PASOS.map((_, n) => `<i class="${n <= i ? 's' : ''}"></i>`).join('')}</div></div>`)
await placa('cierre', 3.5, `<div class="placa"><div class="emblema"><img src="${logo}" alt=""></div><h1>Es gratis <span>y empieza hoy</span></h1><p style="max-width:640px">Creá tu cuenta y seguí cada paso desde tu celular.</p></div>`)
await navegador.close()

writeFileSync(`${TMP}/lista.txt`, partes.map((f) => `file '${f}'`).join('\n'))
const final = `${SALIDA}/como-funciona.mp4`
ff(['-f', 'concat', '-safe', '0', '-i', `${TMP}/lista.txt`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-r', '30', '-an', '-movflags', '+faststart', final])
// la primera placa, como imagen fija mientras el video no empezó
ff(['-i', `${TMP}/inicio.png`, '-vf', 'scale=960:-1', '-q:v', '4', `${SALIDA}/como-funciona.jpg`])
console.log(final, execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size', '-of', 'csv=p=0', final]).toString().trim())
rmSync(TMP, { recursive: true, force: true })
