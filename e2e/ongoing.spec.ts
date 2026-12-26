import { expect, test } from '@playwright/test'
import {
  expectNoAxeViolations,
  goToProjects,
  launchApp,
  reloadApp,
  saveScreenshot,
  seedProject,
  type RunningApp
} from './app'

// Rule R9: projects without an end, like "Publicaciones de Instagram".

let running: RunningApp

test.beforeEach(async () => {
  running = await launchApp()
})

test.afterEach(async () => {
  await running.close()
})

test('create an ongoing project and add deliveries as tasks', async () => {
  const { page } = running
  await goToProjects(page)
  await page.getByRole('button', { name: 'Nuevo proyecto' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nuevo proyecto' })
  await dialog.getByLabel('Nombre').fill('Publicaciones de Instagram')
  await dialog.getByText('Propio', { exact: true }).click()
  await dialog.getByText('Continuo', { exact: true }).click()
  await expect(dialog.getByRole('radio', { name: 'Continuo' })).toBeChecked()
  await expectNoAxeViolations(page, 'Nuevo proyecto, ongoing')
  await saveScreenshot(page, 'nuevo-continuo')
  await dialog.getByRole('button', { name: 'Crear proyecto' }).click()

  await expect(page.getByRole('textbox', { name: 'Nombre del proyecto' })).toHaveValue(
    'Publicaciones de Instagram'
  )
  await expect(page.getByLabel('Fecha')).toHaveCount(0)
  for (const title of ['Reel del proceso', 'Carrusel de tipografías', 'Historia con encuesta']) {
    await page.keyboard.type(title)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('checkbox', { name: `Completar «${title}»` })).toBeVisible()
  }
  await page.getByRole('checkbox', { name: 'Completar «Reel del proceso»' }).click()
  await expect(page.getByRole('button', { name: '1 terminada' })).toBeVisible()
  await expectNoAxeViolations(page, 'Detalle, ongoing')
  await saveScreenshot(page, 'detalle-continuo')

  await seedProject(page, { type: 'propio', name: 'Casa' }, ['Pintar'])
  await goToProjects(page)
  const row = page.getByRole('row', { name: /Publicaciones de Instagram/ })
  await expect(row.getByRole('cell', { name: 'Continuo', exact: true })).toBeVisible()
  await expect(row.getByRole('cell', { name: '2 pendientes' })).toBeVisible()
  await expect(page.getByRole('row', { name: /Casa/ })).toContainText('0 de 1')
  await expectNoAxeViolations(page, 'Proyectos, ongoing')
  await saveScreenshot(page, 'proyectos-continuo')
})

test('turning a dated project into an ongoing one can be undone, date included', async () => {
  const { page } = running
  const projectId = await seedProject(page, { type: 'trabajo', name: 'Redes' }, ['Reel'])
  await reloadApp(page)
  await goToProjects(page)
  await page.locator(`[data-project-link="${projectId}"]`).click()
  await page.getByLabel('Fecha').fill('2027-03-10')

  await page.getByRole('button', { name: 'Opciones' }).click()
  await page.getByRole('menuitem', { name: 'Pasar a proyecto continuo' }).click()
  await expect(page.getByLabel('Fecha')).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'Completar «Reel»' })).toBeVisible()

  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByLabel('Fecha')).toHaveValue('2027-03-10')
})
