import { isExplicitAgentStatusFresh } from '@/lib/agent-status'
import {
  AGENT_STATUS_STALE_AFTER_MS,
  type AgentStatusEntry,
  type AgentStatusState
} from '../../../../shared/agent-status-types'
import type {
  ActivityEventState,
  ActivityHookLiveAgentState,
  ActivityLiveAgentState
} from './activity-thread-types'

function isActivityHookLiveAgentState(
  state: AgentStatusState
): state is ActivityHookLiveAgentState {
  return state === 'working' || state === 'blocked' || state === 'waiting'
}

export function freshActivityLiveAgentState(
  entry: AgentStatusEntry,
  now: number
): ActivityLiveAgentState | null {
  if (
    !isActivityHookLiveAgentState(entry.state) ||
    !isExplicitAgentStatusFresh(entry, now, AGENT_STATUS_STALE_AFTER_MS)
  ) {
    return null
  }
  return entry.state === 'working' && entry.workingMode === 'monitoring'
    ? 'monitoring'
    : entry.state
}

export function isClosedFinishedChatInActivity(
  entry: AgentStatusEntry,
  structuredTabs: ReadonlyMap<string, unknown> | undefined
): boolean {
  return (
    entry.state === 'done' &&
    entry.terminalResumeEligible === false &&
    structuredTabs !== undefined &&
    !structuredTabs.has(entry.paneKey)
  )
}

export function isHistoricalActivityState(
  state: string
): state is Extract<ActivityEventState, 'done' | 'blocked' | 'waiting'> {
  return state === 'done' || state === 'blocked' || state === 'waiting'
}
