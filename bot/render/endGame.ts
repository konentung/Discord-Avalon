/**
 * 終局 embed
 */

import { EmbedBuilder } from 'discord.js';
import {
  Alignment,
  GameStateSnapshot,
  ROLE_DEFINITIONS,
  WinReason,
} from '../../src';
import { renderQuestScoreboard } from './common';

export function buildEndGameEmbed(
  snapshot: GameStateSnapshot,
): EmbedBuilder {
  const winnerText =
    snapshot.winner === Alignment.GOOD ? '正義方勝利 🎉' : '邪惡方勝利 🕯️';

  const reasonText = reasonLabel(snapshot.winReason);

  const roster = snapshot.players
    .map(
      (p) =>
        `• <@${p.id}> — ${ROLE_DEFINITIONS[p.role].name}（${p.alignment === Alignment.GOOD ? '正義方' : '邪惡方'}）`,
    )
    .join('\n');

  return new EmbedBuilder()
    .setTitle(winnerText)
    .setColor(snapshot.winner === Alignment.GOOD ? 0x3b82f6 : 0xef4444)
    .addFields(
      { name: '勝負原因', value: reasonText },
      { name: '戰績', value: renderQuestScoreboard(snapshot) },
      { name: '最終身分一覽', value: roster },
    );
}

function reasonLabel(r: WinReason | null): string {
  switch (r) {
    case WinReason.THREE_QUEST_SUCCESS:
      return '正義方完成 3 次任務，且刺客指錯';
    case WinReason.THREE_QUEST_FAIL:
      return '邪惡方累積 3 次任務失敗';
    case WinReason.MERLIN_ASSASSINATED:
      return '刺客刺殺梅林命中';
    case WinReason.FIVE_CONSECUTIVE_REJECTS:
      return '同一任務連續 5 次投票都沒通過';
    default:
      return '未知';
  }
}
