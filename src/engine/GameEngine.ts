/**
 * Avalon 遊戲核心狀態機
 *
 * 設計原則：
 *  - 純邏輯、同步；不做 I/O、不觸發事件、不處理 Discord 層
 *  - 所有狀態轉移都經由公開方法觸發；非法操作丟 Error
 *  - 所有隨機性可透過 `rng` 注入，方便測試
 */

import {
  MAX_PLAYERS,
  MAX_PROPOSALS_PER_QUEST,
  MIN_PLAYERS,
  QUEST_TEAM_SIZES,
  REQUIRED_FAIL_TO_WIN,
  REQUIRED_SUCCESS_TO_WIN,
  ROLE_DEFINITIONS,
  getRequiredFails,
} from '../constants';
import {
  Alignment,
  Extension,
  GamePhase,
  GameStateSnapshot,
  LadyOfTheLakeState,
  PlayerState,
  ProposalState,
  QuestCard,
  QuestOutcome,
  QuestState,
  RoleId,
  RoleRevealInfo,
  Vote,
  WinReason,
} from '../types';
import { assignRoles } from './assignRoles';
import { computeRoleReveal } from './roleReveal';

export interface PlayerInput {
  id: string;
  name: string;
}

export interface CreateGameOptions {
  gameId: string;
  players: ReadonlyArray<PlayerInput>;
  /** 可選加入的身份卡（Percival / Morgana / Mordred / Oberon） */
  optionalRoles?: ReadonlyArray<RoleId>;
  /** 啟用的擴充規則（湖中女神等） */
  extensions?: ReadonlyArray<Extension>;
  /** 可選：注入亂數產生器（0 ≤ n < 1），方便測試 */
  rng?: () => number;
  /** 可選：指定開場領袖 ID；未指定則隨機 */
  startingLeaderId?: string;
}

/** 啟用湖中女神擴充的最低人數 */
export const LADY_OF_THE_LAKE_MIN_PLAYERS = 7;

/** 會觸發湖中女神的任務序號（每次任務結束後） */
const LADY_OF_THE_LAKE_TRIGGER_QUESTS: ReadonlyArray<number> = [2, 3, 4];

export class GameEngine {
  private readonly _id: string;
  private readonly _players: PlayerState[];
  private readonly _quests: QuestState[];
  private readonly _rng: () => number;
  private readonly _extensions: Set<Extension>;

  /** 每個任務內玩家已出的牌；key = quest index (0-based) */
  private readonly _questCardsByPlayer: Map<number, Map<string, QuestCard>>;

  private _phase: GamePhase;
  private _currentLeaderIndex: number;
  private _currentQuestIndex: number;
  private _successCount: number;
  private _failCount: number;
  private _winner: Alignment | null;
  private _winReason: WinReason | null;
  private _assassinationTarget: string | null;

  /** 湖中女神指示物持有者（未啟用擴充時為 null） */
  private _ladyHolderId: string | null;
  /** 被湖中女神檢視過的玩家 ID */
  private readonly _ladyHistory: Set<string>;

  constructor(options: CreateGameOptions) {
    const {
      gameId,
      players,
      optionalRoles = [],
      extensions = [],
      rng = Math.random,
      startingLeaderId,
    } = options;

    if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
      throw new Error(
        `玩家人數必須介於 ${MIN_PLAYERS} 到 ${MAX_PLAYERS} 之間（目前 ${players.length}）`,
      );
    }
    const idSet = new Set(players.map((p) => p.id));
    if (idSet.size !== players.length) {
      throw new Error('玩家 ID 必須唯一');
    }

    this._id = gameId;
    this._rng = rng;
    this._phase = GamePhase.LOBBY;
    this._successCount = 0;
    this._failCount = 0;
    this._winner = null;
    this._winReason = null;
    this._assassinationTarget = null;
    this._currentQuestIndex = 0;
    this._questCardsByPlayer = new Map();
    this._extensions = new Set(extensions);
    this._ladyHolderId = null;
    this._ladyHistory = new Set();

    if (
      this._extensions.has(Extension.LADY_OF_THE_LAKE) &&
      players.length < LADY_OF_THE_LAKE_MIN_PLAYERS
    ) {
      throw new Error(
        `湖中女神擴充需要至少 ${LADY_OF_THE_LAKE_MIN_PLAYERS} 人（目前 ${players.length}）`,
      );
    }

