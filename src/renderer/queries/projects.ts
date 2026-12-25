import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult
} from '@tanstack/react-query'
import type { ProjectStatus } from '@shared/domain'
import type { IpcChannel, IpcInput, IpcOutput } from '@shared/ipc'
import type { ProjectCounts, ProjectDetail, ProjectSummary } from '@shared/types'
import { callApi } from '../lib/api'

// Every write invalidates all project data: the database is local, refetching is instant,
// and it keeps the next action (R3) and the counts always computed by main.
const PROJECTS_KEY = ['projects'] as const

export const projectKeys = {
  list: (status: ProjectStatus) => [...PROJECTS_KEY, 'list', status] as const,
  counts: () => [...PROJECTS_KEY, 'counts'] as const,
  detail: (projectId: number) => [...PROJECTS_KEY, 'detail', projectId] as const
}

export function useProjects(status: ProjectStatus): UseQueryResult<ProjectSummary[]> {
  return useQuery({
    queryKey: projectKeys.list(status),
    queryFn: () => callApi('projects:list', { status })
  })
}

export function useProjectCounts(): UseQueryResult<ProjectCounts> {
  return useQuery({ queryKey: projectKeys.counts(), queryFn: () => callApi('projects:counts', {}) })
}

export function useProjectDetail(projectId: number): UseQueryResult<ProjectDetail> {
  return useQuery({
    queryKey: projectKeys.detail(projectId),
    queryFn: () => callApi('projects:get', { projectId })
  })
}

interface WriteOptions {
  /** The caller shows the error next to the field instead of the global notice. */
  inlineError?: boolean
}

/** A mutation over one channel that refreshes project data when it settles. */
export function useWrite<C extends IpcChannel>(
  channel: C,
  options: WriteOptions = {}
): UseMutationResult<IpcOutput<C>, Error, IpcInput<C>> {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: IpcInput<C>) => callApi(channel, input),
    meta: { inlineError: options.inlineError ?? false },
    // Not awaited: the caller's own callbacks must not wait for (or be dropped by) the refetch.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: PROJECTS_KEY })
    }
  })
}
