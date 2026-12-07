import { describe, it, expect } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { simulate, starterSide, FACTIONS } from './simlib';
import { ENCOUNTERS, encounterConfig } from '../../src/data/campaign';

const out: Record<string, unknown> = {};
const save = () => { mkdirSync('tests/sim/out', { recursive: true }); writeFileSync('tests/sim/out/balance.json', JSON.stringify(out, null, 1)); };

describe('balance', () => {
  it('starter decks: every pairing 35–65%, first player 45–58% overall, games of 7–14 turns', () => {
    let first = 0, n = 0;
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const r = simulate((seed) => ({ seed, sides: [starterSide(FACTIONS[i]), starterSide(FACTIONS[j])] }), 200, ['normal', 'normal']);
      out[`${FACTIONS[i]} vs ${FACTIONS[j]}`] = r;
      expect(r.winRate, `${FACTIONS[i]} vs ${FACTIONS[j]}`).toBeGreaterThanOrEqual(0.35);
      expect(r.winRate, `${FACTIONS[i]} vs ${FACTIONS[j]}`).toBeLessThanOrEqual(0.65);
      expect(r.medianTurns).toBeGreaterThanOrEqual(7); expect(r.medianTurns).toBeLessThanOrEqual(14);
      first += r.firstWin; n++;
    }
    out.firstPlayerWinRate = first / n; save();
    expect(first / n).toBeGreaterThanOrEqual(0.45); expect(first / n).toBeLessThanOrEqual(0.58);
  });

  // Hard AI pilots each starter deck against every encounter. "Best" is the best of the four starter decks.
  const GAMES = Number(process.env.CAMPAIGN_GAMES ?? 12);
  it(`campaign is beatable with starter decks (${GAMES} games per deck per encounter)`, () => {
    const table: Record<string, number[]> = {};
    for (const enc of ENCOUNTERS) {
      const rs = FACTIONS.map((f) => simulate((seed) => encounterConfig(enc, starterSide(f), seed), GAMES, ['hard', enc.ai], 5000).winRate);
      table[`${enc.id} ${enc.name}`] = rs;
      const best = Math.max(...rs);
      if (enc.chapter === 1) expect(best, enc.name).toBeGreaterThanOrEqual(0.6);
      else if (enc.kind === 'finale') expect(best, enc.name).toBeGreaterThanOrEqual(0.08);
      else expect(best, enc.name).toBeGreaterThanOrEqual(0.25);
    }
    out.campaign = table; save();
  });
});
