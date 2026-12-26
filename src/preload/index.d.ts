import type { AppApi, AppEvents, StartupValues } from '../shared/ipc'

declare global {
  interface Window {
    api: AppApi
    events: AppEvents
    startup: StartupValues
  }
}
