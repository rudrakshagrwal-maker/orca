import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject
} from 'react'
import { ChevronRight } from 'lucide-react'
import { AgentStateDot } from '@/components/AgentStateDot'
import safureLogo from '@/assets/project-icons/safure.svg?url'
import ecovalleyLogo from '@/assets/project-icons/ecovalley.png?url'
import a2zLogo from '@/assets/project-icons/a2z.png?url'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import { useWorktreeMap } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { agentTypeToIconAgent } from '../../../../shared/agent-status/presentation/agent-type-icon-agent'
import { applyAgentRowLineage } from '@/components/dashboard/agent-row-lineage'
import { resolveAgentRowPaneLiveTitle } from '@/components/dashboard/agent-row-pane-live-title'
import { useNow } from '@/hooks/use-now'
import { SCROLL_TO_CURRENT_WORKSPACE_REVEAL_REQUEST_EVENT } from '@/lib/workspace/navigation/scroll-to-current-workspace-status'
import { meaningfulAgentSessionTitle, resolveAgentSessionTitle } from '../../../../shared/tab-title-resolution'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import { folderWorkspaceKey, getActiveSidebarWorkspaceId } from '../../../../shared/workspace-scope'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { filterFolderWorkspacesForVisibleHosts, filterReposForVisibleHosts, getVisibleSidebarHostIdSet } from '../../../../shared/sidebar-list/host-filtering'
import { formatCompactDuration } from '../../../../shared/agent-status/presentation/agent-row-decay-state'
import { SidebarHeaderActions } from './sidebar-header-actions'
import { useSidebarAgentRows } from './use-sidebar-agent-rows'
import { activateWorktreeAgentPane } from './workspace-card/activity/use-worktree-agent-activation'
import { getFocusedAgentPaneKeyForWorktree } from './workspace-card/activity/focused-agent-row-highlight'
import { tabHasLivePty } from '../../../../shared/tab-has-live-pty'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'

// Two-letter tile: capitals and digits first (EcoValley -> EV, A2Z -> A2), else the first two letters.
const PROJECT_LOGOS: Record<string, string> = { safure: safureLogo, ecovalley: ecovalleyLogo, 'a2z livestock': a2zLogo }

/** Company logo for RA's three companies, the two-letter tile for any other project. */
export function ProjectTile({ name }: { name: string }): React.JSX.Element {
  const logo = PROJECT_LOGOS[name.toLowerCase()]
  return logo
    ? <img className="ra-tile ra-logo" src={logo} alt="" aria-hidden draggable={false} />
    : <span className="ra-tile" aria-hidden>{projectInitials(name)}</span>
}

export function projectInitials(name: string): string {
  const marks = name.match(/[A-Z0-9]/g) ?? []
  return (marks.length >= 2 ? marks.slice(0, 2).join('') : name.slice(0, 2)).toUpperCase()
}

function ProjectCardSection({
  id,
  cards,
  open,
  children
}: {
  id: string
  cards: RefObject<Map<string, HTMLElement>>
  open: boolean
  children: ReactNode
}): React.JSX.Element {
  const register = useCallback((node: HTMLElement | null) => {
    if (node) cards.current.set(id, node)
    else cards.current.delete(id)
  }, [cards, id])
  return <section ref={register} className="ra-project" data-open={open}>{children}</section>
}

