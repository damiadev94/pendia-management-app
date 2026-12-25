import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import type { TodayTask, TodayView } from '@shared/types'
import { callApi } from '../lib/api'

export function useTodayView(day: string): UseQueryResult<TodayView> {
  return useQuery({ queryKey: ['today', day], queryFn: () => callApi('today:get', { day }) })
}

export function useTodayCandidates(day: string, enabled: boolean): UseQueryResult<TodayTask[]> {
  return useQuery({
    queryKey: ['today', day, 'candidates'],
    queryFn: () => callApi('today:candidates', { day }),
    enabled
  })
}
