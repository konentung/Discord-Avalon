/**
 * 單人身分揭示 ephemeral embed
 */

import { EmbedBuilder } from 'discord.js';
import {
  Alignment,
  ROLE_DEFINITIONS,
  RoleRevealInfo,
  SeenAppearance,
} from '../../src';

export function buildRoleRevealEmbed(reveal: RoleRevealInfo): EmbedBuilder {
  const def = ROLE_DEFINITIONS[reveal.selfRole];
  const isGood = reveal.selfAlignment === Alignment.GOOD;

  const embed = new EmbedBuilder()
    .setTitle(`你的身分：${def.name}`)
    .setColor(isGood ? 0x3b82f6 : 0xef4444)
    .setDescription(
      `**陣營：${isGood ? '正義方' : '邪惡方'}**\n${def.description}`,
    )
    .addFields({ name: '提示', value: reveal.hint });

  if (reveal.seenPlayers.length > 0) {
    const lines = reveal.seenPlayers.map((s) => {
      const tag =
        s.appearance === SeenAppearance.EVIL ? '邪惡方' : '候選梅林';
      return `• <@${s.playerId}>（${tag}）`;
    });
    embed.addFields({ name: '你看到的玩家', value: lines.join('\n') });
  } else {
    embed.addFields({ name: '你看到的玩家', value: '（無）' });
  }

  return embed;
}
