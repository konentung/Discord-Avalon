/**
 * Bot 層與單一 channel 綁定的暫存狀態
 *
 * 這些 Map 都以公頻的 channelId 為 key，代表：
 *   - pendingSetups：尚未按下「開始遊戲」前的 setup 選擇
 *   - pendingTeam：領袖在 ephemeral 選出任務成員中途的暫存
 *   - pendingAssassinTarget：刺客選完但未確認的對象
 *   - lastPromptMessageId：上一則公頻 prompt（提案/投票/刺殺）訊息 id，用於階段切換時關掉舊按鈕
 *   - questThreadByGame：本局第 N 任務所開的 private thread id（需結算後 archive）
 *
 * 集中放在本檔，避免在 interactions/* 間散落並方便 /avalon end 時統一清理。
 */

import { RoleId, Extension } from '../src';

export interface PendingSetup {
  channelId: string;
  initiatorId: string;
  selectedOptionals: RoleId[];
  selectedExtensions: Extension[];
}

export const pendingSetups = new Map<string, PendingSetup>();
export const pendingTeam = new Map<string, string[]>();
export const pendingAssassinTarget = new Map<string, string>();
export const lastPromptMessageId = new Map<string, string>();
export const questThreadByGame = new Map<string, string>();

/** 清理特定 channel 的所有 bot 層暫存（/avalon end 或遊戲結束時呼叫） */
export function clearAllSessionState(channelId: string): void {
  pendingSetups.delete(channelId);
  pendingTeam.delete(channelId);
  pendingAssassinTarget.delete(channelId);
  lastPromptMessageId.delete(channelId);
  questThreadByGame.delete(channelId);
}
