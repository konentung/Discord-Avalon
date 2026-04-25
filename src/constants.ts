/**
 * 遊戲常數與靜態設定
 * 數值來源：AVALON_RULEBOOK.md §3、§4
 */

import { Alignment, RoleId } from './types';

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 10;
export const TOTAL_QUESTS = 5;
export const MAX_PROPOSALS_PER_QUEST = 5;
export const REQUIRED_SUCCESS_TO_WIN = 3;
export const REQUIRED_FAIL_TO_WIN = 3;

/** 各人數下 Good/Evil 的配置 */
export const PLAYER_COUNT_CONFIG: Readonly<
  Record<number, { good: number; evil: number }>
> = {
  5: { good: 3, evil: 2 },
  6: { good: 4, evil: 2 },
  7: { good: 4, evil: 3 },
  8: { good: 5, evil: 3 },
  9: { good: 6, evil: 3 },
  10: { good: 6, evil: 4 },
};

/** 各人數下每個任務的隊伍人數（索引 0 = 第 1 任務） */
export const QUEST_TEAM_SIZES: Readonly<Record<number, readonly number[]>> = {
  5: [2, 3, 2, 2, 3],
  6: [2, 3, 4, 3, 4],
  7: [2, 3, 3, 4, 4],
  8: [3, 4, 4, 5, 5],
  9: [3, 4, 4, 5, 5],
  10: [3, 4, 4, 5, 5],
};

/**
 * 計算指定任務所需 Fail 張數
 * 規則：7+ 人時，第 4 任務需要 2 張 Fail 才算失敗
 */
export function getRequiredFails(
  playerCount: number,
  questIndex: number,
): number {
  if (playerCount >= 7 && questIndex === 4) return 2;
  return 1;
}

export interface RoleDefinition {
  id: RoleId;
  name: string;
  nameEn: string;
  alignment: Alignment;
  description: string;
}

/** 所有角色的靜態描述 */
export const ROLE_DEFINITIONS: Readonly<Record<RoleId, RoleDefinition>> = {
  [RoleId.MERLIN]: {
    id: RoleId.MERLIN,
    name: '梅林',
    nameEn: 'Merlin',
    alignment: Alignment.GOOD,
    description:
      '你知道場上大部分邪惡方是誰（但看不到莫德雷德）。要偷偷引導正義方贏，但不能讓刺客認出你。',
  },
  [RoleId.PERCIVAL]: {
    id: RoleId.PERCIVAL,
    name: '派西維爾',
    nameEn: 'Percival',
    alignment: Alignment.GOOD,
    description:
      '你會看到兩個可能的梅林。如果場上有莫甘娜，她會假扮成梅林騙你；要分辨誰是真的梅林，並保護他。',
  },
  [RoleId.LOYAL_SERVANT]: {
    id: RoleId.LOYAL_SERVANT,
    name: '亞瑟的忠臣',
    nameEn: 'Loyal Servant of Arthur',
    alignment: Alignment.GOOD,
    description:
      '你是一般的正義方，沒有特殊能力。要靠聽大家講話、看投票與任務結果來推理誰是邪惡方。',
  },
  [RoleId.ASSASSIN]: {
    id: RoleId.ASSASSIN,
    name: '刺客',
    nameEn: 'Assassin',
    alignment: Alignment.EVIL,
    description:
      '你是邪惡方。如果正義方完成 3 次任務，你要指出誰是梅林。指中了，邪惡方逆轉勝。',
  },
  [RoleId.MORGANA]: {
    id: RoleId.MORGANA,
    name: '莫甘娜',
    nameEn: 'Morgana',
    alignment: Alignment.EVIL,
    description:
      '你是邪惡方。你在派西維爾眼中會被看成「像梅林」，用來混淆他的判斷。',
  },
  [RoleId.MORDRED]: {
    id: RoleId.MORDRED,
    name: '莫德雷德',
    nameEn: 'Mordred',
    alignment: Alignment.EVIL,
    description: '你是邪惡方，而且梅林看不到你，讓你更難被識破。',
  },
  [RoleId.OBERON]: {
    id: RoleId.OBERON,
    name: '奧伯倫',
    nameEn: 'Oberon',
    alignment: Alignment.EVIL,
    description:
      '你是邪惡方，但你跟其他邪惡方彼此不認識，得自己摸索隊友是誰。',
  },
  [RoleId.MINION]: {
    id: RoleId.MINION,
    name: '莫德雷德的爪牙',
    nameEn: 'Minion of Mordred',
    alignment: Alignment.EVIL,
    description:
      '你是普通的邪惡方。開局會和其他邪惡方互相認出彼此（奧伯倫除外）。',
  },
};

/**
 * 每局必備的基底角色
 *
 *  正義方：Merlin
 *  邪惡方：Assassin
 *
 * 其餘位置預設以 Loyal Servant / Minion 補滿；
 * 玩家可於 setup 選單加入 Percival、Morgana、Mordred、Oberon 等特殊身份卡。
 */
export const BASE_ROLES: ReadonlyArray<RoleId> = [
  RoleId.MERLIN,
  RoleId.ASSASSIN,
];

/** 基底必含的正義方數量（Merlin） */
export const BASE_GOOD_COUNT = 1;
/** 基底必含的邪惡方數量（Assassin） */
export const BASE_EVIL_COUNT = 1;

/** 可選加入的正義方特殊身份卡 */
export const OPTIONAL_GOOD_ROLES: ReadonlyArray<RoleId> = [RoleId.PERCIVAL];

/** 可選加入的邪惡方特殊身份卡 */
export const OPTIONAL_EVIL_ROLES: ReadonlyArray<RoleId> = [
  RoleId.MORGANA,
  RoleId.MORDRED,
  RoleId.OBERON,
];
