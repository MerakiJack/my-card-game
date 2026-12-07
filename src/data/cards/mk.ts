import type { CardDef, Effect, Faction, Keyword, Rarity, Selector, TargetRule, Trigger, TriggerDef } from '../../engine/types';

export const kebab = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
type X = Partial<Pick<CardDef, 'target' | 'triggers' | 'aura' | 'costAura'>> & { kw?: Keyword[] };

export function mk(faction: Faction, collectible = true) {
  return {
    m: (name: string, cost: number, attack: number, health: number, rarity: Rarity, icon: string, x: X = {}): CardDef => {
      const { kw, ...rest } = x;
      return { id: kebab(name), name, type: 'minion', cost, attack, health, rarity, faction, collectible, icon, ...(kw ? { keywords: kw } : {}), ...rest };
    },
    s: (name: string, cost: number, rarity: Rarity, icon: string, effect: Effect, target?: TargetRule): CardDef => ({
      id: kebab(name), name, type: 'spell', cost, rarity, faction, collectible, icon,
      triggers: [{ on: 'cast', do: effect }], ...(target ? { target } : {}),
    }),
  };
}
export const on = (t: Trigger, e: Effect): TriggerDef => ({ on: t, do: e });
export const dmg = (amount: number, to: Selector): Effect => ({ op: 'damage', amount, to });
export const heal = (amount: number, to: Selector): Effect => ({ op: 'heal', amount, to });
export const draw = (count: number): Effect => ({ op: 'draw', count });
export const buff = (attack: number, health: number, to: Selector): Effect => ({ op: 'buff', attack, health, to });
export const summon = (card: string, count = 1): Effect => ({ op: 'summon', card, count });
export const seq = (...effects: Effect[]): Effect => ({ op: 'sequence', effects });
export const stun = (to: Selector): Effect => ({ op: 'stun', to });
export const destroy = (to: Selector): Effect => ({ op: 'destroy', to });
export const bounce = (to: Selector): Effect => ({ op: 'bounce', to });
