// RA: Carry forward bounded user and assistant text from the current provider context.
import { projectStructuredAgentSessionMessages } from '../../shared/agent-session/view/structured-agent-session-message-projection'
import { sliceAtCodeUnitLimit } from '../../shared/text/surrogate-safe-text-slice'
import type { JournalContinuationContext } from '../native-chat/agent-session-journal/journal-reads'

export function botRolloverSummary(context: JournalContinuationContext, prior?: string): string {
  const messages = projectStructuredAgentSessionMessages(context.items, [], context.submissions)
    .filter(
      (message) =>
        !message.unsent &&
        !message.queued &&
        (message.role === 'user' || message.role === 'assistant')
    )
    .slice(-6)
    .flatMap((message) => {
      const text = message.blocks
        .flatMap((block) => (block.type === 'text' ? [block.text] : []))
        .join(' ')
        .trim()
      return text ? [message.role + ': ' + sliceAtCodeUnitLimit(text, 480)] : []
    })
  return [prior ? sliceAtCodeUnitLimit(prior, 900) : '', ...messages].filter(Boolean).join('\n')
}
