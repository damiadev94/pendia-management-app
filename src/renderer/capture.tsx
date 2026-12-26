import './styles/app.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CaptureWindow } from './components/capture/CaptureWindow'
import { applyTheme } from './lib/theme'

applyTheme(window.startup.theme)

// The capture window shows its own errors next to the field: no global notices here.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false, staleTime: Infinity },
    mutations: { retry: false }
  }
})

window.events.onDataChanged(() => {
  void queryClient.invalidateQueries()
})

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Missing #root element in capture.html')
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <CaptureWindow />
    </QueryClientProvider>
  </StrictMode>
)
