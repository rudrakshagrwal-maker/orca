// RA: Send the task and its file-claim instructions through Orca's worker handoff.
import type { OpenTask, RaTasksApi, TaskStartAgent } from '../../../../../shared/ra-tasks'

const BRIEF_HEADING = 'RA Tasks '
const startingTasks = new Set<string>()

export function raTaskIdFromBrief(prompt: string | undefined): string | undefined {
  return prompt?.match(/^RA Tasks (T\d{3,})\r?\n/)?.[1]
}

export function taskLaunchAgent(agent: TaskStartAgent): 'codex' | 'claude' | 'antigravity' {
  return agent === 'agy' ? 'antigravity' : agent
}

export async function startRaTask<T>({
  task,
  agent,
  path,
  api,
  prepare,
  launch
}: {
  task: OpenTask
  agent: TaskStartAgent
  path: string
  api: Pick<RaTasksApi, 'run'>
  prepare: (path: string) => Promise<T>
  launch: (target: T, agent: ReturnType<typeof taskLaunchAgent>, prompt: string) => Promise<void>
}): Promise<void> {
  if (startingTasks.has(task.id)) {
    throw new Error('An agent is already starting for this task.')
  }
  startingTasks.add(task.id)
  try {
    const target = await prepare(path)
    const started = await api.run({ command: 'start', id: task.id })
    const brief = [
      `${BRIEF_HEADING}${started.id}`,
      started.task,
      '',
      `Before editing, claim the files you will touch with tasks claim ${started.id} <path> using the tasks CLI.`
    ].join('\n')
    await launch(target, taskLaunchAgent(agent), brief)
  } finally {
    startingTasks.delete(task.id)
  }
}
