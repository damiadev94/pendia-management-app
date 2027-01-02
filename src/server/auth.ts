import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import type { AppDatabase } from './db/client'
import { authAccount, authRateLimit, authSession, authUser, authVerification } from './db/schema'

// One person, one account. Nobody can register from the page: scripts/preparar.ts creates
// the account straight in the database, and app.ts only opens the three routes it needs.

export interface AuthOptions {
  db: AppDatabase
  secret: string
  /** The addresses the page is served from. Requests from any other origin are refused. */
  origins: [string, ...string[]]
}

const DAY_SECONDS = 24 * 60 * 60

// The option types of Better Auth are a long generic; inferring them keeps its API typed.
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function createAuth({ db, secret, origins }: AuthOptions) {
  return betterAuth({
    appName: 'Pendia',
    secret,
    baseURL: origins[0],
    basePath: '/api/auth',
    trustedOrigins: origins,
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: {
        user: authUser,
        session: authSession,
        account: authAccount,
        verification: authVerification,
        rateLimit: authRateLimit
      }
    }),
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 },
    session: {
      expiresIn: 30 * DAY_SECONDS,
      updateAge: DAY_SECONDS,
      // Saves one query per request. Signing out of every device takes up to this long.
      cookieCache: { enabled: true, maxAge: 5 * 60 }
    },
    rateLimit: {
      enabled: true,
      // In the database: on Vercel each instance has its own memory.
      storage: 'database',
      customRules: { '/sign-in/email': { window: 60, max: 5 } }
    },
    advanced: {
      // Vercel writes this header itself; a visitor cannot fake it to dodge the limit.
      ipAddress: { ipAddressHeaders: ['x-vercel-forwarded-for', 'x-forwarded-for'] }
    },
    telemetry: { enabled: false }
  })
}

export type Auth = ReturnType<typeof createAuth>

/** Creates the only account, or changes its password (which signs out every device). */
export async function setAccount(auth: Auth, email: string, password: string): Promise<void> {
  const context = await auth.$context
  const hash = await context.password.hash(password)
  const existing = await context.internalAdapter.findUserByEmail(email)
  if (existing) {
    await context.internalAdapter.updatePassword(existing.user.id, hash)
    await context.internalAdapter.deleteUserSessions(existing.user.id)
    return
  }
  const user = await context.internalAdapter.createUser(
    { email, name: email, emailVerified: true },
    { method: 'email-password' }
  )
  await context.internalAdapter.linkAccount({
    userId: user.id,
    providerId: 'credential',
    accountId: user.id,
    password: hash
  })
}
