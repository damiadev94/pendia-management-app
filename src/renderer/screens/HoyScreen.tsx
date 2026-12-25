import { formatShortDay, toLocalDay } from '@shared/dates'
import { useRef } from 'react'
import { useFocusOnMount } from '../lib/use-focus-on-mount'
import { useAppInfo } from '../queries/app-info'

export function HoyScreen(): React.JSX.Element {
  const today = toLocalDay(new Date())
  const { data } = useAppInfo()
  const titleRef = useRef<HTMLHeadingElement>(null)
  useFocusOnMount(titleRef)

  return (
    <section aria-labelledby="hoy-title">
      <h1 id="hoy-title" ref={titleRef} tabIndex={-1} className="text-screen-title font-semibold">
        Hoy
      </h1>
      <p className="mt-2 text-muted-foreground">{formatShortDay(today)}</p>

      {/* TEMPORARY (step 1 check): replaced by the real Hoy screen in step 4. */}
      {data && (
        <p className="mt-8 text-secondary text-muted-foreground">
          Base: {data.databasePath} · Última copia:{' '}
          {data.lastBackupDay ? formatShortDay(data.lastBackupDay) : 'ninguna'}
        </p>
      )}
    </section>
  )
}
