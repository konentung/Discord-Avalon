# Avalon Discord Bot｜專案導覽

Discord 伺服器裡遊玩《阿瓦隆》的 bot。本文件只記專案內專屬的慣例與非顯而易見的設計決定；一般 TypeScript / Discord.js 慣例請參考 `~/.claude/CLAUDE.md`。

## 常用指令

- `npm run bot:dev`：啟動 bot（需要 `.env` 的 `DISCORD_TOKEN`）
- `npx ts-node bot/deploy.ts`：把 `commandDefinitions` 註冊到 Discord（修改 slash command schema 後要重跑）
- `npx tsc --noEmit`：型別檢查

## 目錄結構

```
src/                         # 純遊戲邏輯（不依賴 Discord.js）
  types.ts                   # enums + interfaces（Alignment、RoleId、GamePhase、Extension、Snapshot）
  constants.ts               # 人數配置、角色定義、基底/可選角色清單
  index.ts                   # 對外 barrel export
  engine/
    GameEngine.ts            # 狀態機主體（含湖中女神）
    assignRoles.ts           # 純函式：依人數 + 可選角色產生角色清單
    roleReveal.ts            # 純函式：依角色算「夜晚資訊」
  store/
    GameSessionStore.ts      # 以 channelId 為 key 的記憶體 store

bot/                         # Discord 層
  index.ts                   # bot 進入點（Client + interactionCreate）
  config.ts                  # token / env
  deploy.ts                  # slash command 註冊腳本
  customIds.ts               # 按鈕 / select 的 customId 編解碼
  store.ts                   # GameSessionStore 單例
  sessionState.ts            # 所有 per-channel 暫存 Map（setup、pending team、thread id…）
  commands.ts                # slash command 定義 + handleStart/End/Status + beginGame（共用建局）
  interactions/              # 按鈕 / select 的 handler，一個階段一個檔
    index.ts                 # dispatcher
    shared.ts                # 共用 helper（replyEphemeral、closeLastPrompt、pushEndGame…）
    setup.ts                 # role_select / extension_select / start_confirm
    reveal.ts                # 身分揭示
    proposal.ts              # 組隊（pushProposalPrompt 也在這）
    vote.ts                  # 團隊投票 + finalize
    quest.ts                 # 建立 private thread + 出任務牌 + finalize
    assassin.ts              # 刺殺
    ladyOfTheLake.ts         # 湖中女神
  render/                    # 純 UI 元件（embed / ActionRow）
    index.ts                 # barrel export
    common.ts                # mentionList / questEmoji / 戰績列
    setup.ts                 # 設定訊息（身份卡 + 擴充）
    lobby.ts / roleReveal.ts
    proposal.ts / vote.ts / quest.ts
    ladyOfTheLake.ts / assassin.ts / endGame.ts
```

**拆檔原則**：`src/` 是純邏輯，絕對不 import `discord.js`；所有 Discord 物件都停在 `bot/`。`bot/render/*` 回傳 embed/component builder，`bot/interactions/*` 才接觸 `interaction.reply/update`。

## 用詞標準（玩家可見字串）

| 使用 | 不要使用 |
|---|---|
| 正義方 | 好人 / Good |
| 邪惡方 | 壞人 / Evil |
| 領袖 | 隊長 |
| 出任務成員 | 隊員 / 隊伍 |
| 出任務 / 投票 | 提案 / 組隊（按鈕 label 統一叫「出任務」） |
| 投票進度 | 提案進度 |

身份揭示的描述走「白話、對玩家直接說話」風格，不帶英文原文（不寫「梅林（Merlin）」）。

## 遊戲流程

```
/avalon start
  → 前置檢查（語音、人數 5-10）
  → ephemeral 設定訊息（身份卡 + 擴充 + 開始按鈕）
  → [start_confirm] beginGame
      → 公頻 lobby embed（座位順序 + 👑 首任領袖 + 啟用的擴充）
      → 公頻 提案 prompt

提案階段
  → 領袖點「出任務」→ ephemeral StringSelect（僅列出當下語音內的本局玩家）
  → 確認 → 公頻投票 prompt

投票階段
  → 每人 ephemeral 回覆「已收到你的 X 票」；engine 防重複投票
  → 全員投完 → 公頻「投票結果」embed（明列誰贊成/反對）
  → 通過 → 任務執行；否決 → 下一位領袖；5 連否決 → 邪惡方勝

任務執行
  → 公頻發 embed（無按鈕）
  → bot 建立 private thread（`任務 N 出牌`），邀請出任務成員
  → thread 內放單一「出任務牌」按鈕 → 按下 ephemeral 顯示 Success/Fail（避免陣營暴露）
  → 全員出完 → archive thread → 公頻結果 embed（明列誰投 Success/Fail）

湖中女神階段（若啟用）
  → 第 2/3/4 任務結束後觸發（在 advanceLeader 之前）
  → 公頻 prompt + 使用按鈕（只有持有者按下有效）
  → 持有者 ephemeral StringSelect（排除自己與 history）
  → engine.useLadyOfTheLake → 持有者 ephemeral 看到陣營，公頻公告指示物移交
  → advanceLeader → 下一輪提案

刺殺階段
  → 正義方完成 3 任務 → 刺客按「指認梅林」
  → ephemeral UserSelect → 確認 → 命中邪惡方逆轉勝，否則正義方勝
```

## 擴充規則

