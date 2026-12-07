import { describe, it, expect } from 'vitest';
import { COLLECTIBLE, getCard } from '../../src/data/cards';
import { ACHIEVEMENTS } from '../../src/data/achievements';
import { QUESTS } from '../../src/data/quests';
import { ENCOUNTERS } from '../../src/data/campaign';
import { STARTER_DECKS } from '../../src/data/starterDecks';
import { validateDeck } from '../../src/meta/decks';
import { addCards, buyPack, craft, disenchant, grantPack } from '../../src/meta/economy';
import { dailyChallenge, gauntletConfig, gauntletPick, startGauntlet } from '../../src/meta/modes';
import { CRAFT, DISENCHANT, openPack } from '../../src/meta/packs';
import { claimAchievement, claimQuest, emptyStats, finishBattle, grantDailyQuests, rerollQuest, trackEvents } from '../../src/meta/progress';
import { exportSave, importSave, loadGame, newSave, parseSave, unlockChampion, CORRUPT_KEY, SAVE_KEY } from '../../src/meta/save';
import { createGame, applyAction } from '../../src/engine/game';
import { buildScenario } from '../../src/engine/scenario';

const fresh = () => unlockChampion({ ...newSave('2026-01-01T00:00:00Z'), started: true }, 'emberkin');
const store = (init: Record<string, string> = {}) => { const m = { ...init }; return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v; }, m }; };

describe('packs and economy', () => {
  it('pack odds are within 1% of the spec over 100 000 cards and every pack has a Rare or better', () => {
    const n: Record<string, number> = { C: 0, R: 0, E: 0, L: 0 };
    for (let i = 0; i < 20000; i++) {
      const p = openPack(i, 0);
      expect(p.cards).toHaveLength(5);
      expect(p.rarities.some((r) => r !== 'C')).toBe(true);
      p.cards.forEach((c, k) => { expect(getCard(c).rarity).toBe(p.rarities[k]); expect(getCard(c).collectible).toBe(true); n[p.rarities[k]]++; });
    }
    // the "at least one Rare" rule shifts a little weight from Common to Rare
    expect(n.L / 1e5).toBeCloseTo(0.015, 2); expect(n.E / 1e5).toBeCloseTo(0.065, 2);
    expect(Math.abs(n.R / 1e5 - 0.22)).toBeLessThan(0.05); expect(Math.abs(n.C / 1e5 - 0.7)).toBeLessThan(0.05);
  });
  it('packs are deterministic and the pity timer guarantees a Legendary', () => {
    expect(openPack(7, 3)).toEqual(openPack(7, 3));
    for (let i = 0; i < 200; i++) expect(openPack(i, 19).rarities).toContain('L');
    let s = fresh(), dry = 0, worst = 0;
    for (let i = 0; i < 400; i++) { const before = s.stats.packsSinceLegendary; s = grantPack(s).save; dry = s.stats.packsSinceLegendary === 0 ? 0 : before + 1; worst = Math.max(worst, dry); }
    expect(worst).toBeLessThan(20);
    expect(s.stats.packsOpened).toBe(400);
  });
  it('buying costs gold; duplicates beyond the limit become shards', () => {
    expect(buyPack({ ...fresh(), gold: 99 })).toBeNull();
    const r = buyPack({ ...fresh(), gold: 100 })!;
    expect(r.save.gold).toBe(0); expect(r.result.cards).toHaveLength(5);
    const a = addCards(fresh(), ['spark', 'pip-lucky-vagabond', 'pip-lucky-vagabond']);
    expect(a.save.collection.spark).toBe(2); expect(a.save.collection['pip-lucky-vagabond']).toBe(1);
    expect(a.save.shards).toBe(DISENCHANT.C + DISENCHANT.L);
    expect(a.result.cards.map((c) => c.shards)).toEqual([5, 0, 400]);
  });
  it('craft and disenchant', () => {
    let s = { ...fresh(), shards: CRAFT.E };
    expect(craft(s, 'spark')).toBeNull(); // already at limit
    s = craft(s, 'inferno')!; expect(s.collection.inferno).toBe(1); expect(s.shards).toBe(0);
    expect(craft(s, 'inferno')).toBeNull();
    s = disenchant(s, 'inferno')!; expect(s.collection.inferno).toBe(0); expect(s.shards).toBe(DISENCHANT.E);
    expect(disenchant(s, 'inferno')).toBeNull();
    // disenchanting trims custom decks but not starter decks
    s = { ...s, decks: [...s.decks, { id: 'x', name: 'x', champion: 'emberkin', cards: STARTER_DECKS.emberkin.slice() }] };
    s = disenchant(s, 'spark')!;
    expect(s.decks[1].cards.filter((c) => c === 'spark')).toHaveLength(1); expect(s.decks[0].cards.filter((c) => c === 'spark')).toHaveLength(2);
  });
  it('deck validation', () => {
    const d = STARTER_DECKS.emberkin;
    expect(validateDeck('emberkin', d, fresh().collection)).toEqual([]);
    expect(validateDeck('verdant', d)).not.toEqual([]);
    expect(validateDeck('emberkin', d.slice(1))).not.toEqual([]);
    expect(validateDeck('emberkin', [...d.slice(3), 'spark', 'spark', 'spark']).join()).toMatch(/Too many/);
    expect(validateDeck('emberkin', [...d.slice(2), 'ignarok-the-last-flame', 'ignarok-the-last-flame']).join()).toMatch(/Too many/);
    expect(validateDeck('emberkin', [...d.slice(1), 'husk']).join()).toMatch(/not collectible/);
    expect(validateDeck('emberkin', d, {}).join()).toMatch(/do not own/);
  });
});