    // 1. 隨機分配角色
    const assignments = assignRoles({
      playerCount: players.length,
      optionalRoles,
      shuffle: (arr) => this._shuffle(arr),
    });
    const shuffled = this._shuffle([...players]);
    this._players = shuffled.map((p, idx) => ({
      id: p.id,
      name: p.name,
      role: assignments[idx],
      alignment: ROLE_DEFINITIONS[assignments[idx]].alignment,
      isLeader: false,
    }));

    // 2. 指定起始領袖
    if (startingLeaderId) {
      const leaderIdx = this._players.findIndex(
        (p) => p.id === startingLeaderId,
      );
      if (leaderIdx === -1) {
        throw new Error(`起始領袖 ${startingLeaderId} 不在玩家清單中`);
      }
      this._currentLeaderIndex = leaderIdx;
    } else {
      this._currentLeaderIndex = Math.floor(this._rng() * this._players.length);
    }
    this._players[this._currentLeaderIndex].isLeader = true;

    // 湖中女神：首任持有者是首任領袖右邊（順時針下一位）
    if (this._extensions.has(Extension.LADY_OF_THE_LAKE)) {
      const holderIdx =
        (this._currentLeaderIndex + 1) % this._players.length;
      this._ladyHolderId = this._players[holderIdx].id;
    }

    // 3. 初始化 5 輪任務
    const teamSizes = QUEST_TEAM_SIZES[players.length];
    this._quests = teamSizes.map((size, idx) => ({
      index: idx + 1,
      teamSize: size,
      requiredFails: getRequiredFails(players.length, idx + 1),
      proposals: [],
      outcome: QuestOutcome.PENDING,
    }));

