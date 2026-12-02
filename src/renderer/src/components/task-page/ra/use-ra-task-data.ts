// RA: Read the task source and merge its rows with Orca's live agent feeds.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useAppStore } from '@/store'
import { getRaTaskCache } from '@/store/slices/ui/ra-task-cache'
import { useAllAgentPaneThreads } from '@/components/activity/threads/use-agent-pane-threads'
import { activityThreadStatusId } from '@/components/activity/threads/activity-thread-presentation'
import { useNow, useNowSnapshot } from '@/lib/window-activity/use-now'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { selectVisibleAgentOrchestration } from '@/runtime/agent-orchestration/visible-agent-orchestration'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import { structuredAgentSessionTargetForTab } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { useRuntimeStatusByEnvironmentId } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import {
  taskDay,
  raTaskStuckMinutes,
  raTaskProject,
  type RaTasksApi,
  type TaskProjectPaths,
  type TaskSnapshot
} from '../../../../../shared/ra-tasks'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import type { OrchestrationFleetWorker } from '../../../../../shared/orchestration/fleet/orchestration-fleet-projection'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import {
  mergeRaTasks,
  raLiveStatus,
  raWorkspaceProject,
  taskCompanyForPaths,
  type RaDispatch
} from './ra-task-list'
import { raFleetAsks, raStatusAsks } from './ra-task-agent-evidence'
import {
  raOutputKey,
  useRaTaskOutput,
  useRaTaskReview,
  type RaReviewRead
} from './use-ra-task-run-evidence'
import { getRaTaskAgentLink } from './ra-task-workspace'
import { raTaskIdFromBrief } from './ra-task-start'

const EMPTY_PATHS: TaskProjectPaths = {}
const LOCAL = { kind: 'local' } as const

export function useRaTaskSnapshot(api: RaTasksApi) {
  const cache = getRaTaskCache(api)
  const { snapshot, readError: readFailure } = useSyncExternalStore(
    cache.subscribe,
    cache.getSnapshot
  )
  const readError =
    readFailure == null ? '' : (readIpcErrorDetail(readFailure) ?? String(readFailure))
  const [actionError, setActionError] = useState('')
  const [pending, setPending] = useState(false)
  const inFlight = useRef(false)
  const today = useNowSnapshot(30_000, taskDay)
  const { refresh } = cache

  useEffect(() => api.onChanged(refresh), [api, refresh])
  useEffect(() => {
    refresh()
  }, [refresh, today])
  useEffect(() => installWindowVisibilityInterval({ run: refresh, intervalMs: 30_000 }), [refresh])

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
  createdAt?: string
  pendingApproval?: boolean
  pendingInput?: boolean
  projection?: Pick<
    OrchestrationFleetWorker,
    'stage' | 'provider' | 'workspace' | 'liveness' | 'attention' | 'outcome'
  >
}
type RuntimeTaskRow = {
  id: string
  display_name: string | null
  task_title: string | null
  spec: string
  created_at: string
}

async function readRaDispatches(
  target: RuntimeClientTarget,
  openTasks: ReadonlySet<string>,
  showTitles: boolean
): Promise<RaDispatch[]> {
  const result = await callRuntimeRpc<{ workers: WorkerListRow[] }>(
    target,
    'orchestration.workerList',
    {},
    { background: true }
  )
  const workers = result.workers.filter(
    (worker) => openTasks.has(worker.taskId) || activeDispatch(worker)
  )
  const runs = showTitles
    ? [...new Set(workers.filter(activeDispatch).map((worker) => worker.runId))]
    : []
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
    const createdAt = Date.parse(worker.createdAt ?? task?.created_at ?? '')
    const projection = worker.projection
    const pending = raFleetAsks(activeDispatch(worker) ? projection?.attention : undefined)
    const status =
      projection?.outcome === 'stopped'
        ? 'stopped'
        : projection?.outcome === 'failed' ||
            worker.dispatchStatus === 'failed' ||
            worker.dispatchStatus === 'circuit_broken'
          ? 'failed'
          : projection?.outcome === 'succeeded'
            ? 'done'
            : projection?.liveness?.verdict === 'exited'
              ? 'stopped'
              : raLiveStatus(projection?.stage.activity)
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
      status,
      evidence: {
        approval:
          activeDispatch(worker) &&
          (pending.approval ||
            worker.pendingApproval ||
            (projection?.stage.activity === 'blocked' && !pending.input && !worker.pendingInput)),
        input: activeDispatch(worker) && (pending.input || worker.pendingInput),
        lastOutputAt: projection?.stage.modelWait?.since
      }
    }
  })
}

