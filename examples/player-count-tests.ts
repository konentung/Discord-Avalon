/**
 * 全人數 × 全結束情境 × 全任務序列 測試
 *
 * 每種人數（5~10）的遊戲都可能在第 3、4 或 5 任務才分出勝負，
 * 本檔案窮舉所有合法序列：
 *
 *   - 結束於 Q3：SSS（Good 3 連勝）／FFF（Evil 3 連敗）
 *   - 結束於 Q4：Good = {SSFS, SFSS, FSSS}；Evil = {SFFF, FSFF, FFSF}
 *   - 結束於 Q5：Good = 6 種（2S2F 混合 + S）；Evil = 6 種（2S2F 混合 + F）
 *   - 每個 Good 勝序列額外拆成「刺客指錯」與「刺客命中」兩組
 *   - 加上 FIVE_CONSECUTIVE_REJECTS 特例
 *
 * 總計每人數 31 組 × 6 人數 = 186 組測試。
 *
 * 執行：
 *   npm run demo:counts
 */

import {
  Alignment,
  GameEngine,
  GamePhase,
  PLAYER_COUNT_CONFIG,
  PlayerState,
  QuestCard,
  ROLE_DEFINITIONS,
  RoleId,
  Vote,
  WinReason,
} from '../src';

// ---------------- 基礎工具 ----------------

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 各人數的「參考配置」——使用者指定：
 *   5 人：基底 3G/2E，無額外槽位                         → []
 *   6 人：基底 + 1 忠臣                                   → []
 *   7 人：基底 + 1 忠臣 + 奧伯倫                          → [OBERON]
 *   8 人：基底 + 2 忠臣 + 爪牙(Minion 由填充自動補上)     → []
 *   9 人：基底 + 3 忠臣 + 莫德雷德                         → [MORDRED]
 *  10 人：基底 + 3 忠臣 + 奧伯倫 + 莫德雷德                → [OBERON, MORDRED]
 *
 * 由於基底角色（Merlin、Percival、LoyalServant、Morgana、Assassin）
 * 由 GameEngine 自動加入，這裡只需傳「額外選擇的可選 Evil 角色」。
 */
const REFERENCE_OPTIONAL_ROLES: Readonly<Record<number, RoleId[]>> = {
  5: [],
  6: [],
  7: [RoleId.OBERON],
  8: [],
  9: [RoleId.MORDRED],
  10: [RoleId.OBERON, RoleId.MORDRED],
};

function getOptionalRolesForCount(playerCount: number): RoleId[] {
  const cfg = PLAYER_COUNT_CONFIG[playerCount];
  if (!cfg) throw new Error(`不支援的人數：${playerCount}`);
  return REFERENCE_OPTIONAL_ROLES[playerCount] ?? [];
}

function buildPlayers(count: number): Array<{ id: string; name: string }> {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    return { id: `p${n}`, name: `P${n}` };
  });
}

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function createGame(playerCount: number, scenarioId: string): GameEngine {
  const players = buildPlayers(playerCount);
  return new GameEngine({
    gameId: `${scenarioId}-${playerCount}`,
    players,
    optionalRoles: getOptionalRolesForCount(playerCount),
    rng: makeRng(0xa55a ^ (playerCount << 8) ^ hashString(scenarioId)),
    startingLeaderId: players[0].id,
  });
}

function formatTeam(
  team: string[],
  players: ReadonlyArray<PlayerState>,
): string {
  return team
    .map((id) => {
      const p = players.find((x) => x.id === id);
      if (!p) return id;
      return `${p.name}${p.alignment === Alignment.EVIL ? '*' : ''}`;
    })
    .join(',');
}

type LogFn = (s: string) => void;
type QuestStep = 'S' | 'F';
type AssassinMode = 'HIT' | 'MISS';

// ---------------- 任務劇本 ----------------

