// RA: Filters for the local task source.
import { useRef } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RailPageSearch } from '@/components/rail-page/RailPageSearch'
import { useTranslate } from '@/i18n/use-translate'
import { ChevronDown } from 'lucide-react'
import { TASK_COMPANIES, type TaskCompany } from '../../../../../shared/ra-tasks'
import { RA_TASK_GROUPS, type RaTaskGroup } from './ra-task-list'
import { raTaskCompanyName, raTaskGroupName } from './ra-task-copy'

export function RaTaskProviderFilters({
  company,
  onCompany,
  group,
  onGroup,
  query,
  onQuery
}: {
  company: TaskCompany | null
  onCompany: (company: TaskCompany | null) => void
  group: RaTaskGroup | null
  onGroup: (group: RaTaskGroup | null) => void
  query: string
  onQuery: (query: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const searchRef = useRef<HTMLInputElement>(null)
  const allCompanies = t('ra.tasks.allCompanies', 'All companies')
  const allStatuses = t('ra.tasks.allStatuses', 'All statuses')
  const search = t('ra.tasks.search', 'Search tasks')
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label={t('ra.tasks.filterCompany', 'Filter by company')}
          >
            {company ? raTaskCompanyName(company, t) : allCompanies}{' '}
            <ChevronDown className="size-3" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onCompany(null)}>{allCompanies}</DropdownMenuItem>
          {TASK_COMPANIES.map((value) => (
            <DropdownMenuItem key={value} onSelect={() => onCompany(value)}>
              {raTaskCompanyName(value, t)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label={t('ra.tasks.filterStatus', 'Filter by status')}
          >
            {group ? raTaskGroupName(group, t) : allStatuses} <ChevronDown className="size-3" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onGroup(null)}>{allStatuses}</DropdownMenuItem>
          {RA_TASK_GROUPS.map((value) => (
            <DropdownMenuItem key={value} onSelect={() => onGroup(value)}>
              {raTaskGroupName(value, t)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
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
    </div>
  )
}
