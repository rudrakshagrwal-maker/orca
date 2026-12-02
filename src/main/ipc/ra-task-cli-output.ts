// RA: Restore the shared Tasks workflow from ra-final.
import { z } from 'zod'
import { TASK_COMPANIES, TASK_OWNERS, type CompletedTask } from '../../shared/ra-tasks'

const identity = z.object({
  id: z.string().regex(/^T[0-9]{3,}$/),
  company: z.enum(TASK_COMPANIES),
  task: z.string().min(1),
  owner: z.enum(TASK_OWNERS)
})

const taskFields = identity.extend({
  blocked_on: z.string(),
  due: z.string(),
  added: z.iso.date(),
  files: z.array(z.string())
})
const openTask = taskFields.extend({ state: z.enum(['doing', 'todo', 'blocked']) })
const changedTask = taskFields.extend({ state: z.enum(['doing', 'todo', 'blocked', 'done']) })
const cliError = z.object({ error: z.string().min(1) })

export function parseTaskCliOutput<T>(
  stdout: string,
  code: number | null,
  schema: z.ZodType<T>
): T {
  let data: unknown
  try {
    data = JSON.parse(stdout)
  } catch {
    throw new Error('The task CLI did not return JSON.')
  }
  if (code !== 0) {
    const failure = cliError.safeParse(data)
    throw new Error(failure.success ? failure.data.error : 'The task CLI command failed.')
  }
  const result = schema.safeParse(data)
  if (!result.success) {
    throw new Error('The task CLI returned invalid task data.')
  }
  return result.data
}

export const taskListOutput = z.array(openTask)
export const taskActionOutput = changedTask

export function parseTaskCompletionLog(log: string): CompletedTask[] {
  const completed: CompletedTask[] = []
  for (const line of log.split(/\r?\n/)) {
    const entry =
      /^(\d{2}:\d{2}:\d{2}) · STATE · (T\d{3,}) done · \[([^/]+)\/([^\]]+)\] (.+)$/.exec(line)
    if (entry) {
      const [, completedAt, id, company, owner, task] = entry
      completed.push({ ...identity.parse({ id, company, owner, task }), completedAt })
    }
  }
  return completed.reverse()
}
