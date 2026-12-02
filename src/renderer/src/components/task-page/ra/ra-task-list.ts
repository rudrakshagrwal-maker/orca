// RA: Merge task records with agent panes and dispatches by explicit identity.
import {
  TASK_COMPANIES,
  TASK_PROJECT_PATHS,
  type CompletedTask,
  type OpenTask,
  type TaskCompany,
  type TaskProjectPaths,
  type TaskSnapshot
} from '../../../../../shared/ra-tasks'
import {
  isPathInsideOrEqual,
  normalizeRuntimePathForComparison,
  resolveRuntimePath
} from '../../../../../shared/file-access/cross-platform-path'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'

export const RA_TASK_GROUPS = ['doing', 'todo', 'blocked', 'done'] as const
export type RaTaskGroup = (typeof RA_TASK_GROUPS)[number]
export type RaLiveStatus = 'working' | 'waiting' | 'done' | 'unknown'

export type RaPane = {
  key: string
  tabId: string
  worktreeId: string
  hostId?: ExecutionHostId
  agent: string
  title: string
  company: TaskCompany
  status: RaLiveStatus
  startedAt: number | null
  taskId?: string
  dispatchId?: string
  runId?: string
  taskTitle?: string
}

export type RaDispatch = {
  id: string
  runId: string
  taskId: string
  title?: string
  workspaceId?: string
  agent?: string
  terminalHandle?: string
  target?: RuntimeClientTarget
  startedAt: number | null
  status: RaLiveStatus
}

export type RaTaskRow = {
  id: string
  title: string
  company: TaskCompany
  group: RaTaskGroup
  task?: OpenTask | CompletedTask
  pane?: RaPane
  dispatch?: RaDispatch
  untracked?: true
  startedAt?: number | null
}

export function taskProjectPath(
  root: string,
  paths: TaskProjectPaths,
  company: TaskCompany
): string {
  return resolveRuntimePath(root, paths[company]?.trim() || TASK_PROJECT_PATHS[company])
}

export function taskCompanyForPaths(
  root: string,
  paths: TaskProjectPaths,
  ...candidates: (string | undefined)[]
): TaskCompany {
  if (!root) {
    return 'SETUP'
  }
  const matches = TASK_COMPANIES.map((company) => ({
    company,
    path: taskProjectPath(root, paths, company)
  })).filter(({ path }) =>
    candidates.some((candidate) => candidate && isPathInsideOrEqual(path, candidate))
  )
  return (
    matches.sort(
      (a, b) =>
        normalizeRuntimePathForComparison(b.path).length -
        normalizeRuntimePathForComparison(a.path).length
    )[0]?.company ?? 'SETUP'
  )
}

export function raLiveStatus(state: string | null | undefined): RaLiveStatus {
  switch (state) {
    case 'monitoring':
    case 'working':
      return 'working'
    case 'blocked':
    case 'waiting':
      return 'waiting'
    case 'done':
      return 'done'
    default:
      return 'unknown'
  }
}

export function mergeRaTasks(
  snapshot: TaskSnapshot | undefined,
  panes: readonly RaPane[],
  dispatches: readonly RaDispatch[],
  companyForWorkspace: (id: string | undefined) => TaskCompany
): RaTaskRow[] {
  const byTask = new Map<string, RaTaskRow>()
  for (const task of [...(snapshot?.open ?? []), ...(snapshot?.completed ?? [])]) {
    byTask.set(task.id, {
      id: task.id,
      title: task.task,
      company: task.company,
      group: 'state' in task ? task.state : 'done',
      task,
      startedAt: 'startedAt' in task && task.startedAt ? Date.parse(task.startedAt) : null
    })
  }
  const live = new Map<string, RaTaskRow>()
  const byDispatch = new Map(dispatches.map((dispatch) => [dispatch.id, dispatch]))
  const representedDispatches = new Set<string>()
  for (const pane of panes) {
    const task = pane.taskId ? byTask.get(pane.taskId) : undefined
    const dispatch = pane.dispatchId ? byDispatch.get(pane.dispatchId) : undefined
    if (pane.dispatchId) {
      representedDispatches.add(pane.dispatchId)
    }
    if (task) {
      if (!task.pane || (task.pane.status === 'done' && pane.status !== 'done')) {
        task.pane = pane
        task.dispatch = dispatch
        task.startedAt ??= dispatch?.startedAt ?? pane.startedAt
      }
      continue
    }
    const id = pane.dispatchId ? `dispatch:${pane.dispatchId}` : `pane:${pane.key}`
    if (!live.has(id)) {
      live.set(id, {
        id,
        group: 'doing',
        title: dispatch?.title ?? pane.taskTitle ?? pane.title,
        company: pane.company,
        pane,
        dispatch,
        startedAt: dispatch?.startedAt ?? pane.startedAt,
        ...(!pane.taskId ? { untracked: true } : {})
      })
    }
  }
  for (const dispatch of dispatches) {
    if (representedDispatches.has(dispatch.id)) {
      continue
    }
    const task = byTask.get(dispatch.taskId)
    if (task) {
      task.dispatch ??= dispatch
      task.startedAt ??= dispatch.startedAt
      continue
    }
    const id = `dispatch:${dispatch.id}`
    live.set(id, {
      id,
      title: dispatch.title ?? 'Orca task',
      company: companyForWorkspace(dispatch.workspaceId),
      group: 'doing',
      dispatch,
      startedAt: dispatch.startedAt
    })
  }
  return [...byTask.values(), ...live.values()]
}
