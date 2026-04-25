/**
 * 任務執行階段：
 *  - 公頻 embed（無按鈕）
 *  - 建立 private thread 並邀請出任務成員
 *  - thread 內「出任務牌」按鈕 → 玩家 ephemeral 選 Success/Fail
 *  - 全員出完 → archive thread → 結算 → 依新階段推下一步
 */

import {
  ButtonInteraction,
  ChannelType,
  MessageFlags,
  TextChannel,
} from 'discord.js';
import { Alignment, GameEngine, GamePhase, QuestCard } from '../../src';
import {
  buildPlayCardActionRow,
  buildQuestActionRow,
  buildQuestPromptEmbed,
  buildQuestResultEmbed,
} from '../render';
import { questThreadByGame } from '../sessionState';
import { pushAssassinPrompt } from './assassin';
import { pushLadyPrompt } from './ladyOfTheLake';
import { pushProposalPrompt } from './proposal';
import {
  archiveQuestThread,
  closeLastPrompt,
  fetchPublicChannel,
  isTextChannel,
  pushEndGame,
  replyEphemeral,
  requireGame,
} from './shared';

export async function pushQuestPrompt(
  channel: TextChannel,
  game: GameEngine,
  teamIds: ReadonlyArray<string>,
): Promise<void> {
  const snap = game.getSnapshot();
  const quest = snap.quests[snap.currentQuestIndex - 1];

  await channel.send({ embeds: [buildQuestPromptEmbed(snap, teamIds)] });

  let thread;
  try {
    thread = await channel.threads.create({
      name: `任務 ${quest.index} 出牌`,
      type: ChannelType.PrivateThread,
      autoArchiveDuration: 60,
      invitable: false,
    });
  } catch (err) {
    console.error('建立出任務討論串失敗：', err);
    await channel.send({
      content:
        '⚠️ 無法建立出任務討論串，請確認 bot 擁有「建立私人討論串」「在討論串發言」等權限',
    });
    return;
  }

  for (const memberId of teamIds) {
    try {
      await thread.members.add(memberId);
    } catch (err) {
      console.warn(`邀請玩家 ${memberId} 進討論串失敗：`, err);
    }
  }

  await thread.send({
    content:
      `本次出任務成員：${teamIds.map((id) => `<@${id}>`).join('、')}\n` +
      '請各自點下方按鈕出牌（按下後只有你自己會看到 Success / Fail 選項）',
    components: [buildQuestActionRow(channel.id)],
  });

  questThreadByGame.set(channel.id, thread.id);
}

export async function onPlayButton(
  interaction: ButtonInteraction,
  gameChannelId: string | undefined,
): Promise<void> {
  if (!gameChannelId) {
    await replyEphemeral(interaction, '按鈕資訊不完整，本局可能已結束');
    return;
  }
  const game = requireGame(gameChannelId);
  if (!game) {
    await replyEphemeral(interaction, '本局遊戲已結束或不存在');
    return;
  }
  const snap = game.getSnapshot();
  if (snap.phase !== GamePhase.QUEST) {
    await replyEphemeral(interaction, '目前不是任務執行階段');
    return;
  }
  const proposal =
    snap.quests[snap.currentQuestIndex - 1].proposals[
      snap.quests[snap.currentQuestIndex - 1].proposals.length - 1
    ];
  if (!proposal.team.includes(interaction.user.id)) {
    await replyEphemeral(interaction, '你不在本次出任務名單中');
    return;
  }
  const player = snap.players.find((p) => p.id === interaction.user.id)!;
  const canFail = player.alignment === Alignment.EVIL;

  await interaction.reply({
    content:
      '選擇你要出的任務牌：\n' +
      (canFail
        ? '（邪惡方可以選 Success 或 Fail）'
        : '（正義方只能出 Success）'),
    components: [buildPlayCardActionRow(canFail, gameChannelId)],
    flags: MessageFlags.Ephemeral,
  });
}

export async function onPlayCardButton(
  interaction: ButtonInteraction,
  card: string | undefined,
  gameChannelId: string | undefined,
): Promise<void> {
  if (!gameChannelId) {
    await interaction.update({
      content: '出牌失敗：按鈕資訊不完整，本局可能已結束',
      components: [],
    });
    return;
  }
  const game = requireGame(gameChannelId);
  if (!game) {
    await interaction.update({
      content: '本局遊戲已結束或不存在',
      components: [],
    });
    return;
  }
  const questCard = card === 'FAIL' ? QuestCard.FAIL : QuestCard.SUCCESS;
  try {
    game.playQuestCard(interaction.user.id, questCard);
  } catch (err) {
    await interaction.update({
      content: `出牌失敗：${(err as Error).message}`,
      components: [],
    });
    return;
  }
  await interaction.update({
    content: `✅ 你已出 **${questCard}**`,
    components: [],
  });

  if (game.allQuestCardsPlayed()) {
    const publicChannel = await fetchPublicChannel(
      interaction.client,
      gameChannelId,
    );
    if (publicChannel) {
      await archiveQuestThread(publicChannel);
      await finalizeQuestAndAdvance(publicChannel, game);
    }
  }
}

export async function finalizeQuestAndAdvance(
  channel: unknown,
  game: GameEngine,
): Promise<void> {
  if (!isTextChannel(channel)) return;

  const { outcome, failCount, anonymousCards, playedCards } =
    game.resolveQuest();
  await closeLastPrompt(channel);

  const successIds: string[] = [];
  const failIds: string[] = [];
  for (const [id, c] of playedCards) {
    if (c === QuestCard.SUCCESS) successIds.push(id);
    else failIds.push(id);
  }

  await channel.send({
    embeds: [
      buildQuestResultEmbed(
        game.getSnapshot(),
        anonymousCards,
        failCount,
        outcome,
        successIds,
        failIds,
      ),
    ],
  });

  const snap = game.getSnapshot();
  if (snap.phase === GamePhase.ENDED) {
    await pushEndGame(channel, game);
  } else if (snap.phase === GamePhase.ASSASSINATION) {
    await pushAssassinPrompt(channel, game);
  } else if (snap.phase === GamePhase.LADY_OF_THE_LAKE) {
    await pushLadyPrompt(channel, game);
  } else if (snap.phase === GamePhase.TEAM_PROPOSAL) {
    await pushProposalPrompt(channel, game);
  }
}
