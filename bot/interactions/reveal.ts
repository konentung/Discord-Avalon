/**
 * 身分揭示：玩家點公頻按鈕 → ephemeral 顯示自己的角色
 */

import { ButtonInteraction, MessageFlags } from 'discord.js';
import { buildRoleRevealEmbed } from '../render';
import { store } from '../store';

export async function onRevealButton(
  interaction: ButtonInteraction,
): Promise<void> {
  const game = store.get(interaction.channelId);
  if (!game) {
    await interaction.reply({
      content: '本頻道目前沒有遊戲',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  const snap = game.getSnapshot();
  if (!snap.players.some((p) => p.id === interaction.user.id)) {
    await interaction.reply({
      content: '你不是本局玩家',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  const reveal = game.getRoleReveal(interaction.user.id);
  await interaction.reply({
    embeds: [buildRoleRevealEmbed(reveal)],
    flags: MessageFlags.Ephemeral,
  });
}
