import { Button } from '@renderer/components/ui/button'
import { dismissErrorNotice, useErrorNotices } from '@renderer/lib/error-notices'

/** Fixed notices: failed loads and saves. They stay until closed. */
export function Notices(): React.JSX.Element | null {
  const errors = useErrorNotices()

  if (errors.length === 0) return null

  return (
    <div className="mb-8 flex flex-col gap-3">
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
