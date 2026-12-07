import { describe, it, expect } from 'vitest';
import { applyAction, createGame, legalActions, findMinion, effAttack, cardCost } from '../../src/engine/game';
import { buildScenario } from '../../src/engine/scenario';
import { STARTER_DECKS } from '../../src/data/starterDecks';
import type { Action, GameState } from '../../src/engine/types';

const act = (s: GameState, a: Action) => applyAction(s, a).state;
const play = (s: GameState, card: string, target?: number) => act(s, { type: 'playCard', handIndex: s.sides[s.active].hand.indexOf(card), target });
const P = 1, E = 2;

describe('setup and turn structure', () => {
  const cfg = (seed: number) => ({
    seed, sides: [
      { name: 'A', faction: 'emberkin' as const, skill: 'cinder-flick', deck: STARTER_DECKS.emberkin },
      { name: 'B', faction: 'verdant' as const, skill: 'tend', deck: STARTER_DECKS.verdant },
    ] as [any, any],
  });
  it('deals 3/4 cards, gives the Spare Shard after mulligan, and starts turn 1', () => {
    let s = createGame({ ...cfg(5), firstSide: 0 });
    expect(s.phase).toBe('mulligan');
    expect(s.sides[0].hand.length).toBe(3); expect(s.sides[1].hand.length).toBe(4);
    s = act(s, { type: 'mulligan', replace: [0, 2] });
    expect(s.sides[0].hand.length).toBe(3); expect(s.sides[0].deck.length).toBe(21);
    s = act(s, { type: 'mulligan', replace: [] });
    expect(s.phase).toBe('play'); expect(s.active).toBe(0);
    expect(s.sides[1].hand).toContain('spare-shard');
    expect(s.sides[0].hand.length).toBe(4); expect(s.sides[0].aether).toBe(1);
  });
  it('rejects illegal actions', () => {
    const s = createGame({ ...cfg(5), firstSide: 0, skipMulligan: true });
    expect(() => act(s, { type: 'attack', attacker: 99, target: E })).toThrow();
    expect(() => act(s, { type: 'mulligan', replace: [] })).toThrow();
  });
  it('does not mutate its input and is deterministic', () => {
    const s = createGame({ ...cfg(9), skipMulligan: true });
    const before = JSON.stringify(s);
    const a = act(s, { type: 'endTurn' }), b = act(s, { type: 'endTurn' });
    expect(JSON.stringify(s)).toBe(before);
    expect(a).toEqual(b);
  });
  it('Spare Shard grants one temporary Aether', () => {
    let s = createGame({ ...cfg(5), firstSide: 0, skipMulligan: true });
    s = act(s, { type: 'endTurn' });
    expect(s.sides[1].aether).toBe(1);
    s = play(s, 'spare-shard');
    expect(s.sides[1].aether).toBe(2); expect(s.sides[1].maxAether).toBe(1);
  });
});

describe('limits', () => {
  it('fatigue increases each draw from an empty deck', () => {
    let s = buildScenario({}, {});
    s = act(s, { type: 'endTurn' }); expect(s.sides[1].champion.health).toBe(24);
    s = act(s, { type: 'endTurn' }); expect(s.sides[0].champion.health).toBe(24);
    s = act(s, { type: 'endTurn' }); expect(s.sides[1].champion.health).toBe(22);
  });
  it('burns cards drawn into a full hand', () => {
    let s = buildScenario({ hand: Array(9).fill('spark'), deck: ['firebolt', 'spark'] }, { deck: ['spark'] });
    s = act(s, { type: 'endTurn' }); s = act(s, { type: 'endTurn' });
    expect(s.sides[0].hand.length).toBe(9); expect(s.sides[0].deck).toEqual(['spark']);
  });
  it('cannot play a minion onto a full board; summons past six fizzle', () => {
    let s = buildScenario({ hand: ['road-warden', 'raise-the-fallen'], board: Array(5).fill('husk'), faction: 'hollow' }, {});
    s = play(s, 'raise-the-fallen');
    expect(s.sides[0].board.length).toBe(6);
    expect(legalActions(s).some((a) => a.type === 'playCard')).toBe(false);
    expect(legalActions(s).some((a) => a.type === 'skill')).toBe(true);
    s = act(s, { type: 'skill' });
    expect(s.sides[0].board.length).toBe(6);
  });
  it('Aether caps at 10', () => {
    let s = buildScenario({ aether: 10, hand: ['overgrow'], faction: 'verdant' }, {});
    s = play(s, 'overgrow');
    expect(s.sides[0].maxAether).toBe(10);
  });
});

