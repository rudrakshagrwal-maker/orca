import { useMemo, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import {
  createWorktreeAgentRowsCache,
  finishWorktreeAgentRowsCachePass,
  selectWorktreeAgentRowsCached,
  startWorktreeAgentRowsCachePass
} from '@/components/dashboard/worktree-agent-rows-cache'
import { selectVisibleAgentOrchestration } from '@/runtime/agent-orchestration/visible-agent-orchestration'
import {
  EMPTY_WORKTREE_AGENT_ORCHESTRATION,
  selectWorktreeAgentOrchestrationIndex
} from './workspace-card/activity/worktree-agent-orchestration-index'

export function useSidebarAgentRows() {
  const cacheRef = useRef<ReturnType<typeof createWorktreeAgentRowsCache> | null>(null)
  cacheRef.current ??= createWorktreeAgentRowsCache()
  const inputs = useAppStore(
    useShallow((s) => ({
      agentStatusByPaneKey: s.agentStatusByPaneKey,
      retainedAgentsByPaneKey: s.retainedAgentsByPaneKey,
      migrationUnsupportedByPtyId: s.migrationUnsupportedByPtyId,
      tabsByWorktree: s.tabsByWorktree,
      unifiedTabsByWorktree: s.unifiedTabsByWorktree,
      orchestrationByWorktree: selectWorktreeAgentOrchestrationIndex(s),
      runtimeAgentOrchestrationByPaneKey: selectVisibleAgentOrchestration(s),
      terminalLayoutsByTabId: s.terminalLayoutsByTabId,
      ptyIdsByTabId: s.ptyIdsByTabId,
      runtimePaneTitlesByTabId: s.runtimePaneTitlesByTabId,
      paneForegroundAgentByPaneKey: s.paneForegroundAgentByPaneKey,
      agentStatusEpoch: s.agentStatusEpoch
    }))
  )
  const cache = cacheRef.current
  const rows = useMemo(() => {
    const worktreeIds = new Set([
      ...Object.keys(inputs.tabsByWorktree),
      ...Object.keys(inputs.unifiedTabsByWorktree)
    ])
    for (const entry of Object.values(inputs.agentStatusByPaneKey)) {
      if (entry.worktreeId) {
        worktreeIds.add(entry.worktreeId)
      }
    }
    for (const entry of Object.values(inputs.retainedAgentsByPaneKey)) {
      worktreeIds.add(entry.worktreeId)
    }
    startWorktreeAgentRowsCachePass(cache)
    const allRows = [...worktreeIds].flatMap((worktreeId) =>
      selectWorktreeAgentRowsCached({
        state: inputs,
        worktreeId,
        orchestration:
          inputs.orchestrationByWorktree.get(worktreeId) ?? EMPTY_WORKTREE_AGENT_ORCHESTRATION,
        now: Date.now(),
        generation: inputs.agentStatusEpoch,
        cache
      })
    )
    finishWorktreeAgentRowsCachePass(cache)
    return allRows
  }, [cache, inputs])
  return { rows, inputs }
}
