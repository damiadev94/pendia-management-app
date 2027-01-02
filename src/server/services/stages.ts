import { and, asc, eq, inArray, isNull, max, ne } from 'drizzle-orm'
import type { CopyStagesInput } from '@shared/schemas'
import type { StageSource } from '@shared/types'
import type { AppDatabase } from '../db/client'
import { projects, tasks } from '../db/schema'
import { DomainError, projectNotFound } from './errors'

// "Copiar estadios de…" (R10): estadios repeat across similar projects, so a project can
// take another one's estadios with their subtasks. Nothing else is shared: the copies
// are plain tasks of the target project, all pending.

/** Every other project that has estadios, active first, then by name. */
export async function listStageSources(db: AppDatabase, projectId: number): Promise<StageSource[]> {
  const stages = await db
    .select({
      title: tasks.title,
      projectId: projects.id,
      name: projects.name,
      type: projects.type,
      status: projects.status
    })
    .from(tasks)
    .innerJoin(projects, eq(tasks.projectId, projects.id))
    .where(and(eq(tasks.kind, 'estadio'), ne(projects.id, projectId)))
    .orderBy(asc(projects.name), asc(projects.id), asc(tasks.position), asc(tasks.id))
    .all()

  const byProject = new Map<number, StageSource>()
  for (const stage of stages) {
    const source = byProject.get(stage.projectId) ?? {
      id: stage.projectId,
      name: stage.name,
      type: stage.type,
      status: stage.status,
      stageTitles: []
    }
    source.stageTitles.push(stage.title)
    byProject.set(stage.projectId, source)
  }
  const statusOrder = { activo: 0, pausado: 1, terminado: 2 } as const
  // The sort is stable, so the name order holds within each status.
  return [...byProject.values()].sort((a, b) => statusOrder[a.status] - statusOrder[b.status])
}

/**
 * Copies the source's estadios (pending or done) and their subtasks, in order, to the end of
 * the target's list. Copies are pending, without days or priority; durations are kept.
 */
export async function copyStages(
  db: AppDatabase,
  { projectId, sourceProjectId }: CopyStagesInput
): Promise<{ copiedStageCount: number }> {
  return await db.transaction(async (tx) => {
    for (const id of [projectId, sourceProjectId]) {
      const exists = await tx
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.id, id))
        .get()
      if (!exists) throw projectNotFound(id)
    }

    const stages = await tx
      .select({ id: tasks.id, title: tasks.title })
      .from(tasks)
      .where(and(eq(tasks.projectId, sourceProjectId), eq(tasks.kind, 'estadio')))
      .orderBy(asc(tasks.position), asc(tasks.id))
      .all()
    if (stages.length === 0) {
      throw new DomainError('STAGE_RULE', 'Ese proyecto no tiene estadios para copiar.')
    }

    const subtasks = await tx
      .select({
        parentId: tasks.parentId,
        title: tasks.title,
        estimatedMinutes: tasks.estimatedMinutes
      })
      .from(tasks)
      .where(
        inArray(
          tasks.parentId,
          stages.map((stage) => stage.id)
        )
      )
      .orderBy(asc(tasks.position), asc(tasks.id))
      .all()

    const last = await tx
      .select({ position: max(tasks.position) })
      .from(tasks)
      .where(and(eq(tasks.projectId, projectId), isNull(tasks.parentId)))
      .get()
    let position = (last?.position ?? -1) + 1

    for (const stage of stages) {
      // Due dates belong to the source's calendar: the copy starts without one.
      const copy = await tx
        .insert(tasks)
        .values({ projectId, kind: 'estadio', title: stage.title, position: position++ })
        .returning({ id: tasks.id })
        .get()
      const children = subtasks.filter((subtask) => subtask.parentId === stage.id)
      if (children.length === 0) continue
      await tx
        .insert(tasks)
        .values(
          children.map((subtask, index) => ({
            projectId,
            kind: 'paso' as const,
            parentId: copy.id,
            title: subtask.title,
            estimatedMinutes: subtask.estimatedMinutes,
            position: index
          }))
        )
        .run()
    }
    return { copiedStageCount: stages.length }
  })
}
