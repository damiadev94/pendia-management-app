import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { THEMES, type Theme } from '@shared/domain'
import { callApi } from './api'

const STORAGE_KEY = 'pendia:estilo'

/** Styles are selected by <html data-theme>; see styles/tokens.css. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset['theme'] = theme
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Without storage the next visit starts with the default style for an instant.
  }
}

/** The style this browser used last: known before the server answers, to paint without a flash. */
export function lastTheme(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return THEMES.find((theme) => theme === stored) ?? THEMES[0]
  } catch {
    return THEMES[0]
  }
}

/** The saved style. Keeps the page in step when it changes here or on another device. */
export function useTheme(): Theme {
  const { data } = useQuery({
    queryKey: ['theme'],
    queryFn: () => callApi('theme:get', {}),
    placeholderData: { theme: lastTheme() }
  })
  const theme = data?.theme ?? lastTheme()
  useEffect(() => applyTheme(theme), [theme])
  return theme
}
