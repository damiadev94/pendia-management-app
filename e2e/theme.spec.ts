import { expect, test, type Page } from '@playwright/test'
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
import { addDays, toLocalDay } from '../src/shared/dates'

// Visual styles (DESIGN.md §2): each one passes the same accessibility check on every screen.

let running: RunningApp

test.beforeEach(async () => {
  running = await launchApp()
})

test.afterEach(async () => {
  await running.close()
})

const TODAY = toLocalDay(new Date())

async function seedDay(page: Page): Promise<number> {
  const site = await seedProject(page, { type: 'propio', name: 'Marfil - Sitio Web Conceptual' })
  const posts = await seedProject(page, { type: 'propio', name: 'Publicaciones', ongoing: true })
  const videos = await seedProject(page, { type: 'trabajo', name: 'Videos clínica' })
  await seedProject(page, { type: 'estudio', name: 'Curso de agentes', purpose: 'Ofrecerlo' })
  const top = [
    await seedTask(page, { projectId: site, title: 'Suavizar animaciones', estimatedMinutes: 120 }),
    await seedTask(page, { projectId: posts, title: 'Post 1', estimatedMinutes: 45 }),
    await seedTask(page, { projectId: videos, title: 'Editar los videos', estimatedMinutes: 60 })
  ]
  const other = await seedTask(page, { projectId: site, title: 'Subir capturas' })
  await seedTask(page, { projectId: site, title: 'Revisar textos', estimatedMinutes: 30 })
  await page.evaluate(
    async ({ top, other, day, site, due }) => {
      for (const taskId of top) await window.api['tasks:setTop']({ taskId, day })
      await window.api['tasks:plan']({ taskId: other, day })
      await window.api['projects:update']({ projectId: site, changes: { dueDate: due } })
    },
    { top, other, day: TODAY, site, due: addDays(TODAY, 1) }
  )
  return site
}

async function chooseStyle(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Estilo' }).click()
  await page.getByRole('menuitemradio', { name }).click()
  await expect(page.getByRole('menuitemradio')).toHaveCount(0)
}

for (const [name, theme] of [
  ['Vivo', 'vivo'],
  ['Suave', 'suave'],
  ['Clásico', 'clasico']
] as const) {
  test(`style ${name}: every screen is accessible`, async () => {
    const { page } = running
    await expectNoAxeViolations(page, `${name}, empty`)
    const site = await seedDay(page)
    await reloadApp(page)
    await chooseStyle(page, name)
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await expect(page.getByText('4 tareas, 3 h 45')).toBeVisible()
    await expectNoAxeViolations(page, `${name}, Hoy`)
    await page.getByRole('heading', { level: 1 }).focus()
    await saveScreenshot(page, `estilo-${theme}-hoy`)
    await saveGrayscaleScreenshot(page, `estilo-${theme}-hoy`)

    await page.getByRole('button', { name: 'Elegir tareas' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expectNoAxeViolations(page, `${name}, panel`)
    await saveScreenshot(page, `estilo-${theme}-panel`)
    await page.keyboard.press('Escape')

    await goToProjects(page)
    await expectNoAxeViolations(page, `${name}, Proyectos`)
    await saveScreenshot(page, `estilo-${theme}-proyectos`)
    await page.locator(`[data-project-link="${site}"]`).click()
    await expect(page.getByRole('textbox', { name: 'Nombre del proyecto' })).toBeVisible()
    await expectNoAxeViolations(page, `${name}, Detalle`)
    await saveScreenshot(page, `estilo-${theme}-detalle`)
  })
}

test('the chosen style is remembered', async () => {
  const { page } = running
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'vivo')
  await chooseStyle(page, 'Suave')
  await reloadApp(page)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'suave')
})
