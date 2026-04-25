/**
 * Avalon Discord bot 入口
 *
 * 執行：npm run bot:dev
 */

import { Client, GatewayIntentBits, Partials } from 'discord.js';
import { config } from './config';
import { handleInteraction } from './interactions';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
  ],
  partials: [Partials.Channel],
});

client.once('clientReady', (c) => {
  console.log(`✓ 已登入：${c.user.tag}`);
});

client.on('interactionCreate', (interaction) => {
  void handleInteraction(interaction);
});

client.login(config.token).catch((err) => {
  console.error('登入失敗：', err);
  process.exit(1);
});
