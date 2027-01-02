import { resolve } from 'node:path'
import { getRequestListener } from '@hono/node-server'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Hono } from 'hono'
import { defineConfig, type Plugin } from 'vite'
import { LOCAL_ACCOUNT } from './src/server/local-account'

const PORT = 5173

/** `npm run dev` serves the API too, from the same address, over a local database file. */
function localApi(): Plugin {
  return {
    name: 'pendia-local-api',
    apply: 'serve',
    async configureServer(server) {
      const local = (await server.ssrLoadModule(resolve('src/server/local.ts'))) as {
        createLocalApp: (databasePath: string, origin: string) => Promise<Hono>
      }
      const app = await local.createLocalApp('datos/desarrollo.db', `http://localhost:${PORT}`)
      const listener = getRequestListener(app.fetch)
      server.middlewares.use((request, response, next) => {
        if (request.url?.startsWith('/api/')) void listener(request, response)
        else next()
      })
      const { email, password } = LOCAL_ACCOUNT
      server.config.logger.info(`\n  Cuenta de desarrollo: ${email} / ${password}\n`)
    }
  }
}

export default defineConfig({
  root: resolve('src/renderer'),
  publicDir: resolve('public'),
  build: { outDir: resolve('dist'), emptyOutDir: true },
  resolve: {
    alias: { '@shared': resolve('src/shared'), '@renderer': resolve('src/renderer') }
  },
  server: { port: PORT, strictPort: true },
  plugins: [react(), tailwindcss(), localApi()]
})
