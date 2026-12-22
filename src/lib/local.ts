// Modo demo: PostgreSQL real dentro del navegador (PGlite), con las mismas migraciones
// que se despliegan en Supabase. Sirve para mostrar y probar la app sin infraestructura.
import { PGlite } from '@electric-sql/pglite'
import shim from '../../supabase/local/shim.sql?raw'
import m1 from '../../supabase/migrations/0001_esquema.sql?raw'
import m2 from '../../supabase/migrations/0002_identidad_y_becados.sql?raw'
import m3 from '../../supabase/migrations/0003_aspirantes.sql?raw'
import m4 from '../../supabase/migrations/0004_consultas.sql?raw'
import m5 from '../../supabase/migrations/0005_seguridad.sql?raw'
import m8 from '../../supabase/migrations/0008_montos_en_pesos.sql?raw'
import m9 from '../../supabase/migrations/0009_ajustes_de_la_base.sql?raw'
import m10 from '../../supabase/migrations/0010_alertas_y_avisos_claros.sql?raw'
import datos from '../../supabase/datos_iniciales.sql?raw'
import seed from '../../supabase/local/seed_demo.sql?raw'
import { ErrorDatos, esRechazo, type Backend, type Consulta, type Sesion } from './backend'

const VERSION = '14'
const GUIONES = [shim, m1, m2, m3, m4, m5, m8, m9, m10, datos, seed]
const BASE = 'idb://san-lucas-becas-demo'
const K_SESION = 'slb.sesion'
const id = (s: string) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('Identificador inválido: ' + s); return `"${s}"` }
// Mismo formato que devuelve Supabase: números como number, fechas como texto ISO.
const fecha = (v: string) => v.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')
const parsers = { 1700: parseFloat, 20: Number, 1184: fecha, 1114: fecha, 1082: (v: string) => v }

// Funciones que solo consultan: no hace falta esperar a que se asiente nada en disco.
const SOLO_LECTURA = /^(mi_|lista_|cartera_|tablero_|bandeja_|cola_|contar_|charlas_|convocatorias_|aliados_|portada_|indicadores_|rendimiento_|seguimiento_|nomina_|visitas_|preguntas_|buscar_|legajo$|auditoria$)/
const borrarBase = () => new Promise((ok) => { const r = indexedDB.deleteDatabase('/pglite/' + BASE.slice(6)); r.onsuccess = r.onerror = r.onblocked = () => ok(null) })

async function abrir() {
  let pg = new PGlite(BASE, { parsers })
  // si cambió el esquema desde la última visita, la demo se vuelve a crear
  const v = await pg.query<{ v: string }>('select v from demo.version').then((r) => r.rows[0]?.v, () => null)
  const hayRestos = (await pg.query(`select 1 from pg_namespace where nspname = 'auth'`)).rows.length > 0   // versión vieja o carga interrumpida
  if (v !== VERSION && hayRestos) {
    await pg.close()
    await borrarBase()
    pg = new PGlite(BASE, { parsers })
  }
  if (v !== VERSION) {
    for (const s of GUIONES) await pg.exec(s)
    await pg.exec(`create table demo.version as select '${VERSION}'::text v`)
  }
  return pg
}

/** La base local vive en IndexedDB: dos pestañas escribiendo a la vez la romperían. */
async function unaSolaPestana() {
  if (!navigator.locks) return
  const libre = await new Promise<boolean>((ok) => {
    navigator.locks.request('san-lucas-becas-demo', { ifAvailable: true }, (candado) => {
      ok(!!candado)
      return candado ? new Promise(() => {}) : undefined   // se suelta al cerrar la pestaña
    })
  })
  if (!libre) throw new Error('La demo local ya está abierta en otra pestaña de este navegador. Cerrala y recargá esta página. (Con Supabase no existe este límite.)')
}