    this._phase = GamePhase.ROLE_REVEAL;
  }

  // ==================== 公開查詢 ====================

  public get id(): string {
    return this._id;
  }

  public get phase(): GamePhase {
    return this._phase;
  }

  public get winner(): Alignment | null {
    return this._winner;
  }

  public get winReason(): WinReason | null {
    return this._winReason;
  }

  public getRoleReveal(playerId: string): RoleRevealInfo {
    return computeRoleReveal(this._getPlayer(playerId), this._players);
  }

  public getSnapshot(): GameStateSnapshot {
    const ladyOfTheLake: LadyOfTheLakeState | undefined = this._ladyHolderId
      ? { holderId: this._ladyHolderId, history: Array.from(this._ladyHistory) }
      : undefined;

    return {
      id: this._id,
      phase: this._phase,
      players: this._players.map((p) => ({ ...p })),
      currentLeaderId: this._players[this._currentLeaderIndex].id,
      currentQuestIndex: this._currentQuestIndex + 1,
      quests: this._quests.map((q) => this._cloneQuestState(q)),
      successCount: this._successCount,
      failCount: this._failCount,
      consecutiveRejectCount: this._countRejectsInCurrentQuest(),
      winner: this._winner,
      winReason: this._winReason,
      assassinationTarget: this._assassinationTarget ?? undefined,
      extensions: Array.from(this._extensions),
      ladyOfTheLake,
    };
  }

  // ==================== 狀態轉移 ====================

  public startFirstRound(): void {
    this._assertPhase(GamePhase.ROLE_REVEAL);
    this._phase = GamePhase.TEAM_PROPOSAL;
  }

  public proposeTeam(
    leaderId: string,
    teamIds: ReadonlyArray<string>,
  ): ProposalState {
    this._assertPhase(GamePhase.TEAM_PROPOSAL);

    const leader = this._currentLeader();
    if (leader.id !== leaderId) {
      throw new Error(`只有目前的領袖（${leader.name}）才能提案`);
    }
    const quest = this._currentQuest();
    if (teamIds.length !== quest.teamSize) {
      throw new Error(
        `第 ${quest.index} 任務需要 ${quest.teamSize} 名出任務成員（你提了 ${teamIds.length} 名）`,
      );
    }
    if (new Set(teamIds).size !== teamIds.length) {
      throw new Error('出任務名單不可重複');
    }
    for (const id of teamIds) {
      if (!this._players.some((p) => p.id === id)) {
        throw new Error(`玩家 ${id} 不存在`);
      }
    }

    const proposal: ProposalState = {
      proposalNumber: quest.proposals.length + 1,
      leaderId,
      team: [...teamIds],
      votes: new Map(),
      approved: null,
    };
    quest.proposals.push(proposal);
    this._phase = GamePhase.TEAM_VOTE;
    return proposal;
  }

  public castVote(playerId: string, vote: Vote): void {
    this._assertPhase(GamePhase.TEAM_VOTE);
    this._getPlayer(playerId);
    this._currentProposal().votes.set(playerId, vote);
  }

  public allVotesCast(): boolean {
    if (this._phase !== GamePhase.TEAM_VOTE) return false;
    return this._currentProposal().votes.size === this._players.length;
  }

  public resolveVote(): { approved: boolean; proposal: ProposalState } {
    this._assertPhase(GamePhase.TEAM_VOTE);
    if (!this.allVotesCast()) {
      throw new Error('尚有玩家未投票');
    }

    const proposal = this._currentProposal();
    let approveCount = 0;
    for (const v of proposal.votes.values()) {
      if (v === Vote.APPROVE) approveCount++;
    }
    const approved = approveCount * 2 > this._players.length;
    proposal.approved = approved;

    if (approved) {
      this._phase = GamePhase.QUEST;
    } else if (
      this._currentQuest().proposals.length >= MAX_PROPOSALS_PER_QUEST
    ) {
      this._endGame(Alignment.EVIL, WinReason.FIVE_CONSECUTIVE_REJECTS);
    } else {
      this._advanceLeader();
      this._phase = GamePhase.TEAM_PROPOSAL;
    }

    return { approved, proposal };
  }

  public playQuestCard(playerId: string, card: QuestCard): void {
    this._assertPhase(GamePhase.QUEST);

    const proposal = this._currentProposal();
    if (!proposal.team.includes(playerId)) {
      throw new Error('你不在本次出任務名單中');
    }
    const player = this._getPlayer(playerId);
    if (player.alignment === Alignment.GOOD && card === QuestCard.FAIL) {
      throw new Error('正義方只能出 Success');
    }

    let playedMap = this._questCardsByPlayer.get(this._currentQuestIndex);
    if (!playedMap) {
      playedMap = new Map();
      this._questCardsByPlayer.set(this._currentQuestIndex, playedMap);
    }
    if (playedMap.has(playerId)) {
      throw new Error('你已出過任務牌');
    }
    playedMap.set(playerId, card);
  }

  public allQuestCardsPlayed(): boolean {
    if (this._phase !== GamePhase.QUEST) return false;
    const proposal = this._currentProposal();
    const played = this._questCardsByPlayer.get(this._currentQuestIndex);
    return (played?.size ?? 0) === proposal.team.length;
  }

  public resolveQuest(): {
    outcome: QuestOutcome;
    failCount: number;
    anonymousCards: QuestCard[];
    playedCards: Map<string, QuestCard>;
  } {
    this._assertPhase(GamePhase.QUEST);
    if (!this.allQuestCardsPlayed()) {
      throw new Error('尚有出任務成員未出牌');
    }

    const quest = this._currentQuest();
    const playedMap = this._questCardsByPlayer.get(this._currentQuestIndex)!;
    const shuffled = this._shuffle(Array.from(playedMap.values()));
    const fails = shuffled.filter((c) => c === QuestCard.FAIL).length;
    const outcome =
      fails >= quest.requiredFails ? QuestOutcome.FAIL : QuestOutcome.SUCCESS;

    quest.outcome = outcome;
    quest.finalFailCount = fails;
    quest.anonymousCards = shuffled;

    if (outcome === QuestOutcome.SUCCESS) this._successCount++;
    else this._failCount++;

    if (this._failCount >= REQUIRED_FAIL_TO_WIN) {
      this._endGame(Alignment.EVIL, WinReason.THREE_QUEST_FAIL);
    } else if (this._successCount >= REQUIRED_SUCCESS_TO_WIN) {
      this._phase = GamePhase.ASSASSINATION;
    } else {
      // 湖中女神：第 2、3、4 任務結束後啟動（不立刻推進領袖；使用完畢才 advance）
      const shouldTriggerLady =
        this._extensions.has(Extension.LADY_OF_THE_LAKE) &&
        LADY_OF_THE_LAKE_TRIGGER_QUESTS.includes(quest.index);
      this._currentQuestIndex++;
      if (shouldTriggerLady) {
        this._phase = GamePhase.LADY_OF_THE_LAKE;
      } else {
        this._advanceLeader();
        this._phase = GamePhase.TEAM_PROPOSAL;
      }
    }

    return {
      outcome,
      failCount: fails,
      anonymousCards: shuffled,
      playedCards: new Map(playedMap),
    };
  }

  /**
   * 湖中女神：持有者選擇一位尚未被檢視過的玩家，檢視其陣營
   * @returns target 的陣營（僅供私密告知持有者）
   */
  public useLadyOfTheLake(
    holderId: string,
    targetId: string,
  ): { targetAlignment: Alignment; newHolderId: string } {
    this._assertPhase(GamePhase.LADY_OF_THE_LAKE);
    if (!this._extensions.has(Extension.LADY_OF_THE_LAKE)) {
      throw new Error('本局未啟用湖中女神擴充');
    }
    if (holderId !== this._ladyHolderId) {
      throw new Error('只有湖中女神指示物持有者才能使用');
    }
    if (targetId === holderId) {
      throw new Error('不能對自己使用湖中女神');
    }
    if (this._ladyHistory.has(targetId)) {
      throw new Error('這位玩家已被湖中女神檢視過，不能再次選擇');
    }
    const target = this._getPlayer(targetId);

    // 記錄並交棒
    this._ladyHistory.add(targetId);
    this._ladyHolderId = targetId;

    // 湖中女神使用完才推進到下一輪提案
    this._advanceLeader();
    this._phase = GamePhase.TEAM_PROPOSAL;

    return { targetAlignment: target.alignment, newHolderId: targetId };
  }

  public assassinate(
    assassinId: string,
    targetId: string,
  ): { hit: boolean; target: PlayerState } {
    this._assertPhase(GamePhase.ASSASSINATION);

    const assassin = this._getPlayer(assassinId);
    if (assassin.role !== RoleId.ASSASSIN) {
      throw new Error('只有刺客可以執行刺殺');
    }
    const target = this._getPlayer(targetId);
    if (target.alignment !== Alignment.GOOD) {
      throw new Error('只能指認正義方的玩家為梅林');
    }

    this._assassinationTarget = targetId;
    const hit = target.role === RoleId.MERLIN;

    if (hit) this._endGame(Alignment.EVIL, WinReason.MERLIN_ASSASSINATED);
    else this._endGame(Alignment.GOOD, WinReason.THREE_QUEST_SUCCESS);

    return { hit, target: { ...target } };
  }

  // ==================== 內部輔助 ====================

  private _getPlayer(id: string): PlayerState {
    const p = this._players.find((x) => x.id === id);
    if (!p) throw new Error(`玩家 ${id} 不存在`);
    return p;
  }

  private _currentLeader(): PlayerState {
    return this._players[this._currentLeaderIndex];
  }

  private _currentQuest(): QuestState {
    return this._quests[this._currentQuestIndex];
  }

  private _currentProposal(): ProposalState {
    const quest = this._currentQuest();
    if (quest.proposals.length === 0) {
      throw new Error('本任務尚無提案');
    }
    return quest.proposals[quest.proposals.length - 1];
  }

  private _advanceLeader(): void {
    this._players[this._currentLeaderIndex].isLeader = false;
    this._currentLeaderIndex =
      (this._currentLeaderIndex + 1) % this._players.length;
    this._players[this._currentLeaderIndex].isLeader = true;
  }

  private _assertPhase(expected: GamePhase): void {
    if (this._phase !== expected) {
      throw new Error(
        `當前階段為 ${this._phase}，無法執行需要 ${expected} 的動作`,
      );
    }
  }

  private _endGame(winner: Alignment, reason: WinReason): void {
    this._winner = winner;
    this._winReason = reason;
    this._phase = GamePhase.ENDED;
  }

  private _countRejectsInCurrentQuest(): number {
    return this._currentQuest().proposals.filter((p) => p.approved === false)
      .length;
  }

  private _shuffle<T>(items: T[]): T[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this._rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  private _cloneQuestState(q: QuestState): QuestState {
    return {
      index: q.index,
      teamSize: q.teamSize,
      requiredFails: q.requiredFails,
      outcome: q.outcome,
      finalFailCount: q.finalFailCount,
      anonymousCards: q.anonymousCards ? [...q.anonymousCards] : undefined,
      proposals: q.proposals.map((pr) => ({
        proposalNumber: pr.proposalNumber,
        leaderId: pr.leaderId,
        team: [...pr.team],
        votes: new Map(pr.votes),
        approved: pr.approved,
      })),
    };
  }
}
