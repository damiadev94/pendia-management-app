import { useEffect, useState } from 'react'
import { AppNav, type Screen } from './components/AppNav'
import { Notices } from './components/Notices'
import { SearchDialog } from './components/SearchDialog'
import { UndoNotice } from './components/UndoNotice'
import { isEditableTarget, requestUndo } from './lib/undo'
import { useDailyBackup } from './lib/daily-backup'
import { useRoute } from './navigation'
import { HoyScreen } from './screens/HoyScreen'
import { ProjectScreen } from './screens/ProjectScreen'
import { ProyectosScreen } from './screens/ProyectosScreen'

const SCREEN_SHORTCUTS: Record<string, Screen> = { Digit1: 'hoy', Digit2: 'proyectos' }

export function App(): React.JSX.Element {
  const [route, setRoute] = useRoute()
  const [searchOpen, setSearchOpen] = useState(false)
  useDailyBackup()

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.shiftKey || event.metaKey) return
      // Alt+1 and Alt+2: browsers keep Ctrl+1 and Ctrl+2 to change tabs.
      const target = event.altKey && !event.ctrlKey ? SCREEN_SHORTCUTS[event.code] : undefined
      if (target) {
        event.preventDefault()
        setRoute({ screen: target })
        return
      }
      if (!event.ctrlKey || event.altKey) return
      if (event.code === 'KeyK') {
        event.preventDefault()
        setSearchOpen(true)
        return
      }
      // Inside a field, Ctrl+Z undoes typing, as everywhere else.
      if (event.code === 'KeyZ') {
        if (isEditableTarget(event.target)) return
        event.preventDefault()
        requestUndo()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [setRoute])

  const currentSection: Screen = route.screen === 'hoy' ? 'hoy' : 'proyectos'

  return (
    <div className="canvas flex h-full flex-col">
      <div className="flex min-h-0 flex-1 flex-col nav:flex-row">
        <AppNav current={currentSection} onNavigate={(screen) => setRoute({ screen })} />
        <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 nav:px-10 nav:pt-6 nav:pb-10">
          <Notices />
          {route.screen === 'hoy' && <HoyScreen onNavigate={setRoute} />}
          {route.screen === 'proyectos' && (
            <ProyectosScreen focusProjectId={route.focusProjectId} onNavigate={setRoute} />
          )}
          {route.screen === 'proyecto' && (
            <ProjectScreen
              key={route.projectId}
              projectId={route.projectId}
              focusAddTask={route.focusAddTask ?? false}
              focusTaskId={route.focusTaskId}
              onNavigate={setRoute}
            />
          )}
        </main>
      </div>
      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} onNavigate={setRoute} />
      <UndoNotice />
    </div>
  )
}
