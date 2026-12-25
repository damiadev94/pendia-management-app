import { useEffect, useState } from 'react'
import { AppNav, type Screen } from './components/AppNav'
import { StartupNotices } from './components/StartupNotices'
import { HoyScreen } from './screens/HoyScreen'
import { ProyectosScreen } from './screens/ProyectosScreen'

const SCREEN_SHORTCUTS: Record<string, Screen> = { '1': 'hoy', '2': 'proyectos' }

export function App(): React.JSX.Element {
  const [screen, setScreen] = useState<Screen>('hoy')

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return
      const target = SCREEN_SHORTCUTS[event.key]
      if (!target) return
      event.preventDefault()
      setScreen(target)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <div className="flex h-full flex-col nav:flex-row">
      <AppNav current={screen} onNavigate={setScreen} />
      <main className="min-w-0 flex-1 overflow-y-auto p-6 nav:p-10">
        <StartupNotices />
        {screen === 'hoy' ? <HoyScreen /> : <ProyectosScreen />}
      </main>
    </div>
  )
}
