import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

/** Las migraciones que también corren en la demo local (las *_supabase.sql son solo para Supabase). */
export const MIGRACIONES = ['0001_esquema.sql', '0002_identidad_y_becados.sql', '0003_aspirantes.sql', '0004_consultas.sql', '0005_seguridad.sql', '0008_montos_en_pesos.sql', '0009_ajustes_de_la_base.sql', '0010_alertas_y_avisos_claros.sql']
const sql = (f: string) => readFileSync(new URL(`../supabase/${f}`, import.meta.url), 'utf8')

/** Base nueva con las mismas migraciones que van a Supabase. */
export async function crearBase(conSeed = true) {
  const pg = new PGlite()
  for (const f of ['local/shim.sql', ...MIGRACIONES.map((m) => 'migrations/' + m)]) await pg.exec(sql(f))
  if (conSeed) { await pg.exec(sql('datos_iniciales.sql')); await pg.exec(sql('local/seed_demo.sql')) }
  return {
    pg,
    /** Ejecuta como el usuario indicado, con el rol authenticated: RLS aplica de verdad. */
    async como<T = any>(email: string | null, q: string, params: unknown[] = []): Promise<T[]> {
      return pg.transaction(async (tx) => {
        const id = email
          ? (await tx.query<{ id: string }>('select id from auth.users where email=$1', [email])).rows[0]?.id
          : ''
        if (email && !id) throw new Error('No existe ' + email)
        await tx.query(`select set_config('request.jwt.claim.sub',$1,true)`, [id])
        await tx.exec(`set local role ${email ? 'authenticated' : 'anon'}`)
        return (await tx.query<any>(q, params)).rows
      })
    },
  }
}
export type Base = Awaited<ReturnType<typeof crearBase>>
