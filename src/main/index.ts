import { join } from 'node:path'
import { app, BrowserWindow, dialog, Menu, shell, type WebContents } from 'electron'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { formatShortcut } from '@shared/accelerator'
import type { Theme } from '@shared/domain'
import type { StartupNotice } from '@shared/ipc'
import { toLocalDay } from '@shared/dates'
import { createCapture, type Capture } from './capture'
import { createDailyBackup, describeBackupError, findLatestDailyBackupDay } from './backup'
import { openDatabase, type OpenedDatabase } from './db/client'
import { registerIpc } from './ipc'
import { THEME_ARGUMENT } from '@shared/ipc'
import { getTheme } from './services/settings'
import { titleBarOverlay, windowBackground } from './window-theme'
import { detectSyncedFolder, resolveAppPaths } from './paths'

const WINDOW_SIZE = { width: 1280, height: 820, minWidth: 960, minHeight: 640 }
// Up to 200 % (DESIGN.md §4).
const ZOOM_STEPS = [0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] as const

// E2E tests run the app against a throwaway folder. Must happen before the
// single-instance lock, which is scoped to the userData folder.
const testDataDirectory = process.env['ORGANIZADOR_DATA_DIR']
if (testDataDirectory) app.setPath('userData', testDataDirectory)

let mainWindow: BrowserWindow | null = null
let database: OpenedDatabase | null = null
let capture: Capture | null = null
const PRELOAD_PATH = join(__dirname, '../preload/index.js')

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app
    .whenReady()
    .then(startApp)
    .catch((error: unknown) => {
      const detail = error instanceof Error ? error.message : String(error)
      dialog.showErrorBox(
        'No pude abrir la app',
        `${detail}\n\nTus datos no se tocaron. Cerrá otras ventanas de la app y volvé a intentar.`
      )
      app.quit()
    })
}

async function startApp(): Promise<void> {
  electronApp.setAppUserModelId('com.damian.organizador')
  // No native menu: shortcuts are handled by the renderer and by handleZoomKeys.
  Menu.setApplicationMenu(null)

  const paths = resolveAppPaths()
  const notices: StartupNotice[] = []

  const syncService = detectSyncedFolder(paths.databaseFile)
  if (syncService) {
    notices.push({
      kind: 'warning',
      message: `La base está dentro de una carpeta de ${syncService}. La sincronización puede dañarla: mové la app a una carpeta que no se sincronice.`
    })
  }

  database = await openDatabase({
    filePath: paths.databaseFile,
    migrationsFolder: paths.migrationsFolder,
    backupsDirectory: paths.backupsDirectory,
    now: new Date()
  })

  try {
    await createDailyBackup(database.sqlite, paths.backupsDirectory, toLocalDay(new Date()))
  } catch (error) {
    console.error('Daily backup failed', error)
    notices.push({ kind: 'error', message: describeBackupError(error) })
  }

  const captureWindow = createCapture(database.db, PRELOAD_PATH)
  capture = captureWindow

  registerIpc({
    db: database.db,
    capture: captureWindow,
    onThemeChanged: (theme) => {
      mainWindow?.setTitleBarOverlay(titleBarOverlay(theme))
      mainWindow?.setBackgroundColor(windowBackground(theme))
    },
    getAppInfo: () => ({
      version: app.getVersion(),
      databasePath: paths.databaseFile,
      lastBackupDay: findLatestDailyBackupDay(paths.backupsDirectory),
      notices: [...notices, ...shortcutNotices(captureWindow)]
    })
  })

  app.on('browser-window-created', (_, window) => {
    // F12 opens DevTools in development; Ctrl+R reload is disabled in production.
    optimizer.watchWindowShortcuts(window)
  })

  createMainWindow(getTheme(database.db))
}

// Computed on every read: once a new shortcut works, the notice goes away.
function shortcutNotices(captureWindow: Capture): StartupNotice[] {
  const { accelerator, registered } = captureWindow.getShortcut()
  if (registered) return []
  return [
    {
      kind: 'warning',
      message: `No pude usar ${formatShortcut(accelerator)} para capturar: otro programa lo está usando. Elegí otro atajo.`,
      action: 'change-shortcut'
    }
  ]
}

function createMainWindow(theme: Theme): void {
  mainWindow = new BrowserWindow({
    ...WINDOW_SIZE,
    show: false,
    title: 'Organizador',
    backgroundColor: windowBackground(theme),
    // The page paints the title bar; Windows only draws its three buttons over it.
    titleBarStyle: 'hidden',
    titleBarOverlay: titleBarOverlay(theme),
    webPreferences: {
      additionalArguments: [`${THEME_ARGUMENT}${theme}`],
      preload: PRELOAD_PATH,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
    // The hidden capture window would otherwise keep the app alive with nothing on screen.
    app.quit()
  })

  const { webContents } = mainWindow
  keepLinksInBrowser(webContents)
  webContents.on('before-input-event', (event, input) => {
    if (handleZoomKeys(webContents, input)) event.preventDefault()
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// External links open in the system browser; the window never navigates away from the app.
function keepLinksInBrowser(webContents: WebContents): void {
  webContents.setWindowOpenHandler(({ url }) => {
    openIfWebUrl(url)
    return { action: 'deny' }
  })
  webContents.on('will-navigate', (event, url) => {
    if (url === webContents.getURL()) return
    event.preventDefault()
    openIfWebUrl(url)
  })
}

function openIfWebUrl(url: string): void {
  if (!/^https?:\/\//i.test(url)) return
  shell.openExternal(url).catch((error: unknown) => {
    console.error('Could not open external link', url, error)
  })
}

// Ctrl + / Ctrl - / Ctrl 0. Without a native menu Electron has no zoom shortcuts.
function handleZoomKeys(webContents: WebContents, input: Electron.Input): boolean {
  if (input.type !== 'keyDown' || !input.control || input.alt || input.meta) return false

  const current = webContents.getZoomFactor()
  let next: number | undefined
  if (input.key === '+' || input.key === '=' || input.code === 'NumpadAdd') {
    next = ZOOM_STEPS.find((step) => step > current + 0.001)
  } else if (input.key === '-' || input.code === 'NumpadSubtract') {
    next = [...ZOOM_STEPS].reverse().find((step) => step < current - 0.001)
  } else if (input.key === '0' || input.code === 'Numpad0') {
    next = 1
  } else {
    return false
  }

  if (next !== undefined) webContents.setZoomFactor(next)
  return true
}

app.on('window-all-closed', () => {
  app.quit()
})

app.on('will-quit', () => {
  capture?.destroy()
  capture = null
  database?.sqlite.close()
  database = null
})
