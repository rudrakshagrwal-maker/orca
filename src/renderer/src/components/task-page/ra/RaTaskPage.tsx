// RA: Local task source mounted in Orca's main Tasks page.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  RailPage,
  RailPageBody,
  RailPageScroll,
  RAIL_PAGE_GUTTER_X
} from '@/components/rail-page/RailPage'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { activateWorktreeAgentPane } from '@/components/sidebar/workspace-card/activity/use-worktree-agent-activation'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { toast } from 'sonner'
import { resolveRuntimePath } from '../../../../../shared/file-access/cross-platform-path'
import {
  TASK_OWNERS,
  raTaskProject,
  type OpenTask,
  type RaTasksApi,
  type TaskAction,
  type TaskStartAgent
} from '../../../../../shared/ra-tasks'
import { TaskListBands } from '../ListBands'
import { PaginationBar } from '../PaginationBar'
import { RailPageViews } from '@/components/rail-page/RailPageToolbar'
import { raTaskOwner, type RaTaskRow as TaskRow } from './ra-task-list'
import {
  launchRaTaskAgent,
  linkRaTaskAgent,
  prepareRaTaskWorkspace,
  raTaskWorkspacePath
} from './ra-task-workspace'
import { startRaTask } from './ra-task-start'
import { RaTaskRow } from './RaTaskRow'
import { RaTaskBlockDialog, RaTaskDetail } from './RaTaskDetail'
import { RaTaskQuickAdd } from './RaTaskQuickAdd'
import { RaTaskSourcePicker } from './RaTaskSourcePicker'
import { EMPTY_RA_TASK_FILTERS, RaTaskProviderFilters, RaTaskSearch } from './RaTaskProviderFilters'
import { raTaskCompanyName } from './ra-task-copy'
import type { useRaTaskData } from './RaTaskDataProvider'
import { RaTaskBoard } from './RaTaskBoard'
import { RA_TASK_BACKLOG_COLUMNS, RA_TASK_FLIGHT_COLUMNS, RaTaskList } from './RaTaskList'

const PAGE_SIZE = 40

