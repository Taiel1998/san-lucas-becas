// Pruebas de punta a punta sobre la aplicación compilada, en modo demo (PostgreSQL dentro del
// navegador). Recorren los flujos del negocio como lo haría una persona, cambiando de perfil.
//   npm run build && npm run e2e            (levanta `vite preview` si no está corriendo)
//   CAPTURAS=docs/capturas npm run e2e      (además guarda las pantallas para el manual)
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.env.BASE ?? 'http://127.0.0.1:4173/'
const CAPTURAS = process.env.CAPTURAS
const CLAVE = 'demo1234'
const PDF = { name: 'documento.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% documento de prueba\n') }
// Contra el Supabase local no hay código en pantalla: se lee del buzón de prueba (Mailpit).
const CORREO = process.env.CORREO
async function codigoPorCorreo(email, asunto) {
  for (let i = 0; i < 40; i++) {
    const { messages } = await fetch(`${CORREO}/api/v1/search?query=${encodeURIComponent(`to:${email} subject:"${asunto}"`)}`).then((r) => r.json())
    if (messages?.length) {
      const m = await fetch(`${CORREO}/api/v1/message/${messages[0].ID}`).then((r) => r.json())
      const codigo = m.HTML.match(/>\s*(\d{6})\s*</)?.[1]
      if (codigo) return codigo
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error('No llegó el correo con el código a ' + email)
}
const cuil = (dni, pre = '20') => {
  const d = (pre + dni).split('').map(Number), p = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
  const r = 11 - (d.reduce((s, n, i) => s + n * p[i], 0) % 11)
  return r === 10 ? cuil(dni, '23') : pre + dni + (r === 11 ? 0 : r)
}
const enDias = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' })

let servidor
async function levantar() {
  if (await fetch(BASE).then((r) => r.ok, () => false)) return
  servidor = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', new URL(BASE).port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' })
  for (let i = 0; i < 60; i++) { if (await fetch(BASE).then((r) => r.ok, () => false)) return; await new Promise((r) => setTimeout(r, 500)) }
  throw new Error('No se pudo levantar la aplicación en ' + BASE)
}

const pruebas = []
const prueba = (nombre, f) => pruebas.push([nombre, f])

