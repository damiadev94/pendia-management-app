import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNEL_LIST, type AppApi } from '@shared/ipc'

// One concrete function per known channel. ipcRenderer itself is never exposed,
// and the renderer cannot reach any channel that is not in IPC_CHANNEL_LIST.
const api = Object.fromEntries(
  IPC_CHANNEL_LIST.map((channel) => [
    channel,
    (input: unknown) => ipcRenderer.invoke(channel, input)
  ])
) as AppApi

contextBridge.exposeInMainWorld('api', Object.freeze(api))