function activeDispatch(worker: WorkerListRow): boolean {
  return (
    (worker.dispatchStatus === 'dispatched' || worker.dispatchStatus === 'pending') &&
    worker.projection?.liveness?.verdict !== 'exited'
  )
}

function useRaDispatches(openTaskIds: string): {
  dispatches: RaDispatch[]
  dispatchError: boolean
} {
  const [dispatches, setDispatches] = useState<RaDispatch[]>([])
  const [dispatchError, setError] = useState(false)
  const showTitles = useAppStore(
    (state) => state.activeView === 'tasks' && (state.taskPageData.taskSource ?? 'ra') === 'ra'
  )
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
        const openTasks = new Set<string>(JSON.parse(openTaskIds))
        const results = await Promise.allSettled([
          readRaDispatches(LOCAL, openTasks, showTitles),
          ...environmentIds.map((environmentId) =>
            readRaDispatches({ kind: 'environment', environmentId }, openTasks, showTitles)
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
    const stop = installWindowVisibilityInterval({
      run: () => void read(),
      intervalMs: 5_000,
      slowWhileUnfocused: true
    })
    const unsubscribe = window.api.runtime.onOrchestrationSessionWorkersChanged?.(() => void read())
    return () => {
      current = false
      stop()
      unsubscribe?.()
    }
  }, [reachableIds, openTaskIds, showTitles])
  return { dispatches, dispatchError }
}

export function useRaTaskRows(snapshot: TaskSnapshot | undefined) {
  const now = useNow(30_000)
  const taskPaths = useAppStore((state) => state.settings?.raTaskProjectPaths) ?? EMPTY_PATHS
  const stuckMinutes = useAppStore((state) =>
    raTaskStuckMinutes(state.settings?.raTaskStuckMinutes)
  )
  const metadata = useAppStore((state) => state.settings?.raTaskMetadata)
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  const visibleContexts = useAppStore(selectVisibleAgentOrchestration)
  const {
    allThreads,
    storeData: { structuredTabs: tabs }
  } = useAllAgentPaneThreads()
  const { dispatches, dispatchError } = useRaDispatches(
    JSON.stringify(snapshot?.open.map(({ id }) => id).sort() ?? [])
  )
  const root = snapshot?.workspaceRoot ?? ''
  const projects = useMemo(
    () => [
      ...new Set([...(snapshot?.open ?? []), ...(snapshot?.completed ?? [])].map(raTaskProject))
    ],
    [snapshot]
  )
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
  const candidates = useMemo(() => {
    const state = useAppStore.getState()
    const tabsById = new Map(tabs.map((tab) => [tab.id, tab]))
    return allThreads.flatMap((thread) => {
      const entry = thread.currentAgentEntry ?? thread.paneEntry
      if (!entry || entry.restoredUnconfirmed || entry.sessionBoundary) {
        return []
      }
      const chatTab = tabsById.get(thread.tab.id)
      const link =
        getRaTaskAgentLink(thread.paneKey) ??
        getRaTaskAgentLink(thread.tab.id) ??
        (chatTab ? getRaTaskAgentLink(chatTab.entityId) : undefined)
      const context = visibleContexts[thread.paneKey] ?? entry.orchestration
      const taskId = link?.taskId ?? raTaskIdFromBrief(entry.prompt) ?? context?.taskId
      const statusId = activityThreadStatusId(thread)
      const status =
        context?.dispatchStatus === 'failed' || context?.dispatchStatus === 'circuit_broken'
          ? 'failed'
          : raLiveStatus(
              thread.currentAgentEntry || entry.state === 'done' ? statusId : entry.state
            )
      if (!thread.currentAgentEntry && !thread.latestEvent?.agentAlive && !taskId) {
        return []
      }
      const chatTarget = chatTab ? structuredAgentSessionTargetForTab(state, chatTab) : null
      const chat =
        chatTab && chatTarget ? { target: chatTarget, sessionId: chatTab.entityId } : undefined
      const terminalTarget = chatTab
        ? null
        : ipcOrRuntimeTargetForHostId(thread.worktree.hostId ?? LOCAL_EXECUTION_HOST_ID)
      const output =
        terminalTarget && status === 'working'
          ? { target: terminalTarget, worktreeId: thread.tab.worktreeId }
          : undefined
      return [
        {
          entry,
          chat,
          output,
          live: Boolean(thread.currentAgentEntry),
          context,
          pane: {
            key: thread.paneKey,
            tabId: thread.tab.id,
            worktreeId: thread.tab.worktreeId,
            hostId: thread.worktree.hostId,
            agent: thread.agentType,
            title: thread.paneTitle,
            company: taskCompanyForPaths(root, taskPaths, thread.repo?.path, thread.worktree.path),
            project: raWorkspaceProject(
              taskCompanyForPaths(root, taskPaths, thread.repo?.path, thread.worktree.path),
              projects,
              thread.repo?.path ?? thread.worktree.path,
              thread.repo?.displayName
            ),
            status,
            startedAt: link?.startedAt ?? entry.turnStartedAt ?? entry.stateStartedAt,
            finishedAt: status === 'done' ? entry.stateStartedAt : undefined,
            taskId,
            dispatchId: context?.dispatchId,
            runId: context?.orchestrationRunId,
            taskTitle: context?.taskTitle ?? context?.displayName
          }
        }
      ]
    })
  }, [allThreads, tabs, visibleContexts, root, taskPaths, projects])
  const dispatchOutput = dispatches.flatMap((dispatch) =>
    dispatch.target && dispatch.terminalHandle && dispatch.status === 'working'
      ? [
          {
            id: dispatch.id,
            scope: { target: dispatch.target, terminalHandle: dispatch.terminalHandle }
          }
        ]
      : []
  )
  const outputByPane = useRaTaskOutput([
    ...candidates.flatMap(({ output }) => (output ? [output] : [])),
    ...dispatchOutput.map(({ scope }) => scope)
  ])
  const dispatchClocks = new Map(
    dispatchOutput.map(
      ({ id, scope }) => [id, outputByPane.get(raOutputKey(scope, scope.terminalHandle))] as const
    )
  )
  const reviews: RaReviewRead[] = []
  const panes = candidates.flatMap(({ entry, chat, output, live, context, pane }) => {
    const feed = chat ? getStructuredAgentSessionStatusFeed(chat.target) : null
    const summary = chat ? feed?.getSnapshot().get(chat.sessionId) : undefined
    const chatLive = chat && feed?.getSessionObservation(chat.sessionId) === 'live'
    const outputAt = output ? outputByPane.get(raOutputKey(output, pane.key)) : undefined
    const turnStartedAt = entry.turnStartedAt ?? entry.stateStartedAt
    const lastOutputAt = chatLive
      ? summary?.updatedAt
      : outputAt === null
        ? turnStartedAt
        : outputAt
    const status =
      !live && pane.status !== 'failed' && entry.state !== 'done' && lastOutputAt === undefined
        ? 'unknown'
        : pane.status
    if (!live && status === 'unknown' && !pane.taskId) {
      return []
    }
    const finishedAt = summary?.statusStartedAt ?? entry.turnEndedAt
    const review =
      status === 'done' && chat && finishedAt != null ? { ...chat, finishedAt } : undefined
    if (review) {
      reviews.push(review)
    }
    const fleet = raFleetAsks(context?.attention)
    const asks = live && status === 'waiting' ? raStatusAsks(entry) : undefined
    return [
      {
        pane: {
          ...pane,
          status,
          evidence: {
            approval: Boolean(
              fleet.approval || asks?.approval || (chatLive && summary?.awaitsApproval)
            ),
            input: Boolean(
              fleet.input ||
              asks?.input ||
              (chatLive && (summary?.awaitsAnswer || summary?.awaitsBlockingQuestion))
            ),
            lastOutputAt:
              lastOutputAt === undefined ? undefined : Math.max(lastOutputAt, turnStartedAt)
          }
        },
        review
      }
    ]
  })
  const changed = useRaTaskReview(reviews)
  const rows = mergeRaTasks(
    snapshot,
    panes.map(({ pane, review }) => ({
      ...pane,
      evidence: { ...pane.evidence, hasChanges: review && changed.has(JSON.stringify(review)) }
    })),
    dispatches.map((dispatch) => {
      const workspace = useAppStore
        .getState()
        .allWorktrees()
        .find((row) => row.id === dispatch.workspaceId)
      const folder = selectFolderWorkspaces(useAppStore.getState()).find(
        (row) => folderWorkspaceKey(row.id) === dispatch.workspaceId
      )
      const project = raWorkspaceProject(
        companyForWorkspace(dispatch.workspaceId),
        projects,
        workspace?.path ?? folder?.folderPath
      )
      const outputAt = dispatchClocks.get(dispatch.id)
      return outputAt === undefined
        ? { ...dispatch, project }
        : {
            ...dispatch,
            project,
            evidence: {
              ...dispatch.evidence,
              lastOutputAt: Math.max(outputAt ?? 0, dispatch.startedAt ?? 0) || undefined
            }
          }
    }),
    companyForWorkspace,
    { now, stuckMinutes, metadata }
  )
  return {
    rows,
    now,
    taskPaths,
    dispatchError,
    activeCompany: companyForWorkspace(activeWorktreeId ?? undefined)
  }
}
