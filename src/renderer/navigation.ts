export type Route =
  | { screen: 'hoy' }
  | { screen: 'proyectos'; focusProjectId?: number }
  | { screen: 'proyecto'; projectId: number; focusAddTask?: boolean; focusTaskId?: number }

export type Navigate = (route: Route) => void
