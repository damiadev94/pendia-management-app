import { toLocalDay } from '@shared/dates'

/** Local day now (rule R1). Read at render time; screens re-render often enough for stage 1. */
export function useToday(): string {
  return toLocalDay(new Date())
}
