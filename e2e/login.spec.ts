import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { BackupData } from '../src/shared/types'
import { toLocalDay } from '../src/shared/dates'
import {
  expectNoAxeViolations,
  launchApp,
  saveScreenshot,
  seedProject,
  signIn,
  type RunningApp
} from './app'

let running: RunningApp

test.beforeEach(async () => {
  running = await launchApp({ signedOut: true })
})

test.afterEach(async () => {
  await running.close()
})

test('sign in, stay signed in after reloading, and sign out', async () => {
  const { page } = running
  await expect(page.getByLabel('Email')).toBeFocused()
  await expectNoAxeViolations(page, 'Login')
  await saveScreenshot(page, 'entrar')

  await signIn(page, 'otra cosa que no es')
  await expect(page.getByRole('alert')).toHaveText('El email o la contraseña no coinciden.')
  await expectNoAxeViolations(page, 'Login with an error')

  await signIn(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Hoy' })).toBeVisible()
  await seedProject(page, { type: 'trabajo', name: 'Landing' })
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Hoy' })).toBeVisible()

  await page.getByRole('button', { name: 'Cuenta' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Descargar una copia' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe(`pendia-copia-${toLocalDay(new Date())}.json`)
  const copy = JSON.parse(readFileSync(await file.path(), 'utf8')) as BackupData
  expect(copy.projects.map((project) => project.name)).toEqual(['Landing'])

  await page.getByRole('button', { name: 'Cuenta' }).click()
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click()
  await expect(page.getByLabel('Contraseña')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Contraseña')).toBeVisible()
})

test('a session closed elsewhere brings the login back, without an error notice', async () => {
  const { page } = running
  await signIn(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Hoy' })).toBeVisible()
  await page.context().clearCookies()
  await page.keyboard.press('Alt+2')
  await expect(page.getByLabel('Contraseña')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('without connection the text stays in the field and the page says so', async () => {
  const { page } = running
  await signIn(page)
  const field = page.getByRole('combobox', { name: /Anotá lo que sea/ })
  await field.fill('Llamar a Ana')
  await page.context().setOffline(true)
  await field.press('Enter')
  await expect(page.getByText(/No se guardó: No hay conexión/)).toBeVisible()
  await expect(field).toHaveValue('Llamar a Ana')
  await page.context().setOffline(false)
  await field.press('Enter')
  await expect(page.getByText('Guardado en la bandeja.')).toBeVisible()
})
