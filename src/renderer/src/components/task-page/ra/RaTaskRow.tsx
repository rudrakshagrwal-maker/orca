// RA: Task row details, live status, and actions.
import { ArrowUpRight, Check, Ellipsis, Flag, Paperclip, Plus } from 'lucide-react'
import { AgentStateDot, type AgentDotState } from '@/components/agent/status/AgentStateDot'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/class-names'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import {
  TASK_START_AGENTS,
  type TaskAction,
  type TaskStartAgent
} from '../../../../../shared/ra-tasks'
import { TaskOwnerIcon, taskAgentName } from './RaTaskQuickAdd'
import type { RaLiveStatus, RaTaskRow as TaskRow } from './ra-task-list'
import { raTaskCompanyName } from './ra-task-copy'

const STATUS: Record<RaLiveStatus, AgentDotState> = {
  working: 'working',
  waiting: 'waiting',
  done: 'done',
  unknown: 'unverifiable'
}

function statusLabel(status: RaLiveStatus, t: Translate): string {
  switch (status) {
    case 'working':
      return t('ra.tasks.working', 'Working')
    case 'waiting':
      return t('ra.tasks.waitingOnYou', 'Waiting on you')
    case 'done':
      return t('ra.tasks.agentDone', 'Done')
    case 'unknown':
      return t('ra.tasks.statusUnavailable', 'Status unavailable')
  }
}

function RaAgentDot({ status }: { status: RaLiveStatus }): React.JSX.Element {
  return (
    <span
      aria-hidden
      className="[--agent-working:var(--color-teal-600)] dark:[--agent-working:var(--color-teal-400)]"
    >
      <AgentStateDot state={STATUS[status]} title={null} />
    </span>
  )
}

export function taskAge(startedAt: number | null | undefined, now: number): string {
  if (startedAt == null || !Number.isFinite(startedAt)) {
    return ''
  }
  const minutes = Math.max(0, Math.floor((now - startedAt) / 60_000))
  if (minutes < 60) {
    return minutes === 0 ? '<1m' : `${minutes}m`
  }
  return minutes < 1440 ? `${Math.floor(minutes / 60)}h` : `${Math.floor(minutes / 1440)}d`
}

