/**
 * 刺殺階段：公頻 embed + 指認按鈕 + ephemeral 選單
 */

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  UserSelectMenuBuilder,
} from 'discord.js';
import { GameStateSnapshot, RoleId } from '../../src';
import { buildCustomId } from '../customIds';

export function buildAssassinPromptEmbed(
  snapshot: GameStateSnapshot,
): EmbedBuilder {
  const assassin = snapshot.players.find((p) => p.role === RoleId.ASSASSIN)!;
  return new EmbedBuilder()
    .setTitle('刺殺階段')
    .setColor(0x7c3aed)
    .setDescription(
      `正義方完成 3 次任務！<@${assassin.id}>（刺客）請指認梅林。\n` +
        '指中 → 邪惡方逆轉勝；指錯 → 正義方勝。',
    );
}

export function buildAssassinActionRow(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(buildCustomId('assassin'))
      .setStyle(ButtonStyle.Danger)
      .setLabel('指認梅林'),
  );
}

export function buildAssassinSelectComponents(): Array<
  ActionRowBuilder<UserSelectMenuBuilder> | ActionRowBuilder<ButtonBuilder>
> {
  const select = new UserSelectMenuBuilder()
    .setCustomId(buildCustomId('assassin_select'))
    .setMinValues(1)
    .setMaxValues(1)
    .setPlaceholder('選擇你認為是梅林的玩家');
  const confirm = new ButtonBuilder()
    .setCustomId(buildCustomId('assassin_confirm'))
    .setStyle(ButtonStyle.Danger)
    .setLabel('確認刺殺');
  return [
    new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(select),
    new ActionRowBuilder<ButtonBuilder>().addComponents(confirm),
  ];
}
