/**
 * 依人數與可選角色組出固定長度的角色清單並混洗
 *
 * 規則：
 *  - 基底必含：Merlin（正義方）、Assassin（邪惡方）
 *  - 可選正義方：Percival
 *  - 可選邪惡方：Morgana、Mordred、Oberon
 *  - 其餘正義方位置以 Loyal Servant 補齊
 *  - 其餘邪惡方位置以 Minion 補齊
 */

import {
  BASE_ROLES,
  OPTIONAL_EVIL_ROLES,
  OPTIONAL_GOOD_ROLES,
  PLAYER_COUNT_CONFIG,
  ROLE_DEFINITIONS,
} from '../constants';
import { RoleId } from '../types';

export interface AssignRolesOptions {
  playerCount: number;
  optionalRoles: ReadonlyArray<RoleId>;
  shuffle: <T>(items: T[]) => T[];
}

export function assignRoles({
  playerCount,
  optionalRoles,
  shuffle,
}: AssignRolesOptions): RoleId[] {
  const cfg = PLAYER_COUNT_CONFIG[playerCount];
  if (!cfg) throw new Error(`不支援的玩家人數：${playerCount}`);

  const good: RoleId[] = [RoleId.MERLIN];
  const evil: RoleId[] = [RoleId.ASSASSIN];

  const seen = new Set<RoleId>();
  for (const r of optionalRoles) {
    if (BASE_ROLES.includes(r)) {
      throw new Error(`${ROLE_DEFINITIONS[r].name} 為必備角色，不需手動加入`);
    }
    if (
      !OPTIONAL_GOOD_ROLES.includes(r) &&
      !OPTIONAL_EVIL_ROLES.includes(r)
    ) {
      throw new Error(
        `不支援的可選角色：${ROLE_DEFINITIONS[r]?.name ?? r}`,
      );
    }
    if (seen.has(r)) {
      throw new Error(`可選角色 ${ROLE_DEFINITIONS[r].name} 重複`);
    }
    seen.add(r);
    if (OPTIONAL_GOOD_ROLES.includes(r)) good.push(r);
    else evil.push(r);
  }

  if (good.length > cfg.good) {
    throw new Error(
      `正義方角色超過上限：${playerCount} 人局只能有 ${cfg.good} 名正義方（目前 ${good.length}）`,
    );
  }
  if (evil.length > cfg.evil) {
    throw new Error(
      `邪惡方角色超過上限：${playerCount} 人局只能有 ${cfg.evil} 名邪惡方（目前 ${evil.length}）`,
    );
  }

  while (good.length < cfg.good) good.push(RoleId.LOYAL_SERVANT);
  while (evil.length < cfg.evil) evil.push(RoleId.MINION);

  return shuffle([...good, ...evil]);
}
