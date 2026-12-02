import { openPluginInstallLink } from '@/store/plugins/navigation/plugin-preview-request'
// RA: The commands and live-agent rows share the app's searchable picker.
import { useAppStore } from '@/store'
import { useBotsEnabled } from '@/lib/bot-catalog'
import { useTranslate } from '@/i18n/use-translate'
import { useAllAgentPaneThreads } from '@/components/activity/threads/use-agent-pane-threads'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { useShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import { useNow } from '@/lib/window-activity/use-now'
import { openPluginsFromShortcut } from '@/components/app-rail/open-plugins-shortcut'
import { activateRailDestination } from '@/components/app-rail/app-rail-destinations'
import { usePluginNewFiles } from '@/store/plugins/file-creation/plugin-new-files'
import { formatShortTimeAgo } from '../../../../shared/time-format/short-time-ago'
import type { KeybindingActionId } from '../../../../shared/keybindings/types'
import {
  readAgentSwitchTargets,
  runRaAgentCommand
} from '@/lib/app-commands/ra-agent-switcher-targets'

export function RaCommandPalette(): React.JSX.Element | null {
  const open = useAppStore((s) => s.activeModal === 'ra-command-palette')
  return open ? <Palette /> : null
}

function Keys({ id }: { id: KeybindingActionId }): React.JSX.Element {
  const combos = useShortcutKeyComboDetails(id)
  return (
    <span className="inline-flex items-center gap-1">
      {combos.map(({ keys, doubleTap }) => (
        <ShortcutKeyCombo key={keys.join('/')} keys={keys} doubleTap={doubleTap} />
      ))}
    </span>
  )
}

function Palette(): React.JSX.Element {
  const t = useTranslate()
  const agentsOnly = useAppStore((s) => s.modalData.agentsOnly === true)
  const close = useAppStore((s) => s.closeModal)
  const botsEnabled = useBotsEnabled()
  useAllAgentPaneThreads()
  const now = useNow(60_000)
  const drawing = usePluginNewFiles().find((file) => file.pluginKey === 'stablyai.orca-excalidraw')
  const targets = readAgentSwitchTargets()
  const commands = [
    {
      id: 'worktree.palette',
      label: t('ra.commands.searchWorkspaces', 'Search Workspaces and Tabs'),
      run: () => {
        close()
        useAppStore.getState().openModal('worktree-palette')
      }
    },
    {
      id: 'sidebar.explorer.toggle',
      label: t('ra.commands.workspaceExplorer', 'Show Workspace Explorer'),
      run: () => {
        close()
        useAppStore.getState().setRaSidebarView('files')
      }
    },
    ...(
      [
        ['automations', t('auto.components.sidebar.SidebarNav.automations', 'Automations')],
        ['artifacts', t('auto.components.sidebar.SidebarNav.artifacts', 'Artifacts')],
        ['skills', t('auto.components.sidebar.SidebarNav.skills', 'Skills')],
        ['mobile', t('ra.commands.mobile', 'Orca Mobile')]
      ] as const
    ).map(([destination, label]) => ({
      id: null,
      label,
      run: () => {
        close()
        activateRailDestination(destination)
      }
    })),
    {
      id: 'ra.agentSwitcher',
      label: t('ra.commands.switchAgent', 'Switch Agent'),
      run: () => runRaAgentCommand('ra.agentSwitcher')
    },
    {
      id: 'ra.nextWaitingAgent',
      label: t('ra.commands.nextWaiting', 'Next Agent Waiting on You'),
      run: () => runRaAgentCommand('ra.nextWaitingAgent')
    },
    {
      id: 'ra.previousAgent',
      label: t('ra.commands.previousAgent', 'Previous Agent'),
      run: () => runRaAgentCommand('ra.previousAgent')
    },
    {
      id: 'ra.sessionSearch',
      label: t('ra.commands.sessionSearch', 'Search Agent Chats'),
      run: () => runRaAgentCommand('ra.sessionSearch')
    },
    {
      id: 'sidebar.right.toggle',
      label: t('ra.commands.rightSidebar', 'Toggle Right Sidebar'),
      run: () => {
        close()
        useAppStore.getState().toggleRightSidebar()
      }
    },
    {
      id: 'ra.tasks',
      label: t('ra.commands.tasks', 'Show Tasks'),
      run: () => runRaAgentCommand('ra.tasks')
    },
    ...(window.api?.raTasks
      ? [
          {
            id: null,
            label: t('ra.tasks.quickAdd', 'Add a task'),
            run: () => {
              close()
              useAppStore.getState().openTaskPage({ taskSource: 'ra', raQuickAdd: true })
            }
          }
        ]
      : []),
    ...(botsEnabled
      ? [
          {
            id: 'ra.bots' as const,
            label: t('ra.commands.bots', 'Show Bots'),
            run: () => runRaAgentCommand('ra.bots')
          },
          {
            id: null,
            label: t('ra.commands.templates', 'Bot Templates'),
            run: () => runRaAgentCommand('ra.botTemplates')
          }
        ]
      : []),
    {
      id: 'view.plugins',
      label: t('ra.commands.plugins', 'Open Plugin Catalog'),
      run: () => {
        close()
        openPluginsFromShortcut()
      }
    },
    ...(drawing
      ? [
          {
            id: null,
            label: t('ra.commands.drawing', 'New Excalidraw drawing'),
            run: () => {
              close()
              void useAppStore.getState().openNewPluginFileInActiveWorkspace(drawing)
            }
          }
        ]
      : [
          {
            id: null,
            label: t('ra.commands.installExcalidraw', 'Install Excalidraw'),
            run: () => {
              close()
              // RA: The official catalog opens straight to the signed-out Git install.
              openPluginInstallLink('orca://plugins/stablyai.orca-excalidraw')
            }
          }
        ])
  ] satisfies { id: KeybindingActionId | null; label: string; run: () => void }[]
  const title = agentsOnly
    ? t('ra.commands.switchAgent', 'Switch Agent')
    : t('ra.commands.palette', 'Command Palette')
  return (
    <CommandDialog
      open
      title={title}
      onOpenChange={(open) => {
        if (!open) {
          close()
        }
      }}
    >
      <CommandInput
        placeholder={agentsOnly ? t('ra.commands.filterAgents', 'Filter agents') : title}
      />
      <CommandList className="max-h-[min(55vh,32rem)]">
        <div className="p-2">
          <CommandEmpty>{t('ra.commands.noMatches', 'No matches')}</CommandEmpty>
          {!agentsOnly ? (
            <CommandGroup heading={t('ra.commands.commands', 'Commands')}>
              {commands.map(({ id, label, run }) => (
                <CommandItem key={label} value={label} onSelect={run} selection="palette">
                  <span className="flex-1">{label}</span>
                  {id ? <Keys id={id} /> : null}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          <CommandGroup heading={t('ra.commands.agents', 'Agents')}>
            {targets.map((target) => {
              const status = target.waiting
                ? t('ra.commands.waiting', 'Waiting on you')
                : target.working
                  ? t('ra.commands.working', 'Working')
                  : t('ra.commands.done', 'Done')
              return (
                <CommandItem
                  key={target.id}
                  value={target.id}
                  keywords={[target.name, target.workspace, target.agent, status]}
                  selection="palette"
                  onSelect={() => {
                    close()
                    requestAnimationFrame(target.focus)
                  }}
                >
                  <AgentTypeIcon agentType={target.agent} size={14} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{target.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {target.workspace}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{status}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatShortTimeAgo(target.startedAt, now)}
                  </span>
                </CommandItem>
              )
            })}
          </CommandGroup>
        </div>
      </CommandList>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border p-2 text-2xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Keys id="ra.agentSwitcher" /> {t('ra.commands.switchAgent', 'Switch Agent')}
        </span>
        <span className="inline-flex items-center gap-1">
          <Keys id="ra.nextWaitingAgent" /> {t('ra.commands.nextWaitingShort', 'Next waiting')}
        </span>
        <span className="inline-flex items-center gap-1">
          <Keys id="ra.previousAgent" /> {t('ra.commands.previousAgent', 'Previous Agent')}
        </span>
      </div>
    </CommandDialog>
  )
}
