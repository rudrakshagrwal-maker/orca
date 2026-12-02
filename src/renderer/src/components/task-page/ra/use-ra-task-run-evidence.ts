import { useEffect, useState } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type {
  AgentSessionHistoryRequest,
  AgentSessionHistoryResult
} from '../../../../../shared/agent-session/agent-session-wire'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { RuntimeTerminalListResultWithoutPreview } from '../../../../../shared/terminal/runtime/runtime-terminal-contracts'
import { raTurnHasChanges } from './ra-task-turn-changes'

export type RaOutputScope = { target: RuntimeClientTarget } & (
  | { worktreeId: string }
  | { terminalHandle: string }
)
export type RaReviewRead = { target: RuntimeClientTarget; sessionId: string; finishedAt: number }

export function raOutputKey(scope: RaOutputScope, paneKey: string): string {
  return JSON.stringify([scope, paneKey])
}

export function useRaTaskOutput(
  scopes: readonly RaOutputScope[]
): ReadonlyMap<string, number | null> {
  const requests = JSON.stringify([...new Set(scopes.map((scope) => JSON.stringify(scope)))].sort())
  const [output, setOutput] = useState<ReadonlyMap<string, number | null>>(() => new Map())
  useEffect(() => {
    const scopeKeys: string[] = JSON.parse(requests)
    if (scopeKeys.length === 0) {
      return
    }
    const controller = new AbortController()
    let running = false
    async function read(): Promise<void> {
      if (running) {
        return
      }
      running = true
      const results = await Promise.allSettled(
        scopeKeys.map(async (key) => {
          const scope: RaOutputScope = JSON.parse(key)
          const { terminals } = await callRuntimeRpc<RuntimeTerminalListResultWithoutPreview>(
            scope.target,
            'terminal.list',
            {
              ...('worktreeId' in scope
                ? { worktree: toRuntimeWorktreeSelector(scope.worktreeId) }
                : { handles: [scope.terminalHandle] }),
              includePreview: false,
              includeVisualLayouts: false
            },
            { signal: controller.signal, background: true }
          )
          return terminals.flatMap((row) =>
            row.connected && (!row.verdict || row.verdict === 'live')
              ? [
                  [
                    raOutputKey(
                      scope,
                      'terminalHandle' in scope
                        ? row.handle
                        : (row.recordedPaneKey ?? `${row.tabId}:${row.leafId}`)
                    ),
                    row.lastOutputAt
                  ] as const
                ]
              : []
          )
        })
      )
      running = false
      if (!controller.signal.aborted) {
        setOutput(
          new Map(results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])))
        )
      }
    }
    const stop = installWindowVisibilityInterval({ run: () => void read(), intervalMs: 15_000 })
    return () => {
      stop()
      controller.abort()
    }
  }, [requests])
  return output
}

export function useRaTaskReview(reads: readonly RaReviewRead[]): ReadonlySet<string> {
  const requests = JSON.stringify([...new Set(reads.map((read) => JSON.stringify(read)))].sort())
  const [results, setResults] = useState<ReadonlyMap<string, boolean>>(() => new Map())
  const requestKeys: string[] = JSON.parse(requests)
  const missing = JSON.stringify(requestKeys.filter((key) => !results.has(key)))
  useEffect(() => {
    const keys: string[] = JSON.parse(missing)
    if (keys.length === 0) {
      return
    }
    const controller = new AbortController()
    let running = false
    const read = (): void => {
      if (running) return
      running = true
      void Promise.allSettled(
        keys.map(async (key) => {
          const read: RaReviewRead = JSON.parse(key)
          return [key, await readRaTaskReview(read, controller.signal)] as const
        })
      ).then((settled) => {
        running = false
        if (!controller.signal.aborted) {
          setResults((previous) => {
            const requested: string[] = JSON.parse(requests)
            const next = new Map(
              requested.flatMap((key) =>
                previous.has(key) ? [[key, previous.get(key) === true] as const] : []
              )
            )
            for (const result of settled) {
              if (result.status === 'fulfilled') {
                next.set(...result.value)
              }
            }
            return next
          })
        }
      })
    }
    const stop = installWindowVisibilityInterval({ run: read, intervalMs: 30_000 })
    return () => {
      stop()
      controller.abort()
    }
  }, [missing, requests])
  return new Set([...results].filter(([, changed]) => changed).map(([key]) => key))
}

async function readRaTaskReview(
  { target, sessionId, finishedAt }: RaReviewRead,
  signal: AbortSignal
): Promise<boolean> {
  const read = (request: AgentSessionHistoryRequest) =>
    callRuntimeRpc<AgentSessionHistoryResult>(target, 'agentSession.history', request, {
      signal,
      background: true
    })
  let result = await read({ sessionId, direction: 'tail', limit: 100 })
  const latest = result.page.latestTurn
  if (
    latest?.turn.state !== 'completed' ||
    latest.turn.outcome !== 'success' ||
    latest.turn.completedAt !== finishedAt
  ) {
    throw new Error('The completed turn is not available in the journal yet.')
  }
  const startedAt = latest.turn.requestedAt ?? latest.turn.startedAt ?? latest.observedAt
  while (result.ok && !signal.aborted) {
    const { page } = result
    if (raTurnHasChanges(page.items, latest.itemId)) {
      return true
    }
    if (!page.hasOlder || page.items.some((item) => item.observedAt < startedAt)) {
      break
    }
    const cursor = page.window.nextCursor
    result = await read({ sessionId, direction: 'before', cursor, limit: 100 })
    if (result.page.window.nextCursor.sequence >= cursor.sequence) {
      break
    }
  }
  return false
}
