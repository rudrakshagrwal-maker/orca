import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import { isAskUserQuestionTool } from '../../../../../shared/agent-status/lifecycle/agent-question-answered-intent'
import { parseInteractivePrompt } from '../../../../../shared/native-chat/input/native-chat-interactive-prompt'
import type { OrchestrationFleetAttention } from '../../../../../shared/orchestration/fleet/orchestration-fleet-attention'

export function raFleetAsks(attention: OrchestrationFleetAttention | undefined) {
  return {
    approval: attention?.categories.includes('approval'),
    input: attention?.categories.some((category) => category === 'input' || category === 'guidance')
  }
}

export function raStatusAsks(entry: AgentStatusEntry) {
  const prompt = parseInteractivePrompt(entry.interactivePrompt, entry.toolName, entry.agentType)
  const question = prompt?.kind === 'question' || isAskUserQuestionTool(entry.toolName)
  return {
    approval: prompt?.kind === 'approval' || (entry.state === 'blocked' && !question),
    input: question || (entry.state === 'waiting' && prompt?.kind !== 'approval')
  }
}
