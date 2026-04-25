/**
 * 提案階段：領袖選出任務成員 + 確認
 */

import {
  ButtonInteraction,
  MessageFlags,
  StringSelectMenuInteraction,
  TextChannel,
} from 'discord.js';
import { GameEngine, GamePhase } from '../../src';
import {
  buildProposalActionRow,
  buildProposalPromptEmbed,
  buildTeamSelectComponents,
  buildVoteActionRow,
  buildVotePromptEmbed,
} from '../render';
import { lastPromptMessageId, pendingTeam } from '../sessionState';
import {
  closeLastPrompt,
  isTextChannel,
  replyEphemeral,
  requireGame,
  resolveVoiceCandidates,
} from './shared';

export async function pushProposalPrompt(
  channel: TextChannel,
  game: GameEngine,
): Promise<void> {
  const msg = await channel.send({
    embeds: [buildProposalPromptEmbed(game.getSnapshot())],
    components: [buildProposalActionRow()],
  });
  lastPromptMessageId.set(channel.id, msg.id);
}

export async function onProposeButton(
  interaction: ButtonInteraction,
): Promise<void> {
  const game = requireGame(interaction.channelId);
  if (!game) {
    await replyEphemeral(interaction, '本頻道目前沒有遊戲');
    return;
  }
  const snap = game.getSnapshot();
  if (snap.phase !== GamePhase.TEAM_PROPOSAL) {
    await replyEphemeral(interaction, '目前不是組隊階段');
    return;
  }
  if (snap.currentLeaderId !== interaction.user.id) {
    await replyEphemeral(interaction, '只有領袖可以選擇出任務成員');
    return;
  }
  const quest = snap.quests[snap.currentQuestIndex - 1];

  const candidates = await resolveVoiceCandidates(interaction, snap.players);
  if (!candidates) return;
  if (candidates.length < quest.teamSize) {
    await replyEphemeral(
      interaction,
      `語音頻道內的本局玩家不足 ${quest.teamSize} 名（目前 ${candidates.length} 名），請等其他玩家回到語音`,
    );
    return;
  }

  pendingTeam.delete(interaction.channelId);
  await interaction.reply({
    content: `請選擇 ${quest.teamSize} 名出任務成員（包含你自己），選完後按「確認提案」`,
    components: buildTeamSelectComponents(quest.teamSize, candidates),
    flags: MessageFlags.Ephemeral,
  });
}

export async function onTeamSelect(
  interaction: StringSelectMenuInteraction,
): Promise<void> {
  const game = requireGame(interaction.channelId);
  if (!game) return;
  const snap = game.getSnapshot();
  if (snap.currentLeaderId !== interaction.user.id) {
    await interaction.deferUpdate();
    return;
  }

  const quest = snap.quests[snap.currentQuestIndex - 1];
  const selected = interaction.values;

  const candidates = await resolveVoiceCandidates(interaction, snap.players);
  if (!candidates) return;
  const candidateIds = new Set(candidates.map((c) => c.id));
  const filtered = selected.filter((id) => candidateIds.has(id));
  if (filtered.length !== selected.length) {
    await interaction.update({
      content: '部分所選成員已不在語音頻道，已忽略。請重新選擇。',
      components: buildTeamSelectComponents(quest.teamSize, candidates),
    });
    return;
  }
  pendingTeam.set(interaction.channelId, filtered);
  const names = filtered.map((id) => `<@${id}>`).join('、');
  await interaction.update({
    content: `目前選擇：${names}\n按下「確認提案」送出。`,
    components: buildTeamSelectComponents(quest.teamSize, candidates),
  });
}

export async function onTeamConfirm(
  interaction: ButtonInteraction,
): Promise<void> {
  const game = requireGame(interaction.channelId);
  if (!game) return;
  const snap = game.getSnapshot();
  if (snap.currentLeaderId !== interaction.user.id) {
    await replyEphemeral(interaction, '只有領袖可以確認提案');
    return;
  }
  const team = pendingTeam.get(interaction.channelId);
  const quest = snap.quests[snap.currentQuestIndex - 1];
  if (!team || team.length !== quest.teamSize) {
    await replyEphemeral(
      interaction,
      `請先選滿 ${quest.teamSize} 名出任務成員`,
    );
    return;
  }

  try {
    game.proposeTeam(interaction.user.id, team);
  } catch (err) {
    await replyEphemeral(interaction, `提案失敗：${(err as Error).message}`);
    return;
  }
  pendingTeam.delete(interaction.channelId);
  await interaction.update({ content: '✅ 提案已送出', components: [] });

  const channel = interaction.channel;
  if (!isTextChannel(channel)) return;
  await closeLastPrompt(channel);
  const msg = await channel.send({
    embeds: [buildVotePromptEmbed(game.getSnapshot(), team)],
    components: [buildVoteActionRow()],
  });
  lastPromptMessageId.set(channel.id, msg.id);
}
