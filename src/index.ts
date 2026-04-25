/**
 * 公開 API 入口
 * Discord bot 或其他消費端只需從本檔匯入
 */

export * from './types';
export * from './constants';
export { computeRoleReveal } from './engine/roleReveal';
export {
  GameEngine,
  LADY_OF_THE_LAKE_MIN_PLAYERS,
  type CreateGameOptions,
  type PlayerInput,
} from './engine/GameEngine';
export { GameSessionStore } from './store/GameSessionStore';
