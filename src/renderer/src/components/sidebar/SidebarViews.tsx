import { Suspense, type ReactNode } from 'react'
import { ArrowLeft, ListTodo, Search } from 'lucide-react'
import { useAppStore } from '@/store'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { dispatchAppCommand } from '@/lib/app-commands/app-command-dispatch'
import { SidebarFilesSection } from './SidebarFilesSection'
import { useMediaQuery } from '@/hooks/use-media-query'
import { TASKS_DRAWER_MEDIA_QUERY, useTasksDrawer } from './tasks/tasks-drawer-state'

const SessionSearchPanel = lazyWithRetry(() => import('../session-search/SessionSearchPanel'))

export function SidebarViews({ children }: { children: ReactNode }): React.JSX.Element {
  const view = useAppStore((s) => s.sidebarView)
  const setView = useAppStore((s) => s.setSidebarView)
  const tasksAvailable = useMediaQuery(TASKS_DRAWER_MEDIA_QUERY)
  const tasksOpen = useTasksDrawer((s) => s.open)
  const toggleTasks = useTasksDrawer((s) => s.toggle)
  const alternate = view === 'search' || view === 'files'
  return <div className="flex min-h-0 flex-1 flex-col">
    <button
      type="button"
      className="ra-row"
      onClick={() => dispatchAppCommand('sidebar.sessionSearch', 'palette')}
    >
      <Search className="ra-icon" />
      <span className="ra-label">Search</span>
    </button>
    {tasksAvailable ? <button
      type="button"
      className="ra-row"
      data-current={tasksOpen || undefined}
      aria-expanded={tasksOpen}
      aria-controls="ra-tasks-drawer"
      onClick={toggleTasks}
    >
      <ListTodo className="ra-icon" />
      <span className="ra-label">Tasks</span>
    </button> : null}
    {alternate ? <button type="button" className="ra-row" onClick={() => setView('projects')}><ArrowLeft className="ra-icon" />Projects</button> : null}
    {view === 'files' ? <SidebarFilesSection /> : view === 'search' ? <Suspense fallback={null}>
      <SessionSearchPanel />
    </Suspense> : <div className="worktree-sidebar-scrollbar min-h-0 flex-1 overflow-y-auto">{children}</div>}
  </div>
}
