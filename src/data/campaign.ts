import { getCard } from './cards';
import { CHAMPIONS, type PlayFaction } from './champions';
import type { AiLevel } from '../engine/ai';
import type { CardId, GameConfig, Life, Rules, SideConfig, TriggerDef } from '../engine/types';

const x2 = (...ids: CardId[]) => ids.flatMap((i) => [i, i]);
const husk: TriggerDef = { on: 'lastBreath', do: { op: 'summon', card: 'husk' } };

export interface Encounter {
  id: number; chapter: number; name: string; kind: 'fight' | 'elite' | 'boss' | 'finale';
  faction: PlayFaction; icon: string; health: number; ai: AiLevel; skill?: string;
  twist?: string; deck: CardId[]; passives?: TriggerDef[]; lives?: Life[]; startBoard?: CardId[]; extraAether?: number;
  rules?: Rules; mirror?: boolean; tutorial?: boolean;
  intro: string[]; win: string[]; lose: string;
}
export const CHAPTERS = [
  { id: 1, name: 'The Ashen Reach', faction: 'emberkin' as PlayFaction, blurb: 'The Flame Shard fell among the forges. Now the Reach burns without rest.' },
  { id: 2, name: 'The Deepwood', faction: 'verdant' as PlayFaction, blurb: 'The Bloom Shard feeds a forest that has forgotten how to stop growing.' },
  { id: 3, name: 'The Sunken Archive', faction: 'tideborn' as PlayFaction, blurb: 'The Tide Shard drowned a library. Its keepers read on beneath the water.' },
  { id: 4, name: 'The Hollow Court', faction: 'hollow' as PlayFaction, blurb: 'The last shard sits on a dead queen\'s brow, and the court still dances.' },
  { id: 5, name: 'The Crownless King', faction: 'hollow' as PlayFaction, blurb: 'Four shards recovered. One oath left to answer for.' },
];