/** Acciones de alto nivel sobre la página: lo que haría una persona. */
function acciones(p) {
  const a = {
    p,
    ir: async (ruta) => { await p.goto(BASE + '#' + ruta); await p.locator('.cargando').waitFor({ state: 'detached', timeout: 30000 }).catch(() => {}) },
    entrar: async (email, clave = CLAVE) => {
      await p.goto(BASE + '#/ingresar')
      await p.getByLabel('Correo electrónico').fill(email); await p.getByLabel('Clave').fill(clave)
      await p.getByRole('button', { name: 'Ingresar', exact: true }).click()
      await p.locator('.barra').waitFor({ timeout: 60000 })
      await p.locator('.cargando').waitFor({ state: 'detached', timeout: 30000 }).catch(() => {})
    },
    salir: async () => { await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Cerrar sesión' }).click(); await p.getByRole('link', { name: 'Ingresar' }).first().waitFor() },
    aviso: (texto) => p.locator('.avisos').getByText(texto).first().waitFor({ timeout: 20000 }),
    ve: (texto) => p.getByText(texto).first().waitFor({ timeout: 20000 }),
    boton: (nombre) => p.getByRole('button', { name: nombre, exact: true }).first().click(),
    grupo: (leyenda) => p.getByRole('group', { name: leyenda }),
    foto: async (nombre) => {          // para el manual: sin los avisos flotantes encima
      if (!CAPTURAS) return
      await p.waitForTimeout(350); await p.addStyleTag({ content: '.avisos{visibility:hidden}' }).then(async (t) => { await p.screenshot({ path: `${CAPTURAS}/${nombre}.png` }); await t.evaluate((e) => e.remove()) })
    },
  }
  return a
}

// ---------------------------------------------------------------- 1. De la preinscripción a la beca
const NUEVO = { nombre: 'Valentín Prueba', email: 'valentin.prueba@demo.test', clave: 'clave-segura-1', dni: '47111222' }

prueba('Postulante: se registra, completa el formulario, rinde el test y supera el pre-filtro', async ({ p, ir, ve, boton, grupo, aviso, foto }) => {
  await p.goto(BASE)
  await ve('Convocatorias abiertas'); await foto('01-portada')
  await ir('/registro')
  await p.getByLabel('Nombre y apellido').fill(NUEVO.nombre); await p.getByLabel('Correo electrónico').fill(NUEVO.email); await p.getByLabel('Clave').fill(NUEVO.clave)
  await boton('Crear cuenta')
  const codigo = CORREO ? await codigoPorCorreo(NUEVO.email, 'activar la cuenta') : await p.locator('.nota.ambar b').innerText()
  assert.match(codigo, /^\d{6}$/, 'llega el código de verificación (en la demo, en pantalla)')
  await p.getByLabel('Código de verificación').fill(codigo); await boton('Confirmar y entrar')
  await grupo('Universidad').waitFor()

  await grupo('Universidad').getByText('UADE', { exact: true }).click()
  await p.getByLabel('Carrera').selectOption({ label: 'Ingeniería en Informática' })
  await p.getByLabel('¿Cómo te enteraste de la beca?').selectOption({ label: 'Una escuela o institución' })
  await p.getByLabel('¿Qué escuela o institución te lo contó?').selectOption({ label: 'Escuela Técnica N.º 7 (ejemplo)' })
  await boton('Empezar la postulación')

  await p.getByLabel('DNI').fill('123'); await boton('Guardar y seguir')               // el error queda en el campo y con el foco puesto
  await ve('El DNI tiene 7 u 8 números.'); assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('name')), 'dni')
  await p.getByLabel('DNI').fill(NUEVO.dni); await p.getByLabel('CUIL', { exact: true }).fill(cuil(NUEVO.dni))
  await p.getByLabel('Fecha de nacimiento').fill(`${new Date().getFullYear() - 18}-03-10`)
  await p.getByLabel('Nacionalidad').selectOption({ label: 'Argentina' }); await p.getByLabel('Teléfono celular').fill('11 5555-0199')
  await p.getByLabel('Domicilio').fill('Av. Siempreviva 742'); await p.getByLabel('Localidad o barrio').selectOption({ label: 'Lanús' })
  await foto('02-postulacion-datos')
  await boton('Guardar y seguir')

  await p.getByLabel('Escuela secundaria').fill('EEM N.º 12 (ejemplo)'); await p.getByLabel('Promedio general').fill('8,5')
  await p.getByLabel('¿Cómo está tu secundario?').selectOption({ label: 'Cursando el último año' })
  await grupo(/sanciones disciplinarias/).getByText('No', { exact: true }).click()
  await boton('Guardar y seguir')

  await p.getByLabel('¿Cuántas personas viven en tu casa?').fill('4'); await p.getByLabel('Ingresos del hogar por mes').fill('900.000'); await ve('$ 900.000'); await p.getByLabel('Gastos del hogar por mes').fill('$ 820.000')      // con punto de miles, como se escribe acá
  await p.getByLabel('Trabajo de quien más aporta en tu casa').selectOption({ label: 'Trabajo no registrado o changas' })
  await boton('Agregar persona'); await p.getByLabel('Vínculo').fill('Madre'); await p.getByLabel('Edad').fill('45'); await p.getByLabel('Ocupación').fill('Empleada de comercio')
  await boton('Guardar y seguir')

  await ve('un solo intento'); await boton('Empezar el test')
  await p.getByRole('timer').waitFor()
  for (const r of ['Ofrecer un lugar tranquilo para hacer la tarea', 'Que crecieron donde se sumaron actividades', 'Oponer un dato a una opinión',
    'Porque la gente adquiere la costumbre de entrar', 'Que es una falsa oposición']) await p.getByText(r, { exact: true }).click()
  await boton('Enviar el test'); await ve('Te falta 1 pregunta'); await boton('Cancelar')
  await p.getByText('La puerta de la biblioteca', { exact: true }).click()
  await foto('03-test-de-lectura')
  await boton('Enviar el test'); await aviso('Test enviado.')
  await ve('100 %'); await boton('Seguir')

  await p.getByText('Declaro que los datos que cargué son verdaderos').click()
  await boton('Enviar postulación')
  await ve('¡Pasaste la primera etapa!'); await foto('04-pre-aprobado')
})