function playSuccessfulQuest(
  game: GameEngine,
  goodIds: string[],
  log: LogFn,
): void {
  const snap = game.getSnapshot();
  const leader = snap.players.find((p) => p.id === snap.currentLeaderId);
  if (!leader) throw new Error('找不到當前隊長');
  const quest = snap.quests[snap.currentQuestIndex - 1];

  if (goodIds.length < quest.teamSize) {
    throw new Error(
      `好人人數不足以組成 ${quest.teamSize} 人全好人隊伍（可用 ${goodIds.length}）`,
    );
  }
  const team = goodIds.slice(0, quest.teamSize);

  game.proposeTeam(leader.id, team);
  for (const p of snap.players) game.castVote(p.id, Vote.APPROVE);
  const { approved } = game.resolveVote();
  if (!approved) throw new Error('預期提案通過，卻被否決');

  for (const pid of team) game.playQuestCard(pid, QuestCard.SUCCESS);
  const { outcome, failCount } = game.resolveQuest();
  log(
    `    Q${quest.index}（需 ${quest.requiredFails} Fail）｜${formatTeam(team, snap.players)} → ${outcome}（Fail ${failCount}）`,
  );
}

function playFailedQuest(
  game: GameEngine,
  evilIds: string[],
  log: LogFn,
): void {
  const snap = game.getSnapshot();
  const leader = snap.players.find((p) => p.id === snap.currentLeaderId);
  if (!leader) throw new Error('找不到當前隊長');
  const quest = snap.quests[snap.currentQuestIndex - 1];

  const neededEvil = Math.max(1, quest.requiredFails);
  if (evilIds.length < neededEvil) {
    throw new Error(
      `壞人人數不足以讓 Q${quest.index} 失敗（需 ${neededEvil} 名，實有 ${evilIds.length}）`,
    );
  }

  const team: string[] = [];
  for (const eid of evilIds) {
    if (team.length >= neededEvil) break;
    team.push(eid);
  }
  for (const p of snap.players) {
    if (team.length >= quest.teamSize) break;
    if (!team.includes(p.id)) team.push(p.id);
  }

  game.proposeTeam(leader.id, team);
  for (const p of snap.players) game.castVote(p.id, Vote.APPROVE);
  const { approved } = game.resolveVote();
  if (!approved) throw new Error('預期提案通過，卻被否決');

  for (const pid of team) {
    const player = snap.players.find((p) => p.id === pid);
    if (!player) throw new Error(`找不到隊員 ${pid}`);
    const card =
      player.alignment === Alignment.EVIL ? QuestCard.FAIL : QuestCard.SUCCESS;
    game.playQuestCard(pid, card);
  }
  const { outcome, failCount } = game.resolveQuest();
  log(
    `    Q${quest.index}（需 ${quest.requiredFails} Fail）｜${formatTeam(team, snap.players)} → ${outcome}（Fail ${failCount}）`,
  );
}

function runFiveRejects(game: GameEngine, log: LogFn): void {
  const leaders: string[] = [];
  for (let i = 0; i < 5; i++) {
    const snap = game.getSnapshot();
    const leader = snap.players.find((p) => p.id === snap.currentLeaderId);
    if (!leader) throw new Error('找不到當前隊長');
    leaders.push(leader.name);
    const quest = snap.quests[snap.currentQuestIndex - 1];
    const team = snap.players.slice(0, quest.teamSize).map((p) => p.id);

    game.proposeTeam(leader.id, team);
    for (const p of snap.players) game.castVote(p.id, Vote.REJECT);
    game.resolveVote();
  }
  log(`    Q1 連續 5 次提案全否決｜隊長序列：${leaders.join(' → ')}`);
}

// ---------------- 序列枚舉 ----------------

/**
 * 枚舉所有「恰好」在 `endQuest` 回合才讓指定方取勝的任務序列。
 *
 * 會過濾掉前面 endQuest-1 回合就已出現 3 勝或 3 敗的序列，
 * 以保證遊戲要跑完指定回合才結束。
 */