export function RaTaskPage({
  api,
  model
}: {
  api: RaTasksApi
  model: NonNullable<ReturnType<typeof useRaTaskData>>
}): React.JSX.Element {
  const t = useTranslate()
  const { rows, activeCompany, taskPaths, dispatchError, data, now } = model
  const close = useAppStore((state) => state.closeTaskPage)
  const pageData = useAppStore((state) => state.taskPageData)
  const modal = useAppStore((state) => state.activeModal)
  const [view, setView] = useState<'list' | 'board'>('list')
  const [localFilters, setFilters] = useState(EMPTY_RA_TASK_FILTERS)
  const filters = { ...localFilters, project: model.selectedProject }
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [selection, setSelection] = useState<string>()
  const [blocking, setBlocking] = useState<OpenTask>()
  const inputRef = useRef<HTMLInputElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const target = pageData.raQuickAdd ? inputRef : scrollRef
    const frame = requestAnimationFrame(() => target.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [pageData])

  const search = query.trim().toLowerCase()
  const matching = rows.filter(
    (row) =>
      (filters.company === null || row.company === filters.company) &&
      (filters.project === null || raTaskProject(row) === filters.project) &&
      (filters.status === null || row.group === filters.status) &&
      (filters.owner === null || (raTaskOwner(row) ?? '') === filters.owner) &&
      (filters.priority === null || (row.priority ?? '') === filters.priority) &&
      (filters.goal === null || (row.goal ?? '') === filters.goal) &&
      (!search ||
        `${row.title} ${row.task?.id ?? row.dispatch?.taskId ?? ''} ${raTaskCompanyName(row.company, t)} ${raTaskProject(row)} ${row.task?.tags?.join(' ') ?? ''}`
          .toLowerCase()
          .includes(search))
  )
  const live = RA_TASK_FLIGHT_COLUMNS.flatMap((key) => matching.filter((row) => row.group === key))
  const backlog = RA_TASK_BACKLOG_COLUMNS.flatMap((key) =>
    matching.filter((row) => row.group === key)
  )
  const totalPages = Math.max(1, Math.ceil(backlog.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages - 1)
  const visible = [
    ...live,
    ...backlog.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)
  ]
  const selected = rows.find((row) => row.id === selection)
  const root = data.snapshot?.workspaceRoot
  const run = (action: TaskAction) => data.mutate(() => api.run(action))
  const canMutate = Boolean(data.snapshot) && !data.pending
  const emptyText =
    matching.length === 0
      ? !data.snapshot && !data.readError
        ? t('ra.tasks.loading', 'Loading tasks…')
        : search || Object.values(filters).some((value) => value !== null)
          ? t('ra.tasks.noMatches', 'No matching tasks')
          : undefined
      : undefined

  function start(row: TaskRow, agent: TaskStartAgent): void {
    const task = row.task
    if (!root || !task || !('state' in task) || row.pane || row.dispatch) {
      return
    }
    void data.mutate(async () => {
      try {
        await startRaTask({
          task,
          agent,
          api,
          path: raTaskWorkspacePath(task, root, taskPaths),
          prepare: prepareRaTaskWorkspace,
          launch: (workspace, chosen, brief) => launchRaTaskAgent(task.id, workspace, chosen, brief)
        })
      } catch (error) {
        if (useAppStore.getState().activeView !== 'tasks') {
          toast.error(error instanceof Error ? error.message : 'Could not start the task.')
        }
        throw error
      }
    })
  }

  function focusAgent(row: TaskRow): (() => void) | undefined {
    const pane = row.pane
    if (pane) {
      return () => activateWorktreeAgentPane(pane.worktreeId, pane.tabId, pane.key, pane.hostId)
    }
    const handle = row.dispatch?.terminalHandle
    if (handle) {
      const target = row.dispatch?.target ?? { kind: 'local' }
      return () => {
        void callRuntimeRpc(target, 'terminal.focus', { terminal: handle }).catch(() => {
          toast.error(t('ra.tasks.focusFailed', 'Could not focus the agent.'))
        })
      }
    }
    return undefined
  }

  function makeTask(row: TaskRow): void {
    const pane = row.pane
    if (!pane || !canMutate) {
      return
    }
    const owner =
      TASK_OWNERS.find(
        (candidate) => candidate === (pane.agent === 'antigravity' ? 'agy' : pane.agent)
      ) ?? 'any'
    const task =
      `Continue ${row.title.replaceAll('\0', '').replace(/\s+/g, ' ').trim() || 'agent work'}`.slice(
        0,
        8000
      )
    void data.mutate(async () => {
      const added = await api.run({
        command: 'add',
        task,
        owner,
        company: row.company,
        project: raTaskProject(row),
        inFlight: true
      })
      linkRaTaskAgent(pane.key, added.id, pane.startedAt ?? undefined)
      return added
    })
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>): void {
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      blocking ||
      (modal && modal !== 'none')
    ) {
      return
    }
    const target = event.target
    if (!(target instanceof HTMLElement) || target.closest('[role="menu"]')) {
      return
    }
    const editing = target.closest('input, textarea, [contenteditable]') !== null
    if (event.key === 'Escape') {
      event.preventDefault()
      if (editing) {
        scrollRef.current?.focus()
      } else if (selected) {
        setSelection(undefined)
        scrollRef.current?.focus()
      } else {
        close()
      }
      return
    }
    if (editing) {
      return
    }
    if (event.key.toLowerCase() === 'n') {
      event.preventDefault()
      inputRef.current?.focus()
      return
    }
    const buttons = Array.from(
      scrollRef.current?.querySelectorAll<HTMLButtonElement>('[data-ra-task-row]') ?? []
    )
    const index = buttons.indexOf(buttons.find((button) => button === target) ?? buttons[0])
    const row = rows.find((candidate) => candidate.id === buttons[index]?.dataset.raTaskRow)
    if (target !== scrollRef.current && !buttons.some((button) => button === target)) {
      return
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const next = target === scrollRef.current ? 0 : index + (event.key === 'ArrowDown' ? 1 : -1)
      buttons[Math.max(0, Math.min(buttons.length - 1, next))]?.focus()
    } else if (event.key === 'Enter' && row) {
      event.preventDefault()
      setSelection(row.id)
    } else if (event.key.toLowerCase() === 'd' && canMutate && row?.task && 'state' in row.task) {
      event.preventDefault()
      void run({ command: 'done', id: row.task.id })
    }
  }

  function renderRow(row: TaskRow): React.JSX.Element {
    return (
      <RaTaskRow
        key={row.id}
        row={row}
        board={view === 'board'}
        now={now}
        selected={selection === row.id}
        pending={!canMutate}
        onOpen={() => setSelection(row.id)}
        onFocusAgent={
          row.group !== 'todo' && (row.group !== 'done' || view === 'board')
            ? focusAgent(row)
            : undefined
        }
        onAction={(action) => void run(action)}
        onStart={(agent) => start(row, agent)}
        onBlock={() => {
          if (row.task && 'state' in row.task) {
            setBlocking(row.task)
          }
        }}
        onMakeTask={() => makeTask(row)}
      />
    )
  }

  return (
    <RailPage data-task-page="" aria-busy={data.pending} onKeyDown={onKeyDown}>
      <TaskListBands
        close={close}
        scope={<RaTaskSourcePicker />}
        views={
          <RailPageViews
            label={t('ra.tasks.view', 'Task view')}
            items={[
              { value: 'list', label: t('ra.tasks.listView', 'List') },
              { value: 'board', label: t('ra.tasks.boardView', 'Board') }
            ]}
            value={view}
            onValueChange={setView}
          />
        }
        controls={
          <RaTaskSearch
            query={query}
            onQuery={(value) => {
              setQuery(value)
              setPage(0)
            }}
          />
        }
        notices={
          data.readError || data.actionError || dispatchError ? (
            <>
              {data.readError || data.actionError ? (
                <p role="alert" className="text-xs text-destructive">
                  {data.readError || data.actionError}
                </p>
              ) : null}
              {dispatchError ? (
                <p role="status" className="text-xs text-muted-foreground">
                  {t('ra.tasks.dispatchRefreshFailed', 'Some Orca work could not be refreshed.')}
                </p>
              ) : null}
            </>
          ) : undefined
        }
      />
      <RailPageBody>
        <div className={cn('flex shrink-0 flex-col gap-2.5 py-2.5', RAIL_PAGE_GUTTER_X)}>
          <RaTaskProviderFilters
            rows={rows}
            filters={filters}
            onChange={(value) => {
              setFilters(value)
              model.setSelectedProject(value.project)
              setPage(0)
            }}
          />
          <RaTaskQuickAdd
            inputRef={inputRef}
            activeCompany={activeCompany}
            pending={data.pending}
            disabled={!data.snapshot}
            onAdd={async (value, owner, task) =>
              Boolean(
                await run({
                  command: 'add',
                  company: value,
                  owner,
                  task,
                  project: model.selectedProject ?? undefined
                })
              )
            }
          />
        </div>
        <div className="relative flex min-h-0 flex-1">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <RailPageScroll
              ref={scrollRef}
              tabIndex={0}
              aria-label={
                view === 'board'
                  ? t('ra.tasks.taskBoard', 'Task board')
                  : t('ra.tasks.taskList', 'Task list')
              }
              className={cn(
                'scrollbar-sleek min-h-0 flex-1 pb-3 outline-none',
                RAIL_PAGE_GUTTER_X,
                view === 'board' ? 'overflow-auto' : 'overflow-y-auto'
              )}
            >
              {view === 'board' ? (
                <>
                  {emptyText ? (
                    <p role="status" className="pb-2 text-sm text-muted-foreground">
                      {emptyText}
                    </p>
                  ) : null}
                  <RaTaskBoard rows={matching} status={filters.status} renderRow={renderRow} />
                </>
              ) : (
                <RaTaskList
                  rows={matching}
                  visible={visible}
                  status={filters.status}
                  emptyText={emptyText}
                  renderRow={renderRow}
                />
              )}
            </RailPageScroll>
            {view === 'list' && totalPages > 1 ? (
              <PaginationBar
                currentPage={currentPage}
                totalPages={totalPages}
                loadingTarget={null}
                onPageChange={(next) => {
                  setPage(next)
                  scrollRef.current?.scrollTo(0, 0)
                }}
              />
            ) : null}
          </div>
          {selected ? (
            <RaTaskDetail
              key={selected.id}
              row={selected}
              now={now}
              pending={!canMutate}
              onClose={() => {
                setSelection(undefined)
                scrollRef.current?.focus()
              }}
              onFocusAgent={focusAgent(selected)}
              onStart={(agent) => start(selected, agent)}
              onFile={(file) => {
                if (!root) {
                  return
                }
                void data.mutate(async () => {
                  if (
                    !(await window.api.shell.openFilePath(resolveRuntimePath(root, file), 'local'))
                  ) {
                    throw new Error(
                      t('ra.tasks.fileOpenFailed', 'Could not open the claimed file.')
                    )
                  }
                })
              }}
            />
          ) : null}
        </div>
      </RailPageBody>
      {blocking ? (
        <RaTaskBlockDialog
          task={blocking}
          pending={data.pending}
          onClose={() => setBlocking(undefined)}
          onBlock={async (reason) => {
            if (await run({ command: 'block', id: blocking.id, reason })) {
              setBlocking(undefined)
            }
          }}
        />
      ) : null}
    </RailPage>
  )
}