prueba('Postulante: sube sus documentos y reserva la charla con su código QR', async (a) => {
  const { p, ir, ve, aviso, foto } = a
  await ir('/documentos')
  for (let i = 0; i < 4; i++) { await p.locator('input[type=file]').nth(i).setInputFiles(PDF); await p.locator('.sello', { hasText: 'En revisión' }).nth(i).waitFor() }
  assert.equal(await p.locator('input[type=file]').count(), 4, 'mientras no los aprueben, puede reemplazarlos')
  await foto('05-documentos')
  await ir('/charla')
  await p.getByRole('button', { name: /^Reservar: / }).first().click(); await aviso('Turno reservado.')
  await p.getByAltText('Código QR de tu reserva').waitFor()
  a.codigo = (await p.locator('.panel b.cifra').first().innerText()).trim()
  assert.match(a.codigo, /^[0-9A-F]{8}$/)
  await foto('06-charla-qr')
  await ir('/'); await ve('Lo que ya hiciste'); await foto('07-mi-estado')
  await a.salir()
})

prueba('Fundación: encuentra a la persona por nombre, aprueba documentos, la acredita con el código y arma la dupla', async (a) => {
  const { p, ir, ve, aviso, boton, foto } = a
  await a.entrar('fundacion@demo.test')
  await ve('Tablero de retención'); await foto('10-tablero')
  await p.getByRole('searchbox').fill('valentin pru')                       // sin tilde, como se busca en la práctica
  await p.locator('.buscador li button', { hasText: NUEVO.nombre }).click()
  await ve('Charla reservada')
  await p.getByRole('tab', { name: 'Postulación' }).click()
  for (let i = 0; i < 4; i++) { await p.getByRole('button', { name: /^Aprobar / }).first().click(); await p.locator('.docs .sello', { hasText: 'Aprobado' }).nth(i).waitFor() }
  await foto('11-legajo-postulacion')

  await ir('/charlas')
  await boton('Acreditar con QR')
  await p.getByLabel('O escribí el código').fill(a.codigo); await boton('Acreditar')
  await p.getByRole('dialog').getByText(NUEVO.nombre).first().waitFor(); await foto('12-acreditacion')
  await p.keyboard.press('Escape')

  await ir('/socioambiental')
  await p.locator('tr', { hasText: NUEVO.nombre }).click()
  await p.getByLabel('Voluntario 1').selectOption({ label: 'Marta Quiroga' }); await p.getByLabel('Voluntario 2').selectOption({ label: 'Diego Ferro' })
  await p.getByLabel('Fecha de la visita').fill(enDias(1))
  await p.getByRole('dialog').getByRole('button', { name: 'Guardar', exact: true }).click(); await aviso('Dupla asignada.')
  await a.salir()
})

