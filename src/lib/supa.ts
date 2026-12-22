import { createClient } from '@supabase/supabase-js'
import { ErrorDatos, type Backend, type Consulta } from './backend'

export function crearSupabase(url: string, clave: string): Backend {
  const sb = createClient(url, clave)
  const ok = <T,>(r: { data: T; error: { message: string } | null }): T => { if (r.error) throw new ErrorDatos(r.error.message); return r.data }
  return {
    modo: 'supabase',
    async listo() {},
    async sesion() {
      const u = (await sb.auth.getSession()).data.session?.user
      return u ? { userId: u.id, email: u.email!, verificado: !!u.email_confirmed_at } : null
    },
    async registrar(email, password, nombre) {
      ok(await sb.auth.signUp({ email, password, options: { data: { full_name: nombre }, emailRedirectTo: location.origin } }) as any)
      return {}
    },
    async verificar(email, token) { ok(await sb.auth.verifyOtp({ email, token, type: 'signup' }) as any) },
    async ingresar(email, password) {
      const r = await sb.auth.signInWithPassword({ email, password })
      if (r.error) throw new ErrorDatos(/not confirmed/i.test(r.error.message) ? 'SIN_VERIFICAR' : 'El correo o la clave no coinciden.')
    },
    async reenviar(email) { ok(await sb.auth.resend({ type: 'signup', email }) as any); return {} },
    async recuperar(email) { ok(await sb.auth.resetPasswordForEmail(email) as any); return {} },
    async restablecer(email, token, password) {
      ok(await sb.auth.verifyOtp({ email, token, type: 'recovery' }) as any)
      ok(await sb.auth.updateUser({ password }) as any)
    },
    async salir() { await sb.auth.signOut() },
    async rpc(fn, args = {}) { return ok(await sb.rpc(fn, args)) },
    async listar(tabla, q: Consulta = {}) {
      let c: any = sb.from(tabla).select(q.columnas ?? '*')
      if (q.eq) c = c.match(q.eq)
      if (q.orden) c = c.order(q.orden, { ascending: !q.desc })
      if (q.limite) c = c.limit(q.limite)
      return ok(await c) as any[]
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
