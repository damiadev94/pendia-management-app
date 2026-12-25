export type Route =
  | { screen: 'hoy' }
  | { screen: 'proyectos'; focusProjectId?: number }
  | { screen: 'proyecto'; projectId: number; focusAddTask?: boolean }

export type Navigate = (route: Route) => void
