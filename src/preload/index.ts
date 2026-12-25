import { contextBridge, ipcRenderer } from 'electron'
import { EVENT_CHANNELS, IPC_CHANNEL_LIST, type AppApi, type AppEvents } from '@shared/ipc'

// One concrete function per known channel. ipcRenderer itself is never exposed,
// and the renderer cannot reach any channel that is not in IPC_CHANNEL_LIST.
const api = Object.fromEntries(
  IPC_CHANNEL_LIST.map((channel) => [
    channel,
    (input: unknown) => ipcRenderer.invoke(channel, input)
  ])
) as AppApi

// Events carry no data: the listener never sees the IPC event object.
function subscribe(channel: string, listener: () => void): () => void {
  const handler = (): void => listener()
  ipcRenderer.on(channel, handler)
  return () => {
    ipcRenderer.removeListener(channel, handler)
  }
}

const events: AppEvents = {
  onDataChanged: (listener) => subscribe(EVENT_CHANNELS.dataChanged, listener),
  onCaptureShown: (listener) => subscribe(EVENT_CHANNELS.captureShown, listener)
}

contextBridge.exposeInMainWorld('api', Object.freeze(api))
contextBridge.exposeInMainWorld('events', Object.freeze(events))
