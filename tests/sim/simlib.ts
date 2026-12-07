import { createGame } from '../../src/engine/game';
import { AiController, playGame, type AiLevel } from '../../src/engine/ai';
import { CHAMPIONS, FACTIONS, type PlayFaction } from '../../src/data/champions';
import { STARTER_DECKS } from '../../src/data/starterDecks';
import type { GameConfig, SideConfig } from '../../src/engine/types';

export const starterSide = (f: PlayFaction): SideConfig => ({ name: CHAMPIONS[f].name, faction: f, skill: CHAMPIONS[f].skill, deck: STARTER_DECKS[f] });

export interface SimResult { winRate: number; firstWin: number; medianTurns: number; games: number }
export function simulate(mk: (seed: number) => GameConfig, games: number, levels: [AiLevel, AiLevel], budget = 30): SimResult {
  let wins = 0, firstWins = 0; const turns: number[] = [];
  for (let g = 0; g < games; g++) {
    const s0 = createGame(mk(1000 + g * 7919));
    const r = playGame(s0, [new AiController(levels[0], budget), new AiController(levels[1], budget)]);
    if (r.state.winner === 0) wins++;
    if (r.state.winner === s0.first) firstWins++;
    turns.push(Math.ceil(r.state.turn / 2));
  }
  turns.sort((a, b) => a - b);
  return { winRate: wins / games, firstWin: firstWins / games, medianTurns: turns[Math.floor(games / 2)], games };
}
export { FACTIONS };
