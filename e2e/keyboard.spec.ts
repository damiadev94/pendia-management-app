import { expect, test, type Page } from '@playwright/test'
import { launchApp, type RunningApp } from './app'

let running: RunningApp

test.beforeEach(async () => {
  running = await launchApp()
})

test.afterEach(async () => {
  await running.close()
})

/**
 * The focused element (or its label, for hidden radios) shows the 2 px ring.
 * Chromium snaps outline widths to device pixels, so at 110 % Windows scaling 2 px reads as 1.82.
 */
async function expectFocusVisible(page: Page): Promise<void> {
  const outline = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null
    if (!active || active === document.body) return { style: 'no focus', width: 0 }
    const target = active.matches('input[type="radio"]') ? active.closest('label') : active
    const style = getComputedStyle(target ?? active)
    return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) }
  })
  expect(outline.style).toBe('solid')
  expect(outline.width).toBeGreaterThanOrEqual(1.5)
}

async function tabTo(page: Page, accessibleName: string, maxSteps = 25): Promise<void> {
  for (let step = 0; step < maxSteps; step++) {
    await page.keyboard.press('Tab')
    const name = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null
      return (
        active?.getAttribute('aria-label') ??
        (active instanceof HTMLInputElement
          ? active.placeholder || active.value
          : active?.textContent) ??
        ''
      ).trim()
    })
    await expectFocusVisible(page)
    if (name === accessibleName) return
  }
  throw new Error(`Could not reach "${accessibleName}" with Tab`)
}

test('create a project and work its tasks without the mouse', async () => {
  const { page } = running

  await page.keyboard.press('Control+2')
  await expect(page.getByRole('heading', { level: 1, name: 'Proyectos' })).toBeFocused()
  await tabTo(page, 'Nuevo proyecto')
  await page.keyboard.press('Enter')

  // The dialog opens with the cursor in "Nombre".
  await expect(page.getByLabel('Nombre')).toBeFocused()
  await page.keyboard.type('Landing')
  await page.keyboard.press('Enter')

  // New project: the cursor is ready in "Agregar tarea".
  const addTask = page.getByRole('textbox', { name: 'Agregar tarea' })
  await expect(addTask).toBeFocused()
  for (const title of ['Wireframe', 'Textos', 'Fotos']) {
    await page.keyboard.type(title)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('textbox', { name: 'Tarea' }).last()).toHaveValue(title)
    await expect(addTask).toBeFocused()
  }

  // Alt+↓ moves the first task down and keeps focus on it.
  await tabTo(page, 'Mover «Wireframe»')
  await page.keyboard.press('Alt+ArrowDown')
  await expect(page.getByRole('textbox', { name: 'Tarea' }).nth(1)).toHaveValue('Wireframe')
  await expect(page.getByRole('button', { name: 'Mover «Wireframe»' })).toBeFocused()
  // "Textos" is now first, so it is the next action.
  await expect(
    page.locator('li', { hasText: 'Próxima' }).locator('[data-focus-slot="title"]')
  ).toHaveValue('Textos')

  // Space completes the focused task; focus goes to the next one.
  await page.getByRole('checkbox', { name: 'Completar «Textos»' }).focus()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: '1 terminada' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Completar «Wireframe»' })).toBeFocused()

  // Esc in the delete dialog closes it and returns focus to the menu button.
  await page.getByRole('button', { name: 'Opciones' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem').first()).toBeFocused()
  await page.keyboard.press('End') // last item: "Borrar proyecto"
  await expect(page.getByRole('menuitem', { name: 'Borrar proyecto' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Opciones' })).toBeFocused()

  // Back to the list: focus returns to this project's row.
  await page.getByRole('button', { name: 'Volver' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('link', { name: 'Landing' })).toBeFocused()
  await expect(page.getByRole('cell', { name: '1 de 3' })).toBeVisible()
})

test('Ctrl+1 and Ctrl+2 switch screens', async () => {
  const { page } = running
  await page.keyboard.press('Control+2')
  await expect(page.getByRole('heading', { level: 1, name: 'Proyectos' })).toBeFocused()
  await page.keyboard.press('Control+1')
  await expect(page.getByRole('heading', { level: 1, name: 'Hoy' })).toBeFocused()
})
