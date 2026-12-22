// Lo que solo se puede probar contra un Supabase verdadero: permisos por la API pública,
// archivos privados, registro con código y volumen. Lo corre scripts/supabase-local.sh.
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'

const URL = process.env.VITE_SUPABASE_URL, CLAVE = process.env.VITE_SUPABASE_ANON_KEY
assert.match(URL, /127\.0\.0\.1|localhost/, 'estas pruebas crean datos: solo contra el Supabase local')
const nuevo = () => createClient(URL, CLAVE, { auth: { persistSession: false } })
const entrar = async (email) => { const c = nuevo(); const { data, error } = await c.auth.signInWithPassword({ email, password: 'demo1234' }); assert.ifError(error); c.uid = data.user.id; return c }
const prueba = async (n, f) => { const t = Date.now(); await f(); console.log(`  ✓ ${n} (${Date.now() - t} ms)`) }
const PDF = new Blob(['%PDF-1.4\n% prueba\n'], { type: 'application/pdf' })

const anonimo = nuevo(), fundacion = await entrar('fundacion@demo.test'), postulante = await entrar('postulante@demo.test'),
  becado = await entrar('becado@demo.test'), tutor = await entrar('tutor@demo.test'), uade = await entrar('uade@demo.test')

await prueba('sin sesión solo se leen los catálogos públicos', async () => {
  for (const t of ['universities', 'universities_careers', 'localities']) assert.ifError((await anonimo.from(t).select('*').limit(1)).error)
  for (const t of ['users_profiles', 'applications', 'scholarships', 'documents', 'audit_logs', 'settings', 'convocation_private', 'test_questions']) assert.equal((await anonimo.from(t).select('*')).error?.code, '42501', t)
  for (const [f, a] of [['tablero_retencion'], ['es_mi_beca', { p: crypto.randomUUID() }]]) assert.equal((await anonimo.rpc(f, a)).error?.code, '42501', f)
})
await prueba('nadie cambia su propio rol ni escribe directo en las tablas sensibles', async () => {
  for (const c of [postulante, becado, tutor, uade]) {
    assert.ok((await c.from('users_profiles').update({ role: 'ADMIN_FUNDACION' }).eq('auth_user_id', c.uid)).error)
    assert.equal((await c.from('users_profiles').select('id')).data.length, 1, 've solo su perfil')
    assert.equal((await c.from('audit_logs').select('id')).data.length, 0)
  }
  assert.ok((await postulante.from('applications').update({ status: 'DICTAMEN_BECABLE' }).neq('id', crypto.randomUUID())).error)
})
await prueba('los archivos son privados: los ve su dueño y la Fundación, nadie más', async () => {
  const ruta = `${postulante.uid}/prueba-${Date.now()}`
  assert.ifError((await postulante.storage.from('documentos').upload(ruta, PDF)).error)
  const { data } = await postulante.storage.from('documentos').createSignedUrl(ruta, 60)
  assert.equal((await fetch(data.signedUrl)).status, 200)
  assert.ifError((await fundacion.storage.from('documentos').createSignedUrl(ruta, 60)).error)
  for (const c of [anonimo, becado, tutor, uade]) assert.ok((await c.storage.from('documentos').createSignedUrl(ruta, 60)).error)
  assert.notEqual((await fetch(`${URL}/storage/v1/object/public/documentos/${ruta}`)).status, 200)
  assert.ok((await becado.storage.from('documentos').upload(`${postulante.uid}/ajeno`, PDF)).error, 'no se sube a la carpeta de otra persona')
  assert.ok((await postulante.storage.from('documentos').upload(ruta, PDF, { upsert: true })).error, 'no se pisa un archivo entregado')
  assert.ok((await postulante.storage.from('documentos').upload(ruta + 'x', new Blob(['<script>'], { type: 'text/html' }))).error, 'solo PDF, JPG o PNG')
  assert.ok((await postulante.storage.from('documentos').upload(ruta + 'y', new Blob([new Uint8Array(6e6)], { type: 'application/pdf' }))).error, 'hasta 5 MB')
})
await prueba('importar 400 becados entra en el tiempo máximo de Supabase', async () => {
  const dv = (b) => { const s = [...b].reduce((a, n, i) => a + n * [5, 4, 3, 2, 7, 6, 5, 4, 3, 2][i], 0); return (11 - (s % 11)) % 11 }
  const filas = []
  for (let dni = 31000000; filas.length < 400; dni++) { const d = dv('20' + dni); if (d < 10) filas.push({ nombre: `Persona De Volumen ${dni}`, dni: String(dni), cuil: `20${dni}${d}`, email: `volumen${dni}@demo.test`, universidad: 'UADE', carrera: 'Contador Público', cohorte: '2025', anio_cursada: '2', promedio: '7,5' }) }
  const { data, error } = await fundacion.rpc('importar_becados', { p_rows: filas })
  assert.ifError(error); assert.equal(data.filter((r) => r.ok).length, 400, JSON.stringify(data.find((r) => !r.ok)))
  for (const f of ['tablero_retencion', 'lista_becados', 'verificar_atrasos']) { const t = Date.now(); assert.ifError((await fundacion.rpc(f)).error); assert.ok(Date.now() - t < 4000, f + ' tarda demasiado') }
})
