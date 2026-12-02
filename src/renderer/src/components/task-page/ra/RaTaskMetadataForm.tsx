import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import type { RaTaskMetadata } from '../../../../../shared/ra-tasks'

export function RaTaskMetadataForm({
  id,
  priority,
  goal
}: RaTaskMetadata & { id: string }): React.JSX.Element {
  const t = useTranslate()
  const [draft, setDraft] = useState<RaTaskMetadata>({})
  const [saving, setSaving] = useState(false)
  const values = { goal: draft.goal ?? goal ?? '' }
  const unsaved = values.goal.trim() !== (goal ?? '')
  const fields = [{ key: 'goal', label: t('ra.tasks.goal', 'Goal'), maxLength: 160 }] as const
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (!unsaved || saving) {
          return
        }
        const state = useAppStore.getState()
        setSaving(true)
        void state
          .updateSettingsOrThrow({
            raTaskMetadata: {
              ...state.settings?.raTaskMetadata,
              [id]: { ...state.settings?.raTaskMetadata?.[id], goal: values.goal.trim() }
            }
          })
          .then(
            () => setDraft({}),
            () => toast.error(t('ra.tasks.metadataSaveError', 'Could not save task details.'))
          )
          .finally(() => setSaving(false))
      }}
    >
      <p className="text-xs text-muted-foreground">
        {t('ra.tasks.priorityValue', 'Priority: {{priority}}', {
          priority: priority ?? t('ra.tasks.noPriority', 'No priority')
        })}
      </p>
      {fields.map(({ key, label, maxLength }) => (
        <label key={key} className="grid gap-1 text-xs text-muted-foreground">
          {label}
          <Input
            density="compact"
            value={values[key]}
            maxLength={maxLength}
            disabled={saving}
            onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
          />
        </label>
      ))}
      <Button
        type="submit"
        size="xs"
        variant="outline"
        className="justify-self-start"
        disabled={saving || !unsaved}
      >
        {t('ra.tasks.saveMetadata', 'Save details')}
      </Button>
    </form>
  )
}
