import { expect, test, type Locator } from '@playwright/test'
import { goToProjects, launchApp, reloadApp, seedProject, type RunningApp } from './app'

let running: RunningApp

function valuesOf(inputs: Locator): Promise<string[]> {
  return inputs.evaluateAll((elements) =>
    elements.map((element) => (element as HTMLInputElement).value)
  )
}

test.beforeEach(async () => {
  running = await launchApp()
})

test.afterEach(async () => {
  await running.close()
})

test('drag a task by its handle and the order is saved', async () => {
  const { page } = running
  const projectId = await seedProject(page, { type: 'trabajo', name: 'Landing' }, ['A', 'B', 'C'])
  await reloadApp(page)
  await goToProjects(page)
  await page.locator(`[data-project-link="${projectId}"]`).click()

  const titles = page.locator('[data-focus-slot="title"]')
  await expect.poll(() => valuesOf(titles)).toEqual(['A', 'B', 'C'])

  // Drag "C" above "A".
  const handle = await page.getByRole('button', { name: 'Mover «C»' }).boundingBox()
  const target = await page.getByRole('button', { name: 'Mover «A»' }).boundingBox()
  if (!handle || !target) throw new Error('Handles not visible')
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(handle.x + handle.width / 2, target.y + 2, { steps: 12 })
  await page.mouse.move(handle.x + handle.width / 2, target.y + 1, { steps: 2 })
  await page.mouse.up()

  await expect.poll(() => valuesOf(titles)).toEqual(['C', 'A', 'B'])

  // Saved in the database, not only on screen.
  await reloadApp(page)
  await goToProjects(page)
  await page.locator(`[data-project-link="${projectId}"]`).click()
  await expect.poll(() => valuesOf(titles)).toEqual(['C', 'A', 'B'])
  await expect(
    page.locator('li', { hasText: 'Próxima' }).locator('[data-focus-slot="title"]')
  ).toHaveValue('C')
})
