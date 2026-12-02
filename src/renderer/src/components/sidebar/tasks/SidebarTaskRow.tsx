// RA: Restore the shared Tasks workflow from ra-final.
import { Ellipsis } from 'lucide-react'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { CompletedTask, OpenTask, TaskAction } from '../../../../../shared/ra-tasks'
import { activateWorktreeAgentPane } from '../workspace-card/activity/use-worktree-agent-activation'

export function SidebarTaskRow({
  task,
  today,
  agent,
  pending,
  run,
  block
}: {
  task: OpenTask | CompletedTask
  today: string
  agent?: AgentPaneThread
  pending: boolean
  run: (action: TaskAction) => void
  block: (id: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const openTask = 'state' in task ? task : null
  const files = openTask?.files.join(', ')
  const age = openTask
    ? Math.max(0, (Date.parse(today) - Date.parse(openTask.added)) / 86_400_000)
    : 0
  const ageLabel = age
    ? t('ra.tasks.ageDays', '{{count}}d', { count: age })
    : t('ra.tasks.today', 'Today')
  return (
    <li className="min-w-0 rounded-md px-2 py-1.5 hover:bg-worktree-sidebar-accent">
      <div className="flex items-start gap-1.5">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 break-words text-[13px] leading-5" title={task.task}>
            {task.task}
          </span>
          <span className="flex items-center gap-1.5 text-2xs text-muted-foreground">
            <span className="font-mono">{task.id}</span>
            <Badge variant="referenceLabel">{task.company}</Badge>
            {openTask?.state !== 'doing' ? <span>{task.owner}</span> : null}
            {openTask ? (
              <time dateTime={openTask.added} title={openTask.added}>
                {ageLabel}
              </time>
            ) : null}
            {'completedAt' in task ? (
              <time dateTime={task.completedAt} title={t('ra.tasks.ist', 'India Standard Time')}>
                {task.completedAt.slice(0, 5)}
              </time>
            ) : null}
          </span>
        </span>
        {agent ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            title={t('ra.tasks.focusAgent', 'Focus {{owner}} pane', { owner: task.owner })}
            aria-label={t('ra.tasks.focusAgent', 'Focus {{owner}} pane', { owner: task.owner })}
            onClick={() =>
              activateWorktreeAgentPane(agent.tab.worktreeId, agent.tab.id, agent.paneKey)
            }
          >
            <span className="size-2 rounded-full bg-teal-700 dark:bg-teal-400" aria-hidden />
          </Button>
        ) : null}
        {openTask ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                disabled={pending}
                aria-label={t('ra.tasks.actionsFor', 'Actions for {{id}}', { id: task.id })}
              >
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {openTask.state === 'todo' ? (
                <DropdownMenuItem onSelect={() => run({ command: 'start', id: task.id })}>
                  {t('ra.tasks.start', 'Start')}
                </DropdownMenuItem>
              ) : null}
              {openTask.state === 'blocked' ? (
                <DropdownMenuItem onSelect={() => run({ command: 'unblock', id: task.id })}>
                  {t('ra.tasks.unblock', 'Unblock')}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => block(task.id)}>
                  {t('ra.tasks.block', 'Block')}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => run({ command: 'done', id: task.id })}>
                {t('ra.tasks.markDone', 'Mark done')}
              </DropdownMenuItem>
              {files ? (
                <DropdownMenuItem onSelect={() => run({ command: 'release', id: task.id })}>
                  {t('ra.tasks.releaseFiles', 'Release files')}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      {files ? (
        <p className="truncate font-mono text-xs text-muted-foreground" title={files}>
          {files}
        </p>
      ) : null}
      {openTask?.blocked_on ? (
        <p className="truncate text-xs text-muted-foreground" title={openTask.blocked_on}>
          {openTask.blocked_on}
        </p>
      ) : null}
    </li>
  )
}