describe('combat and keywords', () => {
  it('simultaneous combat damage; champions deal none', () => {
    let s = buildScenario({ board: ['road-warden'] }, { board: ['pit-fighter'] });
    const a = s.sides[0].board[0].id, d = s.sides[1].board[0].id;
    s = act(s, { type: 'attack', attacker: a, target: d });
    expect(s.sides[0].board).toHaveLength(0);
    expect(s.sides[1].board[0].health).toBe(1);
    let t = buildScenario({ board: ['road-warden'] }, {});
    t = act(t, { type: 'attack', attacker: t.sides[0].board[0].id, target: E });
    expect(t.sides[1].champion.health).toBe(23); expect(t.sides[0].board[0].health).toBe(3);
    expect(legalActions(t).some((x) => x.type === 'attack')).toBe(false);
  });
  it('Guard must be attacked first; a Veiled Guard does not protect', () => {
    const s = buildScenario({ board: ['road-warden'] }, { board: ['shield-novice', 'gutter-rat'] });
    const targets = legalActions(s).filter((a) => a.type === 'attack').map((a: any) => a.target);
    expect(targets).toEqual([s.sides[1].board[0].id]);
    const v = buildScenario({ board: ['road-warden'] }, { board: [{ card: 'shield-novice', keywords: ['guard', 'veil'] }, 'gutter-rat'] });
    const t2 = legalActions(v).filter((a) => a.type === 'attack').map((a: any) => a.target);
    expect(t2).toEqual([E, v.sides[1].board[1].id]);
  });
  it('summoning sickness, Swift and Blitz', () => {
    const mk = (card: string) => buildScenario({ board: [{ card, fresh: true }] }, { board: ['gutter-rat'] });
    const tg = (s: GameState) => legalActions(s).filter((a) => a.type === 'attack').map((a: any) => a.target);
    expect(tg(mk('road-warden'))).toEqual([]);
    const sw = mk('pit-fighter'); expect(tg(sw)).toEqual([sw.sides[1].board[0].id]);
    const bl = mk('storm-rider'); expect(tg(bl)).toEqual([E, bl.sides[1].board[0].id]);
  });
  it('Ward absorbs the first hit and blocks Venom', () => {
    let s = buildScenario({ board: ['dune-scorpion'] }, { board: ['mirror-knight'] });
    s = act(s, { type: 'attack', attacker: s.sides[0].board[0].id, target: s.sides[1].board[0].id });
    expect(s.sides[1].board[0].health).toBe(4); expect(s.sides[1].board[0].keywords).not.toContain('ward');
    expect(s.sides[0].board).toHaveLength(0);
  });
  it('Venom destroys what it damages, on attack and defence', () => {
    let s = buildScenario({ board: ['dune-scorpion'] }, { board: ['hill-giant'] });
    s = act(s, { type: 'attack', attacker: s.sides[0].board[0].id, target: s.sides[1].board[0].id });
    expect(s.sides[1].board).toHaveLength(0); expect(s.sides[0].board).toHaveLength(0);
  });
  it('Leech heals the owner, capped at max health', () => {
    let s = buildScenario({ health: 20, board: ['dread-matron'], faction: 'hollow' }, {});
    s = act(s, { type: 'attack', attacker: s.sides[0].board[0].id, target: E });
    expect(s.sides[0].champion.health).toBe(24);
  });
  it('Veil blocks targeting but not area damage, and is lost on attack', () => {
    let s = buildScenario({ hand: ['spark', 'scorch-the-line'], board: ['road-warden'] }, { board: ['alley-stalker'] });
    const v = s.sides[1].board[0].id;
    expect(legalActions(s).some((a: any) => a.target === v)).toBe(false);
    s = play(s, 'scorch-the-line');
    expect(s.sides[1].board).toHaveLength(0);
    let t = buildScenario({ board: ['alley-stalker'] }, {});
    t = act(t, { type: 'attack', attacker: t.sides[0].board[0].id, target: E });
    expect(t.sides[0].board[0].keywords).not.toContain('veil');
  });
  it('Fury attacks twice', () => {
    let s = buildScenario({ board: ['twinblade-duelist'] }, {});
    const id = s.sides[0].board[0].id;
    s = act(s, { type: 'attack', attacker: id, target: E }); s = act(s, { type: 'attack', attacker: id, target: E });
    expect(s.sides[1].champion.health).toBe(19);
    expect(legalActions(s).some((a) => a.type === 'attack')).toBe(false);
  });
  it('Stun from the opponent lasts through the owner\'s next turn only', () => {
    let s = buildScenario({ hand: ['chill-touch'], faction: 'tideborn' }, { board: ['hill-giant'] });
    s = play(s, 'chill-touch', s.sides[1].board[0].id);
    s = act(s, { type: 'endTurn' });
    expect(legalActions(s).some((a) => a.type === 'attack')).toBe(false);
    s = act(s, { type: 'endTurn' }); s = act(s, { type: 'endTurn' });
    expect(legalActions(s).some((a) => a.type === 'attack')).toBe(true);
  });
});

