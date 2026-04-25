/**
 * 全 bot 共享的遊戲 store（以 text channel ID 為 key，每個文字頻道最多一場）
 */

import { GameSessionStore } from '../src';

export const store = new GameSessionStore();
