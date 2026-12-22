// Una sola interfaz de datos con dos implementaciones: Supabase (producción) y PGlite
// (demo local). Las pantallas no saben cuál está activa.

export type Rol = 'ADMIN_FUNDACION' | 'BECADO' | 'TUTOR_UADE' | 'VOLUNTARIO_PASTORAL' | 'POSTULANTE' | 'VOLUNTARIO_CAMPO' | 'REFERENTE_UNIVERSITARIO' | 'ALIADO_ESTRATEGICO'

export interface Perfil {
  id: string; email: string; email_verified: boolean; role: Rol; full_name: string
  dni: string | null; cuil_cuit: string | null; phone: string | null; university_id: string | null; partner_id: string | null
}
export interface Sesion { userId: string; email: string; verificado: boolean }
export interface Consulta { eq?: Record<string, unknown>; orden?: string; desc?: boolean; limite?: number; columnas?: string }

export interface Backend {
  modo: 'demo' | 'supabase'
  listo(): Promise<void>
  sesion(): Promise<Sesion | null>
  registrar(email: string, clave: string, nombre: string): Promise<{ codigoDemo?: string }>
  verificar(email: string, codigo: string): Promise<void>
  /** Vuelve a enviar el código de verificación. */
  reenviar(email: string): Promise<{ codigoDemo?: string }>
  ingresar(email: string, clave: string): Promise<void>
  /** Clave olvidada: envía un código al correo, si hay una cuenta confirmada con esa dirección. */
  recuperar(email: string): Promise<{ codigoDemo?: string }>
  /** Cambia la clave con el código recibido. */
  restablecer(email: string, codigo: string, clave: string): Promise<void>
  salir(): Promise<void>
  rpc<T = any>(fn: string, args?: Record<string, unknown>): Promise<T>
  listar<T = any>(tabla: string, q?: Consulta): Promise<T[]>
  insertar(tabla: string, fila: Record<string, unknown>): Promise<void>
  actualizar(tabla: string, id: string, cambios: Record<string, unknown>): Promise<void>
  subir(archivo: File, id: string): Promise<string>
  /** Enlace temporal para ver un archivo (60 s en Supabase). */
  enlace(ruta: string): Promise<string>
  reiniciarDemo?(): Promise<void>
}

/** Errores con el mensaje que escribió la base, listo para mostrar. */
export class ErrorDatos extends Error {}

export const FORMATOS = ['application/pdf', 'image/jpeg', 'image/png']
export const TAMANO_MAX = 5 * 1024 * 1024

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const clave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

let instancia: Promise<Backend> | null = null
export function backend(): Promise<Backend> {
  instancia ??= url && clave
    ? import('./supa').then((m) => m.crearSupabase(url, clave))
    : import('./local').then((m) => m.crearLocal())
  return instancia
}
