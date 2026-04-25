/**
 * Interactions dispatcher
 *
 * 所有 Discord 互動（slash command、按鈕、Select）進入點。
 * 按照 customId 的 action 分派到各子模組。
 */

import {
  ButtonInteraction,
  Interaction,
  MessageFlags,
  StringSelectMenuInteraction,
  UserSelectMenuInteraction,
} from 'discord.js';
import { handleSlashCommand } from '../commands';
import { parseCustomId } from '../customIds';
import {
  onAssassinButton,
  onAssassinConfirm,
  onAssassinSelect,
} from './assassin';
import { onLadyButton, onLadySelect } from './ladyOfTheLake';
import {
  onPlayButton,
  onPlayCardButton,
} from './quest';
import {
  onProposeButton,
  onTeamConfirm,
  onTeamSelect,
} from './proposal';
import { onRevealButton } from './reveal';
import {
  onExtensionSelect,
  onRoleSelect,
  onStartConfirm,
} from './setup';
import { onVoteButton } from './vote';

export async function handleInteraction(
  interaction: Interaction,
): Promise<void> {
  try {
    if (interaction.isChatInputCommand()) {
      await handleSlashCommand(interaction);
      return;
    }

    let raw: string | null = null;
    if (interaction.isButton()) raw = interaction.customId;
    else if (interaction.isUserSelectMenu()) raw = interaction.customId;
    else if (interaction.isStringSelectMenu()) raw = interaction.customId;
    if (!raw) return;

    const parsed = parseCustomId(raw);
    if (!parsed) return;

    switch (parsed.action) {
      case 'role_select':
        return onRoleSelect(interaction as StringSelectMenuInteraction);
      case 'extension_select':
        return onExtensionSelect(interaction as StringSelectMenuInteraction);
      case 'start_confirm':
        return onStartConfirm(interaction as ButtonInteraction);
      case 'reveal':
        return onRevealButton(interaction as ButtonInteraction);
      case 'propose':
        return onProposeButton(interaction as ButtonInteraction);
      case 'team_select':
        return onTeamSelect(interaction as StringSelectMenuInteraction);
      case 'team_confirm':
        return onTeamConfirm(interaction as ButtonInteraction);
      case 'vote':
        return onVoteButton(interaction as ButtonInteraction, parsed.extras[0]);
      case 'play':
        return onPlayButton(interaction as ButtonInteraction, parsed.extras[0]);
      case 'play_card':
        return onPlayCardButton(
          interaction as ButtonInteraction,
          parsed.extras[0],
          parsed.extras[1],
        );
      case 'lady':
        return onLadyButton(interaction as ButtonInteraction);
      case 'lady_select':
        return onLadySelect(interaction as StringSelectMenuInteraction);
      case 'assassin':
        return onAssassinButton(interaction as ButtonInteraction);
      case 'assassin_select':
        return onAssassinSelect(interaction as UserSelectMenuInteraction);
      case 'assassin_confirm':
        return onAssassinConfirm(interaction as ButtonInteraction);
    }
  } catch (err) {
    console.error('互動處理錯誤：', err);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction
        .reply({
          content: `系統錯誤：${(err as Error).message}`,
          flags: MessageFlags.Ephemeral,
        })
        .catch(() => undefined);
    }
  }
}
