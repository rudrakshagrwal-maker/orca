// RA: Offer the local source through the same controls as hosted providers.
import { useAppStore } from '@/store'
import { normalizeVisibleTaskProviders } from '../../../../../shared/work-items/task-providers'
import { RaTaskSourceButton, TaskSourceButton, TaskSourceButtons } from '../SourceBar'
import { getSourceOptions } from '../task-page-localized-options'

export function RaTaskSourcePicker(): React.JSX.Element {
  const visible = useAppStore((state) => state.settings?.visibleTaskProviders)
  const open = useAppStore((state) => state.openTaskPage)
  const gitlabAvailable = useAppStore((state) => state.preflightStatus?.glab?.installed === true)
  const linearConnected = useAppStore((state) => state.linearStatus?.connected === true)
  const providers = normalizeVisibleTaskProviders(visible)
  return (
    <TaskSourceButtons>
      <RaTaskSourceButton
        active
        onClick={() => open({ taskSource: 'ra' }, { recordTasksInteraction: false })}
      />
      {getSourceOptions()
        .filter(({ id }) => providers.includes(id))
        .map(({ id, Icon, label }) => (
          <TaskSourceButton
            key={id}
            source={id}
            label={label}
            active={false}
            disabled={
              (id === 'gitlab' && !gitlabAvailable) || (id === 'linear' && !linearConnected)
            }
            onClick={() => open({ taskSource: id }, { recordTasksInteraction: false })}
          >
            <Icon className="size-3.5" />
          </TaskSourceButton>
        ))}
    </TaskSourceButtons>
  )
}
