import { getCard } from '../data/cards';
import { ACHIEVEMENTS } from '../data/achievements';
import { QUESTS, questDef, type Stat } from '../data/quests';
import { ENCOUNTERS, chapterEncounters, encounter } from '../data/campaign';
import { Rng, hashString } from '../engine/rng';
import type { GameEvent, GameState } from '../engine/types';
import { grantPack, type PackResult } from './economy';
import { unlockChampion, type BattleContext, type SaveData } from './save';

export type BattleStats = Record<Stat, number> & { fullBoard: boolean };
export const emptyStats = (): BattleStats => ({ wins: 0, spells: 0, minions: 0, faceDamage: 0, kills: 0, skills: 0, storyWins: 0, challengeWins: 0, cardsPlayed: 0, packs: 0, healing: 0, bigMinions: 0, fullBoard: false });

/** Folds battle events into counters. The engine knows nothing about quests. */
export function trackEvents(st: BattleStats, events: GameEvent[]): BattleStats {
  const o = { ...st };
  for (const e of events) {
    if (e.t === 'play' && e.side === 0) {
      const c = getCard(e.card);
      if (c.id === 'spare-shard') continue;
      o.cardsPlayed++;
      if (c.type === 'spell') o.spells++; else { o.minions++; if (c.cost >= 5) o.bigMinions++; }
    } else if (e.t === 'skill' && e.side === 0) o.skills++;
    else if (e.t === 'damage' && e.id === 2) o.faceDamage += e.amount;
    else if (e.t === 'heal' && e.id === 1) o.healing += e.amount;
    else if (e.t === 'death' && e.side === 1) o.kills++;
    else if (e.t === 'snap' && e.state.sides[0].board.length >= 6) o.fullBoard = true;
  }
  return o;
}

export function grantDailyQuests(s: SaveData, today: string): SaveData {
  if (s.quests.lastGranted === today) return s;
  const active = s.quests.active.slice();
  const rng = new Rng(hashString(today + s.createdAt));
  const want = s.quests.lastGranted === '' ? 3 : 1;
  for (let i = 0; i < want && active.length < 3; i++) {
    const pool = QUESTS.filter((q) => !active.some((a) => a.id === q.id));
    active.push({ id: rng.pick(pool).id, progress: 0 });
  }
  return { ...s, quests: { ...s.quests, active, lastGranted: today } };
}
export function rerollQuest(s: SaveData, index: number, today: string): SaveData {
  if (s.quests.rerolledOn === today || !s.quests.active[index]) return s;
  const rng = new Rng(hashString(today + 'reroll' + s.rngCounter + index));
  const pool = QUESTS.filter((q) => !s.quests.active.some((a) => a.id === q.id));
  const active = s.quests.active.slice();
  active[index] = { id: rng.pick(pool).id, progress: 0 };
  return { ...s, quests: { ...s.quests, active, rerolledOn: today } };
}
export function claimQuest(s: SaveData, index: number): SaveData {
  const q = s.quests.active[index];
  if (!q || q.progress < questDef(q.id).goal) return s;
  return { ...s, gold: s.gold + questDef(q.id).gold, quests: { ...s.quests, active: s.quests.active.filter((_, i) => i !== index) } };
}
export function claimAchievement(s: SaveData, id: string): SaveData {
  const def = ACHIEVEMENTS.find((a) => a.id === id);
  if (!def || s.achievementsClaimed.includes(id) || (s.achievements[id] ?? 0) < def.goal) return s;
  return { ...s, shards: s.shards + def.shards, achievementsClaimed: [...s.achievementsClaimed, id] };
}

export interface Rewards { gold: number; shards: number; packs: PackResult[]; lines: string[]; unlocked?: string; chooseLegendary?: boolean }
export const GAUNTLET_REWARDS: { gold: number; packs: number }[] = [
  { gold: 20, packs: 0 }, { gold: 40, packs: 0 }, { gold: 60, packs: 0 }, { gold: 90, packs: 0 },
  { gold: 120, packs: 0 }, { gold: 150, packs: 1 }, { gold: 200, packs: 1 }, { gold: 250, packs: 2 },
];

function givePacks(s: SaveData, n: number, r: Rewards): SaveData {
  for (let i = 0; i < n; i++) { const g = grantPack(s); s = g.save; r.packs.push(g.result); }
  return s;
}
const bump = (s: SaveData, id: string, v = 1): SaveData => ({ ...s, achievements: { ...s.achievements, [id]: Math.max(s.achievements[id] ?? 0, v) } });

