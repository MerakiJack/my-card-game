import { mk, on, dmg, heal, draw, buff, summon, seq, stun } from './mk';
const { m, s } = mk('verdant');
export const VERDANT = [
  m('Seedcaller', 1, 1, 2, 'C', 'plant-seed', { triggers: [on('deploy', summon('sapling'))] }),
  s('Nurture', 1, 'C', 'seedling', buff(1, 2, 'target'), 'minion'),
  m('Moss Tender', 2, 2, 2, 'C', 'healing', { target: 'any', triggers: [on('deploy', heal(3, 'target'))] }),
  s('Snare', 2, 'C', 'thorny-vine', seq(dmg(2, 'target'), stun('target')), 'minion'),
  m('Thornback Boar', 3, 3, 4, 'C', 'boar'),
  m('Vine Lasher', 3, 2, 4, 'C', 'vine-whip', { kw: ['guard'], triggers: [on('deploy', summon('sapling'))] }),
  s('Overgrow', 3, 'R', 'tree-growth', { op: 'gainAether', amount: 1, kind: 'max' }),
  s('Rejuvenate', 3, 'C', 'stump-regrowth', seq(heal(6, 'target'), draw(1)), 'any'),
  m('Elder Stag', 4, 4, 4, 'R', 'stag-head', { target: 'otherFriendlyMinion', triggers: [on('deploy', buff(2, 2, 'target'))] }),
  m('Bloomheart Dryad', 4, 3, 4, 'R', 'lotus-flower', { triggers: [on('turnEnd', buff(1, 1, 'randomOtherFriendlyMinion'))] }),
  m('Canopy Stalker', 5, 5, 4, 'R', 'direwolf', { kw: ['veil'] }),
  s('Stampede', 5, 'E', 'deer-track', summon('elk', 3)),
  m('Ancient Treant', 6, 5, 8, 'R', 'deku-tree', { kw: ['guard'] }),
  s('Wild Rally', 6, 'E', 'leaf-swirl', buff(2, 2, 'allFriendlyMinions')),
  m('Yllaria, Heart of the Grove', 7, 5, 7, 'L', 'holy-oak', { triggers: [on('deploy', summon('treant', 2))] }),
  m('Worldroot Behemoth', 9, 9, 9, 'E', 'tree-roots', { kw: ['guard'], triggers: [on('deploy', heal(6, 'ownChampion'))] }),
];
