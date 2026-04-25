/**
 * 完整流程示範：模擬一場 7 人局
 *
 * 基底角色 Merlin / Percival / 1×LoyalServant / Morgana / Assassin 一律存在；
 * 這場額外加入 Oberon 作為第 3 位壞人（7 人局壞人上限 3 位）。
 *
 * 透過固定種子的 rng 產生可重現的結果。
 *
 * 執行：npm run demo
 */

import {
  GameEngine,
  GamePhase,
  QuestCard,
  RoleId,
  Vote,
  WinReason,
  ROLE_DEFINITIONS,
  Alignment,
} from '../src';

/** 一個可複製的線性同餘亂數產生器（Mulberry32） */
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

function line(): void {
  console.log('─'.repeat(60));
}

function main(): void {
  const game = new GameEngine({
    gameId: 'demo-1',
    players: [
      { id: 'p1', name: 'Alice' },
      { id: 'p2', name: 'Bob' },
      { id: 'p3', name: 'Carol' },
      { id: 'p4', name: 'Dan' },
      { id: 'p5', name: 'Eve' },
      { id: 'p6', name: 'Frank' },
      { id: 'p7', name: 'Grace' },
    ],
    optionalRoles: [RoleId.OBERON],
    rng: makeRng(42),
  });

  // ---------- 身分揭示 ----------
  line();
  console.log('【身分揭示】');
  for (const p of game.getSnapshot().players) {
    const reveal = game.getRoleReveal(p.id);
    const def = ROLE_DEFINITIONS[reveal.selfRole];
    const seen = reveal.seenPlayers
      .map((s) => `${s.playerId}(${s.appearance})`)
      .join(', ');
    console.log(
      `  ${p.name.padEnd(6)} | ${def.name.padEnd(10)} | ${reveal.selfAlignment.padEnd(4)} | 看到：${seen || '(無)'}`,
    );
  }

  game.startFirstRound();

  // ---------- 遊戲主迴圈（AI 式簡化策略） ----------
  while (
    game.phase !== GamePhase.ENDED &&
    game.phase !== GamePhase.ASSASSINATION
  ) {
    const snap = game.getSnapshot();
    const leader = snap.players.find((p) => p.id === snap.currentLeaderId)!;
    const quest = snap.quests[snap.currentQuestIndex - 1];

    line();
    console.log(
      `任務 ${quest.index}｜隊伍人數 ${quest.teamSize}｜需 ${quest.requiredFails} 張 Fail 才失敗｜隊長：${leader.name}`,
    );

    // 隊長策略：
    //   好人隊長：選自己 + 其他隨機好人填滿
    //   壞人隊長：選自己 + 隨機玩家填滿（可能夾帶隊友）
    const team: string[] = [leader.id];
    const pool = snap.players
      .filter((p) => p.id !== leader.id)
      .map((p) => p.id);
    // 為了 demo 穩定：依序挑前 N-1 位
    for (const id of pool) {
      if (team.length >= quest.teamSize) break;
      team.push(id);
    }
    game.proposeTeam(leader.id, team);
    console.log(
      `  提案隊伍：${team
        .map((id) => snap.players.find((p) => p.id === id)!.name)
        .join(', ')}`,
    );

    // 全員投票：好人看到提案合理就 Approve；壞人策略為「有隊友上船就 Approve」
    for (const p of snap.players) {
      const hasEvilOnTeam = team.some((tid) => {
        const tp = snap.players.find((x) => x.id === tid);
        return tp?.alignment === Alignment.EVIL;
      });
      const vote =
        p.alignment === Alignment.EVIL
          ? hasEvilOnTeam
            ? Vote.APPROVE
            : Vote.REJECT
          : Vote.APPROVE; // 好人一律 approve，避免 5 連拒
      game.castVote(p.id, vote);
    }

    const { approved, proposal } = game.resolveVote();
    const approves = Array.from(proposal.votes.values()).filter(
      (v) => v === Vote.APPROVE,
    ).length;
    console.log(
      `  投票結果：${approves}/${snap.players.length} Approve → ${approved ? '通過' : '否決'}`,
    );
    if (!approved) continue;

    // 任務執行：好人必出 Success；壞人出 Fail（足以讓任務失敗）
    for (const pid of proposal.team) {
      const player = snap.players.find((p) => p.id === pid)!;
      const card =
        player.alignment === Alignment.EVIL
          ? QuestCard.FAIL
          : QuestCard.SUCCESS;
      game.playQuestCard(pid, card);
    }

    const { outcome, failCount, anonymousCards } = game.resolveQuest();
    console.log(
      `  任務結果：${outcome}（Fail ${failCount} 張，牌面 [${anonymousCards.join(', ')}]）`,
    );
  }

  // ---------- 刺殺階段 ----------
  if (game.phase === GamePhase.ASSASSINATION) {
    const snap = game.getSnapshot();
    const assassin = snap.players.find((p) => p.role === RoleId.ASSASSIN)!;
    // 簡化策略：從好人中挑第一位當目標（實際 bot 會讓刺客選）
    const target = snap.players.find((p) => p.alignment === Alignment.GOOD)!;
    line();
    console.log(`【刺殺】${assassin.name} 指認 ${target.name}`);
    const { hit } = game.assassinate(assassin.id, target.id);
    console.log(`  ${hit ? '命中梅林！Evil 逆轉勝' : '未命中，Good 勝'}`);
  }

  // ---------- 結算 ----------
  line();
  const final = game.getSnapshot();
  console.log(
    `遊戲結束：${final.winner} 勝利（原因：${winReasonText(final.winReason)}）`,
  );
  console.log(
    `  任務戰績 Success ${final.successCount} - Fail ${final.failCount}`,
  );
  console.log('  最終角色一覽：');
  for (const p of final.players) {
    console.log(
      `    ${p.name.padEnd(6)} → ${ROLE_DEFINITIONS[p.role].name} (${p.alignment})`,
    );
  }
}

function winReasonText(reason: WinReason | null): string {
  switch (reason) {
    case WinReason.THREE_QUEST_SUCCESS:
      return '好人完成 3 次任務且刺客指錯';
    case WinReason.THREE_QUEST_FAIL:
      return '壞人讓 3 次任務失敗';
    case WinReason.MERLIN_ASSASSINATED:
      return '刺客刺殺梅林成功';
    case WinReason.FIVE_CONSECUTIVE_REJECTS:
      return '同一任務連續 5 次提案被否決';
    default:
      return '未知';
  }
}

main();
