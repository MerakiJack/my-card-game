import { applyAction, legalActions } from '../engine/game';
import { buildScenario, type ScenarioSide } from '../engine/scenario';
import type { GameState } from '../engine/types';

export interface PuzzleDef {
  id: number; name: string; goal: 'lethal' | 'survive' | 'clear'; text: string; hint: string;
  /** True when the obvious greedy line fails (verified by test). */
  tricky?: boolean; player: ScenarioSide; enemy: ScenarioSide;
}
export const GOAL_TEXT = { lethal: 'Lethal — defeat the enemy champion this turn.', survive: 'Survive — end your turn so the enemy\'s attack cannot kill you.', clear: 'Clear — end your turn with no enemy minions left.' };
const fresh = (card: string) => ({ card, fresh: true });

export const PUZZLES: PuzzleDef[] = [
  { id: 1, name: 'Through the Wall', goal: 'lethal', text: 'A Guard stands between you and the win.', hint: 'Spend your small attackers on the Guard. Save the big one.',
    player: { faction: 'emberkin', aether: 0, board: ['road-warden', 'pit-fighter', 'hill-giant'] }, enemy: { faction: 'verdant', health: 6, board: ['shield-novice'] } },
  { id: 2, name: 'Twice as Sharp', goal: 'lethal', text: 'Two Kindles, two attackers. Where does the fire go?', hint: 'Fury doubles every point of Attack.',
    player: { faction: 'emberkin', aether: 2, hand: ['kindle', 'kindle'], board: ['twinblade-duelist', 'gravel-golem'] }, enemy: { faction: 'tideborn', health: 19 } },
  { id: 3, name: 'The Sting', goal: 'lethal', text: 'The Colossus cannot be out-muscled.', hint: 'Venom does not care how much health its victim has.',
    player: { faction: 'verdant', aether: 0, board: ['dune-scorpion', 'hill-giant', 'gutter-rat'] }, enemy: { faction: 'hollow', health: 8, board: ['colossus-of-slate'] } },
  { id: 4, name: 'Polished Armour', goal: 'lethal', text: 'Ward will swallow your first hit — make it a cheap one.', hint: 'The Firebolt is not for the champion.',
    player: { faction: 'emberkin', aether: 2, hand: ['firebolt'], board: ['gravel-golem', 'hill-giant'] }, enemy: { faction: 'tideborn', health: 6, board: ['mirror-knight'] } },
  { id: 5, name: 'A Fair Trade', goal: 'lethal', tricky: true, text: 'Your deck holds the answer: a Storm Rider is on top.', hint: 'A Husk can attack before it is sacrificed.',
    player: { faction: 'hollow', aether: 5, hand: ['dark-bargain'], board: ['husk', 'road-warden'], deck: ['storm-rider', 'gutter-rat'] }, enemy: { faction: 'emberkin', health: 7 } },
  { id: 6, name: 'Patience, Scholar', goal: 'lethal', tricky: true, text: 'Stunning a Guard does not let you walk past it. But every spell teaches the Scholar something.', hint: 'Cast the small spells before the one that removes their only target.',
    player: { faction: 'tideborn', aether: 4, hand: ['undertow', 'chill-touch', 'chill-touch'], board: ['hill-giant', 'gravel-golem', 'brine-scholar'] }, enemy: { faction: 'verdant', health: 15, board: ['glacier-turtle'] } },
  { id: 7, name: 'What the Deep Takes', goal: 'clear', tricky: true, text: 'Leviathan devours only the Stunned. Your spells are free while the Mistweaver lives.', hint: 'Everything must be Stunned or dead before the Leviathan arrives.',
    player: { faction: 'tideborn', aether: 9, hand: ['leviathan-of-the-deep', 'chill-touch', 'chill-touch', 'chill-touch'], board: ['mistweaver'] }, enemy: { faction: 'emberkin', health: 25, board: ['hill-giant', 'colossus-of-slate', 'gutter-rat'] } },
  { id: 8, name: 'Hold the Line', goal: 'survive', text: 'Sixteen damage is coming. You have six health.', hint: 'Remove what you can, then put something sturdy in the way.',
    player: { faction: 'verdant', health: 6, aether: 5, hand: ['snare', 'shield-novice', 'moss-tender', 'ironbark-sentinel'], board: ['dune-scorpion'] }, enemy: { faction: 'emberkin', health: 25, board: ['hill-giant', 'storm-rider', 'twinblade-duelist'] } },
  { id: 9, name: 'Every Death Counts', goal: 'lethal', text: 'Two Collectors are watching. Give them something to count.', hint: 'Your own minions are ammunition — all of them.',
    player: { faction: 'hollow', aether: 1, hand: ['dark-bargain'], board: ['corpse-collector', 'corpse-collector', 'husk', 'husk'], deck: ['gutter-rat', 'gutter-rat'] }, enemy: { faction: 'verdant', health: 5, board: ['colossus-of-slate'] } },
  { id: 10, name: 'Second Wind', goal: 'lethal', tricky: true, text: 'A Storm Rider can only charge once... per arrival.', hint: 'Undertow works on your own minions too.',
    player: { faction: 'tideborn', aether: 6, hand: ['undertow'], board: ['storm-rider'] }, enemy: { faction: 'verdant', health: 8, board: [fresh('hill-giant')] } },
  { id: 11, name: 'Scorched Earth', goal: 'lethal', text: 'Your Brutes just arrived and cannot attack. They can still be useful.', hint: 'Last Breath triggers no matter who does the killing.',
    player: { faction: 'hollow', aether: 8, hand: ['mass-grave', 'tinker-apprentice'], board: [fresh('magma-brute'), fresh('magma-brute')] }, enemy: { faction: 'tideborn', health: 5, board: ['colossus-of-slate', 'glacier-turtle'] } },
  { id: 12, name: 'Exact Change', goal: 'lethal', tricky: true, text: 'Two Aether, four spells, and a Stormcaller who strikes with every cast.', hint: 'Spells may target your own minions. Keep the Mistweaver until the very last cast.',
    player: { faction: 'tideborn', aether: 2, hand: ['spare-shard', 'chill-touch', 'foresight', 'undertow'], board: [fresh('stormcaller-adept'), fresh('mistweaver')], deck: ['road-warden', 'road-warden'] }, enemy: { faction: 'hollow', health: 4 } },
];
export const puzzle = (id: number) => PUZZLES.find((p) => p.id === id)!;
export const puzzleState = (p: PuzzleDef): GameState => buildScenario(p.player, p.enemy, { puzzle: true, seed: p.id });

/** The scripted enemy turn for Survive puzzles: every enemy minion attacks, Guards first, otherwise your champion. */
export function scriptedEnemyAttack(s: GameState): GameState {
  let cur = applyAction(s, { type: 'endTurn' }, { trusted: true }).state;
  for (let i = 0; i < 20 && cur.phase === 'play' && cur.active === 1; i++) {
    const atk = legalActions(cur).filter((a) => a.type === 'attack');
    if (!atk.length) break;
    const face = atk.find((a) => a.type === 'attack' && a.target === 1);
    cur = applyAction(cur, face ?? atk[0], { trusted: true }).state;
  }
  return cur;
}
/** `endedTurn` is true when checking the state from which the player is about to end the turn. */
export function puzzleGoalMet(p: PuzzleDef, s: GameState, endedTurn: boolean): boolean {
  if (p.goal === 'lethal') return s.winner === 0;
  if (!endedTurn || s.phase === 'over') return false;
  if (p.goal === 'clear') return s.sides[1].board.length === 0;
  return scriptedEnemyAttack(s).sides[0].champion.health > 0;
}
