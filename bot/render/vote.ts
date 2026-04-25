/**
 * 團隊投票階段：公頻 embed + 贊成/反對按鈕 + 結果 embed
 */

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from 'discord.js';
import { GameStateSnapshot } from '../../src';
import { buildCustomId } from '../customIds';
import { mentionList } from './common';

export function buildVotePromptEmbed(
  snapshot: GameStateSnapshot,
  teamIds: ReadonlyArray<string>,
): EmbedBuilder {
  const quest = snapshot.quests[snapshot.currentQuestIndex - 1];
  const leader = snapshot.players.find(
    (p) => p.id === snapshot.currentLeaderId,
  )!;
  return new EmbedBuilder()
    .setTitle(`任務 ${quest.index}｜投票階段`)
    .setColor(0xf59e0b)
    .addFields(
      { name: '領袖', value: `<@${leader.id}>`, inline: true },
      { name: '出任務成員', value: mentionList(teamIds), inline: false },
    )
    .setDescription(
      '所有人請點下方按鈕投票：**多數贊成才算通過**，平票或反對多於贊成都無法出任務。',
    );
}

export function buildVoteActionRow(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(buildCustomId('vote', 'APPROVE'))
      .setStyle(ButtonStyle.Success)
      .setLabel('贊成'),
    new ButtonBuilder()
      .setCustomId(buildCustomId('vote', 'REJECT'))
      .setStyle(ButtonStyle.Danger)
      .setLabel('反對'),
  );
}

export function buildVoteResultEmbed(
  snapshot: GameStateSnapshot,
  approved: boolean,
  approveIds: ReadonlyArray<string>,
  rejectIds: ReadonlyArray<string>,
): EmbedBuilder {
  const total = snapshot.players.length;
  return new EmbedBuilder()
    .setTitle(`投票結果：${approved ? '✅ 通過' : '❌ 否決'}`)
    .setColor(approved ? 0x10b981 : 0xef4444)
    .addFields(
      {
        name: `贊成（${approveIds.length}/${total}）`,
        value: approveIds.length ? mentionList(approveIds) : '（無）',
      },
      {
        name: `反對（${rejectIds.length}/${total}）`,
        value: rejectIds.length ? mentionList(rejectIds) : '（無）',
      },
    );
}
