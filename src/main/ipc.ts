import { ipcMain } from 'electron'
import { IPC_CHANNELS, type AppInfo } from '@shared/api'

// Every channel validates its input with Zod before calling a service.
// app:info takes no input, so there is nothing to validate yet.

export interface IpcHandlers {
  getAppInfo: () => AppInfo
}

export function registerIpc(handlers: IpcHandlers): void {
  ipcMain.handle(IPC_CHANNELS.appInfo, () => handlers.getAppInfo())
}
