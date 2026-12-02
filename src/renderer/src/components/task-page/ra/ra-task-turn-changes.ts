import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import { editFilesFromToolPair } from '../../../../../shared/native-chat/tools/native-chat-edit-normalize'

export function raTurnHasChanges(
  items: readonly AgentJournalRenderItem[],
  turnId: string
): boolean {
  return items.some(({ body, turnScope }) => {
    if (turnScope?.kind !== 'turn' || turnScope.turnItemId !== turnId) {
      return false
    }
    if (body.kind === 'diff') {
      return Boolean(body.path && body.patch.byteLength > 0)
    }
    return (
      body.kind === 'tool-call' &&
      Boolean(
        editFilesFromToolPair({
          name: body.name,
          input: body.input,
          state: body.state,
          result: body.output ? { output: body.output.head } : undefined
        })?.length
      )
    )
  })
}
