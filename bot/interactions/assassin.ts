/**
 * 刺殺階段：刺客進入 → ephemeral 選梅林 → 確認刺殺
 */

import {
  ButtonInteraction,
  MessageFlags,
  TextChannel,
  UserSelectMenuInteraction,
} from 'discord.js';
import { Alignment, GameEngine, GamePhase, RoleId } from '../../src';
import {
  buildAssassinActionRow,
  buildAssassinPromptEmbed,
  buildAssassinSelectComponents,
} from '../render';
import { lastPromptMessageId, pendingAssassinTarget } from '../sessionState';
import {
  closeLastPrompt,
  isTextChannel,
  pushEndGame,
  replyEphemeral,
  requireGame,
} from './shared';

export async function pushAssassinPrompt(
  channel: TextChannel,
  game: GameEngine,
): Promise<void> {
  const msg = await channel.send({
    embeds: [buildAssassinPromptEmbed(game.getSnapshot())],
    components: [buildAssassinActionRow()],
  });
  lastPromptMessageId.set(channel.id, msg.id);
}

export async function onAssassinButton(
  interaction: ButtonInteraction,
): Promise<void> {
  const game = requireGame(interaction.channelId);
  if (!game) return;
  const snap = game.getSnapshot();
  if (snap.phase !== GamePhase.ASSASSINATION) {
    await replyEphemeral(interaction, '目前不是刺殺階段');
    return;
  }
  const assassin = snap.players.find((p) => p.role === RoleId.ASSASSIN);
  if (!assassin || assassin.id !== interaction.user.id) {
    await replyEphemeral(interaction, '只有刺客可以指認梅林');
    return;
  }
  pendingAssassinTarget.delete(interaction.channelId);
  await interaction.reply({
    content: '請選擇你認為是梅林的玩家，選完後按「確認刺殺」',
    components: buildAssassinSelectComponents(),
    flags: MessageFlags.Ephemeral,
  });
}

export async function onAssassinSelect(
  interaction: UserSelectMenuInteraction,
): Promise<void> {
  const game = requireGame(interaction.channelId);
  if (!game) return;
  const snap = game.getSnapshot();
  const assassin = snap.players.find((p) => p.role === RoleId.ASSASSIN);
  if (!assassin || assassin.id !== interaction.user.id) {
    await interaction.deferUpdate();
    return;
  }
  const targetId = interaction.values[0];
  const target = snap.players.find((p) => p.id === targetId);
  if (!target) {
    await interaction.update({
      content: '所選對象不是本局玩家，請重新選擇',
      components: buildAssassinSelectComponents(),
    });
    return;
  }
  if (target.alignment !== Alignment.GOOD) {
    await interaction.update({
      content: `<@${targetId}> 是邪惡方，請改選正義方的玩家`,
      components: buildAssassinSelectComponents(),
    });
    return;
  }
  pendingAssassinTarget.set(interaction.channelId, targetId);
  await interaction.update({
    content: `目前選擇：<@${targetId}>\n按「確認刺殺」送出`,
    components: buildAssassinSelectComponents(),
  });
}

export async function onAssassinConfirm(
  interaction: ButtonInteraction,
): Promise<void> {
  const game = requireGame(interaction.channelId);
  if (!game) return;
  const target = pendingAssassinTarget.get(interaction.channelId);
  if (!target) {
    await replyEphemeral(interaction, '請先選擇刺殺對象');
    return;
  }
  try {
    game.assassinate(interaction.user.id, target);
  } catch (err) {
    await replyEphemeral(interaction, `刺殺失敗：${(err as Error).message}`);
    return;
  }
  pendingAssassinTarget.delete(interaction.channelId);
  await interaction.update({ content: '✅ 已執行刺殺', components: [] });

  if (isTextChannel(interaction.channel)) {
    await closeLastPrompt(interaction.channel);
    await pushEndGame(interaction.channel, game);
  }
}
