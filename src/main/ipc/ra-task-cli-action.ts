// RA: Keep renderer text in positional arguments at the task CLI boundary.
import { z } from 'zod'
import { TASK_COMPANIES, TASK_OWNERS } from '../../shared/ra-tasks'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'

const taskAction = lazyZodSchema(() => {
  const id = z.string().regex(/^T[0-9]{3,}$/)
  const line = z
    .string()
    .trim()
    .min(1)
    .max(8_000)
    .regex(/^[^\r\n]+$/)
    .refine((value) => !value.includes('\0'))
  return z.discriminatedUnion('command', [
    z.object({
      command: z.literal('add'),
      company: z.enum(TASK_COMPANIES),
      owner: z.enum([...TASK_OWNERS, 'any']),
      task: line,
      project: line.optional(),
      inFlight: z.literal(true).optional()
    }),
    z.object({ command: z.literal('block'), id, reason: line }),
    z.object({ command: z.enum(['start', 'done', 'release', 'unblock']), id })
  ])
})

export function raTaskCliArgs(raw: unknown): string[] {
  const parsed = taskAction.safeParse(raw)
  if (!parsed.success) {
    throw new Error('Enter a valid task action and keep task text on one line.')
  }
  const action = parsed.data
  if (action.command === 'add') {
    // The deployed CLI requires an owner. Box is its shared bot queue.
    const owner = action.owner === 'any' ? 'box' : action.owner
    return [
      'add',
      ...(action.inFlight ? ['--state', 'doing', '--force'] : []),
      ...(action.project ? [`--project=${action.project}`] : []),
      '--',
      action.company,
      owner,
      action.task
    ]
  }
  if (action.command === 'block') {
    return ['block', '--', action.id, action.reason]
  }
  return [action.command, action.id]
}
