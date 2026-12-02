// RA: Task details use CLI data and Orca's live worker evidence.
import { useState } from 'react'
import { ArrowUpRight, FileText, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import {
  TASK_START_AGENTS,
  type OpenTask,
  type TaskStartAgent
} from '../../../../../shared/ra-tasks'
import { RaTaskAgentStatus, RaTaskAttentionFlags, RaTaskProjectChips, taskAge } from './RaTaskRow'
import { TaskOwnerIcon, taskAgentName } from './RaTaskQuickAdd'
import type { RaTaskRow } from './ra-task-list'
import { getRaTaskLaunch } from './ra-task-workspace'
import { raTaskCompanyName } from './ra-task-copy'
import { RaTaskMetadataForm } from './RaTaskMetadataForm'

export function RaTaskDetail({
  row,
  now,
  pending,
  onClose,
  onFocusAgent,
  onFile,
  onStart
}: {
  row: RaTaskRow
  now: number
  pending: boolean
  onClose: () => void
  onFocusAgent?: () => void
  onFile: (path: string) => void
  onStart: (agent: TaskStartAgent) => void
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const company = raTaskCompanyName(row.company, t)
  const task = row.task
  const open = task && 'state' in task ? task : null
  const launch = task ? getRaTaskLaunch(task.id) : undefined
  const startedAt = launch?.startedAt ?? row.startedAt
  const age = taskAge(startedAt, now)
  const agent = row.pane?.agent ?? row.dispatch?.agent
  return (
    <aside
      aria-label={t('ra.tasks.detail', 'Task details')}
      className="scrollbar-sleek absolute inset-0 z-10 min-h-0 overflow-y-auto border-l border-border bg-background p-(--rail-page-gutter) @min-[52rem]/rail-page:static @min-[52rem]/rail-page:w-84 @min-[52rem]/rail-page:shrink-0"
    >
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="font-mono">{task?.id ?? company}</span>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={t('ra.tasks.closeDetail', 'Close task details')}
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>
      <h2 className="mt-2 break-words text-lg leading-snug font-semibold">{row.title}</h2>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>{company}</span>
        {task ? (
          <span className="inline-flex items-center gap-1">
            <TaskOwnerIcon owner={task.owner} /> {taskAgentName(task.owner, t)}
          </span>
        ) : null}
        {open?.due ? (
          <span>{t('ra.tasks.dueValue', 'Due {{date}}', { date: open.due })}</span>
        ) : null}
        <RaTaskAttentionFlags row={row} />
        <RaTaskProjectChips row={row} />
      </div>
      {row.pane || row.dispatch ? (
        <DetailSection title={t('ra.tasks.agent', 'Agent')}>
          {onFocusAgent ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="max-w-full justify-start px-1"
              onClick={onFocusAgent}
            >
              <RaTaskAgentStatus row={row} />
              <ArrowUpRight className="size-3" />
            </Button>
          ) : (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <RaTaskAgentStatus row={row} />
            </p>
          )}
          {age ? <span className="ml-2 font-mono text-xs text-muted-foreground">{age}</span> : null}
        </DetailSection>
      ) : open && open.state !== 'blocked' ? (
        <DetailSection title={t('ra.tasks.startWith', 'Start with')}>
          <div className="flex flex-wrap gap-1.5">
            {TASK_START_AGENTS.map((value) => (
              <Button
                key={value}
                type="button"
                size="xs"
                variant="outline"
                disabled={pending}
                onClick={() => onStart(value)}
              >
                <TaskOwnerIcon owner={value} /> {taskAgentName(value, t)}
              </Button>
            ))}
          </div>
        </DetailSection>
      ) : null}
      {task ? (
        <>
          <DetailSection title={t('ra.tasks.boardFields', 'Board fields')}>
            <RaTaskMetadataForm id={task.id} goal={row.goal} priority={row.priority} />
          </DetailSection>
          <DetailSection title={t('ra.tasks.notes', 'Notes')}>
            {open?.notes ? (
              <p className="whitespace-pre-wrap break-words text-sm">{open.notes}</p>
            ) : null}
            {open?.blocked_on ? (
              <p className="break-words text-sm">
                {t('ra.tasks.blockedOn', 'Blocked on {{reason}}', { reason: open.blocked_on })}
              </p>
            ) : null}
            {!open?.notes && !open?.blocked_on ? (
              <p className="text-xs text-muted-foreground">{t('ra.tasks.noNotes', 'No notes')}</p>
            ) : null}
          </DetailSection>
          <DetailSection title={t('ra.tasks.claimedFiles', 'Claimed files')}>
            {open?.files.length ? (
              <ul className="space-y-0.5">
                {open.files.map((file) => (
                  <li key={file}>
                    <Button
                      type="button"
                      variant="ghost-inset"
                      size="xs"
                      className="w-full justify-start px-1"
                      onClick={() => onFile(file)}
                      title={file}
                    >
                      <FileText className="size-3 shrink-0" />
                      <span className="truncate font-mono">{file}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t('ra.tasks.noClaims', 'No files claimed')}
              </p>
            )}
          </DetailSection>
        </>
      ) : null}
      {open || startedAt || (task && 'completedAt' in task) ? (
        <DetailSection title={t('ra.tasks.history', 'History')}>
          <ul className="space-y-1 text-xs text-muted-foreground">
            {open ? (
              <li>
                {t('ra.tasks.added', 'Added')} <time dateTime={open.added}>{open.added}</time>
              </li>
            ) : null}
            {startedAt != null && Number.isFinite(startedAt) ? (
              <li>
                {launch
                  ? t('ra.tasks.youStarted', 'You started {{agent}}', {
                      agent: taskAgentName(launch.agent, t)
                    })
                  : agent
                    ? t('ra.tasks.agentStarted', '{{agent}} started', {
                        agent: taskAgentName(agent, t)
                      })
                    : t('ra.tasks.started', 'Started')}{' '}
                <time dateTime={new Date(startedAt).toISOString()}>
                  {new Intl.DateTimeFormat(locale, {
                    dateStyle: 'medium',
                    timeStyle: 'short'
                  }).format(startedAt)}
                </time>
              </li>
            ) : null}
            {task && 'completedAt' in task ? (
              <li>
                {t('ra.tasks.completedAt', 'Completed at')} <time>{task.completedAt} IST</time>
              </li>
            ) : null}
          </ul>
        </DetailSection>
      ) : null}
    </aside>
  )
}

function DetailSection({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="mt-5 border-t border-border pt-3">
      <h3 className="mb-2 text-xs font-medium text-muted-foreground">{title}</h3>
      {children}
    </section>
  )
}

export function RaTaskBlockDialog({
  task,
  pending,
  onClose,
  onBlock
}: {
  task: OpenTask
  pending: boolean
  onClose: () => void
  onBlock: (reason: string) => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const [reason, setReason] = useState('')
  return (
    <Dialog
      open
      onOpenChange={(visible) => {
        if (!visible && !pending) {
          onClose()
        }
      }}
    >
      <DialogContent>
        <DialogTitle>{t('ra.tasks.blockTask', 'Block {{id}}', { id: task.id })}</DialogTitle>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!pending && reason.trim()) {
              void onBlock(reason.trim())
            }
          }}
        >
          <Input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            aria-label={t('ra.tasks.blockReason', 'Block reason')}
            placeholder={t('ra.tasks.blockPlaceholder', 'What is blocking this task?')}
            required
          />
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>
              {t('ra.tasks.cancel', 'Cancel')}
            </Button>
            <Button type="submit" disabled={pending || !reason.trim()}>
              {t('ra.tasks.block', 'Block')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
