import { join } from 'node:path'
import { BrowserWindow, globalShortcut, screen } from 'electron'
import { is } from '@electron-toolkit/utils'
import { formatShortcut, validateShortcut } from '@shared/accelerator'
import { EVENT_CHANNELS, THEME_ARGUMENT } from '@shared/ipc'
import type { ShortcutStatus } from '@shared/types'
import type { AppDatabase } from './db/client'
import type { CaptureControls } from './ipc'
import { DomainError } from './services/errors'
import { getCaptureShortcut, getTheme, saveCaptureShortcut } from './services/settings'

// The capture window: small, frameless, created hidden at startup so the global
// shortcut shows it instantly. Esc hides it and keeps the text; Enter saves (R6).

const WIDTH = 640
const MIN_HEIGHT = 80
const MAX_HEIGHT = 480

export interface Capture extends CaptureControls {
  destroy: () => void
}

export function createCapture(db: AppDatabase, preloadPath: string): Capture {
  const window = new BrowserWindow({
    width: WIDTH,
    height: 140,
    useContentSize: true,
    show: false,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    title: 'Captura',
    backgroundColor: '#FFFFFF',
    webPreferences: {
      additionalArguments: [`${THEME_ARGUMENT}${getTheme(db)}`],
      preload: preloadPath,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })
  // Clicking elsewhere puts it away, like Esc: the text stays for next time.
  window.on('blur', () => window.hide())
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/capture.html`)
  } else {
    void window.loadFile(join(__dirname, '../renderer/capture.html'))
  }

  let accelerator = getCaptureShortcut(db)
  let registered = register(accelerator)

  function toggle(): void {
    if (window.isVisible()) {
      window.hide()
      return
    }
    // On the screen where the person is working, a quarter of the way down.
    const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
    const [, height = MIN_HEIGHT] = window.getSize()
    window.setPosition(
      Math.round(area.x + (area.width - WIDTH) / 2),
      Math.round(area.y + Math.max(0, area.height / 4 - height / 2))
    )
    window.show()
    window.focus()
    window.webContents.send(EVENT_CHANNELS.captureShown)
  }

  function register(next: string): boolean {
    try {
      return globalShortcut.register(next, toggle)
    } catch (error) {
      // Electron throws only for malformed accelerators, which validateShortcut rules out.
      console.error('Could not register shortcut', next, error)
      return false
    }
  }

  function status(): ShortcutStatus {
    return { accelerator, registered }
  }

  return {
    getShortcut: status,
    setShortcut(next) {
      const problem = validateShortcut(next)
      if (problem) throw new DomainError('SHORTCUT_INVALID', problem)
      if (next === accelerator && registered) return status()

      if (next !== accelerator || !registered) {
        // Register the new one first: if it fails, the old one keeps working.
        if (!register(next)) {
          throw new DomainError(
            'SHORTCUT_TAKEN',
            `Otro programa ya usa ${formatShortcut(next)}. Probá otra combinación.`
          )
        }
        if (registered && next !== accelerator) globalShortcut.unregister(accelerator)
      }
      saveCaptureShortcut(db, next)
      accelerator = next
      registered = true
      return status()
    },
    hide() {
      if (window.isVisible()) window.hide()
    },
    resize(height) {
      const clamped = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.ceil(height)))
      // Windows ignores size changes on a non-resizable window: allow it just for this.
      window.setResizable(true)
      window.setContentSize(WIDTH, clamped)
      window.setResizable(false)
    },
    destroy() {
      globalShortcut.unregisterAll()
      if (!window.isDestroyed()) window.destroy()
    }
  }
}
