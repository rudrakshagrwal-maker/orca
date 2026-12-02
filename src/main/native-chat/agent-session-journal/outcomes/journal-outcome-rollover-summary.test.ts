import { expect, it } from 'vitest'
import { AGENT_SESSION_JOURNAL_SCHEMA_VERSION } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { parseJournalRow } from '../durable-rows/journal-row-schema'
import { admitOutcomeFormat1 } from './journal-outcome-format-1'

it('preserves a rollover summary in both input rows and stored outcomes', () => {
  const contextClear = {
    operationId: 'rollover',
    afterFence: 7,
    clearedAt: 100,
    rolloverSummary: 'Earlier work'
  }
  const text = 'Context renewed'
  const bodies = [
    { kind: 'status', text, contextClear },
    { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text, contextClear }] }
  ]
  for (const body of bodies) {
    const row = {
      v: AGENT_SESSION_JOURNAL_SCHEMA_VERSION,
      kind: 'item',
      epoch: 'epoch-1',
      seq: 1,
      fence: 7,
      ts: 100,
      itemId: 'item-1',
      revision: 1,
      body
    }
    expect(parseJournalRow(JSON.stringify(row))).toEqual({ ok: true, row })

    const item = { itemId: row.itemId, revision: 1, observedAt: 100, sequence: 1, body }
    expect(
      admitOutcomeFormat1({
        field: 'items',
        key: JSON.stringify(item.itemId),
        json: JSON.stringify(item),
        deleted: false
      })
    ).toEqual({ entryKey: item.itemId, kept: item })
  }
})
