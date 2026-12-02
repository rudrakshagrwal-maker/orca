// RA: Restore the shared Tasks workflow from ra-final.
export const TASK_COMPANIES = ['EV', 'SAFURE', 'A2Z', 'SIDE', 'SETUP'] as const
export const TASK_OWNERS = ['claude', 'codex', 'agy', 'RA', 'box'] as const

export type TaskCompany = (typeof TASK_COMPANIES)[number]
export type TaskOwner = (typeof TASK_OWNERS)[number]
export type TaskAssignee = TaskOwner | 'any'
export const TASK_START_AGENTS = ['codex', 'claude', 'agy'] as const
export type TaskStartAgent = (typeof TASK_START_AGENTS)[number]

export const TASK_COMPANY_NAMES: Record<TaskCompany, string> = {
  SAFURE: 'SAFURE',
  EV: 'EcoValley',
  A2Z: 'A2Z',
  SIDE: 'Side projects',
  SETUP: 'Tools'
}

export const TASK_PROJECT_PATHS: Record<TaskCompany, string> = {
  SAFURE: 'Projects/SAFURE',
  EV: 'Projects/EcoValley',
  A2Z: 'Projects/A2Z Livestock',
  SIDE: 'Projects/Side-Projects',
  SETUP: '.'
}

export type TaskProjectPaths = Partial<Record<TaskCompany, string>>
export type RaTaskMetadata = { priority?: string; goal?: string }

export const TASK_PROJECT_NAMES: Record<TaskCompany, string> = {
  EV: 'EcoValley',
  SAFURE: 'SAFURE',
  A2Z: 'A2Z Livestock',
  SIDE: 'Side-Projects',
  SETUP: 'Workspace'
}

export function raTaskProject(task: { company: TaskCompany; project?: string }): string {
  return task.project?.trim() || TASK_PROJECT_NAMES[task.company]
}

export const RA_TASK_STUCK_DEFAULT_MINUTES = 20

export function raTaskStuckMinutes(value: number | undefined): number {
  return value !== undefined && Number.isSafeInteger(value) && value >= 1
    ? value
    : RA_TASK_STUCK_DEFAULT_MINUTES
}

type TaskIdentity = {
  id: string
  company: TaskCompany
  task: string
  owner: TaskAssignee
  project?: string
  tags?: string[]
  checklist?: string[]
}

export type OpenTask = TaskIdentity & {
  state: 'doing' | 'todo' | 'blocked'
  blocked_on: string
  due: string
  added: string
  files: string[]
  notes?: string
  startedAt?: string
} & RaTaskMetadata

export type CompletedTask = TaskIdentity & { completedAt: string } & RaTaskMetadata

export type TaskSnapshot = {
  open: OpenTask[]
  completed: CompletedTask[]
  workspaceRoot: string
}

export type ChangedTask = Omit<OpenTask, 'state'> & { state: OpenTask['state'] | 'done' }

export type TaskAction =
  | {
      command: 'add'
      company: TaskCompany
      owner: TaskAssignee
      task: string
      project?: string
      inFlight?: true
    }
  | { command: 'block'; id: string; reason: string }
  | { command: 'start' | 'done' | 'release' | 'unblock'; id: string }

export type RaTasksApi = {
  getSnapshot: () => Promise<TaskSnapshot>
  run: (action: TaskAction) => Promise<ChangedTask>
  onChanged: (callback: () => void) => () => void
}

// The CLI rolls its completion ledger at midnight IST.
export function taskDay(now: number): string {
  return new Date(now + 330 * 60_000).toISOString().slice(0, 10)
}
