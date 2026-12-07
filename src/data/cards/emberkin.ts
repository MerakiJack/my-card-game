import { mk, on, dmg, buff, seq } from './mk';
const { m, s } = mk('emberkin');
export const EMBERKIN = [
  m('Cinder Imp', 1, 2, 1, 'C', 'imp', { triggers: [on('deploy', dmg(1, 'enemyChampion'))] }),
  m('Ash Runner', 1, 1, 1, 'C', 'run', { kw: ['blitz'] }),
  s('Spark', 1, 'C', 'flint-spark', dmg(2, 'target'), 'any'),
  s('Kindle', 1, 'C', 'torch', buff(2, 0, 'target'), 'friendlyMinion'),
  m('Flamewhip Adept', 2, 3, 2, 'C', 'whip'),
  m('Kiln Hound', 2, 2, 2, 'C', 'hound', { kw: ['swift'] }),
  s('Firebolt', 2, 'C', 'fire-dash', dmg(3, 'target'), 'any'),
  m('Pyre Dancer', 3, 2, 3, 'R', 'flame-spin', { triggers: [on('spellCast', dmg(1, 'enemyChampion'))] }),
  s('Scorch the Line', 3, 'R', 'fire-wave', dmg(2, 'allEnemyMinions')),
  m('Magma Brute', 4, 4, 3, 'C', 'lava', { triggers: [on('lastBreath', dmg(2, 'enemyChampion'))] }),
  s('Immolate', 4, 'R', 'burning-meteor', dmg(5, 'target'), 'any'),
  m('Furnace Golem', 5, 5, 5, 'R', 'metal-golem-head', { target: 'any', triggers: [on('deploy', dmg(2, 'target'))] }),
  m('Emberwing Drake', 6, 5, 4, 'E', 'dragon-head', { kw: ['blitz'] }),
  m('Ignarok, the Last Flame', 7, 6, 5, 'L', 'fire-breath', { triggers: [on('turnEnd', dmg(2, 'allEnemies'))] }),
  s('Inferno', 7, 'E', 'volcano', seq(dmg(4, 'allEnemyMinions'), dmg(2, 'enemyChampion'))),
  m('Sunforge Titan', 8, 7, 7, 'E', 'sun-priest', { triggers: [on('deploy', dmg(3, 'allEnemyMinions'))] }),
];
