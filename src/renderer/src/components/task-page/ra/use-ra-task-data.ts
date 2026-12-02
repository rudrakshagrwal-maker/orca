// RA: Read the task source and merge its rows with Orca's live agent feeds.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useAppStore } from '@/store'
import { getRaTaskCache } from '@/store/slices/ui/ra-task-cache'
import { useAllAgentPaneThreads } from '@/components/activity/threads/use-agent-pane-threads'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { selectVisibleAgentOrchestration } from '@/runtime/agent-orchestration/visible-agent-orchestration'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { useRuntimeStatusByEnvironmentId } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import {
  taskDay,
  type RaTasksApi,
  type TaskProjectPaths,
  type TaskSnapshot
} from '../../../../../shared/ra-tasks'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import type { OrchestrationFleetWorker } from '../../../../../shared/orchestration/fleet/orchestration-fleet-projection'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { mergeRaTasks, raLiveStatus, taskCompanyForPaths, type RaDispatch } from './ra-task-list'
import { getRaTaskAgentLink } from './ra-task-workspace'
import { raTaskIdFromBrief } from './ra-task-start'

const EMPTY_PATHS: TaskProjectPaths = {}
const LOCAL = { kind: 'local' } as const

export function useRaTaskSnapshot(api: RaTasksApi) {
  const cache = getRaTaskCache(api)
  const { snapshot, readError: readFailure } = useSyncExternalStore(cache.subscribe, cache.getSnapshot)
  const readError = readFailure == null ? '' : (readIpcErrorDetail(readFailure) ?? String(readFailure))
  const [actionError, setActionError] = useState('')
  const [pending, setPending] = useState(false)
  const inFlight = useRef(false)
  const today = useNowSnapshot(30_000, taskDay)
  const { refresh } = cache

  useEffect(() => api.onChanged(refresh), [api, refresh])
  useEffect(() => {
    refresh()
  }, [refresh, today])

  async function mutate<T>(run: () => Promise<T>): Promise<T | undefined> {
    if (inFlight.current) {
      return undefined
    }
    inFlight.current = true
    setPending(true)
    setActionError('')
    try {
      return await run()
    } catch (error) {
      setActionError(readIpcErrorDetail(error) ?? String(error))
      return undefined
    } finally {
      inFlight.current = false
      setPending(false)
      refresh()
    }
  }

  return { snapshot, readError, actionError, pending, refresh, mutate }
}

type WorkerListRow = {
  dispatchId: string
  taskId: string
  runId: string
  dispatchStatus: string
  agentTerminalHandle: string | null
  projection?: Pick<OrchestrationFleetWorker, 'stage' | 'provider' | 'workspace' | 'liveness'>
}
type RuntimeTaskRow = {
  id: string
  display_name: string | null
  task_title: string | null
  spec: string
  created_at: string
}

async function readRaDispatches(target: RuntimeClientTarget): Promise<RaDispatch[]> {
  const result = await callRuntimeRpc<{ workers: WorkerListRow[] }>(
    target,
    'orchestration.workerList',
    {},
    { background: true }
  )
  const workers = result.workers.filter(
    (worker) =>
      (worker.dispatchStatus === 'dispatched' || worker.dispatchStatus === 'pending') &&
      worker.projection?.liveness?.verdict !== 'exited'
  )
  const runs = [...new Set(workers.map((worker) => worker.runId))]
  const tasks = new Map<string, RuntimeTaskRow>()
  const results = await Promise.allSettled(
    runs.map(async (run) => {
      const list = await callRuntimeRpc<{ tasks: RuntimeTaskRow[] }>(
        target,
        'orchestration.taskList',
        { run, status: 'dispatched', brief: true },
        { background: true }
      )
      return [run, list.tasks] as const
    })
  )
  for (const result of results) {
    if (result.status === 'fulfilled') {
      const [run, rows] = result.value
      for (const task of rows) {
        tasks.set(`${run}:${task.id}`, task)
      }
    }
  }
  return workers.map((worker) => {
    const task = tasks.get(`${worker.runId}:${worker.taskId}`)
    const createdAt = task ? Date.parse(task.created_at) : Number.NaN
    return {
      id: worker.dispatchId,
      runId: worker.runId,
      taskId: worker.taskId,
      title: task?.display_name || task?.task_title || task?.spec.split('\n')[0],
      terminalHandle: worker.agentTerminalHandle ?? undefined,
      target,
      workspaceId: worker.projection?.workspace?.id,
      agent: worker.projection?.provider?.id,
      startedAt: Number.isFinite(createdAt) ? createdAt : null,
      status: raLiveStatus(worker.projection?.stage.activity)
    }
  })
}