**湖中女神**（`Extension.LADY_OF_THE_LAKE`）
- 最低 7 人局（`LADY_OF_THE_LAKE_MIN_PLAYERS`），不到會在 constructor 拋錯
- 首任持有者為首任領袖右手邊（`currentLeaderIndex + 1`）
- 觸發時機：第 2、3、4 任務**結算完**後，`resolveQuest` 把 phase 設為 `LADY_OF_THE_LAKE` 並暫不 `advanceLeader`
- `useLadyOfTheLake(holder, target)`：檢查 target 不在 history、不是自己 → 回傳陣營 → target 成為新持有者 → `advanceLeader` → 進 `TEAM_PROPOSAL`
- 結果只 ephemeral 給持有者；公頻只公告指示物移交

## 關鍵設計決定

- **身份揭示用 ephemeral**：所有「只該某人看到」的訊息（身分、選單、出任務牌選項、湖中女神結果）都走 `MessageFlags.Ephemeral`。
- **出任務用 private thread**：公頻按鈕無法 per-user 隱藏；若在 thread 直接放 Success/Fail，會因為「邪惡方有 Fail 按鈕」而暴露陣營 → thread 內只放單一「出任務牌」按鈕，按下後再 ephemeral 顯示 Success/Fail。
- **跨頻道 interaction**：thread 的 `interaction.channelId` 是 thread id 而非公頻 id。所以 `play` / `play_card` 的 customId 會帶 `gameChannelId` 作為 extra，以找回 `GameEngine` 與公頻。
- **領袖順序是一次隨機**：開局 Fisher-Yates 洗玩家座位並隨機選起始領袖，之後 `advanceLeader` 只做 `+1 mod length`。座位順序在大廳 embed 公開。
- **per-channel 狀態集中**：所有 bot 層的跨 handler 狀態都放在 `sessionState.ts` 的 Map，`/avalon end` 與 `pushEndGame` 透過 `clearAllSessionState(channelId)` 一次清掉。

## 擴充指引

**新增一個可選身份卡**：
1. `src/types.ts` 加 `RoleId` 值
2. `src/constants.ts` 加 `ROLE_DEFINITIONS` + `OPTIONAL_GOOD_ROLES` 或 `OPTIONAL_EVIL_ROLES`
3. `src/engine/roleReveal.ts` 補 switch case（若有夜晚資訊）
4. `bot/render/setup.ts` 的 `OPTIONAL_ROLE_CHOICES` 加一筆

**新增一個擴充規則**：
1. `src/types.ts` 加 `Extension` 值與新的 `GamePhase`（若需要獨立階段）
2. `src/engine/GameEngine.ts` 加對應狀態與 public method，於 `resolveQuest` / `resolveVote` 等分支處加入觸發條件
3. `bot/render/<extension>.ts` 新檔放 embed / components
4. `bot/interactions/<extension>.ts` 新檔放 handler（push / button / select）
5. `bot/interactions/index.ts` dispatcher 加 case；`bot/customIds.ts` 加 action
6. `bot/render/setup.ts` 的 `EXTENSION_CHOICES` 加一筆（含最低人數）

遵守「邏輯放 `src/`、Discord 放 `bot/`、UI 只進 `bot/render/`、互動只進 `bot/interactions/`」的邊界。

## Commit 與 Pull Request 規則

### Commit Message（Conventional Commits）

格式：`<type>(<scope>): <subject>`

- **type**：`feat` / `fix` / `refactor` / `docs` / `style` / `test` / `chore` / `perf` / `build` / `ci`
- **scope**（選填，本專案常用）：`engine` / `bot` / `render` / `interactions` / `store` / `setup` / `vote` / `quest` / `lady` / `assassin`
- **subject**：用祈使句、現在式，繁體中文，結尾不加句號，限 72 字內

範例：
```
feat(lady): 新增湖中女神階段 ephemeral select
fix(vote): 修正 5 連否決未觸發邪惡方勝利
refactor(engine): 將 resolveQuest 拆出 advanceLeader 子函式
docs(claude): 補上 commit 與 PR 規則
```

規則：
- 一個 commit 只做一件事；混改邏輯與格式請拆開。
- 修改 slash command schema 後另起一個 `chore(deploy): 註冊 slash commands` commit。
- 嚴禁把 `.env`、token、guild id 等敏感資訊寫進 commit；提交前先 `git status` 確認。

### Pull Request

- **目標分支**：`main`；功能分支命名 `feat/<scope>-<short-desc>` 或 `fix/<scope>-<short-desc>`。
- **標題**：與該 PR 的主 commit 同格式（Conventional Commits），限 70 字內。
- **PR 內文**必須包含：
  ```
  ## Summary
  - 改了什麼、為什麼改（1-3 點）

  ## 影響範圍
  - 受影響的階段 / 檔案 / 玩家可見字串

  ## Test plan
  - [ ] `npx tsc --noEmit` 通過
  - [ ] 若改 slash command schema：已重跑 `npx ts-node bot/deploy.ts`
  - [ ] 在測試伺服器跑過 `/avalon start` 完整流程（提案 → 投票 → 任務 → 結算）
  - [ ] 如涉及湖中女神 / 刺殺，補上對應路徑驗證
  ```
- **合併策略**：預設 squash merge，commit 訊息採用 PR 標題。
- **Push 規則**：嚴禁 `--force` 推 `main`；功能分支 rebase 後可用 `--force-with-lease`。
