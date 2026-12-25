import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  expectNoAxeViolations,
  goToProjects,
  launchApp,
  reloadApp,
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

async function openProject(page: Page, projectId: number): Promise<void> {
  await goToProjects(page)
  await page.locator(`[data-project-link="${projectId}"]`).click()
  await expect(page.getByRole('textbox', { name: 'Nombre del proyecto' })).toBeVisible()
}

const notice = (page: Page): Locator =>
  page.getByRole('status').filter({ hasText: /Tarea|Proyecto|Deshecho|nada/ })

test('complete and delete a task, then undo with the button and with Ctrl+Z', async () => {
  const { page } = running
  const projectId = await seedProject(page, { type: 'trabajo', name: 'Landing' }, [
    'Wireframe',
    'Textos'
  ])
  await reloadApp(page)
  await openProject(page, projectId)

  await page.getByRole('checkbox', { name: 'Completar «Wireframe»' }).click()
  await expect(notice(page)).toContainText('Tarea completada')
  await expectNoAxeViolations(page, 'Undo notice')
  await saveScreenshot(page, 'deshacer')
  await notice(page).getByRole('button', { name: 'Deshacer' }).click()
  await expect(notice(page)).toContainText('Deshecho: tarea completada')
  await expect(page.getByRole('checkbox', { name: 'Completar «Wireframe»' })).toBeVisible()
  await expect(page.getByText('Próxima')).toBeVisible()

  await page.getByRole('button', { name: 'Borrar «Textos»' }).click()
  await expect(notice(page)).toContainText('Tarea borrada')
  await expect(page.getByRole('button', { name: 'Borrar «Textos»' })).toBeHidden()

  // Inside a text field Ctrl+Z is the field's own undo: the task stays deleted.
  const addTask = page.getByRole('textbox', { name: 'Agregar tarea' })
  await addTask.focus()
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('button', { name: 'Borrar «Textos»' })).toBeHidden()

  // Outside fields it undoes.
  await page.getByRole('checkbox', { name: 'Completar «Wireframe»' }).focus()
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('button', { name: 'Borrar «Textos»' })).toBeVisible()
  await expect(notice(page)).toContainText('Deshecho: tarea borrada')

  // Once undone, there is nothing more.
  await page.keyboard.press('Control+z')
  await expect(notice(page)).toContainText('No hay nada para deshacer.')
})

test('the notice stays while it has the focus, and goes after 8 seconds', async () => {
  test.setTimeout(60_000)
  const { page } = running
  const projectId = await seedProject(page, { type: 'trabajo', name: 'Landing' }, ['Wireframe'])
  await reloadApp(page)
  await openProject(page, projectId)

  await page.getByRole('checkbox', { name: 'Completar «Wireframe»' }).click()
  const undo = notice(page).getByRole('button', { name: 'Deshacer' })
  await undo.focus()
  await page.waitForTimeout(9000)
  await expect(undo).toBeVisible()
  await page.getByRole('textbox', { name: 'Agregar tarea' }).focus()
  await expect(undo).toBeHidden({ timeout: 10_000 })
})

test('undo deleting a whole project brings back its tasks', async () => {
  const { page } = running
  const projectId = await seedProject(page, { type: 'trabajo', name: 'Landing' }, [
    'Wireframe',
    'Textos'
  ])
  await reloadApp(page)
  await openProject(page, projectId)

  await page.getByRole('button', { name: 'Opciones' }).click()
  await page.getByRole('menuitem', { name: 'Borrar proyecto' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Borrar proyecto' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Proyectos' })).toBeVisible()
  await expect(notice(page)).toContainText('Proyecto borrado con 2 tareas')

  await notice(page).getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByRole('link', { name: 'Landing' })).toBeVisible()
  await expect(page.getByText('0 de 2')).toBeVisible()
})

test('Ctrl+K finds a task and opens its project with the focus on it', async () => {
  const { page } = running
  await seedProject(page, { type: 'trabajo', name: 'Landing' }, ['Wireframe', 'Textos'])
  await seedProject(page, { type: 'estudio', name: 'Inglés', purpose: 'Viajar' }, ['Unidad 3'])
  await reloadApp(page)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog', { name: 'Buscar' })
  const field = dialog.getByRole('combobox', { name: 'Buscar proyectos y tareas' })
  await expect(field).toBeFocused()
  await page.keyboard.type('ingles')
  await expect(dialog.getByRole('option')).toHaveCount(1)
  await expect(dialog.getByRole('option').first()).toContainText('Proyecto · Estudio')

  await field.fill('')
  await page.keyboard.type('xtos')
  await expect(dialog.getByRole('option')).toHaveCount(1)
  await expectNoAxeViolations(page, 'Search dialog')
  await saveScreenshot(page, 'buscar')
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.locator('[data-focus-slot="title"]:focus')).toHaveValue('Textos')

  await page.keyboard.press('Control+k')
  await page.keyboard.type('nada parecido')
  await expect(dialog.getByText('No encontré nada con eso.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})
