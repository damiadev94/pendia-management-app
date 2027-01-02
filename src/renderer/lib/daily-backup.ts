import { useEffect } from 'react'
import { AppError } from '@shared/errors'
import { callApi } from './api'
import { showErrorNotice } from './error-notices'
import { useToday } from './today'

/** Asks for the day's copy when the app opens, and again if it stays open past midnight. */
export function useDailyBackup(): void {
  const day = useToday()
  useEffect(() => {
    callApi('backup:daily', { day }).catch((error: unknown) => {
      // Signed out or offline: the screen already says so, and the next opening tries again.
      if (error instanceof AppError && ['SIGNED_OUT', 'OFFLINE'].includes(error.code)) return
      showErrorNotice('No se pudo guardar la copia de hoy. Tus datos siguen bien.')
    })
  }, [day])
}

/** Saves all the data as a file on this device. */
export async function downloadCopy(day: string): Promise<void> {
  const data = await callApi('backup:export', {})
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  )
  const link = document.createElement('a')
  link.href = url
  link.download = `pendia-copia-${day}.json`
  link.click()
  URL.revokeObjectURL(url)
}
