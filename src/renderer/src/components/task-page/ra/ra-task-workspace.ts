// RA: Resolve the configured local project and launch through Orca's agent-tab flow.
import { useAppStore } from '@/store'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { launchAgentInNewTabWithOutcome } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab'
import { settleAgentTabLaunch } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab-host-agents'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { getFolderWorkspaceHostId } from '../../../../../shared/folder-workspaces/folder-workspace-host-id'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { getRepoExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { normalizeRuntimePathForComparison } from '../../../../../shared/file-access/cross-platform-path'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import {
  raTaskProject,
  TASK_PROJECT_NAMES,
  type OpenTask,
  type TaskProjectPaths
} from '../../../../../shared/ra-tasks'
import { taskProjectPath } from './ra-task-list'

type TaskLink = { taskId: string; startedAt: number }
const taskLinks = new Map<string, TaskLink>()
const taskLaunches = new Map<string, { agent: TuiAgent; startedAt: number }>()

export function raTaskWorkspacePath(task: OpenTask, root: string, paths: TaskProjectPaths): string {
  const project = raTaskProject(task)
  const state = useAppStore.getState()
  const matches = (name: string, path: string): boolean =>
    name.toLowerCase() === project.toLowerCase() ||
    path.replaceAll('\\', '/').split('/').filter(Boolean).at(-1)?.toLowerCase() ===
      project.toLowerCase()
  const candidates = new Set([
    ...state.repos
      .filter(
        (repo) => getRepoExecutionHostId(repo) === 'local' && matches(repo.displayName, repo.path)
      )
      .map((repo) => repo.path),
    ...selectFolderWorkspaces(state)
      .filter(
        (folder) =>
          getFolderWorkspaceHostId(folder, state.projectGroups) === 'local' &&
          matches(folder.name, folder.folderPath)
      )
      .map((folder) => folder.folderPath)
  ])
  if (candidates.size === 1) return [...candidates][0]
  if (project === TASK_PROJECT_NAMES[task.company])
    return taskProjectPath(root, paths, task.company)
  throw new Error(`The project ${project} needs an unambiguous workspace before an agent can run.`)
}

export function linkRaTaskAgent(id: string, taskId: string, startedAt = Date.now()): void {
  taskLinks.set(id, { taskId, startedAt })
}

export function getRaTaskAgentLink(id: string): TaskLink | undefined {
  return taskLinks.get(id)
}

export function getRaTaskLaunch(
  taskId: string
): { agent: TuiAgent; startedAt: number } | undefined {
  return taskLaunches.get(taskId)
}

export async function prepareRaTaskWorkspace(path: string): Promise<string> {
  const state = useAppStore.getState()
  const normalized = normalizeRuntimePathForComparison(path)
  const matches = (candidate: string) => normalizeRuntimePathForComparison(candidate) === normalized
  const folder = selectFolderWorkspaces(state).find(
    (row) =>
      matches(row.folderPath) && getFolderWorkspaceHostId(row, state.projectGroups) === 'local'
  )
  if (folder) {
    return folderWorkspaceKey(folder.id)
  }
  const existing = state.repos.find(
    (row) => matches(row.path) && getRepoExecutionHostId(row) === 'local'
  )
  const repo = existing ?? (await state.addRepoPath(path, 'folder', { runtimeEnvironmentId: null }))
  if (!repo) {
    throw new Error('Could not open the mapped project folder. Check its path in Settings.')
  }
  const resolveRoot = () =>
    useAppStore
      .getState()
      .allWorktrees()
      .find(
        (row) => row.repoId === repo.id && (row.hostId ?? 'local') === 'local' && matches(row.path)
      )
  let worktree = resolveRoot()
  if (!worktree) {
    await state.fetchWorktrees(repo.id, { executionHostId: 'local' })
    worktree = resolveRoot()
  }
  if (!worktree) {
    throw new Error('Could not find a workspace at the mapped project path.')
  }
  return worktree.id
}

export async function launchRaTaskAgent(
  taskId: string,
  worktreeId: string,
  agent: TuiAgent,
  prompt: string
): Promise<void> {
  const startedAt = Date.now()
  const outcome = launchAgentInNewTabWithOutcome(
    {
      requestId: createNonSecureContextUuid(),
      worktreeId,
      workspaceExecutionHostId: 'local',
      agent,
      prompt,
      promptDelivery: 'submit-after-ready',
      launchSource: 'task_page',
      presentsRefusal: true,
      beforeSurfaceOpen: () =>
        activateAndRevealWorkspace(worktreeId, {
          executionHostId: 'local',
          providesInitialSurface: true
        }) !== false
    },
    false
  )
  if (outcome && 'refused' in outcome) {
    throw new Error(
      outcome.recovery ?? 'Could not start the selected agent. The task is in flight.'
    )
  }
  const settlement = await settleAgentTabLaunch(outcome)
  if (
    settlement.kind !== 'terminal' &&
    settlement.kind !== 'structured' &&
    settlement.kind !== 'visibility-unknown'
  ) {
    throw new Error('Could not open the selected agent. The task is in flight.')
  }
  if (outcome?.surface.kind === 'local-terminal' || outcome?.surface.kind === 'local-chat') {
    linkRaTaskAgent(outcome.surface.tabId, taskId, startedAt)
  }
  if (settlement.kind === 'structured' || settlement.kind === 'visibility-unknown') {
    linkRaTaskAgent(settlement.sessionId, taskId, startedAt)
  }
  taskLaunches.set(taskId, { agent, startedAt })
}
