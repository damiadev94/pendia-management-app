import { asc, eq } from 'drizzle-orm'
import { normalizeForMatch } from '@shared/parseCapture'
import type { SearchResults } from '@shared/types'
import { alias } from 'drizzle-orm/sqlite-core'
import type { AppDatabase } from '../db/client'
import { projects, tasks } from '../db/schema'

const MAX_PROJECTS = 8
const MAX_TASKS = 12

const stages = alias(tasks, 'stage')

/**
 * Projects and tasks whose text contains every word of the query, ignoring case and
 * accents ("ingles" finds "Inglés"). Done in memory: one person's data is small.
 */
export async function search(db: AppDatabase, query: string): Promise<SearchResults> {
  const words = normalizeForMatch(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return { projects: [], tasks: [] }
  const matches = (text: string): boolean => {
    const normalized = normalizeForMatch(text)
    return words.every((word) => normalized.includes(word))
  }
  // Names that start with the query first, then the rest in their usual order.
  const startsFirst = <T>(items: T[], text: (item: T) => string): T[] => {
    const first = words[0] ?? ''
    return [...items].sort(
      (a, b) =>
        Number(normalizeForMatch(text(b)).startsWith(first)) -
        Number(normalizeForMatch(text(a)).startsWith(first))
    )
  }

  const projectRows = (
    await db
      .select({
        id: projects.id,
        name: projects.name,
        type: projects.type,
        status: projects.status
      })
      .from(projects)
      .orderBy(asc(projects.name))
      .all()
  ).filter((project) => matches(project.name))

  const taskRows = (
    await db
      .select({
        id: tasks.id,
        title: tasks.title,
        kind: tasks.kind,
        doneAt: tasks.doneAt,
        projectId: tasks.projectId,
        projectName: projects.name,
        projectType: projects.type,
        stageId: stages.id,
        stageTitle: stages.title
      })
      .from(tasks)
      .leftJoin(projects, eq(tasks.projectId, projects.id))
      .leftJoin(stages, eq(tasks.parentId, stages.id))
      .orderBy(asc(tasks.position), asc(tasks.id))
      .all()
  ).filter((task) => matches(task.title))

  return {
    projects: startsFirst(projectRows, (project) => project.name).slice(0, MAX_PROJECTS),
    // Pending before done (the sort is stable, so starts-first holds within each).
    tasks: startsFirst(taskRows, (task) => task.title)
      .sort((a, b) => Number(a.doneAt !== null) - Number(b.doneAt !== null))
      .slice(0, MAX_TASKS)
      .map((task) => ({
        id: task.id,
        title: task.title,
        kind: task.kind,
        done: task.doneAt !== null,
        project:
          task.projectId !== null && task.projectName !== null && task.projectType !== null
            ? { id: task.projectId, name: task.projectName, type: task.projectType }
            : null,
        stage:
          task.stageId !== null && task.stageTitle !== null
            ? { id: task.stageId, title: task.stageTitle }
            : null
      }))
  }
}
