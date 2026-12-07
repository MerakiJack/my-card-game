import { createGame } from '../engine/game';
import type { AiLevel } from '../engine/ai';
import type { GameConfig, GameState } from '../engine/types';
import { emptyStats } from '../meta/progress';
import type { BattleContext } from '../meta/save';
import { nav } from './router';
import { setSave } from './store';

export function startBattle(context: BattleContext, cfg: GameConfig | GameState, ai: AiLevel, title: string, note = '') {
  const state = 'sides' in cfg && 'phase' in cfg ? (cfg as GameState) : createGame(cfg as GameConfig);
  setSave((s) => ({ ...s, battle: { state, context, ai, title, note, stats: emptyStats() } }));
  nav('battle', { force: true });
}
