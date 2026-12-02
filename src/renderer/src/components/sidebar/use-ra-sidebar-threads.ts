import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useAllAgentPaneThreads } from '@/components/activity/threads/use-agent-pane-threads'
import { getActivityThreadInputs } from '@/components/activity/threads/activity-thread-projection'
import { getRaTaskCache } from '@/store/slices/ui/ra-task-cache'
import { findRepoForHost } from '@/store/repos/repo-host-identity'
import { useAppStore } from '@/store'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { useTranslate } from '@/i18n/use-translate'
import { projectedStructuredChatTabName } from '@/runtime/native-chat/naming/structured-chat-tab-name'
import {
  getRepoExecutionHostId,
  getWorktreeExecutionHostId,
  getSettingsFocusedExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { chatPaneKey } from '../../../../shared/agent-session/view/structured-agent-session-projection'
import { taskDay, type TaskSnapshot } from '../../../../shared/ra-tasks'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../shared/worktree/types'
import { sidebarProject, SIDEBAR_PROJECTS, WORKSPACE_PROJECT } from './ra-sidebar-projects'
import { sidebarThreadStatus, sortSidebarThreads, type SidebarThread } from './ra-sidebar-threads'
import { useRaSidebarWorkers } from './use-ra-sidebar-workers'

const EMPTY_TASK_CACHE: { snapshot?: TaskSnapshot } = {}
const readEmptyTaskCache = () => EMPTY_TASK_CACHE
const subscribeEmptyTaskCache = () => () => {}

function useSidebarTaskSnapshot() {
  const api = window.api?.raTasks
  const cache = api ? getRaTaskCache(api) : null
  const today = useNowSnapshot(30_000, taskDay)
  const { snapshot } = useSyncExternalStore(
    cache?.subscribe ?? subscribeEmptyTaskCache,
    cache?.getSnapshot ?? readEmptyTaskCache
  )
  useEffect(() => {
    if (!api || !cache) {
      return
    }
    cache.refresh()
    return api.onChanged(cache.refresh)
  }, [api, cache, today])
  return snapshot
}

type ActivityStoreData = ReturnType<typeof useAllAgentPaneThreads>['storeData']

function projectForRepo(repo: Repo, groups: ActivityStoreData['projectGroups']) {
  const project = sidebarProject({ id: repo.id, name: repo.displayName, path: repo.path })
  const group = groups.find((entry) => entry.id === repo.projectGroupId)
  if (!group || project.id !== repo.id) {
    return project
  }
  return sidebarProject({ id: group.id, name: group.name, path: group.parentPath ?? undefined })
}

function workspaceForThread(
  worktree: Worktree,
  repo: Repo | null,
  storeData: ActivityStoreData,
  defaultHostId: ExecutionHostId
) {
  const hostId = getWorktreeExecutionHostId(worktree, repo ?? undefined, defaultHostId)
  const folder = storeData.folderWorkspaces.find(
    (item) =>
      folderWorkspaceKey(item.id) === worktree.id &&
      (!item.executionHostId || item.executionHostId === hostId)
  )
  const group = storeData.projectGroups.find((item) => item.id === folder?.projectGroupId)
  const owner = group
    ? { id: group.id, name: group.name, path: folder?.folderPath ?? group.parentPath ?? undefined }
    : { id: worktree.id, name: worktree.displayName, path: worktree.path }
  return {
    id: worktree.id,
    hostId,
    name: worktree.displayName,
    project: repo ? projectForRepo(repo, storeData.projectGroups) : sidebarProject(owner)
  }
}

export function useRaSidebarThreads() {
  const t = useTranslate()
  const { allThreads, storeData } = useAllAgentPaneThreads()
  const snapshot = useSidebarTaskSnapshot()
  const workers = useRaSidebarWorkers()
  const knownWorktree = useAppStore((state) => state.getKnownWorktreeById)
  const defaultHostId = useAppStore((state) => getSettingsFocusedExecutionHostId(state.settings))
  const names = getActivityThreadInputs('all').chatNames

  const catalog = useMemo(() => {
    const projects = new Map(SIDEBAR_PROJECTS.map((project) => [project.id, project]))
    for (const repo of storeData.repos) {
      if (!repo.hiddenAt) {
        const project = projectForRepo(repo, storeData.projectGroups)
        projects.set(project.id, project)
      }
    }
    for (const group of storeData.projectGroups) {
      const project = sidebarProject({
        id: group.id,
        name: group.name,
        path: group.parentPath ?? undefined
      })
      projects.set(project.id, project)
    }
    return projects
  }, [storeData.repos, storeData.projectGroups])

  const threads = useMemo(() => {
    const projected = new Map<string, SidebarThread>()
    const visibleDispatchIds = new Set<string>()
    for (const thread of allThreads) {
      const entry = thread.currentAgentEntry ?? thread.paneEntry ?? thread.latestEvent?.entry
      const dispatch =
        storeData.runtimeAgentOrchestrationByPaneKey[thread.paneKey] ?? entry?.orchestration
      if (dispatch?.dispatchId) {
        visibleDispatchIds.add(dispatch.dispatchId)
      }
      projected.set(thread.paneKey, {
        id: thread.paneKey,
        title: thread.paneTitle,
        workspace: workspaceForThread(thread.worktree, thread.repo, storeData, defaultHostId),
        updatedAt: Math.max(
          thread.latestTimestamp,
          entry?.evidenceObservedAt ?? entry?.updatedAt ?? 0
        ),
        status: sidebarThreadStatus(thread.currentAgentState ?? entry?.state),
        taskId: dispatch?.taskId,
        dispatchId: dispatch?.dispatchId,
        destination: { kind: 'pane', key: thread.paneKey, tabId: thread.tab.id }
      })
    }
    for (const tab of storeData.structuredTabs) {
      const key = chatPaneKey(tab.entityId)
      if (projected.has(key)) {
        continue
      }
      const worktree = knownWorktree(tab.worktreeId, tab.executionHostId)
      if (!worktree) {
        continue
      }
      const hostId = tab.executionHostId ?? worktree.hostId ?? defaultHostId
      const repo = findRepoForHost(storeData.repos, worktree.repoId, { hostId })
      projected.set(key, {
        id: key,
        title: projectedStructuredChatTabName(tab, names),
        workspace: workspaceForThread(worktree, repo, storeData, hostId),
        updatedAt: tab.createdAt,
        status: 'done',
        destination: { kind: 'pane', key, tabId: tab.id }
      })
    }
    for (const worker of workers) {
      if (visibleDispatchIds.has(worker.id)) {
        continue
      }
      const id = `dispatch:${worker.id}`
      const target = worker.target
      const hostId: ExecutionHostId =
        target.kind === 'environment' ? `runtime:${target.environmentId}` : 'local'
      const worktree = worker.workspaceId ? knownWorktree(worker.workspaceId, hostId) : undefined
      const repo = worktree ? findRepoForHost(storeData.repos, worktree.repoId, { hostId }) : null
      const workspace = worktree
        ? workspaceForThread(worktree, repo, storeData, hostId)
        : {
            id: worker.workspaceId ?? '',
            name: WORKSPACE_PROJECT.name,
            hostId,
            project: WORKSPACE_PROJECT
          }
      projected.set(id, {
        id,
        title: worker.title || t('ra.sidebar.untitledWorker', 'Untitled worker'),
        workspace,
        updatedAt: worker.updatedAt,
        status: worker.status,
        taskId: worker.taskId,
        dispatchId: worker.id,
        destination: { kind: 'worker', dispatchId: worker.id, target, host: worker.host }
      })
    }
    return sortSidebarThreads([...projected.values()])
  }, [allThreads, defaultHostId, knownWorktree, names, storeData, t, workers])

  const workspaces = useMemo(
    () =>
      storeData.repos
        .flatMap((repo) => {
          if (repo.hiddenAt) {
            return []
          }
          const repoHost = getRepoExecutionHostId(repo)
          return (storeData.worktreesByRepo[repo.id] ?? [])
            .filter(
              (worktree) =>
                !worktree.isArchived && (!worktree.hostId || worktree.hostId === repoHost)
            )
            .map((worktree) => workspaceForThread(worktree, repo, storeData, repoHost))
        })
        .concat(
          storeData.folderWorkspaces.flatMap((folder) => {
            const worktree = folder.isArchived
              ? undefined
              : knownWorktree(folderWorkspaceKey(folder.id), folder.executionHostId ?? undefined)
            return worktree ? [workspaceForThread(worktree, null, storeData, defaultHostId)] : []
          })
        ),
    [defaultHostId, storeData, knownWorktree]
  )

  const projects = useMemo(() => {
    const byId = new Map(catalog)
    for (const workspace of workspaces) {
      byId.set(workspace.project.id, workspace.project)
    }
    for (const thread of threads) {
      byId.set(thread.workspace.project.id, thread.workspace.project)
    }
    return [...byId.values()]
  }, [catalog, threads, workspaces])

  const awaiting = new Set(
    snapshot?.open
      .filter((task) => task.owner === 'RA' && task.state !== 'blocked')
      .map((task) => task.id)
  )
  for (const thread of threads) {
    if (thread.status === 'waiting') {
      awaiting.add(thread.taskId ?? thread.dispatchId ?? thread.id)
    }
  }
  return { projects, threads, workspaces, awaiting: awaiting.size }
}
