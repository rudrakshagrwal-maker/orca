// RA: Inline creation for the local task source.
import { useState, type Ref } from 'react'
import { Bot, ChevronDown, Plus, UserRound } from 'lucide-react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { TASK_COMPANIES, type TaskAssignee, type TaskCompany } from '../../../../../shared/ra-tasks'
import { raTaskCompanyName } from './ra-task-copy'

const ADD_OWNERS = ['any', 'claude', 'codex', 'agy', 'RA'] as const
export function taskAgentName(agent: string, t: Translate = translate): string {
  switch (agent) {
    case 'any':
      return t('ra.tasks.anyAgent', 'Any agent')
    case 'RA':
      return t('ra.tasks.ownerYou', 'You')
    case 'antigravity':
      return 'agy'
    case 'claude':
      return 'Claude'
    case 'codex':
      return 'Codex'
    case 'box':
      return 'Box'
    default:
      return agent
  }
}

export function TaskOwnerIcon({ owner }: { owner: string }): React.JSX.Element {
  if (owner === 'RA') {
    return <UserRound className="size-3.5" aria-hidden />
  }
  if (owner === 'any' || owner === 'box') {
    return <Bot className="size-3.5" aria-hidden />
  }
  return <AgentTypeIcon agentType={owner === 'agy' ? 'antigravity' : owner} />
}

export function RaTaskQuickAdd({
  inputRef,
  activeCompany,
  pending,
  disabled,
  onAdd
}: {
  inputRef: Ref<HTMLInputElement>
  activeCompany: TaskCompany
  pending: boolean
  disabled: boolean
  onAdd: (company: TaskCompany, owner: TaskAssignee, title: string) => Promise<boolean>
}): React.JSX.Element {
  const t = useTranslate()
  const [title, setTitle] = useState('')
  const [company, setCompany] = useState<TaskCompany | null>(null)
  const [owner, setOwner] = useState<TaskAssignee>('any')
  const selectedCompany = company ?? activeCompany
  const companyName = raTaskCompanyName(selectedCompany, t)
  const ownerName = taskAgentName(owner, t)
  const locked = disabled || pending
  return (
    <form
      className="flex h-10 min-w-0 items-center gap-1.5 rounded-md border border-border bg-muted/30 px-1.5"
      aria-label={t('ra.tasks.quickAdd', 'Add a task')}
      onSubmit={(event) => {
        event.preventDefault()
        const text = title.trim()
        if (text && !locked) {
          void onAdd(selectedCompany, owner, text).then((added) => {
            if (added) {
              setTitle((current) => (current === title ? '' : current))
              setCompany(null)
              setOwner('any')
            }
          })
        }
      }}
    >
      <Input
        ref={inputRef}
        aria-label={t('ra.tasks.taskText', 'Task text')}
        placeholder={t('ra.tasks.quickAddPlaceholder', 'Add a task…')}
        density="compact"
        className="min-w-0 flex-1 border-0 bg-transparent shadow-none"
        value={title}
        maxLength={8000}
        onChange={(event) => setTitle(event.target.value)}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="secondary"
            size="xs"
            className="shrink-0 gap-1 rounded-full"
            disabled={locked}
            aria-label={t('ra.tasks.companySelected', 'Company: {{name}}', { name: companyName })}
          >
            {companyName}
            <ChevronDown className="size-3 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {TASK_COMPANIES.map((value) => (
            <DropdownMenuItem key={value} onSelect={() => setCompany(value)}>
              {raTaskCompanyName(value, t)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="secondary"
            size="xs"
            className="shrink-0 gap-1 rounded-full"
            disabled={locked}
            aria-label={t('ra.tasks.ownerSelected', 'Owner: {{name}}', { name: ownerName })}
          >
            <TaskOwnerIcon owner={owner} />
            <span className="hidden @min-[34rem]/rail-page:inline">{ownerName}</span>
            <ChevronDown className="size-3 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {ADD_OWNERS.map((value) => (
            <DropdownMenuItem key={value} onSelect={() => setOwner(value)}>
              <TaskOwnerIcon owner={value} />
              {taskAgentName(value, t)}
            </DropdownMenuItem>
          ))}
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
            {t('ra.tasks.anyAgentQueue', 'Any agent queues the task for Box.')}
          </DropdownMenuLabel>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        type="submit"
        size="xs"
        aria-label={t('ra.tasks.addTask', 'Add task')}
        className="shrink-0"
        disabled={locked || !title.trim()}
      >
        <Plus className="size-4" />
        <span>{t('ra.tasks.addTask', 'Add task')}</span>
      </Button>
    </form>
  )
}
