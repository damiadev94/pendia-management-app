import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { chromium, expect, type Browser, type Page } from '@playwright/test'
import type { RpcResult } from '../src/shared/errors'
import type { RpcChannel, RpcInput, RpcOutput } from '../src/shared/rpc'
import type { CreateProjectInput, CreateTaskInput } from '../src/shared/schemas'
import { LOCAL_ACCOUNT } from '../src/server/local-account'

declare global {
  interface Window {
    /** Only in the tests: one function per channel, with the page's own session. */
    api: { [C in RpcChannel]: (input: RpcInput<C>) => Promise<RpcResult<RpcOutput<C>>> }
  }
}

export interface RunningApp {
  page: Page
  browser: Browser
  origin: string
  close: () => Promise<void>
}

interface LaunchOptions {
  viewport?: { width: number; height: number }
  /** A phone: touch instead of a mouse. */
  touch?: boolean
  /** Stay on the login screen. */
  signedOut?: boolean
}

/** Starts the built app over an empty, throwaway database and signs in. */
export async function launchApp({
  viewport = { width: 1280, height: 820 },
  touch = false,
  signedOut = false
}: LaunchOptions = {}): Promise<RunningApp> {
  const dataDirectory = mkdtempSync(join(tmpdir(), 'pendia-e2e-'))
  const port = await findFreePort()
  const server = await startServer(port, join(dataDirectory, 'pendia.db'))
  const origin = `http://localhost:${port}`

  const browser = await chromium
    .launch({
      // A browser already installed, where Playwright cannot download its own.
      executablePath: process.env['CHROMIUM_PATH']
    })
    .catch((error: unknown) => {
      // Without this the server would outlive the failed test.
      server.kill()
      throw error
    })
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: touch,
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires'
  })
  await context.addInitScript(() => {
    window.api = new Proxy({} as Window['api'], {
      get: (_target, channel) => async (input: unknown) => {
        const response = await fetch(`/api/rpc/${String(channel)}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input)
        })
        return ((await response.json()) as { result: unknown }).result
      }
    })
  })
  const page = await context.newPage()
  await page.goto(origin)
  if (!signedOut) {
    await signIn(page)
    await waitUntilReady(page)
  }
  return {
    page,
    browser,
    origin,
    close: async () => {
      await browser.close()
      server.kill()
      await new Promise((resolve) => server.once('exit', resolve))
      rmSync(dataDirectory, { recursive: true, force: true })
    }
  }
}

export async function signIn(page: Page, password = LOCAL_ACCOUNT.password): Promise<void> {
  await page.getByLabel('Email').fill(LOCAL_ACCOUNT.email)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, () => {
      const address = probe.address()
      probe.close(() => {
        if (address && typeof address === 'object') resolve(address.port)
        else reject(new Error('No free port'))
      })
    })
  })
}

async function startServer(port: number, databasePath: string): Promise<ChildProcess> {
  const server = spawn(
    process.execPath,
    ['--import', 'tsx', 'scripts/serve.ts', String(port), databasePath],
    { stdio: ['ignore', 'pipe', 'inherit'] }
  )
  await new Promise<void>((resolve, reject) => {
    server.stdout.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('Listo')) resolve()
    })
    server.once('exit', (code) => reject(new Error(`The test server stopped (${code})`)))
  })
  return server
}

/** Seeds through window.api, so data passes the same Zod validation as the UI. */
export async function seedProject(
  page: Page,
  project: CreateProjectInput,
  tasks: string[] = []
): Promise<number> {
  return page.evaluate(
    async ({ project, tasks }) => {
      const created = await window.api['projects:create'](project)
      if (!created.ok) throw new Error(created.error.message)
      for (const title of tasks) {
        const input: CreateTaskInput = { projectId: created.data.id, title }
        const task = await window.api['tasks:create'](input)
        if (!task.ok) throw new Error(task.error.message)
      }
      return created.data.id
    },
    { project, tasks }
  )
}

export async function seedTask(page: Page, input: CreateTaskInput): Promise<number> {
  return page.evaluate(async (input) => {
    const result = await window.api['tasks:create'](input)
    if (!result.ok) throw new Error(result.error.message)
    return result.data.id
  }, input)
}

/**
 * The app is ready for keys once Hoy has mounted and taken focus. Pressing earlier can lose
 * the key: the shortcut listener is attached when React mounts.
 */
async function waitUntilReady(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: 'Hoy' })).toBeFocused()
}

/** Opens the page again at Hoy so seeded data shows, and waits until it accepts keys again. */
export async function reloadApp(page: Page): Promise<void> {
  await page.goto(new URL('/', page.url()).href)
  await waitUntilReady(page)
}

export async function goToProjects(page: Page): Promise<void> {
  await page.keyboard.press('Alt+2')
  await expect(page.getByRole('heading', { level: 1, name: 'Proyectos' })).toBeFocused()
}

/** WCAG 2.2 A and AA, as DESIGN.md §10 asks. */
export async function expectNoAxeViolations(page: Page, context: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'])
    .analyze()
  const summary = results.violations.map(
    (violation) =>
      `${violation.id}: ${violation.help} → ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`
  )
  expect(summary, `axe violations in: ${context}`).toEqual([])
}

/** Optional screenshots for manual review: set E2E_SCREENSHOTS_DIR. */
export async function saveScreenshot(page: Page, name: string): Promise<void> {
  const directory = process.env['E2E_SCREENSHOTS_DIR']
  if (!directory) return
  mkdirSync(directory, { recursive: true })
  await page.waitForTimeout(150)
  await page.screenshot({ path: join(directory, `${name}.png`) })
}

/** Same view without color: everything must still be understandable (DESIGN.md §10). */
export async function saveGrayscaleScreenshot(page: Page, name: string): Promise<void> {
  if (!process.env['E2E_SCREENSHOTS_DIR']) return
  const style = await page.addStyleTag({ content: 'html { filter: grayscale(1) }' })
  await saveScreenshot(page, `${name}-gris`)
  await style.evaluate((element) => (element as Element).remove())
}

export const LONG_NAME =
  'Rediseño completo de la landing institucional con nueva identidad visual 2027'.padEnd(80, '.')
