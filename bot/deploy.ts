/**
 * 把 slash commands 註冊到 Discord
 *
 * 有設定 DISCORD_GUILD_ID 時走 guild 註冊（立即生效）；否則走全域註冊（最多 1 小時）
 *
 * 執行：npm run bot:deploy
 */

import { REST, Routes } from 'discord.js';
import { commandDefinitions } from './commands';
import { config } from './config';

async function main(): Promise<void> {
  const rest = new REST({ version: '10' }).setToken(config.token);

  try {
    if (config.guildId) {
      console.log(`註冊到 guild ${config.guildId}…`);
      await rest.put(
        Routes.applicationGuildCommands(config.clientId, config.guildId),
        { body: commandDefinitions },
      );
      console.log('✓ 完成（guild 註冊，立即生效）');
    } else {
      console.log('註冊全域 commands…');
      await rest.put(Routes.applicationCommands(config.clientId), {
        body: commandDefinitions,
      });
      console.log('✓ 完成（全域註冊，最多需 1 小時同步）');
    }
  } catch (err) {
    console.error('註冊失敗：', err);
    process.exit(1);
  }
}

main();
