import { createClient, type Client } from '@libsql/client'

// The scripts that touch the real database read its address from .env.produccion (never
// committed) or, on Vercel, from the environment. `npm run dev` does not read that file.

export const MIGRATIONS = 'src/server/db/migrations'

export function connectToTurso(): Client {
  try {
    process.loadEnvFile('.env.produccion')
  } catch {
    // Not there on Vercel: the variables come from its settings.
  }
  const url = process.env['TURSO_DATABASE_URL']
  const authToken = process.env['TURSO_AUTH_TOKEN']
  if (!url || !authToken) {
    throw new Error(
      'Faltan TURSO_DATABASE_URL y TURSO_AUTH_TOKEN. Copiá .env.ejemplo como .env.produccion y completalo.'
    )
  }
  return createClient({ url, authToken })
}
