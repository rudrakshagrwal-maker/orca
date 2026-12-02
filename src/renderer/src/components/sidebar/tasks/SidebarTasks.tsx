import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ChevronRight, CircleDashed, Folder, LoaderCircle, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AgentQuestionIcon } from '@/components/AgentQuestionIcon'
import { useNowSnapshot } from '@/hooks/use-now'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { TASK_COMPANIES, TASK_OWNERS, isWaitingOnRa, taskDay, type OpenTask, type RaTasksApi, type TaskSnapshot } from '../../../../../shared/ra-tasks'
import { projectFolderColor } from '../project-folder-color'

const PROJECT_NAMES = { EV: 'EcoValley', SAFURE: 'SAFURE', A2Z: 'A2Z Livestock', SIDE: 'Side projects', SETUP: 'Workspace' }

export default function SidebarTasks({ expanded = false }: { expanded?: boolean }): React.JSX.Element {
  const api = window.api && 'raTasks' in window.api ? window.api.raTasks : undefined
  return api ? <TaskList api={api} expanded={expanded} /> : <p className="ra-empty">Shared tasks are available on the Windows desktop.</p>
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

function TaskList({ api, expanded }: { api: RaTasksApi; expanded: boolean }): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<TaskSnapshot>()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [company, setCompany] = useState('')
  const [owner, setOwner] = useState('RA')
  const [pending, setPending] = useState(false)
  const inFlight = useRef(false)
  const today = useNowSnapshot(30_000, taskDay)
  useEffect(() => api.onChanged(() => setRevision((value) => value + 1)), [api])
  useEffect(() => {
    let current = true
    void api.getSnapshot().then((next) => { if (current) { setSnapshot(next); setError('') } }, (reason: unknown) => { if (current) setError(readIpcErrorDetail(reason) ?? String(reason)) })
    return () => { current = false }
  }, [api, revision, today])
  async function add(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const selectedCompany = TASK_COMPANIES.find((value) => value === company)
    const selectedOwner = TASK_OWNERS.find((value) => value === owner)
    if (!title.trim() || !selectedCompany || !selectedOwner || inFlight.current) return
    inFlight.current = true
    setPending(true)
    try {
      await api.run({ command: 'add', company: selectedCompany, owner: selectedOwner, task: title.trim() })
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
    {!snapshot ? <p className="ra-empty">{error ? 'Tasks unavailable.' : 'Loading tasks…'}</p> : <>
      <TaskSection
        name="Waiting on you"
        tasks={tasks.filter(isWaitingOnRa)}
        icon={<AgentQuestionIcon className="ra-icon ra-question" />}
        expanded={expanded}
        waiting
      />
      <div className="ra-divider" />
      {(['SETUP', 'SAFURE', 'EV', 'A2Z', 'SIDE'] as const).map((project) => <TaskSection
        key={project}
        name={PROJECT_NAMES[project]}
        tasks={tasks.filter((task) => task.company === project)}
        icon={<Folder className="ra-icon" style={{ color: projectFolderColor(PROJECT_NAMES[project]) }} />}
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
        <Select value={company} onValueChange={setCompany} disabled={pending}>
          <SelectTrigger aria-label="Company" size="sm" density="compact" className="min-w-0 flex-1">
            <SelectValue placeholder="Company" />
          </SelectTrigger>
          <SelectContent>{TASK_COMPANIES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={owner} onValueChange={setOwner} disabled={pending}>
          <SelectTrigger aria-label="Owner" size="sm" density="compact" className="min-w-0 flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>{TASK_OWNERS.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
        </Select>
        <Button type="submit" size="xs" disabled={!snapshot || !title.trim() || !company || pending}>Add</Button>
      </div>
    </form> : null}
  </>
}
