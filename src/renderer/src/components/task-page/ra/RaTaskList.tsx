import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate } from '@/i18n/use-translate'
import type { RaTaskRow } from './ra-task-list'
import { RaTaskProjectRows } from './RaTaskProjectRows'

export function RaTaskList({
  rows,
  emptyText,
  renderRow
}: {
  rows: readonly RaTaskRow[]
  emptyText?: string
  renderRow: (row: RaTaskRow) => ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const awaiting = rows.filter((row) => row.group === 'awaiting')
  const working = rows.filter((row) => row.group === 'doing' || row.group === 'review')
  const sections = [
    { id: 'flight', title: t('ra.tasks.inFlight', 'In flight'), tasks: [...awaiting, ...working] },
    {
      id: 'next',
      title: t('ra.tasks.upNext', 'Up next'),
      tasks: rows.filter((row) => row.group === 'todo')
    },
    {
      id: 'blocked',
      title: t('ra.tasks.blocked', 'Blocked'),
      tasks: rows.filter((row) => row.group === 'stopped')
    },
    {
      id: 'done',
      title: t('ra.tasks.doneToday', 'Done today'),
      tasks: rows.filter((row) => row.group === 'done')
    }
  ]
  return (
    <>
      {sections.map(({ id, title, tasks }) => (
        <Collapsible key={id} defaultOpen asChild>
          <section className="border-b border-border py-2 last:border-b-0">
            <h2 className="px-2">
              <CollapsibleTrigger variant="row">
                <span className="flex items-center gap-2 text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
                  <ChevronRight
                    aria-hidden
                    className="size-3 shrink-0 group-data-[state=open]:rotate-90"
                  />
                  {title}
                  <span className="font-mono font-normal">{tasks.length}</span>
                </span>
              </CollapsibleTrigger>
            </h2>
            <CollapsibleContent>
              {id === 'flight' && awaiting.length > 0 ? (
                <section>
                  <h3 className="flex items-center gap-2 px-2 py-1 text-xs font-medium text-muted-foreground">
                    {t('ra.tasks.awaitingYou', 'Awaiting you')}
                    <span className="tabular-nums">{awaiting.length}</span>
                  </h3>
                  <ul>
                    <RaTaskProjectRows rows={awaiting} renderRow={renderRow} />
                  </ul>
                </section>
              ) : null}
              <ul>
                <RaTaskProjectRows rows={id === 'flight' ? working : tasks} renderRow={renderRow} />
              </ul>
            </CollapsibleContent>
          </section>
        </Collapsible>
      ))}
      {emptyText ? (
        <p role="status" className="px-2 py-2.5 text-sm text-muted-foreground">
          {emptyText}
        </p>
      ) : null}
    </>
  )
}
