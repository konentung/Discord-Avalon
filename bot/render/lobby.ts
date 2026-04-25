/**
 * 開局大廳 embed + 身分查看按鈕
 */

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from 'discord.js';
import {
  Extension,
  GameStateSnapshot,
  PLAYER_COUNT_CONFIG,
} from '../../src';
import { buildCustomId } from '../customIds';

export function buildLobbyEmbed(snapshot: GameStateSnapshot): EmbedBuilder {
  const total = snapshot.players.length;
  const cfg = PLAYER_COUNT_CONFIG[total];
  const leaderId = snapshot.currentLeaderId;
  const seatOrder = snapshot.players
    .map((p, idx) => {
      const crown = p.id === leaderId ? '👑 ' : '';
      return `${idx + 1}. ${crown}<@${p.id}>`;
    })
    .join('\n');

  const fields = [
    {
      name: '陣營配置',
      value: `正義方 ${cfg.good} / 邪惡方 ${cfg.evil}`,
    },
    {
      name: '座位順序（領袖依此順時針輪替）',
      value: `${seatOrder}\n\n👑 為本局首任領袖，之後每輪由下一位接手。`,
    },
  ];

  if (snapshot.extensions.length > 0) {
    fields.push({
      name: '啟用的擴充規則',
      value: snapshot.extensions.map(extensionLabel).join('、'),
    });
  }

  if (snapshot.ladyOfTheLake) {
    fields.push({
      name: '湖中女神指示物',
      value: `首任持有者：<@${snapshot.ladyOfTheLake.holderId}>（領袖右手邊）`,
    });
  }

  return new EmbedBuilder()
    .setTitle(`阿瓦隆開局｜${total} 人`)
    .setColor(0x10b981)
    .addFields(fields)
    .setDescription('點下方按鈕查看你的身分，確認後再按一次也不會重複顯示。');
}

export function buildRevealActionRow(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(buildCustomId('reveal'))
      .setStyle(ButtonStyle.Primary)
      .setLabel('查看我的身分'),
  );
}

function extensionLabel(e: Extension): string {
  switch (e) {
    case Extension.LADY_OF_THE_LAKE:
      return '湖中女神';
    default:
      return e;
  }
}