export const ENCOUNTERS: Encounter[] = [
  // Chapter 1 — The Ashen Reach
  { id: 1, chapter: 1, name: 'Ember Scout Rikk', kind: 'fight', faction: 'emberkin', icon: 'spyglass', health: 15, ai: 'easy', tutorial: true, twist: 'Tutorial',
    deck: x2('gutter-rat', 'lantern-sprite', 'tin-squire', 'road-warden', 'shield-novice', 'cinder-imp', 'flamewhip-adept', 'kiln-hound', 'pit-fighter', 'ironbark-sentinel', 'gravel-golem', 'spark'),
    intro: ['Rikk: Hold it! Nobody walks the Reach road with clean boots unless they\'re here to loot.', 'You: I\'m a Warden. I\'m here for the shard.', 'Rikk: A Warden. Sure. Prove it.'],
    win: ['Rikk: All right, all right! You fight like a Warden. The Pyrelord has what you want — past the kilns.'], lose: 'Rikk: Thought so. Go home, looter.' },
  { id: 2, chapter: 1, name: 'The Kiln Pack', kind: 'fight', faction: 'emberkin', icon: 'wolf-howl', health: 20, ai: 'easy', startBoard: ['kiln-hound'], twist: 'The enemy starts with a Kiln Hound in play.',
    deck: x2('kiln-hound', 'cinder-imp', 'ash-runner', 'gutter-rat', 'flamewhip-adept', 'pit-fighter', 'road-warden', 'storm-rider', 'spark', 'kindle', 'magma-brute', 'alley-stalker'),
    intro: ['The kiln hounds were bred to guard the forges. The heat has driven them past obedience.', 'You: Easy... easy. No? Then come on.'],
    win: ['The pack scatters into the smoke. One of them, calmer now, watches you go.'], lose: 'The pack closes in. You retreat to the road.' },
  { id: 3, chapter: 1, name: 'Ashmonger Dall', kind: 'fight', faction: 'emberkin', icon: 'swap-bag', health: 25, ai: 'easy',
    deck: [...x2('cinder-imp', 'spark', 'flamewhip-adept', 'kiln-hound', 'firebolt', 'magma-brute', 'tinker-apprentice', 'road-warden', 'pit-fighter', 'storm-rider', 'gravel-golem'), 'caravan-guard', 'lorekeeper'],
    intro: ['Dall: Shard-ash, friend! One pinch and your blades burn for a week.', 'You: That ash is what\'s killing the Reach.', 'Dall: And it is making me rich. We are not going to agree, are we?'],
    win: ['Dall: Fine! Take the road. Vashk will melt you down and I\'ll sell what\'s left.'], lose: 'Dall: No refunds, Warden.' },
  { id: 4, chapter: 1, name: 'The Forge That Walks', kind: 'elite', faction: 'emberkin', icon: 'anvil', health: 30, ai: 'easy',
    twist: 'Molten Ground: at the end of every turn, all minions take 1 damage.', passives: [{ on: 'anyTurnEnd', do: { op: 'damage', amount: 1, to: 'allMinions' } }],
    deck: x2('shield-novice', 'road-warden', 'ironbark-sentinel', 'caravan-guard', 'gravel-golem', 'hill-giant', 'furnace-golem', 'magma-brute', 'firebolt', 'tinker-apprentice', 'clockwork-hatchling', 'flamewhip-adept'),
    intro: ['A foundry has torn itself from its foundations. The ground glows where it steps.', 'You: The shard did this. Small soldiers won\'t last on that floor.'],
    win: ['The forge kneels, cools, and is only a building again.'], lose: 'The heat is too much. You fall back to try again.' },
  { id: 5, chapter: 1, name: 'Pyrelord Vashk', kind: 'boss', faction: 'emberkin', icon: 'smoking-volcano', health: 24, ai: 'normal', skill: 'eruption',
    twist: 'Skill — Eruption: deal 2 damage to a random enemy.',
    deck: [...x2('cinder-imp', 'spark', 'firebolt', 'kiln-hound', 'pyre-dancer', 'scorch-the-line', 'magma-brute', 'immolate', 'furnace-golem', 'crownshard-of-flame', 'ashen-honor-guard'), 'emberwing-drake', 'road-warden'],
    intro: ['Vashk: The Flame Shard chose the Reach. It chose me.', 'You: It didn\'t choose anything. It fell.', 'Vashk: Then come and pick it up, Warden.'],
    win: ['Vashk: ...It was never warm. All that fire, and it was never warm.', 'The Flame Shard is yours. Kaela Ashborne of the Emberkin offers her blade to your cause.'], lose: 'Vashk: Ash to ash.' },
  // Chapter 2 — The Deepwood
  { id: 6, chapter: 2, name: 'Thicket Poachers', kind: 'fight', faction: 'verdant', icon: 'wolf-trap', health: 38, ai: 'normal', twist: 'A deck of neutral mercenaries.',
    deck: x2('gutter-rat', 'courier-hawk', 'tinker-apprentice', 'dune-scorpion', 'net-thrower', 'alley-stalker', 'pit-fighter', 'storm-rider', 'grave-robber', 'bomb-juggler', 'twinblade-duelist', 'caravan-guard'),
    intro: ['Poacher: Forest grows a year in a night now. Antlers the size of wagons. You want a cut, or you want trouble?', 'You: Neither. Stand aside.'],
    win: ['The poachers flee, leaving their nets. Something large moves between the trees and lets you pass.'], lose: 'Poacher: Nothing personal.' },
  { id: 7, chapter: 2, name: 'The Hungry Grove', kind: 'fight', faction: 'verdant', icon: 'curling-vines', health: 18, ai: 'normal',
    twist: 'Enemy minions have +1 Health.', rules: { enterBuff: [null, { health: 1 }] },
    deck: x2('seedcaller', 'vine-lasher', 'thornback-boar', 'nurture', 'snare', 'moss-tender', 'bloomheart-dryad', 'elder-stag', 'road-warden', 'ancient-treant', 'ironbark-sentinel', 'shield-novice'),
    intro: ['The path closes behind you. Then in front of you.', 'You: I\'m not here to cut you down. But I will.'],
    win: ['The grove parts, grudging, branch by branch.'], lose: 'The roots take the path back.' },
  { id: 8, chapter: 2, name: 'Stagmother Ilse', kind: 'fight', faction: 'verdant', icon: 'stag-head', health: 18, ai: 'normal', extraAether: 1,
    twist: 'The enemy starts with an extra Aether crystal.',
    deck: x2('seedcaller', 'moss-tender', 'snare', 'thornback-boar', 'elder-stag', 'canopy-stalker', 'stampede', 'ancient-treant', 'nurture', 'caravan-guard', 'hill-giant', 'rejuvenate'),
    intro: ['Ilse: Every outsider who came for the shard said they came to help.', 'You: Did any of them mean it?', 'Ilse: We will find out about you.'],
    win: ['Ilse: You held back at the end. I saw it. Go — Morwen is past the hill that walks.'], lose: 'Ilse: Like the others.' },
  { id: 9, chapter: 2, name: 'Rootbound Colossus', kind: 'elite', faction: 'verdant', icon: 'stone-tower', health: 28, ai: 'normal',
    twist: 'Overgrowth: at the start of its turn, the enemy summons a 1/1 Sapling.', passives: [{ on: 'turnStart', do: { op: 'summon', card: 'sapling' } }],
    deck: x2('seedcaller', 'nurture', 'vine-lasher', 'bloomheart-dryad', 'battle-chanter', 'lantern-sprite', 'gutter-rat', 'shield-novice', 'road-warden', 'elder-stag', 'snare', 'ancient-treant'),
    intro: ['The hill stands up. Saplings pour from its shoulders like sweat.', 'You: Clear the small ones or drown in them.'],
    win: ['The colossus settles back into the earth, a hill once more, already flowering.'], lose: 'There are too many. There are always more.' },
  { id: 10, chapter: 2, name: 'Eldest Oak Morwen', kind: 'boss', faction: 'verdant', icon: 'tree-face', health: 24, ai: 'normal', skill: 'regrowth',
    twist: 'Skill — Regrowth: restore 3 health to herself and give a random friendly minion +1/+1.',
    deck: [...x2('seedcaller', 'moss-tender', 'snare', 'vine-lasher', 'elder-stag', 'bloomheart-dryad', 'crownshard-of-bloom', 'heartwood-sentry', 'ancient-treant', 'rejuvenate', 'canopy-stalker'), 'yllaria-heart-of-the-grove', 'thornback-boar'],
    intro: ['Morwen: Nothing has died in my wood for a hundred days. Is that not mercy?', 'You: Nothing has rested either.', 'Morwen: Rest is only a kinder word for ending.'],
    win: ['Morwen: Ah. The first leaf falls. I had forgotten the sound.', 'The Bloom Shard is yours. Brae Thornwarden of the Verdant Circle joins you.'], lose: 'Morwen: Stay. Grow. There is room.' },
  // Chapter 3 — The Sunken Archive
  { id: 11, chapter: 3, name: 'The Drowned Librarian', kind: 'fight', faction: 'tideborn', icon: 'bookshelf', health: 40, ai: 'normal',
    twist: 'Both sides draw an extra card each turn.', rules: { extraDraw: 1 },
    deck: x2('brine-scholar', 'chill-touch', 'frostscale-minnow', 'foresight', 'shell-guardian', 'lorekeeper', 'mistweaver', 'stormcaller-adept', 'drown', 'glacier-turtle', 'courier-hawk', 'road-warden'),
    intro: ['Librarian: Shh. So much to read now. The water brings every page to you at once.', 'You: I only need one thing from this place.', 'Librarian: Everyone says that at the door.'],
    win: ['Librarian: Overdue... all of it, overdue...'], lose: 'Librarian: Quiet in the stacks.' },
  { id: 12, chapter: 3, name: 'Reef Wardens', kind: 'fight', faction: 'tideborn', icon: 'trident-shield', health: 22, ai: 'normal', startBoard: ['shell-guardian'],
    twist: 'The enemy starts with a Shell Guardian in play.',
    deck: x2('shell-guardian', 'glacier-turtle', 'shield-novice', 'ironbark-sentinel', 'caravan-guard', 'frostscale-minnow', 'road-warden', 'wave-caller', 'chill-touch', 'gravel-golem', 'lantern-sprite', 'pit-fighter'),
    intro: ['The sentinels of the lower halls never received the order to stand down.', 'You: Wardens, like me. Just older.'],
    win: ['The last sentinel lowers its shield and, at long last, sits.'], lose: 'The wall holds. It has held for centuries.' },
  { id: 13, chapter: 3, name: 'The Mirror Pool', kind: 'fight', faction: 'tideborn', icon: 'mirror-mirror', health: 32, ai: 'normal', mirror: true,
    twist: 'The enemy plays a copy of your deck and champion.', deck: [],
    intro: ['The water is perfectly still. Your reflection is not.', 'Reflection: I know every card you hold.', 'You: Then you know how this ends.'],
    win: ['The pool ripples, and the face in it is only yours again.'], lose: 'Your reflection steps out of the water and walks away with your name.' },
  { id: 14, chapter: 3, name: 'The Undertow', kind: 'elite', faction: 'tideborn', icon: 'whirlpool-shuriken', health: 22, ai: 'normal',
    twist: 'Cold Depths: at the start of its turn, the enemy Stuns one of your minions at random.', passives: [{ on: 'turnStart', do: { op: 'stun', to: 'randomEnemyMinion' } }],
    deck: [...x2('frostscale-minnow', 'wave-caller', 'undertow', 'riptide-elemental', 'foresight', 'chill-touch', 'shell-guardian', 'net-thrower', 'stormcaller-adept', 'glacier-turtle', 'pit-fighter'), 'gravel-golem', 'gravel-golem'],
    intro: ['The current has a shape here, and a temper.', 'You: Keep moving. Whatever stops down here stays down here.'],
    win: ['The current loosens. The way to the deepest hall is open.'], lose: 'The cold takes your strength, then your footing.' },
  { id: 15, chapter: 3, name: 'Archivist Sel', kind: 'boss', faction: 'tideborn', icon: 'secret-book', health: 25, ai: 'hard', skill: 'redact',
    twist: 'Skill — Redact: return your lowest-cost minion to your hand.',
    deck: [...x2('chill-touch', 'brine-scholar', 'frostscale-minnow', 'foresight', 'mistweaver', 'crownshard-of-tides', 'inkbound-sentinel', 'stormcaller-adept', 'drown', 'deluge', 'glacier-turtle'), 'nerissa-tidemother', 'leviathan-of-the-deep'],
    intro: ['Sel: I have read the last page, Warden. You gather the shards. The crown is remade. And it all happens again.', 'You: Then why fight me?', 'Sel: Because I intend to edit.'],
    win: ['Sel: Hm. That was not in any draft.', 'The Tide Shard is yours. Seer Maris of the Tideborn will see this through with you.'], lose: 'Sel: As written.' },
  // Chapter 4 — The Hollow Court
  { id: 16, chapter: 4, name: 'The Gravewatch', kind: 'fight', faction: 'hollow', icon: 'guards', health: 24, ai: 'hard',
    deck: x2('bone-rattler', 'crypt-bat', 'pallid-acolyte', 'raise-the-fallen', 'corpse-collector', 'sepulcher-knight', 'wither', 'bonelord', 'battle-chanter', 'warhorn-captain', 'road-warden', 'siphon-life'),
    intro: ['Gravewatch: Halt. State your name and whether you are living.', 'You: A Warden. Living.', 'Gravewatch: One of those can be corrected.'],
    win: ['The gate opens on its own. Somewhere inside, music is playing.'], lose: 'Gravewatch: Welcome to the watch, recruit.' },
  { id: 17, chapter: 4, name: 'The Banquet of Ash', kind: 'fight', faction: 'hollow', icon: 'meal', health: 20, ai: 'hard',
    twist: 'Whenever a minion dies, its owner\'s champion takes 1 damage.', passives: [{ on: 'anyDeath', do: { op: 'damage', amount: 1, to: 'ownChampion' } }],
    deck: x2('bone-rattler', 'clockwork-hatchling', 'raise-the-fallen', 'corpse-collector', 'pallid-acolyte', 'sepulcher-knight', 'siphon-life', 'dread-matron', 'wither', 'bomb-juggler', 'doom', 'caravan-guard'),
    intro: ['Host: Sit, Warden! At this table every loss is tasted by the one who suffered it.', 'You: I\'m not hungry.', 'Host: No one ever is. And yet.'],
    win: ['The plates are empty. The host bows, and is dust before the bow is done.'], lose: 'Host: Another course!' },
  { id: 18, chapter: 4, name: 'The Twin Heralds', kind: 'fight', faction: 'hollow', icon: 'two-shadows', health: 15, ai: 'hard', lives: [{ health: 15 }],
    twist: 'Second Herald: the first time the enemy champion would die, it returns with 15 health.',
    deck: x2('crypt-bat', 'pallid-acolyte', 'wither', 'siphon-life', 'doom', 'dread-matron', 'sepulcher-knight', 'alley-stalker', 'twinblade-duelist', 'storm-rider', 'mirror-knight', 'reaper-of-echoes'),
    intro: ['First Herald: The Queen will see you —', 'Second Herald: — when both of us say so.'],
    win: ['Heralds: Announcing... the Warden. Long may they regret it.'], lose: 'Heralds: Announcing... no one.' },
  { id: 19, chapter: 4, name: 'The Ossuary', kind: 'elite', faction: 'hollow', icon: 'skull-crossed-bones', health: 18, ai: 'hard',
    twist: 'Enemy minions have "Last Breath: Summon a 1/1 Husk."', rules: { enterBuff: [null, { extra: [husk] }] },
    deck: x2('bone-rattler', 'pallid-acolyte', 'corpse-collector', 'road-warden', 'pit-fighter', 'sepulcher-knight', 'caravan-guard', 'gutter-rat', 'battle-chanter', 'lantern-sprite', 'wither', 'siphon-life'),
    intro: ['The corridor is built from soldiers. When one falls from the wall, another steps out of it.', 'You: Nothing here dies just once.'],
    win: ['The walls are only walls now. The throne room doors stand ahead.'], lose: 'You become part of the architecture.' },
  { id: 20, chapter: 4, name: 'Queen Veyra the Hollow', kind: 'boss', faction: 'hollow', icon: 'queen-crown', health: 30, ai: 'hard', skill: 'tithe',
    twist: 'Skill — Tithe: destroy her weakest minion to deal 3 damage to you.',
    deck: [...x2('bone-rattler', 'crypt-bat', 'pallid-acolyte', 'wither', 'corpse-collector', 'raise-the-fallen', 'sepulcher-knight', 'crownshard-of-hollows', 'court-mourner', 'dread-matron', 'doom'), 'mortis-the-twice-dead', 'reaper-of-echoes'],
    intro: ['Veyra: You think I broke the crown. Everyone does. It is convenient to blame the dead.', 'You: Then who?', 'Veyra: Earn the answer. My court tithes in blood, Warden — theirs first, then yours.'],
    win: ['Veyra: The one who shattered it wore your oath before you did. The first Warden. He waits where the crown was forged.', 'The last shard is yours. Corvin Nightbloom of the Hollow Court walks with you.'], lose: 'Veyra: The court grows by one.' },
  // Finale
  { id: 21, chapter: 5, name: 'The Crownless King', kind: 'finale', faction: 'hollow', icon: 'crown-of-thorns', health: 16, ai: 'hard', skill: 'eruption',
    lives: [{ health: 16, skill: 'redact', healOpponent: 8 }, { health: 16, skill: 'tithe', healOpponent: 8 }],
    twist: 'Three phases of 16 health. His skill changes each phase: Eruption, then Redact, then Tithe. You heal 8 between phases.',
    deck: [...x2('tin-squire', 'tinker-apprentice', 'dune-scorpion', 'net-thrower', 'twinblade-duelist', 'bomb-juggler', 'mirror-knight', 'the-shattered-crown', 'oathbreaker-knight', 'echo-of-the-first-warden', 'royal-executioner'), 'old-brakka-the-unbroken', 'gravel-golem'],
    intro: ['King: I swore the oath you swore. I kept the balance for three hundred years. Do you know what balance is, Warden?', 'You: Tell me.', 'King: A cage with four corners. I broke it. And you have carried it back to me, piece by piece.', 'You: I carried it back to the people it protects.'],
    win: ['King: Then wear it better than I did.', 'The Crown of Seasons is whole. In the Reach the forges cool; in the Deepwood, a leaf falls. Vael turns again.'], lose: 'King: Leave the pieces where they lie.' },
];

