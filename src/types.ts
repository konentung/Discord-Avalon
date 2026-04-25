/**
 * 阿瓦隆核心型別定義
 * 此檔案僅含資料結構，不含任何副作用或流程邏輯
 */

/** 陣營 */
export enum Alignment {
  GOOD = 'GOOD',
  EVIL = 'EVIL',
}

/** 角色 ID */
export enum RoleId {
  /** 梅林 — 開局知道大部分 Evil（看不到 Mordred） */
  MERLIN = 'MERLIN',
  /** 派西維爾 — 可看到候選梅林（Merlin + Morgana） */
  PERCIVAL = 'PERCIVAL',
  /** 亞瑟的忠臣 — 一般好人，無特殊能力 */
  LOYAL_SERVANT = 'LOYAL_SERVANT',
  /** 刺客 — 好人達成 3 勝後負責指認梅林 */
  ASSASSIN = 'ASSASSIN',
  /** 莫甘娜 — 對派西維爾顯示為候選梅林 */
  MORGANA = 'MORGANA',
  /** 莫德雷德 — 不被梅林看見 */
  MORDRED = 'MORDRED',
  /** 奧伯倫 — 不與其他 Evil 互知 */
  OBERON = 'OBERON',
  /** 莫德雷德的爪牙 — 一般壞人 */
  MINION = 'MINION',
}

/** 遊戲階段 */
export enum GamePhase {
  /** 大廳：遊戲尚未開始 */
  LOBBY = 'LOBBY',
  /** 身分揭示：各玩家秘密查看身分 */
  ROLE_REVEAL = 'ROLE_REVEAL',
  /** 領袖提案：等待目前領袖提出出任務成員 */
  TEAM_PROPOSAL = 'TEAM_PROPOSAL',
  /** 全員投票：Approve / Reject */
  TEAM_VOTE = 'TEAM_VOTE',
  /** 任務執行：出任務成員打出任務牌 */
  QUEST = 'QUEST',
  /** 湖中女神：第 2、3、4 任務結束後，指示物持有者檢視他人陣營 */
  LADY_OF_THE_LAKE = 'LADY_OF_THE_LAKE',
  /** 刺殺：正義方 3 勝後刺客指認梅林 */
  ASSASSINATION = 'ASSASSINATION',
  /** 遊戲結束 */
  ENDED = 'ENDED',
}

/** 可啟用的擴充規則 */
export enum Extension {
  /** 湖中女神：7 人以上可啟用，允許檢視其他玩家陣營 */
  LADY_OF_THE_LAKE = 'LADY_OF_THE_LAKE',
}

/** 投票 */
export enum Vote {
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
}

/** 任務牌面 */
export enum QuestCard {
  SUCCESS = 'SUCCESS',
  FAIL = 'FAIL',
}

/** 單一任務結果 */
export enum QuestOutcome {
  PENDING = 'PENDING',
  SUCCESS = 'SUCCESS',
  FAIL = 'FAIL',
}

/** 遊戲勝負原因 */
export enum WinReason {
  /** Good 完成 3 次任務且刺客指錯 */
  THREE_QUEST_SUCCESS = 'THREE_QUEST_SUCCESS',
  /** Evil 累積 3 次任務失敗 */
  THREE_QUEST_FAIL = 'THREE_QUEST_FAIL',
  /** Evil 刺殺命中梅林 */
  MERLIN_ASSASSINATED = 'MERLIN_ASSASSINATED',
  /** 同任務內連續 5 次提案均被否決 → Evil 勝 */
  FIVE_CONSECUTIVE_REJECTS = 'FIVE_CONSECUTIVE_REJECTS',
}

/** 玩家在遊戲中的狀態 */
export interface PlayerState {
  id: string;
  name: string;
  role: RoleId;
  alignment: Alignment;
  /** 是否為當前回合的隊長 */
  isLeader: boolean;
}

/** 玩家自己看到其他玩家時的表象 */
export enum SeenAppearance {
  /** Merlin 看 Evil / 一般 Evil 看隊友 */
  EVIL = 'EVIL',
  /** Percival 看 Merlin / Morgana */
  MERLIN_CANDIDATE = 'MERLIN_CANDIDATE',
}

export interface SeenPlayerInfo {
  playerId: string;
  appearance: SeenAppearance;
}

/** 開局身分揭示給單一玩家的資訊 */
export interface RoleRevealInfo {
  selfRole: RoleId;
  selfAlignment: Alignment;
  seenPlayers: SeenPlayerInfo[];
  /** 給玩家閱讀的中文提示 */
  hint: string;
}

/** 單一提案（含該次投票結果） */
export interface ProposalState {
  /** 本任務中的第幾次提案（1-5） */
  proposalNumber: number;
  leaderId: string;
  team: string[];
  /** 玩家 ID → 投票；投完票後才會完整 */
  votes: Map<string, Vote>;
  /** null = 尚未結算 */
  approved: boolean | null;
}

/** 單一任務的狀態 */
export interface QuestState {
  /** 任務序號 1-5 */
  index: number;
  /** 本任務隊伍人數 */
  teamSize: number;
  /** 本任務需要幾張 Fail 才算失敗（一般 1；7+ 人第 4 任務為 2） */
  requiredFails: number;
  /** 本任務所有提案（含被否決的） */
  proposals: ProposalState[];
  outcome: QuestOutcome;
  /** 結算後的 Fail 張數 */
  finalFailCount?: number;
  /** 混洗後公開的卡面（不追蹤誰出哪張） */
  anonymousCards?: QuestCard[];
}

/** 湖中女神擴充狀態（若啟用） */
export interface LadyOfTheLakeState {
  /** 目前指示物持有者 */
  holderId: string;
  /** 已被檢視過的玩家 ID（不可再次被檢視） */
  history: string[];
}

/** 外部查詢用的整體狀態快照 */
export interface GameStateSnapshot {
  id: string;
  phase: GamePhase;
  players: PlayerState[];
  currentLeaderId: string;
  /** 目前進行中的任務序號（1-5） */
  currentQuestIndex: number;
  quests: QuestState[];
  successCount: number;
  failCount: number;
  /** 本任務內連續被否決的次數 */
  consecutiveRejectCount: number;
  winner: Alignment | null;
  winReason: WinReason | null;
  /** 若進入刺殺階段，刺客指定的目標 ID */
  assassinationTarget?: string;
  /** 本局啟用的擴充規則清單 */
  extensions: Extension[];
  /** 湖中女神擴充狀態（未啟用時為 undefined） */
  ladyOfTheLake?: LadyOfTheLakeState;
}
