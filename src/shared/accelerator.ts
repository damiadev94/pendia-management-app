// Global shortcut helpers. Electron accelerators look like "Control+Alt+Space".

export const DEFAULT_CAPTURE_SHORTCUT = 'Control+Alt+Space'

const FORBIDDEN = new Map([
  ['Control+Space', 'Ctrl+Espacio pisa el autocompletado de VS Code. Elegí otro.']
])

const KEY_NAMES: Record<string, string> = { Space: 'Espacio' }
const MODIFIER_NAMES: Record<string, string> = { Control: 'Ctrl', Alt: 'Alt', Shift: 'Mayús' }

export interface KeyPress {
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
  /** KeyboardEvent.code: layout independent ("KeyK", "Digit1", "Space", "F5"). */
  code: string
}

/** Builds an accelerator from a key press, or null if it is only modifiers or an unsupported key. */
export function acceleratorFromKeyPress(press: KeyPress): string | null {
  const key = keyFromCode(press.code)
  if (!key) return null
  const modifiers = [
    press.ctrlKey ? 'Control' : null,
    press.altKey ? 'Alt' : null,
    press.shiftKey ? 'Shift' : null
  ].filter((modifier): modifier is string => modifier !== null)
  return [...modifiers, key].join('+')
}

// What acceleratorFromKeyPress can produce; anything else is refused before reaching Electron.
const ACCELERATOR_FORMAT = /^(Control\+)?(Alt\+)?(Shift\+)?([A-Z0-9]|F([1-9]|1[0-2])|Space)$/

/** Null when usable; otherwise why not, in Spanish. */
export function validateShortcut(accelerator: string): string | null {
  if (!ACCELERATOR_FORMAT.test(accelerator)) {
    return 'No reconozco esa combinación. Usá Ctrl o Alt con una letra, un número o Espacio.'
  }
  const forbidden = FORBIDDEN.get(accelerator)
  if (forbidden) return forbidden
  const parts = accelerator.split('+')
  const key = parts.at(-1) ?? ''
  const hasMainModifier = parts.includes('Control') || parts.includes('Alt')
  if (!/^F\d{1,2}$/.test(key) && !hasMainModifier) {
    return 'Usá Ctrl o Alt junto con otra tecla, para no pisar lo que escribís en otros programas.'
  }
  return null
}

/** "Control+Alt+Space" → "Ctrl+Alt+Espacio". */
export function formatShortcut(accelerator: string): string {
  return accelerator
    .split('+')
    .map((part) => MODIFIER_NAMES[part] ?? KEY_NAMES[part] ?? part)
    .join('+')
}

function keyFromCode(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit\d$/.test(code)) return code.slice(5)
  if (/^F([1-9]|1[0-2])$/.test(code)) return code
  if (code === 'Space') return 'Space'
  return null
}
