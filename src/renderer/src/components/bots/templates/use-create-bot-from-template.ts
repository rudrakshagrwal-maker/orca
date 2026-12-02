// RA: A template can create a bot with the local default runner in one action.
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { createBot, useHostBots } from '@/lib/bot-catalog'
import { useBotHostHas } from '@/lib/bot-host-status'
import { useTranslate } from '@/i18n/use-translate'
import { LOCAL_EXECUTION_HOST_ID as LOCAL } from '../../../../../shared/execution-host/execution-host'
import { BOTS_TEMPLATES_RUNTIME_CAPABILITY } from '../../../../../shared/bot-runtime-capabilities'
import { botAgentChoices } from '../../../../../shared/bots/bot-agent-choices'
import { botTemplateBotName, botTemplateWord } from '../../../../../shared/bots/bot-template-text'
import type { BotTemplate } from '../../../../../shared/bots/bot-templates'
import { proposalCreateParams, templateProposal } from '../../../../../shared/bots/bot-proposal'
import { openCreatedBot } from '../bot-create-open'
import { botErrorMessage } from '../bot-presentation'
import { useNewBotAgentMenu } from '../use-bot-agent-choices'

export function useCreateBotFromTemplate() {
  const t = useTranslate()
  const bots = useHostBots(LOCAL)
  const menu = useNewBotAgentMenu(LOCAL, true)
  const templatePackages = useBotHostHas(LOCAL, BOTS_TEMPLATES_RUNTIME_CAPABILITY)
  const agent =
    menu.model.state === 'settled'
      ? (menu.defaultAgent ?? botAgentChoices(menu.model, undefined, true)[0])
      : undefined
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)

  const create = async (template: BotTemplate, onCreated?: () => void): Promise<void> => {
    if (pending.current || !agent) {
      return
    }
    pending.current = true
    setBusy(true)
    try {
      const name = botTemplateBotName(
        template,
        bots.map((bot) => bot.name),
        t
      )
      const proposal = templateProposal(template, { name })
      const made = await createBot(LOCAL, {
        ...proposalCreateParams(proposal, agent, {
          templatePackages,
          templateNameShown: botTemplateWord(template, 'name', t)
        })
      })
      onCreated?.()
      await openCreatedBot(made)
    } catch (error) {
      toast.error(botErrorMessage(error))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return { create, busy, available: agent !== undefined }
}
