import { selectStructuredAgentContextUsage } from '../../../../shared/agent-session/conversation-context/structured-agent-session-context-usage'
import { structuredAgentSessionPayloadFingerprint } from '../../../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import { mintAgentSessionOperationId } from '../../../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { sendPlan } from './structured-agent-session-mutation-plans'
import { conversationCommandInFlight } from './structured-conversation-command-admission'
import { sendStructuredAgentSessionTurn } from './structured-agent-session-host-mutations'
import {
  runStructuredConversationCommand,
  type ConversationCommandParams
} from './structured-conversation-command'
import { runStructuredCompaction } from './structured-conversation-compaction'
import type { StructuredAgentSessionMutationContext } from './structured-agent-session-mutation-context'
import type { StructuredAgentSessionCaller } from '../host/structured-agent-session-host-types'
import type { StructuredAgentSessionHost } from '../host/structured-agent-session-host'

export class StructuredConversationCommandController {
  private readonly rollover = new Map<string, Promise<number | null>>()
  /** Clear changes send context; compaction instead queues ahead of later sends. */
  readonly pending = new Map<string, { key: string; count: number }>()
  constructor(
    private readonly context: () => StructuredAgentSessionMutationContext,
    private readonly host: Pick<StructuredAgentSessionHost, 'waitForSendSettlement'>
  ) {}
  /** Refuse only first-run sends during clear; recorded IDs still replay their answers. */
  send = async (
    caller: StructuredAgentSessionCaller,
    params: Parameters<typeof sendStructuredAgentSessionTurn>[2]
  ): ReturnType<typeof sendStructuredAgentSessionTurn> => {
    const context = this.context()
    const { sessionId, expectedRuntimeFence } = params.envelope
    const record = context.deps.keepsBotChatContinuous?.(sessionId)
      ? context.deps.store.getConversation(sessionId)
      : null
    if (
      typeof expectedRuntimeFence === 'number' &&
      record?.providerHandleChain.length &&
      record.currentFence === expectedRuntimeFence &&
      !params.body.command
    ) {
      const plan = sendPlan(params)
      const fingerprint = structuredAgentSessionPayloadFingerprint({
        sessionId,
        method: plan.method,
        fields: plan.fields
      })
      if (fingerprint === params.envelope.payloadFingerprint) {
        let flight = this.rollover.get(sessionId)
        if (!flight) {
          flight = this.rotateFullBotChat(
            context,
            sessionId,
            expectedRuntimeFence,
            params.envelope.clientOperationId
          )
            .catch((error: unknown) => {
              context.deps.logger.warn('Bot context rollover failed', {
                scope: 'bot-context-rollover',
                sessionId,
                error
              })
              return null
            })
            .finally(() => this.rollover.delete(sessionId))
          this.rollover.set(sessionId, flight)
        }
        const fence = await flight
        if (fence !== null) {
          params = { ...params, envelope: { ...params.envelope, expectedRuntimeFence: fence } }
        }
      }
    }
    return sendStructuredAgentSessionTurn(context, caller, params, {
      clearInFlight: this.pending.has(sessionId)
    })
  }

  // RA: A rollover uses the host's existing clear admission and keeps the same journal and tab.
  private async rotateFullBotChat(
    context: StructuredAgentSessionMutationContext,
    sessionId: string,
    expectedRuntimeFence: number,
    sendOperationId: string
  ): Promise<number | null> {
    const { journal } = await context.conversation(sessionId)
    const usage = selectStructuredAgentContextUsage([], await journal.reads.contextUsage())
    if (
      !usage ||
      usage.usedTokens < usage.windowTokens * 0.95 ||
      (await journal.reads.receiptFor(sendOperationId))
    ) {
      return null
    }
    const result = await this.run(
      { callerKey: 'ra:bot-context-rollover' },
      {
        command: 'clear',
        botRollover: true,
        envelope: {
          sessionId,
          expectedRuntimeFence,
          clientOperationId: mintAgentSessionOperationId(context.now()),
          payloadFingerprint: structuredAgentSessionPayloadFingerprint({
            method: 'agentSession.conversationCommand',
            sessionId,
            fields: { command: 'clear' }
          })
        }
      }
    )
    return result.ok ? result.fence : null
  }

  run = (caller: StructuredAgentSessionCaller, params: ConversationCommandParams) => {
    if (params.command === 'compact') {
      return runStructuredCompaction(this.context(), this.host, caller, params, {
        clearInFlight: this.pending.has(params.envelope.sessionId)
      })
    }
    const key = JSON.stringify([caller.callerKey, params.envelope.clientOperationId])
    const pending = this.pending.get(params.envelope.sessionId)
    if (pending && pending.key !== key) {
      return Promise.resolve({ ok: false as const, refusal: conversationCommandInFlight() })
    }
    const entry = pending ?? { key, count: 0 }
    entry.count++
    this.pending.set(params.envelope.sessionId, entry)
    return runStructuredConversationCommand(this.context(), caller, params).finally(() => {
      if (--entry.count === 0 && this.pending.get(params.envelope.sessionId) === entry) {
        this.pending.delete(params.envelope.sessionId)
      }
      // Refusals may write no row; wake drafts without waiting for an unrelated commit.
      this.context().wakeQueuedDrain?.(params.envelope.sessionId)
    })
  }
}
