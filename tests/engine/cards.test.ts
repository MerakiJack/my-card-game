import { describe as group, it, expect } from 'vitest';
import { ALL_CARDS, COLLECTIBLE, getCard } from '../../src/data/cards';
import { SKILLS, CHAMPIONS, FACTIONS } from '../../src/data/champions';
import { STARTER_DECKS } from '../../src/data/starterDecks';
import { validateDeck } from '../../src/meta/decks';
import { describe, describeSkill } from '../../src/engine/describe';
import { legalActions, effAttack } from '../../src/engine/game';
import { buildScenario } from '../../src/engine/scenario';
import { act, play, checkInvariants } from '../helpers';
import { readFileSync, readdirSync } from 'node:fs';

const E = 2;
const rich = (card: string) => buildScenario(
  { hand: [card], faction: getCard(card).faction === 'neutral' ? 'emberkin' : (getCard(card).faction as any), health: 15, deck: ['spark', 'spark', 'spark', 'spark'],
    board: ['road-warden', { card: 'gutter-rat', health: 1 }, 'bone-rattler'] },
  { health: 20, deck: ['spark', 'spark'], board: ['hill-giant', { card: 'shield-novice', stun: 1 }, 'gutter-rat'] });

group('data lint', () => {
  it('has 96 unique collectible cards with the planned split', () => {
    expect(COLLECTIBLE).toHaveLength(96);
    expect(new Set(ALL_CARDS.map((c) => c.id)).size).toBe(ALL_CARDS.length);
    for (const f of FACTIONS) expect(COLLECTIBLE.filter((c) => c.faction === f)).toHaveLength(16);
    expect(COLLECTIBLE.filter((c) => c.faction === 'neutral')).toHaveLength(32);
    expect(new Set(COLLECTIBLE.map((c) => c.icon)).size).toBe(96);
  });
  it('every card has sane numbers and generated text', () => {
    for (const c of ALL_CARDS) {
      expect(c.cost).toBeGreaterThanOrEqual(0); expect(c.cost).toBeLessThanOrEqual(10);
      if (c.type === 'minion') { expect(c.health).toBeGreaterThan(0); expect(c.attack).toBeGreaterThanOrEqual(0); }
      else expect(describe(c).length).toBeGreaterThan(5);
      expect(describe(c)).not.toMatch(/undefined|NaN/);
      for (const m of JSON.stringify(c).matchAll(/"card":"([a-z-]+)"/g)) if (m[1] !== 'randomCollectible') getCard(m[1]);
    }
    for (const s of Object.values(SKILLS)) expect(describeSkill(s)).not.toMatch(/undefined/);
  });
  it('text generation matches the design wording for sample cards', () => {
    expect(describe(getCard('tinker-apprentice'))).toBe('Deploy: Deal 1 damage to any target.');
    expect(describe(getCard('vine-lasher'))).toBe('Guard. Deploy: Summon a 1/1 Sapling.');
    expect(describe(getCard('stampede'))).toBe('Summon three 2/2 Elk with Swift.');
    expect(describe(getCard('wither'))).toBe('Deal 3 damage to a minion. If it dies, summon a 1/1 Husk.');
    expect(describe(getCard('pyre-dancer'))).toBe('Whenever you cast a spell, deal 1 damage to the enemy champion.');
    expect(describe(getCard('mirror-knight'))).toBe('Ward, Guard');
  });
  it('starter decks are legal and follow the starter constraints', () => {
    for (const f of FACTIONS) {
      const d = STARTER_DECKS[f];
      expect(validateDeck(f, d)).toEqual([]);
      const cs = d.map(getCard);
      expect(cs.filter((c) => c.faction === f)).toHaveLength(12);
      expect(cs.every((c) => c.rarity === 'C' || c.rarity === 'R')).toBe(true);
      expect(cs.filter((c) => c.rarity === 'R').length).toBeLessThanOrEqual(2);
      expect(cs.filter((c) => c.cost <= 2).length).toBeGreaterThanOrEqual(8);
      expect(cs.filter((c) => c.cost >= 6).length).toBeLessThanOrEqual(4);
      expect(SKILLS[CHAMPIONS[f].skill]).toBeTruthy();
    }
  });
  it('engine and pack code never use Math.random or Date', () => {
    const files = [...readdirSync('src/engine').map((f) => 'src/engine/' + f), 'src/meta/packs.ts'];
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/Math\.random|\bDate\b/);
  });
});

