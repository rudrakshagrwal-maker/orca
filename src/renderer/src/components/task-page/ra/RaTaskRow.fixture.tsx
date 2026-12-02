// RA: Preview tracked work, claimed files, and the detail pane.
import { defineFixture } from '@/component-fixtures/component-fixture'
import { RaTaskDetail } from './RaTaskDetail'
import { RaTaskRow } from './RaTaskRow'
import type { RaTaskRow as RaTaskRowData } from './ra-task-list'

const now = Date.parse('2026-12-02T10:30:00Z')
const task: RaTaskRowData = {
  id: 'T104',
  title: 'Check listing stock',
  company: 'SAFURE',
  group: 'doing',
  startedAt: now - 12 * 60_000,
  task: {
    id: 'T104',
    task: 'Check listing stock',
    company: 'SAFURE',
    owner: 'codex',
    added: '2026-12-02',
    due: '2026-12-03',
    priority: 'High',
    notes: 'Check the seller inventory first.',
    blocked_on: '',
    files: ['Projects/SAFURE/inventory.csv'],
    state: 'doing'
  },
  pane: {
    key: 'fixture:working',
    tabId: 'fixture',
    worktreeId: 'safure',
    title: 'Check listing stock',
    company: 'SAFURE',
    agent: 'codex',
    status: 'working',
    startedAt: now - 12 * 60_000
  }
}

const noop = (): void => {}

export const inFlight = defineFixture({
  width: 760,
  render: () => (
    <div className="rail-page-container p-4">
      <ul>
        <RaTaskRow
          row={task}
          now={now}
          selected={false}
          pending={false}
          onOpen={noop}
          onFocusAgent={noop}
          onAction={noop}
          onStart={noop}
          onBlock={noop}
          onMakeTask={noop}
        />
      </ul>
    </div>
  )
})

export const details = defineFixture({
  width: 880,
  render: () => (
    <div className="rail-page-container flex justify-end [--rail-page-gutter:24px]">
      <RaTaskDetail
        row={task}
        now={now}
        pending={false}
        onClose={noop}
        onFocusAgent={noop}
        onFile={noop}
        onStart={noop}
      />
    </div>
  )
})
