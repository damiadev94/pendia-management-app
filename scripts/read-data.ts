import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createClient } from '@libsql/client'
import { parseWithInstants } from '../src/shared/json'
import type { BackupData } from '../src/shared/types'
import { createDatabase } from '../src/server/db/client'
import { exportData } from '../src/server/services/backup'

/**
 * Reads the data from the .exe's database (organizador.db or one of datos/copias) or from a
 * copy downloaded from the page (.json). The file itself is never changed.
 */
export async function readDataFile(path: string): Promise<BackupData> {
  const file = resolve(path)
  if (!existsSync(file)) throw new Error(`No encontré ${file}`)

  if (file.endsWith('.json')) {
    const data = parseWithInstants(readFileSync(file, 'utf8')) as Partial<BackupData>
    if (data.version !== 1 || !data.projects || !data.tasks || !data.inbox || !data.settings) {
      throw new Error('Ese archivo no es una copia de Pendia.')
    }
    return data as BackupData
  }

  // These three characters mean something else in a URL.
  const escaped = file.replace(/[%?#]/g, encodeURIComponent)
  const client = createClient({ url: `file:${escaped}` })
  try {
    return await exportData(createDatabase(client))
  } catch (error) {
    throw new Error(
      'No pude leer esa base. Tiene que ser de la versión 1.3.0: abrila una vez con ese .exe, cerralo y volvé a intentar.',
      { cause: error }
    )
  } finally {
    client.close()
  }
}

export function describeData(data: BackupData): string {
  return `${data.projects.length} proyectos, ${data.tasks.length} tareas y ${data.inbox.length} anotaciones`
}