describe('resolution order', () => {
  it('Last Breath chains resolve through the queue', () => {
    let s = buildScenario({ hand: ['scorch-the-line'] }, { board: ['bone-rattler', 'clockwork-hatchling', 'magma-brute'] });
    s = play(s, 'scorch-the-line');
    expect(s.sides[1].board.map((m) => m.card)).toEqual(['magma-brute', 'husk', 'cog']);
    s = buildScenario({ hand: ['inferno'] }, { board: ['magma-brute'] });
    s = play(s, 'inferno');
    expect(s.sides[0].champion.health).toBe(23); expect(s.sides[1].champion.health).toBe(23);
  });
  it('friendlyDeath triggers fire once per death, not for minions dying together', () => {
    let s = buildScenario({ hand: ['mass-grave'], faction: 'hollow', board: ['corpse-collector', 'husk', 'husk'] }, {});
    s = play(s, 'mass-grave');
    expect(s.sides[1].champion.health).toBe(25);
    s = buildScenario({ hand: ['dark-bargain'], faction: 'hollow', board: ['corpse-collector', 'pallid-acolyte', 'husk'], deck: ['spark', 'spark'] }, {});
    s = play(s, 'dark-bargain', s.sides[0].board[2].id);
    expect(s.sides[1].champion.health).toBe(24);
    expect(s.sides[0].board[1].attack).toBe(3); expect(s.sides[0].hand).toHaveLength(2);
  });
  it('auras are derived: they vanish when the source dies', () => {
    let s = buildScenario({ board: ['warhorn-captain', 'road-warden'], faction: 'tideborn', hand: ['drown'] }, {});
    expect(effAttack(s, s.sides[0].board[1], 0)).toBe(3);
    expect(effAttack(s, s.sides[0].board[0], 0)).toBe(4);
    s = play(s, 'drown', s.sides[0].board[0].id);
    expect(effAttack(s, s.sides[0].board[0], 0)).toBe(2);
  });
  it('cost aura reduces spells only, never below zero', () => {
    const s = buildScenario({ board: ['mistweaver', 'mistweaver'], faction: 'tideborn' }, {});
    expect(cardCost(s, 0, 'chill-touch')).toBe(0); expect(cardCost(s, 0, 'drown')).toBe(3); expect(cardCost(s, 0, 'road-warden')).toBe(2);
  });
  it('both champions dying is a loss for the player', () => {
    let s = buildScenario({ health: 2, board: ['ignarok-the-last-flame'] }, { health: 2 }, { rules: { } });
    s.sides[1].champion.passives = [{ on: 'anyTurnEnd', do: { op: 'damage', amount: 5, to: 'enemyChampion' } }];
    s = act(s, { type: 'endTurn' });
    expect(s.phase).toBe('over'); expect(s.winner).toBe(1);
  });
  it('a deploy with no valid target still plays; a targeted spell does not', () => {
    const s = buildScenario({ hand: ['net-thrower', 'kindle'] }, {});
    const plays = legalActions(s).filter((a) => a.type === 'playCard');
    expect(plays).toHaveLength(1);
    expect(play(s, 'net-thrower').sides[0].board).toHaveLength(1);
  });
  it('bounce returns a fresh copy; a full hand destroys it without Last Breath', () => {
    let s = buildScenario({ hand: ['undertow'], faction: 'tideborn' }, { board: [{ card: 'bone-rattler', attack: 5, health: 5 }] });
    s = play(s, 'undertow', s.sides[1].board[0].id);
    expect(s.sides[1].hand).toEqual(['bone-rattler']); expect(s.sides[1].board).toHaveLength(0);
    s = buildScenario({ hand: ['undertow'], faction: 'tideborn' }, { board: ['bone-rattler'], hand: Array(9).fill('spark') });
    s = play(s, 'undertow', s.sides[1].board[0].id);
    expect(s.sides[1].hand).toHaveLength(9); expect(s.sides[1].board).toHaveLength(0);
  });
  it('extra lives revive the champion and heal the opponent', () => {
    let s = buildScenario({ health: 10, hand: ['immolate'] }, { health: 3 });
    s.sides[1].champion.lives = [{ health: 25, skill: 'redact', healOpponent: 8 }];
    s = play(s, 'immolate', E);
    expect(s.phase).toBe('play'); expect(s.sides[1].champion.health).toBe(25);
    expect(s.sides[1].champion.skill).toBe('redact'); expect(s.sides[0].champion.health).toBe(18);
  });
  it('enter buffs and champion passives from encounter rules apply', () => {
    let s = buildScenario({ hand: ['spark'] }, { hand: ['road-warden'], deck: ['spark', 'spark'] },
      { rules: { enterBuff: [null, { health: 1, extra: [{ on: 'lastBreath', do: { op: 'summon', card: 'husk' } }] }] } });
    s.sides[1].champion.passives = [{ on: 'turnStart', do: { op: 'summon', card: 'sapling' } }];
    s = act(s, { type: 'endTurn' });
    expect(s.sides[1].board.map((m) => [m.card, m.health])).toEqual([['sapling', 2]]);
    s = play(s, 'road-warden'); expect(s.sides[1].board[1].health).toBe(4);
    s = act(s, { type: 'endTurn' });
    s = play(s, 'spark', s.sides[1].board[0].id);
    expect(s.sides[1].board.map((m) => m.card)).toEqual(['road-warden', 'husk']);
  });
  it('state survives a JSON round trip mid-game', () => {
    let s = buildScenario({ hand: ['pip-lucky-vagabond'], deck: ['spark'] }, { deck: ['spark'] }, { seed: 77 });
    const r = JSON.parse(JSON.stringify(s));
    expect(play(r, 'pip-lucky-vagabond')).toEqual(play(s, 'pip-lucky-vagabond'));
    expect(findMinion(s, 999)).toBeNull();
    void P;
  });
});
