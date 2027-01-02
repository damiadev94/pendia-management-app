import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app'
import { createAuth, setAccount, type Auth } from './auth'
import { openTestDatabase, type OpenedDatabase } from './db/testing'

const ORIGIN = 'https://pendia.test'
const EMAIL = 'yo@pendia.test'
const PASSWORD = 'una clave larga'

let opened: OpenedDatabase
let auth: Auth
let app: ReturnType<typeof createApp>

beforeEach(async () => {
  opened = await openTestDatabase()
  auth = createAuth({ db: opened.db, secret: 's'.repeat(40), origins: [ORIGIN] })
  app = createApp({ db: opened.db, auth, origins: [ORIGIN] })
  await setAccount(auth, EMAIL, PASSWORD)
})

afterEach(() => {
  opened.close()
})

function post(
  path: string,
  body: unknown,
  headers: Record<string, string> = {}
): Promise<Response> {
  return Promise.resolve(
    app.request(`${ORIGIN}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN, ...headers },
      body: JSON.stringify(body)
    })
  )
}

const signIn = (password: string, headers?: Record<string, string>): Promise<Response> =>
  post('/api/auth/sign-in/email', { email: EMAIL, password }, headers)

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ')
}

describe('login', () => {
  it('without a session no channel answers', async () => {
    const response = await post('/api/rpc/projects:counts', {})
    expect(response.status).toBe(401)
    expect(await response.text()).not.toContain('activo')
  })

  it('the right password opens the channels; signing out closes them', async () => {
    const response = await signIn(PASSWORD)
    expect(response.status).toBe(200)
    const [session = ''] = response.headers.getSetCookie()
    expect(session).toMatch(/HttpOnly/i)
    expect(session).toMatch(/Secure/i)
    expect(session).toMatch(/SameSite=Lax/i)

    const cookie = cookiesOf(response)
    const counts = await post('/api/rpc/projects:counts', {}, { cookie })
    expect(await counts.json()).toEqual({
      result: { ok: true, data: { activo: 0, pausado: 0, terminado: 0 } },
      undoMessage: null
    })

    const out = await post('/api/auth/sign-out', {}, { cookie })
    expect(out.status).toBe(200)
    const left = await opened.client.execute('SELECT * FROM auth_session')
    expect(left.rows).toHaveLength(0)
  })

  it('a wrong password does not get in, and after five tries it has to wait', async () => {
    const from = { 'x-vercel-forwarded-for': '203.0.113.7' }
    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await signIn('otra cosa', from)).status).toBe(401)
    }
    expect((await signIn(PASSWORD, from)).status).toBe(429)
  })

  it('nobody can register, and the other routes of the library are closed', async () => {
    const signUp = await post('/api/auth/sign-up/email', {
      email: 'otro@pendia.test',
      password: PASSWORD,
      name: 'Otro'
    })
    expect(signUp.status).toBe(404)
    expect((await post('/api/auth/update-user', { name: 'X' })).status).toBe(404)
    const users = await opened.client.execute('SELECT email FROM auth_user')
    expect(users.rows).toMatchObject([{ email: EMAIL }])
  })

  it('refuses requests from another site, even with the cookie', async () => {
    const cookie = cookiesOf(await signIn(PASSWORD))
    const foreign = await post('/api/rpc/projects:counts', {}, { cookie, origin: 'https://x.test' })
    expect(foreign.status).toBe(403)
  })

  it('changing the password signs out every device and keeps one account', async () => {
    await signIn(PASSWORD)
    await setAccount(auth, EMAIL, 'otra clave larga')
    expect((await opened.client.execute('SELECT * FROM auth_session')).rows).toHaveLength(0)
    expect((await signIn(PASSWORD)).status).toBe(401)
    expect((await signIn('otra clave larga')).status).toBe(200)
  })

  it('the password is stored as a hash', async () => {
    const { rows } = await opened.client.execute('SELECT password FROM auth_account')
    expect(rows).toHaveLength(1)
    expect(String(rows[0]?.['password'])).not.toContain(PASSWORD)
  })
})
