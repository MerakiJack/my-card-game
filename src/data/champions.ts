import type { Faction, SkillDef } from '../engine/types';

export const SKILLS: Record<string, SkillDef> = {
  'cinder-flick': { id: 'cinder-flick', name: 'Cinder Flick', cost: 2, target: 'any', effect: { op: 'damage', amount: 1, to: 'target' }, icon: 'small-fire' },
  'tend': { id: 'tend', name: 'Tend', cost: 2, target: 'friendlyMinion', effect: { op: 'buff', attack: 1, health: 1, to: 'target' }, icon: 'growth' },
  'undertow-gaze': { id: 'undertow-gaze', name: 'Undertow Gaze', cost: 2, target: 'enemyMinion', effect: { op: 'stun', to: 'target' }, icon: 'beast-eye' },
  'raise-husk': { id: 'raise-husk', name: 'Raise Husk', cost: 2, effect: { op: 'summon', card: 'husk' }, icon: 'raise-zombie' },
  // Boss skills
  'eruption': { id: 'eruption', name: 'Eruption', cost: 2, effect: { op: 'damage', amount: 2, to: 'randomEnemy' }, icon: 'smoking-volcano' },
  'regrowth': { id: 'regrowth', name: 'Regrowth', cost: 2, effect: { op: 'sequence', effects: [{ op: 'heal', amount: 3, to: 'ownChampion' }, { op: 'buff', attack: 1, health: 1, to: 'randomFriendlyMinion' }] }, icon: 'stump-regrowth' },
  'redact': { id: 'redact', name: 'Redact', cost: 2, needs: 'enemyMinion', effect: { op: 'bounce', to: 'lowestCostEnemyMinion' }, icon: 'quill-ink' },
  'tithe': { id: 'tithe', name: 'Tithe', cost: 2, needs: 'friendlyMinion', effect: { op: 'sequence', effects: [{ op: 'destroy', to: 'weakestFriendlyMinion' }, { op: 'damage', amount: 3, to: 'enemyChampion' }] }, icon: 'bleeding-heart' },
};

export interface ChampionDef { faction: Exclude<Faction, 'neutral'>; name: string; title: string; skill: string; icon: string; style: string }
export const CHAMPIONS: Record<Exclude<Faction, 'neutral'>, ChampionDef> = {
  emberkin: { faction: 'emberkin', name: 'Kaela Ashborne', title: 'Emberkin', skill: 'cinder-flick', icon: 'flamer', style: 'Aggro and burn. Hit fast, finish with fire.' },
  verdant: { faction: 'verdant', name: 'Brae Thornwarden', title: 'Verdant Circle', skill: 'tend', icon: 'oak', style: 'Big minions, buffs and healing.' },
  tideborn: { faction: 'tideborn', name: 'Seer Maris', title: 'Tideborn', skill: 'undertow-gaze', icon: 'water-drop', style: 'Control the board, draw cards, outlast.' },
  hollow: { faction: 'hollow', name: 'Corvin Nightbloom', title: 'Hollow Court', skill: 'raise-husk', icon: 'crow-dive', style: 'Swarm, sacrifice and Last Breath.' },
};
export const FACTIONS = ['emberkin', 'verdant', 'tideborn', 'hollow'] as const;
export type PlayFaction = (typeof FACTIONS)[number];
export const FACTION_NAME: Record<Faction, string> = { neutral: 'Neutral', emberkin: 'Emberkin', verdant: 'Verdant Circle', tideborn: 'Tideborn', hollow: 'Hollow Court' };
