import { getRequestListener } from '@hono/node-server'
import { createClient } from '@libsql/client/web'
import { createApp } from './app'
import { createAuth } from './auth'
import { createDatabase } from './db/client'

// Entry point of the Vercel function. scripts/build-vercel.ts bundles it into one file.

function required(name: string): string {
  const value = process.env[name]
  if (!value)
    throw new Error(`Falta la variable ${name} en Vercel (Settings → Environment Variables)`)
  return value
}

/** Vercel says which addresses serve this deployment; APP_URL adds a domain of one's own. */
function readOrigins(): [string, ...string[]] {
  const hosts = [
    process.env['VERCEL_ENV'] === 'production'
      ? process.env['VERCEL_PROJECT_PRODUCTION_URL']
      : undefined,
    process.env['VERCEL_BRANCH_URL'],
    process.env['VERCEL_URL']
  ].filter((host): host is string => Boolean(host))
  const origins = [process.env['APP_URL'], ...hosts.map((host) => `https://${host}`)]
    .filter((origin): origin is string => Boolean(origin))
    .map((origin) => new URL(origin).origin)
  const [first, ...rest] = origins
  if (!first) throw new Error('Falta la variable APP_URL con la dirección de la app')
  return [first, ...rest]
}

const db = createDatabase(
  createClient({ url: required('TURSO_DATABASE_URL'), authToken: required('TURSO_AUTH_TOKEN') })
)
const origins = readOrigins()
const auth = createAuth({ db, secret: required('BETTER_AUTH_SECRET'), origins })

export default getRequestListener(createApp({ db, auth, origins }).fetch)
