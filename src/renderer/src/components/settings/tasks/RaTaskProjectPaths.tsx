// RA: One company-to-project map in the Tasks settings pane.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { raTaskCompanyName } from '@/components/task-page/ra/ra-task-copy'
import { useAppStore } from '@/store'
import { toast } from 'sonner'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import {
  TASK_COMPANIES,
  TASK_PROJECT_PATHS,
  type TaskProjectPaths
} from '../../../../../shared/ra-tasks'

export function RaTaskProjectPaths({ paths }: { paths?: TaskProjectPaths }): React.JSX.Element {
  const t = useTranslate()
  const [draft, setDraft] = useState(paths ?? {})
  const [saving, setSaving] = useState(false)
  const update = useAppStore((state) => state.updateSettingsOrThrow)
  return (
    <SettingsGroup
      title={t('ra.tasks.projectPaths', 'RA Tasks project paths')}
      description={t(
        'ra.tasks.projectPathsDescription',
        'Set where each company starts agents. Paths can be absolute or relative to Workspace.'
      )}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setSaving(true)
          const next: TaskProjectPaths = {}
          for (const company of TASK_COMPANIES) {
            const path = draft[company]?.trim()
            if (path) {
              next[company] = path
            }
          }
          void update({ raTaskProjectPaths: next })
            .then(
              () => toast.success(t('ra.tasks.pathsSaved', 'Task project paths saved.')),
              () => toast.error(t('ra.tasks.pathsSaveError', 'Could not save task project paths.'))
            )
            .finally(() => setSaving(false))
        }}
      >
        {TASK_COMPANIES.map((company) => (
          <label
            className="flex min-h-11 items-center justify-between gap-3 border-b border-border py-1.5 text-sm"
            key={company}
          >
            {raTaskCompanyName(company, t)}
            <Input
              density="compact"
              className="w-64 max-w-[70%] font-mono"
              value={draft[company] ?? ''}
              placeholder={
                company === 'SETUP'
                  ? t('ra.tasks.workspaceRoot', 'Workspace root')
                  : TASK_PROJECT_PATHS[company]
              }
              onChange={(event) => setDraft({ ...draft, [company]: event.target.value })}
            />
          </label>
        ))}
        <Button type="submit" size="sm" className="my-2" disabled={saving}>
          {t('ra.tasks.savePaths', 'Save paths')}
        </Button>
      </form>
    </SettingsGroup>
  )
}
