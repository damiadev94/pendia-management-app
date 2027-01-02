// Goes back to a copy: one of the 14 daily ones in the database, or a file.
// Usage: npm run restaurar            (lists the daily copies)
//        npm run restaurar -- 2027-01-15 | <copia.json> | <organizador.db>
import { writeFileSync } from 'node:fs'
import { desc, eq } from 'drizzle-orm'
import { parseWithInstants } from '../src/shared/json'
import type { BackupData } from '../src/shared/types'
import { createDatabase, type AppDatabase } from '../src/server/db/client'
import { backups } from '../src/server/db/schema'
import { exportData, replaceData } from '../src/server/services/backup'
import { ask } from './ask'
import { describeData, readDataFile } from './read-data'
import { connectToTurso } from './turso'

async function readDailyCopy(db: AppDatabase, day: string): Promise<BackupData> {
  const copy = await db.select().from(backups).where(eq(backups.day, day)).get()
  if (!copy) throw new Error(`No hay una copia del ${day}.`)
  return parseWithInstants(copy.content) as BackupData
}

async function main(): Promise<void> {
  const client = connectToTurso()
  try {
    const db = createDatabase(client)
    const source = process.argv[2]
    if (!source) {
      const days = await db.select({ day: backups.day }).from(backups).orderBy(desc(backups.day))
      console.log(days.length === 0 ? 'Todavía no hay copias.' : 'Copias guardadas:')
      for (const { day } of days) console.log(`  ${day}`)
      return
    }
    const data = /^\d{4}-\d{2}-\d{2}$/.test(source)
      ? await readDailyCopy(db, source)
      : await readDataFile(source)
    const current = await exportData(db)
    console.log(`Ahora hay ${describeData(current)}. La copia tiene ${describeData(data)}.`)
    if ((await ask('¿Reemplazar lo actual por la copia? (s/N) ')).toLowerCase() !== 's') return

    const safety = `pendia-antes-de-restaurar-${Date.now()}.json`
    writeFileSync(safety, JSON.stringify(current, null, 2))
    await replaceData(db, data)
    await client.execute('DELETE FROM undo_entry')
    console.log(`✓ Restaurado. Lo que había quedó en ${safety}.`)
  } finally {
    client.close()
  }
}

main().catch((error: unknown) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
