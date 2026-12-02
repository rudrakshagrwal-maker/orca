import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { useRaTaskData } from '@/components/task-page/ra/RaTaskDataProvider'
import { raTaskProject } from '../../../../shared/ra-tasks'

export function RaTaskProjects(): React.JSX.Element | null {
  const t = useTranslate()
  const model = useRaTaskData()
  const open = useAppStore((state) => state.openTaskPage)
  if (!model) return null
  const projects = new Map<string, { tasks: number; agents: number }>()
  for (const row of model.rows) {
    const project = raTaskProject(row)
    const counts = projects.get(project) ?? { tasks: 0, agents: 0 }
    counts.tasks += 1
    if (row.pane || row.dispatch) counts.agents += 1
    projects.set(project, counts)
  }
  if (!projects.size) return null
  const select = (project: string | null): void => {
    model.setSelectedProject(project)
    open({ taskSource: 'ra' })
  }
  return (
    <nav
      aria-label={t('ra.tasks.projects', 'Task projects')}
      className="shrink-0 border-b border-sidebar-border px-2 pb-2"
    >
      <Button
        variant="ghost"
        size="xs"
        className="w-full justify-start"
        onClick={() => select(null)}
      >
        {t('ra.tasks.allProjects', 'All projects')}
      </Button>
      <ul className="scrollbar-sleek max-h-48 overflow-y-auto">
        {[...projects]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([project, counts]) => (
            <li key={project}>
              <Button
                variant="ghost"
                size="xs"
                className="w-full justify-between gap-2 aria-[current=page]:bg-sidebar-accent"
                aria-current={model.selectedProject === project ? 'page' : undefined}
                onClick={() => select(project)}
              >
                <span className="truncate">{project}</span>
                <span
                  className="shrink-0 text-2xs tabular-nums text-muted-foreground"
                  aria-label={t(
                    'ra.tasks.projectCounts',
                    '{{tasks}} tasks, {{agents}} agents',
                    counts
                  )}
                >
                  {counts.tasks}
                  {counts.agents > 0 ? ` · ${counts.agents}` : ''}
                </span>
              </Button>
            </li>
          ))}
      </ul>
    </nav>
  )
}