prueba('Voluntariado de campo: completa el relevamiento sin conexión y se envía solo al volver la señal', async (a) => {
  const { p, ve, aviso, grupo, boton, foto } = a
  await a.entrar('campo@demo.test')
  // un relevamiento que la base no acepta vuelve a ser borrador, con el motivo: no se pierde
  const kevin = p.locator('article', { hasText: 'Kevin Maldonado' }); await kevin.waitFor()
  const id = (await kevin.getByRole('link', { name: 'Empezar el relevamiento' }).getAttribute('href')).split('/').pop()
  await p.evaluate((x) => localStorage.setItem('slb.visitas.cola', JSON.stringify({ [x]: { income: '910.000' } })), id); await p.reload()
  await aviso('No se pudo enviar la visita de Kevin Maldonado.'); await kevin.getByText('No se envió').waitFor()
  await kevin.getByRole('link', { name: 'Revisar y enviar' }).click(); assert.equal(await p.getByLabel('Ingresos del hogar por mes').inputValue(), '910.000')
  await p.getByRole('link', { name: 'Seguir después' }).click()
  await p.locator('article', { hasText: NUEVO.nombre }).getByRole('link', { name: 'Empezar el relevamiento' }).click()
  await ve('Lo que declaró la familia')
  assert.equal(await p.getByText('900.000').count(), 0, 'la dupla no ve los montos declarados')
  await grupo('Tipo de vivienda').getByText('Alquilada', { exact: true }).click()
  await p.getByLabel('Ambientes').fill('3'); await p.getByLabel('Personas que conviven').fill('4'); await p.getByLabel('Personas a cargo').fill('2')
  await p.getByLabel('Ingresos del hogar por mes').fill('910.000'); await p.getByLabel('Gastos del hogar por mes').fill('830.000')
  await grupo('¿El aspirante trabaja hoy?').getByText('No', { exact: true }).click()
  await grupo(/sostener que estudie sin trabajar/).getByText('Sí', { exact: true }).click()
  await grupo('Recomendación').locator('label').first().click()
  await p.getByLabel('¿Por qué?').fill('La familia mostró los comprobantes y acompaña el proyecto de estudiar.')
  await foto('20-relevamiento')
  await p.context().setOffline(true)
  await boton('Enviar a la Fundación'); await aviso('Sin conexión.')
  await ve('En espera de conexión'); await foto('21-sin-conexion')
  await p.context().setOffline(false)
  await aviso('Se envió el relevamiento que estaba en espera.')
  await p.locator('section', { has: p.getByRole('heading', { name: 'Enviadas' }) }).getByText(NUEVO.nombre).waitFor()
  await a.salir()
})

prueba('Fundación: cruza lo declarado con la visita, dictamina y deriva al ingreso', async (a) => {
  const { p, ir, aviso, boton, foto } = a
  await a.entrar('fundacion@demo.test')
  await ir('/socioambiental')
  await p.locator('tr', { hasText: NUEVO.nombre }).click()
  const d = p.getByRole('dialog')
  await d.getByText('Puntaje sugerido').waitFor(); await foto('22-evaluacion-socioambiental')
  assert.equal(await d.getByRole('radio', { checked: true }).count(), 0, 'el dictamen no viene elegido')
  await d.getByRole('button', { name: 'Registrar dictamen' }).click(); await d.getByText('Elegí una opción.').waitFor()
  await d.locator('label', { hasText: /^Becable/ }).click()
  await d.getByLabel('Fundamento').fill('Situación verificada en la visita.')
  await d.getByRole('button', { name: 'Registrar dictamen' }).click(); await aviso('Dictamen registrado.')
  await d.getByRole('button', { name: 'Derivar al ingreso' }).click(); await aviso('Derivado a la universidad.')
  await p.keyboard.press('Escape')
  await a.salir()
})

prueba('Universidad: marca lo recibido, carga la nota y la persona pasa a ser becada', async (a) => {
  const { p, aviso, foto } = a
  await a.entrar('uade@demo.test')
  await p.locator('tr', { hasText: NUEVO.nombre }).click()
  const d = p.getByRole('dialog')
  for (const c of ['Inscripción', 'Documentación personal', 'Título o constancia del secundario', 'Carta de recomendación']) await d.getByText(c, { exact: true }).click()
  await d.getByLabel('N.º de trámite (opcional)').fill('T-70001')
  await d.getByRole('button', { name: 'Guardar documentación' }).click(); await aviso('Documentación actualizada.')
  await d.getByLabel('Materia').fill('Matemática'); await d.getByLabel('Nota').fill('8,5')
  await d.getByLabel('Condición').selectOption({ label: 'Aprobó el ingreso' }); await foto('30-universidad-ingreso')
  await d.getByRole('button', { name: 'Guardar resultado' }).click(); await aviso('Ingreso registrado.')
  await p.locator('tr', { hasText: NUEVO.nombre }).getByText('Ingresó con beca').waitFor()
  assert.equal(await p.getByText('900.000').count(), 0, 'la universidad no ve datos socioeconómicos')
  await a.salir()
})

