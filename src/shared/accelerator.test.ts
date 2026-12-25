import { describe, expect, it } from 'vitest'
import {
  acceleratorFromKeyPress,
  formatShortcut,
  validateShortcut,
  type KeyPress
} from './accelerator'

const press = (
  code: string,
  mods: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}
): KeyPress => ({
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  code,
  ...mods
})

describe('acceleratorFromKeyPress', () => {
  it('builds Electron accelerators from layout-independent codes', () => {
    expect(acceleratorFromKeyPress(press('Space', { ctrlKey: true, altKey: true }))).toBe(
      'Control+Alt+Space'
    )
    expect(acceleratorFromKeyPress(press('KeyK', { ctrlKey: true, shiftKey: true }))).toBe(
      'Control+Shift+K'
    )
    expect(acceleratorFromKeyPress(press('F8'))).toBe('F8')
  })

  it('returns null for modifiers alone or unsupported keys', () => {
    expect(acceleratorFromKeyPress(press('ControlLeft', { ctrlKey: true }))).toBeNull()
    expect(acceleratorFromKeyPress(press('Semicolon', { ctrlKey: true }))).toBeNull()
  })
})

describe('validateShortcut', () => {
  it('rejects Ctrl+Space (VS Code) and keys without Ctrl or Alt', () => {
    expect(validateShortcut('Control+Space')).toMatch(/VS Code/)
    expect(validateShortcut('Shift+K')).toMatch(/Ctrl o Alt/)
    expect(validateShortcut('K')).not.toBeNull()
    expect(validateShortcut('Control+Alt+Ñ')).toMatch(/No reconozco/)
    expect(validateShortcut('CommandOrControl+Alt+K')).toMatch(/No reconozco/)
  })

  it('accepts the default and function keys', () => {
    expect(validateShortcut('Control+Alt+Space')).toBeNull()
    expect(validateShortcut('F8')).toBeNull()
  })
})

describe('formatShortcut', () => {
  it('shows Spanish names', () => {
    expect(formatShortcut('Control+Alt+Space')).toBe('Ctrl+Alt+Espacio')
    expect(formatShortcut('Control+Shift+K')).toBe('Ctrl+Mayús+K')
  })
})
