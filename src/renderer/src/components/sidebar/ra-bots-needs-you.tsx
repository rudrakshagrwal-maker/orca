// RA: Use the existing bot inbox and approval authority in the Bots sidebar.
import { useBots } from '@/lib/bot-catalog'
import { botRefKey } from '@/lib/bot-hosts'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../shared/bot-types'
import { BotNeedsYouSection } from '../bots/BotNeedsYouSection'
import { InlineBotApprovalActions } from '../bots/BotNeedRow'
import { useBotNow, useBotNeedsYouCount } from '../bots/use-bot-now'
import { usePublishedBotsNeedsYou } from '../bots/bot-needs-you-published'
import { openBotHomeTab } from '@/lib/bot-catalog'
import { Button } from '@/components/ui/button'

export function RaBotsBadge(): React.JSX.Element | null {
  const t = useTranslate()
  const bots = useBots()
  const count = usePublishedBotsNeedsYou(bots)
  return count > 0 ? (
    <span
      className="rounded-full bg-primary px-1 text-3xs text-primary-foreground"
      aria-label={t('ra.bots.needsYouCount', '{{count}} need you', { count })}
    >
      {count}
    </span>
  ) : null
}

export function RaBotsNeedsYou({ visible }: { visible: boolean }): React.JSX.Element {
  const bots = useBots()
  const count = usePublishedBotsNeedsYou(bots)
  const t = useTranslate()
  return (
    <section
      hidden={!visible || count === 0}
      className="max-h-[45%] shrink-0 overflow-y-auto border-b border-border px-2 pb-1"
    >
      <h2 className="px-1 py-1 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
        {t('ra.bots.needsYou', 'Needs you')}
      </h2>
      <InlineBotApprovalActions value>
        {bots.map((bot) => (
          <RaBotNeeds key={botRefKey(bot)} bot={bot} visible={visible} />
        ))}
      </InlineBotApprovalActions>
    </section>
  )
}

function RaBotNeeds({ bot, visible }: { bot: Bot; visible: boolean }): React.JSX.Element | null {
  const now = useBotNow(bot)
  const count = useBotNeedsYouCount(bot, now)
  return visible && count > 0 ? <RaBotNeedsRows bot={bot} now={now} /> : null
}

function RaBotNeedsRows({
  bot,
  now
}: {
  bot: Bot
  now: ReturnType<typeof useBotNow>
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      {now.needs.length > 0 ? (
        <BotNeedsYouSection
          bot={bot}
          asks={{ needs: now.needs, stoppedForSignIn: [], itemOf: () => null }}
        />
      ) : (
        <Button size="xs" variant="ghost" onClick={() => void openBotHomeTab(bot)}>
          {t('ra.bots.openNeeds', '{{name}} needs you', { name: bot.name })}
        </Button>
      )}
    </>
  )
}
