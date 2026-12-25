import { useQuery } from '@tanstack/react-query'
import type { AppInfo } from '@shared/api'

export function useAppInfo(): ReturnType<typeof useQuery<AppInfo>> {
  return useQuery({ queryKey: ['app-info'], queryFn: () => window.api.getAppInfo() })
}