function enumerateWinSequences(
  endQuest: number,
  winner: 'GOOD' | 'EVIL',
): QuestStep[][] {
  const totalS = winner === 'GOOD' ? 3 : endQuest - 3;
  const totalF = winner === 'GOOD' ? endQuest - 3 : 3;
  if (totalS < 0 || totalF < 0 || totalS + totalF !== endQuest) return [];

  const lastStep: QuestStep = winner === 'GOOD' ? 'S' : 'F';
  const preLen = endQuest - 1;
  const preS = totalS - (lastStep === 'S' ? 1 : 0);
  const preF = totalF - (lastStep === 'F' ? 1 : 0);

  const results: QuestStep[][] = [];
  const buf: QuestStep[] = [];

  const dfs = (remS: number, remF: number): void => {
    if (buf.length === preLen) {
      // 檢查前面過程中累計 Success / Fail 都沒提前到達 3
      let s = 0;
      let f = 0;
      for (const step of buf) {
        if (step === 'S') s++;
        else f++;
        if (s >= 3 || f >= 3) return;
      }
      results.push([...buf, lastStep]);
      return;
    }
    if (remS > 0) {
      buf.push('S');
      dfs(remS - 1, remF);
      buf.pop();
    }
    if (remF > 0) {
      buf.push('F');
      dfs(remS, remF - 1);
      buf.pop();
    }
  };
  dfs(preS, preF);
  return results;
}

// ---------------- Scenario ----------------

interface Scenario {
  id: string;
  categoryKey: string;
  sequence: QuestStep[] | null;
  assassin?: AssassinMode;
  expect: WinReason;
}

function generateScenarios(): Scenario[] {
  const out: Scenario[] = [];
  for (const eq of [3, 4, 5]) {
    for (const seq of enumerateWinSequences(eq, 'GOOD')) {
      const pat = seq.join('');
      out.push({
        id: `Q${eq}_GOOD_MISS_${pat}`,
        categoryKey: `Q${eq}_GOOD_MISS`,
        sequence: seq,
        assassin: 'MISS',
        expect: WinReason.THREE_QUEST_SUCCESS,
      });
      out.push({
        id: `Q${eq}_GOOD_HIT_${pat}`,
        categoryKey: `Q${eq}_GOOD_HIT`,
        sequence: seq,
        assassin: 'HIT',
        expect: WinReason.MERLIN_ASSASSINATED,
      });
    }
    for (const seq of enumerateWinSequences(eq, 'EVIL')) {
      const pat = seq.join('');
      out.push({
        id: `Q${eq}_EVIL_${pat}`,
        categoryKey: `Q${eq}_EVIL`,
        sequence: seq,
        expect: WinReason.THREE_QUEST_FAIL,
      });
    }
  }
  out.push({
    id: 'FIVE_REJECTS',
    categoryKey: 'FIVE_REJECTS',
    sequence: null,
    expect: WinReason.FIVE_CONSECUTIVE_REJECTS,
  });
  return out;
}

const CATEGORY_ORDER: ReadonlyArray<string> = [
  'Q3_GOOD_MISS',
  'Q3_GOOD_HIT',
  'Q3_EVIL',
  'Q4_GOOD_MISS',
  'Q4_GOOD_HIT',
  'Q4_EVIL',
  'Q5_GOOD_MISS',
  'Q5_GOOD_HIT',
  'Q5_EVIL',
  'FIVE_REJECTS',
];

const CATEGORY_LABELS: Record<string, string> = {
  Q3_GOOD_MISS: '結束於 Q3 ｜ Good 3 勝 + 刺客指錯',
  Q3_GOOD_HIT: '結束於 Q3 ｜ Good 3 勝 + 刺客命中',
  Q3_EVIL: '結束於 Q3 ｜ Evil 3 敗',
  Q4_GOOD_MISS: '結束於 Q4 ｜ Good 3 勝 + 刺客指錯',
  Q4_GOOD_HIT: '結束於 Q4 ｜ Good 3 勝 + 刺客命中',
  Q4_EVIL: '結束於 Q4 ｜ Evil 3 敗',
  Q5_GOOD_MISS: '結束於 Q5 ｜ Good 3 勝 + 刺客指錯',
  Q5_GOOD_HIT: '結束於 Q5 ｜ Good 3 勝 + 刺客命中',
  Q5_EVIL: '結束於 Q5 ｜ Evil 3 敗',
  FIVE_REJECTS: '特殊判定 ｜ 同任務連續 5 次否決',
};

