import { useEffect, useState } from 'react'
import { useRuntimeStatusByEnvironmentId } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { OrchestrationFleetWorker } from '../../../../shared/orchestration/fleet/orchestration-fleet-projection'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { sidebarThreadStatus, type SidebarThread } from './ra-sidebar-threads'

type WorkerListRow = {
  dispatchId: string
  taskId: string
  runId: string
  workerState: string
  dispatchStatus: string
  projection?: Pick<
    OrchestrationFleetWorker,
    'evidence' | 'host' | 'workspace' | 'stage' | 'liveness'
  >
}

type WorkerTask = {
  id: string
  display_name: string | null
  task_title: string | null
  spec: string
  created_at: string
  updated_at: string
}

export type SidebarWorker = {
  id: string
  taskId: string
  title: string | undefined
  workspaceId: string | undefined
  status: SidebarThread['status']
  updatedAt: number | null
  target: RuntimeClientTarget
  host: 'local' | 'remote' | undefined
}

const LOCAL = { kind: 'local' } as const

async function readWorkers(target: RuntimeClientTarget): Promise<SidebarWorker[]> {
  const { workers } = await callRuntimeRpc<{ workers: WorkerListRow[] }>(
    target,
    'orchestration.workerList',
    {},
    { background: true }
  )
  const dispatched = workers.filter(
    ({ workerState, dispatchStatus }) =>
      workerState !== 'unsupervised' || dispatchStatus === 'dispatched'
  )
  const runs = [...new Set(dispatched.map((worker) => worker.runId))]
  const tasks = await Promise.allSettled(
    runs.map(async (run) => {
      const { tasks: rows } = await callRuntimeRpc<{ tasks: WorkerTask[] }>(
        target,
        'orchestration.taskList',
        { run, brief: true },
        { background: true }
      )
      return [run, new Map(rows.map((row) => [row.id, row]))] as const
    })
  )
  const tasksByRun = new Map(
    tasks.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
  )
  return dispatched.map(({ dispatchId, runId, taskId, projection, dispatchStatus }) => {
    const task = tasksByRun.get(runId)?.get(taskId)
    const taskTime = task ? Date.parse(task.updated_at || task.created_at) : Number.NaN
    const activity = projection?.stage.activity
    const running =
      (dispatchStatus === 'dispatched' || dispatchStatus === 'pending') &&
      projection?.liveness.verdict !== 'exited'
    return {
      id: dispatchId,
      taskId,
      title: task?.display_name || task?.task_title || task?.spec.split('\n')[0],
      workspaceId: projection?.workspace?.id,
      status:
        running && (!activity || activity === 'unknown')
          ? 'working'
          : sidebarThreadStatus(running ? activity : 'done'),
      updatedAt:
        projection?.evidence.lastObservedAt ?? (Number.isFinite(taskTime) ? taskTime : null),
      target,
      host: projection?.host.kind
    }
  })
}

export function useRaSidebarWorkers(): readonly SidebarWorker[] {
  const inventory = useRuntimeStatusByEnvironmentId()
  const reachableIds = [...inventory]
    .filter(([, status]) => status.snapshot?.transport === 'ready')
    .map(([id]) => id)
    .sort()
    .join('\n')
  const [workers, setWorkers] = useState<SidebarWorker[]>([])
  useEffect(() => {
    if (!window.api?.runtime) {
      return
    }
    const targets: RuntimeClientTarget[] = [
      ...(reachableIds ? reachableIds.split('\n') : []).map((environmentId) => ({
        kind: 'environment' as const,
        environmentId
      })),
      LOCAL
    ]
    let disposed = false
    let reading = false
    let refreshPending = false
    async function read(): Promise<void> {
      if (reading) {
        refreshPending = true
        return
      }
      reading = true
      do {
        refreshPending = false
        const results = await Promise.allSettled(targets.map(readWorkers))
        const byDispatch = new Map<string, SidebarWorker>()
        for (const result of results) {
          if (result.status === 'fulfilled') {
            for (const worker of result.value) {
              const previous = byDispatch.get(worker.id)
              if (!previous || (previous.host === 'remote' && worker.host === 'local')) {
                byDispatch.set(worker.id, worker)
              }
            }
          }
        }
        if (!disposed) {
          setWorkers([...byDispatch.values()])
        }
      } while (!disposed && refreshPending)
      reading = false
    }
    void read()
    const poll = window.setInterval(() => void read(), 15_000)
    const unsubscribe = window.api.runtime.onOrchestrationSessionWorkersChanged?.(() => void read())
    return () => {
      disposed = true
      window.clearInterval(poll)
      unsubscribe?.()
    }
  }, [reachableIds])
  return workers
}
