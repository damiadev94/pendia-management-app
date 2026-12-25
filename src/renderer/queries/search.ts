import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query'
import type { SearchResults } from '@shared/types'
import { callApi } from '../lib/api'

export function useSearch(query: string): UseQueryResult<SearchResults> {
  return useQuery({
    queryKey: ['search', query.trim()],
    queryFn: () => callApi('search', { query: query.trim() }),
    enabled: query.trim().length > 0,
    // Keeps the previous list while typing instead of flashing an empty one.
    placeholderData: keepPreviousData
  })
}