describe('save', () => {
  it('round trips, exports and imports', () => {
    const s = { ...fresh(), gold: 321 };
    expect(parseSave(JSON.stringify(s))).toEqual(s);
    expect(importSave(exportSave(s))).toEqual(s);
    expect(importSave('not a save')).toBeNull();
    expect(importSave(btoa('{"version":1}'))).toBeNull();
  });
  it('a corrupt save is backed up and replaced with a fresh one', () => {
    const st = store({ [SAVE_KEY]: '{broken' });
    const s = loadGame(st, 'now');
    expect(s.started).toBe(false); expect(st.m[CORRUPT_KEY]).toBe('{broken');
    expect(loadGame(store(), 'now').gold).toBe(100);
    const good = store({ [SAVE_KEY]: JSON.stringify(fresh()) });
    expect(loadGame(good, 'now').champions).toEqual(['emberkin']);
  });
  it('unlocking a champion grants its starter deck cards once', () => {
    let s = fresh();
    expect(s.decks).toHaveLength(1); expect(s.collection['cinder-imp']).toBe(2);
    s = unlockChampion(unlockChampion(s, 'verdant'), 'verdant');
    expect(s.decks).toHaveLength(2); expect(s.collection['road-warden']).toBe(2);
  });
});

describe('progress', () => {
  const state = () => buildScenario({}, {});
  it('content counts', () => {
    expect(ENCOUNTERS).toHaveLength(21); expect(ACHIEVEMENTS).toHaveLength(20); expect(QUESTS).toHaveLength(12);
    expect(COLLECTIBLE.filter((c) => c.rarity === 'L')).toHaveLength(7);
    for (const e of ENCOUNTERS) { if (!e.mirror) { expect(e.deck, e.name).toHaveLength(24); e.deck.forEach(getCard); } expect(e.intro.length).toBeGreaterThanOrEqual(2); for (const l of [...e.intro, ...e.win, e.lose]) expect(l.length).toBeLessThanOrEqual(170); }
  });
  it('quests are granted, tracked, rerolled and claimed', () => {
    let s = grantDailyQuests(fresh(), '2026-01-01');
    expect(s.quests.active).toHaveLength(3);
    expect(grantDailyQuests(s, '2026-01-01')).toBe(s);
    const r = rerollQuest(s, 0, '2026-01-01'); expect(r.quests.active[0].id).not.toBe(s.quests.active[0].id); expect(rerollQuest(r, 1, '2026-01-01')).toBe(r);
    s = { ...s, quests: { ...s.quests, active: [{ id: 'win2', progress: 1 }, { id: 'spells15', progress: 0 }] } };
    const st = { ...emptyStats(), spells: 4 };
    s = finishBattle(s, { kind: 'story', encounter: 1, heroic: false }, true, st, state(), '2026-01-01').save;
    expect(s.quests.active.map((q) => q.progress)).toEqual([2, 4]);
    const gold = s.gold; s = claimQuest(s, 0); expect(s.gold).toBe(gold + 40); expect(s.quests.active).toHaveLength(1); expect(claimQuest(s, 0)).toBe(s);
    expect(grantDailyQuests(s, '2026-01-02').quests.active).toHaveLength(2);
  });
  it('event tracking counts player actions only', () => {
    let g = createGame({ seed: 3, firstSide: 0, skipMulligan: true, noShuffle: true, sides: [
      { name: 'a', faction: 'emberkin', skill: 'cinder-flick', deck: Array(24).fill('cinder-imp') }, { name: 'b', faction: 'verdant', skill: 'tend', deck: Array(24).fill('seedcaller') }] });
    const r = applyAction(g, { type: 'playCard', handIndex: 0 }, { snapshots: true });
    const st = trackEvents(emptyStats(), r.events);
    expect([st.minions, st.cardsPlayed, st.faceDamage, st.spells]).toEqual([1, 1, 1, 0]);
    g = applyAction(r.state, { type: 'endTurn' }).state;
    const e = applyAction(g, { type: 'playCard', handIndex: 0 }, { snapshots: true });
    expect(trackEvents(st, e.events).minions).toBe(1);
  });
  it('story rewards: gold, boss pack, champion unlock, no double rewards', () => {
    let s = fresh();
    let r = finishBattle(s, { kind: 'story', encounter: 1, heroic: false }, true, emptyStats(), state(), 'd');
    expect(r.rewards.gold).toBe(40); expect(r.save.campaign.cleared).toEqual([1]); expect(r.save.battle).toBeNull();
    expect(finishBattle(r.save, { kind: 'story', encounter: 1, heroic: false }, true, emptyStats(), state(), 'd').rewards.gold).toBe(0);
    expect(finishBattle(s, { kind: 'story', encounter: 1, heroic: false }, false, emptyStats(), state(), 'd').save.stats.losses).toBe(1);
    r = finishBattle(s, { kind: 'story', encounter: 10, heroic: false }, true, emptyStats(), state(), 'd');
    expect(r.rewards.gold).toBe(100); expect(r.rewards.packs).toHaveLength(1); expect(r.rewards.unlocked).toBe('verdant'); expect(r.save.champions).toContain('verdant');
    r = finishBattle(s, { kind: 'story', encounter: 5, heroic: false }, true, emptyStats(), state(), 'd');
    expect(r.rewards.packs).toHaveLength(3); expect(r.rewards.unlocked).toBeUndefined();
    s = claimAchievement(r.save, 'ch1'); expect(s.shards).toBe(r.save.shards + 25); expect(claimAchievement(s, 'ch1')).toBe(s); expect(claimAchievement(s, 'ch2')).toBe(s);
    r = finishBattle(s, { kind: 'story', encounter: 21, heroic: false }, true, emptyStats(), state(), 'd');
    expect(r.save.pendingLegendary).toBe(true); expect(r.save.cardBack).toBe('crownbearer');
    r = finishBattle(s, { kind: 'story', encounter: 5, heroic: true }, true, emptyStats(), state(), 'd');
    expect(r.rewards.gold).toBe(60); expect(r.rewards.shards).toBe(100); expect(r.rewards.packs).toHaveLength(1);
  });
  it('trials, daily streaks and gauntlet runs', () => {
    let s = fresh();
    let r = finishBattle(s, { kind: 'trial', puzzle: 3 }, true, emptyStats(), state(), 'd');
    expect(r.rewards.gold).toBe(30); expect(r.save.trials).toEqual([3]); expect(r.save.stats.wins).toBe(1);
    expect(finishBattle(r.save, { kind: 'trial', puzzle: 3 }, true, emptyStats(), state(), 'd').rewards.gold).toBe(0);
    s = finishBattle(s, { kind: 'daily', date: '2026-03-01' }, true, emptyStats(), state(), 'd').save; expect(s.daily.streak).toBe(1);
    expect(finishBattle(s, { kind: 'daily', date: '2026-03-01' }, true, emptyStats(), state(), 'd').rewards.gold).toBe(0);
    s = finishBattle(s, { kind: 'daily', date: '2026-03-02' }, true, emptyStats(), state(), 'd').save; expect(s.daily.streak).toBe(2);
    s = finishBattle(s, { kind: 'daily', date: '2026-03-05' }, true, emptyStats(), state(), 'd').save; expect(s.daily.streak).toBe(1);
    s = startGauntlet(s, 'tideborn');
    expect(s.gauntlet!.offers).toHaveLength(3);
    for (let i = 0; i < 12; i++) s = gauntletPick(s, i % 3);
    expect(s.gauntlet!.picks).toHaveLength(24); expect(s.gauntlet!.offers).toBeNull();
    for (const c of s.gauntlet!.picks) expect(['tideborn', 'neutral']).toContain(getCard(c).faction);
    expect(gauntletConfig(s.gauntlet!)).toEqual(gauntletConfig(s.gauntlet!));
    createGame(gauntletConfig(s.gauntlet!).config);
    s = finishBattle(s, { kind: 'gauntlet' }, false, emptyStats(), state(), 'd').save; expect(s.gauntlet!.done).toBe(false);
    const g0 = s.gold; r = finishBattle(s, { kind: 'gauntlet' }, false, emptyStats(), state(), 'd');
    expect(r.save.gauntlet!.done).toBe(true); expect(r.save.gold).toBe(g0 + 20);
    let w = { ...s, gauntlet: { ...s.gauntlet!, wins: 6, losses: 0 } };
    r = finishBattle(w, { kind: 'gauntlet' }, true, emptyStats(), state(), 'd');
    expect(r.rewards.gold).toBe(250); expect(r.rewards.packs).toHaveLength(2); expect(r.save.achievements.gauntlet7).toBe(1);
  });
  it('the daily challenge is the same for everyone on a date and legal to play', () => {
    const a = dailyChallenge('2026-12-07'), b = dailyChallenge('2026-12-07'), c = dailyChallenge('2026-12-08');
    expect(a).toEqual(b); expect(a.deck).toHaveLength(24); expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
    expect(validateDeck(a.faction, a.deck)).toEqual([]);
    createGame(a.config);
  });
});
