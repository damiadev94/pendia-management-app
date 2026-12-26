import { expect, test, type Locator } from '@playwright/test'
import {
  expectNoAxeViolations,
  goToProjects,
  launchApp,
  reloadApp,
  saveGrayscaleScreenshot,
  saveScreenshot,
  seedProject,
  seedTask,
  type RunningApp
} from './app'

let running: RunningApp

test.beforeEach(async () => {
  running = await launchApp()
})

test.afterEach(async () => {
  await running.close()
})

function valuesOf(inputs: Locator): Promise<string[]> {
  return inputs.evaluateAll((elements) =>
    elements.map((element) => (element as HTMLInputElement).value)
  )
}

async function openProject(projectId: number): Promise<void> {
  const { page } = running
  await reloadApp(page)
  await goToProjects(page)
  await page.locator(`[data-project-link="${projectId}"]`).click()
}

test('an estadio collects subtasks, gives the next action and finishes with them', async () => {
  const { page } = running
  const projectId = await seedProject(page, { type: 'trabajo', name: 'Landing' })
  await openProject(projectId)

  // Add an estadio from the same field, choosing its kind.
  // The radios are visually hidden; their labels are the segments.
  await page
    .locator('label')
    .filter({ hasText: /^Estadio$/ })
    .click()
  await expect(page.getByRole('radio', { name: 'Estadio' })).toBeChecked()
  const addTask = page.getByRole('textbox', { name: 'Agregar tarea' })
  await addTask.fill('Diseñar Hero')
  await addTask.press('Enter')
  const stage = page.locator('li', {
    has: page.getByRole('button', { name: 'Mover «Diseñar Hero»' })
  })
  await expect(stage.getByText('Sin subtareas')).toBeVisible()

  const addSubtask = page.getByRole('textbox', { name: 'Agregar subtarea a «Diseñar Hero»' })
  await addSubtask.fill('Revisar ancho de secciones')
  await addSubtask.press('Enter')
  await addSubtask.fill('Probar en mobile')
  await addSubtask.press('Enter')

  const subtasks = page.getByRole('list', { name: 'Subtareas pendientes de «Diseñar Hero»' })
  await expect
    .poll(() => valuesOf(subtasks.locator('[data-focus-slot="title"]')))
    .toEqual(['Revisar ancho de secciones', 'Probar en mobile'])
  await expect(stage.getByText('0 de 2')).toBeVisible()
  // R3: the next action is inside the estadio.
  await expect(
    subtasks.locator('li', { hasText: 'Próxima' }).locator('[data-focus-slot="title"]')
  ).toHaveValue('Revisar ancho de secciones')

  // Alt+↓ on a subtask moves it within the estadio only.
  await subtasks.getByRole('checkbox', { name: 'Completar «Revisar ancho de secciones»' }).focus()
  await page.keyboard.press('Alt+ArrowDown')
  await expect
    .poll(() => valuesOf(subtasks.locator('[data-focus-slot="title"]')))
    .toEqual(['Probar en mobile', 'Revisar ancho de secciones'])

  await expectNoAxeViolations(page, 'proyecto con un estadio')
  await saveScreenshot(page, 'estadio')
  await saveGrayscaleScreenshot(page, 'estadio')

  // Completing both subtasks finishes the estadio: it goes to "terminadas".
  // A completed row leaves the list, so click (check() would expect it to stay checked).
  await page.getByRole('checkbox', { name: 'Completar «Probar en mobile»' }).click()
  await expect(stage.getByText('1 de 2')).toBeVisible()
  await page.getByRole('checkbox', { name: 'Completar «Revisar ancho de secciones»' }).click()
  await expect(page.getByRole('button', { name: 'Mover «Diseñar Hero»' })).toHaveCount(0)
  await page.getByRole('button', { name: '1 terminada' }).click()
  await expect(page.getByText('Estadio, 2 subtareas')).toBeVisible()

  // Reopening a subtask brings the estadio back.
  await page.getByRole('checkbox', { name: 'Reabrir «Probar en mobile»' }).click()
  await expect(page.getByRole('button', { name: 'Mover «Diseñar Hero»' })).toBeVisible()
  await expect(stage.getByText('1 de 2')).toBeVisible()
})

test('copy estadios from another project, then undo', async () => {
  const { page } = running
  const sourceId = await seedProject(page, { type: 'trabajo', name: 'Landing A' })
  const heroId = await seedTask(page, {
    projectId: sourceId,
    kind: 'estadio',
    title: 'Diseñar Hero'
  })
  await seedTask(page, { projectId: sourceId, parentId: heroId, title: 'Revisar ancho' })
  const targetId = await seedProject(page, { type: 'trabajo', name: 'Landing B' })
  await openProject(targetId)

  // The empty project offers it right away.
  await page.getByRole('button', { name: 'Copiar estadios de otro proyecto' }).click()
  const dialog = page.getByRole('dialog', { name: 'Copiar estadios de otro proyecto' })
  await expect(dialog.getByRole('radio', { name: /Landing A/ })).toBeChecked()
  await expectNoAxeViolations(page, 'copiar estadios')
  await dialog.getByRole('button', { name: 'Copiar estadios' }).click()

  await expect(dialog).toBeHidden()
  await expect(page.getByRole('textbox', { name: 'Agregar tarea' })).toBeFocused()
  const subtasks = page.getByRole('list', { name: 'Subtareas pendientes de «Diseñar Hero»' })
  await expect(subtasks.locator('[data-focus-slot="title"]')).toHaveValue('Revisar ancho')

  // Focus is in "Agregar tarea", where Ctrl+Z undoes typing: use the notice.
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByRole('button', { name: 'Mover «Diseñar Hero»' })).toHaveCount(0)
  await expect(page.getByText('¿Cuál es el primer paso?')).toBeVisible()
})

test('a subtask shows its estadio when choosing tasks for Hoy', async () => {
  const { page } = running
  const projectId = await seedProject(page, { type: 'trabajo', name: 'Landing' })
  const heroId = await seedTask(page, { projectId, kind: 'estadio', title: 'Diseñar Hero' })
  await seedTask(page, { projectId, parentId: heroId, title: 'Revisar ancho' })
  await reloadApp(page)

  // Hoy is empty: the empty state and the section both offer it.
  await page.getByRole('button', { name: 'Elegir tareas' }).first().click()
  const candidate = page.locator('li', { hasText: 'Revisar ancho' })
  await expect(candidate.getByText('Landing › Diseñar Hero')).toBeVisible()
})
