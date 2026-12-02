// RA: Restore the shared Tasks workflow from ra-final.
import { z } from 'zod'
import { TASK_COMPANIES, TASK_OWNERS, type CompletedTask } from '../../shared/ra-tasks'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'

const identity = lazyZodSchema(() =>
  z.object({
    id: z.string().regex(/^T[0-9]{3,}$/),
    company: z.enum(TASK_COMPANIES),
    task: z.string().min(1),
    owner: z.enum([...TASK_OWNERS, 'any']),
    project: z.string().optional(),
    tags: z.array(z.string()).optional(),
    checklist: z.array(z.string().regex(/^- \[[ xX]\] /)).optional(),
    priority: z.union([z.string(), z.number().int().min(0).max(4).transform(String)]).optional(),
    goal: z.string().optional()
  })
)

const taskFields = lazyZodSchema(() =>
  identity.extend({
    blocked_on: z.string(),
    due: z.string(),
    added: z.iso.date(),
    files: z.array(z.string()),
    notes: z.string().optional(),
    startedAt: z.iso.datetime({ offset: true }).optional()
  })
)
const cliError = lazyZodSchema(() => z.object({ error: z.string().min(1) }))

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

export const taskListOutput = lazyZodSchema(() =>
  z.array(taskFields.extend({ state: z.enum(['doing', 'todo', 'blocked']) }))
)
export const taskActionOutput = lazyZodSchema(() =>
  taskFields.extend({ state: z.enum(['doing', 'todo', 'blocked', 'done']) })
)

export function parseTaskCompletionLog(log: string): CompletedTask[] {
  const completed: CompletedTask[] = []
  for (const line of log.split(/\r?\n/)) {
    const entry =
      /^(\d{2}:\d{2}:\d{2}) · STATE · (T\d{3,}) done · \[([^/]+)\/([^\]]+)\] (.+)$/.exec(line)
    if (entry) {
      const [, completedAt, id, company, owner, task] = entry
      const parsed = identity.safeParse({ id, company, owner, task })
      if (parsed.success) {
        completed.push({ ...parsed.data, completedAt })
      }
    }
  }
  return completed.toReversed()
}
