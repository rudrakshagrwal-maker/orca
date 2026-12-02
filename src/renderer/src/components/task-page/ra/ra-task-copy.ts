// RA: Keep task source labels consistent between the list, composer and settings.
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { TASK_COMPANY_NAMES, type TaskCompany } from '../../../../../shared/ra-tasks'
import type { RaTaskAttention, RaTaskColumn } from './ra-task-list'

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

export function raTaskColumnName(group: RaTaskColumn, t: Translate = translate): string {
  switch (group) {
    case 'doing':
      return t('ra.tasks.inProgress', 'In progress')
    case 'todo':
      return t('ra.tasks.upNext', 'Up next')
    case 'awaiting':
      return t('ra.tasks.awaitingYou', 'Awaiting you')
    case 'stopped':
      return t('ra.tasks.stopped', 'Stopped')
    case 'review':
      return t('ra.tasks.inReview', 'In review')
    case 'done':
      return t('ra.tasks.done', 'Done')
  }
}

export function raTaskAttentionName(flag: RaTaskAttention, t: Translate): string {
  switch (flag) {
    case 'failed':
      return t('ra.tasks.failed', 'Failed')
    case 'stuck':
      return t('ra.tasks.stuck', 'Stuck')
    case 'awaiting-approval':
      return t('ra.tasks.awaitingApproval', 'Awaiting approval')
    case 'awaiting-input':
      return t('ra.tasks.awaitingInput', 'Awaiting your input')
    case 'needs-review':
      return t('ra.tasks.needsReview', 'Needs review')
  }
}
