// RA: Agent focus history and waiting traversal are independent orderings.
import { expect, it } from 'vitest'
import { nextWaitingAgent, orderAgentTargets } from './ra-agent-switch-order'

const agents = [
  { id: 'claude', updatedAt: 100, waiting: true },
  { id: 'codex', updatedAt: 300, waiting: false },
  { id: 'bot', updatedAt: 200, waiting: true },
  { id: 'worker', updatedAt: 50, waiting: true }
]

it('keeps visited agents in focus order ahead of newer status updates', () => {
  expect(orderAgentTargets(agents, ['worker', 'missing', 'claude']).map(({ id }) => id)).toEqual([
    'worker',
    'claude',
    'codex',
    'bot'
  ])
})

it('cycles only waiting agents and wraps after the last one', () => {
  const ordered = orderAgentTargets(agents, [])
  expect(nextWaitingAgent(ordered, 'codex')?.id).toBe('bot')
  expect(nextWaitingAgent(ordered, 'bot')?.id).toBe('claude')
  expect(nextWaitingAgent(ordered, 'claude')?.id).toBe('worker')
  expect(nextWaitingAgent(ordered, 'worker')?.id).toBe('bot')
  expect(nextWaitingAgent([agents[1]!], null)).toBeUndefined()
})
