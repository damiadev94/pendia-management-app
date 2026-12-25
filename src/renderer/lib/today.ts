import { useEffect, useState } from 'react'
import { toLocalDay } from '@shared/dates'

function msUntilNextMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1)
  return next.getTime() - now.getTime()
}

/**
 * Local day (rule R1). Changes by itself at midnight, so an app left open overnight
 * shows the new day and moves yesterday's tasks to "Quedó de antes" (R8).
 */
export function useToday(): string {
  const [today, setToday] = useState(() => toLocalDay(new Date()))

  useEffect(() => {
    const timer = setTimeout(
      () => setToday(toLocalDay(new Date())),
      msUntilNextMidnight(new Date())
    )
    return () => clearTimeout(timer)
  }, [today])

  return today
}
