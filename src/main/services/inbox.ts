import { and, asc, eq, isNull } from 'drizzle-orm'
import type { InboxToTaskInput } from '@shared/schemas'
import type { InboxRecord, TaskRecord } from '@shared/types'
import type { AppDatabase } from '../db/client'
import { inbox } from '../db/schema'
import { DomainError } from './errors'
import { createTask } from './tasks'

// The inbox keeps the text exactly as written (R6). parseCapture only suggests; the
// person confirms when sorting, so nothing here interprets the text.

const RECORD = { id: inbox.id, rawText: inbox.rawText, createdAt: inbox.createdAt }

/** Never asks anything: the original text is stored as is. */
export function captureNote(db: AppDatabase, rawText: string, now: Date): InboxRecord {
  return db.insert(inbox).values({ rawText, createdAt: now }).returning(RECORD).get()
}

/** Unsorted notes, oldest first. */
export function listPendingNotes(db: AppDatabase): InboxRecord[] {
  return db
    .select(RECORD)
    .from(inbox)
    .where(isNull(inbox.processedAt))
    .orderBy(asc(inbox.createdAt), asc(inbox.id))
    .all()
}

/** Creates the task and marks the note sorted, in one transaction. */
export function convertNoteToTask(
  db: AppDatabase,
  { inboxId, task }: InboxToTaskInput,
  now: Date
): TaskRecord {
  return db.transaction((tx) => {
    const note = tx
      .select({ processedAt: inbox.processedAt })
      .from(inbox)
      .where(eq(inbox.id, inboxId))
      .get()
    if (!note) throw noteNotFound(inboxId)
    if (note.processedAt !== null) throw alreadySorted()

    const created = createTask(tx, task)
    tx.update(inbox)
      .set({ processedAt: now, taskId: created.id })
      .where(and(eq(inbox.id, inboxId), isNull(inbox.processedAt)))
      .run()
    return created
  })
}

export function deleteNote(db: AppDatabase, inboxId: number): void {
  const result = db.delete(inbox).where(eq(inbox.id, inboxId)).run()
  if (result.changes === 0) throw noteNotFound(inboxId)
}

function noteNotFound(id: number): DomainError {
  return new DomainError(
    'NOT_FOUND',
    `No encontré la anotación ${id}. Puede que ya se haya borrado.`
  )
}

function alreadySorted(): DomainError {
  return new DomainError(
    'INBOX_ALREADY_SORTED',
    'Esa anotación ya se ordenó. Cerrá la bandeja y volvé a abrirla.'
  )
}
