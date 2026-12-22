// Visitas a domicilio con señal mala, en la versión que habla con Supabase. El servicio se simula
// en el navegador para poder cortarlo cuando conviene: ningún relevamiento se puede perder.
//   npm run e2e:senal
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { chromium } from 'playwright'

const API = 'https://prueba.supabase.co', PUERTO = 4175, BASE = `http://127.0.0.1:${PUERTO}/`, SALIDA = 'dist-prueba'
execFileSync('npx', ['vite', 'build', '--base=./', '--outDir', SALIDA], { env: { ...process.env, VITE_SUPABASE_URL: API, VITE_SUPABASE_ANON_KEY: 'clave-de-prueba' }, stdio: 'ignore' })
const servidor = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--outDir', SALIDA, '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { stdio: 'ignore' })   // convive con la vista previa de siempre: es otra carpeta y otro puerto
for (let i = 0; i < 60 && !(await fetch(BASE).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 250))

const UID = '00000000-0000-4000-8000-000000000001', b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const usuario = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'campo@prueba.test', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const sesion = () => { const exp = Math.floor(Date.now() / 1000) + 3600; return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp, role: 'authenticated' })}.firma`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user: usuario } }
const visita = (id, full_name) => ({ id, full_name, address: 'Calle Falsa 123', locality: 'Lanús', zone: 'GBA Sur', phone: '11 5555-0100', school: 'Escuela de prueba', household_size: 4, employment: null, members: [], partner: 'Diego Ferro', scheduled_for: '2026-12-28', visited_at: null })

process.on('exit', () => servidor.kill())
const navegador = await chromium.launch()
/** Un teléfono con la sesión abierta y un servicio que se puede cortar cambiando `s.modo`. */
async function telefono() {
  const ctx = await navegador.newContext({ locale: 'es-AR', viewport: { width: 390, height: 844 } }), p = await ctx.newPage()
  const s = { modo: 'anda', visitas: [visita('v1', 'Kevin Prueba')], recibidas: [] }
  p.setDefaultTimeout(10000)
  await ctx.route(API + '/**', async (r) => {
    const req = r.request(), ruta = new URL(req.url()).pathname, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    const da = (json, status = 200) => r.fulfill({ status, json, headers: cors })
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
    if (s.modo === 'corte') return r.abort('internetdisconnected')
    if (ruta === '/auth/v1/token') return da(sesion())
    if (s.modo === 'vencida') return da({ code: 'PGRST303', message: 'JWT expired', details: null, hint: null }, 401)
    if (ruta.endsWith('/users_profiles')) return da([{ id: 'p1', auth_user_id: UID, role: 'VOLUNTARIO_CAMPO', full_name: 'Marta Quiroga', active: true }])
    if (ruta.endsWith('/rpc/visitas_asignadas')) return da(s.visitas)
    if (ruta.endsWith('/rpc/enviar_visita')) {
      const { p_app, p: datos } = req.postDataJSON(), v = s.visitas.find((x) => x.id === p_app)
      if (s.modo === 'rechaza') return da({ code: 'P0001', message: 'Indicá el tipo de vivienda.', details: null, hint: null }, 400)
      if (v.visited_at) return da({ code: '42501', message: 'Esa visita no está asignada a tu dupla o ya fue enviada.', details: null, hint: null }, 403)
      v.visited_at = new Date().toISOString(); s.recibidas.push(datos)
      return s.modo === 'sin-respuesta' ? r.abort('connectionreset') : da(null)
    }
    return da([])
  })
  const ve = (t) => p.getByText(t).filter({ visible: true }).first().waitFor(), boton = (n) => p.getByRole('button', { name: n, exact: true }).click()
  const guardado = () => p.evaluate(() => JSON.parse(localStorage.getItem('slb.visitas.cola') ?? '{}').v1 ?? JSON.parse(localStorage.getItem('slb.visita.v1') ?? 'null'))
  await p.goto(BASE + '#/ingresar'); await p.getByLabel('Correo electrónico').fill(usuario.email); await p.getByLabel('Clave').fill('una-clave'); await boton('Ingresar'); await ve('Mis visitas')
  const completar = async () => {
    await p.getByRole('link', { name: 'Empezar el relevamiento' }).click()
    const grupo = (n) => p.getByRole('group', { name: n })
    await grupo('Tipo de vivienda').getByText('Alquilada', { exact: true }).click(); await p.getByLabel('Personas que conviven').fill('4')
    await p.getByLabel('Ingresos del hogar por mes').fill('910.000'); await p.getByLabel('Gastos del hogar por mes').fill('830.000')
    await grupo('¿El aspirante trabaja hoy?').getByText('No', { exact: true }).click(); await grupo(/sostener que estudie/).getByText('Sí', { exact: true }).click()
    await grupo('Recomendación').locator('label').first().click(); await p.getByLabel('¿Por qué?').fill('Mostraron los comprobantes y acompañan el estudio.')
  }
  const entregada = async () => { await p.locator('section', { hasText: 'Enviadas' }).getByText('Kevin Prueba').waitFor(); assert.equal(s.recibidas.length, 1, 'llega una sola vez'); assert.equal(s.recibidas[0].income, '910.000'); assert.equal(await guardado(), null, 'recién ahí se borra del teléfono') }
  return { ctx, p, s, ve, boton, guardado, completar, entregada }
}

let mal = 0
const prueba = async (n, f) => { const t = Date.now(), a = await telefono(); try { await f(a); console.log(`  ✓ ${n} (${((Date.now() - t) / 1000).toFixed(1)} s)`) } catch (e) { mal++; console.log(`  ✗ ${n}\n    ${e.message.split('\n').slice(0, 6).join('\n    ')}`); await a.p.screenshot({ path: `e2e/falla-senal-${mal}.png` }) } finally { await a.ctx.close() } }

await Promise.all([
  prueba('la red falla aunque el teléfono diga que hay conexión: queda en espera y se envía después', async (a) => {
    await a.completar(); a.s.modo = 'corte'; await a.boton('Enviar a la Fundación')
    await a.ve('En espera de envío'); assert.equal((await a.guardado()).income, '910.000')
    await a.boton('Enviar ahora'); await a.p.waitForTimeout(800); await a.ve('En espera de envío'); assert.equal((await a.guardado()).income, '910.000')
    a.s.modo = 'anda'; await a.boton('Enviar ahora'); await a.ve('Se envió el relevamiento que estaba en espera.'); await a.entregada()
  }),
  prueba('la sesión venció al volver la señal: no se borra nada', async (a) => {
    await a.completar(); a.s.modo = 'vencida'; await a.boton('Enviar a la Fundación')
    await a.ve('Tu sesión venció'); await a.ve('En espera de envío'); assert.equal((await a.guardado()).income, '910.000')
    a.s.modo = 'anda'; await a.p.reload(); await a.ve('Se envió el relevamiento que estaba en espera.'); await a.entregada()
  }),
  prueba('la base lo devuelve: vuelve a ser borrador, con el motivo a la vista', async (a) => {
    await a.completar(); await a.ctx.setOffline(true); await a.boton('Enviar a la Fundación'); await a.ve('En espera de conexión')
    a.s.modo = 'rechaza'; await a.ctx.setOffline(false)
    await a.ve('No se pudo enviar la visita de Kevin Prueba. Revisala.'); await a.ve('No se envió'); assert.equal((await a.guardado()).income, '910.000')
    await a.p.reload(); await a.p.getByRole('link', { name: 'Revisar y enviar' }).click(); await a.ve('Indicá el tipo de vivienda.')
    assert.equal(await a.p.getByLabel('Ingresos del hogar por mes').inputValue(), '910.000')
    a.s.modo = 'anda'; await a.boton('Enviar a la Fundación'); await a.ve('Relevamiento enviado a la Fundación.'); await a.entregada()
  }),
  prueba('llegó, pero la respuesta se perdió: al reintentar lo reconoce como enviado', async (a) => {
    await a.completar(); a.s.modo = 'sin-respuesta'; await a.boton('Enviar a la Fundación'); await a.ve('En espera de envío')
    a.s.visitas = a.s.visitas.map((x) => ({ ...x })); a.s.modo = 'anda'; await a.boton('Enviar ahora')
    await a.ve('Se envió el relevamiento que estaba en espera.'); await a.entregada()
  }),
  prueba('la visita pasó a otra dupla: avisa, no borra nada y, si vuelve, se envía', async (a) => {
    await a.completar(); await a.ctx.setOffline(true); await a.boton('Enviar a la Fundación'); await a.ve('En espera de conexión')
    const [suya] = a.s.visitas; a.s.visitas = []; await a.ctx.setOffline(false)
    await a.ve('La visita de Kevin Prueba ya no está asignada a vos'); assert.equal((await a.guardado()).income, '910.000'); assert.equal(a.s.recibidas.length, 0)
    await a.boton('Borrar lo cargado'); await a.boton('Cancelar'); assert.equal((await a.guardado()).income, '910.000')
    a.s.visitas = [suya]; await a.p.reload(); await a.ve('Se envió el relevamiento que estaba en espera.'); await a.entregada()
    assert.equal(await a.p.getByText('ya no está asignada').count(), 0)
  }),
  prueba('la visita pasó a otra dupla con el formulario a medio llenar: se puede borrar', async (a) => {
    await a.p.getByRole('link', { name: 'Empezar el relevamiento' }).click(); await a.p.getByLabel('Personas que conviven').fill('4')
    a.s.visitas = []; await a.p.reload(); await a.ve('La visita de Kevin Prueba ya no está asignada a vos')
    await a.boton('Borrar lo cargado'); await a.boton('Borrar'); await a.ve('Se borró de este teléfono.')
    assert.equal(await a.p.getByText('ya no está asignada').count(), 0); assert.equal(await a.guardado(), null)
  }),
  ...[['', 3600], [', con la sesión ya vencida', -60]].map(([caso, resta]) => prueba(`cerrar sesión sin señal${caso}: la cuenta no reaparece al volver la conexión`, async (a) => {
    await a.p.evaluate((resta) => { for (const k of Object.keys(localStorage).filter((k) => k.startsWith('sb-'))) localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), expires_at: Math.floor(Date.now() / 1000) + resta })) }, resta)
    a.s.modo = 'corte'; await a.ctx.setOffline(true); await a.p.getByRole('button', { name: 'Cerrar sesión' }).click()   // sin 'corte', el servicio simulado contesta igual
    await a.p.getByText('Mis visitas').first().waitFor({ state: 'detached' })
    assert.deepEqual(await a.p.evaluate(() => Object.keys(localStorage).filter((k) => /^sb-|sesion|perfil|copia/.test(k))), [], 'no queda ninguna sesión en el teléfono')
    a.s.modo = 'anda'; await a.ctx.setOffline(false); await a.p.goto(BASE + '#/ingresar'); await a.p.reload(); await a.p.getByLabel('Clave').waitFor(); assert.equal(await a.p.getByText('Mis visitas').count(), 0)
  })),
  prueba('la aplicación se abre sin señal, con las visitas y el formulario', async (a) => {
    await a.p.evaluate(() => navigator.serviceWorker.ready); await a.p.reload(); await a.ve('Kevin Prueba'); await a.p.waitForTimeout(1000)
    await a.ctx.setOffline(true); await a.p.reload(); await a.ve('Sin conexión.'); await a.ve('Kevin Prueba')
    await a.completar(); await a.boton('Enviar a la Fundación'); await a.ve('En espera de conexión')
    await a.ctx.setOffline(false); await a.ve('Se envió el relevamiento que estaba en espera.'); await a.entregada()
    await a.p.getByRole('button', { name: 'Cerrar sesión' }).click(); await a.p.waitForTimeout(500)
    assert.deepEqual(await a.p.evaluate(() => Object.keys(localStorage).filter((k) => /visita|perfil|sesion/.test(k) && !['{}', 'null'].includes(localStorage.getItem(k)))), [], 'al cerrar sesión no quedan datos de las familias')
  }),
])
await navegador.close(); servidor.kill()
console.log(mal ? `\n${mal} de 9 fallaron.` : '\n9 pruebas de señal, sin errores.')
process.exit(mal ? 1 : 0)
