import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { backend, ErrorDatos, type Backend, type Perfil } from './lib/backend'

interface Ctx { db: Backend; perfil: Perfil | null; recargar: () => Promise<void>; salir: () => Promise<void> }
const C = createContext<Ctx | null>(null)
export const usarSesion = () => useContext(C)!

// Quien visita hogares abre la aplicación donde no hay señal: su perfil y sus visitas quedan en el
// teléfono hasta que cierra la sesión. Los demás perfiles no guardan nada.
const K_PERFIL = 'slb.perfil', K_VISITAS = 'slb.visitas.copia'
async function traerPerfil(b: Backend, userId: string): Promise<Perfil | null> {
  try {
    const [p] = await b.listar<Perfil>('users_profiles', { eq: { auth_user_id: userId } })
    if (p?.role === 'VOLUNTARIO_CAMPO') localStorage.setItem(K_PERFIL, JSON.stringify({ userId, p })); else localStorage.removeItem(K_PERFIL)
    return p ?? null
  } catch (e) {
    const copia = JSON.parse(localStorage.getItem(K_PERFIL) ?? 'null')
    if ((e instanceof ErrorDatos && e.rechazo) || copia?.userId !== userId) throw e
    return copia.p
  }
}

export function Sesion({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Backend | null>(null)
  const [perfil, setPerfil] = useState<Perfil | null | undefined>(undefined)
  const [error, setError] = useState('')

  const recargar = useCallback(async (b = db) => {
    if (!b) return
    const s = await b.sesion()
    if (!s?.verificado) return setPerfil(null)
    setPerfil(await traerPerfil(b, s.userId))
  }, [db])

  useEffect(() => { backend().then(async (b) => { setDb(b); await recargar(b) }).catch((e) => setError(e.message)) }, []) // eslint-disable-line

  if (error) return <div className="acceso"><div className="panel"><h1>No se pudo iniciar</h1><p className="tenue" style={{ marginTop: 8 }}>{error}</p></div></div>
  if (!db || perfil === undefined)
    return <div className="acceso"><div className="cargando" style={{ color: '#c9d6e4' }}><div className="rueda" /><span>Preparando San Lucas Becas…</span></div></div>
  return <C.Provider value={{ db, perfil, recargar: () => recargar(), salir: async () => { for (const k of [K_PERFIL, K_VISITAS]) localStorage.removeItem(k); await db.salir(); setPerfil(null) } }}>{children}</C.Provider>
}