group('every card can be played with every legal target', () => {
  for (const c of ALL_CARDS) {
    it(c.name, () => {
      const s = rich(c.id);
      const plays = legalActions(s).filter((a) => a.type === 'playCard');
      expect(plays.length).toBeGreaterThan(0);
      for (const a of plays) {
        let t = act(s, a); checkInvariants(t);
        // exercise end-of-turn, start-of-turn, spell and death triggers
        if (t.phase !== 'over') { t = act(t, { type: 'endTurn' }); checkInvariants(t); }
        if (t.phase !== 'over') { t = act(t, { type: 'endTurn' }); checkInvariants(t); }
        if (t.phase !== 'over') {
          t.sides[0].hand = ['spark', 'mass-grave']; t.sides[0].aether = 10;
          t = play(t, 'spark', E); checkInvariants(t);
          if (t.phase !== 'over') { t = play(t, 'mass-grave'); checkInvariants(t); }
        }
      }
    });
  }
});

group('card behaviour', () => {
  const sc = (hand: string[], pb: any[] = [], eb: any[] = [], extra: any = {}) =>
    buildScenario({ hand, board: pb, faction: getCard(hand[0]).faction === 'neutral' ? 'emberkin' : (getCard(hand[0]).faction as any), deck: ['spark', 'spark', 'spark'], ...extra }, { board: eb, deck: ['spark'] });
  const eid = (s: any, i = 0) => s.sides[1].board[i].id, pid = (s: any, i = 0) => s.sides[0].board[i].id;
  const cases: [string, () => void][] = [
    ['Courier Hawk draws', () => expect(play(sc(['courier-hawk']), 'courier-hawk').sides[0].hand).toEqual(['spark'])],
    ['Tinker Apprentice pings', () => expect(play(sc(['tinker-apprentice']), 'tinker-apprentice', E).sides[1].champion.health).toBe(24)],
    ['Bonfire Keeper heals at end of turn', () => {
      let s = sc(['bonfire-keeper'], [{ card: 'hill-giant', health: 3 }], [], { health: 10 });
      s = act(play(s, 'bonfire-keeper'), { type: 'endTurn' });
      expect(s.sides[0].champion.health).toBe(11); expect(s.sides[0].board[0].health).toBe(4);
    }],
    ['Market Alchemist heals champion', () => expect(play(sc(['market-alchemist'], [], [], { health: 10 }), 'market-alchemist').sides[0].champion.health).toBe(13)],
    ['Net Thrower stuns', () => { const s = sc(['net-thrower'], [], ['hill-giant']); expect(play(s, 'net-thrower', eid(s)).sides[1].board[0].stun).toBe(1); }],
    ['Grave Robber draws on death', () => {
      let s = sc(['spark'], ['grave-robber']); s = play(s, 'spark', pid(s)); expect(s.sides[0].hand).toEqual(['spark']);
    }],
    ['Pip adds two random collectible cards', () => {
      const s = play(sc(['pip-lucky-vagabond']), 'pip-lucky-vagabond');
      expect(s.sides[0].hand).toHaveLength(2); for (const c of s.sides[0].hand) expect(getCard(c).collectible).toBe(true);
    }],
    ['Bomb Juggler hits enemy minions only', () => {
      const s = play(sc(['bomb-juggler'], ['gutter-rat'], ['gutter-rat', 'road-warden']), 'bomb-juggler');
      expect(s.sides[1].board.map((m) => m.health)).toEqual([2]); expect(s.sides[0].board).toHaveLength(2);
    }],
    ['Battle Chanter buffs others', () => {
      const s = play(sc(['battle-chanter'], ['gutter-rat']), 'battle-chanter');
      expect([s.sides[0].board[0].attack, s.sides[0].board[0].health, s.sides[0].board[1].attack]).toEqual([3, 2, 3]);
    }],
    ['Warhorn Captain aura', () => { const s = play(sc(['warhorn-captain'], ['gutter-rat']), 'warhorn-captain'); expect(effAttack(s, s.sides[0].board[0], 0)).toBe(3); }],
    ['Royal Executioner needs 5+ Attack', () => {
      const s = sc(['royal-executioner'], [], ['hill-giant', 'gutter-rat']);
      const ts = legalActions(s).filter((a: any) => a.type === 'playCard').map((a: any) => a.target);
      expect(ts).toEqual([eid(s)]); expect(play(s, 'royal-executioner', eid(s)).sides[1].board.map((m) => m.card)).toEqual(['gutter-rat']);
    }],
    ['Wandering Oracle draws two', () => expect(play(sc(['wandering-oracle']), 'wandering-oracle').sides[0].hand).toHaveLength(2)],
    ['Old Brakka grows when surviving damage', () => {
      let s = sc(['spark'], ['old-brakka-the-unbroken']); s = play(s, 'spark', pid(s));
      expect([s.sides[0].board[0].attack, s.sides[0].board[0].health]).toEqual([8, 4]);
    }],
    ['Zephyr damages all other minions', () => {
      const s = play(sc(['zephyr-skyfaring-wyrm'], ['road-warden'], ['gutter-rat', 'hill-giant']), 'zephyr-skyfaring-wyrm');
      expect(s.sides[0].board.map((m) => m.health)).toEqual([1, 8]); expect(s.sides[1].board.map((m) => m.health)).toEqual([5]);
    }],
    ['Cinder Imp', () => expect(play(sc(['cinder-imp']), 'cinder-imp').sides[1].champion.health).toBe(24)],
    ['Kindle', () => { const s = sc(['kindle'], ['gutter-rat']); expect(play(s, 'kindle', pid(s)).sides[0].board[0].attack).toBe(4); }],
    ['Pyre Dancer pings per spell', () => { const s = sc(['spark'], ['pyre-dancer']); expect(play(s, 'spark', E).sides[1].champion.health).toBe(22); }],
    ['Magma Brute last breath', () => { let s = sc(['immolate'], ['magma-brute']); s = play(s, 'immolate', pid(s)); expect(s.sides[1].champion.health).toBe(23); }],
    ['Ignarok burns all enemies at end of turn', () => {
      const s = act(sc(['spark'], ['ignarok-the-last-flame'], ['gutter-rat', 'hill-giant']), { type: 'endTurn' });
      expect(s.sides[1].champion.health).toBe(23); expect(s.sides[1].board.map((m) => m.health)).toEqual([5]);
    }],
    ['Sunforge Titan', () => expect(play(sc(['sunforge-titan'], [], ['road-warden', 'hill-giant']), 'sunforge-titan').sides[1].board.map((m) => m.health)).toEqual([4])],
    ['Seedcaller summons a Sapling', () => expect(play(sc(['seedcaller']), 'seedcaller').sides[0].board.map((m) => m.card)).toEqual(['seedcaller', 'sapling'])],
    ['Snare damages and stuns', () => { const s = sc(['snare'], [], ['hill-giant']); const t = play(s, 'snare', eid(s)); expect([t.sides[1].board[0].health, t.sides[1].board[0].stun]).toEqual([5, 1]); }],
    ['Overgrow', () => expect(play(sc(['overgrow'], [], [], { aether: 5 }), 'overgrow').sides[0].maxAether).toBe(6)],
    ['Rejuvenate heals and draws', () => { const s = play(sc(['rejuvenate'], [], [], { health: 10 }), 'rejuvenate', 1); expect([s.sides[0].champion.health, s.sides[0].hand.length]).toEqual([16, 1]); }],
    ['Elder Stag buffs another', () => { const s = sc(['elder-stag'], ['gutter-rat']); expect(play(s, 'elder-stag', pid(s)).sides[0].board[0].attack).toBe(4); }],
    ['Bloomheart Dryad buffs a random other', () => { const s = act(sc(['spark'], ['bloomheart-dryad', 'gutter-rat']), { type: 'endTurn' }); expect(s.sides[0].board[1].attack).toBe(3); }],
    ['Stampede', () => expect(play(sc(['stampede']), 'stampede').sides[0].board.map((m) => m.card)).toEqual(['elk', 'elk', 'elk'])],
    ['Wild Rally', () => expect(play(sc(['wild-rally'], ['gutter-rat']), 'wild-rally').sides[0].board[0].health).toBe(3)],
    ['Yllaria', () => expect(play(sc(['yllaria-heart-of-the-grove']), 'yllaria-heart-of-the-grove').sides[0].board.map((m) => m.card)).toEqual(['yllaria-heart-of-the-grove', 'treant', 'treant'])],
    ['Brine Scholar grows per spell', () => { const s = sc(['foresight'], ['brine-scholar']); expect(play(s, 'foresight').sides[0].board[0].attack).toBe(2); }],
    ['Wave Caller bounces', () => { const s = sc(['wave-caller'], [], ['hill-giant']); const t = play(s, 'wave-caller', eid(s)); expect(t.sides[1].hand).toEqual(['hill-giant']); }],
    ['Riptide Elemental stuns all', () => expect(play(sc(['riptide-elemental'], [], ['gutter-rat', 'hill-giant']), 'riptide-elemental').sides[1].board.every((m) => m.stun > 0)).toBe(true)],
    ['Stormcaller Adept', () => { const s = sc(['foresight'], ['stormcaller-adept']); expect(play(s, 'foresight').sides[1].champion.health).toBe(24); }],
    ['Deluge damages and stuns', () => { const t = play(sc(['deluge'], [], ['road-warden', 'gutter-rat']), 'deluge'); expect(t.sides[1].board.map((m) => [m.health, m.stun])).toEqual([[1, 1]]); }],
    ['Nerissa draws and heals', () => { const s = act(sc(['spark'], ['nerissa-tidemother'], [], { health: 10 }), { type: 'endTurn' }); expect([s.sides[0].champion.health, s.sides[0].hand.length]).toEqual([12, 2]); }],
    ['Mind Tide', () => { const s = play(sc(['mind-tide'], [], [], { health: 10 }), 'mind-tide'); expect([s.sides[0].champion.health, s.sides[0].hand.length]).toEqual([14, 3]); }],
    ['Leviathan destroys stunned enemies only', () => expect(play(sc(['leviathan-of-the-deep'], [], [{ card: 'hill-giant', stun: 1 }, 'gutter-rat']), 'leviathan-of-the-deep').sides[1].board.map((m) => m.card)).toEqual(['gutter-rat'])],
    ['Wither summons a Husk only on a kill', () => {
      let s = sc(['wither'], [], ['road-warden']); expect(play(s, 'wither', eid(s)).sides[0].board.map((m) => m.card)).toEqual(['husk']);
      s = sc(['wither'], [], ['hill-giant']); expect(play(s, 'wither', eid(s)).sides[0].board).toHaveLength(0);
    }],
    ['Sepulcher Knight', () => { let s = sc(['immolate'], ['sepulcher-knight']); s = play(s, 'immolate', pid(s)); expect(s.sides[0].board.map((m) => m.card)).toEqual(['husk', 'husk']); }],
    ['Soul Broker grows only when it sacrifices', () => {
      let s = sc(['soul-broker'], ['husk']); s = play(s, 'soul-broker', pid(s));
      expect(s.sides[0].board.map((m) => [m.card, m.attack, m.health])).toEqual([['soul-broker', 6, 7]]);
      expect(play(sc(['soul-broker']), 'soul-broker').sides[0].board[0].attack).toBe(3);
    }],
    ['Siphon Life', () => { const s = play(sc(['siphon-life'], [], [], { health: 10 }), 'siphon-life', E); expect([s.sides[0].champion.health, s.sides[1].champion.health]).toEqual([13, 22]); }],
    ['Doom', () => { const s = sc(['doom'], [], ['hill-giant']); const t = play(s, 'doom', eid(s)); expect([t.sides[1].board.length, t.sides[0].champion.health]).toEqual([0, 22]); }],
    ['Bonelord fills the board', () => expect(play(sc(['bonelord'], ['gutter-rat']), 'bonelord').sides[0].board).toHaveLength(6)],
    ['Mortis returns once', () => {
      let s = sc(['mass-grave', 'mass-grave'], ['mortis-the-twice-dead'], [], { aether: 10 });
      s = play(s, 'mass-grave'); expect(s.sides[0].board.map((m) => m.card)).toEqual(['mortis-reborn']);
    }],
    ['Reaper of Echoes', () => { const s = sc(['reaper-of-echoes'], [], ['hill-giant']); expect(play(s, 'reaper-of-echoes', eid(s)).sides[1].board).toHaveLength(0); }],
    ['champion skills', () => {
      let s = buildScenario({ faction: 'verdant', board: ['gutter-rat'] }, {}); s = act(s, { type: 'skill', target: pid(s) });
      expect([s.sides[0].board[0].attack, s.sides[0].aether]).toEqual([3, 8]);
      expect(legalActions(s).some((a) => a.type === 'skill')).toBe(false);
      s = buildScenario({ faction: 'tideborn' }, { board: ['gutter-rat'] }); expect(act(s, { type: 'skill', target: eid(s) }).sides[1].board[0].stun).toBe(1);
      s = buildScenario({ skill: 'tithe' }, {}); expect(legalActions(s).some((a) => a.type === 'skill')).toBe(false);
      s = buildScenario({ skill: 'tithe', board: ['husk', 'hill-giant'] }, {}); s = act(s, { type: 'skill' });
      expect([s.sides[0].board.length, s.sides[1].champion.health]).toEqual([1, 22]);
      s = buildScenario({ skill: 'redact' }, { board: ['hill-giant', 'gutter-rat'] }); expect(act(s, { type: 'skill' }).sides[1].hand).toEqual(['gutter-rat']);
      s = buildScenario({ skill: 'regrowth', health: 10, board: ['husk'] }, {}); s = act(s, { type: 'skill' });
      expect([s.sides[0].champion.health, s.sides[0].board[0].attack]).toEqual([13, 2]);
    }],
  ];
  for (const [name, fn] of cases) it(name, fn);
});
