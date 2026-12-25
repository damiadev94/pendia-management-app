import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import {
  _electron as electron,
  expect,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import type { CreateProjectInput, CreateTaskInput } from '../src/shared/schemas'

export interface RunningApp {
  app: ElectronApplication
  page: Page
  close: () => Promise<void>
}

/** Starts the built app with an empty, throwaway data folder. */
export async function launchApp(): Promise<RunningApp> {
  const dataDirectory = mkdtempSync(join(tmpdir(), 'organizador-e2e-'))
  const app = await electron.launch({
    args: ['.'],
    env: { ...process.env, ORGANIZADOR_DATA_DIR: dataDirectory }
  })
  currentApp = app
  const page = await findWindow(app, 'index.html')
  await page.waitForLoadState('domcontentloaded')
  await waitUntilReady(page)
  return {
    app,
    page,
    close: async () => {
      await app.close()
      rmSync(dataDirectory, { recursive: true, force: true })
    }
  }
}

/** The window whose page is `file`: the main one (index.html) or the capture one (capture.html). */
export async function findWindow(app: ElectronApplication, file: string): Promise<Page> {
  const matches = (page: Page): boolean => page.url().endsWith(`/${file}`)
  await expect.poll(() => app.windows().some(matches), { timeout: 15_000 }).toBe(true)
  const page = app.windows().find(matches)
  if (!page) throw new Error(`No window for ${file}`)
  return page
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

/** Reloads the window so seeded data shows, and waits until it accepts keys again. */
export async function reloadApp(page: Page): Promise<void> {
  await page.reload()
  await waitUntilReady(page)
}

export async function goToProjects(page: Page): Promise<void> {
  await page.keyboard.press('Control+2')
  await expect(page.getByRole('heading', { level: 1, name: 'Proyectos' })).toBeFocused()
}

/** WCAG 2.2 A and AA, as DESIGN.md §10 asks. */
export async function expectNoAxeViolations(page: Page, context: string): Promise<void> {
  // Legacy mode: Electron does not let axe open the extra page it uses to merge frame results.
  const results = await new AxeBuilder({ page })
    .setLegacyMode(true)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'])
    .analyze()
  const summary = results.violations.map(
    (violation) =>
      `${violation.id}: ${violation.help} → ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`
  )
  expect(summary, `axe violations in: ${context}`).toEqual([])
}

/**
 * Optional screenshots for manual review (grayscale check, zoom). Uses Electron's own
 * capturePage: Playwright's screenshot crops the image when the window is zoomed.
 */
export async function saveScreenshot(page: Page, name: string): Promise<void> {
  const directory = process.env['E2E_SCREENSHOTS_DIR']
  if (!directory) return
  mkdirSync(directory, { recursive: true })
  const app = currentApp
  if (!app) throw new Error('saveScreenshot needs an app started with launchApp')
  await page.waitForTimeout(150)
  // The window showing this page: there are two (main and capture).
  const png = await app.evaluate(async ({ BrowserWindow }, url) => {
    const window = BrowserWindow.getAllWindows().find(
      (candidate) => candidate.webContents.getURL() === url
    )
    const image = await window?.webContents.capturePage()
    return image?.toPNG().toString('base64') ?? ''
  }, page.url())
  writeFileSync(join(directory, `${name}.png`), Buffer.from(png, 'base64'))
}

let currentApp: ElectronApplication | undefined

/** Same view without color: everything must still be understandable (DESIGN.md §10). */
export async function saveGrayscaleScreenshot(page: Page, name: string): Promise<void> {
  if (!process.env['E2E_SCREENSHOTS_DIR']) return
  const style = await page.addStyleTag({ content: 'html { filter: grayscale(1) }' })
  await saveScreenshot(page, `${name}-gris`)
  await style.evaluate((element) => (element as Element).remove())
}

export const LONG_NAME =
  'Rediseño completo de la landing institucional con nueva identidad visual 2027'.padEnd(80, '.')
