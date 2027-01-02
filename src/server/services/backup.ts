import { asc, desc, eq, notInArray } from 'drizzle-orm'
import type { BackupData } from '@shared/types'
import type { AppDatabase } from '../db/client'
import { backups, inbox, projects, settings, tasks } from '../db/schema'

// Copies of the person's data. The login tables are never part of them.

const KEPT_DAYS = 14

export async function exportData(db: AppDatabase): Promise<BackupData> {
  const [projectRows, taskRows, inboxRows, settingsRow] = await Promise.all([
    db.select().from(projects).orderBy(asc(projects.id)).all(),
    db.select().from(tasks).orderBy(asc(tasks.id)).all(),
    db.select().from(inbox).orderBy(asc(inbox.id)).all(),
    db
      .select({
        dailyCapacityMinutes: settings.dailyCapacityMinutes,
        captureShortcut: settings.captureShortcut,
        theme: settings.theme
      })
      .from(settings)
      .get()
  ])
  if (!settingsRow) throw new Error('Missing settings row: migrateDatabase should have created it')
  return {
    version: 1,
    projects: projectRows,
    tasks: taskRows,
    inbox: inboxRows,
    settings: settingsRow
  }
}

/** The app asks for it when it opens: one copy per day, from before that day's changes. */
export async function saveDailyBackup(db: AppDatabase, day: string): Promise<void> {
  const existing = await db
    .select({ day: backups.day })
    .from(backups)
    .where(eq(backups.day, day))
    .get()
  if (existing) return

  const content = JSON.stringify(await exportData(db))
  await db.insert(backups).values({ day, content }).onConflictDoNothing().run()
  const kept = db
    .select({ day: backups.day })
    .from(backups)
    .orderBy(desc(backups.day))
    .limit(KEPT_DAYS)
  await db.delete(backups).where(notInArray(backups.day, kept)).run()
}

/**
 * Replaces all projects, tasks, notes and settings with the given ones, ids included.
 * For the import and for going back to a copy; the page never calls it.
 */
export async function replaceData(db: AppDatabase, data: BackupData): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(inbox).run()
    await tx.delete(tasks).run()
    await tx.delete(projects).run()

    for (const rows of chunks(data.projects)) await tx.insert(projects).values(rows).run()
    // Estadios before their subtasks: parent_id is checked on every insert.
    for (const rows of chunks(data.tasks.filter((task) => task.parentId === null))) {
      await tx.insert(tasks).values(rows).run()
    }
    for (const rows of chunks(data.tasks.filter((task) => task.parentId !== null))) {
      await tx.insert(tasks).values(rows).run()
    }
    for (const rows of chunks(data.inbox)) await tx.insert(inbox).values(rows).run()
    await tx.update(settings).set(data.settings).where(eq(settings.id, 1)).run()
  })
}

// SQLite limits the values per statement.
function chunks<T>(rows: T[], size = 200): T[][] {
  const result: T[][] = []
  for (let start = 0; start < rows.length; start += size) {
    result.push(rows.slice(start, start + size))
  }
  return result
}
