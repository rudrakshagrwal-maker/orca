// RA: Reuse Activity's live pane projection and the existing Bots home action.
import { useEffect } from 'react'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { openBotHomeTab, readBotsEnabled } from '@/lib/bot-catalog'
import { readBotHostState, readBots } from '@/lib/bot-catalog-snapshot'
import { botRefKey } from '@/lib/bot-hosts'
import { openBotTemplates } from '@/components/bots/templates/bot-templates-open'
import {
  getActivityThreadInputs,
  readActivityThreadSnapshot
} from '@/components/activity/threads/activity-thread-projection'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import { getFocusedAgentPaneKeyForWorktree } from '@/components/sidebar/workspace-card/activity/focused-agent-row-highlight'
import { activateWorktreeAgentPane } from '@/components/sidebar/workspace-card/activity/use-worktree-agent-activation'
import { readPublishedBotNeedsYou } from '@/components/bots/bot-needs-you-published'
import type { AgentType } from '../../../../shared/agent-status/contracts/agent-status-types'
import { chatPaneKey } from '../../../../shared/agent-session/view/structured-agent-session-projection'
import { orderAgentTargets, nextWaitingAgent } from './ra-agent-switch-order'

export const RA_AGENT_ACTIONS = [
  'app.commandPalette',
  'ra.agentSwitcher',
  'ra.nextWaitingAgent',
  'ra.previousAgent',
  'ra.bots',
  'ra.tasks',
  'ra.sessionSearch'
] as const

type RACmd = (typeof RA_AGENT_ACTIONS)[number]

export type AgentSwitchTarget = {
  id: string
  name: string
  workspace: string
  agent: AgentType
  updatedAt: number
  startedAt: number
  waiting: boolean
  working: boolean
  focus: () => void
}

let recentIds: string[] = []
let waitingOrder: string[] = []
let lastWaiting: string | null = null
let lastWaitingFrom: string | null = null

function botId(key: string): string {
  return 'bot:' + key
}

function currentAgent(state: AppState): string | null {
  const worktreeId = state.activeWorktreeId
  if (!worktreeId || state.activeView !== 'terminal') {
    return null
  }
  const pane = getFocusedAgentPaneKeyForWorktree(state, worktreeId)
  const activeTab = state.getActiveTab(worktreeId)
  const bot =
    readBotsEnabled() && activeTab?.contentType === 'agent-session'
      ? readBots().find((bot) => bot.chatSessionId === activeTab.entityId)
      : null
  return bot ? botId(botRefKey(bot)) : pane
}

function markFocused(id: string): void {
  if (recentIds[0] !== id) {
    recentIds = [id, ...recentIds.filter((candidate) => candidate !== id)].slice(0, 500)
  }
}

export function useRaAgentFocusHistory(): void {
  useEffect(() => {
    const readFocus = (state: AppState): void => {
      const id = currentAgent(state)
      if (id) {
        markFocused(id)
      }
    }
    readFocus(useAppStore.getState())
    return useAppStore.subscribe((state, previous) => {
      if (
        state.activeView !== previous.activeView ||
        state.activeTabId !== previous.activeTabId ||
        state.activeWorktreeId !== previous.activeWorktreeId ||
        state.terminalLayoutsByTabId !== previous.terminalLayoutsByTabId ||
        state.activeTabType !== previous.activeTabType
      ) {
        readFocus(state)
      }
    })
  }, [])
}

function fromPane(thread: AgentPaneThread): AgentSwitchTarget {
  const { paneKey, worktree, tab, currentAgentEntry } = thread
  const status = thread.currentAgentState ?? currentAgentEntry?.state
  return {
    id: paneKey,
    name: thread.paneTitle,
    workspace: worktree.displayName,
    agent: thread.agentType,
    updatedAt: thread.latestTimestamp,
    startedAt: currentAgentEntry?.firstStateStartedAt ?? thread.latestTimestamp,
    waiting: status === 'blocked' || status === 'waiting',
    working: status === 'working' || status === 'monitoring',
    focus: () => activateWorktreeAgentPane(worktree.id, tab.id, paneKey)
  }
}

