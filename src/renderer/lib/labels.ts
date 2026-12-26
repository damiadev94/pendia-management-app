import type { ProjectStatus, ProjectType, Theme } from '@shared/domain'

export const PROJECT_TYPE_LABEL: Record<ProjectType, string> = {
  trabajo: 'Trabajo',
  propio: 'Propio',
  estudio: 'Estudio'
}

// Tailwind needs the full class names in the source to generate them.
export const PROJECT_TYPE_SWATCH: Record<ProjectType, string> = {
  trabajo: 'bg-trabajo',
  propio: 'bg-propio',
  estudio: 'bg-estudio'
}

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  activo: 'Activo',
  pausado: 'Pausado',
  terminado: 'Terminado'
}

export const PROJECT_STATUS_FILTER_LABEL: Record<ProjectStatus, string> = {
  activo: 'Activos',
  pausado: 'Pausados',
  terminado: 'Terminados'
}

export const THEME_LABEL: Record<Theme, string> = {
  vivo: 'Vivo',
  suave: 'Suave',
  clasico: 'Clásico'
}
