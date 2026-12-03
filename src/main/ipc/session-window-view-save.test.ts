import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir, tmpdir } from 'node:os'
import { folderWorkspaceKey } from '../../shared/workspace-scope'
import { closeTestStores, createStore, testState } from '../persistence/persistence-test-harness'
import {
  addWorkspace,
  emptySession,
  GIT_KEY,
  leaf
} from '../../shared/workspace-layout/workspace-layout-session.test-fixture'
import type { WorkspaceSessionState } from '../../shared/workspace-session/workspace-session-state-types'

const { handlers, getHost, closeChat, createChat, mockHome } = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => unknown>(),
  getHost: vi.fn(),
  closeChat: vi.fn(),
  createChat: vi.fn(),
  mockHome: vi.fn<() => string | undefined>()
}))

vi.mock('node:os', async (importOriginal) => {
  const os = await importOriginal<typeof import('node:os')>()
  return { ...os, homedir: () => mockHome() ?? os.homedir() }
})
vi.mock(
  '../runtime/rpc/methods/structured-sessions/creation/structured-agent-session-create',
  () => ({ createStructuredAgentSessionForWorktree: createChat })
)
vi.mock('./pty/pty-management', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  shutdownAllDaemonSessions: async () => ({ remainingCount: 0, listingIncomplete: false })
}))
vi.mock(
  '../native-chat/agent-session-wire/host/structured-agent-session-registry',
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    getStructuredAgentSessionHost: getHost
  })
)
vi.mock('../runtime/agent-session/structured-agent-session-close', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  captureStructuredSessionSurface: vi.fn(),
  closeCapturedStructuredSession: closeChat
}))

vi.mock('../../shared/layout-owner-switch', () => ({ ORCA_LAYOUT_OWNER_IS_MAIN: true }))
vi.mock('electron', () => ({
  app: { getPath: () => testState.dir },
  safeStorage: { isEncryptionAvailable: () => false },
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => {
      handlers.set(channel, handler)
    },
    on: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => {
      handlers.set(channel, handler)
    }
  }
}))
vi.mock('../telemetry/client', () => ({ track: vi.fn() }))
vi.mock('../telemetry/cohort-classifier', () => ({ getCohortAtEmit: vi.fn().mockReturnValue({}) }))
vi.mock('../ssh/config/ssh-config-parser', () => ({
  loadUserSshConfig: vi.fn(),
  sshConfigHostsToTargets: vi.fn()
}))

import { registerSessionHandlers } from './session'
import { createFreshStartOnLaunchGate } from '../persistence/fresh-start-on-launch'

const OTHER_KEY = 'repo-1::/Users/dev/other'

/** Main's partition: one workspace with two terminal tabs, the first split in two panes. */
function mainSession(): WorkspaceSessionState {
  return addWorkspace(emptySession(), GIT_KEY, [
    {
      id: 'group-1',
      tabs: [
        {
          id: 'tab-a',
          leaves: [
            [leaf(1), 'pty-1'],
            [leaf(2), 'pty-2']
          ]
        },
        { id: 'tab-b', leaves: [[leaf(3), 'pty-3']] }
      ]
    }
  ])
}

/** What a window that lags main saves: tab-b closed, a tab main never got, one pane, new titles. */
function laggingWindowSave(): WorkspaceSessionState {
  const save = addWorkspace(emptySession(), GIT_KEY, [
    {
      id: 'group-1',
      tabs: [
        { id: 'tab-a', title: 'vim', leaves: [[leaf(1), 'pty-1']] },
        { id: 'tab-new', leaves: [[leaf(5), 'pty-5']] }
      ]
    }
  ])
  return {
    ...save,
    activeWorktreeId: GIT_KEY,
    lastVisitedAtByWorktreeId: { [GIT_KEY]: 5, [OTHER_KEY]: 6 }
  }
}

function terminalTabs(session: WorkspaceSessionState, key = GIT_KEY): string[] {
  return (session.tabsByWorktree[key] ?? []).map((row) => row.id)
}

async function call(channel: string, ...args: unknown[]): Promise<void> {
  await handlers.get(channel)!({}, ...args)
}

