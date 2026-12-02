// RA: A task and its dispatched pane should occupy only one row in the live list.
import { describe, expect, it } from 'vitest'
import type { TaskSnapshot } from '../../../../../shared/ra-tasks'
import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import { mergeRaTasks, type RaDispatch, type RaPane } from './ra-task-list'
import { raTurnHasChanges } from './ra-task-turn-changes'

describe('RA Tasks in flight', () => {
  it('keeps task claims while merging tracked panes, independent dispatches and untracked work', () => {
    const snapshot: TaskSnapshot = {
      workspaceRoot: 'C:/Workspace',
      open: [
        {
          id: 'T108',
          company: 'SAFURE',
          task: 'Check stock',
          owner: 'codex',
          added: '2026-12-02',
          state: 'doing',
          blocked_on: '',
          due: '',
          files: ['C:/Workspace/Projects/SAFURE/stock.csv']
        }
      ],
      completed: []
    }
    const tracked: RaPane = {
      key: 'tab:tracked',
      tabId: 'tab',
      worktreeId: 'safure',
      company: 'SAFURE',
      agent: 'codex',
      title: 'Worker',
      status: 'working',
      taskId: 'T108',
      dispatchId: 'attached',
      startedAt: 1500
    }
    const untracked: RaPane = {
      ...tracked,
      key: 'other:untracked',
      tabId: 'other',
      taskId: undefined,
      dispatchId: undefined,
      title: 'Check stock',
      status: 'waiting'
    }
    const dispatches: RaDispatch[] = [
      { id: 'attached', taskId: 'T108', runId: 'run1', startedAt: 1000, status: 'working' },
      { id: 'solo', taskId: 'orca-task', runId: 'run2', startedAt: 2000, status: 'working' }
    ]
    const rows = mergeRaTasks(snapshot, [tracked, untracked], dispatches, () => 'EV', {
      now: 2000,
      stuckMinutes: 20
    })
    expect(rows.map(({ id, group }) => [id, group])).toEqual([
      ['T108', 'doing'],
      ['pane:other:untracked', 'awaiting'],
      ['dispatch:solo', 'doing']
    ])
    expect(rows[0]).toMatchObject({ task: { files: snapshot.open[0].files }, startedAt: 1000 })
    expect(rows[1]).toMatchObject({ pane: { status: 'waiting' }, untracked: true })
    expect(rows[2]).toMatchObject({ company: 'EV', startedAt: 2000 })
  })

  it('keeps attention tied to the current run and applies the configured silence threshold', () => {
    const now = 20 * 60_000
    const pane: RaPane = {
      key: 'pane',
      tabId: 'tab',
      worktreeId: 'workspace',
      agent: 'codex',
      title: 'Check stock',
      company: 'SAFURE',
      startedAt: 0,
      status: 'working'
    }
    const rows = mergeRaTasks(
      undefined,
      [
        { ...pane, key: 'fresh', evidence: { lastOutputAt: 1 } },
        { ...pane, key: 'stuck', evidence: { lastOutputAt: 0 } },
        { ...pane, key: 'failed', status: 'failed', evidence: { approval: true } },
        {
          ...pane,
          key: 'ask',
          status: 'waiting',
          evidence: { approval: true, input: true, lastOutputAt: 0 }
        },
        { ...pane, key: 'stopped', status: 'stopped', evidence: { input: true, hasChanges: true } },
        { ...pane, key: 'review', status: 'done', evidence: { hasChanges: true } },
        { ...pane, key: 'done', status: 'done' }
      ],
      [],
      () => 'SAFURE',
      { now, stuckMinutes: 20 }
    )
    expect(rows.map(({ group, attention }) => [group, attention])).toEqual([
      ['doing', []],
      ['awaiting', ['stuck']],
      ['awaiting', ['failed']],
      ['awaiting', ['awaiting-approval', 'awaiting-input']],
      ['stopped', []],
      ['review', ['needs-review']],
      ['done', []]
    ])
  })
  it('requires a landed change attributed to the finished turn', () => {
    const edit: AgentJournalRenderItem = {
      itemId: 'edit',
      sequence: 1,
      revision: 1,
      observedAt: 1,
      turnScope: { kind: 'turn', turnItemId: 'current' },
      body: {
        kind: 'tool-call',
        name: 'Write',
        state: 'completed',
        input: { file_path: 'app.ts', content: 'export const ready = true' }
      }
    }
    const failed: AgentJournalRenderItem = {
      ...edit,
      body: {
        kind: 'tool-call',
        name: 'Write',
        state: 'failed',
        input: { file_path: 'app.ts', content: 'export const ready = true' }
      }
    }
    expect(raTurnHasChanges([edit], 'current')).toBe(true)
    expect(raTurnHasChanges([edit], 'past')).toBe(false)
    expect(raTurnHasChanges([failed], 'current')).toBe(false)
  })
})
