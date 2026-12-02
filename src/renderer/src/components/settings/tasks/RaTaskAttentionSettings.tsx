import { useState } from 'react'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { raTaskStuckMinutes } from '../../../../../shared/ra-tasks'

export function RaTaskAttentionSettings({ minutes }: { minutes?: number }): React.JSX.Element {
  const t = useTranslate()
  const update = useAppStore((state) => state.updateSettingsOrThrow)
  const saved = raTaskStuckMinutes(minutes)
  const [draft, setDraft] = useState<string>()
  const [saving, setSaving] = useState(false)
  const value = draft ?? String(saved)
  const next = Number(value)
  const valid = Number.isSafeInteger(next) && next >= 1
  return (
    <SettingsGroup
      title={t('ra.tasks.attentionSettings', 'RA Tasks attention')}
      description={t(
        'ra.tasks.stuckSettingDescription',
        'Flag working agents as stuck after this many minutes without output.'
      )}
    >
      <form
        className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-1.5"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid || next === saved || saving) {
            return
          }
          setSaving(true)
          void update({ raTaskStuckMinutes: next })
            .then(
              () => setDraft(undefined),
              () =>
                toast.error(
                  t('ra.tasks.attentionSaveError', 'Could not save the attention setting.')
                )
            )
            .finally(() => setSaving(false))
        }}
      >
        <label className="flex min-w-0 flex-1 items-center justify-between gap-2 text-sm">
          {t('ra.tasks.stuckAfter', 'Stuck after (minutes)')}
          <Input
            type="number"
            density="compact"
            min={1}
            step={1}
            value={value}
            required
            disabled={saving}
            className="w-20"
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
        <Button type="submit" size="sm" disabled={!valid || next === saved || saving}>
          {t('ra.tasks.saveAttention', 'Save')}
        </Button>
      </form>
    </SettingsGroup>
  )
}