// ---------------- Runner ----------------

function runScenario(game: GameEngine, scenario: Scenario, log: LogFn): void {
  game.startFirstRound();

  if (scenario.sequence === null) {
    runFiveRejects(game, log);
    return;
  }

  const snap = game.getSnapshot();
  const goodIds = snap.players
    .filter((p) => p.alignment === Alignment.GOOD)
    .map((p) => p.id);
  const evilIds = snap.players
    .filter((p) => p.alignment === Alignment.EVIL)
    .map((p) => p.id);

  for (const step of scenario.sequence) {
    if (step === 'S') playSuccessfulQuest(game, goodIds, log);
    else playFailedQuest(game, evilIds, log);
  }

  if (game.phase !== GamePhase.ASSASSINATION) return;
  if (!scenario.assassin) {
    throw new Error('進入刺殺階段但劇本未指定策略');
  }

  const assassin = snap.players.find((p) => p.role === RoleId.ASSASSIN);
  if (!assassin) throw new Error('找不到刺客');
  const merlin = snap.players.find((p) => p.role === RoleId.MERLIN);
  if (!merlin) throw new Error('找不到梅林');

  if (scenario.assassin === 'HIT') {
    log(`    刺殺：${assassin.name} 命中梅林 ${merlin.name}`);
    game.assassinate(assassin.id, merlin.id);
  } else {
    const wrong = snap.players.find(
      (p) => p.alignment === Alignment.GOOD && p.role !== RoleId.MERLIN,
    );
    if (!wrong) throw new Error('找不到非梅林好人');
    log(
      `    刺殺：${assassin.name} 指認 ${wrong.name}（真梅林為 ${merlin.name}）`,
    );
    game.assassinate(assassin.id, wrong.id);
  }
}

interface RunResult {
  ok: boolean;
  winner: Alignment | null;
  winReason: WinReason | null;
  phase: GamePhase;
  error?: string;
}

function runOne(
  count: number,
  scenario: Scenario,
): { result: RunResult; logs: string[] } {
  const game = createGame(count, scenario.id);
  const logs: string[] = [];
  try {
    runScenario(game, scenario, (s) => logs.push(s));
  } catch (err) {
    return {
      result: {
        ok: false,
        winner: null,
        winReason: null,
        phase: game.phase,
        error: (err as Error).message,
      },
      logs,
    };
  }
  const final = game.getSnapshot();
  const ok =
    final.phase === GamePhase.ENDED && final.winReason === scenario.expect;
  return {
    result: {
      ok,
      winner: final.winner,
      winReason: final.winReason,
      phase: final.phase,
    },
    logs,
  };
}

function line(char = '─', len = 68): void {
  console.log(char.repeat(len));
}

