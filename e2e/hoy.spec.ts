import { expect, test } from '@playwright/test'
import { addDays, toLocalDay } from '../src/shared/dates'
import {
  expectNoAxeViolations,
  launchApp,
  reloadApp,
  saveGrayscaleScreenshot,
  saveScreenshot,
  seedProject,
  seedTask,
  type RunningApp
} from './app'

let running: RunningApp
// The app and the tests run on the same machine: same local day (R1).
const TODAY = toLocalDay(new Date())
const YESTERDAY = addDays(TODAY, -1)

test.beforeEach(async () => {
  running = await launchApp()
})

test.afterEach(async () => {
  await running.close()
})

test('empty day offers to choose tasks', async () => {
  const { page } = running
  await expect(page.getByText('Todavía no elegiste nada para hoy.')).toBeVisible()
  await expectNoAxeViolations(page, 'Hoy empty')
})

test('choose tasks with the keyboard, prioritize up to three, go over capacity', async () => {
  const { page } = running
  const landing = await seedProject(page, { type: 'trabajo', name: 'Landing' })
  const ingles = await seedProject(page, { type: 'estudio', name: 'Inglés', purpose: 'Viajar' })
  const casa = await seedProject(page, { type: 'propio', name: 'Casa' })
  const extra = await seedProject(page, { type: 'trabajo', name: 'Newsletter' })
  await seedTask(page, { projectId: landing, title: 'Wireframe', estimatedMinutes: 180 })
  await seedTask(page, { projectId: ingles, title: 'Unidad 3', estimatedMinutes: 60 })
  await seedTask(page, { projectId: casa, title: 'Pintar', estimatedMinutes: 120 })
  await seedTask(page, { projectId: extra, title: 'Escribir', estimatedMinutes: 45 })
  await reloadApp(page)

  // Open the panel from the keyboard and add every next action.
  const trigger = page.getByRole('button', { name: 'Elegir tareas' }).first()
  await trigger.focus()
  await page.keyboard.press('Enter')
  const sheet = page.getByRole('dialog', { name: 'Elegir tareas para hoy' })
  await expect(sheet).toBeVisible()
  await expectNoAxeViolations(page, 'Elegir tareas panel')
  for (let added = 0; added < 4; added++) {
    const firstAdd = sheet.getByRole('button', { name: /^Agregar «/ }).first()
    await firstAdd.focus()
    await page.keyboard.press('Enter')
    await expect(sheet.getByRole('button', { name: /^Agregar «/ })).toHaveCount(3 - added)
  }
  await expect(sheet.getByText('No hay más tareas para agregar.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('button', { name: 'Elegir tareas' }).first()).toBeFocused()

  // R7: 6 h 45 planned against 6 h: it says so, and nothing is blocked.
  await expect(page.getByText('Te pasaste 45 min')).toBeVisible()
  await expect(page.getByText('Trabajo 3 h 45,')).toBeVisible()
  await expect(page.getByText('Estudio 1 h,')).toBeVisible()
  await expect(page.getByText('Otras 2 h')).toBeVisible()

  // R2: three priorities; the fourth button explains why it does nothing.
  for (const title of ['Wireframe', 'Unidad 3', 'Pintar']) {
    await page.getByRole('button', { name: `Priorizar «${title}»` }).click()
    await expect(
      page.getByRole('region', { name: 'Las tres de hoy' }).getByText(title)
    ).toBeVisible()
  }
  const fourth = page.getByRole('button', { name: 'Priorizar «Escribir»' })
  await expect(fourth).toHaveAttribute('aria-disabled', 'true')
  await expect(fourth).toHaveAccessibleDescription('Ya elegiste tres')
  // Still reachable by keyboard; Enter does nothing.
  await fourth.focus()
  await expect(fourth).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('region', { name: 'Las tres de hoy' }).getByRole('listitem')
  ).toHaveCount(3)

  await expectNoAxeViolations(page, 'Hoy full')
  await saveScreenshot(page, 'hoy')
  await saveGrayscaleScreenshot(page, 'hoy')

  // Completing everything: "Listo por hoy."
  // Each checkbox becomes "Reabrir" once done, so always take the first pending one.
  const pending = page.getByRole('checkbox', { name: /^Completar/ })
  for (let remaining = await pending.count(); remaining > 0; remaining--) {
    await pending.first().click()
    await expect(pending).toHaveCount(remaining - 1)
  }
  await expect(page.getByText('Listo por hoy.')).toBeVisible()
})

test('R8: yesterday’s pending task waits for a decision', async () => {
  const { page } = running
  const project = await seedProject(page, { type: 'trabajo', name: 'Landing' })
  await seedTask(page, { projectId: project, title: 'Llamar a Ana', plannedFor: YESTERDAY })
  await seedTask(page, { projectId: project, title: 'Mandar presupuesto', plannedFor: YESTERDAY })
  await seedTask(page, { projectId: project, title: 'Revisar textos', plannedFor: YESTERDAY })
  await reloadApp(page)

  const leftover = page.getByRole('region', { name: 'Quedó de antes' })
  await expect(leftover.getByRole('listitem')).toHaveCount(3)
  await expect(leftover.getByText('Era para el').first()).toBeVisible()
  await expectNoAxeViolations(page, 'Hoy with leftover')

  // "Hoy" brings it to today; focus stays in the list.
  await leftover.getByRole('button', { name: 'Hoy «Llamar a Ana»' }).click()
  await expect(
    page.getByRole('region', { name: 'Si queda tiempo' }).getByText('Llamar a Ana')
  ).toBeVisible()
  await expect(leftover.getByRole('button', { name: 'Hoy «Mandar presupuesto»' })).toBeFocused()

  // "Otro día" plans it for tomorrow by default.
  await leftover.getByRole('button', { name: 'Otro día «Mandar presupuesto»' }).click()
  const dialog = page.getByRole('dialog', { name: '¿Para qué día?' })
  await expect(dialog.getByLabel('Día')).toHaveValue(addDays(TODAY, 1))
  await expectNoAxeViolations(page, 'Otro día dialog')
  await dialog.getByRole('button', { name: 'Planificar' }).click()
  await expect(leftover.getByText('Mandar presupuesto')).toBeHidden()

  // "Borrar" removes it.
  await leftover.getByRole('button', { name: 'Borrar «Revisar textos»' }).click()
  await expect(leftover).toBeHidden()
})

test('right column: due soon and projects without a next action', async () => {
  const { page } = running
  const landing = await seedProject(page, { type: 'trabajo', name: 'Landing' })
  await seedProject(page, { type: 'propio', name: 'Casa' })
  await seedTask(page, { projectId: landing, title: 'Entregar', dueDate: YESTERDAY })
  await reloadApp(page)

  const aside = page.getByRole('complementary', { name: 'Para tener en cuenta' })
  await expect(aside.getByText('Venció ayer')).toBeVisible()
  await expectNoAxeViolations(page, 'Hoy sidebar')

  await aside.getByRole('link', { name: 'Casa' }).click()
  await expect(page.getByRole('textbox', { name: 'Agregar tarea' })).toBeFocused()
})

test('200 % zoom: Hoy without horizontal scroll', async () => {
  const { page, app } = running
  const project = await seedProject(page, { type: 'trabajo', name: 'Landing' })
  await seedTask(page, {
    projectId: project,
    title: 'Wireframe',
    estimatedMinutes: 120,
    plannedFor: TODAY
  })
  await seedTask(page, { projectId: project, title: 'Llamar a Ana', plannedFor: YESTERDAY })
  await reloadApp(page)
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().find(
      (candidate) => candidate.getTitle() === 'Organizador'
    )
    window?.setSize(1280, 820)
    window?.webContents.setZoomFactor(2)
  })
  await page.waitForTimeout(300)

  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')
    return main ? main.scrollWidth - main.clientWidth : -1
  })
  expect(overflow).toBe(0)
  await saveScreenshot(page, 'zoom-200-hoy')
})
