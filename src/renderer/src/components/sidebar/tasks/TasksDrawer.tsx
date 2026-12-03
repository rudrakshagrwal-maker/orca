import { Suspense, useState } from 'react'
import { Maximize2 } from 'lucide-react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useMediaQuery } from '@/hooks/use-media-query'
import { GlassSurface } from '@/app-shell/appearance/GlassSurface'
import { TASKS_DRAWER_MEDIA_QUERY, useTasksDrawer } from './tasks-drawer-state'
import '../ra-sidebar.css'

const SidebarTasks = lazyWithRetry(() => import('./SidebarTasks'))
const SidebarRoutines = lazyWithRetry(() => import('./SidebarRoutines'))

export default function TasksDrawer(): React.JSX.Element {
  const available = useMediaQuery(TASKS_DRAWER_MEDIA_QUERY)
  const open = useTasksDrawer((s) => s.open) && available
  const [wide, setWide] = useState(false)
  const [tab, setTab] = useState<'tasks' | 'routines'>('tasks')
  const [routinesVisited, setRoutinesVisited] = useState(false)
  function selectTab(next: 'tasks' | 'routines'): void {
    setTab(next)
    if (next === 'routines') setRoutinesVisited(true)
  }
  return <div
    id="ra-tasks-drawer"
    className={available ? 'ra-drawer flex' : 'ra-drawer hidden'}
    data-open={open}
    data-wide={wide}
    inert={!open}
  >
    <aside className="ra-chrome ra-tasks" aria-label="Tasks and routines">
      {open ? <GlassSurface /> : null}
      <div className="ra-drawer-top">
        <div
          className="ra-segment"
          data-routines={tab === 'routines'}
          role="tablist"
          aria-label="Tasks and routines"
        >
          {(['tasks', 'routines'] as const).map((value) => <button
            key={value}
            id={`ra-${value}-tab`}
            type="button"
            role="tab"
            aria-controls={`ra-${value}-pane`}
            aria-selected={tab === value}
            tabIndex={tab === value ? 0 : -1}
            onClick={() => selectTab(value)}
            onKeyDown={(event) => {
              if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
                event.preventDefault()
                const next = event.key === 'Home' ? 'tasks' : event.key === 'End' ? 'routines' : tab === 'tasks' ? 'routines' : 'tasks'
                selectTab(next)
                document.getElementById(`ra-${next}-tab`)?.focus()
              }
            }}
          >{value === 'tasks' ? 'Tasks' : 'Routines'}</button>)}
          <i aria-hidden />
        </div>
        <button
          type="button"
          className="ra-expand"
          aria-label={wide ? 'Collapse tasks panel' : 'Expand tasks panel'}
          aria-expanded={wide}
          onClick={() => setWide(!wide)}
        >
          <Maximize2 />
        </button>
      </div>
      <div className="ra-panes">
        <div
          className="ra-pane worktree-sidebar-scrollbar"
          id="ra-tasks-pane"
          role="tabpanel"
          aria-labelledby="ra-tasks-tab"
          data-active={tab === 'tasks'}
          inert={tab !== 'tasks'}
        >
          <Suspense fallback={null}>
            <SidebarTasks active={open && tab === 'tasks'} expanded={wide} />
          </Suspense>
        </div>
        <div
          className="ra-pane worktree-sidebar-scrollbar"
          id="ra-routines-pane"
          role="tabpanel"
          aria-labelledby="ra-routines-tab"
          data-active={tab === 'routines'}
          inert={tab !== 'routines'}
        >
          <Suspense fallback={null}>{routinesVisited ? <SidebarRoutines active={open && tab === 'routines'} /> : null}</Suspense>
        </div>
      </div>
    </aside>
  </div>
}
