import { eq } from 'drizzle-orm'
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
