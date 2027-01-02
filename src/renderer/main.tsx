import './styles/app.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppError } from '@shared/errors'
import { Root } from './Root'
import { onUndoOffered } from './lib/api'
import { showErrorNotice } from './lib/error-notices'
import { applyTheme, lastTheme } from './lib/theme'
import { offerUndo, onUndone } from './lib/undo'

applyTheme(lastTheme())

/** A lost session is not a notice: the login screen takes over. */
function notify(error: Error): void {
  if (error instanceof AppError && error.code === 'SIGNED_OUT') return
  showErrorNotice(error.message)
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: notify }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (mutation.meta?.['inlineError'] === true) return
      notify(error)
    }
  }),
  defaultOptions: {
    queries: {
      retry: false,
      networkMode: 'always',
      // Coming back to the page shows what changed meanwhile on another device.
      refetchOnWindowFocus: 'always',
      staleTime: Infinity
    },
    // Without connection fail at once: a paused write would look saved and be lost on reload.
    mutations: { retry: false, networkMode: 'always' }
  }
})

onUndoOffered(offerUndo)
onUndone(() => {
  void queryClient.invalidateQueries()
})

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Missing #root element in index.html')
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Root />
    </QueryClientProvider>
  </StrictMode>
)
