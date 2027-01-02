import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import type { InboxRecord } from '@shared/types'
import { callApi } from '../lib/api'

export function useInbox(): UseQueryResult<InboxRecord[]> {
  return useQuery({ queryKey: ['inbox'], queryFn: () => callApi('inbox:list', {}) })
}