/** Applies the outcome of a finished battle: quests, achievements and mode rewards. Pure. */
export function finishBattle(s0: SaveData, ctx: BattleContext, won: boolean, st: BattleStats, final: GameState, today: string): { save: SaveData; rewards: Rewards } {
  const r: Rewards = { gold: 0, shards: 0, packs: [], lines: [] };
  let s: SaveData = { ...s0, battle: null, stats: { ...s0.stats, wins: s0.stats.wins + (won ? 1 : 0), losses: s0.stats.losses + (won ? 0 : 1) } };
  const stats: BattleStats = { ...st, wins: won ? 1 : 0, storyWins: won && ctx.kind === 'story' ? 1 : 0, challengeWins: won && ctx.kind !== 'story' ? 1 : 0 };
  if (ctx.kind !== 'trial' || won) {
    s = { ...s, quests: { ...s.quests, active: s.quests.active.map((q) => ({ ...q, progress: Math.min(questDef(q.id).goal, q.progress + (stats[questDef(q.id).stat] ?? 0)) })) } };
  }
  if (st.fullBoard) s = bump(s, 'fullBoard');
  if (won && ctx.kind !== 'trial') {
    s = bump(s, 'wins50', s.stats.wins);
    if (final.sides[0].champion.health === 1) s = bump(s, 'oneHealth');
    if (Math.ceil(final.turn / 2) <= 6) s = bump(s, 'fastWin');
    if (final.sides[1].fatigue > 0) s = bump(s, 'fatigue');
  }
  if (ctx.kind === 'story' && won) {
    const enc = encounter(ctx.encounter);
    const list = ctx.heroic ? s.campaign.heroicCleared : s.campaign.cleared;
    if (!list.includes(enc.id)) {
      const boss = enc.kind === 'boss' || enc.kind === 'finale';
      if (ctx.heroic) {
        s = { ...s, campaign: { ...s.campaign, heroicCleared: [...list, enc.id] } };
        r.gold += 60;
        if (boss) { s = givePacks(s, 1, r); r.shards += 100; }
        if (chapterEncounters(enc.chapter).every((e) => s.campaign.heroicCleared.includes(e.id)) && enc.chapter <= 4) s = bump(s, 'heroic' + enc.chapter);
      } else {
        s = { ...s, campaign: { ...s.campaign, cleared: [...list, enc.id] } };
        r.gold += boss ? 100 : 40;
        if (boss) s = givePacks(s, 1, r);
        if (enc.kind === 'boss') {
          s = bump(s, 'ch' + enc.chapter);
          if (s.champions.includes(enc.faction)) { s = givePacks(s, 2, r); r.lines.push('Champion already owned — 2 bonus packs instead.'); }
          else { s = unlockChampion(s, enc.faction); r.unlocked = enc.faction; }
        }
        if (enc.kind === 'finale') { s = bump(s, 'finale'); s = { ...s, cardBack: 'crownbearer', pendingLegendary: true }; r.chooseLegendary = true; r.lines.push('Unlocked the Crownbearer card back.'); }
      }
    } else r.lines.push('Already cleared — no first-clear reward.');
  }
  if (ctx.kind === 'trial' && won && !s.trials.includes(ctx.puzzle)) {
    s = { ...s, trials: [...s.trials, ctx.puzzle] };
    r.gold += 30;
    s = bump(s, 'trials', s.trials.length);
    if (s.trials.length === 12) { s = givePacks(s, 1, r); r.lines.push('All Trials solved!'); }
  }
  if (ctx.kind === 'daily' && won && s.daily.lastWin !== ctx.date) {
    const y = new Date(new Date(ctx.date + 'T12:00:00Z').getTime() - 86400000).toISOString().slice(0, 10);
    const streak = s.daily.lastWin === y ? s.daily.streak + 1 : 1;
    s = { ...s, daily: { lastWin: ctx.date, streak } };
    s = bump(s, 'daily7', streak);
    r.gold += 50; r.lines.push(`Daily streak: ${streak}`);
  }
  if (ctx.kind === 'gauntlet' && s.gauntlet) {
    const g = { ...s.gauntlet, wins: s.gauntlet.wins + (won ? 1 : 0), losses: s.gauntlet.losses + (won ? 0 : 1) };
    if (g.wins >= 7 || g.losses >= 2) {
      g.done = true;
      const rw = GAUNTLET_REWARDS[g.wins];
      r.gold += rw.gold; s = givePacks(s, rw.packs, r);
      r.lines.push(`Gauntlet run finished with ${g.wins} win${g.wins === 1 ? '' : 's'}.`);
      if (g.wins >= 7) s = bump(s, 'gauntlet7');
    } else r.lines.push(`Gauntlet: ${g.wins} wins, ${g.losses} loss${g.losses === 1 ? '' : 'es'}.`);
    s = { ...s, gauntlet: g };
  }
  s = { ...s, gold: s.gold + r.gold, shards: s.shards + r.shards };
  void today; void ENCOUNTERS;
  return { save: s, rewards: r };
}

export const isUnlocked = (s: SaveData, encId: number) => encId === 1 || s.campaign.cleared.includes(encId - 1);
export const heroicUnlocked = (s: SaveData, chapter: number) => {
  const boss = chapterEncounters(chapter).find((e) => e.kind === 'boss' || e.kind === 'finale');
  return !!boss && s.campaign.cleared.includes(boss.id);
};
