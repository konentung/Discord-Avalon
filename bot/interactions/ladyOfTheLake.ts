/**
 * 湖中女神擴充：
 *  - 公頻提示 + 使用按鈕（只有持有者按下有效）
 *  - 持有者按下 → ephemeral 顯示 String Select，列出可檢視的玩家（排除自己與 history）
 *  - 選完 → engine 進行 useLadyOfTheLake → ephemeral 告知陣營、公頻公告移交 → 下一輪提案
 */

import {
  ButtonInteraction,
  MessageFlags,
  StringSelectMenuInteraction,
  TextChannel,
} from 'discord.js';
import { GameEngine, GamePhase } from '../../src';
import {
  LadyCandidate,
  buildLadyActionRow,
  buildLadyHandoverEmbed,
  buildLadyPromptEmbed,
  buildLadyRevealEmbed,
  buildLadySelectComponents,
} from '../render';
import { lastPromptMessageId } from '../sessionState';
import { pushProposalPrompt } from './proposal';
import {
  closeLastPrompt,
  isTextChannel,
  replyEphemeral,
  requireGame,
} from './shared';

export async function pushLadyPrompt(
  channel: TextChannel,
  game: GameEngine,
): Promise<void> {
  const msg = await channel.send({
    embeds: [buildLadyPromptEmbed(game.getSnapshot())],
    components: [buildLadyActionRow()],
  });
  lastPromptMessageId.set(channel.id, msg.id);
}

export async function onLadyButton(
  interaction: ButtonInteraction,
): Promise<void> {
  const game = requireGame(interaction.channelId);
  if (!game) return;
  const snap = game.getSnapshot();
  if (snap.phase !== GamePhase.LADY_OF_THE_LAKE || !snap.ladyOfTheLake) {
    await replyEphemeral(interaction, '目前不是湖中女神使用階段');
    return;
  }
  if (snap.ladyOfTheLake.holderId !== interaction.user.id) {
    await replyEphemeral(interaction, '只有湖中女神指示物持有者才能使用');
    return;
  }

  const history = new Set(snap.ladyOfTheLake.history);
  const candidates: LadyCandidate[] = snap.players
    .filter(
      (p) => p.id !== snap.ladyOfTheLake!.holderId && !history.has(p.id),
    )
    .map((p) => ({ id: p.id, name: p.name }));

  if (candidates.length === 0) {
    await replyEphemeral(
      interaction,
      '沒有可檢視的玩家（所有其他人都被檢視過了）',
    );
    return;
  }

  await interaction.reply({
    content: '請選擇要檢視陣營的玩家：',
    components: buildLadySelectComponents(candidates),
    flags: MessageFlags.Ephemeral,
  });
}

export async function onLadySelect(
  interaction: StringSelectMenuInteraction,
): Promise<void> {
  const game = requireGame(interaction.channelId);
  if (!game) return;
  const snap = game.getSnapshot();
  if (!snap.ladyOfTheLake) return;
  if (snap.ladyOfTheLake.holderId !== interaction.user.id) {
    await interaction.deferUpdate();
    return;
  }

  const targetId = interaction.values[0];
  let result;
  try {
    result = game.useLadyOfTheLake(interaction.user.id, targetId);
  } catch (err) {
    await interaction.update({
      content: `使用失敗：${(err as Error).message}`,
      components: [],
    });
    return;
  }

  // 私密告知持有者結果
  await interaction.update({
    content: '',
    embeds: [buildLadyRevealEmbed(targetId, result.targetAlignment)],
    components: [],
  });

  // 公頻公告移交 + 推下一階段
  const channel = interaction.channel;
  if (!isTextChannel(channel)) return;
  await closeLastPrompt(channel);
  await channel.send({
    embeds: [buildLadyHandoverEmbed(result.newHolderId)],
  });
  await pushProposalPrompt(channel, game);
}
