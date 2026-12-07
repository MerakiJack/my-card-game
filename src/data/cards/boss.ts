import { mk, on, dmg, heal, draw, buff, summon, seq, stun } from './mk';
const e = mk('emberkin', false), v = mk('verdant', false), t = mk('tideborn', false), h = mk('hollow', false), n = mk('neutral', false);
// Boss-only cards. They use only the shared effect DSL.
export const BOSS = [
  e.s('Crownshard of Flame', 3, 'E', 'burning-eye', dmg(2, 'allEnemies')),
  e.m('Ashen Honor Guard', 4, 4, 4, 'E', 'fire-shield', { kw: ['guard'], triggers: [on('lastBreath', dmg(2, 'enemyChampion'))] }),
  v.s('Crownshard of Bloom', 3, 'E', 'flower-emblem', seq(summon('sapling', 2), buff(1, 1, 'allFriendlyMinions'))),
  v.m('Heartwood Sentry', 5, 4, 7, 'E', 'tree-face', { kw: ['guard'] }),
  t.s('Crownshard of Tides', 3, 'E', 'crystal-eye', seq(stun('allEnemyMinions'), draw(1))),
  t.m('Inkbound Sentinel', 4, 3, 6, 'E', 'secret-book', { kw: ['guard'], triggers: [on('deploy', draw(1))] }),
  h.s('Crownshard of Hollows', 4, 'E', 'spectre', seq({ op: 'fillBoard', card: 'husk' }, dmg(2, 'enemyChampion'))),
  h.m('Court Mourner', 5, 4, 4, 'E', 'candle-skull', { kw: ['leech'], triggers: [on('lastBreath', summon('husk', 2))] }),
  n.s('The Shattered Crown', 5, 'E', 'crown-of-thorns', seq(dmg(3, 'allEnemies'), heal(3, 'ownChampion'))),
  n.m('Oathbreaker Knight', 5, 5, 5, 'E', 'dragon-shield', { kw: ['ward', 'guard'] }),
  n.m('Echo of the First Warden', 7, 6, 6, 'E', 'crowned-skull', { triggers: [on('deploy', buff(1, 1, 'otherFriendlyMinions'))] }),
];
