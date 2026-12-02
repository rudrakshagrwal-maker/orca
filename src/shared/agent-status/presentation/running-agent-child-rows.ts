import {
  buildAgentChildRowModels,
  buildLegacyAgentChildRowModels,
  flattenAgentChildRowModels,
  type AgentChildRowContext,
  type AgentChildRowModel
} from './agent-child-row-model'
import { agentChildWorkIsRunning } from '../child-work/agent-child-work-listing'
import type { AgentChildWorkView } from '../child-work/agent-status-child-work-view'
import type { AgentSubagentSnapshot } from '../contracts/agent-status-subagent-snapshot'

function ownsLiveWork(row: AgentChildRowModel): boolean {
  return row.owned.some((owned) => !owned.settled || ownsLiveWork(owned))
}

/** The sidebar and workspace list show running agents, including settled owners of live work. */
export function buildRunningAgentChildRowModels(
  source: {
    children?: readonly AgentChildWorkView[]
    subagents?: readonly AgentSubagentSnapshot[]
  },
  context: AgentChildRowContext,
  includeCommands = false
): AgentChildRowModel[] {
  const rows =
    source.children !== undefined
      ? buildAgentChildRowModels(source.children, context)
      : buildLegacyAgentChildRowModels(source.subagents ?? [], context)
  return flattenAgentChildRowModels(rows).filter(
    (row) =>
      // RA: Sidebar callers can include actionable background commands under their agent.
      (row.kind === 'agent' || (includeCommands && row.kind === 'command' && row.canStop)) &&
      agentChildWorkIsRunning({ settled: row.settled, ownsLiveWork: ownsLiveWork(row) })
  )
}
