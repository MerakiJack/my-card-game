import { mk, on, dmg, heal, draw, buff, summon, seq, destroy } from './mk';
const { m, s } = mk('hollow');
export const HOLLOW = [
  m('Bone Rattler', 1, 1, 1, 'C', 'skeleton', { triggers: [on('lastBreath', summon('husk'))] }),
  m('Crypt Bat', 1, 1, 2, 'C', 'bat', { kw: ['leech'] }),
  s('Dark Bargain', 1, 'C', 'cloak-dagger', seq(destroy('target'), draw(2)), 'friendlyMinion'),
  m('Pallid Acolyte', 2, 2, 3, 'C', 'hooded-figure', { triggers: [on('friendlyDeath', buff(1, 1, 'self'))] }),
  s('Wither', 2, 'C', 'grave-flowers', seq(dmg(3, 'target'), { op: 'ifTargetDied', then: summon('husk') }), 'minion'),
  m('Corpse Collector', 3, 2, 4, 'R', 'coffin', { triggers: [on('friendlyDeath', dmg(1, 'enemyChampion'))] }),
  s('Raise the Fallen', 3, 'R', 'raise-zombie', summon('husk', 3)),
  m('Sepulcher Knight', 4, 4, 4, 'C', 'tombstone', { triggers: [on('lastBreath', summon('husk', 2))] }),
  m('Soul Broker', 4, 3, 4, 'R', 'two-coins', { target: 'otherFriendlyMinion', triggers: [on('deploy', seq(destroy('target'), { op: 'ifTargetDied', then: buff(3, 3, 'self') }))] }),
  s('Siphon Life', 4, 'C', 'marrow-drain', seq(dmg(3, 'target'), heal(3, 'ownChampion')), 'any'),
  s('Doom', 4, 'R', 'death-skull', seq(destroy('target'), dmg(3, 'ownChampion')), 'enemyMinion'),
  m('Dread Matron', 5, 4, 5, 'R', 'warlock-hood', { kw: ['leech', 'guard'] }),
  m('Bonelord', 6, 4, 4, 'E', 'raise-skeleton', { triggers: [on('deploy', { op: 'fillBoard', card: 'husk' })] }),
  m('Mortis, the Twice-Dead', 6, 6, 4, 'L', 'grim-reaper', { triggers: [on('lastBreath', summon('mortis-reborn'))] }),
  s('Mass Grave', 6, 'E', 'graveyard', destroy('allMinions')),
  m('Reaper of Echoes', 8, 6, 6, 'E', 'reaper-scythe', { target: 'enemyMinion', triggers: [on('deploy', destroy('target'))] }),
];
