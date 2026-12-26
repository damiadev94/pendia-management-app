import { eq } from 'drizzle-orm'
import { THEMES, type Theme } from '@shared/domain'
import type { AppDatabase } from '../db/client'
import { settings } from '../db/schema'

// The settings row (id 1) is created when the database opens.

export function getCaptureShortcut(db: AppDatabase): string {
  const row = db
    .select({ captureShortcut: settings.captureShortcut })
    .from(settings)
    .where(eq(settings.id, 1))
    .get()
  if (!row) throw new Error('Missing settings row: openDatabase should have created it')
  return row.captureShortcut
}

export function saveCaptureShortcut(db: AppDatabase, accelerator: string): void {
  db.update(settings).set({ captureShortcut: accelerator }).where(eq(settings.id, 1)).run()
}

export function getTheme(db: AppDatabase): Theme {
  const row = db.select({ theme: settings.theme }).from(settings).where(eq(settings.id, 1)).get()
  // An unknown value (written by a newer version) must not keep the app from opening.
  return THEMES.find((theme) => theme === row?.theme) ?? THEMES[0]
}

export function saveTheme(db: AppDatabase, theme: Theme): void {
  db.update(settings).set({ theme }).where(eq(settings.id, 1)).run()
}
