export type Side = 0 | 1;
export type Faction = 'neutral' | 'emberkin' | 'verdant' | 'tideborn' | 'hollow';
export type Keyword = 'guard' | 'swift' | 'blitz' | 'ward' | 'venom' | 'leech' | 'veil' | 'fury';
export type Rarity = 'C' | 'R' | 'E' | 'L';
export type CardId = string;
export type EntityId = number; // 1 = side 0 champion, 2 = side 1 champion, >=10 minions

export type Selector =
  | 'target' | 'self' | 'ownChampion' | 'enemyChampion'
  | 'allEnemyMinions' | 'allFriendlyMinions' | 'otherFriendlyMinions' | 'allMinions' | 'allOtherMinions'
  | 'allEnemies' | 'allFriendlyCharacters'
  | 'randomEnemy' | 'randomEnemyMinion' | 'randomFriendlyMinion' | 'randomOtherFriendlyMinion'
  | 'stunnedEnemyMinions' | 'lowestCostEnemyMinion' | 'weakestFriendlyMinion' | 'leftmostEnemyMinion';

export type TargetRule = 'any' | 'minion' | 'enemyMinion' | 'friendlyMinion' | 'otherFriendlyMinion' | 'enemyMinionAttack5Plus';

export type Trigger = 'deploy' | 'cast' | 'lastBreath' | 'turnStart' | 'turnEnd' | 'anyTurnEnd' | 'spellCast'
  | 'friendlyDeath' | 'anyDeath' | 'survivedDamage';

export type Effect =
  | { op: 'damage'; amount: number; to: Selector }
  | { op: 'heal'; amount: number; to: Selector }
  | { op: 'draw'; count: number; who?: 'self' | 'opponent' | 'both' }
  | { op: 'summon'; card: CardId; count?: number; side?: 'self' | 'opponent' }
  | { op: 'fillBoard'; card: CardId }
  | { op: 'buff'; attack?: number; health?: number; to: Selector }
  | { op: 'grant'; keyword: Keyword; to: Selector }
  | { op: 'stun'; to: Selector }
  | { op: 'destroy'; to: Selector }
  | { op: 'bounce'; to: Selector }
  | { op: 'gainAether'; amount: number; kind: 'max' | 'temporary' }
  | { op: 'addCard'; card: CardId | 'randomCollectible'; count?: number }
  | { op: 'sequence'; effects: Effect[] }
  | { op: 'ifTargetDied'; then: Effect };

export interface TriggerDef { on: Trigger; do: Effect }

export interface CardDef {
  id: CardId; name: string; type: 'minion' | 'spell';
  cost: number; attack?: number; health?: number;
  rarity: Rarity; faction: Faction; collectible: boolean;
  keywords?: Keyword[]; target?: TargetRule; triggers?: TriggerDef[];
  aura?: { attack: number }; costAura?: { spells: number };
  icon: string;
}

export interface SkillDef {
  id: string; name: string; cost: number; target?: TargetRule; effect: Effect;
  needs?: 'friendlyMinion' | 'enemyMinion'; icon: string;
}

export interface Minion {
  id: EntityId; card: CardId;
  attack: number; health: number; maxHealth: number;
  keywords: Keyword[]; stun: number; attacksMade: number; fresh: boolean;
  dead?: boolean; extra?: TriggerDef[];
}

export interface Life { health: number; skill?: string; healOpponent?: number }

export interface Champion {
  name: string; faction: Faction; icon: string;
  health: number; maxHealth: number; skill: string; skillUsed: boolean;
  passives: TriggerDef[]; lives: Life[];
}

export interface SideState {
  champion: Champion; deck: CardId[]; hand: CardId[]; board: Minion[];
  aether: number; maxAether: number; fatigue: number;
}

export interface EnterBuff { attack?: number; health?: number; extra?: TriggerDef[] }
export interface Rules { enterBuff?: [EnterBuff | null, EnterBuff | null]; extraDraw?: number; puzzle?: boolean }

export interface GameState {
  sides: [SideState, SideState];
  active: Side; first: Side; turn: number; phase: 'mulligan' | 'play' | 'over';
  mulliganDone: [boolean, boolean]; winner: Side | null;
  rng: number; nextId: number; rules: Rules;
}

export interface SideConfig {
  name: string; faction: Faction; icon?: string; health?: number; skill: string; deck: CardId[];
  passives?: TriggerDef[]; lives?: Life[]; startBoard?: CardId[]; extraAether?: number;
}
export interface GameConfig {
  seed: number; sides: [SideConfig, SideConfig];
  firstSide?: Side; skipMulligan?: boolean; noShuffle?: boolean; rules?: Rules;
}

export type Action =
  | { type: 'mulligan'; replace: number[] }
  | { type: 'playCard'; handIndex: number; boardIndex?: number; target?: EntityId }
  | { type: 'attack'; attacker: EntityId; target: EntityId }
  | { type: 'skill'; target?: EntityId }
  | { type: 'endTurn' };

export type GameEvent =
  | { t: 'snap'; state: GameState }
  | { t: 'play'; side: Side; card: CardId; target?: EntityId }
  | { t: 'skill'; side: Side; skill: string; target?: EntityId }
  | { t: 'attack'; attacker: EntityId; target: EntityId }
  | { t: 'damage'; id: EntityId; amount: number }
  | { t: 'heal'; id: EntityId; amount: number }
  | { t: 'ward'; id: EntityId }
  | { t: 'death'; id: EntityId; card: CardId; side: Side }
  | { t: 'summon'; id: EntityId; card: CardId; side: Side }
  | { t: 'draw'; side: Side; card?: CardId; burned?: boolean; fatigue?: number }
  | { t: 'buff'; id: EntityId }
  | { t: 'stun'; id: EntityId }
  | { t: 'bounce'; id: EntityId; card: CardId }
  | { t: 'turn'; side: Side; turn: number }
  | { t: 'phase'; side: Side }
  | { t: 'addCard'; side: Side; card: CardId }
  | { t: 'mulligan'; side: Side; count: number }
  | { t: 'end'; winner: Side };

export const BOARD_MAX = 6;
export const HAND_MAX = 9;
export const AETHER_MAX = 10;
export const EFFECT_CAP = 500;
