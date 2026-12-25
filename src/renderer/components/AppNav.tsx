export type Screen = 'hoy' | 'proyectos'

interface NavItem {
  screen: Screen
  label: string
  shortcut: string
}

// Stage 1 shows only these two sections (CLAUDE.md "Interfaz").
const NAV_ITEMS: readonly NavItem[] = [
  { screen: 'hoy', label: 'Hoy', shortcut: 'Ctrl+1' },
  { screen: 'proyectos', label: 'Proyectos', shortcut: 'Ctrl+2' }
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
      className="shrink-0 border-b border-border bg-sidebar px-4 py-2 nav:h-full nav:w-sidebar nav:border-r nav:border-b-0 nav:px-3 nav:py-6"
    >
      <ul className="flex gap-1 nav:flex-col">
        {NAV_ITEMS.map((item) => {
          const isCurrent = item.screen === current
          return (
            <li key={item.screen}>
              <button
                type="button"
                aria-current={isCurrent ? 'page' : undefined}
                aria-keyshortcuts={item.shortcut.replace('Ctrl', 'Control')}
                onClick={() => onNavigate(item.screen)}
                className={[
                  'flex h-control w-full items-center justify-between gap-6 rounded-[var(--radius)] px-3 text-left',
                  isCurrent ? 'bg-background font-semibold' : 'font-normal hover:bg-background/60'
                ].join(' ')}
              >
                <span>{item.label}</span>
                <span className="hidden text-secondary text-muted-foreground nav:inline">
                  {item.shortcut}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
