// RA: Preview tracked work, claimed files, and the detail pane.
import { defineFixture } from '@/component-fixtures/component-fixture'
import { RaTaskDetail } from './RaTaskDetail'
import { RaTaskRow } from './RaTaskRow'
import { RaTaskList } from './RaTaskList'
import type { RaTaskRow as RaTaskRowData } from './ra-task-list'

const now = Date.parse('2026-12-02T10:30:00Z')
const task: RaTaskRowData = {
  id: 'T104',
  title: 'Check listing stock',
  company: 'SAFURE',
  group: 'doing',
  priority: '4',
  project: 'SAFURE',
  attention: [],
  startedAt: now - 12 * 60_000,
  task: {
    id: 'T104',
    task: 'Check listing stock',
    company: 'SAFURE',
    owner: 'codex',
    added: '2026-12-02',
    due: '2026-12-03',
    priority: '4',
    project: 'SAFURE',
    tags: ['inventory', 'review'],
    checklist: [
      '- [x] Check stock',
      '- [x] Check labels',
      '- [ ] Check cartons',
      '- [ ] Check prices',
      '- [ ] Check totals'
    ],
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

export const groupedList = defineFixture({
  width: 760,
  render: () => (
    <div className="rail-page-container p-4">
      <RaTaskList
        rows={(
          [
            {
              ...task,
              id: 'T101',
              group: 'todo',
              pane: undefined,
              title: 'Check the carton counts'
            },
            task,
            {
              ...task,
              id: 'T105',
              group: 'awaiting',
              project: 'EcoValley',
              title: 'Refresh the landing page',
              attention: ['awaiting-approval', 'awaiting-input']
            },
            {
              ...task,
              id: 'T106',
              group: 'awaiting',
              title: 'Check the preview',
              attention: ['stuck']
            },
            {
              ...task,
              id: 'T107',
              group: 'awaiting',
              title: 'Reconcile the ledger',
              attention: ['failed']
            },
            {
              ...task,
              id: 'T108',
              group: 'stopped',
              title: 'Compare shipping rates',
              pane: undefined
            },
            {
              ...task,
              id: 'T109',
              group: 'review',
              project: 'Orca',
              title: 'Fix the dashboard filters',
              attention: ['needs-review']
            },
            {
              ...task,
              id: 'T110',
              group: 'done',
              title: 'Read the provider reports',
              pane: undefined
            }
          ] satisfies RaTaskRowData[]
        ).map((row) => ({
          ...row,
          task: task.task && { ...task.task, id: row.id, task: row.title }
        }))}
        renderRow={(row) => (
          <RaTaskRow
            key={row.id}
            row={row}
            now={now}
            selected={false}
            pending={false}
            onOpen={noop}
            onAction={noop}
            onStart={noop}
            onBlock={noop}
            onMakeTask={noop}
          />
        )}
      />
    </div>
  )
})

export const groupedNarrow = defineFixture({ ...groupedList, width: 390 })

export const collapsedList = defineFixture({
  ...groupedList,
  interact: (frame) => {
    for (const trigger of frame.querySelectorAll<HTMLButtonElement>(
      '[data-slot="collapsible-trigger"]'
    )) {
      trigger.click()
    }
  }
})