export function RaProjectCards(): React.JSX.Element {
  // Why: agent titles and status tick many times a second; deferring lets scroll and typing win.
  const agentRows = useSidebarAgentRows()
  const rows = useDeferredValue(agentRows.rows)
  const inputs = useDeferredValue(agentRows.inputs)
  const worktrees = useWorktreeMap()
  const state = useAppStore(useShallow((s) => ({
    repos: s.repos, folders: selectFolderWorkspaces(s), groups: s.projectGroups,
    filterRepoIds: s.filterRepoIds, hostIds: s.visibleWorkspaceHostIds,
    hostScope: s.workspaceHostScope,
    projectOrderBy: s.projectOrderBy, sortBy: s.sortBy
  })))
  const focused = useAppStore((s) => s.activeWorktreeId ? getFocusedAgentPaneKeyForWorktree(s, s.activeWorktreeId) : null)
  const now = useNow(60_000)
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const cards = useRef(new Map<string, HTMLElement>())
  const projects = useMemo(() => {
    const hosts = getVisibleSidebarHostIdSet(state.hostIds, state.hostScope)
    const defaultHost = LOCAL_EXECUTION_HOST_ID
    // A saved filter naming a removed repo must not hide every project.
    const activeIds = state.filterRepoIds.filter((id) => state.repos.some((repo) => repo.id === id))
    const repos = filterReposForVisibleHosts(state.repos, hosts, defaultHost)
      .filter((repo) => !activeIds.length || activeIds.includes(repo.id))
    const folders = filterFolderWorkspacesForVisibleHosts(state.folders, state.groups, hosts, defaultHost)
      .filter((folder) => !folder.isArchived)
    const live = rows.filter((row) => row.rowSource === 'live' && row.agentType !== 'shell'
      && !inputs.paneForegroundAgentByPaneKey[row.paneKey]?.shellForeground
      && (tabHasLivePty(inputs.ptyIdsByTabId, row.tab.id) || row.entry.structuredHostOwned || row.entry.launchAttested === true))
    const livePaneKeys = new Set(live.map((row) => row.paneKey))
    const inPaneAgents = rows.filter((row) =>
      row.rowSource === 'subagent' && row.activationPaneKey && livePaneKeys.has(row.activationPaneKey)
      && agentTypeToIconAgent(row.agentType) !== null)
    const agents = [...live, ...inPaneAgents]
    const result = [
      ...Array.from(new Map(repos.map((repo) => [repo.id, repo])).values()).map((repo) => ({
        id: repo.id,
        name: repo.displayName,
        target: (() => {
          const owned = [...worktrees.values()].filter((w) => w.repoId === repo.id)
          return (owned.find((w) => w.isMainWorktree) ?? owned[0])?.id
        })() as string | undefined,
        owns: (id: string) => worktrees.get(id)?.repoId === repo.id
      })),
      ...folders.map((folder) => ({
        id: folderWorkspaceKey(folder.id), name: folder.name, target: folderWorkspaceKey(folder.id) as string | undefined,
        owns: (id: string) => id === folderWorkspaceKey(folder.id)
      }))
    ].map((project) => ({ ...project, agents: agents.filter((row) => project.owns(row.tab.worktreeId)) }))
    for (const project of result) {
      project.agents.sort((a, b) => state.sortBy === 'name'
        ? resolveAgentSessionTitle(a.tab, a.entry.terminalTitle, '').localeCompare(resolveAgentSessionTitle(b.tab, b.entry.terminalTitle, ''))
        : state.sortBy === 'manual' ? a.tab.sortOrder - b.tab.sortOrder
          : state.sortBy === 'smart' && (a.state === 'blocked' || a.state === 'waiting') !== (b.state === 'blocked' || b.state === 'waiting')
            ? (a.state === 'blocked' || a.state === 'waiting' ? -1 : 1)
            : b.entry.updatedAt - a.entry.updatedAt)
      // Workers sit right under the agent that dispatched them; the sort orders the top level only.
      project.agents = applyAgentRowLineage(project.agents)
    }
    if (state.projectOrderBy === 'recent') {
      result.sort((a, b) => Math.max(0, ...b.agents.map((r) => r.entry.updatedAt)) - Math.max(0, ...a.agents.map((r) => r.entry.updatedAt)))
    }
    return result
  }, [state, rows, worktrees, inputs])
  const latestProjects = useRef(projects)
  useLayoutEffect(() => {
    latestProjects.current = projects
  }, [projects])

  useEffect(() => {
    const reveal = () => {
      const store = useAppStore.getState()
      const active = getActiveSidebarWorkspaceId(store.activeWorkspaceKey, store.activeWorktreeId)
      const project = latestProjects.current.find((candidate) => active && candidate.owns(active))
      if (project) {
        setOpen((previous) => new Set(previous).add(project.id))
        cards.current.get(project.id)?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      }
    }
    window.addEventListener(SCROLL_TO_CURRENT_WORKSPACE_REVEAL_REQUEST_EVENT, reveal)
    return () => window.removeEventListener(SCROLL_TO_CURRENT_WORKSPACE_REVEAL_REQUEST_EVENT, reveal)
  }, [])

  return <>
    <div className="ra-head">
      <span>Projects</span>
      <SidebarHeaderActions />
    </div>
    {projects.map((project) => <ProjectCardSection
      key={project.id}
      id={project.id}
      cards={cards}
      open={open.has(project.id)}
    >
      <button
        type="button"
        className="ra-row ra-project-heading"
        aria-expanded={open.has(project.id)}
        onClick={() => {
          // An idle project has no agent rows to click, so the heading opens its workspace.
          if (!project.agents.length && project.target) {
            activateAndRevealWorkspace(project.target)
            return
          }
          setOpen((previous) => { const next = new Set(previous); if (next.has(project.id)) next.delete(project.id); else next.add(project.id); return next })
        }}
      >
        <ProjectTile name={project.name} />
        <span className="ra-label ra-project-name">{project.name}</span>
        {project.agents.length ? <span className="ra-count">{project.agents.length}</span> : null}
        <ChevronRight className="ra-chevron" />
      </button>
      <div className="ra-fold" inert={!open.has(project.id)}>
        <div>
          <div className="ra-agent-box">
            {project.agents.map((row) => {
              const activationKey = row.activationPaneKey ?? row.paneKey
              const paneTitle = resolveAgentRowPaneLiveTitle(inputs.terminalLayoutsByTabId[row.tab.id], inputs.runtimePaneTitlesByTabId[row.tab.id], parsePaneKey(activationKey)?.leafId, row.runtimePaneId)
              // A worker's dispatch name ("codex: orca fixes") beats its generated terminal title.
              const named = row.entry.orchestration?.displayName ?? row.entry.orchestration?.taskTitle
              const title = named ? named : paneTitle === undefined
                ? resolveAgentSessionTitle(row.tab, row.entry.terminalTitle, 'Untitled session', row.entry.providerSession?.id)
                : meaningfulAgentSessionTitle(paneTitle ?? '') || 'Untitled session'
              const age = Math.max(0, now - row.entry.updatedAt)
              return <button
                key={row.paneKey}
                type="button"
                className="ra-row ra-agent"
                data-state={row.state}
                data-child={project.agents.some((parent) => parent.paneKey === row.lineage.parentPaneKey) || undefined}
                data-current={focused === row.paneKey || (row.rowSource !== 'subagent' && focused === activationKey) || undefined}
                title={title}
                onClick={() => activateWorktreeAgentPane(row.tab.worktreeId, row.tab.id, activationKey)}
              >
                <AgentTypeIcon agentType={row.agentType} size={14} />
                <span className="ra-label">{title}</span>
                <AgentStateDot state={row.state} size="sm" />
                <span className="ra-age">{age < 60_000 ? 'now' : formatCompactDuration(age)}</span>
                {(() => {
                  // RA: a parent shows how many workers hang under it, like the 1 Dec sidebar.
                  const workers = project.agents.filter((child) => child.lineage.parentPaneKey === row.paneKey).length
                  return workers ? <span className="ra-workers">+{workers}</span> : null
                })()}
              </button>
            })}
          </div>
        </div>
      </div>
    </ProjectCardSection>)}
    {/* RA: Bots come back with the bot system; no dead + button until then. */}
  </>
}