/** 印出 / 驗證每個人數在參考配置下實際分配到的角色 */
function printAndVerifyRoleComposition(counts: number[]): {
  pass: number;
  fail: number;
} {
  const EXPECTED: Record<number, Partial<Record<RoleId, number>>> = {
    5: {
      [RoleId.MERLIN]: 1,
      [RoleId.PERCIVAL]: 1,
      [RoleId.LOYAL_SERVANT]: 1,
      [RoleId.MORGANA]: 1,
      [RoleId.ASSASSIN]: 1,
    },
    6: {
      [RoleId.MERLIN]: 1,
      [RoleId.PERCIVAL]: 1,
      [RoleId.LOYAL_SERVANT]: 2,
      [RoleId.MORGANA]: 1,
      [RoleId.ASSASSIN]: 1,
    },
    7: {
      [RoleId.MERLIN]: 1,
      [RoleId.PERCIVAL]: 1,
      [RoleId.LOYAL_SERVANT]: 2,
      [RoleId.MORGANA]: 1,
      [RoleId.ASSASSIN]: 1,
      [RoleId.OBERON]: 1,
    },
    8: {
      [RoleId.MERLIN]: 1,
      [RoleId.PERCIVAL]: 1,
      [RoleId.LOYAL_SERVANT]: 3,
      [RoleId.MORGANA]: 1,
      [RoleId.ASSASSIN]: 1,
      [RoleId.MINION]: 1,
    },
    9: {
      [RoleId.MERLIN]: 1,
      [RoleId.PERCIVAL]: 1,
      [RoleId.LOYAL_SERVANT]: 4,
      [RoleId.MORGANA]: 1,
      [RoleId.ASSASSIN]: 1,
      [RoleId.MORDRED]: 1,
    },
    10: {
      [RoleId.MERLIN]: 1,
      [RoleId.PERCIVAL]: 1,
      [RoleId.LOYAL_SERVANT]: 4,
      [RoleId.MORGANA]: 1,
      [RoleId.ASSASSIN]: 1,
      [RoleId.OBERON]: 1,
      [RoleId.MORDRED]: 1,
    },
  };

  let pass = 0;
  let fail = 0;
  line('═');
  console.log('【角色組成檢查（對照使用者指定的參考配置）】');
  for (const count of counts) {
    const game = createGame(count, `role-check-${count}`);
    const snap = game.getSnapshot();
    const actual: Partial<Record<RoleId, number>> = {};
    for (const p of snap.players) {
      actual[p.role] = (actual[p.role] ?? 0) + 1;
    }
    const expected = EXPECTED[count];
    const ok =
      expected !== undefined &&
      Object.keys(expected).length === Object.keys(actual).length &&
      Object.entries(expected).every(
        ([role, n]) => actual[role as RoleId] === n,
      );
    if (ok) pass++;
    else fail++;

    const summary = Object.entries(actual)
      .map(
        ([role, n]) =>
          `${ROLE_DEFINITIONS[role as RoleId].name}${n === 1 ? '' : `×${n}`}`,
      )
      .join('、');
    console.log(
      `  ${count} 人：${summary}  ${ok ? '[PASS]' : '[FAIL]'}`,
    );
  }
  return { pass, fail };
}

function main(): void {
  const scenarios = generateScenarios();
  const counts = [5, 6, 7, 8, 9, 10];
  let totalPass = 0;
  let totalFail = 0;

  const roleCheck = printAndVerifyRoleComposition(counts);
  totalPass += roleCheck.pass;
  totalFail += roleCheck.fail;

  for (const count of counts) {
    line('═');
    console.log(`【${count} 人局】（本人數共 ${scenarios.length} 組測試）`);

    const byCategory = new Map<string, Scenario[]>();
    for (const s of scenarios) {
      const list = byCategory.get(s.categoryKey) ?? [];
      list.push(s);
      byCategory.set(s.categoryKey, list);
    }

    for (const cat of CATEGORY_ORDER) {
      const items = byCategory.get(cat);
      if (!items || items.length === 0) continue;
      line();
      console.log(
        `▌${CATEGORY_LABELS[cat]}（${items.length} 種序列）`,
      );

      for (let i = 0; i < items.length; i++) {
        const s = items[i];
        const { result, logs } = runOne(count, s);
        if (result.ok) totalPass++;
        else totalFail++;

        const patternStr = s.sequence ? s.sequence.join('-') : '（無任務）';

        if (i === 0 || !result.ok) {
          // 每類別第一個序列印完整 demo，其他序列若失敗也印完整
          console.log(`  › 序列 ${patternStr}`);
          for (const lg of logs) console.log(`  ${lg}`);
          if (result.ok) {
            console.log(
              `    [PASS] ${result.winner} / ${result.winReason}`,
            );
          } else {
            const extra = result.error ? ` / error=${result.error}` : '';
            console.log(
              `    [FAIL] 預期 ${s.expect}，實際 winReason=${result.winReason ?? 'n/a'} / phase=${result.phase}${extra}`,
            );
          }
        } else {
          console.log(
            `  › 序列 ${patternStr.padEnd(11)} → [PASS] ${result.winner} / ${result.winReason}`,
          );
        }
      }
    }
  }

  line('═');
  console.log(
    `測試結果：通過 ${totalPass}／失敗 ${totalFail}（共 ${totalPass + totalFail}）`,
  );
  if (totalFail > 0) process.exitCode = 1;
}

main();
