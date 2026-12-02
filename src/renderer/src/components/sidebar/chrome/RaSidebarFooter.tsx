import { Suspense, useState, type ReactNode } from 'react'
import { Bell, Bot, ChartNoAxesColumn, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { useActivityInboxDot } from '@/components/activity/inbox/use-activity-inbox-dot'
import { CaffeinateStatusSegment } from '@/components/status-bar/CaffeinateStatusSegment'
import { useStatusBarController } from '@/components/status-bar/composition/use-status-bar-controller'
import { UsageRosterPanel } from '@/components/status-bar/usage/UsageRosterPanel'
import { AntigravityUsageDisclaimerDialog } from '@/components/status-bar/usage/AntigravityUsageDisclaimerDialog'

const ActivityInbox = lazyWithRetry(() => import('@/components/activity/inbox/ActivityInbox'))

function LabeledIcon({
  label,
  children,
  onClick,
  pressed
}: {
  label: string
  children: ReactNode
  onClick: () => void
  pressed?: boolean
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="sidebar-icon"
          size="icon-sm"
          className="relative"
          aria-label={label}
          aria-pressed={pressed}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function RaSidebarFooter({ botsEnabled }: { botsEnabled: boolean }): React.JSX.Element {
  const t = useTranslate()
  const manageBots = useAppStore((s) => s.raSidebarView === 'bots') && botsEnabled
  return (
    <div className="flex shrink-0 items-center justify-between gap-1 border-t border-ra-sidebar-line px-2 py-2">
      <LabeledIcon
        label={t('auto.components.sidebar.SidebarSettingsHelpMenu.a428c25998', 'Settings')}
        onClick={() => useAppStore.getState().openSettingsPage()}
      >
        <Settings aria-hidden />
      </LabeledIcon>
      <LabeledIcon
        label={t('bots.section.title', 'Bots')}
        pressed={botsEnabled ? manageBots : undefined}
        onClick={() => {
          const state = useAppStore.getState()
          if (botsEnabled) {
            state.setRaSidebarView(manageBots ? 'projects' : 'bots')
          } else {
            state.openSettingsTarget({ pane: 'bots', repoId: null })
            state.openSettingsPage()
          }
        }}
      >
        <Bot aria-hidden />
      </LabeledIcon>
      <SidebarUsage />
      <SidebarNotifications />
      <CaffeinateStatusSegment directToggle />
    </div>
  )
}

function SidebarUsage(): React.JSX.Element {
  const t = useTranslate()
  const label = t('auto.components.status.bar.UsageRosterPanel.title', 'Usage')
  const controller = useStatusBarController(false, 'sidebar')
  return (
    <>
      <DropdownMenu
        modal={false}
        open={controller?.usageMenuOpen}
        onOpenChange={controller?.handleUsageMenuOpenChange}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="sidebar-icon"
                size="icon-sm"
                className="relative"
                aria-label={label}
              >
                <ChartNoAxesColumn aria-hidden />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {label}
          </TooltipContent>
        </Tooltip>
        {controller ? (
          <DropdownMenuContent
            side="top"
            align="start"
            sideOffset={8}
            className="w-80 max-w-(--radix-dropdown-menu-content-available-width)"
            onPointerDownOutside={controller.usageMenuFocusHandoff.onPointerDownOutside}
            onCloseAutoFocus={controller.usageMenuFocusHandoff.onCloseAutoFocus}
          >
            {controller.rosterProviders.length === 0 && !controller.showAntigravityUsageNotice ? (
              <p className="px-3 py-2 text-sm text-muted-foreground">
                {t('ra.sidebar.noUsage', 'No provider limits available.')}
              </p>
            ) : null}
            <UsageRosterPanel
              providers={controller.rosterProviders}
              showAntigravityNotice={controller.showAntigravityUsageNotice}
              onEnableAntigravityUsage={controller.handleRequestEnableAntigravityUsage}
              display={controller.usagePercentageDisplay}
              statusBarUsageMode={controller.statusBarUsageMode}
              onStatusBarUsageModeChange={controller.setStatusBarUsageMode}
              isRefreshing={controller.isRefreshing || controller.anyFetching}
              onRefresh={controller.handleRefresh}
              actionsAvailable={
                controller.remoteOwner === null ||
                controller.remoteOwner.environmentId !== null ||
                controller.remoteOwner.wslDistro !== undefined
              }
              onOpenProvider={controller.handleOpenProviderAccounts}
              onSignIn={controller.handleOpenProviderAccounts}
              canSignIn={controller.canSignInFromUsageRow}
              onManageAccounts={controller.handleManageAccounts}
              onUsageDetails={controller.handleUsageDetails}
            />
          </DropdownMenuContent>
        ) : null}
      </DropdownMenu>
      {controller?.antigravityDisclaimerOpen ? (
        <AntigravityUsageDisclaimerDialog
          open
          onOpenChange={controller.setAntigravityDisclaimerOpen}
          onConfirm={controller.handleConfirmEnableAntigravityUsage}
        />
      ) : null}
    </>
  )
}

function SidebarNotifications(): React.JSX.Element {
  const t = useTranslate()
  const label = t('ra.sidebar.notifications', 'Notifications')
  const hasActivity = useActivityInboxDot()
  const [actionsTarget, setActionsTarget] = useState<HTMLDivElement | null>(null)
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="sidebar-icon"
              size="icon-sm"
              className="relative"
              aria-label={label}
            >
              <Bell aria-hidden />
              {hasActivity ? (
                <span
                  className="absolute right-1 top-1 size-1.5 rounded-full bg-ra-sidebar-teal"
                  aria-label={t('appRail.activityNew', 'New activity')}
                />
              ) : null}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {label}
        </TooltipContent>
      </Tooltip>
      <PopoverContent
        tone="panel"
        side="top"
        align="start"
        sideOffset={8}
        aria-label={label}
        className="flex max-h-96 w-80 max-w-(--radix-popover-content-available-width) flex-col"
      >
        <div className="flex min-h-10 items-center justify-between gap-2 px-3">
          <h2 className="text-sm font-medium">{label}</h2>
          <div ref={setActionsTarget} />
        </div>
        <Suspense fallback={null}>
          <ActivityInbox actionsTarget={actionsTarget} />
        </Suspense>
      </PopoverContent>
    </Popover>
  )
}
