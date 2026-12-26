import './styles/app.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App } from './App'
import { showErrorNotice } from './lib/error-notices'
import { applyTheme } from './lib/theme'
import { offerUndo, onUndone } from './lib/undo'

applyTheme(window.startup.theme)

// Local database: no retries or refetch-on-focus; errors surface at once as fixed notices.
const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => showErrorNotice(error.message)
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (mutation.meta?.['inlineError'] === true) return
      showErrorNotice(error.message)
    }
  }),
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false, staleTime: Infinity },
    mutations: { retry: false }
  }
})

// The capture window (or any other) changed data: refetch everything, it is local.
window.events.onDataChanged(() => {
  void queryClient.invalidateQueries()
})

window.events.onUndoOffered(offerUndo)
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
      <App />
    </QueryClientProvider>
  </StrictMode>
)
