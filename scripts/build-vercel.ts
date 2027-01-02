// Writes .vercel/output (Vercel's Build Output API): the page as static files and the
// server as one function. On a production deploy it first brings the database up to date.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { build } from 'esbuild'
import { migrateDatabase } from '../src/server/db/migrate'
import { connectToTurso, MIGRATIONS } from './turso'

const OUTPUT = '.vercel/output'
const FUNCTION = join(OUTPUT, 'functions/api.func')
// Next to the Turso database (AWS Virginia): each request makes several queries.
const REGION = 'iad1'

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'Referrer-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=63072000',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex'
}

const writeJson = (path: string, value: unknown): void =>
  writeFileSync(path, JSON.stringify(value, null, 2))

if (process.env['VERCEL_ENV'] === 'production') {
  const client = connectToTurso()
  await migrateDatabase(client, MIGRATIONS)
  client.close()
  console.log('Base al día.')
}

rmSync(OUTPUT, { recursive: true, force: true })
mkdirSync(FUNCTION, { recursive: true })
cpSync('dist', join(OUTPUT, 'static'), { recursive: true })

await build({
  entryPoints: ['src/server/vercel.ts'],
  outfile: join(FUNCTION, 'index.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // Some dependencies are CommonJS and call require().
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);"
  }
})

writeJson(join(FUNCTION, '.vc-config.json'), {
  runtime: 'nodejs22.x',
  handler: 'index.mjs',
  launcherType: 'Nodejs',
  shouldAddHelpers: false,
  regions: [REGION],
  maxDuration: 15
})

writeJson(join(OUTPUT, 'config.json'), {
  version: 3,
  routes: [
    { src: '/(.*)', headers: SECURITY_HEADERS, continue: true },
    {
      src: '/assets/(.*)',
      headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
      continue: true
    },
    { src: '/api/(.*)', dest: '/api' },
    { handle: 'filesystem' },
    { src: '/(.*)', dest: '/index.html' }
  ]
})
