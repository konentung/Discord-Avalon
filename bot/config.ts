/**
 * 讀取 .env 並驗證必要的 Discord 設定
 */

import * as dotenv from 'dotenv';

dotenv.config();

function required(key: string): string {
  const v = process.env[key];
  if (!v || v.trim() === '') {
    throw new Error(`缺少環境變數 ${key}，請參考 .env.example`);
  }
  return v.trim();
}

export const config = {
  token: required('DISCORD_TOKEN'),
  clientId: required('DISCORD_CLIENT_ID'),
  // 留空代表走全域註冊（同步較慢）；開發期建議填 guild id
  guildId: process.env.DISCORD_GUILD_ID?.trim() || undefined,
};
