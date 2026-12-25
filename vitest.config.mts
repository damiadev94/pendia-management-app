import { resolve } from 'path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: { '@shared': resolve('src/shared') }
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    // Rule R1 bugs only show up in a UTC-3 zone.
    env: { TZ: 'America/Argentina/Buenos_Aires' }
  }
})
