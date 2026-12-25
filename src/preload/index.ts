import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS, type AppApi, type AppInfo } from '@shared/api'

// Exposes concrete functions only. ipcRenderer itself is never exposed.
const api: AppApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC_CHANNELS.appInfo) as Promise<AppInfo>
}

contextBridge.exposeInMainWorld('api', api)
