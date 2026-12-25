import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page
} from '@playwright/test'

// The stage 1 check (CLAUDE.md) against the packaged app, copied outside the project:
// capture, sort into a project, see it in Hoy, close, open again, still there.
// PACKAGED_APP: the copied organizador.exe. PORTABLE_DIR: plays the folder of the portable .exe.

const executablePath = process.env['PACKAGED_APP'] ?? ''
const portableDirectory = process.env['PORTABLE_DIR'] ?? ''

test.skip(!executablePath || !portableDirectory, 'Set PACKAGED_APP and PORTABLE_DIR')

async function open(): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    executablePath,
    env: { ...process.env, PORTABLE_EXECUTABLE_DIR: portableDirectory }
  })
  const matches = (page: Page): boolean => page.url().endsWith('/index.html')
  await expect.poll(() => app.windows().some(matches), { timeout: 20_000 }).toBe(true)
  const page = app.windows().find(matches)
  if (!page) throw new Error('No main window')
  await expect(page.getByRole('heading', { level: 1, name: 'Hoy' })).toBeFocused()
  return { app, page }
}

test('capture → sort → Hoy → close → open: still there', async () => {
  let { app, page } = await open()

  // The database lives next to the "exe", with today's backup.
  expect(existsSync(join(portableDirectory, 'datos', 'organizador.db'))).toBe(true)
  expect(
    readdirSync(join(portableDirectory, 'datos', 'copias')).some((file) =>
      file.startsWith('diaria-')
    )
  ).toBe(true)
  expect(
    await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Control+Alt+Space'))
  ).toBe(true)

  await page.keyboard.press('Control+2')
  await page.getByRole('button', { name: 'Nuevo proyecto' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nuevo proyecto' })
  await dialog.getByLabel('Nombre').fill('Landing empaquetada')
  await dialog.getByRole('button', { name: 'Crear proyecto' }).click()
  await expect(page.getByRole('textbox', { name: 'Nombre del proyecto' })).toHaveValue(
    'Landing empaquetada'
  )

  // Capture from the capture window, as the global shortcut opens it.
  const capture = app.windows().find((candidate) => candidate.url().endsWith('/capture.html'))
  if (!capture) throw new Error('No capture window')
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().find(
      (candidate) => candidate.getTitle() === 'Captura'
    )
    window?.show()
    window?.focus()
    window?.webContents.send('capture:shown')
  })
  const field = capture.getByRole('combobox', { name: 'Anotar en la bandeja' })
  await expect(field).toBeFocused()
  await capture.keyboard.type('Probar el exe @landing hoy 45m')
  await capture.keyboard.press('Enter')
  await expect(field).toHaveValue('')

  await page.keyboard.press('Control+1')
  await page.getByRole('button', { name: 'Bandeja, 1 sin ordenar' }).click()
  const sheet = page.getByRole('dialog', { name: 'Bandeja' })
  await expect(sheet.getByLabel('Proyecto').locator('option:checked')).toHaveText(
    'Landing empaquetada'
  )
  await sheet.getByRole('button', { name: 'Crear tarea' }).click()
  await expect(sheet.getByText('No hay nada por ordenar.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('region', { name: 'Si queda tiempo' }).getByText('Probar el exe')
  ).toBeVisible()
  await app.close()

  ;({ app, page } = await open())
  await expect(
    page.getByRole('region', { name: 'Si queda tiempo' }).getByText('Probar el exe')
  ).toBeVisible()
  await expect(page.getByText('45 min').first()).toBeVisible()
  await app.close()
})
