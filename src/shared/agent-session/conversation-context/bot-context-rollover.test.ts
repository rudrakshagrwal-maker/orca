// RA: A provider rollover resets context under one continuous transcript.
import { expect, it } from 'vitest'
import type { AgentJournalItemBody } from '../journal/agent-session-journal-types'
import {
  agentSessionHasOlderTranscript,
  agentSessionTranscriptRows,
  latestAgentSessionContextClearSequence,
  latestAgentSessionTranscriptClearSequence
} from './agent-session-context-clear'

it('keeps messages on both sides of a provider rollover in one visible thread', () => {
  const items: { sequence: number; body: AgentJournalItemBody }[] = [
    { sequence: 1, body: { kind: 'status', text: 'Before rollover' } },
    {
      sequence: 2,
      body: {
        kind: 'status',
        text: 'Context renewed',
        contextClear: {
          operationId: 'rollover',
          afterFence: 7,
          clearedAt: 100,
          rolloverSummary: 'Earlier work'
        }
      }
    },
    { sequence: 3, body: { kind: 'status', text: 'After rollover' } }
  ]
  expect(latestAgentSessionContextClearSequence(items)).toBe(2)
  expect(latestAgentSessionTranscriptClearSequence(items)).toBe(0)
  expect(agentSessionHasOlderTranscript(items, true)).toBe(true)
  expect(agentSessionTranscriptRows(items)).toEqual(items)
})
