/**
 * 所有 Discord 互動元件的 customId 格式
 *
 * 統一命名：`avalon:<action>[:<extra1>:<extra2>...]`
 * parseCustomId() 把字串切開成結構化物件供 interactions dispatcher 使用
 */

export type AvalonAction =
  | 'role_select' // ephemeral 內可選身份卡 String Select
  | 'extension_select' // ephemeral 內可選擴充 String Select
  | 'start_confirm' // ephemeral 內按下真正開局
  | 'reveal' // 公頻按鈕：查看自己的身分
  | 'propose' // 公頻按鈕：領袖進入出任務選人
  | 'team_select' // ephemeral 內 String Select
  | 'team_confirm' // ephemeral 內確認提案
  | 'vote' // 公頻按鈕：贊成/反對（extra = APPROVE | REJECT）
  | 'play' // thread 內按鈕：出任務成員進入 ephemeral 出牌（extras = [gameChannelId]）
  | 'play_card' // ephemeral 內出 Success/Fail（extras = [SUCCESS | FAIL, gameChannelId]）
  | 'lady' // 公頻按鈕：湖中女神持有者進入選擇
  | 'lady_select' // ephemeral 內 String Select：選擇被檢視的玩家
  | 'assassin' // 公頻按鈕：刺客進入指認
  | 'assassin_select' // ephemeral 內 User Select
  | 'assassin_confirm'; // ephemeral 內確認刺殺

export interface ParsedCustomId {
  action: AvalonAction;
  extras: string[];
}

const PREFIX = 'avalon';

export function buildCustomId(
  action: AvalonAction,
  ...extras: string[]
): string {
  return [PREFIX, action, ...extras].join(':');
}

export function parseCustomId(raw: string): ParsedCustomId | null {
  if (!raw.startsWith(`${PREFIX}:`)) return null;
  const parts = raw.split(':');
  const action = parts[1] as AvalonAction;
  const extras = parts.slice(2);
  return { action, extras };
}
