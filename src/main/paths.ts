import { join } from 'node:path'
import { app } from 'electron'

export interface AppPaths {
  dataDirectory: string
  databaseFile: string
  backupsDirectory: string
  migrationsFolder: string
}

/**
 * Portable .exe: `datos/` next to the executable (PORTABLE_EXECUTABLE_DIR is set by
 * electron-builder's portable launcher). Development: Electron's userData folder.
 */
export function resolveAppPaths(): AppPaths {
  const portableDirectory = process.env['PORTABLE_EXECUTABLE_DIR']
  const dataDirectory = portableDirectory
    ? join(portableDirectory, 'datos')
    : app.getPath('userData')

  // Migrations ship as extraResources in the packaged app (see electron-builder.yml).
  const migrationsFolder = app.isPackaged
    ? join(process.resourcesPath, 'migrations')
    : join(app.getAppPath(), 'src', 'main', 'db', 'migrations')

  return {
    dataDirectory,
    databaseFile: join(dataDirectory, 'organizador.db'),
    backupsDirectory: join(dataDirectory, 'copias'),
    migrationsFolder
  }
}

const SYNCED_FOLDERS: ReadonlyArray<{ marker: RegExp; name: string }> = [
  { marker: /[\\/]onedrive[^\\/]*[\\/]/i, name: 'OneDrive' },
  { marker: /[\\/]dropbox[\\/]/i, name: 'Dropbox' },
  { marker: /[\\/](google drive|googledrive|mi unidad|my drive)[\\/]/i, name: 'Google Drive' }
]

/** Name of the sync service whose folder contains this path, or null. */
export function detectSyncedFolder(filePath: string): string | null {
  return SYNCED_FOLDERS.find(({ marker }) => marker.test(filePath))?.name ?? null
}
