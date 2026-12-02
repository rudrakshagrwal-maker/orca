// RA: The CLI owns the transition before an Orca worker receives the task.
import { describe, expect, it } from 'vitest'
import type { OpenTask } from '../../../../../shared/ra-tasks'
import { raTaskIdFromBrief, startRaTask } from './ra-task-start'

const task: OpenTask = {
  id: 'T108',
  company: 'A2Z',
  task: 'Check stock',
  owner: 'any',
  state: 'todo',
  blocked_on: '',
  due: '',
  added: '2026-12-02',
  files: []
}

describe('RA task worker handoff', () => {
  it('delivers the CLI-confirmed task and file claim instruction in the mapped project', async () => {
    let phase = 'unprepared'
    await startRaTask({
      task,
      path: 'C:/Workspace/Projects/A2Z Livestock',
      agent: 'agy',
      api: {
        async run(action) {
          expect(phase).toBe('C:/Workspace/Projects/A2Z Livestock')
          expect(action).toEqual({ command: 'start', id: 'T108' })
          phase = 'started'
          return { ...task, task: 'Recheck stock', state: 'doing' }
        }
      },
      async prepare(path) {
        phase = path
        return 'workspace-id'
      },
      async launch(workspace, agent, brief) {
        expect(phase).toBe('started')
        expect(workspace).toBe('workspace-id')
        expect(agent).toBe('antigravity')
        expect(raTaskIdFromBrief(brief)).toBe('T108')
        expect(brief).toContain('Recheck stock')
        expect(brief).toContain('tasks claim T108 <path>')
        phase = 'launched'
      }
    })
    expect(phase).toBe('launched')
  })

  it('does not launch when the task transition fails', async () => {
    await expect(
      startRaTask({
        task,
        path: 'C:/Workspace/Projects/A2Z Livestock',
        agent: 'codex',
        prepare: async (path) => path,
        api: {
          async run() {
            throw new Error('The task is blocked.')
          }
        },
        launch: async () => {
          throw new Error('A worker received a blocked task')
        }
      })
    ).rejects.toThrow('The task is blocked.')
  })

  it('keeps one start per task while the agent opens', async () => {
    const opening = Promise.withResolvers<void>()
    const args = {
      task,
      agent: 'codex' as const,
      path: 'C:/Workspace/Projects/A2Z Livestock',
      prepare: async (path: string) => path,
      api: { run: async () => ({ ...task, state: 'doing' as const }) },
      launch: () => opening.promise
    }
    const first = startRaTask(args)
    try {
      await expect(startRaTask(args)).rejects.toThrow('already starting')
    } finally {
      opening.resolve()
      await first
    }
  })
})
