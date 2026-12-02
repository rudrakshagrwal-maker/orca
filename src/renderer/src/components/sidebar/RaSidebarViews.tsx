import { Button } from '@/components/ui/button'
import { openBotTemplates } from '../bots/templates/bot-templates-open'
import { useCreateBotFromTemplate } from '../bots/templates/use-create-bot-from-template'
import { botTemplate } from '../../../../shared/bots/bot-templates'
import { botTemplateWord } from '../../../../shared/bots/bot-template-text'
// RA: Keep the Tasks entry beside Projects, Files and Bots.
import { Suspense, useState, type ReactNode } from 'react'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import { cn } from '@/lib/class-names'
import SidebarNav from './chrome/SidebarNav'
import { RaBotsBadge, RaBotsNeedsYou } from './ra-bots-needs-you'
import { Badge } from '@/components/ui/badge'
import { useRaTaskAwaitingCount } from '@/components/task-page/ra/RaTaskDataProvider'
import { RaTaskProjects } from './RaTaskProjects'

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
  const openTaskPage = useAppStore((s) => s.openTaskPage)
  const tasksActive = useAppStore((s) => s.activeView === 'tasks')
  const awaiting = useRaTaskAwaitingCount()
  const active = view === 'bots' && !botsEnabled ? 'projects' : view
  const [filesHeight, setFilesHeight] = useState<number | null>(null)
  return (
    <>
      <div className="shrink-0 px-2 py-2">
        <div className="flex items-center gap-0.5 rounded-md bg-muted p-0.5">
          <ToggleGroup
            variant="segmented"
            size="xs"
            type="single"
            spacing={1}
            value={active}
            onValueChange={(value) => {
              if (value === 'projects' || value === 'files' || value === 'bots') {
                setView(value)
              }
            }}
            aria-label={t('sidebar.view', 'Sidebar view')}
            className="h-6 min-w-0 flex-1"
          >
            <ToggleGroupItem value="projects" className="min-w-0 flex-1">
              {t('dashboard.sidebar.projects', 'Projects')}
            </ToggleGroupItem>
            <ToggleGroupItem value="files" className="min-w-0 flex-1">
              {t('sidebar.files', 'Files')}
            </ToggleGroupItem>
            {botsEnabled ? (
              <ToggleGroupItem value="bots" className="min-w-0 flex-1 gap-1">
                {t('bots.section.title', 'Bots')}
                <RaBotsBadge />
              </ToggleGroupItem>
            ) : null}
          </ToggleGroup>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="h-6 shrink-0 aria-[current=page]:bg-accent"
            aria-current={tasksActive ? 'page' : undefined}
            onClick={() => openTaskPage()}
          >
            {t('ra.sidebar.tasks', 'Tasks')}
            {awaiting > 0 ? (
              <Badge
                variant="secondary"
                className="h-4 min-w-4 justify-center px-1 text-3xs tabular-nums text-agent-question"
                aria-label={t('ra.tasks.awaitingCount', '{{count}} awaiting you', {
                  count: awaiting
                })}
              >
                {awaiting}
              </Badge>
            ) : null}
          </Button>
        </div>
      </div>
      <SidebarNav compact />
      {active === 'projects' ? <RaTaskProjects /> : null}
      {botsEnabled ? <RaBotsNeedsYou visible={active === 'bots'} /> : null}
      <Suspense fallback={null}>
        {active === 'bots' ? (
          <>
            <QuickBotTemplate />
            <Bots onOpenBot={onOpenBot} />
          </>
        ) : (
          <ProjectFilesSplit
            expandFiles={active === 'files'}
            height={filesHeight}
            setHeight={setFilesHeight}
          >
            {projects}
          </ProjectFilesSplit>
        )}
      </Suspense>
    </>
  )
}

function QuickBotTemplate(): React.JSX.Element {
  const t = useTranslate()
  const choice = useAppStore((s) => s.botTemplateSelected)
  const template = botTemplate(choice ?? undefined) ?? botTemplate('briefing')
  const quick = useCreateBotFromTemplate()
  return (
    <div className="flex flex-wrap items-center gap-1 px-2 pb-1">
      {quick.available && template ? (
        <Button
          variant="outline"
          size="xs"
          disabled={quick.busy}
          onClick={() => void quick.create(template)}
        >
          {t('ra.bots.createFromTemplate', 'Create {{name}}', {
            name: botTemplateWord(template, 'name', t)
          })}
        </Button>
      ) : null}
      <Button variant="ghost" size="xs" onClick={() => openBotTemplates()}>
        {t('ra.commands.templates', 'Bot Templates')}
      </Button>
    </div>
  )
}

function ProjectFilesSplit({
  children,
  expandFiles,
  height,
  setHeight
}: {
  children: ReactNode
  expandFiles: boolean
  height: number | null
  setHeight: (height: number | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const targetHeight = height ?? (expandFiles ? 480 : 220)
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
      section.style.height = String(size) + 'px'
    }
  })
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
      <div
        ref={resize.containerRef}
        className={cn(
          'flex min-h-0 shrink-0 flex-col overflow-hidden',
          expandFiles ? 'max-h-[78%]' : 'max-h-[55%]'
        )}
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
