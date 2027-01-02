import { useCallback, useEffect, useState } from 'react'

export type Route =
  | { screen: 'hoy' }
  | { screen: 'proyectos'; focusProjectId?: number }
  | { screen: 'proyecto'; projectId: number; focusAddTask?: boolean; focusTaskId?: number }

export type Navigate = (route: Route) => void

function pathOf(route: Route): string {
  if (route.screen === 'hoy') return '/'
  return route.screen === 'proyectos' ? '/proyectos' : `/proyectos/${route.projectId}`
}

function routeOf(path: string): Route {
  const project = /^\/proyectos\/(\d+)\/?$/.exec(path)
  if (project) return { screen: 'proyecto', projectId: Number(project[1]) }
  return /^\/proyectos\/?$/.test(path) ? { screen: 'proyectos' } : { screen: 'hoy' }
}

/**
 * The current screen, kept in the address: the browser's (and the phone's) back button goes
 * to the previous screen, and reloading stays where it was.
 */
export function useRoute(): [Route, Navigate] {
  const [route, setRoute] = useState<Route>(() => routeOf(window.location.pathname))

  useEffect(() => {
    const handlePopState = (): void => setRoute(routeOf(window.location.pathname))
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const navigate = useCallback((next: Route): void => {
    const path = pathOf(next)
    if (path !== window.location.pathname) window.history.pushState(null, '', path)
    setRoute(next)
  }, [])

  return [route, navigate]
}