export const encounter = (id: number) => ENCOUNTERS.find((e) => e.id === id)!;
export const chapterEncounters = (ch: number) => ENCOUNTERS.filter((e) => e.chapter === ch);

const byCost = (deck: CardId[]) => deck.slice().sort((a, b) => getCard(a).cost - getCard(b).cost);

export function encounterConfig(enc: Encounter, player: SideConfig, seed: number, heroic = false): GameConfig {
  const base = CHAMPIONS[enc.faction];
  const enemy: SideConfig = enc.mirror
    ? { ...player, name: 'Your Reflection', icon: enc.icon, health: enc.health }
    : { name: enc.name, faction: enc.faction, icon: enc.icon, health: enc.health, skill: enc.skill ?? base.skill, deck: enc.deck,
        passives: enc.passives, lives: enc.lives, startBoard: enc.startBoard, extraAether: enc.extraAether };
  if (heroic) { enemy.health = (enemy.health ?? 25) + 10; enemy.extraAether = (enemy.extraAether ?? 0) + 1; }
  if (enc.tutorial && !heroic) {
    return { seed, firstSide: 0, skipMulligan: true, noShuffle: true, rules: enc.rules,
      sides: [{ ...player, deck: byCost(player.deck) }, { ...enemy, deck: byCost(enemy.deck) }] };
  }
  return { seed, sides: [player, enemy], rules: enc.rules };
}
export const encounterAi = (enc: Encounter, heroic: boolean): AiLevel => (heroic ? 'hard' : enc.ai);
