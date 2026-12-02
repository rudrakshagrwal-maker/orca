import type { ReactNode } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { RA_TASK_COLUMNS, type RaTaskColumn, type RaTaskRow } from './ra-task-list'
import { raTaskColumnName } from './ra-task-copy'
import { RaTaskProjectRows } from './RaTaskProjectRows'

export function RaTaskBoard({
  rows,
  status,
  renderRow
}: {
  rows: readonly RaTaskRow[]
  status: string | null
  renderRow: (row: RaTaskRow) => ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const columns = new Map<RaTaskColumn, RaTaskRow[]>(RA_TASK_COLUMNS.map((column) => [column, []]))
  for (const row of rows) {
    columns.get(row.group)?.push(row)
  }
  return (
    <div
      className={cn(
        'grid min-h-full w-full items-start gap-2',
        status === null ? 'min-w-[74.5rem] grid-cols-6' : 'max-w-xs grid-cols-1'
      )}
    >
      {[...columns]
        .filter(([column]) => status === null || column === status)
        .map(([column, cards]) => (
          <section
            key={column}
            className="min-w-0 self-stretch rounded-lg border border-border bg-muted/30 p-2"
          >
            <h2 className="flex items-center justify-between gap-2 px-1 pb-2 text-sm font-medium">
              {raTaskColumnName(column, t)}
              <span className="text-2xs font-normal tabular-nums text-muted-foreground">
                {cards.length}
              </span>
            </h2>
            <ul className="space-y-2">
              <RaTaskProjectRows rows={cards} renderRow={renderRow} />
            </ul>
          </section>
        ))}
    </div>
  )
}
