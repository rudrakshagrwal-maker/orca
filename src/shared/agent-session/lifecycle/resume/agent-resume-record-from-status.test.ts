import { describe, expect, it } from 'vitest'
import type { SleepingAgentSessionRecord } from '../agent-session-resume'
import {
  liveResumeRecordChange,
  shouldUseStatusForColdRestore
} from './agent-resume-record-from-status'

const slept: SleepingAgentSessionRecord = {
  paneKey: 'tab-1:1',
  tabId: 'tab-1',
  worktreeId: 'wt-1',
  agent: 'claude',
  providerSession: { key: 'session_id', id: 'session-a' },
  prompt: '',
  state: 'done',
  capturedAt: 200,
  updatedAt: 200,
  origin: 'worktree-sleep'
}

describe('liveResumeRecordChange', () => {
  it('keeps an Agent Sleep record when its finished turn is checkpointed again', () => {
    const live = { ...slept, origin: 'live' as const, capturedAt: 100, updatedAt: 100 }
    expect(liveResumeRecordChange(slept, live)).toBeNull()
  })

  it("keeps the Agent Sleep record but takes a finished turn's changed effort", () => {
    const live = {
      ...slept,
      origin: 'live' as const,
      providerSession: { key: 'session_id' as const, id: 'session-a', effort: 'high' }
    }
    expect(liveResumeRecordChange(slept, live)).toEqual({
      set: { ...slept, providerSession: { key: 'session_id', id: 'session-a', effort: 'high' } }
    })
  })

  it('replaces it once the same conversation is working again', () => {
    const live = { ...slept, origin: 'live' as const, state: 'working' as const }
    expect(liveResumeRecordChange(slept, live)).toEqual({ set: live })
  })

  it('replaces it for a different conversation', () => {
    const live = {
      ...slept,
      origin: 'live' as const,
      updatedAt: 300,
      providerSession: { key: 'session_id' as const, id: 'session-b' }
    }
    expect(liveResumeRecordChange(slept, live)).toEqual({ set: live })
  })
})

it('restores the latest Claude session in a pane even after its turn finishes', () => {
  const saved = { ...slept, origin: 'quit' as const }
  const finished = {
    agentType: 'claude',
    providerSession: { key: 'session_id' as const, id: 'session-b' },
    state: 'done' as const,
    updatedAt: 300
  }
  const chooseId = (status: typeof finished, record: SleepingAgentSessionRecord) =>
    (shouldUseStatusForColdRestore(status, record) ? status : record).providerSession.id

  expect(chooseId(finished, saved)).toBe('session-b')

  const newer = { ...saved, providerSession: finished.providerSession, updatedAt: 300 }
  const replay = {
    ...finished,
    providerSession: { ...finished.providerSession, id: saved.providerSession.id },
    updatedAt: 200
  }
  expect(chooseId(replay, newer)).toBe('session-b')
  expect(liveResumeRecordChange(newer, saved)).toBeNull()
})
