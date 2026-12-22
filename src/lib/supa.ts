import { createClient } from '@supabase/supabase-js'
import { ErrorDatos, type Backend, type Consulta } from './backend'
import { traducir } from './errores-supabase'

// Supabase devuelve hasta 1000 filas por pedido y corta las consultas a los 8 segundos:
// los listados largos se piden por páginas y las planillas se cargan por tandas.
const PAGINA = 1000, TANDA = 100

export function crearSupabase(url: string, clave: string): Backend {
  const sb = createClient(url, clave)
  const ok = <T,>(r: { data: T; error: { message: string; code?: string } | null }): T => { if (r.error) throw new ErrorDatos(traducir(r.error)); return r.data }
  return {
    modo: 'supabase',
    async listo() {},
    async sesion() {
      const u = (await sb.auth.getSession()).data.session?.user
      return u ? { userId: u.id, email: u.email!, verificado: !!u.email_confirmed_at } : null
    },
    async registrar(email, password, nombre) {
      const u = ok(await sb.auth.signUp({ email, password, options: { data: { full_name: nombre }, emailRedirectTo: location.origin + location.pathname } }) as any) as any
      // para un correo ya registrado, Supabase puede contestar «bien» con una cuenta sin identidades
      if (u.user?.identities?.length === 0) throw new ErrorDatos(traducir({ message: '', code: 'user_already_exists' }))
      return {}
    },
    async verificar(email, token) { ok(await sb.auth.verifyOtp({ email, token, type: 'signup' }) as any) },
    async ingresar(email, password) {
      ok(await sb.auth.signInWithPassword({ email, password }) as any)
    },
    async reenviar(email) { ok(await sb.auth.resend({ type: 'signup', email }) as any); return {} },
    async recuperar(email) { ok(await sb.auth.resetPasswordForEmail(email) as any); return {} },
    async restablecer(email, token, password) {
      ok(await sb.auth.verifyOtp({ email, token, type: 'recovery' }) as any)
      ok(await sb.auth.updateUser({ password }) as any)
    },
    async salir() { await sb.auth.signOut() },
    async rpc(fn, args = {}) {
      const filas = args.p_rows
      if (!Array.isArray(filas) || filas.length <= TANDA) return ok(await sb.rpc(fn, args))
      const res: any[] = []
      for (let i = 0; i < filas.length; i += TANDA) {
        const parte = ok(await sb.rpc(fn, { ...args, p_rows: filas.slice(i, i + TANDA) })) as any[]
        res.push(...parte.map((r) => ({ ...r, fila: r.fila + i })))
      }
      return res as any
    },
    async listar(tabla, q: Consulta = {}) {
      const res: any[] = []
      for (;;) {
        let c: any = sb.from(tabla).select(q.columnas ?? '*')
        if (q.eq) c = c.match(q.eq)
        if (q.orden) c = c.order(q.orden, { ascending: !q.desc })
        const pedir = Math.min(PAGINA, (q.limite ?? Infinity) - res.length)
        const pagina = ok(await c.order('id').range(res.length, res.length + pedir - 1)) as any[]
        res.push(...pagina)
        if (pagina.length < pedir || res.length === q.limite) return res
      }
    },
    async insertar(tabla, fila) { ok(await sb.from(tabla).insert(fila)) },
    async actualizar(tabla, id, cambios) {
      const filas = ok(await sb.from(tabla).update(cambios).eq('id', id).select('id')) as unknown[]
      if (!filas.length) throw new ErrorDatos('Tu perfil no tiene permiso para esta acción.')
    },
    async subir(archivo, docId) {
      const u = (await sb.auth.getUser()).data.user!
      const ruta = `${u.id}/${docId}-${Date.now()}`
      ok(await sb.storage.from('documentos').upload(ruta, archivo, { contentType: archivo.type }) as any)
      return ruta
    },
    async enlace(ruta) { return (ok(await sb.storage.from('documentos').createSignedUrl(ruta, 60)) as any).signedUrl },
  }
}