function useRaDispatches(): { dispatches: RaDispatch[]; dispatchError: boolean } {
  const [dispatches, setDispatches] = useState<RaDispatch[]>([])
  const [dispatchError, setError] = useState(false)
  const inventory = useRuntimeStatusByEnvironmentId()
  const reachableIds = JSON.stringify(
    [...inventory]
      .filter(([, status]) => status.snapshot?.transport === 'ready')
      .map(([id]) => id)
      .sort()
  )
  useEffect(() => {
    let current = true
    let running = false
    async function read(): Promise<void> {
      if (running) {
        return
      }
      running = true
      try {
        const environmentIds: string[] = JSON.parse(reachableIds)
        const results = await Promise.allSettled([
          readRaDispatches(LOCAL),
          ...environmentIds.map((environmentId) =>
            readRaDispatches({ kind: 'environment', environmentId })
          )
        ])
        if (current) {
          const next = new Map<string, RaDispatch>()
          for (const result of results) {
            if (result.status === 'fulfilled') {
              for (const dispatch of result.value) {
                if (!next.has(dispatch.id) || dispatch.terminalHandle || dispatch.agent) {
                  next.set(dispatch.id, dispatch)
                }
              }
            }
          }
          setDispatches([...next.values()])
          setError(results.some((result) => result.status === 'rejected'))
        }
      } catch {
        if (current) {
          setError(true)
        }
      } finally {
        running = false
      }
    }
    void read()
    const interval = window.setInterval(() => void read(), 5_000)
    const unsubscribe = window.api.runtime.onOrchestrationSessionWorkersChanged?.(() => void read())
    return () => {
      current = false
      window.clearInterval(interval)
      unsubscribe?.()
    }
  }, [reachableIds])
  return { dispatches, dispatchError }
}

export function useRaTaskRows(snapshot: TaskSnapshot | undefined) {
  const taskPaths = useAppStore((state) => state.settings?.raTaskProjectPaths) ?? EMPTY_PATHS
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  const visibleContexts = useAppStore(selectVisibleAgentOrchestration)
  const { allThreads } = useAllAgentPaneThreads()
  const { dispatches, dispatchError } = useRaDispatches()
  const root = snapshot?.workspaceRoot ?? ''
  const companyForWorkspace = useCallback(
    (id: string | undefined) => {
      const state = useAppStore.getState()
      const worktree = state.allWorktrees().find((row) => row.id === id)
      const repo = state.repos.find((row) => row.id === worktree?.repoId)
      const folder = selectFolderWorkspaces(state).find((row) => folderWorkspaceKey(row.id) === id)
      return taskCompanyForPaths(root, taskPaths, worktree?.path, repo?.path, folder?.folderPath)
    },
    [root, taskPaths]
  )
  const rows = useMemo(
    () =>
      mergeRaTasks(
        snapshot,
        [...allThreads]
          .sort((a, b) => b.latestTimestamp - a.latestTimestamp)
          .flatMap((thread) => {
            const entry = thread.currentAgentEntry ?? thread.paneEntry
            const link = getRaTaskAgentLink(thread.paneKey) ?? getRaTaskAgentLink(thread.tab.id)
            if (
              !entry ||
              (!thread.currentAgentEntry &&
                !(entry.state === 'done' && thread.latestEvent?.agentAlive))
            ) {
              return []
            }
            const context = visibleContexts[thread.paneKey] ?? entry.orchestration
            return [
              {
                key: thread.paneKey,
                tabId: thread.tab.id,
                worktreeId: thread.tab.worktreeId,
                hostId: thread.worktree.hostId,
                agent: thread.agentType,
                title: thread.paneTitle,
                company: taskCompanyForPaths(
                  root,
                  taskPaths,
                  thread.repo?.path,
                  thread.worktree.path
                ),
                status: raLiveStatus(thread.currentAgentState ?? entry.state),
                startedAt: link?.startedAt ?? entry.turnStartedAt ?? entry.stateStartedAt,
                taskId: link?.taskId ?? raTaskIdFromBrief(entry.prompt) ?? context?.taskId,
                dispatchId: context?.dispatchId,
                runId: context?.orchestrationRunId,
                taskTitle: context?.taskTitle ?? context?.displayName
              }
            ]
          }),
        dispatches,
        companyForWorkspace
      ),
    [allThreads, snapshot, visibleContexts, root, taskPaths, dispatches, companyForWorkspace]
  )
  return {
    rows,
    taskPaths,
    dispatchError,
    activeCompany: companyForWorkspace(activeWorktreeId ?? undefined)
  }
}
