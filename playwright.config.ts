import { defineConfig } from '@playwright/test'

// Runs against the built app (out/). Use `npm run test:e2e`, which builds first.
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 60_000,
  reporter: 'list',
  outputDir: './test-results'
})
