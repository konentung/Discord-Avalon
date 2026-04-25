/**
 * render 模組共用的工具函式與 emoji
 */

import {
  GameStateSnapshot,
  QUEST_TEAM_SIZES,
  QuestOutcome,
  getRequiredFails,
} from '../../src';

export const questEmoji = (o: QuestOutcome): string => {
  if (o === QuestOutcome.SUCCESS) return '✅';
  if (o === QuestOutcome.FAIL) return '❌';
  return '⚪';
};

export function mentionList(ids: ReadonlyArray<string>): string {
  return ids.map((id) => `<@${id}>`).join('、');
}

export function renderQuestScoreboard(snapshot: GameStateSnapshot): string {
  const total = snapshot.players.length;
  const sizes = QUEST_TEAM_SIZES[total];
  return snapshot.quests
    .map((q, idx) => {
      const fails2 = getRequiredFails(total, q.index) === 2 ? '⚠️' : '';
      return `Q${q.index}(${sizes[idx]}人${fails2}) ${questEmoji(q.outcome)}`;
    })
    .join(' ｜ ');
}
