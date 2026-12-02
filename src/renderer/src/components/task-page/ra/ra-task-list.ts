// RA: Merge task records with agent panes and dispatches by explicit identity.
import {
  TASK_COMPANIES,
  TASK_PROJECT_PATHS,
  raTaskProject,
  type CompletedTask,
  type OpenTask,
  type RaTaskMetadata,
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

export const RA_TASK_COLUMNS = ['todo', 'doing', 'awaiting', 'stopped', 'review', 'done'] as const
export type RaTaskColumn = (typeof RA_TASK_COLUMNS)[number]
export type RaLiveStatus = 'working' | 'waiting' | 'done' | 'failed' | 'stopped' | 'unknown'
export type RaTaskAttention =
  | 'failed'
  | 'stuck'
  | 'awaiting-approval'
  | 'awaiting-input'
  | 'needs-review'
export type RaTaskAgentEvidence = {
  approval?: boolean
  input?: boolean
  lastOutputAt?: number
  hasChanges?: boolean
}

export type RaPane = {
  key: string
  tabId: string
  worktreeId: string
  hostId?: ExecutionHostId
  agent: string
  title: string
  company: TaskCompany
  project?: string
  status: RaLiveStatus
  evidence?: RaTaskAgentEvidence
  startedAt: number | null
  finishedAt?: number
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
  project?: string
  agent?: string
  terminalHandle?: string
  target?: RuntimeClientTarget
  startedAt: number | null
  status: RaLiveStatus
  evidence?: RaTaskAgentEvidence
}

type RaTaskRecord = {
  id: string
  title: string
  company: TaskCompany
  group: OpenTask['state'] | 'done'
  task?: OpenTask | CompletedTask
  pane?: RaPane
  dispatch?: RaDispatch
  untracked?: true
  startedAt?: number | null
} & RaTaskMetadata

export type RaTaskRow = Omit<RaTaskRecord, 'group'> & {
  project?: string
  group: RaTaskColumn
  attention: readonly RaTaskAttention[]
}

export function raTaskOwner(row: RaTaskRow): string | undefined {
  const owner = row.task?.owner ?? row.pane?.agent ?? row.dispatch?.agent
  return owner === 'antigravity' ? 'agy' : owner
}

export function raWorkspaceProject(
  company: TaskCompany,
  projects: readonly string[],
  path?: string,
  name?: string
): string {
  const parts = path?.replaceAll('\\', '/').split('/').filter(Boolean) ?? []
  for (const candidate of [name, ...parts.toReversed()]) {
    const project = projects.find((value) => value.toLowerCase() === candidate?.toLowerCase())
    if (project) return project
  }
  return name ?? parts.at(-1) ?? raTaskProject({ company })
}

function projectTask(
  row: RaTaskRecord,
  now: number,
  stuckMinutes: number,
  metadata: Record<string, RaTaskMetadata> | undefined
): RaTaskRow {
  const status = row.pane?.status ?? row.dispatch?.status
  const pane = row.pane?.evidence
  const dispatch =
    !row.pane || row.pane.dispatchId === row.dispatch?.id ? row.dispatch?.evidence : undefined
  const lastOutputAt = pane?.lastOutputAt ?? dispatch?.lastOutputAt
  const approval = pane?.approval ?? dispatch?.approval
  const input = pane?.input ?? dispatch?.input
  let group: RaTaskColumn = row.group === 'blocked' ? 'stopped' : row.group
  const attention: RaTaskAttention[] = []
  if (row.group !== 'done') {
    if (status === 'failed') {
      attention.push('failed')
      group = 'awaiting'
    } else if (status === 'stopped') {
      group = 'stopped'
    } else if (status === 'waiting' || (status !== 'done' && (approval || input))) {
      if (approval) {
        attention.push('awaiting-approval')
      }
      if (input || !approval) {
        attention.push('awaiting-input')
      }
      group = 'awaiting'
    } else if (status === 'working') {
      const stuck = lastOutputAt !== undefined && now - lastOutputAt >= stuckMinutes * 60_000
      if (stuck) {
        attention.push('stuck')
      }
      group = stuck ? 'awaiting' : 'doing'
    } else if (status === 'done' && row.group !== 'blocked') {
      const hasChanges = pane?.hasChanges ?? dispatch?.hasChanges
      if (hasChanges) {
        attention.push('needs-review')
      }
      group = hasChanges ? 'review' : 'done'
    } else if (row.group !== 'blocked' && (row.pane || row.dispatch)) {
      group = 'doing'
    }
  }
  const saved = row.task && metadata?.[row.task.id]
  return {
    ...row,
    group,
    attention,
    project: raTaskProject({
      company: row.company,
      project: row.task?.project ?? row.pane?.project ?? row.dispatch?.project
    }),
    priority: row.task?.priority ?? saved?.priority,
    goal: saved?.goal ?? row.task?.goal
  }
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
    case 'failed':
      return 'failed'
    case 'interrupted':
    case 'unconfirmed':
      return 'stopped'
    default:
      return 'unknown'
  }
}

export function mergeRaTasks(
  snapshot: TaskSnapshot | undefined,
  panes: readonly RaPane[],
  dispatches: readonly RaDispatch[],
  companyForWorkspace: (id: string | undefined) => TaskCompany,
  options: { now: number; stuckMinutes: number; metadata?: Record<string, RaTaskMetadata> }
): RaTaskRow[] {
  const byTask = new Map<string, RaTaskRecord>()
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
  const live = new Map<string, RaTaskRecord>()
  const byDispatch = new Map(dispatches.map((dispatch) => [dispatch.id, dispatch]))
  const representedDispatches = new Set<string>()
  for (const pane of panes) {
    const task = pane.taskId ? byTask.get(pane.taskId) : undefined
    const dispatch = pane.dispatchId ? byDispatch.get(pane.dispatchId) : undefined
    if (pane.dispatchId) {
      representedDispatches.add(pane.dispatchId)
    }
    if (task) {
      if (
        !task.pane ||
        (task.pane.status === 'done' && ['working', 'waiting'].includes(pane.status))
      ) {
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
      if (
        !task.dispatch ||
        (!task.pane && (dispatch.startedAt ?? 0) > (task.dispatch.startedAt ?? 0))
      ) {
        task.dispatch = dispatch
      }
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
  return [...byTask.values(), ...live.values()].map((row) =>
    projectTask(row, options.now, options.stuckMinutes, options.metadata)
  )
}
