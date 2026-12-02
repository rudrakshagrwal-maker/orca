import { describe, expect, it, vi } from 'vitest'
import { makePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import { sidebarProject } from './ra-sidebar-projects'
import { focusSidebarThread, sortSidebarThreads, type SidebarThread } from './ra-sidebar-threads'
import { activateWorktreeAgentPane } from './workspace-card/activity/use-worktree-agent-activation'
import { openOrchestrationWorker } from '@/lib/open-orchestration-worker'

vi.mock('./workspace-card/activity/use-worktree-agent-activation', () => ({
  activateWorktreeAgentPane: vi.fn()
}))

vi.mock('@/lib/open-orchestration-worker', () => ({
  openOrchestrationWorker: vi.fn()
}))

function paneThread(id: string, updatedAt: number | null): SidebarThread {
  const key = makePaneKey(id, '00000000-0000-4000-8000-000000000001')
  return {
    id,
    title: 'Review carton copy',
    status: 'waiting',
    updatedAt,
    workspace: {
      id: 'ecovalley-review',
      hostId: 'runtime:studio',
      name: 'Review',
      project: sidebarProject({ id: 'ev', name: 'EcoValley' })
    },
    destination: { kind: 'pane', key, tabId: id }
  }
}

describe('Orca sidebar threads', () => {
  it('orders mixed project activity newest first, with stable ties and unknown times last', () => {
    const older = paneThread('old', 100)
    older.workspace = {
      id: 'safure-main',
      name: 'Main',
      project: sidebarProject({ id: 'safure-main', name: 'SAFURE' })
    }
    const rows = [
      paneThread('unknown', null),
      paneThread('two', 200),
      older,
      paneThread('one', 200)
    ]
    expect(sortSidebarThreads(rows).map(({ id }) => id)).toEqual(['one', 'two', 'old', 'unknown'])
    expect(rows[0]?.id).toBe('unknown')
  })

  it('routes pane focus to the owning project and paired host without revealing a project tree', () => {
    focusSidebarThread(paneThread('review-tab', 200))
    expect(activateWorktreeAgentPane).toHaveBeenLastCalledWith(
      'ecovalley-review',
      'review-tab',
      'review-tab:00000000-0000-4000-8000-000000000001',
      'runtime:studio',
      { revealInSidebar: false }
    )
  })

  it('keeps a remote worker on its runtime instead of focusing a local workspace with the same id', () => {
    focusSidebarThread({
      ...paneThread('worker', 300),
      destination: {
        kind: 'worker',
        dispatchId: 'dispatch-ev',
        target: { kind: 'environment', environmentId: 'studio' },
        host: 'local'
      }
    })
    expect(openOrchestrationWorker).toHaveBeenLastCalledWith(
      {
        dispatchId: 'dispatch-ev',
        title: 'Review carton copy',
        worktreeId: 'ecovalley-review',
        chatSessionId: null,
        host: 'local'
      },
      { kind: 'environment', environmentId: 'studio' }
    )
  })

  it.each([
    ['SAFURE', undefined, 'SA', 'teal'],
    ['EcoValley', undefined, 'EV', 'green'],
    ['A2Z Livestock', undefined, 'A2', 'steel'],
    ['Workspace', undefined, 'WS', 'slate'],
    ['Side Projects', undefined, 'SP', 'blue'],
    ['Health Dash', 'C:\\Workspace\\Projects\\Side-Projects\\Health Dash', 'SP', 'blue'],
    ['Amazon site', '/srv/Workspace/Projects/SAFURE/amazon-site', 'SA', 'teal']
  ])('uses the same badge for %s and its threads', (name, path, badge, tone) => {
    expect(sidebarProject({ id: 'repo', name, path })).toMatchObject({ badge, tone })
  })
})
