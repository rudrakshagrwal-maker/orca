import { openOrchestrationWorker } from '@/lib/open-orchestration-worker'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { activateWorktreeAgentPane } from './workspace-card/activity/use-worktree-agent-activation'
import type { SidebarProject } from './ra-sidebar-projects'

export type SidebarWorkspace = {
  id: string
  name: string
  hostId?: ExecutionHostId
  project: SidebarProject
}

type Pane = { kind: 'pane'; key: string; tabId: string }
type Worker = {
  kind: 'worker'
  dispatchId: string
  target: RuntimeClientTarget
  host?: 'local' | 'remote'
}

export type SidebarThread = {
  id: string
  title: string
  workspace: SidebarWorkspace
  updatedAt: number | null
  status: 'working' | 'waiting' | 'done'
  taskId?: string
  dispatchId?: string
  destination: Pane | Worker
}

export function sortSidebarThreads(threads: readonly SidebarThread[]): SidebarThread[] {
  return [...threads].sort(
    (a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0) || a.id.localeCompare(b.id)
  )
}

export function sidebarThreadStatus(state: string | null | undefined): SidebarThread['status'] {
  if (state === 'blocked' || state === 'waiting') {
    return 'waiting'
  }
  return state === 'working' || state === 'monitoring' ? 'working' : 'done'
}

export function focusSidebarThread(thread: SidebarThread): void {
  const { destination, workspace } = thread
  if (destination.kind === 'worker') {
    openOrchestrationWorker(
      {
        dispatchId: destination.dispatchId,
        title: thread.title,
        worktreeId: workspace.id || null,
        chatSessionId: null,
        host: destination.host
      },
      destination.target
    )
    return
  }
  activateWorktreeAgentPane(workspace.id, destination.tabId, destination.key, workspace.hostId, {
    revealInSidebar: false
  })
}