export function readAgentSwitchTargets(): AgentSwitchTarget[] {
  const { allThreads } = readActivityThreadSnapshot('all', getActivityThreadInputs('all'))
  const panes = new Map(
    allThreads
      .filter((thread) => thread.currentAgentEntry || thread.latestEvent?.agentAlive)
      .map((thread) => [thread.paneKey, fromPane(thread)])
  )
  const bots: AgentSwitchTarget[] = []
  if (readBotsEnabled()) {
    for (const bot of readBots()) {
      if (bot.paused || readBotHostState(bot.hostId) !== 'live') {
        continue
      }
      const pane = bot.chatSessionId ? chatPaneKey(bot.chatSessionId) : null
      const live = pane ? panes.get(pane) : undefined
      if (pane) {
        panes.delete(pane)
      }
      bots.push({
        id: botId(botRefKey(bot)),
        name: bot.name,
        workspace: bot.name,
        agent: bot.agent,
        updatedAt: live?.updatedAt ?? bot.updatedAt,
        startedAt: live?.startedAt ?? bot.createdAt,
        working: live?.working ?? false,
        waiting: !!live?.waiting || (readPublishedBotNeedsYou(botRefKey(bot)) ?? 0) > 0,
        focus: () => {
          void openBotHomeTab(bot)
        }
      })
    }
  }
  return orderAgentTargets([...panes.values(), ...bots], recentIds)
}

function jumpToWaiting(targets: AgentSwitchTarget[], current: string | null): void {
  const continuing =
    lastWaiting !== null && (current === lastWaiting || current === lastWaitingFrom)
  if (!continuing || waitingOrder.length === 0) {
    waitingOrder = targets.filter((target) => target.waiting).map((target) => target.id)
  }
  const waitingById = new Map(
    targets.filter((target) => target.waiting).map((target) => [target.id, target])
  )
  const ordered = [...new Set([...waitingOrder, ...waitingById.keys()])].flatMap((id) => {
    const target = waitingById.get(id)
    return target ? [target] : []
  })
  const next = nextWaitingAgent(ordered, continuing ? lastWaiting : current)
  lastWaitingFrom = current
  waitingOrder = ordered.map((target) => target.id)
  lastWaiting = next?.id ?? null
  next?.focus()
}

export function runRaAgentCommand(action: RACmd | 'ra.botTemplates'): void {
  const state = useAppStore.getState()
  if (action === 'app.commandPalette' || action === 'ra.agentSwitcher') {
    const agentsOnly = action === 'ra.agentSwitcher'
    if (state.activeModal === 'ra-command-palette' && state.modalData.agentsOnly === agentsOnly) {
      state.closeModal()
    } else {
      state.openModal('ra-command-palette', { agentsOnly })
    }
    return
  }
  if (state.activeModal === 'ra-command-palette') {
    state.closeModal()
  }
  if (action === 'ra.sessionSearch') {
    if (state.activeView === 'settings') {
      state.closeSettingsPage()
    }
    useAppStore.getState().showAiVaultSearch()
  } else if (action === 'ra.tasks') {
    state.openTaskPage()
  } else if (action === 'ra.bots') {
    if (state.activeView === 'settings') {
      state.closeSettingsPage()
    }
    state.setRaSidebarView('bots')
  } else if (action === 'ra.botTemplates') {
    openBotTemplates()
  } else {
    const targets = readAgentSwitchTargets()
    const current = currentAgent(state)
    if (action === 'ra.nextWaitingAgent') {
      jumpToWaiting(targets, current)
    } else {
      targets.find((target) => target.id !== current && recentIds.includes(target.id))?.focus()
    }
  }
}
