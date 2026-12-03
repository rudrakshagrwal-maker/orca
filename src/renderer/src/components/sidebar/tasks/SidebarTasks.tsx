import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ChevronRight, CircleDashed, LoaderCircle, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AgentQuestionIcon } from '@/components/AgentQuestionIcon'
import { useNowSnapshot } from '@/hooks/use-now'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { isWaitingOnRa, taskDay, type OpenTask, type RaTasksApi, type TaskSnapshot } from '../../../../../shared/ra-tasks'
import { ProjectTile } from '../RaProjectCards'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { useSidebarAgentRows } from '../use-sidebar-agent-rows'
import { activateWorktreeAgentPane } from '../workspace-card/activity/use-worktree-agent-activation'
import { resolveAgentSessionTitle } from '../../../../../shared/tab-title-resolution'

const WAITING_STATES = new Set(['waiting', 'blocked', 'permission'])

/** RA: Waiting on you lists only live agent sessions that are asking him something right now. */
function WaitingAgents(): React.JSX.Element | null {
  const { rows } = useSidebarAgentRows()
  const waiting = rows.filter((row) => row.rowSource === 'live' && WAITING_STATES.has(row.state))
  if (!waiting.length) return null
  return <>
    <section className="ra-task-section" data-open="true" data-waiting="true">
      <div className="ra-section-heading">
        <AgentQuestionIcon className="ra-icon ra-question" />
        <span className="ra-label">Waiting on you</span>
        <span className="ra-count">{waiting.length}</span>
      </div>
      <div className="ra-task-body">
        {waiting.map((row) => {
          const title = resolveAgentSessionTitle(row.tab, row.entry.terminalTitle, 'Untitled session')
          return <button
            type="button"
            className="ra-task-row"
            key={row.paneKey}
            title={title}
            onClick={() => activateWorktreeAgentPane(row.tab.worktreeId, row.tab.id, row.activationPaneKey ?? row.paneKey)}
          >
            <AgentTypeIcon agentType={row.agentType} size={14} />
            <span className="ra-label">{title}</span>
          </button>
        })}
      </div>
    </section>
    <div className="ra-divider" />
  </>
}

const PROJECT_NAMES = { EV: 'EcoValley', SAFURE: 'SAFURE', A2Z: 'A2Z Livestock', SIDE: 'Side projects', SETUP: 'Workspace' }

export default function SidebarTasks({ active, expanded }: { active: boolean; expanded: boolean }): React.JSX.Element {
  const api = window.api && 'raTasks' in window.api ? window.api.raTasks : undefined
  return api ? <TaskList api={api} active={active} expanded={expanded} /> : <p className="ra-empty">Shared tasks are available on the Windows desktop.</p>
}

function TaskSection({ name, tasks, icon, expanded, waiting = false }: { name: string; tasks: OpenTask[]; icon: ReactNode; expanded: boolean; waiting?: boolean }): React.JSX.Element {
  const [open, setOpen] = useState(expanded)
  useEffect(() => setOpen(expanded), [expanded])
  return <section className="ra-task-section" data-open={open} data-waiting={waiting}>
    <button
      type="button"
      className="ra-section-heading"
      aria-expanded={open}
      onClick={() => setOpen(!open)}
    >
      {icon}
      <span className="ra-label">{name}</span>
      <span className="ra-count">{tasks.length}</span>
      <ChevronRight className="ra-chevron" />
    </button>
    <div className="ra-fold" inert={!open}>
      <div>
        <div className="ra-task-body">
          {tasks.map((task) => <div
            className="ra-task-row"
            key={task.id}
            title={`${task.id}: ${task.task}${task.blocked_on ? ` — ${task.blocked_on}` : ''}`}
          >
            {isWaitingOnRa(task) ? <AgentQuestionIcon className="ra-status ra-question" /> : task.state === 'doing' ? <LoaderCircle className="ra-status ra-running" aria-label="In flight" /> : <CircleDashed
              className="ra-status ra-next"
              aria-label={task.state === 'blocked' ? 'Blocked' : 'Up next'}
            />}
            <span className="ra-label">{task.task}</span>
            <span className="ra-task-who">{waiting ? PROJECT_NAMES[task.company] : isWaitingOnRa(task) ? 'you' : task.owner}</span>
          </div>)}
          {!tasks.length ? <p className="ra-empty">No tasks.</p> : null}
        </div>
      </div>
    </div>
  </section>
}

function TaskList({ api, active, expanded }: { api: RaTasksApi; active: boolean; expanded: boolean }): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<TaskSnapshot>()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [pending, setPending] = useState(false)
  const inFlight = useRef(false)
  const snapshotRequest = useRef<Promise<TaskSnapshot>>(undefined)
  const today = useNowSnapshot(30_000, taskDay, active)
  useEffect(() => {
    if (!active) return undefined
    return api.onChanged(() => setRevision((value) => value + 1))
  }, [active, api])
  useEffect(() => {
    if (!active) return
    let current = true
    async function refresh(): Promise<void> {
      // Only the latest invalidation may follow a read already in flight.
      await snapshotRequest.current?.catch(() => {})
      if (!current) return
      try {
        snapshotRequest.current = api.getSnapshot()
        const next = await snapshotRequest.current
        if (current) {
          setSnapshot(next)
          setError('')
        }
      } catch (reason) {
        if (current) setError(readIpcErrorDetail(reason) ?? String(reason))
      } finally {
        snapshotRequest.current = undefined
      }
    }
    void refresh()
    return () => { current = false }
  }, [active, api, revision, today])
  async function add(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (!title.trim() || inFlight.current) return
    inFlight.current = true
    setPending(true)
    try {
      await api.run({ command: 'add', task: title.trim() })
      setTitle('')
      setRevision((value) => value + 1)
    } catch (reason) { setError(readIpcErrorDetail(reason) ?? String(reason)) }
    finally { inFlight.current = false; setPending(false) }
  }
  const tasks = snapshot?.open ?? []
  return <>
    {error ? <div role="alert" className="ra-error">
      {error}
      <button type="button" onClick={() => setRevision((value) => value + 1)}>Retry</button>
    </div> : null}
    {!snapshot ? (error ? null : <p className="ra-empty">Loading tasks…</p>) : <>
      <WaitingAgents />
      {(['SETUP', 'SAFURE', 'EV', 'A2Z', 'SIDE'] as const).map((project) => <TaskSection
        key={project}
        name={PROJECT_NAMES[project]}
        tasks={tasks.filter((task) => task.company === project)}
        icon={<ProjectTile name={PROJECT_NAMES[project]} />}
        expanded={expanded}
      />)}
    </>}
    <button
      type="button"
      className="ra-row ra-quick-add"
      aria-expanded={adding}
      onClick={() => setAdding(!adding)}
    ><Plus size={14} />New task</button>
    {adding ? <form onSubmit={(event) => void add(event)} className="grid gap-1.5 px-2 pb-2">
      <Input
        density="compact"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        disabled={pending}
        aria-label="New task"
        placeholder="New task"
        required
      />
      <div className="flex items-center gap-1.5">
        <span className="ra-empty flex-1 p-0">Donna files it.</span>
        <Button type="submit" size="xs" disabled={!snapshot || !title.trim() || pending}>Add</Button>
      </div>
    </form> : null}
  </>
}
