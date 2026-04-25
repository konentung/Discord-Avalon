/**
 * 任務執行階段：公頻 embed + thread 內出牌按鈕 + 結果 embed
 */

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from 'discord.js';
import { GameStateSnapshot, QuestOutcome } from '../../src';
import { buildCustomId } from '../customIds';
import { mentionList, renderQuestScoreboard } from './common';

export function buildQuestPromptEmbed(
  snapshot: GameStateSnapshot,
  teamIds: ReadonlyArray<string>,
): EmbedBuilder {
  const quest = snapshot.quests[snapshot.currentQuestIndex - 1];
  return new EmbedBuilder()
    .setTitle(`任務 ${quest.index}｜執行階段`)
    .setColor(0x8b5cf6)
    .addFields(
      { name: '出任務名單', value: mentionList(teamIds), inline: false },
      {
        name: '失敗門檻',
        value: `${quest.requiredFails} 張 Fail 才算失敗`,
        inline: true,
      },
    )
    .setDescription(
      '已建立出任務討論串並邀請出任務成員，請於討論串內出牌（正義方只能出 Success）',
    );
}

export function buildQuestActionRow(
  gameChannelId: string,
): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(buildCustomId('play', gameChannelId))
      .setStyle(ButtonStyle.Primary)
      .setLabel('出任務牌'),
  );
}

export function buildPlayCardActionRow(
  canFail: boolean,
  gameChannelId: string,
): ActionRowBuilder<ButtonBuilder> {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(buildCustomId('play_card', 'SUCCESS', gameChannelId))
      .setStyle(ButtonStyle.Success)
      .setLabel('Success'),
  );
  if (canFail) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(buildCustomId('play_card', 'FAIL', gameChannelId))
        .setStyle(ButtonStyle.Danger)
        .setLabel('Fail'),
    );
  }
  return row;
}

export function buildQuestResultEmbed(
  snapshot: GameStateSnapshot,
  anonymousCards: ReadonlyArray<string>,
  failCount: number,
  outcome: QuestOutcome,
  successIds: ReadonlyArray<string>,
  failIds: ReadonlyArray<string>,
): EmbedBuilder {
  const quest = snapshot.quests[snapshot.currentQuestIndex - 1];
  const cardDisplay = anonymousCards
    .map((c) => (c === 'SUCCESS' ? '✅' : '❌'))
    .join(' ');
  return new EmbedBuilder()
    .setTitle(
      `任務 ${quest.index} 結果：${outcome === QuestOutcome.SUCCESS ? '成功 ✅' : '失敗 ❌'}`,
    )
    .setColor(outcome === QuestOutcome.SUCCESS ? 0x10b981 : 0xef4444)
    .addFields(
      { name: '卡面（混洗）', value: cardDisplay || '（無）', inline: false },
      {
        name: 'Fail 張數',
        value: `${failCount}（門檻 ${quest.requiredFails}）`,
        inline: true,
      },
      {
        name: `出 Success（${successIds.length}）`,
        value: successIds.length ? mentionList(successIds) : '（無）',
        inline: false,
      },
      {
        name: `出 Fail（${failIds.length}）`,
        value: failIds.length ? mentionList(failIds) : '（無）',
        inline: false,
      },
      { name: '戰績', value: renderQuestScoreboard(snapshot), inline: false },
    );
}
