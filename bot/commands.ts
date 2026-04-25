/**
 * Slash command 定義與處理
 *
 * /avalon start   — 先以 ephemeral 選單讓發起者挑身份卡 / 擴充規則，確認後才依發起者目前語音頻道成員開局
 * /avalon end     — 強制結束目前文字頻道的遊戲
 * /avalon status  — 印出目前狀態
 *
 * 真正建局的共用邏輯 `beginGame` 同時被 `/avalon start` 的 `start_confirm` 按鈕使用。
 */

import {
  ChannelType,
  ChatInputCommandInteraction,
  GuildMember,
  MessageFlags,
  SlashCommandBuilder,
  TextChannel,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';
import { Extension, MAX_PLAYERS, MIN_PLAYERS, RoleId } from '../src';
import {
  buildLobbyEmbed,
  buildProposalActionRow,
  buildProposalPromptEmbed,
  buildRevealActionRow,
  buildSetupMessage,
} from './render';
import { pendingSetups } from './sessionState';
import { store } from './store';

export const commandDefinitions: RESTPostAPIChatInputApplicationCommandsJSONBody[] = [
  new SlashCommandBuilder()
    .setName('avalon')
    .setDescription('阿瓦隆桌遊')
    .addSubcommand((s) =>
      s
        .setName('start')
        .setDescription('以發起者目前語音頻道的所有成員開局'),
    )
    .addSubcommand((s) => s.setName('end').setDescription('強制結束本頻道的遊戲'))
    .addSubcommand((s) =>
      s.setName('status').setDescription('查看本頻道目前遊戲狀態'),
    )
    .toJSON(),
];

export async function handleSlashCommand(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  if (interaction.commandName !== 'avalon') return;
  const sub = interaction.options.getSubcommand(true);
  if (sub === 'start') return handleStart(interaction);
  if (sub === 'end') return handleEnd(interaction);
  if (sub === 'status') return handleStatus(interaction);
}

async function handleStart(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  if (!interaction.inCachedGuild()) {
    await interaction.reply({
      content: '只能在伺服器內使用',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const channel = interaction.channel;
  if (!channel || channel.type !== ChannelType.GuildText) {
    await interaction.reply({
      content: '請在一般文字頻道使用',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (store.has(channel.id)) {
    await interaction.reply({
      content: '本頻道已有進行中的遊戲，請先 `/avalon end`',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const member = await interaction.guild.members.fetch(interaction.user.id);
  const voiceChannel = member.voice.channel;
  if (!voiceChannel) {
    await interaction.reply({
      content: '你目前不在任何語音頻道，無法開局',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  const voiceMembers = voiceChannel.members.filter((m) => !m.user.bot);
  if (voiceMembers.size < MIN_PLAYERS || voiceMembers.size > MAX_PLAYERS) {
    await interaction.reply({
      content: `語音頻道需要 ${MIN_PLAYERS}-${MAX_PLAYERS} 人才能開局（目前 ${voiceMembers.size} 人）`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  pendingSetups.set(channel.id, {
    channelId: channel.id,
    initiatorId: interaction.user.id,
    selectedOptionals: [],
    selectedExtensions: [],
  });
  const msg = buildSetupMessage([], [], voiceMembers.size);
  await interaction.reply({
    content: msg.content,
    components: msg.components,
    flags: MessageFlags.Ephemeral,
  });
}

/**
 * 以當下語音成員正式建立遊戲，並推送公頻 lobby + 第一次提案
 */
export async function beginGame(
  channel: TextChannel,
  initiator: GuildMember,
  optionalRoles: RoleId[],
  extensions: Extension[],
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const voiceChannel = initiator.voice.channel;
  if (!voiceChannel) {
    return { ok: false, reason: '你已不在語音頻道，無法開局' };
  }
  const voiceMembers = voiceChannel.members.filter((m) => !m.user.bot);
  if (voiceMembers.size < MIN_PLAYERS || voiceMembers.size > MAX_PLAYERS) {
    return {
      ok: false,
      reason: `語音頻道需要 ${MIN_PLAYERS}-${MAX_PLAYERS} 人才能開局（目前 ${voiceMembers.size} 人）`,
    };
  }
  if (store.has(channel.id)) {
    return { ok: false, reason: '本頻道已有進行中的遊戲' };
  }

  const players = voiceMembers.map((m) => ({ id: m.id, name: m.displayName }));

  let game;
  try {
    game = store.create(channel.id, {
      gameId: channel.id,
      players,
      optionalRoles,
      extensions,
    });
  } catch (err) {
    return { ok: false, reason: (err as Error).message };
  }

  const snap = game.getSnapshot();
  await channel.send({
    embeds: [buildLobbyEmbed(snap)],
    components: [buildRevealActionRow()],
  });

  game.startFirstRound();

  await channel.send({
    embeds: [buildProposalPromptEmbed(game.getSnapshot())],
    components: [buildProposalActionRow()],
  });

  return { ok: true };
}

async function handleEnd(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  const channelId = interaction.channelId;
  const removed = store.delete(channelId);
  pendingSetups.delete(channelId);
  await interaction.reply({
    content: removed ? '遊戲已結束' : '本頻道目前沒有進行中的遊戲',
    flags: MessageFlags.Ephemeral,
  });
}

async function handleStatus(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  const game = store.get(interaction.channelId);
  if (!game) {
    await interaction.reply({
      content: '本頻道目前沒有進行中的遊戲',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  const snap = game.getSnapshot();
  await interaction.reply({
    content:
      `階段：${snap.phase}\n` +
      `目前任務：${snap.currentQuestIndex}\n` +
      `戰績：Success ${snap.successCount} / Fail ${snap.failCount}\n` +
      `本任務否決數：${snap.consecutiveRejectCount}\n` +
      `目前領袖：<@${snap.currentLeaderId}>`,
    flags: MessageFlags.Ephemeral,
  });
}
