import { useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RailPageSearch } from '@/components/rail-page/RailPageSearch'
import { useTranslate } from '@/i18n/use-translate'
import { TASK_COMPANIES, raTaskProject } from '../../../../../shared/ra-tasks'
import { RA_TASK_COLUMNS, raTaskOwner, type RaTaskRow } from './ra-task-list'
import { raTaskCompanyName, raTaskColumnName } from './ra-task-copy'
import { taskAgentName } from './RaTaskQuickAdd'

export type RaTaskFilters = Record<
  'status' | 'priority' | 'company' | 'owner' | 'goal' | 'project' | 'tag',
  string | null
>
export const EMPTY_RA_TASK_FILTERS: RaTaskFilters = {
  status: null,
  priority: null,
  company: null,
  owner: null,
  goal: null,
  project: null,
  tag: null
}

export function RaTaskProviderFilters({
  rows,
  filters,
  onChange
}: {
  rows: readonly RaTaskRow[]
  filters: RaTaskFilters
  onChange: (filters: RaTaskFilters) => void
}): React.JSX.Element {
  const t = useTranslate()
  const values = (
    field: 'priority' | 'owner' | 'goal' | 'project',
    read: (row: RaTaskRow) => string | undefined,
    label: (value: string) => string
  ): [string, string][] =>
    [...new Set([...rows.map((row) => read(row) ?? ''), filters[field] ?? ''])]
      .sort((a, b) => a.localeCompare(b))
      .map((value) => [value, label(value)])
  const items: { field: keyof RaTaskFilters; label: string; options: [string, string][] }[] = [
    {
      field: 'project',
      label: t('ra.tasks.project', 'Project'),
      options: values('project', raTaskProject, (value) => value).filter(([value]) => value !== '')
    },
    {
      field: 'status',
      label: t('ra.tasks.status', 'Status'),
      options: RA_TASK_COLUMNS.map((value) => [value, raTaskColumnName(value, t)])
    },
    {
      field: 'priority',
      label: t('ra.tasks.priority', 'Priority'),
      options: values(
        'priority',
        (row) => row.priority,
        (value) => value || t('ra.tasks.noPriority', 'No priority')
      )
    },
    {
      field: 'company',
      label: t('ra.tasks.company', 'Company'),
      options: TASK_COMPANIES.map((value) => [value, raTaskCompanyName(value, t)])
    },
    {
      field: 'owner',
      label: t('ra.tasks.owner', 'Owner'),
      options: values('owner', raTaskOwner, (value) =>
        value ? taskAgentName(value, t) : t('ra.tasks.noOwner', 'No owner')
      )
    },
    {
      field: 'tag',
      label: t('ra.tasks.tag', 'Tag'),
      options: [
        ...new Set([
          ...rows.flatMap((row) => row.task?.tags ?? []),
          ...(filters.tag === null ? [] : [filters.tag])
        ])
      ]
        .sort((a, b) => a.localeCompare(b))
        .map((tag) => [tag, tag])
    },
    {
      field: 'goal',
      label: t('ra.tasks.goal', 'Goal'),
      options: values(
        'goal',
        (row) => row.goal,
        (value) => value || t('ra.tasks.noGoal', 'No goal')
      )
    }
  ]

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {items.map(({ field, label, options }) => {
        const value = filters[field]
        const selected = options.find(([option]) => option === value)?.[1]
        return (
          <DropdownMenu key={field}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant={selected === undefined ? 'outline' : 'secondary'}
                size="xs"
                aria-label={selected === undefined ? label : `${label}: ${selected}`}
              >
                <span className="max-w-36 truncate">{selected ?? label}</span>
                <ChevronDown className="size-3 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuRadioGroup
                value={value === null ? 'all' : `=${value}`}
                onValueChange={(next) =>
                  onChange({ ...filters, [field]: next === 'all' ? null : next.slice(1) })
                }
              >
                <DropdownMenuRadioItem value="all">
                  {t('ra.tasks.allFilterValues', 'All')}
                </DropdownMenuRadioItem>
                {options.map(([option, name]) => (
                  <DropdownMenuRadioItem key={option} value={`=${option}`}>
                    {name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      })}
    </div>
  )
}

export function RaTaskSearch({
  query,
  onQuery
}: {
  query: string
  onQuery: (query: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const searchRef = useRef<HTMLInputElement>(null)
  const search = t('ra.tasks.search', 'Search tasks')
  return (
    <RailPageSearch inputRef={searchRef} hasValue={query.length > 0}>
      <Input
        ref={searchRef}
        type="search"
        value={query}
        density="compact"
        aria-label={search}
        placeholder={search}
        className="w-32"
        onChange={(event) => onQuery(event.target.value)}
      />
    </RailPageSearch>
  )
}
