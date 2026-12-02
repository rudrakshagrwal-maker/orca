import { useAppStore } from '@/store/index'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { isPairedWebClientWindow } from '../chrome/desktop-window-chrome'
import { isWebClientLocation } from '../platform/web-client-location'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { workspaceIsProvenLocal } from '@/lib/workspace/ownership/recorded-workspace-owner'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../../../shared/execution-host/execution-host'
import { parseAgentStatusPaneIdentity } from '../../../../shared/agent-status/identity/agent-status-worktree-attribution'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { parseWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'

const WORKSPACE_PATH = 'C:\\Users\\Rudraksh\\Documents\\Workspace'

function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

// RA: Open the local Workspace checkout after the desktop has restored its host-owned surfaces.
export async function openRaWorkspaceAtStartup(isCancelled: () => boolean): Promise<void> {
  if (
    isCancelled() ||
    getShortcutPlatform() !== 'win32' ||
    isPairedWebClientWindow() ||
    isWebClientLocation()
  ) {
    return
  }
  const state = useAppStore.getState()
  const repo =
    state.repos.find(
      (candidate) =>
        getRepoExecutionHostId(candidate) === LOCAL_EXECUTION_HOST_ID &&
        normalizePath(candidate.path) === normalizePath(WORKSPACE_PATH)
    ) ??
    (await state.addRepoPath(WORKSPACE_PATH, 'git', {
      displayName: 'Workspace',
      runtimeEnvironmentId: null
    }))
  if (!repo || isCancelled()) {
    return
  }
  await state.fetchWorktrees(repo.id, { executionHostId: LOCAL_EXECUTION_HOST_ID })
  const workspace = selectWorktreesByRepo(useAppStore.getState())[repo.id]?.find(
    (candidate) =>
      candidate.isMainWorktree &&
      (candidate.hostId ?? LOCAL_EXECUTION_HOST_ID) === LOCAL_EXECUTION_HOST_ID
  )
  if (!workspace || isCancelled()) {
    return
  }

  const [{ activateAndRevealWorkspaceWithOutcome }, { dispatchWorkspaceTabCommand }] =
    await Promise.all([
      import('@/lib/workspace/activation/worktree-activation'),
      import('@/lib/workspace/tabs/workspace-tab-commands')
    ])
  if (isCancelled()) {
    return
  }
  const freshStart = await window.api.app.claimFreshStartOnLaunch?.()
  if (isCancelled()) {
    return
  }
  if (freshStart) {
    const current = useAppStore.getState()
    const workerTabIds = new Set(
      Object.keys(current.runtimeAgentOrchestrationByPaneKey)
        .map((paneKey) => parseAgentStatusPaneIdentity(paneKey)?.tabId)
        .filter((tabId) => tabId !== undefined)
    )
    // Bot homes and remote hosts keep their previous surfaces and lifecycle authority.
    for (const [worktreeId, tabs] of Object.entries(state.unifiedTabsByWorktree)) {
      if (
        parseWorkspaceKey(worktreeId)?.type === 'folder' ||
        !workspaceIsProvenLocal(current, worktreeId)
      ) {
        continue
      }
      for (const tab of tabs) {
        if (
          tab.contentType === 'room' ||
          workerTabIds.has(tab.entityId) ||
          (tab.executionHostId && tab.executionHostId !== LOCAL_EXECUTION_HOST_ID)
        ) {
          continue
        }
        dispatchWorkspaceTabCommand({
          type: 'close',
          target: { kind: 'tab', worktreeId, tabId: tab.id },
          bulk: true
        })
      }
    }
  }

  const activation = activateAndRevealWorkspaceWithOutcome(workspace.id, {
    executionHostId: LOCAL_EXECUTION_HOST_ID,
    runtimeEnvironmentId: null,
    showWorkspaceList: true,
    providesInitialSurface: freshStart === true
  })
  if (freshStart && 'opened' in activation && !isCancelled()) {
    const { launchAgentInNewTabWithOutcome } =
      await import('@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab')
    if (!isCancelled()) {
      launchAgentInNewTabWithOutcome({
        requestId: createNonSecureContextUuid(),
        agent: 'claude',
        requestedSurface: 'terminal',
        worktreeId: workspace.id,
        workspaceExecutionHostId: LOCAL_EXECUTION_HOST_ID,
        selectedExecutionHostId: LOCAL_EXECUTION_HOST_ID,
        initialCwd: workspace.path,
        pendingActivationSpawn: true
      })
    }
  }
}