prueba('La misma cuenta ahora es de becado, y el legajo único guarda toda la historia', async (a) => {
  const { p, ve, foto } = a
  await a.entrar(NUEVO.email, NUEVO.clave)
  await ve('Hola, Valentín'); await ve('Vas en regla'); await foto('31-nuevo-becado')
  await a.salir()
  await a.entrar('fundacion@demo.test')
  await p.getByRole('searchbox').fill(NUEVO.dni)
  await p.locator('.buscador li button', { hasText: NUEVO.nombre }).click()
  await ve('En regla')
  await p.getByRole('tab', { name: 'Historial' }).click()
  for (const t of ['Pre-aprobado', 'Asistió a la charla', 'Becable', 'Ingresó con beca']) await p.locator('.bitacora, .linea, ul', { hasText: t }).first().waitFor()
  await foto('32-legajo-historial')
  await a.salir()
})

// ---------------------------------------------------------------- 2. Seguimiento de becados
prueba('Becado: envía un reporte con dificultades y su semáforo cambia en el momento', async (a) => {
  const { p, ir, ve, grupo, boton, foto } = a
  await a.entrar('becado@demo.test')
  await ve('Vas en regla'); await foto('40-mi-beca')
  await ir('/reporte')
  await boton('Enviar reporte'); await ve('Completá este dato.'); await ve('Elegí una opción.')   // el botón no se apaga: dice qué falta
  await p.getByLabel('Asistencia a clases').fill('60'); await p.getByLabel('Promedio hasta ahora').fill('5,5')
  await p.getByLabel('Materias aprobadas este año').fill('3'); await p.getByLabel('Materias que estás cursando').fill('2')
  await p.getByLabel('Finales rendidos').fill('2'); await p.getByLabel('Finales aprobados').fill('1')
  await grupo('¿Participás de grupos de estudio?').getByText('No', { exact: true }).click()
  await grupo('¿Cómo te está yendo en lo académico?').getByText('2', { exact: true }).click()
  await grupo(/integrado te sentís/).getByText('2', { exact: true }).click()
  await grupo('¿Cómo venís de ánimo?').getByText('2', { exact: true }).click()
  await p.getByLabel('¿Cambió la situación económica en tu casa?').selectOption({ label: 'Se perdieron ingresos' })
  await p.getByLabel(/algo que te esté costando/).fill('Empecé a trabajar a la tarde y no llego a cursar.')
  await foto('41-reporte')
  await boton('Enviar reporte')
  await ve('Reporte enviado'); await ve('Necesitamos hablar con vos'); await foto('42-semaforo-rojo')
  await p.getByRole('link', { name: 'Ver mi beca' }).click(); await ve('Necesitamos hablar con vos'); await ve('Pérdida de ingresos')
  await a.salir()
})

prueba('Tutor UADE y voluntariado pastoral: cargan su ficha y su bitácora sin ver lo confidencial', async (a) => {
  const { p, ve, aviso, grupo, foto } = a
  await a.entrar('tutor@demo.test')
  await ve('Mi cartera')
  assert.equal(await p.getByText('Se perdieron ingresos').count(), 0)
  await p.locator('tr', { hasText: 'Lucía Fernández' }).click()
  const d = p.getByRole('dialog')
  assert.equal(await d.getByText(/trabajar a la tarde/).count(), 0, 'el tutor no lee las dificultades personales')
  for (const g of ['Rendimiento académico', 'Asistencia a clases y tutorías', 'Participación']) await d.getByRole('group', { name: g }).getByText('2', { exact: true }).click()
  await d.getByLabel('Observaciones (opcional)').fill('Dejó de venir a las tutorías.'); await foto('50-ficha-tutor')
  await d.getByRole('button', { name: /Guardar ficha|Actualizar ficha/ }).click(); await aviso('Ficha guardada.')
  await a.salir()

  await a.entrar('pastoral@demo.test')
  await p.locator('button.tarjeta', { hasText: 'Lucía Fernández' }).click()
  const b = p.getByRole('dialog')
  await b.getByText(/trabajar a la tarde/).first().waitFor()                 // el voluntario sí lo lee
  await b.getByLabel('¿Qué conversaron?').fill('Hablamos por teléfono. Va a pedir cambio de turno en el trabajo.'); await foto('51-bitacora-pastoral')
  await b.getByRole('button', { name: 'Guardar en la bitácora' }).click(); await aviso('Contacto registrado.')
  await a.salir()
})

