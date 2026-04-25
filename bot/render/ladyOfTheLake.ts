/**
 * 湖中女神擴充：公頻提示 + 持有者使用按鈕 + ephemeral 選擇檢視對象
 */

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  StringSelectMenuBuilder,
} from 'discord.js';
import { Alignment, GameStateSnapshot } from '../../src';
import { buildCustomId } from '../customIds';

/** 公頻公告：本階段由誰使用 */
export function buildLadyPromptEmbed(
  snapshot: GameStateSnapshot,
): EmbedBuilder {
  const lady = snapshot.ladyOfTheLake!;
  return new EmbedBuilder()
    .setTitle('湖中女神使用階段')
    .setColor(0x0ea5e9)
    .setDescription(
      `湖中女神指示物持有者 <@${lady.holderId}> 請選擇一位尚未被檢視過的玩家，查看其陣營。\n` +
        '結果只會私訊告訴你；完成後指示物會移交給那位被檢視的玩家。',
    )
    .addFields({
      name: '已被檢視過的玩家',
      value:
        lady.history.length === 0
          ? '（無）'
          : lady.history.map((id) => `<@${id}>`).join('、'),
    });
}

export function buildLadyActionRow(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(buildCustomId('lady'))
      .setStyle(ButtonStyle.Primary)
      .setLabel('使用湖中女神'),
  );
}

export interface LadyCandidate {
  id: string;
  name: string;
}

export function buildLadySelectComponents(
  candidates: ReadonlyArray<LadyCandidate>,
): Array<ActionRowBuilder<StringSelectMenuBuilder>> {
  const select = new StringSelectMenuBuilder()
    .setCustomId(buildCustomId('lady_select'))
    .setMinValues(1)
    .setMaxValues(1)
    .setPlaceholder('選擇要檢視的玩家')
    .addOptions(candidates.map((c) => ({ label: c.name, value: c.id })));
  return [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select)];
}

/** 私密告知持有者檢視結果 */
export function buildLadyRevealEmbed(
  targetId: string,
  alignment: Alignment,
): EmbedBuilder {
  const isGood = alignment === Alignment.GOOD;
  return new EmbedBuilder()
    .setTitle('湖中女神檢視結果')
    .setColor(isGood ? 0x3b82f6 : 0xef4444)
    .setDescription(
      `<@${targetId}> 的陣營是 **${isGood ? '正義方' : '邪惡方'}**。\n\n` +
        '這個資訊只有你看得到。是否誠實告知他人，由你決定。',
    );
}

/** 公頻公告：指示物已移交 */
export function buildLadyHandoverEmbed(newHolderId: string): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle('湖中女神指示物移交')
    .setColor(0x0ea5e9)
    .setDescription(
      `湖中女神指示物現在由 <@${newHolderId}> 持有。\n` +
        '下一次使用將是下一個觸發任務（2 / 3 / 4）結束後。',
    );
}
