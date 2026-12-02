// RA: A task and its dispatched pane should occupy only one row in the live list.
import { describe, expect, it } from 'vitest'
import type { TaskSnapshot } from '../../../../../shared/ra-tasks'
import { mergeRaTasks, type RaDispatch, type RaPane } from './ra-task-list'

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
    const rows = mergeRaTasks(snapshot, [tracked, untracked], dispatches, () => 'EV')
    expect(rows.map(({ id, group }) => [id, group])).toEqual([
      ['T108', 'doing'],
      ['pane:other:untracked', 'doing'],
      ['dispatch:solo', 'doing']
    ])
    expect(rows[0]).toMatchObject({ task: { files: snapshot.open[0].files }, startedAt: 1000 })
    expect(rows[1]).toMatchObject({ pane: { status: 'waiting' }, untracked: true })
    expect(rows[2]).toMatchObject({ company: 'EV', startedAt: 2000 })
  })
})
