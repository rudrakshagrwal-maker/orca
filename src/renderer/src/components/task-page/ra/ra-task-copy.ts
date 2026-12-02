// RA: Keep task source labels consistent between the list, composer and settings.
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { TASK_COMPANY_NAMES, type TaskCompany } from '../../../../../shared/ra-tasks'
import type { RaTaskGroup } from './ra-task-list'

export function raTaskCompanyName(company: TaskCompany, t: Translate = translate): string {
  switch (company) {
    case 'SIDE':
      return t('ra.tasks.company.side', 'Side projects')
    case 'SETUP':
      return t('ra.tasks.company.tools', 'Tools')
    default:
      return TASK_COMPANY_NAMES[company]
  }
}

export function raTaskGroupName(group: RaTaskGroup, t: Translate = translate): string {
  switch (group) {
    case 'doing':
      return t('ra.tasks.inFlight', 'In flight')
    case 'todo':
      return t('ra.tasks.upNext', 'Up next')
    case 'blocked':
      return t('ra.tasks.blocked', 'Blocked')
    case 'done':
      return t('ra.tasks.doneToday', 'Done today')
  }
}
