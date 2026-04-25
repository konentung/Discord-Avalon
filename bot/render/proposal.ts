/**
 * 任務提案階段：公頻 embed + 組隊按鈕 + ephemeral 選人選單
 */

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  StringSelectMenuBuilder,
} from 'discord.js';
import { GameStateSnapshot } from '../../src';
import { buildCustomId } from '../customIds';
import { renderQuestScoreboard } from './common';

export interface TeamCandidate {
  id: string;
  name: string;
}

export function buildProposalPromptEmbed(
  snapshot: GameStateSnapshot,
): EmbedBuilder {
  const quest = snapshot.quests[snapshot.currentQuestIndex - 1];
  const leader = snapshot.players.find(
    (p) => p.id === snapshot.currentLeaderId,
  )!;
  const proposalNumber = quest.proposals.length + 1;

  return new EmbedBuilder()
    .setTitle(`任務 ${quest.index}｜提案階段`)
    .setColor(0x6366f1)
    .addFields(
      { name: '領袖', value: `<@${leader.id}>`, inline: true },
      { name: '出任務人數', value: `${quest.teamSize}`, inline: true },
      {
        name: '失敗門檻',
        value: `${quest.requiredFails} 張 Fail`,
        inline: true,
      },
      {
        name: '投票進度',
        value: `第 ${proposalNumber} / 5 次投票`,
        inline: true,
      },
      { name: '戰績', value: renderQuestScoreboard(snapshot), inline: false },
    )
    .setDescription(
      `<@${leader.id}> 請點下方按鈕選擇出任務成員（${quest.teamSize} 人）`,
    );
}

export function buildProposalActionRow(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(buildCustomId('propose'))
      .setStyle(ButtonStyle.Primary)
      .setLabel('出任務'),
  );
}

export function buildTeamSelectComponents(
  teamSize: number,
  candidates: ReadonlyArray<TeamCandidate>,
): Array<
  | ActionRowBuilder<StringSelectMenuBuilder>
  | ActionRowBuilder<ButtonBuilder>
> {
  const select = new StringSelectMenuBuilder()
    .setCustomId(buildCustomId('team_select'))
    .setMinValues(teamSize)
    .setMaxValues(teamSize)
    .setPlaceholder(`選擇 ${teamSize} 名出任務成員（包含自己）`)
    .addOptions(
      candidates.map((c) => ({ label: c.name, value: c.id })),
    );

  const confirm = new ButtonBuilder()
    .setCustomId(buildCustomId('team_confirm'))
    .setStyle(ButtonStyle.Success)
    .setLabel('確認提案');

  return [
    new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select),
    new ActionRowBuilder<ButtonBuilder>().addComponents(confirm),
  ];
}