prueba('Fundación: ve la alerta, la resuelve, abre las renovaciones y emite una excepción', async (a) => {
  const { p, ir, ve, aviso, boton, foto } = a
  await a.entrar('fundacion@demo.test')
  await ir('/alertas'); await foto('60-alertas')
  const fila = p.locator('.alertas-de', { hasText: 'Lucía Fernández' }).locator('li', { hasText: 'Pérdida de ingresos' })
  await fila.getByRole('button', { name: /^Resolver/ }).click()
  await p.getByLabel('¿Cómo se resolvió?').fill('Se gestionó un refuerzo de la ayuda económica.')
  await boton('Marcar como resuelta'); await aviso('Alerta resuelta.')
  await fila.waitFor({ state: 'detached' })

  await ir('/renovaciones')
  await boton('Abrir renovaciones'); await boton('Abrir y avisar'); await aviso('abiertas.'); await ve('Por resolver (')
  await p.locator('tr', { hasText: 'Lucía Fernández' }).click()
  const d = p.getByRole('dialog')
  await d.getByText('Renovar con condición', { exact: false }).first().click()
  await d.getByRole('textbox', { name: 'Condición' }).fill('Recuperar dos materias en el curso de verano.')
  await d.getByText('Emitir carta de excepción académica').click()
  await d.getByLabel('Fundamento de la excepción').fill('Tuvo que empezar a trabajar por la pérdida de ingresos del hogar y ya acordó un cambio de turno.')
  await foto('61-renovacion-excepcion')
  await d.getByRole('button', { name: 'Confirmar resolución' }).click(); await aviso('Renovación resuelta.')
  const [carta] = await Promise.all([p.waitForEvent('download'), d.getByRole('button', { name: 'Descargar carta de excepción' }).click()])
  assert.match(carta.suggestedFilename(), /^carta-excepcion-.*\.pdf$/)
  await p.keyboard.press('Escape')
})

prueba('Fundación: importa una planilla histórica y exporta los listados', async (a) => {
  const { p, ir, ve, foto } = a
  await ir('/importar')
  const csv = ['nombre;dni;cuil;email;universidad;carrera;cohorte;anio_cursada;promedio', `Importada De Prueba;39888777;${cuil('39888777', '27')};importada@demo.test;UADE;Contador Público;2024;3;7,4`,
    'Fila Con Error;1;1;mal;UADE;Carrera Inexistente;2024;3;7'].join('\n')
  await p.locator('input[type=file]').setInputFiles({ name: 'historico.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') })
  await ve('Se leyeron'); await p.getByRole('button', { name: 'Importar 2 filas' }).click()
  await ve('Se cargaron 1 de 2 filas.'); await foto('70-importar')          // la fila inválida se informa sin frenar la carga
  await p.locator('li', { hasText: /^Fila \d+:/ }).first().waitFor()
  await ir('/becados')
  await p.getByLabel('Nombre o DNI').fill('Importada'); await ve('Importada De Prueba')
  for (const [f, ext] of [['CSV', 'csv'], ['XLSX', 'xlsx'], ['PDF', 'pdf']]) {
    const [archivo] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Descargar ' + f }).click()])
    assert.ok(archivo.suggestedFilename().endsWith('.' + ext))
  }
  for (const r of ['/aspirantes', '/charlas', '/aliados', '/indicadores', '/cronograma', '/convocatorias', '/configuracion', '/usuarios', '/auditoria']) { await ir(r); await p.locator('h1').waitFor(); await foto('8-' + r.slice(1)) }
  await a.salir()
})

prueba('Aliado estratégico: ve la etapa de sus referidos, sin datos sensibles', async (a) => {
  const { p, ve, foto } = a
  await a.entrar('aliado@demo.test')
  await ve('Mis referidos'); await ve(NUEVO.nombre); await foto('90-aliado')
  const texto = await p.locator('main').innerText()
  assert.ok(!/\b4[0-9]{7}\b/.test(texto), 'no se muestran DNI'); assert.ok(!texto.includes('$'), 'no se muestran montos')
  await a.salir()
})

