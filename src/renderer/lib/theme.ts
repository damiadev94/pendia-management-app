import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Theme } from '@shared/domain'
import { callApi } from './api'

/** Styles are selected by <html data-theme>; see styles/tokens.css. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset['theme'] = theme
}

/** The saved style. Keeps the page in step when it changes here or in another window. */
export function useTheme(): Theme {
  const { data } = useQuery({
    queryKey: ['theme'],
    queryFn: () => callApi('theme:get', {}),
    // main.tsx painted the first frame with it. It is the style the window opened with, so
    // still ask: it may have changed since (staleTime Infinity would never ask).
    initialData: { theme: window.startup.theme },
    staleTime: 0
  })
  useEffect(() => applyTheme(data.theme), [data.theme])
  return data.theme
}