describe('a window save in a layout-owner build', () => {
  let store: ReturnType<typeof createStore>
  beforeEach(() => {
    testState.dir = mkdtempSync(join(tmpdir(), 'orca-test-'))
    store = createStore()
    // Reconnect facts are covered separately in window-save-reconnect-facts.test.ts.
    const runtime = {
      prepareStructuredAgentSessionStartupRestoration: async () => {},
      shutdownReconnectFactsFor: (session: WorkspaceSessionState) => ({
        activeWorktreeIdsOnShutdown: session.activeWorktreeIdsOnShutdown,
        remoteSessionIdsByTabId: session.remoteSessionIdsByTabId,
        activeConnectionIdsAtShutdown: session.activeConnectionIdsAtShutdown
      })
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the fixture implements the runtime methods exercised here.
    registerSessionHandlers(store, runtime as never)
  })
  afterEach(async () => {
    getHost.mockReset()
    closeChat.mockReset()
    createChat.mockReset()
    mockHome.mockReset()
    vi.useRealTimers()
    await closeTestStores()
    rmSync(testState.dir, { recursive: true, force: true })
  })

  it.each([
    { startedOn: '2026-11-20', rotate: false },
    { startedOn: '2026-11-19', rotate: true },
    { startedOn: null, rotate: true }
  ])('rotates the Donna folder chat at 14 days or without a date ($startedOn)', async ({
    startedOn,
    rotate
  }) => {
    vi.setSystemTime(new Date(2026, 11, 3, 12))
    mockHome.mockReturnValue(testState.dir)
    const donnaPath = join(homedir(), 'Documents', 'Workspace', 'Projects', 'Agents', 'donna')
    const memory = join(donnaPath, 'memory')
    const markerPath = join(memory, '.chat-started')
    if (startedOn) {
      mkdirSync(memory, { recursive: true })
      writeFileSync(markerPath, `${startedOn}\n`)
    }
    const group = store.createProjectGroup({
      name: 'Agents',
      parentPath: testState.dir,
      createdFrom: 'folder-scan'
    })
    const donna = store.createFolderWorkspace({
      projectGroupId: group.id,
      name: 'Dispatch desk',
      folderPath: donnaPath
    })
    const other = store.createFolderWorkspace({
      projectGroupId: group.id,
      name: 'Donna',
      folderPath: join(testState.dir, 'other')
    })
    const donnaWorkspaceId = folderWorkspaceKey(donna.id)
    const tabs = [
      { sessionId: 'dispatch-chat', workspaceId: donnaWorkspaceId },
      { sessionId: 'other-chat', workspaceId: folderWorkspaceKey(other.id) }
    ]
    const host = {
      getPersistedVisibleSessionTabIndex: () => ({ present: true }),
      listSessionTabs: () => [...tabs]
    }
    getHost.mockReturnValue(host)
    closeChat.mockImplementation(async (_host, sessionId: string) => {
      const index = tabs.findIndex((tab) => tab.sessionId === sessionId)
      if (index !== -1) tabs.splice(index, 1)
      return true
    })
    store.setWorkspaceSession({ ...mainSession(), activeTabId: 'tab-a' })
    createChat.mockImplementation(async () => {
      expect(tabs).toEqual([])
      expect(store.getWorkspaceSession().activeTabId).toBeNull()
      tabs.push({ sessionId: 'new-donna-chat', workspaceId: donnaWorkspaceId })
      return { ok: true, value: { tabId: 'new-donna-tab' } }
    })

    await Promise.all([call('session:get'), call('session:claim-fresh-start', false)])

    expect(tabs.map((tab) => tab.sessionId)).toEqual([
      rotate ? 'new-donna-chat' : 'dispatch-chat'
    ])
    if (rotate) {
      expect(createChat).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ worktree: `id:${donnaWorkspaceId}`, agent: 'claude', atRest: true })
      )
      expect(readFileSync(markerPath, 'utf8')).toBe('2026-12-03\n')
    } else {
      expect(createChat).not.toHaveBeenCalled()
      expect(readFileSync(markerPath, 'utf8')).toBe('2026-11-20\n')
    }
  })

  it('persists fresh start without the stale-save fence restoring old tabs and split panes', async () => {
    const saved = mainSession()
    store.setWorkspaceSession({
      ...saved,
      activeWorktreeId: GIT_KEY,
      terminalTopologyRevisionByRepoId: { 'repo-1': 9 }
    })
    const freshStart = createFreshStartOnLaunchGate(store, async () => {})
    await freshStart.prepare()
    expect(store.getWorkspaceSession().tabsByWorktree).toEqual({})
    expect(store.getWorkspaceSession().terminalLayoutsByTabId).toEqual({})
    expect(store.getWorkspaceSession().unifiedTabs).toBeUndefined()
    expect(store.getWorkspaceSession().activeWorktreeId).toBe(GIT_KEY)
    store.patchWorkspaceSession({ activeTabId: 'this-run' })
    await freshStart.prepare()
    expect(store.getWorkspaceSession().activeTabId).toBe('this-run')
  })

  it('keeps main’s tabs and panes, and takes the window’s view and titles', async () => {
    store.setWorkspaceSession(mainSession(), 'local')

    await call('session:set', laggingWindowSave(), 'local')

    const saved = store.getWorkspaceSession('local')
    expect(terminalTabs(saved)).toEqual(['tab-a', 'tab-b'])
    expect(saved.unifiedTabs?.[GIT_KEY]?.map((entry) => entry.id)).toEqual(['tab-a', 'tab-b'])
    expect(saved.terminalLayoutsByTabId['tab-a']?.root).toEqual(
      mainSession().terminalLayoutsByTabId['tab-a']!.root
    )
    expect(saved.terminalLayoutsByTabId['tab-new']).toBeUndefined()
    expect(saved.tabsByWorktree[GIT_KEY]?.[0]?.title).toBe('vim')
    expect(saved.activeWorktreeId).toBe(GIT_KEY)
  })

  it('takes a scrollback patch into main’s panes and leaves main’s tree', async () => {
    store.setWorkspaceSession(mainSession(), 'local')
    const windowLayout = laggingWindowSave().terminalLayoutsByTabId['tab-a']!

    await call(
      'session:patch',
      {
        terminalLayoutsByTabId: {
          'tab-a': { ...windowLayout, buffersByLeafId: { [leaf(1)]: 'scrollback' } }
        }
      },
      'local'
    )

    const layout = store.getWorkspaceSession('local').terminalLayoutsByTabId['tab-a']
    expect(layout?.root).toEqual(mainSession().terminalLayoutsByTabId['tab-a']!.root)
    expect(Object.keys(layout?.scrollbackRefsByLeafId ?? {})).toEqual([leaf(1)])
    expect(terminalTabs(store.getWorkspaceSession('local'))).toEqual(['tab-a', 'tab-b'])
  })

  it('writes a paired server’s partition as the window sent it', async () => {
    store.setWorkspaceSession(mainSession(), 'runtime:env-1')

    await call('session:set', laggingWindowSave(), 'runtime:env-1')

    expect(terminalTabs(store.getWorkspaceSession('runtime:env-1'))).toEqual(['tab-a', 'tab-new'])
  })
})