// ---------------------------------------------------------------- 3. Lo que completa la especificación
prueba('Portada: busca una carrera, ve el video y recupera una clave olvidada', async (a) => {
  const { p, ir, ve, boton, foto } = a
  await p.goto(BASE); await ve('¿Qué podés estudiar?')
  assert.ok(await p.locator('.video video, .video iframe').count(), 'la portada muestra el video explicativo')
  await p.getByLabel('Carrera').fill('enfermeria')                     // sin tilde: tiene que encontrarla igual
  await ve('Enfermería'); await ve('Convocatoria abierta')
  await p.getByRole('heading', { name: '¿Qué podés estudiar?' }).evaluate((h) => h.scrollIntoView()); await foto('01b-buscador-de-carreras')
  await p.getByLabel('Carrera').fill('astronomía'); await ve('no está entre las que cubre la beca')
  await ir('/ingresar'); await boton('Olvidé mi clave')
  await p.getByLabel('Correo electrónico').fill('becado9@demo.test'); await boton('Enviarme el código')
  const codigo = CORREO ? await codigoPorCorreo('becado9@demo.test', 'cambiar la clave') : await p.locator('.nota.ambar b').innerText()
  await p.getByLabel('Código recibido').fill('000000'); await p.getByLabel('Clave nueva').fill('clave-nueva-9'); await boton('Guardar y entrar')
  await ve('El código no coincide')
  await p.getByLabel('Código recibido').fill(codigo); await foto('01c-recuperar-clave'); await boton('Guardar y entrar')
  await p.locator('.barra').waitFor(); await ve('Hola,')
  await a.salir()
  await a.entrar('becado9@demo.test', 'clave-nueva-9'); await ve('Hola,'); await a.salir()
})

// Mientras no haya correo propio, Supabase manda un enlace en vez de un código: se arma uno igual con la API de administración local.
if (process.env.SERVICIO) prueba('Clave olvidada con el enlace del correo, y enlace ya usado', async (a) => {
  const { p, ve, boton, aviso } = a, k = process.env.SERVICIO
  const { action_link } = await fetch(process.env.VITE_SUPABASE_URL + '/auth/v1/admin/generate_link', { method: 'POST', headers: { apikey: k, authorization: 'Bearer ' + k, 'content-type': 'application/json' }, body: JSON.stringify({ type: 'recovery', email: 'becado8@demo.test' }) }).then((r) => r.json())
  const abrir = async () => { const d = (await fetch(action_link, { redirect: 'manual' })).headers.get('location'); await p.goto('about:blank'); await p.goto(BASE + new URL(d).hash) }
  await abrir(); await ve('Elegí una clave nueva'); await ve('becado8@demo.test')
  await p.getByLabel('Clave nueva').fill('corta'); await boton('Guardar y entrar'); await ve('al menos 8 caracteres')
  await p.getByLabel('Clave nueva').fill('clave-nueva-8'); await boton('Guardar y entrar'); await aviso('Clave cambiada.'); await ve('Hola,')
  await a.salir(); await a.entrar('becado8@demo.test', 'clave-nueva-8'); await ve('Hola,'); await a.salir()
  await abrir(); await ve('Ese enlace ya se usó o venció')
})

