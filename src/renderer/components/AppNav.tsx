import { CalendarIcon, LayersIcon, type LucideIcon } from 'lucide-react'
import { AccountMenu } from './AccountMenu'
import { ThemeMenu } from './ThemeMenu'

export type Screen = 'hoy' | 'proyectos'

interface NavItem {
  screen: Screen
  label: string
  shortcut: string
  icon: LucideIcon
}

// Stage 1 shows only these two sections (CLAUDE.md "Interfaz").
const NAV_ITEMS: readonly NavItem[] = [
  { screen: 'hoy', label: 'Hoy', shortcut: 'Alt+1', icon: CalendarIcon },
  { screen: 'proyectos', label: 'Proyectos', shortcut: 'Alt+2', icon: LayersIcon }
]

interface AppNavProps {
  current: Screen
  onNavigate: (screen: Screen) => void
}

/** Fixed 220 px side menu; below 780 px of usable width, a one-line top bar. */
export function AppNav({ current, onNavigate }: AppNavProps): React.JSX.Element {
  return (
    <nav
      aria-label="Secciones"
      className="app-nav flex shrink-0 justify-between gap-2 bg-sidebar px-4 py-2 nav:w-sidebar nav:flex-col nav:px-3 nav:py-4"
    >
      <ul className="flex gap-1 nav:flex-col">
        {NAV_ITEMS.map((item) => {
          const isCurrent = item.screen === current
          return (
            <li key={item.screen}>
              <button
                type="button"
                aria-current={isCurrent ? 'page' : undefined}
                aria-keyshortcuts={item.shortcut}
                onClick={() => onNavigate(item.screen)}
                className={[
                  'flex h-control w-full items-center justify-between gap-6 rounded-[var(--radius)] px-3 text-left',
                  isCurrent
                    ? 'bg-background font-semibold shadow-[var(--shadow-control)]'
                    : 'font-normal hover:bg-background/60'
                ].join(' ')}
              >
                <span className="flex items-center gap-3">
                  <item.icon aria-hidden className="size-4" />
                  {item.label}
                </span>
                <span className="hidden text-secondary text-muted-foreground nav:inline">
                  {item.shortcut}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="flex gap-1 nav:flex-col">
        <ThemeMenu />
        <AccountMenu />
      </div>
    </nav>
  )
}
