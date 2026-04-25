/**
 * 角色揭示（夜晚資訊）邏輯
 *
 * 規則摘要：
 *  - Merlin 可看到所有邪惡方，但看不到 Mordred
 *  - 一般邪惡方（Assassin / Morgana / Mordred / Minion）彼此互認，但看不到 Oberon
 *  - Oberon 看不到任何人，其他邪惡方也看不到 Oberon
 *  - Percival 可看到 Merlin 與 Morgana，兩者對他而言都是「候選梅林」
 *  - 其他正義方角色（Loyal Servant）沒有額外資訊
 */

import { ROLE_DEFINITIONS } from '../constants';
import {
  Alignment,
  PlayerState,
  RoleId,
  RoleRevealInfo,
  SeenAppearance,
  SeenPlayerInfo,
} from '../types';

/** 計算單一玩家開局時能看到的資訊 */
export function computeRoleReveal(
  self: PlayerState,
  allPlayers: ReadonlyArray<PlayerState>,
): RoleRevealInfo {
  const others = allPlayers.filter((p) => p.id !== self.id);
  const seen: SeenPlayerInfo[] = [];
  let hint = '';

  switch (self.role) {
    case RoleId.MERLIN: {
      for (const p of others) {
        if (p.alignment === Alignment.EVIL && p.role !== RoleId.MORDRED) {
          seen.push({ playerId: p.id, appearance: SeenAppearance.EVIL });
        }
      }
      hint =
        '你是梅林。下面列出的人都是邪惡方（如果場上有莫德雷德會被藏起來）。小心別被刺客認出身分。';
      break;
    }

    case RoleId.PERCIVAL: {
      for (const p of others) {
        if (p.role === RoleId.MERLIN || p.role === RoleId.MORGANA) {
          seen.push({
            playerId: p.id,
            appearance: SeenAppearance.MERLIN_CANDIDATE,
          });
        }
      }
      hint =
        '你是派西維爾。下面列出的人都可能是梅林；如果場上有莫甘娜，其中一個是假扮的，要靠表現分辨並保護真梅林。';
      break;
    }

    case RoleId.ASSASSIN:
    case RoleId.MORGANA:
    case RoleId.MORDRED:
    case RoleId.MINION: {
      for (const p of others) {
        if (p.alignment === Alignment.EVIL && p.role !== RoleId.OBERON) {
          seen.push({ playerId: p.id, appearance: SeenAppearance.EVIL });
        }
      }
      hint = `你是${ROLE_DEFINITIONS[self.role].name}。下面是你的邪惡方隊友（如果場上有奧伯倫會被藏起來）。`;
      break;
    }

    case RoleId.OBERON: {
      hint = '你是奧伯倫。你屬於邪惡方，但不知道其他邪惡方是誰，要自己摸索。';
      break;
    }

    case RoleId.LOYAL_SERVANT: {
      hint =
        '你是亞瑟的忠臣。沒有特殊資訊，靠發言、投票和任務結果來推理誰是邪惡方。';
      break;
    }
  }

  return {
    selfRole: self.role,
    selfAlignment: self.alignment,
    seenPlayers: seen,
    hint,
  };
}
