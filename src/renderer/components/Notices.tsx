import { ShortcutDialog } from '@renderer/components/capture/ShortcutDialog'
import { Button } from '@renderer/components/ui/button'
import { dismissErrorNotice, useErrorNotices } from '@renderer/lib/error-notices'
import { useAppInfo } from '@renderer/queries/app-info'

const KIND_LABEL = { error: 'Error', warning: 'Atención' } as const

/** Fixed notices: startup problems and failed saves. They stay until closed. */
export function Notices(): React.JSX.Element | null {
  const { data: appInfo } = useAppInfo()
  const errors = useErrorNotices()
  const startup = appInfo?.notices ?? []

  if (startup.length === 0 && errors.length === 0) return null

  return (
    <div className="mb-8 flex flex-col gap-3">
      {startup.map((notice) => (
        <div
          key={notice.message}
          role="alert"
          className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-l-4 py-1 pl-4 ${notice.kind === 'error' ? 'border-destructive' : 'border-warning'}`}
        >
          {/* The word carries the meaning; the color only accompanies it. */}
          <p className="py-1">
            <strong className="font-semibold">{KIND_LABEL[notice.kind]}:</strong> {notice.message}
          </p>
          {notice.action === 'change-shortcut' && (
            <ShortcutDialog trigger={<Button>Cambiar atajo</Button>} />
          )}
        </div>
      ))}
      {errors.map((notice) => (
        <div
          key={notice.id}
          role="alert"
          className="flex items-center justify-between gap-4 border-l-4 border-destructive py-1 pl-4"
        >
          <p>
            <strong className="font-semibold">Error:</strong> {notice.message}
          </p>
          <Button variant="ghost" onClick={() => dismissErrorNotice(notice.id)}>
            Cerrar
          </Button>
        </div>
      ))}
    </div>
  )
}
