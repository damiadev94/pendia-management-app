import { Hono } from 'hono'
import { RPC_CHANNEL_LIST, type RpcChannel, type RpcInput } from '@shared/rpc'
import type { Auth } from './auth'
import type { AppDatabase } from './db/client'
import { runRpc } from './rpc'

interface AppOptions {
  db: AppDatabase
  auth: Auth
  origins: string[]
}

const CHANNELS = new Set<string>(RPC_CHANNEL_LIST)
// Everything else Better Auth offers (change e-mail, delete the user…) stays closed.
const AUTH_ROUTES = new Set(['/api/auth/sign-in/email', '/api/auth/sign-out'])

/** The whole server: login plus one route per channel. Same code on Vercel and locally. */
export function createApp({ db, auth, origins }: AppOptions): Hono {
  const app = new Hono()

  app.use('/api/*', async (context, next) => {
    await next()
    context.header('Cache-Control', 'no-store')
  })

  app.post('/api/auth/*', (context) =>
    AUTH_ROUTES.has(context.req.path) ? auth.handler(context.req.raw) : context.notFound()
  )

  app.post('/api/rpc/:channel', async (context) => {
    // The session cookie is SameSite=Lax; checking the origin too leaves no way in from
    // another site, and a JSON body cannot be sent from a plain form.
    const origin = context.req.header('origin')
    const isJson = context.req.header('content-type')?.startsWith('application/json') ?? false
    if (!origin || !origins.includes(origin) || !isJson) {
      return context.json({ error: 'Pedido rechazado' }, 403)
    }

    const session = await auth.api.getSession({ headers: context.req.raw.headers })
    if (!session) return context.json({ error: 'Sin sesión' }, 401)

    const channel = context.req.param('channel')
    if (!CHANNELS.has(channel)) return context.notFound()
    const input: unknown = await context.req.json().catch(() => undefined)
    return context.json(await runRpc(db, channel as RpcChannel, input as RpcInput<RpcChannel>))
  })

  app.onError((error, context) => {
    console.error('Request failed', error)
    return context.json({ error: 'Error del servidor' }, 500)
  })

  return app
}