export async function crearLocal(): Promise<Backend> {
  await unaSolaPestana()
  const pg = await abrir()
  const leerSesion = (): Sesion | null => JSON.parse(localStorage.getItem(K_SESION) ?? 'null')

  // Lo escrito tiene que llegar a IndexedDB antes de avisar que se guardó: si no, recargar la página enseguida lo pierde.
  const asentar = () => pg.syncToFs().catch(() => {})
  async function como<T>(f: (tx: any) => Promise<T>, escribe = false): Promise<T> {
    const s = leerSesion()
    try {
      const r = await pg.transaction(async (tx) => {
        await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [s?.userId ?? ''])
        await tx.exec(`set local role ${s ? 'authenticated' : 'anon'}`)
        return f(tx)
      }) as T
      if (escribe) await asentar()
      return r
    } catch (e: any) {
      throw new ErrorDatos(e.code === '42501' && /permission denied|row-level/.test(e.message) ? 'Tu perfil no tiene permiso para esta acción.' : e.message, esRechazo(e))
    }
  }
  const valor = (v: unknown) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v)

  return {
    modo: 'demo',
    async listo() {},
    async sesion() {
      const s = leerSesion()
      if (!s) return null
      const r = await pg.query<any>('select email_confirmed_at from auth.users where id = $1', [s.userId])
      if (!r.rows.length) { localStorage.removeItem(K_SESION); return null }
      return { ...s, verificado: !!r.rows[0].email_confirmed_at }
    },
    async registrar(email, clave, nombre) {
      email = email.trim().toLowerCase()
      if ((await pg.query('select 1 from auth.users where email = $1', [email])).rows.length) throw new ErrorDatos('Ya hay una cuenta con ese correo. Ingresá con tu clave.')
      const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000)
      await pg.query(`insert into auth.users (email, encrypted_password, raw_user_meta_data, demo_code) values ($1, demo.hash($2), $3, $4)`,
        [email, clave, JSON.stringify({ full_name: nombre }), codigo])
      await asentar()
      return { codigoDemo: codigo }
    },
    async verificar(email, codigo) {
      const r = await pg.query(`update auth.users set email_confirmed_at = now(), demo_code = null where email = $1 and demo_code = $2 returning id`, [email.trim().toLowerCase(), codigo.trim()])
      if (!r.rows.length) throw new ErrorDatos('El código no coincide. Revisalo y probá de nuevo.')
      await asentar()
    },
    async ingresar(email, clave) {
      const r = await pg.query<any>(`select id, email, email_confirmed_at from auth.users where email = $1 and encrypted_password = demo.hash($2)`, [email.trim().toLowerCase(), clave])
      if (!r.rows.length) throw new ErrorDatos('El correo o la clave no coinciden.')
      if (!r.rows[0].email_confirmed_at) throw new ErrorDatos('SIN_VERIFICAR')
      localStorage.setItem(K_SESION, JSON.stringify({ userId: r.rows[0].id, email: r.rows[0].email, verificado: true }))
    },
    async reenviar(email) {
      const r = await pg.query<any>('select demo_code from auth.users where email = $1 and email_confirmed_at is null', [email.trim().toLowerCase()])
      return { codigoDemo: r.rows[0]?.demo_code ?? undefined }
    },
    async recuperar(email) {
      const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000)
      const r = await pg.query(`update auth.users set demo_code = $2 where email = $1 and email_confirmed_at is not null returning id`, [email.trim().toLowerCase(), codigo])
      return r.rows.length ? { codigoDemo: codigo } : {}      // igual que Supabase: no revela si el correo tiene cuenta
    },
    async restablecer(email, codigo, clave) {
      const r = await pg.query(`update auth.users set encrypted_password = demo.hash($3), demo_code = null
        where email = $1 and demo_code = $2 and email_confirmed_at is not null returning id`, [email.trim().toLowerCase(), codigo.trim(), clave])
      if (!r.rows.length) throw new ErrorDatos('El código no coincide. Revisalo y probá de nuevo.')
      await asentar()
    },
    async salir() { localStorage.removeItem(K_SESION) },
    rpc(fn, args = {}) {
      const k = Object.keys(args)
      return como(async (tx) => (await tx.query(`select ${id(fn)}(${k.map((a, i) => `${id(a)} => $${i + 1}`).join(', ')}) as r`, k.map((a) => valor(args[a])))).rows[0].r, !SOLO_LECTURA.test(fn))
    },
    listar(tabla, q: Consulta = {}) {
      const k = Object.keys(q.eq ?? {})
      const cols = q.columnas ? q.columnas.split(',').map((c) => id(c.trim())).join(', ') : '*'
      return como(async (tx) => (await tx.query(
        `select ${cols} from ${id(tabla)}${k.length ? ' where ' + k.map((c, i) => `${id(c)} = $${i + 1}`).join(' and ') : ''}` +
        `${q.orden ? ` order by ${id(q.orden)} ${q.desc ? 'desc' : 'asc'}` : ''}${q.limite ? ` limit ${Number(q.limite)}` : ''}`, k.map((c) => q.eq![c]))).rows)
    },
    async insertar(tabla, fila) {
      const k = Object.keys(fila)
      await como((tx) => tx.query(`insert into ${id(tabla)} (${k.map(id).join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')})`, k.map((c) => valor(fila[c]))), true)
    },
    async actualizar(tabla, pk, cambios) {
      const k = Object.keys(cambios)
      const n = await como(async (tx) => (await tx.query(`update ${id(tabla)} set ${k.map((c, i) => `${id(c)} = $${i + 2}`).join(', ')} where id = $1 returning id`, [pk, ...k.map((c) => valor(cambios[c]))])).rows.length, true)
      if (!n) throw new ErrorDatos('Tu perfil no tiene permiso para esta acción.')
    },
    async subir(archivo, docId) {
      const s = leerSesion()!
      const ruta = `${s.userId}/${docId}-${Date.now()}`
      const data = await new Promise<string>((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => mal(r.error); r.readAsDataURL(archivo) })
      await pg.query('insert into demo.files (path, owner, data) values ($1, $2, $3)', [ruta, s.userId, data])
      await asentar()
      return ruta
    },
    async enlace(ruta) {
      // misma regla que la política de Storage: dueño del archivo o Fundación
      const s = leerSesion()
      const r = await pg.query<any>(`select f.data from demo.files f where f.path = $1 and (f.owner = $2 or exists (
        select from public.users_profiles p where p.auth_user_id = $2 and p.role = 'ADMIN_FUNDACION'))`, [ruta, s?.userId])
      if (!r.rows.length) throw new ErrorDatos('No tenés acceso a ese archivo.')
      return URL.createObjectURL(await (await fetch(r.rows[0].data)).blob())
    },
    async reiniciarDemo() {
      localStorage.removeItem(K_SESION)
      await pg.close()
      await borrarBase()
      location.reload()
    },
  }
}
