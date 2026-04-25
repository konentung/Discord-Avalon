/**
 * 開局設定：身份卡選單、擴充選單、開始遊戲確認
 */

import { ButtonInteraction, StringSelectMenuInteraction } from 'discord.js';
import { Extension, RoleId } from '../../src';
import { beginGame } from '../commands';
import { EXTENSION_CHOICES, OPTIONAL_ROLE_CHOICES, buildSetupMessage } from '../render';
import { pendingSetups } from '../sessionState';
import { isTextChannel, replyEphemeral } from './shared';

const ALLOWED_ROLES = new Set<string>(
  OPTIONAL_ROLE_CHOICES.map((c) => c.value),
);
const ALLOWED_EXTENSIONS = new Set<string>(
  EXTENSION_CHOICES.map((c) => c.value),
);

async function renderSetupUpdate(
  interaction: StringSelectMenuInteraction,
  channelId: string,
): Promise<void> {
  const setup = pendingSetups.get(channelId);
  if (!setup) return;
  // 取得發起者目前語音人數，用於顯示擴充是否可用
  const playerCount = await currentVoicePlayerCount(
    interaction,
    setup.initiatorId,
  );
  const msg = buildSetupMessage(
    setup.selectedOptionals,
    setup.selectedExtensions,
    playerCount,
  );
  await interaction.update({
    content: msg.content,
    components: msg.components,
  });
}

async function currentVoicePlayerCount(
  interaction: StringSelectMenuInteraction | ButtonInteraction,
  initiatorId: string,
): Promise<number> {
  if (!interaction.inCachedGuild()) return 0;
  try {
    const member = await interaction.guild.members.fetch(initiatorId);
    const vc = member.voice.channel;
    if (!vc) return 0;
    return vc.members.filter((m) => !m.user.bot).size;
  } catch {
    return 0;
  }
}

export async function onRoleSelect(
  interaction: StringSelectMenuInteraction,
): Promise<void> {
  const setup = pendingSetups.get(interaction.channelId);
  if (!setup) {
    await interaction.update({
      content: '本頻道目前沒有正在設定中的遊戲，請重新執行 `/avalon start`',
      components: [],
    });
    return;
  }
  if (setup.initiatorId !== interaction.user.id) {
    await replyEphemeral(interaction, '只有發起 `/avalon start` 的人能調整設定');
    return;
  }
  setup.selectedOptionals = interaction.values.filter((v) =>
    ALLOWED_ROLES.has(v),
  ) as RoleId[];
  await renderSetupUpdate(interaction, interaction.channelId);
}

export async function onExtensionSelect(
  interaction: StringSelectMenuInteraction,
): Promise<void> {
  const setup = pendingSetups.get(interaction.channelId);
  if (!setup) {
    await interaction.update({
      content: '本頻道目前沒有正在設定中的遊戲，請重新執行 `/avalon start`',
      components: [],
    });
    return;
  }
  if (setup.initiatorId !== interaction.user.id) {
    await replyEphemeral(interaction, '只有發起 `/avalon start` 的人能調整設定');
    return;
  }
  setup.selectedExtensions = interaction.values.filter((v) =>
    ALLOWED_EXTENSIONS.has(v),
  ) as Extension[];
  await renderSetupUpdate(interaction, interaction.channelId);
}

export async function onStartConfirm(
  interaction: ButtonInteraction,
): Promise<void> {
  const setup = pendingSetups.get(interaction.channelId);
  if (!setup) {
    await interaction.update({
      content: '本頻道目前沒有正在設定中的遊戲，請重新執行 `/avalon start`',
      components: [],
    });
    return;
  }
  if (setup.initiatorId !== interaction.user.id) {
    await replyEphemeral(interaction, '只有發起 `/avalon start` 的人能按開始');
    return;
  }
  if (!interaction.inCachedGuild()) {
    await interaction.update({ content: '只能在伺服器內開局', components: [] });
    return;
  }
  const channel = interaction.channel;
  if (!isTextChannel(channel)) {
    await interaction.update({ content: '只能在文字頻道開局', components: [] });
    return;
  }

  const member = await interaction.guild.members.fetch(interaction.user.id);
  const result = await beginGame(
    channel,
    member,
    setup.selectedOptionals,
    setup.selectedExtensions,
  );
  if (!result.ok) {
    await interaction.update({
      content: `開局失敗：${result.reason}`,
      components: [],
    });
    return;
  }
  pendingSetups.delete(interaction.channelId);
  await interaction.update({
    content: '✅ 開局成功！已依目前語音頻道成員建立遊戲。',
    components: [],
  });
}
