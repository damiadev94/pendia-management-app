// Contract between renderer and main. The preload implements AppApi; ipc.ts handles the channels.

export const IPC_CHANNELS = {
  appInfo: 'app:info'
} as const

export interface StartupNotice {
  kind: 'error' | 'warning'
  message: string
}

export interface AppInfo {
  version: string
  databasePath: string
  /** Day (YYYY-MM-DD) of the newest daily backup, or null if there is none yet. */
  lastBackupDay: string | null
  /** Problems found while opening that the person must see and act on. */
  notices: StartupNotice[]
}

export interface AppApi {
  getAppInfo: () => Promise<AppInfo>
}
