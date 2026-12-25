import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import type { AppInfo } from '@shared/ipc'
import { callApi } from '../lib/api'

export function useAppInfo(): UseQueryResult<AppInfo> {
  return useQuery({ queryKey: ['app-info'], queryFn: () => callApi('app:info', {}) })
}
