import type { AppApi, AppEvents } from '../shared/ipc'

declare global {
  interface Window {
    api: AppApi
    events: AppEvents
  }
}
