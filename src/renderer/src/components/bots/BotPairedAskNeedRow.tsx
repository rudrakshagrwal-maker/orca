import { useContext, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { SecuritySurface } from '@/components/ui/security-surface'
import { callBotRpc } from '@/lib/bot-hosts'
import type { Bot } from '../../../../shared/bot-types'
import type { PairedServerAskCard } from '../../../../shared/rpc-contract/paired-server-asks-params'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { openBotChat } from '@/lib/bot-catalog'
import { openBotSession } from './bot-session-open'
import { useTranslate } from '@/i18n/use-translate'
import { openOrchestrationDispatch } from '@/lib/agent-session/open/open-agent-message-sender'
import { WorktreeHostContextBadge } from '@/components/sidebar/workspace-card/host/WorktreeHostContextBadge'
import { useBotHostLabel } from './use-bot-host-label'
import { InlineBotApprovalActions, NeedRow } from './BotNeedRow'

/** Who on the paired server asks: its agent's bot name, else its own name, else how its mail is signed. */
export function pairedAskSenderName(card: PairedServerAskCard): string {
  return card.from.sender?.bot?.name ?? card.from.sender?.name ?? card.from.label
}

/** Opens the server chat the ask came from, by its address on that server, whoever its agent is.
 *  The card names that server by its agent's computer's catalog, so a window paired to that
 *  computer opens the agent's own chat there instead. */
export async function openPairedAskChat(bot: Bot, card: PairedServerAskCard): Promise<void> {
  if (bot.hostId !== LOCAL_EXECUTION_HOST_ID) {
    openBotSession(bot, await openBotChat(bot))
    return
  }
  return openOrchestrationDispatch(card.rootSession, pairedAskSenderName(card), {
    kind: 'environment',
    environmentId: card.environmentId
  })
}

export function PairedAskNeedRow({
  bot,
  card
}: {
  bot: Bot
  card: PairedServerAskCard
}): React.JSX.Element {
  const t = useTranslate()
  // Named by the agent's computer, whose catalog the card's server id is from.
  const catalogLabel = useBotHostLabel(toRuntimeExecutionHostId(card.environmentId))
  const hostLabel = card.serverName || catalogLabel
  const name = bot.name
  const inline = useContext(InlineBotApprovalActions)
  const [pending, setPending] = useState(false)
  // RA: Settle the card on the same host that published it to this sidebar.
  const decide = (decision: 'once' | 'deny'): void => {
    setPending(true)
    void callBotRpc(bot, 'pairedServerAsks.decide', { messageId: card.messageId, decision })
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : String(error))
      )
      .finally(() => setPending(false))
  }
  if (inline) {
    return (
      <SecuritySurface>
        <div className="space-y-1 rounded-md border border-border p-2">
          <div className="text-xs font-medium">
            {t('bots.needs.pairedAsk', '{{from}} wants to message {{name}}', {
              from: pairedAskSenderName(card),
              name
            })}
          </div>
          {hostLabel ? <WorktreeHostContextBadge label={hostLabel} /> : null}
          <div className="flex flex-wrap gap-1">
            <Button variant="outline" size="xs" disabled={pending} onClick={() => decide('once')}>
              {t('components.native-chat.pairedServerAsk.once', 'Allow once')}
            </Button>
            <Button variant="outline" size="xs" disabled={pending} onClick={() => decide('deny')}>
              {t('components.native-chat.pairedServerAsk.deny', 'Deny')}
            </Button>
          </div>
        </div>
      </SecuritySurface>
    )
  }
  return (
    <NeedRow
      kind="approval"
      title={t('bots.needs.pairedAsk', '{{from}} wants to message {{name}}', {
        from: pairedAskSenderName(card),
        name
      })}
      host={hostLabel ? <WorktreeHostContextBadge label={hostLabel} /> : null}
      detail={t('bots.needs.pairedAskDetail', 'Permission · Message {{name}}', { name })}
      action={{
        label: t('bots.needs.open', 'Open'),
        onOpen: () => void openPairedAskChat(bot, card)
      }}
    />
  )
}
