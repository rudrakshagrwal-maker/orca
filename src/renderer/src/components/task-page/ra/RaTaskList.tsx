import type { ReactNode } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { raTaskColumnName } from './ra-task-copy'
import type { RaTaskColumn, RaTaskRow } from './ra-task-list'
import { RaTaskProjectRows } from './RaTaskProjectRows'

export const RA_TASK_FLIGHT_COLUMNS: readonly RaTaskColumn[] = ['awaiting', 'doing', 'stopped']
export const RA_TASK_BACKLOG_COLUMNS: readonly RaTaskColumn[] = ['todo', 'review', 'done']

export function RaTaskList({
  rows,
  visible,
  status,
  emptyText,
  renderRow
}: {
  rows: readonly RaTaskRow[]
  visible: readonly RaTaskRow[]
  status: string | null
  emptyText?: string
  renderRow: (row: RaTaskRow) => ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const count = (columns: readonly RaTaskColumn[]) =>
    rows.filter((row) => columns.includes(row.group)).length
  const visibleRows = (columns: readonly RaTaskColumn[]) =>
    visible.filter((row) => columns.includes(row.group))
  const flightColumns = RA_TASK_FLIGHT_COLUMNS.filter(
    (column) => status === null || status === column
  )
  const flightCount = count(flightColumns)
  const draftRows = status === null || status === 'todo' ? visibleRows(['todo']) : []
  const doneColumns = (['review', 'done'] as const).filter(
    (column) => status === null || status === column
  )
  const doneRows = visibleRows(doneColumns)
  const showDraft =
    draftRows.length > 0 || status === 'todo' || (status === null && count(['todo']) === 0)
  const showDone = doneRows.length > 0 || (status !== null && doneColumns.length > 0)
  return (
    <>
      {flightColumns.length > 0 ? (
        <section className="border-b border-border py-2 last:border-b-0">
          <TaskListHeading count={flightCount}>
            {t('ra.tasks.inFlight', 'In flight')}
          </TaskListHeading>
          {flightColumns.map((column) => {
            const cards = visibleRows([column])
            if (!cards.length && status !== column) {
              return null
            }
            return (
              <section key={column} className="pt-1">
                <h3 className="flex items-center gap-2 px-2 py-1 text-xs font-medium text-muted-foreground">
                  {raTaskColumnName(column, t)}
                  <span className="tabular-nums">{cards.length}</span>
                </h3>
                <ul>
                  <RaTaskProjectRows rows={cards} renderRow={renderRow} />
                </ul>
              </section>
            )
          })}
          {flightCount === 0 && !emptyText ? (
            <p className="px-2 py-2.5 text-sm text-muted-foreground">
              {t('ra.tasks.noWorkInFlight', 'No work in flight')}
            </p>
          ) : null}
        </section>
      ) : null}
      {showDraft ? (
        <section className="border-b border-border py-2 last:border-b-0">
          <TaskListHeading count={count(['todo'])}>{raTaskColumnName('todo', t)}</TaskListHeading>
          <ul>
            <RaTaskProjectRows rows={draftRows} renderRow={renderRow} />
          </ul>
        </section>
      ) : null}
      {showDone ? (
        <section className="py-2">
          <TaskListHeading count={count(doneColumns)}>
            {status === 'review' ? raTaskColumnName('review', t) : raTaskColumnName('done', t)}
          </TaskListHeading>
          <ul>
            <RaTaskProjectRows rows={doneRows} renderRow={renderRow} />
          </ul>
        </section>
      ) : null}
      {emptyText ? (
        <p role="status" className="px-2 py-2.5 text-sm text-muted-foreground">
          {emptyText}
        </p>
      ) : null}
    </>
  )
}

function TaskListHeading({
  count,
  children
}: {
  count: number
  children: ReactNode
}): React.JSX.Element {
  return (
    <h2 className="flex items-center gap-2 px-2 py-1 text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
      {children}
      <span className="font-mono font-normal">{count}</span>
    </h2>
  )
}
