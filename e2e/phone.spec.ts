import { expect, test, type Page } from '@playwright/test'
import { addDays, toLocalDay } from '../src/shared/dates'
import {
  expectNoAxeViolations,
  launchApp,
  reloadApp,
  saveScreenshot,
  seedProject,
  seedTask,
  type RunningApp
} from './app'

const TODAY = toLocalDay(new Date())
let running: RunningApp

test.beforeEach(async () => {
  running = await launchApp({ viewport: { width: 375, height: 740 }, touch: true })
})

test.afterEach(async () => {
  await running.close()
})

async function expectFits(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')
    return [
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
      main ? main.scrollWidth - main.clientWidth : -1
    ]
  })
  expect(overflow).toEqual([0, 0])
}

test('every screen fits a phone, and its back button goes back', async () => {
  const { page } = running
  const site = await seedProject(page, {
    type: 'propio',
    name: 'Sitio Web Conceptual para una Cafetería'
  })
  await seedProject(page, { type: 'propio', name: 'Publicaciones', ongoing: true })
  const first = await seedTask(page, {
    projectId: site,
    title: 'Revisar el estado del sitio en el celular',
    estimatedMinutes: 30
  })
  const stage = await seedTask(page, { projectId: site, kind: 'estadio', title: 'Portada' })
  await seedTask(page, { projectId: site, parentId: stage, title: 'Elegir las fotos' })
  await seedTask(page, { projectId: null, title: 'Pagar internet', plannedFor: addDays(TODAY, -1) })
  await page.evaluate(
    async ({ taskId, day }) => void (await window.api['tasks:setTop']({ taskId, day })),
    { taskId: first, day: TODAY }
  )
  await reloadApp(page)
  await expect(page.getByRole('region', { name: 'Prioridad' })).toBeVisible()
  await expectFits(page)
  await expectNoAxeViolations(page, 'Phone, Hoy')
  await saveScreenshot(page, 'celular-hoy')
  await page.getByRole('region', { name: 'Prioridad' }).scrollIntoViewIfNeeded()
  await page.getByRole('region', { name: 'Quedó de antes' }).scrollIntoViewIfNeeded()
  await saveScreenshot(page, 'celular-hoy-tareas')

  await page.getByRole('button', { name: 'Bandeja' }).tap()
  await expect(page.getByRole('dialog', { name: 'Bandeja' })).toBeVisible()
  await saveScreenshot(page, 'celular-bandeja')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Proyectos' }).tap()
  await expect(
    page.getByText('Revisar el estado del sitio en el celular').filter({ visible: true })
  ).toBeVisible()
  await expectFits(page)
  await expectNoAxeViolations(page, 'Phone, Proyectos')
  await saveScreenshot(page, 'celular-proyectos')

  await page.getByRole('link', { name: /Cafetería/ }).tap()
  await expect(page.getByRole('textbox', { name: 'Nombre del proyecto' })).toBeVisible()
  await expect(page).toHaveURL(/\/proyectos\/\d+$/)
  await expectFits(page)
  await expectNoAxeViolations(page, 'Phone, Detalle')
  await saveScreenshot(page, 'celular-detalle')

  await page.goBack()
  await expect(page.getByRole('heading', { level: 1, name: 'Proyectos' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1, name: 'Hoy' })).toBeVisible()
})
