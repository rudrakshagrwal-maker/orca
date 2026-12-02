import { useMemo } from 'react'
import { ChevronRight, Folder } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { navigateFromRail } from '@/components/app-rail/app-rail-navigation'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { formatShortTimeAgo } from '../../../../shared/time-format/short-time-ago'
import { focusSidebarThread, type SidebarThread, type SidebarWorkspace } from './ra-sidebar-threads'
import type { SidebarProject } from './ra-sidebar-projects'

const DOT = {
  working: 'bg-ra-sidebar-teal',
  waiting: 'bg-status-warning',
  done: 'bg-ra-sidebar-muted'
}

function ProjectBadge({ project }: { project: SidebarProject }): React.JSX.Element {
  return (
    <span
      aria-hidden
      data-tone={project.tone}
      className="ra-sidebar-project-badge grid size-5 shrink-0 place-items-center rounded-md text-3xs font-semibold"
    >
      {project.badge}
    </span>
  )
}

export function ProjectTree({
  project,
  threads,
  workspaces,
  now,
  focusedPaneKey
}: {
  project: SidebarProject
  threads: readonly SidebarThread[]
  workspaces: readonly SidebarWorkspace[]
  now: number
  focusedPaneKey: string | null
}): React.JSX.Element {
  const t = useTranslate()
  const branches = useMemo(() => {
    const byWorkspace = new Map<string, { workspace: SidebarWorkspace; threads: SidebarThread[] }>()
    for (const workspace of workspaces) {
      if (workspace.project.id === project.id) {
        byWorkspace.set(`${workspace.hostId}:${workspace.id}`, { workspace, threads: [] })
      }
    }
    for (const thread of threads) {
      if (thread.workspace.project.id !== project.id) {
        continue
      }
      const workspace = thread.workspace
      const key = `${workspace.hostId}:${workspace.id}`
      const branch = byWorkspace.get(key) ?? { workspace, threads: [] }
      branch.threads.push(thread)
      byWorkspace.set(key, branch)
    }
    return [...byWorkspace]
  }, [project.id, threads, workspaces])
  return (
    <Collapsible>
      <CollapsibleTrigger asChild>
        <Button type="button" variant="sidebar-row" size="sidebar-row" className="group">
          <ProjectBadge project={project} />
          <span className="min-w-0 flex-1 truncate" title={project.name}>
            {project.name}
          </span>
          <ChevronRight className="size-3 text-ra-sidebar-muted transition-transform duration-150 group-data-[state=open]:rotate-90 motion-reduce:transition-none" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent animation="height">
        <div className="ml-3 border-l border-ra-sidebar-line pl-1">
          {branches.length ? (
            branches.map(([key, { workspace, threads: branchThreads }]) => (
              <div key={key}>
                {workspace.id ? (
                  <Button
                    type="button"
                    variant="sidebar-row"
                    size="sidebar-row"
                    onClick={() =>
                      navigateFromRail(() => {
                        activateAndRevealWorkspace(workspace.id, {
                          executionHostId: workspace.hostId,
                          revealInSidebar: false
                        })
                      })
                    }
                  >
                    <Folder />
                    <span className="truncate" title={workspace.name}>
                      {workspace.name}
                    </span>
                  </Button>
                ) : null}
                {branchThreads.map((thread) => (
                  <ThreadRow
                    key={thread.id}
                    thread={thread}
                    now={now}
                    current={focusedPaneKey === thread.id}
                    nested
                  />
                ))}
              </div>
            ))
          ) : (
            <p className="px-2 py-1 text-xs text-ra-sidebar-muted">
              {t('ra.sidebar.noProjectWorkspaces', 'No workspaces yet.')}
            </p>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

export function ThreadRow({
  thread,
  now,
  current,
  nested = false
}: {
  thread: SidebarThread
  now: number
  current: boolean
  nested?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const status = {
    working: t('ra.commands.working', 'Working'),
    waiting: t('ra.commands.waiting', 'Waiting on you'),
    done: t('ra.commands.done', 'Done')
  }[thread.status]
  return (
    <Button
      type="button"
      variant="sidebar-row"
      size={nested ? 'sidebar-nested' : 'sidebar-row'}
      data-current={current || undefined}
      aria-current={current ? 'true' : undefined}
      title={`${thread.workspace.project.name} · ${thread.title} · ${status}`}
      onClick={() => navigateFromRail(() => focusSidebarThread(thread))}
    >
      {nested ? null : <ProjectBadge project={thread.workspace.project} />}
      <span className="min-w-0 flex-1 truncate">{thread.title}</span>
      <span className="w-7 shrink-0 text-right text-2xs text-ra-sidebar-muted tabular-nums">
        {thread.updatedAt === null ? '' : formatShortTimeAgo(thread.updatedAt, now)}
      </span>
      <span className={cn('size-1.5 shrink-0 rounded-full', DOT[thread.status])} aria-hidden />
      <span className="sr-only">{`${thread.workspace.project.name}, ${status}`}</span>
    </Button>
  )
}
