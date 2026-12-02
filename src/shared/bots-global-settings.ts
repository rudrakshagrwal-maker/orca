import type { AvatarImageAgent } from './avatar-generation/avatar-generation-contract'

/** Settings › Bots. */
export type BotsGlobalSettings = {
  /** Bots (Settings › Bots). Off hides bot surfaces and skips bot runs; bot folders stay on disk. */
  botsEnabled?: boolean
  // RA: Side chats and group threads are an opt-in view.
  showBotChatThreads?: boolean
  /** New Home Chat starts without asking, once the owner ticked Don't ask again. */
  skipNewHomeChatConfirm?: boolean
  /** The sidebar's first-bot card stays hidden once its menu's Hide this card was picked. */
  botsOnboardingCardHidden?: boolean
  /** The agent the avatar Generate tab used last; it opens on that agent while it can still run. */
  avatarGenerationAgent?: AvatarImageAgent
  /** The description that made a bot's saved picture, by `host|bot|avatar`; shown as its caption. */
  generatedAvatarDescriptions?: Record<string, string>
}
