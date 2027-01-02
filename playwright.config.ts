import { defineConfig } from '@playwright/test'

// Runs against the built page (dist/). Use `npm run test:e2e`, which builds first.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  reporter: 'list',
  outputDir: './test-results'
})
