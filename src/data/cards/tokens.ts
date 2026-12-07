import { mk } from './mk';
const n = mk('neutral', false), v = mk('verdant', false), h = mk('hollow', false);
export const TOKENS = [
  v.m('Sapling', 1, 1, 1, 'C', 'oak-leaf'),
  h.m('Husk', 1, 1, 1, 'C', 'shambling-zombie'),
  n.m('Cog', 1, 1, 1, 'C', 'cog'),
  v.m('Elk', 2, 2, 2, 'C', 'deer', { kw: ['swift'] }),
  v.m('Treant', 3, 3, 3, 'C', 'evil-tree', { kw: ['guard'] }),
  h.m('Mortis Reborn', 4, 4, 2, 'L', 'floating-ghost'),
  n.s('Spare Shard', 0, 'C', 'crystal-growth', { op: 'gainAether', amount: 1, kind: 'temporary' }),
];
