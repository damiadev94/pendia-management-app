import { expect, test, type Page } from '@playwright/test'
import {
  goToProjects,
  launchApp,
  reloadApp,
  LONG_NAME,
  saveScreenshot,
  seedProject,
  type RunningApp
} from './app'

let running: RunningApp

test.beforeEach(async () => {
  running = await launchApp()
})

test.afterEach(async () => {
  await running.close()
})

async function setZoom(running: RunningApp, factor: number): Promise<void> {
  await running.app.evaluate(({ BrowserWindow }, zoom) => {
    const window = BrowserWindow.getAllWindows().find(
      (candidate) => candidate.getTitle() === 'Organizador'
    )
    window?.setSize(1280, 820)
    window?.webContents.setZoomFactor(zoom)
  }, factor)
  await running.page.waitForTimeout(300)
}

/** Nothing cut off sideways: no horizontal scroll in the page or the content area. */
async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')
    return {
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      main: main ? main.scrollWidth - main.clientWidth : 0
    }
  })
  expect(overflow).toEqual({ page: 0, main: 0 })
}

test('200 % zoom in a 1280 window: menu on top, nothing cut', async () => {
  const projectId = await seedProject(running.page, { type: 'trabajo', name: LONG_NAME }, [
    'Wireframe',
    'Textos'
  ])
  await seedProject(running.page, { type: 'propio', name: 'Casa' })
  await reloadApp(running.page)
  await setZoom(running, 2)
  const { page } = running

  await goToProjects(page)
  const nav = page.getByRole('navigation', { name: 'Secciones' })
  const navBox = await nav.boundingBox()
  // Right under the title bar (40 px of the window, 20 of the zoomed page).
  expect(navBox?.y).toBeLessThanOrEqual(40)
  expect(navBox?.height).toBeLessThan(100) // one line on top, not a full-height column
  await expectNoHorizontalOverflow(page)
  await saveScreenshot(page, 'zoom-200-proyectos')
  await page.getByRole('table').first().scrollIntoViewIfNeeded()
  await saveScreenshot(page, 'zoom-200-proyectos-tabla')

  await page.locator(`[data-project-link="${projectId}"]`).click()
  await expect(page.getByRole('textbox', { name: 'Nombre del proyecto' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await saveScreenshot(page, 'zoom-200-detalle')
  // The long name wraps instead of being cut inside its field.
  const nameField = page.getByRole('textbox', { name: 'Nombre del proyecto' })
  const fits = await nameField.evaluate((element) => element.scrollWidth <= element.clientWidth)
  expect(fits).toBe(true)
  await page.getByRole('textbox', { name: 'Agregar tarea' }).scrollIntoViewIfNeeded()
  await saveScreenshot(page, 'zoom-200-detalle-tareas')
})
