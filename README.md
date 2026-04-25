# Avalon Discord Bot

阿瓦隆（The Resistance: Avalon）桌遊的 Discord 版本。後端由純 TypeScript 遊戲引擎 + Discord bot 兩層組成，支援 5-10 人開局、完整官方規則、個別玩家私人介面。

---

## 功能特色

- **純邏輯後端**：遊戲引擎與 Discord 解耦，同步、無副作用、可單獨測試
- **私人介面**：利用 Discord ephemeral 訊息在同一個文字頻道內為每位玩家顯示不同內容（身分卡、組隊面板、出牌面板）
- **語音頻道自動抓人**：`/avalon start` 會把你所在語音頻道的所有成員拉進遊戲
- **完整規則覆蓋**：過半通過、平票否決、7+ 人第 4 任務需 2 Fail、5 連拒 Evil 勝、刺殺梅林逆轉勝
- **192 組規則測試**：全人數 × 全終局情境 × 全任務序列全部通過

---

## 檔案結構

```
Avalon/
├── src/                     # 遊戲核心邏輯（與 Discord 無關）
│   ├── types.ts             # 型別定義
│   ├── constants.ts         # 人數配置、任務人數、角色定義
│   ├── roles.ts             # 身分揭示（Merlin/Percival/Evil 互認）
│   ├── GameEngine.ts        # 主狀態機
│   ├── GameSessionStore.ts  # 多場遊戲管理
│   └── index.ts             # 公開 API
├── bot/                     # Discord bot 層
│   ├── index.ts             # client 登入、事件分派
│   ├── config.ts            # .env 讀取
│   ├── deploy.ts            # 註冊 slash commands
│   ├── commands.ts          # /avalon start / end / status
│   ├── interactions.ts      # 按鈕/Select 互動處理
│   ├── render.ts            # embed 與按鈕訊息
│   ├── store.ts             # 單例 GameSessionStore
│   └── customIds.ts         # customId 格式
├── examples/
│   ├── demo.ts                    # 單場 7 人局示範
│   └── player-count-tests.ts     # 全人數 × 全情境窮舉測試
├── AVALON_RULEBOOK.md       # 規則書原文
├── .env.example             # 環境變數範本
├── package.json
└── tsconfig.json
```

---

## 安裝

```bash
git clone <repo>
cd Avalon
npm install
```

---

## Discord Bot 設定

### 1. 申請 Bot

到 https://discord.com/developers/applications → **New Application** → 取名（例如 `Avalon`）。

### 2. 建立 Bot Token

左側進 **Bot** → **Reset Token** → 複製 Token（只會顯示一次）。

同頁往下找 **Privileged Gateway Intents** 打開：
- ✅ **Server Members Intent**
- ✅ **Message Content Intent**

### 3. 邀請 Bot 到伺服器

左側 **OAuth2 → URL Generator**：

- **Scopes**：`bot`、`applications.commands`
- **Bot Permissions**：`View Channels`、`Send Messages`、`Embed Links`、`Use Slash Commands`、`Manage Messages`、`Connect`

複製產生的 URL → 選伺服器 → 授權。

### 4. 取得三個 ID

| 變數 | 哪裡找 |
|---|---|
| `DISCORD_TOKEN` | Developer Portal → Bot → Reset Token |
| `DISCORD_CLIENT_ID` | Developer Portal → General Information → Application ID |
| `DISCORD_GUILD_ID` | Discord App 開啟「開發者模式」（設定 → 進階）後，右鍵伺服器圖示 → 複製伺服器 ID |

### 5. 建立 `.env`

```bash
cp .env.example .env
# 編輯 .env 填入上面三個值
```

---

## 啟動

```bash
# 1) 註冊 slash commands（第一次或指令改變時才要跑）
npm run bot:deploy

# 2) 啟動 bot
npm run bot:dev
```

登入成功會看到 `✓ 已登入：<bot 名稱>#0000`。

---

## 玩家操作流程

