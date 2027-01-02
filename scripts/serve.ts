// Serves the built page (dist/) and the API over a database file. For the end-to-end tests.
// Usage: tsx scripts/serve.ts <port> <database file>
import { readFileSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { createLocalApp } from '../src/server/local'

const [port = '4173', databasePath = 'datos/prueba.db'] = process.argv.slice(2)
const app = await createLocalApp(databasePath, `http://localhost:${port}`)
app.use('/*', serveStatic({ root: './dist' }))
app.get('/*', (context) => context.html(readFileSync('dist/index.html', 'utf8')))
serve({ fetch: app.fetch, port: Number(port) }, () => console.log(`Listo en el puerto ${port}`))
