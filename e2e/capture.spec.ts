import { expect, test } from '@playwright/test'
import { formatShortDay, toLocalDay } from '../src/shared/dates'
import {
  expectNoAxeViolations,
  launchApp,
  reloadApp,
  saveGrayscaleScreenshot,
  saveScreenshot,
  seedProject,
  type RunningApp
} from './app'

let running: RunningApp
const TODAY = toLocalDay(new Date())

test.beforeEach(async () => {
  running = await launchApp()
})

test.afterEach(async () => {
  await running.close()
})

test('capture in Hoy, sort it in the inbox, and it shows up today', async () => {
  const { page } = running
  await seedProject(page, { type: 'trabajo', name: 'Landing nueva' })
  await seedProject(page, { type: 'propio', name: 'Casa' })
  await reloadApp(page)

  const field = page.getByRole('combobox', { name: /Anotá lo que sea/ })
  await field.focus()
  await page.keyboard.type('Revisar textos @lan')
  const list = page.getByRole('listbox', { name: 'Proyectos' })
  await expect(list.getByRole('option')).toHaveText(['Landing nueva'])
  await expect(field).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Enter')
  await expect(field).toHaveValue('Revisar textos @Landing-nueva ')
  await page.keyboard.type('hoy 30m')
  await expect(page.getByText(`Landing nueva · ${formatShortDay(TODAY)} · 30 min`)).toBeVisible()
  await expectNoAxeViolations(page, 'Hoy capture')

  await page.keyboard.press('Enter')
  await expect(page.getByRole('status').getByText('Guardado en la bandeja.')).toBeVisible()
  await expect(field).toHaveValue('')
  await expect(field).toBeFocused()
  await expect(page.getByRole('button', { name: 'Bandeja, 1 sin ordenar' })).toBeVisible()

  await page.getByRole('button', { name: 'Ordenar', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Bandeja' })
  await expect(sheet.getByText('Revisar textos @Landing-nueva hoy 30m')).toBeVisible()
  await expect(sheet.getByLabel('Tarea')).toHaveValue('Revisar textos')
  await expect(sheet.getByLabel('Tarea')).toBeFocused()
  await expect(sheet.getByLabel('Proyecto')).toHaveValue(/\d+/)
  await expect(sheet.getByLabel('Proyecto').locator('option:checked')).toHaveText('Landing nueva')
  await expect(sheet.getByLabel(/^Día/)).toHaveValue(TODAY)
  await expect(sheet.getByLabel(/^Duración/)).toHaveValue('30')
  await expectNoAxeViolations(page, 'Bandeja')
  await saveScreenshot(page, 'bandeja')
  await saveGrayscaleScreenshot(page, 'bandeja')

  // Enter accepts.
  await page.keyboard.press('Enter')
  await expect(sheet.getByText('No hay nada por ordenar.')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('region', { name: 'Si queda tiempo' }).getByText('Revisar textos')
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Bandeja', exact: true })).toBeVisible()

  // Survives reloading: everything is in the database.
  await reloadApp(page)
  await expect(
    page.getByRole('region', { name: 'Si queda tiempo' }).getByText('Revisar textos')
  ).toBeVisible()
})

test('inbox: leave for later, delete, and money notes', async () => {
  const { page } = running
  for (const text of ['Pagué la luz $45000', 'Llamar a Ana', 'Idea suelta']) {
    await page.evaluate(async (text) => {
      const result = await window.api['inbox:capture']({ text })
      if (!result.ok) throw new Error(result.error.message)
    }, text)
  }
  await reloadApp(page)
  await page.getByRole('button', { name: 'Bandeja, 3 sin ordenar' }).click()
  const sheet = page.getByRole('dialog', { name: 'Bandeja' })
  await expect(sheet.getByText('1 de 3')).toBeVisible()
  await expect(sheet.getByText('Parece un movimiento de plata.')).toBeVisible()

  await sheet.getByRole('button', { name: 'Dejar para después' }).click()
  await expect(sheet.getByText('2 de 3')).toBeVisible()
  await expect(sheet.getByLabel('Tarea')).toHaveValue('Llamar a Ana')
  await sheet.getByRole('button', { name: 'Borrar' }).click()
  await expect(sheet.getByText(/de 2$/)).toBeVisible()
  await expect(sheet.getByLabel('Tarea')).toHaveValue('Idea suelta')
  await expect(sheet.getByLabel('Tarea')).toBeFocused()

  // An empty title is refused in place.
  await sheet.getByLabel('Tarea').fill('   ')
  await page.keyboard.press('Enter')
  await expect(sheet.getByRole('alert')).toHaveText('Escribí la tarea.')
})
