// RA: Restore the shared Tasks workflow from ra-final.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import {
  TASK_COMPANIES,
  TASK_OWNERS,
  taskDay,
  type RaTasksApi,
  type TaskAction,
  type TaskSnapshot
} from '../../../../../shared/ra-tasks'
import { useAllAgentPaneThreads } from '@/components/activity/threads/use-agent-pane-threads'
import { SidebarTaskRow } from './SidebarTaskRow'

const TASK_VIEWS = ['doing', 'todo', 'blocked', 'done'] as const
type TaskView = (typeof TASK_VIEWS)[number]

export default function SidebarTasks(): React.JSX.Element {
  const t = useTranslate()
  const api = window.api && 'raTasks' in window.api ? window.api.raTasks : undefined
  return api ? (
    <TaskList api={api} />
  ) : (
    <p className="px-3 py-2 text-xs text-muted-foreground">
      {t('ra.tasks.desktopOnly', 'Shared tasks are available on the Windows desktop.')}
    </p>
  )
}

function TaskList({ api }: { api: RaTasksApi }): React.JSX.Element {
  const t = useTranslate()
  const [view, setView] = useState<TaskView>('doing')
  const [title, setTitle] = useState('')
  const [company, setCompany] = useState('')
  const [owner, setOwner] = useState('RA')
  const [blocking, setBlocking] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [snapshot, setSnapshot] = useState<TaskSnapshot>()
  const [readError, setReadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [pending, setPending] = useState(false)
  const [revision, setRevision] = useState(0)
  const inFlight = useRef(false)
  const today = useNowSnapshot(30_000, taskDay)
  const { allThreads: rows } = useAllAgentPaneThreads({ badgeOnly: true })

  useEffect(() => api.onChanged(() => setRevision((value) => value + 1)), [api])
  useEffect(() => {
    let current = true
    void api.getSnapshot().then(
      (next) => {
        if (current) {
          setSnapshot(next)
          setReadError('')
        }
      },
      (error: unknown) => {
        if (current) {
          setReadError(readIpcErrorDetail(error) ?? String(error))
        }
      }
    )
    return () => {
      current = false
    }
  }, [api, revision, today])

  async function run(action: TaskAction): Promise<boolean> {
    if (inFlight.current) {
      return false
    }
    inFlight.current = true
    setPending(true)
    setActionError('')
    try {
      await api.run(action)
      return true
    } catch (error) {
      setActionError(readIpcErrorDetail(error) ?? String(error))
      return false
    } finally {
      inFlight.current = false
      setPending(false)
      setRevision((value) => value + 1)
    }
  }

  async function add(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const selectedCompany = TASK_COMPANIES.find((value) => value === company)
    const selectedOwner = TASK_OWNERS.find((value) => value === owner)
    if (
      title.trim() &&
      selectedCompany &&
      selectedOwner &&
      (await run({
        command: 'add',
        company: selectedCompany,
        owner: selectedOwner,
        task: title.trim()
      }))
    ) {
      setTitle('')
      setView('todo')
    }
  }

  const labels = {
    doing: t('ra.tasks.inFlight', 'In flight'),
    todo: t('ra.tasks.todo', 'Todo'),
    blocked: t('ra.tasks.blocked', 'Blocked'),
    done: t('ra.tasks.doneToday', 'Done today')
  }
  const tasks =
    view === 'done'
      ? (snapshot?.completed ?? [])
      : (snapshot?.open.filter((task) => task.state === view) ?? [])
  const groups =
    view === 'doing'
      ? TASK_OWNERS.map((taskOwner) => ({
          name: taskOwner,
          tasks: tasks.filter((task) => task.owner === taskOwner)
        }))
      : [{ name: '', tasks }]

  return (
    <section
      aria-label={t('ra.sidebar.tasks', 'Tasks')}
      className="flex min-h-0 flex-1 flex-col text-worktree-sidebar-foreground"
    >
      <form onSubmit={(event) => void add(event)} className="grid shrink-0 gap-1.5 px-2 pb-2">
        <Input
          density="compact"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          disabled={pending}
          aria-label={t('ra.tasks.newTask', 'New task')}
          placeholder={t('ra.tasks.newTask', 'New task')}
          required
        />
        <div className="flex items-center gap-1.5">
          <Select value={company} onValueChange={setCompany} disabled={pending}>
            <SelectTrigger
              aria-label={t('ra.tasks.company', 'Company')}
              size="sm"
              density="compact"
              className="h-7 min-w-0 flex-1 gap-1 px-2"
            >
              <SelectValue placeholder={t('ra.tasks.company', 'Company')} />
            </SelectTrigger>
            <SelectContent>
              {TASK_COMPANIES.map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={owner} onValueChange={setOwner} disabled={pending}>
            <SelectTrigger
              aria-label={t('ra.tasks.owner', 'Owner')}
              size="sm"
              density="compact"
              className="h-7 min-w-0 flex-1 gap-1 px-2"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASK_OWNERS.map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="submit"
            size="xs"
            disabled={!snapshot || !title.trim() || !company || pending}
          >
            {t('ra.tasks.add', 'Add')}
          </Button>
        </div>
      </form>
      <div className="shrink-0 border-b border-worktree-sidebar-border px-2 pb-2">
        <ToggleGroup
          variant="segmented"
          size="xs"
          type="single"
          spacing={1}
          value={view}
          onValueChange={(value) => {
            const next = TASK_VIEWS.find((option) => option === value)
            if (next) {
              setView(next)
            }
          }}
          aria-label={t('ra.tasks.view', 'Task view')}
          className="grid w-full grid-cols-2 bg-muted p-0.5"
        >
          {TASK_VIEWS.map((value) => (
            <ToggleGroupItem
              key={value}
              value={value}
              className="data-[state=on]:text-teal-700 dark:data-[state=on]:text-teal-300"
            >
              {labels[value]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {readError || (actionError && !blocking) ? (
        <div className="px-3 py-2 text-xs text-destructive" role="alert">
          <p className="whitespace-pre-wrap break-words">{readError || actionError}</p>
          {readError ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setRevision((value) => value + 1)}
            >
              {t('ra.tasks.retry', 'Retry')}
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="worktree-sidebar-scrollbar min-h-0 flex-1 overflow-y-auto px-1 py-1">
        {tasks.length === 0 && !readError ? (
          <p role="status" className="px-2 py-1 text-xs text-muted-foreground">
            {snapshot
              ? t('ra.tasks.empty', 'No tasks in this view.')
              : t('ra.tasks.loading', 'Loading tasks…')}
          </p>
        ) : null}
        {groups
          .filter((group) => group.tasks.length > 0)
          .map((group) => (
            <div key={group.name}>
              {group.name ? (
                <h3 className="px-2 py-1 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.name}
                </h3>
              ) : null}
              <ul aria-label={group.name || labels[view]}>
                {group.tasks.map((task) => {
                  const liveAgents =
                    view === 'doing'
                      ? rows.filter(
                          (row) =>
                            row.currentAgentEntry !== null &&
                            (row.agentType === task.owner ||
                              (task.owner === 'agy' && row.agentType === 'antigravity'))
                        )
                      : []
                  const agent =
                    liveAgents.find(
                      (row) => row.currentAgentEntry?.orchestration?.taskId === task.id
                    ) ?? liveAgents.sort((a, b) => b.latestTimestamp - a.latestTimestamp)[0]
                  return (
                    <SidebarTaskRow
                      key={task.id}
                      task={task}
                      today={today}
                      agent={agent}
                      pending={pending}
                      run={(action) => void run(action)}
                      block={(id) => {
                        setActionError('')
                        setReason('')
                        setBlocking(id)
                      }}
                    />
                  )
                })}
              </ul>
            </div>
          ))}
      </div>
      {blocking ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !pending) {
              setBlocking(null)
              setActionError('')
            }
          }}
        >
          <DialogContent size="compact" aria-describedby={undefined}>
            <DialogTitle>{t('ra.tasks.blockTask', 'Block {{id}}', { id: blocking })}</DialogTitle>
            <form
              className="grid gap-3"
              onSubmit={async (event) => {
                event.preventDefault()
                if (
                  reason.trim() &&
                  (await run({ command: 'block', id: blocking, reason: reason.trim() }))
                ) {
                  setBlocking(null)
                }
              }}
            >
              <Input
                aria-label={t('ra.tasks.blockReason', 'Block reason')}
                placeholder={t('ra.tasks.blockReason', 'Block reason')}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required
                disabled={pending}
              />
              {actionError ? (
                <p role="alert" className="text-xs text-destructive">
                  {actionError}
                </p>
              ) : null}
              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => {
                    setBlocking(null)
                    setActionError('')
                  }}
                >
                  {t('ra.tasks.cancel', 'Cancel')}
                </Button>
                <Button type="submit" disabled={!reason.trim() || pending}>
                  {t('ra.tasks.block', 'Block')}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </section>
  )
}
