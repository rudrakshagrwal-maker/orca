import { describe, expect, it } from 'vitest'
import { makePaneKey } from '../../../../shared/stable-pane-id'
import { normalizeHookPayload } from '../../../../shared/agent-hook-listener'
import { createHookListenerState } from '../../../../shared/agent-hook-listener/listener-state'
import type { AgentStatusEntry } from '../../../../shared/agent-status-types'
import type { TerminalTab } from '../../../../shared/terminal-tab-types'
import { buildSubagentChildRows } from './worktree-subagent-child-rows'

const tab: TerminalTab = {
  id: 'parent-tab',
  ptyId: null,
  worktreeId: 'folder-workspace',
  title: 'Parent',
  customTitle: null,
  color: null,
  sortOrder: 0,
  createdAt: 1
}

describe('shared CLI and structured child freshness', () => {
  it('keeps a real Claude helper and omits a legacy shell even when it has a description', () => {
    const parentEntry: AgentStatusEntry = {
      paneKey: 'parent-pane',
      state: 'working',
      agentType: 'claude',
      prompt: '',
      updatedAt: 100,
      stateStartedAt: 90,
      firstStateStartedAt: 10,
      stateHistory: [],
      subagents: [
        { id: 'buqctsuiy', description: 'Run the background job', state: 'working', startedAt: 40 },
        { id: 'a12345', description: 'Find v2 prompts', state: 'working', startedAt: 20 }
      ]
    }

    expect(buildSubagentChildRows({ parentEntry, tab, parentIsFresh: true })).toMatchObject([
      { startedAt: 20, entry: { prompt: 'Find v2 prompts' } }
    ])
  })

  it('uses the shell identity when an older host sends a Bash task label as the agent type', () => {
    const parentEntry: AgentStatusEntry = {
      paneKey: 'parent-pane',
      state: 'working',
      agentType: 'claude',
      prompt: '',
      updatedAt: 100,
      stateStartedAt: 90,
      stateHistory: [],
      children: [
        {
          id: 'bash',
          providerId: 'bash',
          kind: 'command',
          name: 'Run research',
          agentType: 'Run research',
          model: 'claude-opus-4-8',
          state: 'working',
          membership: 'live',
          firstObservedAt: 90,
          observedAt: 100,
          stoppable: true,
          invocation: { invocationId: 'bash-run', generation: 1 }
        }
      ]
    }
    const [child] = buildSubagentChildRows({ parentEntry, tab, parentIsFresh: true })
    expect(child).toMatchObject({ agentType: 'shell', entry: { prompt: 'Shell · Run research' } })
    expect(child.entry.model).toBeUndefined()
  })

  it.each([
    ["agy -p 'research'", 'antigravity', 'Antigravity'],
    ['codex exec research', 'codex', 'Codex'],
    ['"C:\\Program Files\\Agents\\codex.cmd" exec research', 'codex', 'Codex'],
    ['claude -p research', 'claude', 'Claude'],
    ['"/opt/agent tools/gemini" -p research', 'gemini', 'Gemini'],
    ['echo agy -p research', 'shell', 'Shell']
  ])('uses the identity of a Claude background Bash command: %s', (command, agentType, label) => {
    const state = createHookListenerState()
    const paneKey = makePaneKey(tab.id, '11111111-1111-4111-8111-111111111111')
    const send = (payload: Record<string, unknown>) =>
      normalizeHookPayload(state, 'claude', { paneKey, env: 'production', payload }, 'production')
    const launch = send({
      hook_event_name: 'PostToolUse',
      tool_name: 'Bash',
      tool_input: { command, description: 'Run research', run_in_background: true },
      tool_response: { backgroundTaskId: 'bresearch' }
    })
    expect(launch).not.toBeNull()
    const parentEntry: AgentStatusEntry = {
      paneKey,
      tabId: tab.id,
      state: 'working',
      prompt: '',
      updatedAt: 100,
      stateStartedAt: 90,
      stateHistory: [],
      ...launch?.payload,
      model: 'claude-opus-4-8'
    }

    const [child] = buildSubagentChildRows({ parentEntry, tab, parentIsFresh: true })
    expect(child).toMatchObject({
      agentType,
      childRow: { kind: 'command' },
      activationPaneKey: paneKey,
      entry: { prompt: `${label} · Run research` }
    })
    expect(child.entry.model).toBeUndefined()

    const inventory = normalizeHookPayload(
      createHookListenerState(),
      'claude',
      {
        paneKey,
        env: 'production',
        payload: {
          hook_event_name: 'Stop',
          background_tasks: [
            { id: 'bresearch', type: 'shell', status: 'running', command, description: 'Run research' }
          ]
        }
      },
      'production'
    )
    expect(inventory?.payload.subagents).toMatchObject([
      { id: 'bresearch', kind: 'command', description: 'Run research' }
    ])
    const [recovered] = buildSubagentChildRows({
      parentEntry: { ...parentEntry, subagents: inventory?.payload.subagents },
      tab,
      parentIsFresh: true
    })
    expect(recovered).toMatchObject({ agentType, entry: { prompt: `${label} · Run research` } })

    const stop = send({ hook_event_name: 'Stop', background_tasks: [] })
    expect(stop?.payload.subagents).toBeUndefined()
  })

  it('uses the parent session start if an earlier child clock is replayed', () => {
    const parentEntry: AgentStatusEntry = {
      paneKey: 'parent-pane',
      state: 'working',
      prompt: '',
      updatedAt: 100,
      stateStartedAt: 90,
      firstStateStartedAt: 30,
      stateHistory: [],
      subagents: [{ id: 'child', state: 'working', startedAt: 20 }]
    }

    const [child] = buildSubagentChildRows({ parentEntry, tab, parentIsFresh: true })
    expect(child.startedAt).toBe(30)
  })

  it.each([
    ['working', true, undefined, 'working'],
    ['working', true, 'live', 'working'],
    ['working', false, undefined, 'unverifiable'],
    ['working', false, 'live', 'unverifiable'],
    ['working', true, 'unverifiable', 'unverifiable'],
    ['working', false, 'unverifiable', 'unverifiable'],
    ['waiting', false, undefined, 'unverifiable'],
    ['waiting', false, 'live', 'unverifiable'],
    ['blocked', false, undefined, 'unverifiable'],
    ['blocked', false, 'live', 'unverifiable'],
    ['idle', false, undefined, 'idle'],
    ['idle', false, 'live', 'idle'],
    ['idle', false, 'unverifiable', 'idle'],
    ['unverifiable', true, 'live', 'unverifiable']
  ] as const)(
    '%s with fresh parent %s and transport %s projects %s',
    (state, parentIsFresh, subagentObservation, expected) => {
      const parentEntry: AgentStatusEntry = {
        paneKey: 'parent-pane',
        tabId: tab.id,
        worktreeId: tab.worktreeId,
        state: 'working',
        prompt: 'parent prompt',
        updatedAt: 100,
        stateStartedAt: 10,
        stateHistory: [],
        subagentObservation,
        subagents: [{ id: 'child', state, startedAt: 20 }]
      }
      const row = buildSubagentChildRows({ parentEntry, tab, parentIsFresh })[0]
      expect(row.state).toBe(expected)
      expect(row.activationPaneKey).toBe(parentEntry.paneKey)
      expect(row.startedAt).toBe(20)
      expect(parentEntry.subagents).toEqual([{ id: 'child', state, startedAt: 20 }])
    }
  )
})
