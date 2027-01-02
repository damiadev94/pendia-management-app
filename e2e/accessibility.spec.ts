import { expect, test } from '@playwright/test'
import {
  expectNoAxeViolations,
  goToProjects,
  launchApp,
  reloadApp,
  LONG_NAME,
  saveGrayscaleScreenshot,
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

test('empty: first use', async () => {
  const { page } = running
  await expectNoAxeViolations(page, 'Hoy, empty')
  await goToProjects(page)
  await expect(page.getByText('Empezá por un proyecto que tengas entre manos.')).toBeVisible()
  await expectNoAxeViolations(page, 'Proyectos, first use')

  await page.getByRole('button', { name: 'Nuevo proyecto' }).click()
  await expect(page.getByRole('dialog', { name: 'Nuevo proyecto' })).toBeVisible()
  await expectNoAxeViolations(page, 'Nuevo proyecto dialog')
  await saveScreenshot(page, 'nuevo-proyecto')
})

test('one project, its detail, menu and delete dialog', async () => {
  const { page } = running
  const projectId = await seedProject(page, { type: 'trabajo', name: 'Landing' }, [
    'Wireframe',
    'Textos'
  ])
  await seedProject(page, { type: 'propio', name: 'Casa' })
  await reloadApp(page)
  await goToProjects(page)

  await expect(page.getByText('Sin próxima acción').filter({ visible: true })).toBeVisible()
  await expectNoAxeViolations(page, 'Proyectos with data')
  await saveScreenshot(page, 'proyectos')
  await saveGrayscaleScreenshot(page, 'proyectos')

  await page.locator(`[data-project-link="${projectId}"]`).click()
  await expect(page.getByRole('textbox', { name: 'Nombre del proyecto' })).toHaveValue('Landing')
  await expect(page.getByText('Próxima')).toBeVisible()
  await expectNoAxeViolations(page, 'Detalle')
  await saveScreenshot(page, 'detalle')
  await saveGrayscaleScreenshot(page, 'detalle')

  await page.getByRole('button', { name: 'Opciones' }).click()
  await expectNoAxeViolations(page, 'Detalle, menu open')
  await page.getByRole('menuitem', { name: 'Borrar proyecto' }).click()
  await expect(page.getByText('Se borran también 2 tareas.')).toBeVisible()
  await expectNoAxeViolations(page, 'Delete dialog')
})

test('50 projects and an 80-character name', async () => {
  const { page } = running
  await page.evaluate(async () => {
    const types = ['trabajo', 'propio', 'estudio'] as const
    for (let index = 1; index <= 50; index++) {
      const type = types[index % 3] ?? 'trabajo'
      const result = await window.api['projects:create']({
        type,
        name: `Proyecto ${index}`,
        ...(type === 'estudio' ? { purpose: 'Aprender' } : {})
      })
      if (!result.ok) throw new Error(result.error.message)
    }
  })
  const longId = await seedProject(page, { type: 'trabajo', name: LONG_NAME }, [
    'Una tarea con un título también bastante largo para ver cómo se acomoda en la fila'
  ])
  await reloadApp(page)
  await goToProjects(page)

  await expect(page.locator('tbody tr')).toHaveCount(51)
  await expect(page.getByRole('link', { name: LONG_NAME })).toBeVisible()
  await expectNoAxeViolations(page, 'Proyectos with 51')

  await page.locator(`[data-project-link="${longId}"]`).click()
  await expectNoAxeViolations(page, 'Detalle with long name')
})
