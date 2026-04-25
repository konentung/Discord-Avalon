/**
 * interactions 模組共用 helper
 */

import {
  ButtonInteraction,
  Client,
  MessageFlags,
  StringSelectMenuInteraction,
  TextChannel,
  UserSelectMenuInteraction,
} from 'discord.js';
import { GameEngine } from '../../src';
import { buildEndGameEmbed } from '../render';
import {
  clearAllSessionState,
  lastPromptMessageId,
  questThreadByGame,
} from '../sessionState';
import { store } from '../store';

export type AnyReplyable =
  | ButtonInteraction
  | UserSelectMenuInteraction
  | StringSelectMenuInteraction;

export function isTextChannel(channel: unknown): channel is TextChannel {
  return (
    channel !== null &&
    typeof channel === 'object' &&
    'send' in channel &&
    typeof (channel as { send: unknown }).send === 'function'
  );
}

export async function replyEphemeral(
  interaction: AnyReplyable,
  content: string,
): Promise<void> {
  if (interaction.replied || interaction.deferred) {
    await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.reply({ content, flags: MessageFlags.Ephemeral });
}

export function requireGame(channelId: string): GameEngine | null {
  return store.get(channelId) ?? null;
}

export async function closeLastPrompt(channel: TextChannel): Promise<void> {
  const prev = lastPromptMessageId.get(channel.id);
  if (!prev) return;
  try {
    const old = await channel.messages.fetch(prev);
    await old.edit({ components: [] });
  } catch {
    // 訊息可能已被刪除或抓不到，忽略
  }
  lastPromptMessageId.delete(channel.id);
}

export async function fetchPublicChannel(
  client: Client,
  channelId: string,
): Promise<TextChannel | null> {
  try {
    const ch = await client.channels.fetch(channelId);
    return isTextChannel(ch) ? ch : null;
  } catch {
    return null;
  }
}

/** 若本局有未關閉的出任務 thread，將其收尾並 archive */
export async function archiveQuestThread(channel: TextChannel): Promise<void> {
  const threadId = questThreadByGame.get(channel.id);
  if (!threadId) return;
  try {
    const thread = await channel.threads.fetch(threadId);
    if (thread) {
      await thread.send({ content: '本次出任務已結束，將關閉此討論串。' });
      await thread.setArchived(true);
    }
  } catch (err) {
    console.warn('關閉出任務討論串失敗：', err);
  }
  questThreadByGame.delete(channel.id);
}

/** 遊戲結束時的統一收尾：archive thread、發終局 embed、清 store、清暫存 */
export async function pushEndGame(
  channel: TextChannel,
  game: GameEngine,
): Promise<void> {
  await archiveQuestThread(channel);
  await channel.send({ embeds: [buildEndGameEmbed(game.getSnapshot())] });
  store.delete(channel.id);
  clearAllSessionState(channel.id);
}

/**
 * 取得發起者目前語音頻道中屬於本局的玩家名單
 * 若不在伺服器或不在語音，會直接以 ephemeral 回覆並回傳 null
 */
export async function resolveVoiceCandidates(
  interaction: ButtonInteraction | StringSelectMenuInteraction,
  players: ReadonlyArray<{ id: string; name: string }>,
): Promise<Array<{ id: string; name: string }> | null> {
  if (!interaction.inCachedGuild()) {
    await replyEphemeral(interaction, '只能在伺服器內出任務');
    return null;
  }
  const leader = await interaction.guild.members.fetch(interaction.user.id);
  const voiceChannel = leader.voice.channel;
  if (!voiceChannel) {
    await replyEphemeral(
      interaction,
      '你已不在任何語音頻道，請回到語音後再出任務',
    );
    return null;
  }
  const voiceIds = new Set(
    voiceChannel.members.filter((m) => !m.user.bot).map((m) => m.id),
  );
  return players
    .filter((p) => voiceIds.has(p.id))
    .map((p) => ({ id: p.id, name: p.name }));
}
