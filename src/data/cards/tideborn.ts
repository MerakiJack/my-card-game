import { mk, on, dmg, heal, draw, buff, seq, stun, destroy, bounce } from './mk';
const { m, s } = mk('tideborn');
export const TIDEBORN = [
  s('Chill Touch', 1, 'C', 'snowflake-1', seq(dmg(1, 'target'), stun('target')), 'minion'),
  m('Frostscale Minnow', 2, 2, 2, 'C', 'fish-scales', { target: 'enemyMinion', triggers: [on('deploy', stun('target'))] }),
  m('Brine Scholar', 2, 1, 3, 'C', 'open-book', { triggers: [on('spellCast', buff(1, 0, 'self'))] }),
  s('Undertow', 2, 'R', 'big-wave', bounce('target'), 'minion'),
  m('Shell Guardian', 3, 1, 6, 'C', 'nautilus-shell', { kw: ['guard'] }),
  m('Wave Caller', 3, 2, 3, 'R', 'wave-crest', { target: 'enemyMinion', triggers: [on('deploy', bounce('target'))] }),
  s('Foresight', 3, 'C', 'all-seeing-eye', draw(2)),
  m('Mistweaver', 4, 3, 4, 'R', 'fog', { costAura: { spells: -1 } }),
  m('Riptide Elemental', 5, 4, 5, 'R', 'wave-strike', { triggers: [on('deploy', stun('allEnemyMinions'))] }),
  m('Stormcaller Adept', 5, 4, 4, 'E', 'lightning-storm', { triggers: [on('spellCast', dmg(1, 'randomEnemy'))] }),
  s('Drown', 5, 'R', 'drowning', destroy('target'), 'minion'),
  s('Deluge', 5, 'E', 'heavy-rain', seq(dmg(2, 'allEnemyMinions'), stun('allEnemyMinions'))),
  m('Glacier Turtle', 6, 4, 8, 'C', 'sea-turtle', { kw: ['guard'] }),
  m('Nerissa, Tidemother', 6, 4, 6, 'L', 'mermaid', { triggers: [on('turnEnd', seq(draw(1), heal(2, 'ownChampion')))] }),
  s('Mind Tide', 6, 'E', 'brainstorm', seq(draw(3), heal(4, 'ownChampion'))),
  m('Leviathan of the Deep', 9, 9, 9, 'E', 'sea-dragon', { triggers: [on('deploy', destroy('stunnedEnemyMinions'))] }),
];
