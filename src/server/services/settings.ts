import { eq } from 'drizzle-orm'
import { THEMES, type Theme } from '@shared/domain'
import type { AppDatabase } from '../db/client'
import { settings } from '../db/schema'

// The settings row (id 1) is created by migrateDatabase.

export async function getTheme(db: AppDatabase): Promise<Theme> {
  const row = await db
    .select({ theme: settings.theme })
    .from(settings)
    .where(eq(settings.id, 1))
    .get()
  // An unknown value (written by a newer version) must not keep the app from opening.
  return THEMES.find((theme) => theme === row?.theme) ?? THEMES[0]
}

export async function saveTheme(db: AppDatabase, theme: Theme): Promise<void> {
  await db.update(settings).set({ theme }).where(eq(settings.id, 1)).run()
}
