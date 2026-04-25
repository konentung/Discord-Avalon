/**
 * 投票階段：贊成/反對按鈕 + 全員完成後結算
 */

import { ButtonInteraction } from 'discord.js';
import { GameEngine, GamePhase, Vote } from '../../src';
import { buildVoteResultEmbed } from '../render';
import {
  closeLastPrompt,
  isTextChannel,
  pushEndGame,
  replyEphemeral,
  requireGame,
} from './shared';
import { pushProposalPrompt } from './proposal';
import { pushQuestPrompt } from './quest';

export async function onVoteButton(
  interaction: ButtonInteraction,
  extra: string | undefined,
): Promise<void> {
  const game = requireGame(interaction.channelId);
  if (!game) return;
  const snap = game.getSnapshot();
  if (snap.phase !== GamePhase.TEAM_VOTE) {
    await replyEphemeral(interaction, '目前不是投票階段');
    return;
  }
  if (!snap.players.some((p) => p.id === interaction.user.id)) {
    await replyEphemeral(interaction, '你不是本局玩家');
    return;
  }

  const vote = extra === 'APPROVE' ? Vote.APPROVE : Vote.REJECT;
  const proposal =
    snap.quests[snap.currentQuestIndex - 1].proposals[
      snap.quests[snap.currentQuestIndex - 1].proposals.length - 1
    ];
  if (proposal.votes.has(interaction.user.id)) {
    await replyEphemeral(interaction, '你已經投過票了');
    return;
  }

  game.castVote(interaction.user.id, vote);
  await replyEphemeral(
    interaction,
    `已收到你的 **${vote === Vote.APPROVE ? '贊成' : '反對'}** 票`,
  );

  if (game.allVotesCast()) {
    await finalizeVoteAndAdvance(interaction.channel, game);
  }
}

export async function finalizeVoteAndAdvance(
  channel: unknown,
  game: GameEngine,
): Promise<void> {
  if (!isTextChannel(channel)) return;
  const snap = game.getSnapshot();
  const currentProposal =
    snap.quests[snap.currentQuestIndex - 1].proposals[
      snap.quests[snap.currentQuestIndex - 1].proposals.length - 1
    ];

  const approveIds: string[] = [];
  const rejectIds: string[] = [];
  for (const [id, v] of currentProposal.votes) {
    if (v === Vote.APPROVE) approveIds.push(id);
    else rejectIds.push(id);
  }

  const { approved } = game.resolveVote();
  await closeLastPrompt(channel);
  await channel.send({
    embeds: [
      buildVoteResultEmbed(game.getSnapshot(), approved, approveIds, rejectIds),
    ],
  });

  const newSnap = game.getSnapshot();
  if (newSnap.phase === GamePhase.ENDED) {
    await pushEndGame(channel, game);
    return;
  }
  if (newSnap.phase === GamePhase.QUEST) {
    await pushQuestPrompt(channel, game, currentProposal.team);
  } else if (newSnap.phase === GamePhase.TEAM_PROPOSAL) {
    await pushProposalPrompt(channel, game);
  }
}
