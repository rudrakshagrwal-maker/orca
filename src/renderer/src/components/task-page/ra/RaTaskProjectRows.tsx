import type { ReactNode } from 'react'
import { raTaskProject } from '../../../../../shared/ra-tasks'
import type { RaTaskRow } from './ra-task-list'

export function RaTaskProjectRows({
  rows,
  renderRow
}: {
  rows: readonly RaTaskRow[]
  renderRow: (row: RaTaskRow) => ReactNode
}): React.JSX.Element {
  const projects = new Map<string, RaTaskRow[]>()
  for (const row of rows) {
    const project = raTaskProject(row)
    const group = projects.get(project) ?? []
    group.push(row)
    projects.set(project, group)
  }
  return (
    <>
      {[...projects]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([project, tasks]) => (
          <li key={project} className="min-w-0">
            <h4 className="flex min-w-0 items-center gap-2 px-2 py-2 text-2xs font-semibold text-muted-foreground">
              <span className="truncate">{project}</span>
              <span className="tabular-nums">{tasks.length}</span>
            </h4>
            <ul className="space-y-1">{tasks.map(renderRow)}</ul>
          </li>
        ))}
    </>
  )
}
