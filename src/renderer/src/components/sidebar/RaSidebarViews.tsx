import { Suspense, useState, type ReactNode } from 'react'
import { ChevronRight, LayoutGrid, ListTodo, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import { cn } from '@/lib/class-names'
import { runRaAgentCommand } from '@/lib/app-commands/ra-agent-switcher-targets'
import { activateRailDestination } from '@/components/app-rail/app-rail-destinations'
import { navigateFromRail } from '@/components/app-rail/app-rail-navigation'
import { openBotHomeTab, useBots } from '@/lib/bot-catalog'
import { botRefKey } from '@/lib/bot-hosts'
import { useNow } from '@/lib/window-activity/use-now'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { LazyImportBotDialog, LazyNewBotDialog } from '@/components/bots/lazy-bot-dialogs'
import { getFocusedAgentPaneKeyForWorktree } from './workspace-card/activity/focused-agent-row-highlight'
import { RaBotsNeedsYou } from './ra-bots-needs-you'
import { chatPaneKey } from '../../../../shared/agent-session/view/structured-agent-session-projection'
import { ProjectTree, ThreadRow } from './RaSidebarThreadRows'
import { useRaSidebarThreads } from './use-ra-sidebar-threads'

const Files = lazyWithRetry(() => import('../right-sidebar/file-explorer/panel/FileExplorer'))
const Bots = lazyWithRetry(() =>
  import('../bots/SidebarBotsSection').then(({ SidebarBotsSection }) => ({
    default: SidebarBotsSection
  }))
)

export function RaSidebarViews({
  projects,
  onOpenBot,
  botsEnabled
}: {
  projects: ReactNode
  onOpenBot: () => void
  botsEnabled: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const view = useAppStore((s) => s.raSidebarView)
  const setView = useAppStore((s) => s.setRaSidebarView)
  const [filesHeight, setFilesHeight] = useState<number | null>(null)
  const manageBots = view === 'bots' && botsEnabled
  if (view !== 'files' && !manageBots) {
    return <RaSidebarHome botsEnabled={botsEnabled} onOpenBot={onOpenBot} />
  }
  return (
    <>
      <div className="shrink-0 px-2 py-2">
        <Button
          type="button"
          variant="sidebar-row"
          size="sidebar-row"
          onClick={() => setView('projects')}
        >
          <LayoutGrid />
          {t('ra.sidebar.allProjects', 'All projects')}
        </Button>
      </div>
      <Suspense fallback={null}>
        {manageBots ? (
          <>
            <RaBotsNeedsYou visible />
            <Bots onOpenBot={onOpenBot} />
          </>
        ) : (
          <ProjectFilesSplit height={filesHeight} setHeight={setFilesHeight}>
            {projects}
          </ProjectFilesSplit>
        )}
      </Suspense>
    </>
  )
}

function RaSidebarHome({
  botsEnabled,
  onOpenBot
}: {
  botsEnabled: boolean
  onOpenBot: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { projects, threads, workspaces, awaiting } = useRaSidebarThreads()
  const now = useNow(60_000)
  const [threadsExpanded, setThreadsExpanded] = useState(true)
  const tasksActive = useAppStore((s) => s.activeView === 'tasks')
  const focusedPaneKey = useAppStore((s) => {
    if (s.activeView !== 'terminal' || !s.activeWorktreeId) {
      return null
    }
    const tab = s.getActiveTab(s.activeWorktreeId)
    return tab?.contentType === 'agent-session'
      ? chatPaneKey(tab.entityId)
      : getFocusedAgentPaneKeyForWorktree(s, s.activeWorktreeId)
  })
  return (
    <div className="flex flex-col gap-4 px-2 py-2">
      <div className="flex flex-col" data-contextual-tour-target="sidebar-navigation">
        <Button
          type="button"
          variant="sidebar-row"
          size="sidebar-row"
          onClick={() => runRaAgentCommand('app.commandPalette')}
        >
          <Search />
          {t('auto.components.sidebar.SidebarNav.80611a8b10', 'Search')}
        </Button>
        <Button
          type="button"
          variant="sidebar-row"
          size="sidebar-row"
          data-contextual-tour-target="sidebar-tasks"
          data-current={tasksActive || undefined}
          aria-current={tasksActive ? 'page' : undefined}
          onClick={() => activateRailDestination('tasks')}
        >
          <ListTodo />
          <span className="flex-1 truncate">{t('ra.sidebar.tasks', 'Tasks')}</span>
          {awaiting > 0 ? (
            <>
              <span
                aria-hidden
                className="ra-sidebar-count min-w-6 rounded-full px-2 text-center text-2xs font-medium tabular-nums"
              >
                {awaiting}
              </span>
              <span className="sr-only">
                {t('ra.sidebar.awaitingCount', '{{count}} awaiting you', { count: awaiting })}
              </span>
            </>
          ) : null}
        </Button>
      </div>
      <SidebarSection title={t('dashboard.sidebar.projects', 'Projects')}>
        <Button
          type="button"
          variant="sidebar-row"
          size="sidebar-row"
          data-current={tasksActive || undefined}
          onClick={() => {
            setThreadsExpanded(true)
            navigateFromRail(() => {
              const state = useAppStore.getState()
              if (state.activeView === 'settings') {
                state.closeSettingsPage()
              }
              useAppStore.getState().openTaskPage(window.api?.raTasks ? { taskSource: 'ra' } : {})
            })
          }}
        >
          <LayoutGrid />
          {t('ra.sidebar.allProjects', 'All projects')}
        </Button>
        {projects.map((project) => (
          <ProjectTree
            key={project.id}
            project={project}
            threads={threads}
            workspaces={workspaces}
            now={now}
            focusedPaneKey={focusedPaneKey}
          />
        ))}
      </SidebarSection>
      <SidebarBotRows botsEnabled={botsEnabled} onOpenBot={onOpenBot} />
      <SidebarSection
        title={t('ra.sidebar.threads', 'Threads')}
        open={threadsExpanded}
        onOpenChange={setThreadsExpanded}
      >
        {threads.length ? (
          threads.map((thread) => (
            <ThreadRow
              key={thread.id}
              thread={thread}
              now={now}
              current={focusedPaneKey === thread.id}
            />
          ))
        ) : (
          <EmptySidebarRows>{t('ra.sidebar.noThreads', 'No threads yet.')}</EmptySidebarRows>
        )}
      </SidebarSection>
    </div>
  )
}

function SidebarSection({
  title,
  action,
  open,
  onOpenChange,
  children
}: {
  title: string
  action?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}): React.JSX.Element {
  return (
    <Collapsible defaultOpen open={open} onOpenChange={onOpenChange}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 flex-1">
          <CollapsibleTrigger asChild>
            <Button type="button" variant="sidebar-section" size="sidebar-row" className="group">
              <ChevronRight className="size-3 transition-transform duration-150 group-data-[state=open]:rotate-90 motion-reduce:transition-none" />
              <span className="truncate">{title}</span>
            </Button>
          </CollapsibleTrigger>
        </h2>
        {action}
      </div>
      <CollapsibleContent animation="height">{children}</CollapsibleContent>
    </Collapsible>
  )
}

function SidebarBotRows({
  botsEnabled,
  onOpenBot
}: {
  botsEnabled: boolean
  onOpenBot: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const bots = useBots(botsEnabled)
  const [newBotOpen, setNewBotOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const addBot = t('bots.section.newBot', 'New bot')
  return (
    <SidebarSection
      title={t('bots.section.title', 'Bots')}
      action={
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="sidebar-icon"
              size="icon-sm"
              aria-label={addBot}
              onClick={() => {
                if (botsEnabled) {
                  setNewBotOpen(true)
                } else {
                  const state = useAppStore.getState()
                  state.openSettingsTarget({ pane: 'bots', repoId: null })
                  state.openSettingsPage()
                }
              }}
            >
              <Plus />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {addBot}
          </TooltipContent>
        </Tooltip>
      }
    >
      {botsEnabled && bots.length ? (
        bots.map((bot) => (
          <Button
            key={botRefKey(bot)}
            type="button"
            variant="sidebar-row"
            size="sidebar-row"
            onClick={() =>
              navigateFromRail(() => {
                onOpenBot()
                void openBotHomeTab(bot)
              })
            }
          >
            <BotAvatar bot={bot} className="size-5 rounded-full" />
            <span className="truncate" title={bot.name}>
              {bot.name}
            </span>
          </Button>
        ))
      ) : (
        <EmptySidebarRows>
          {botsEnabled
            ? t('ra.sidebar.noBots', 'No bots yet.')
            : t('ra.sidebar.botsOff', 'Bots are off.')}
        </EmptySidebarRows>
      )}
      {newBotOpen ? (
        <LazyNewBotDialog
          open
          onOpenChange={setNewBotOpen}
          onCreated={onOpenBot}
          onImport={() => setImportOpen(true)}
        />
      ) : null}
      {importOpen ? (
        <LazyImportBotDialog open onOpenChange={setImportOpen} onCreated={onOpenBot} />
      ) : null}
    </SidebarSection>
  )
}

function EmptySidebarRows({ children }: { children: ReactNode }): React.JSX.Element {
  return <p className="px-2 py-1 text-xs text-ra-sidebar-muted">{children}</p>
}

function ProjectFilesSplit({
  children,
  height,
  setHeight
}: {
  children: ReactNode
  height: number | null
  setHeight: (height: number | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const targetHeight = height ?? 480
  const resize = useSidebarResize<HTMLDivElement>({
    axis: 'y',
    isOpen: true,
    width: targetHeight,
    minWidth: 96,
    maxWidth: Infinity,
    deltaSign: -1,
    setWidth: setHeight,
    measureStartSize: (section) => section.offsetHeight,
    measureMaxSize: (section) => Math.max(96, (section.parentElement?.clientHeight ?? 200) - 104),
    applyRenderedSize: (section, size) => {
      section.style.height = `${size}px`
    }
  })
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
      <div
        ref={resize.containerRef}
        className="flex max-h-[78%] min-h-0 shrink-0 flex-col overflow-hidden"
        onDragEnter={(event) => event.stopPropagation()}
        onDragLeave={(event) => event.stopPropagation()}
      >
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label={t('sidebar.resizeFiles', 'Resize Files section')}
          tabIndex={0}
          className={cn(
            'group flex h-1.5 shrink-0 cursor-row-resize items-center focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
            resize.isResizing && 'bg-ring/20'
          )}
          onMouseDown={(event) => {
            if (event.detail === 2) {
              setHeight(null)
            } else {
              resize.onResizeStart(event)
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Home') {
              event.preventDefault()
              setHeight(null)
            } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
              event.preventDefault()
              const current = resize.containerRef.current?.offsetHeight ?? targetHeight
              setHeight(Math.max(96, current + (event.key === 'ArrowUp' ? 24 : -24)))
            }
          }}
        >
          <span className="h-px w-full bg-worktree-sidebar-border group-hover:bg-ring" />
        </div>
        <Files />
      </div>
    </div>
  )
}