export function RaTaskAgentStatus({
  row,
  showDot = true,
  compact = false
}: {
  row: TaskRow
  showDot?: boolean
  compact?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const agent = row.pane?.agent ?? row.dispatch?.agent
  if (!row.pane && !row.dispatch) {
    return null
  }
  const status = row.pane?.status ?? row.dispatch?.status ?? 'unknown'
  return (
    <>
      {agent ? <TaskOwnerIcon owner={agent} /> : null}
      {showDot ? <RaAgentDot status={status} /> : null}
      <span className={cn('truncate', compact && 'sr-only @min-[40rem]/rail-page:not-sr-only')}>
        {statusLabel(status, t)}
      </span>
    </>
  )
}

export function RaTaskRow({
  row,
  now,
  selected,
  pending,
  onOpen,
  onFocusAgent,
  onAction,
  onStart,
  onBlock,
  onMakeTask
}: {
  row: TaskRow
  now: number
  selected: boolean
  pending: boolean
  onOpen: () => void
  onFocusAgent?: () => void
  onAction: (action: TaskAction) => void
  onStart: (agent: TaskStartAgent) => void
  onBlock: () => void
  onMakeTask: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const task = row.task
  const open = task && 'state' in task ? task : null
  const age = taskAge(row.startedAt, now)
  const agent = row.pane?.agent ?? row.dispatch?.agent
  return (
    <li
      className={cn(
        'group flex min-h-10 min-w-0 items-center gap-2 rounded-md pr-1.5 hover:bg-accent focus-within:bg-accent',
        selected && 'bg-accent'
      )}
      data-current={selected || undefined}
    >
      <button
        type="button"
        data-ra-task-row={row.id}
        onClick={onFocusAgent ?? onOpen}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 text-left text-[13px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-1 truncate" title={row.title}>
          {row.title}
        </span>
        <Badge variant="referenceLabel" className="h-5 px-1.5 text-2xs">
          {raTaskCompanyName(row.company, t)}
        </Badge>
        {row.untracked ? (
          <span className="shrink-0 text-xs text-muted-foreground">
            {t('ra.tasks.untracked', 'Untracked work')}
          </span>
        ) : null}
        {open?.priority ? (
          <span
            title={open.priority}
            aria-label={t('ra.tasks.priorityValue', 'Priority: {{priority}}', {
              priority: open.priority
            })}
          >
            <Flag className="size-3 text-muted-foreground" />
          </span>
        ) : null}
        {open?.due ? (
          <span
            className="hidden shrink-0 font-mono text-xs text-muted-foreground @min-[40rem]/rail-page:inline"
            title={t('ra.tasks.dueValue', 'Due {{date}}', { date: open.due })}
          >
            {open.due}
          </span>
        ) : null}
        {open?.files.length ? (
          <span
            className="flex shrink-0 items-center gap-0.5 font-mono text-2xs text-muted-foreground"
            title={open.files.join('\n')}
          >
            <Paperclip className="size-3" />
            {open.files.length}
          </span>
        ) : null}
        {agent || row.dispatch || row.pane ? (
          <span
            className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground @min-[40rem]/rail-page:w-28"
            aria-label={agent ? taskAgentName(agent, t) : undefined}
          >
            <RaTaskAgentStatus row={row} showDot={!onFocusAgent} compact />
          </span>
        ) : task ? (
          <span className="text-muted-foreground" title={taskAgentName(task.owner, t)}>
            <TaskOwnerIcon owner={task.owner} />
          </span>
        ) : null}
        {age ? (
          <span
            className="w-9 shrink-0 text-right font-mono text-2xs text-muted-foreground"
            title={t('ra.tasks.runningTime', 'Time running')}
          >
            {age}
          </span>
        ) : null}
      </button>
      {row.untracked ? (
        <Button type="button" variant="ghost" size="xs" disabled={pending} onClick={onMakeTask}>
          <Plus className="size-3" />{' '}
          <span className="sr-only @min-[40rem]/rail-page:not-sr-only">
            {t('ra.tasks.makeTask', 'Make a task')}
          </span>
        </Button>
      ) : null}
      {onFocusAgent ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onFocusAgent}
          aria-label={t('ra.tasks.focusLiveAgent', 'Focus agent')}
          title={t('ra.tasks.focusLiveAgent', 'Focus agent')}
        >
          <RaAgentDot status={row.pane?.status ?? row.dispatch?.status ?? 'unknown'} />
        </Button>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('ra.tasks.actionsForTitle', 'Actions for {{title}}', {
              title: row.title
            })}
            className="text-muted-foreground opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100 [@media(hover:hover)]:opacity-0"
          >
            <Ellipsis className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onOpen}>
            <ArrowUpRight /> {t('ra.tasks.openDetails', 'Open details')}
          </DropdownMenuItem>
          {open &&
            open.state !== 'blocked' &&
            !row.pane &&
            !row.dispatch &&
            TASK_START_AGENTS.map((agent) => (
              <DropdownMenuItem key={agent} disabled={pending} onSelect={() => onStart(agent)}>
                <TaskOwnerIcon owner={agent} />
                {t('ra.tasks.startWithAgent', 'Start with {{agent}}', {
                  agent: taskAgentName(agent, t)
                })}
              </DropdownMenuItem>
            ))}
          {open ? (
            <>
              <DropdownMenuItem
                disabled={pending}
                onSelect={() => onAction({ command: 'done', id: open.id })}
              >
                <Check /> {t('ra.tasks.markDone', 'Mark done')}
              </DropdownMenuItem>
              {open.state === 'blocked' ? (
                <DropdownMenuItem
                  disabled={pending}
                  onSelect={() => onAction({ command: 'unblock', id: open.id })}
                >
                  {t('ra.tasks.unblock', 'Unblock')}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem disabled={pending} onSelect={onBlock}>
                  {t('ra.tasks.block', 'Block')}
                </DropdownMenuItem>
              )}
              {open.files.length > 0 ? (
                <DropdownMenuItem onSelect={onOpen}>
                  <Paperclip /> {t('ra.tasks.openFiles', 'Open files')}
                </DropdownMenuItem>
              ) : null}
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
