/**
 * 多場對戰的簡易記憶體儲存
 *
 * Discord bot 以 channelId 為 key 建立一場 GameEngine；此層刻意保持簡單，
 * 不涉及持久化。若未來要存 DB，再包裝本介面即可。
 */

import { CreateGameOptions, GameEngine } from '../engine/GameEngine';

export class GameSessionStore {
  private readonly _sessions: Map<string, GameEngine> = new Map();

  public create(sessionKey: string, options: CreateGameOptions): GameEngine {
    if (this._sessions.has(sessionKey)) {
      throw new Error(`此位置（${sessionKey}）已有進行中的遊戲`);
    }
    const game = new GameEngine(options);
    this._sessions.set(sessionKey, game);
    return game;
  }

  public get(sessionKey: string): GameEngine | undefined {
    return this._sessions.get(sessionKey);
  }

  public require(sessionKey: string): GameEngine {
    const g = this._sessions.get(sessionKey);
    if (!g) throw new Error(`找不到遊戲：${sessionKey}`);
    return g;
  }

  public has(sessionKey: string): boolean {
    return this._sessions.has(sessionKey);
  }

  public delete(sessionKey: string): boolean {
    return this._sessions.delete(sessionKey);
  }

  public list(): string[] {
    return Array.from(this._sessions.keys());
  }

  public size(): number {
    return this._sessions.size;
  }
}
