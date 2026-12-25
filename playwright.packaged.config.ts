import { defineConfig } from '@playwright/test'

// Runs only the packaged-app check: npm run test:packaged (after npm run build:win).
export default defineConfig({
  testDir: 'e2e-packaged',
  workers: 1,
  timeout: 90_000,
  outputDir: 'test-results'
})
