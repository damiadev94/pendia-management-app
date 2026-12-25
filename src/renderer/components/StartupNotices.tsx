import { useAppInfo } from '../queries/app-info'

const KIND_LABEL = { error: 'Error', warning: 'Atención' } as const

/** Fixed notices (no auto-dismiss) for problems found while opening: backup failures, synced folders. */
export function StartupNotices(): React.JSX.Element | null {
  const { data, error } = useAppInfo()

  if (error) {
    return (
      <div role="alert" className="mb-8 border-l-4 border-destructive py-2 pl-4">
        <strong className="font-semibold">Error:</strong> No pude leer el estado de la app (
        {error.message}). Cerrá y volvé a abrirla.
      </div>
    )
  }

  if (!data || data.notices.length === 0) return null

  return (
    <div className="mb-8 flex flex-col gap-3">
      {data.notices.map((notice) => (
        <div
          key={notice.message}
          role="alert"
          className={[
            'border-l-4 py-2 pl-4',
            notice.kind === 'error' ? 'border-destructive' : 'border-warning'
          ].join(' ')}
        >
          {/* The word carries the meaning; the color only accompanies it. */}
          <strong className="font-semibold">{KIND_LABEL[notice.kind]}:</strong> {notice.message}
        </div>
      ))}
    </div>
  )
}
