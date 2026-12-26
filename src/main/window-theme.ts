import type { Theme } from '@shared/domain'

// What the window itself needs before the page paints: the color behind it (seen while it
// opens or resizes) and the color of the minimize, maximize and close symbols.
// The rest of each style lives in renderer/styles/tokens.css.
export const TITLE_BAR_HEIGHT = 40

const WINDOW_THEME: Record<Theme, { background: string; symbols: string }> = {
  vivo: { background: '#F4F5F8', symbols: '#14151A' },
  suave: { background: '#E6F1FB', symbols: '#17212B' },
  clasico: { background: '#FFFFFF', symbols: '#15181E' }
}

export function windowBackground(theme: Theme): string {
  return WINDOW_THEME[theme].background
}

/** Transparent, so the page's own background reaches the top edge. */
export function titleBarOverlay(theme: Theme): Electron.TitleBarOverlay {
  return {
    color: '#00000000',
    symbolColor: WINDOW_THEME[theme].symbols,
    height: TITLE_BAR_HEIGHT
  }
}