1. **全員進同一個語音頻道**（5-10 人）
2. 任一人在文字頻道輸入 `/avalon start`
   - 可加 `options:mordred,oberon` 選擇加入壞人
3. 每位玩家點公頻上的 **[查看我的身分]** → 收到 ephemeral（只有你看得到）
4. 照輪流的隊長：
   - 隊長點 **[組隊]** → ephemeral 彈出 User Select → 選人 → **[確認提案]**
   - 全員點 **[贊成] / [反對]** → 每人收到 ephemeral 回執「已收到你的票」
   - 通過後，隊員點 **[出任務牌]** → ephemeral 彈出按鈕（好人只有 Success；壞人有 Success+Fail）
5. 3 勝 → 刺客 **[指認梅林]**；3 敗 → 壞人直接勝；5 連拒 → 壞人勝

---

## Slash 指令

| 指令 | 說明 |
|---|---|
| `/avalon start [options]` | 以發起者所在語音頻道的成員開局 |
| `/avalon end` | 強制結束本頻道的遊戲 |
| `/avalon status` | 查看目前遊戲階段/戰績 |

`options` 是可選壞人的逗號分隔字串，支援 `mordred`、`oberon`。

---

## 角色配置

### 基底（每局必有）
- **梅林（Merlin）** — 看到大部分壞人
- **派西維爾（Percival）** — 看到梅林與莫甘娜兩位「候選梅林」
- **亞瑟忠臣（Loyal Servant）** — 一般好人，以 1 位為基底，剩餘好人位自動補齊
- **莫甘娜（Morgana）** — 對派西維爾顯示為候選梅林
- **刺客（Assassin）** — 3 敗後可刺殺梅林

### 可選壞人（開局參數自選）
- **莫德雷德（Mordred）** — 不被梅林看見
- **奧伯倫（Oberon）** — 不與其他壞人互認

### 各人數組成

| 人數 | Good | Evil | 自動組成 |
|---:|---:|---:|---|
| 5 | 3 | 2 | 梅林＋派西＋1 忠臣＋莫甘娜＋刺客 |
| 6 | 4 | 2 | 基底 + 1 忠臣 |
| 7 | 4 | 3 | 基底 + 1 忠臣 + 選填 1 壞人（多則 Minion） |
| 8 | 5 | 3 | 基底 + 2 忠臣 + 選填 1 壞人（多則 Minion） |
| 9 | 6 | 3 | 基底 + 3 忠臣 + 選填 1 壞人（多則 Minion） |
| 10 | 6 | 4 | 基底 + 3 忠臣 + 選填 2 壞人（多則 Minion） |

---

## 任務規則

| 任務 | 5 人 | 6 人 | 7 人 | 8 人 | 9 人 | 10 人 |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 2 | 2 | 2 | 3 | 3 | 3 |
| 2 | 3 | 3 | 3 | 4 | 4 | 4 |
| 3 | 2 | 4 | 3 | 4 | 4 | 4 |
| 4 | 2 | 3 | **4** | **5** | **5** | **5** |
| 5 | 3 | 4 | 4 | 5 | 5 | 5 |

> ⚠️ 7+ 人時，**第 4 任務需 2 張 Fail** 才算失敗（其他任務 1 張 Fail 即失敗）。

---

## 開發指令

```bash
npm run typecheck          # TypeScript 型別檢查
npm run build              # 編譯到 dist/
npm run demo               # 7 人局單場示範（純邏輯，不連 Discord）
npm run demo:counts        # 192 組全情境測試
npm run bot:deploy         # 註冊 slash commands
npm run bot:dev            # 啟動 bot
```

---

## 隱私機制說明

Discord 的 ephemeral 訊息讓同一個文字頻道裡「每位玩家看到不同內容」成為可能：

| 訊息類型 | 可見性 |
|---|---|
| 大廳公告、提案/投票/任務提示、終局結算 | 所有人（公開） |
| 身分卡、隊長組隊面板、隊員出牌面板、刺客指認面板 | 只有點按鈕那人看得到 |

私人面板關閉後就消失，其他玩家完全無從得知內容。

---

## 授權

MIT
