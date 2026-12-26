import { contextBridge, ipcRenderer } from 'electron'
import { THEMES } from '@shared/domain'
import {
  EVENT_CHANNELS,
  IPC_CHANNEL_LIST,
  THEME_ARGUMENT,
  type AppApi,
  type AppEvents,
  type StartupValues
} from '@shared/ipc'

// One concrete function per known channel. ipcRenderer itself is never exposed,
// and the renderer cannot reach any channel that is not in IPC_CHANNEL_LIST.
const api = Object.fromEntries(
  IPC_CHANNEL_LIST.map((channel) => [
    channel,
    (input: unknown) => ipcRenderer.invoke(channel, input)
  ])
) as AppApi

// The listener never sees the IPC event object.
function subscribe(channel: string, listener: () => void): () => void {
  const handler = (): void => listener()
  ipcRenderer.on(channel, handler)
  return () => {
    ipcRenderer.removeListener(channel, handler)
  }
}

// The one event with data: a message string, checked before it reaches the page.
function subscribeToUndo(listener: (message: string) => void): () => void {
  const handler = (_event: unknown, message: unknown): void => {
    if (typeof message === 'string') listener(message)
  }
  ipcRenderer.on(EVENT_CHANNELS.undoOffered, handler)
  return () => {
    ipcRenderer.removeListener(EVENT_CHANNELS.undoOffered, handler)
  }
}

const events: AppEvents = {
  onDataChanged: (listener) => subscribe(EVENT_CHANNELS.dataChanged, listener),
  onCaptureShown: (listener) => subscribe(EVENT_CHANNELS.captureShown, listener),
  onUndoOffered: subscribeToUndo
}

const startupTheme = process.argv
  .find((argument) => argument.startsWith(THEME_ARGUMENT))
  ?.slice(THEME_ARGUMENT.length)
const startup: StartupValues = {
  theme: THEMES.find((theme) => theme === startupTheme) ?? THEMES[0]
}

contextBridge.exposeInMainWorld('api', Object.freeze(api))
contextBridge.exposeInMainWorld('events', Object.freeze(events))
contextBridge.exposeInMainWorld('startup', Object.freeze(startup))