prueba('Fundación: plan de intervención, egreso, agenda de aliados y recordatorios', async (a) => {
  const { p, ir, ve, boton, aviso, foto } = a
  await a.entrar('fundacion@demo.test')
  await ir('/alertas'); await p.getByLabel('Mostrar').selectOption({ label: 'Críticas sin plan' })
  await p.getByRole('button', { name: /^Abrir plan/ }).first().click()
  await p.getByLabel('¿Qué se va a hacer?').fill('Reunión con la familia y con la tutora para ordenar la cursada del próximo cuatrimestre.')
  await foto('62-plan-de-intervencion'); await boton('Guardar plan'); await aviso('Plan guardado')
  await p.getByLabel('Mostrar').selectOption({ label: 'Solo críticas' }); await ve('Revisión el')

  await ir('/becados'); await p.getByLabel('Nombre o DNI').fill('Abril Dom'); await p.getByText('Abril Domínguez').first().click()
  await boton('Registrar egreso o baja')
  await p.getByLabel('Nota').fill('Rindió el último final. Acto de colación en abril.'); await foto('63-egreso'); await boton('Registrar egreso'); await aviso('Egreso registrado.')
  await ve('Egresó')
  assert.equal(await p.getByRole('button', { name: 'Registrar egreso o baja' }).count(), 0, 'una beca cerrada no se vuelve a cerrar')

  await ir('/aliados'); await p.getByText('Centro comunitario Santa Rosa (ejemplo)').click()
  await p.getByLabel('Fecha de la visita').fill(enDias(20)); await boton('Agregar fecha')
  await boton('Agregar un año'); await p.getByLabel('Año, fila 1').fill('2025'); await p.getByLabel('Referidos, fila 1').fill('8'); await p.getByLabel('Becados, fila 1').fill('2')
  await foto('8b-aliado-agenda'); await boton('Guardar'); await aviso('Aliado guardado.'); await ve('2025: 2 de 8')
  await boton('Enviar recordatorio anual'); await p.getByRole('button', { name: /^Avisar a \d+ aliado/ }).click(); await aviso('Recordatorio anual enviado.')

  await ir('/cronograma'); await p.getByLabel('Nueva tarea').fill('Reservar proyector para la charla'); await p.getByLabel('Responsable').fill('Coordinación')
  await p.getByLabel('Vence').fill(enDias(6)); await p.getByLabel('Convocatoria').selectOption({ index: 1 }); await boton('Agregar'); await aviso('Tarea agregada.')

  await ir('/configuracion'); await p.getByLabel('Enlace del video').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  await p.locator('form', { has: p.getByLabel('Enlace del video') }).getByRole('button', { name: 'Guardar' }).click(); await aviso('Video de la página de inicio guardado.')
  await a.salir()
  await p.goto(BASE); await p.locator('.video iframe[src*="youtube-nocookie.com/embed/dQw4w9WgXcQ"]').waitFor()
})

prueba('Referente UADE: confirma la regularidad de varios becados con una planilla', async (a) => {
  const { p, ir, ve, foto } = a
  await a.entrar('uade@demo.test'); await ir('/becados')
  const dnis = [...(await p.locator('main').innerText()).matchAll(/DNI (\d{7,8})/g)].map((m) => m[1]).slice(0, 2)
  assert.equal(dnis.length, 2, 'hay becados de UADE para confirmar')
  const csv = 'DNI;Regular;Materias;Promedio\n' + dnis.map((d, i) => `${d};sí;${3 + i};7,${5 + i}`).join('\n') + '\n99999999;sí;3;8\n'
  await p.locator('input[type=file]').setInputFiles({ name: 'regularidad.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await ve('Se cargaron 2 de 3 filas'); await ve('No hay un becado activo con el DNI 99999999'); await foto('33-regularidad-por-planilla')
  await a.salir()
})

// ---------------------------------------------------------------- ejecución
await levantar()
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true })
const navegador = await chromium.launch()
const contexto = await navegador.newContext({ locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', viewport: { width: 1280, height: 800 }, acceptDownloads: true })
const pagina = await contexto.newPage()
const errores = []
pagina.on('pageerror', (e) => errores.push(String(e)))
pagina.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errores.push(m.text()) })
const a = acciones(pagina)
let fallas = 0
const solo = process.env.SOLO?.split(',').map(Number)          // SOLO=8,9 corre solo esos flujos (para depurar)
for (const [nombre, f] of pruebas.filter((_, i) => !solo || solo.includes(i + 1))) {
  const t = Date.now()
  try { await f(a); console.log(`  ✓ ${nombre} (${((Date.now() - t) / 1000).toFixed(1)} s)`) }
  catch (e) {
    fallas++; console.log(`  ✗ ${nombre}\n      ${String(e.message ?? e).split('\n').slice(0, 14).join('\n      ')}`)
    await pagina.screenshot({ path: `e2e/falla-${pruebas.findIndex((x) => x[0] === nombre) + 1}.png` }).catch(() => {})
    break            // los flujos dependen unos de otros: no tiene sentido seguir
  }
}
if (errores.length) { fallas++; console.log('\nErrores en la consola del navegador:\n  ' + [...new Set(errores)].slice(0, 10).join('\n  ')) }
await navegador.close(); servidor?.kill()
console.log(fallas ? `\n${fallas} problema(s).` : `\n${pruebas.length} flujos de punta a punta, sin errores.`)
process.exit(fallas ? 1 : 0)
