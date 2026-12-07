# Wardens of Vael — Build Plan

A single-player collectible card battler for the browser (laptop and phone), with a story
campaign, challenge modes, and a card collection. This document is the complete spec: a
builder should be able to implement the whole game from it in one pass, without further
design decisions.

**Originality rule.** This is an original game in the lane-less "champion vs champion" card
battler genre. All names, factions, cards, story, and visuals are defined here. Do not copy
names, card text, characters, art, sounds, or UI layout from any existing card game.

---

## 1. Product goals and hard constraints

| Goal | Constraint |
|---|---|
| Plays in any modern browser, laptop or phone | Static site, no backend, no accounts. Works offline after first load. |
| Phone-first input | Every action is doable by tap alone. Drag is an optional extra. No hover-only information. |
| No runtime asset fetches | Everything ships in the build. Card art uses the free game-icons.net icon set (CC BY 3.0), installed from npm and bundled; sound is synthesized with WebAudio. No fonts or images are loaded from other sites. |
| Never lose progress | Autosave to `localStorage` after every meta change and after every battle action. A killed tab resumes mid-battle. |
| Correctness over flash | Rules engine is pure, deterministic, and tested headlessly before any UI exists. |
| Session length | A battle takes 5–10 minutes. Decks are 24 cards, champions have 25 health. |

Out of scope: multiplayer, accounts, real-money anything, card trading, animated 3D, localization.

---

## 2. Tech stack

- **Vite + TypeScript (strict)**, **Preact** for UI, plain CSS (custom properties, no CSS framework).
- **Vitest** for engine tests and simulations. **Playwright** (already on the build machine — do not reinstall browsers) for UI smoke tests.
- One dev-time asset dependency: `@iconify-json/game-icons` (the game-icons.net set as JSON, CC BY 3.0). No other runtime dependencies. No state library: one small hand-written store (`subscribe`/`getState`/`dispatch`).
- `vite.config.ts` uses `base: './'` so the build works from any static path (GitHub Pages, local file server).
- A GitHub Actions workflow builds and deploys `dist/` to GitHub Pages on push to the default branch.

### Directory layout

```
index.html
src/
  engine/            # PURE. No DOM, no Date, no Math.random, no imports from ui/ or meta/
    types.ts         # GameState, Card, Minion, Action, GameEvent, Effect DSL
    rng.ts           # mulberry32 seeded RNG; state lives inside GameState
    game.ts          # createGame, legalActions, applyAction
    effects.ts       # effect interpreter, selectors, trigger dispatch, death phase
    auras.ts         # recompute derived stats/costs from scratch
    ai.ts            # evaluate(), chooseAction() for 3 difficulty levels
    solver.ts        # single-turn DFS used by puzzle tests and Hard AI lethal check
  data/
    cards/           # neutral.ts, emberkin.ts, verdant.ts, tideborn.ts, hollow.ts, tokens.ts, boss.ts
    champions.ts
    starterDecks.ts
    campaign.ts      # chapters, encounters, dialogue, modifiers, rewards
    puzzles.ts
    achievements.ts, quests.ts
  meta/              # save, collection, economy, deck validation, progression (pure functions on SaveData)
  ui/
    app.tsx, router.ts, store.ts
    screens/         # Title, Home, Campaign, Encounter, Battle, Collection, DeckBuilder, Shop,
                     # PackOpening, Challenges, Puzzle, GauntletDraft, GauntletRun, Daily, Quests, Settings
    components/      # CardView, MinionView, ChampionView, Hand, Board, Dialogue, Modal, Toast
    art/             # icons.ts (generated subset of game-icons), cardArt.tsx, frames.css
    anim.ts          # event-queue player
    audio.ts         # WebAudio synth
  styles/
tests/
  engine/*.test.ts   # rules, per-keyword, per-card
  sim/*.test.ts      # fuzz, balance, puzzle solvability, campaign beatability
  e2e/*.spec.ts      # Playwright
public/manifest.webmanifest, public/sw.js, public/icon.svg
```

---

## 3. Battle rules

### 3.1 Setup
- Two sides: `player` and `enemy`. Each has a **champion** (25 health unless an encounter overrides), a 24-card deck, a hand, and a board.
- Starting side is chosen by seeded RNG. First side draws 3; second side draws 4 and gets a **Spare Shard** (0-cost spell: gain 1 Aether this turn only).
- **Mulligan:** each side may replace any of its opening cards once. Replaced cards are shuffled back. The Spare Shard is added after mulligan.

### 3.2 Turn structure
1. **Start of turn:** gain 1 max Aether (cap 10), refill Aether, draw 1 card, fire `turnStart` triggers, refresh attacks, clear Stun on minions that were stunned through their own previous turn (see 3.5).
2. **Main phase:** in any order and any number of times: play a card, attack with a minion, use the champion skill (once per turn), or end turn.
3. **End of turn:** fire `turnEnd` triggers, remove "this turn" effects, pass to the other side.

### 3.3 Limits
- Board: max **6** minions per side. A summon with a full board does nothing; a minion card cannot be played onto a full board.
- Hand: max **9**. A card drawn into a full hand is discarded (shown to the player).
- Deck empty: each draw deals **fatigue** damage to that champion — 1, then 2, then 3, …
- Turn cap: at the start of turn 40 (per side), both champions take 5 damage each turn, doubling every turn. Guarantees termination.

### 3.4 Combat
- A minion can attack once per turn (twice with Fury) if it has Attack > 0, is not Stunned, and was not played/summoned this turn (unless Swift or Blitz).
- Legal attack targets: enemy champion or any enemy minion. If the enemy has any Guard minion that is not Veiled, only Guard minions may be attacked.
- Attacker and defender deal damage to each other simultaneously. Champions have 0 Attack and never deal combat damage.

### 3.5 Keywords (complete list — do not add others)

| Keyword | Rule |
|---|---|
| **Guard** | Enemies must attack Guard minions first. |
| **Swift** | May attack enemy *minions* on the turn it enters play. |
| **Blitz** | May attack anything on the turn it enters play. |
| **Ward** | The first time this would take damage, prevent it and remove Ward. |
| **Venom** | Any minion this deals damage to is destroyed. |
| **Leech** | Damage this deals also restores that much health to its owner's champion. |
| **Veil** | Cannot be targeted by enemy attacks, spells, or skills. Lost when it attacks. Random and area effects still hit it. |
| **Fury** | May attack twice each turn. |
| **Stun** (status) | A stunned minion cannot attack. Stun wears off at the end of its owner's next turn. |
| **Deploy:** | Effect when played from hand (not when summoned by another effect). |
| **Last Breath:** | Effect when this dies. |

### 3.6 Resolution order (the part that usually breaks — implement exactly)
1. `applyAction` validates the action against `legalActions`; an illegal action throws.
2. The action pushes effects onto a FIFO **effect queue**. Effects resolve one at a time.
3. After **each** effect resolves, run the **death phase**:
   a. Collect every minion with health ≤ 0 or flagged destroyed. Remove them all at once.
   b. Queue their Last Breath effects and `friendlyDeath` triggers, ordered by: active side first, then board position left to right.
   c. Recompute auras. Repeat from (a) until no minion is dying.
4. Triggers fired by an effect are appended to the queue (never resolved recursively). Hard cap of 500 resolved effects per action; exceeding it throws (test catches infinite loops).
5. When the queue is empty, check for game end: a champion at ≤ 0 health loses. If both are ≤ 0, the **player loses**.
6. Every state change emits a `GameEvent` (`cardPlayed`, `damage`, `heal`, `death`, `summon`, `draw`, `buff`, `turnStart`, …) into an event list returned alongside the new state. The UI animates only from events; it never diffs state.

Other fixed rulings:
- Deploy with a target requirement and no valid target: the minion is still playable; the effect is skipped. A *spell* with no valid target is unplayable.
- "Random" always uses the in-state RNG. Random targets never include already-dead minions.
- Healing cannot exceed max health. Buffs raise both current and max health.
- A minion returned to hand becomes a fresh copy of its base card (buffs and damage lost). If the hand is full, it is destroyed instead (no Last Breath).
- Minions that enter play any way other than being played from hand (summons, tokens) do not fire Deploy.
- Auras and cost modifiers are never stored. `auras.ts` recomputes effective Attack/Health/cost from base + permanent buffs + active auras after every effect.

### 3.7 Engine API

```ts
createGame(config: GameConfig): GameState            // config: decks, champions, seed, modifiers, firstSide?
legalActions(state: GameState): Action[]
applyAction(state: GameState, action: Action): { state: GameState; events: GameEvent[] }

type Action =
  | { type: 'mulligan'; replace: number[] }
  | { type: 'playCard'; handIndex: number; boardIndex?: number; target?: TargetRef }
  | { type: 'attack'; attacker: EntityId; target: TargetRef }
  | { type: 'skill'; target?: TargetRef }
  | { type: 'endTurn' }
```

`GameState` is plain JSON (serializable, structured-clonable, includes RNG state). `applyAction` does not mutate its input. Same seed + same actions ⇒ identical state, always.

### 3.8 Effect DSL
Cards are **data only**. No per-card code.

```ts
type Effect =
  | { op: 'damage'; amount: number; to: Selector }
  | { op: 'heal'; amount: number; to: Selector }
  | { op: 'draw'; count: number; who?: 'self' | 'opponent' }
  | { op: 'summon'; card: CardId; count?: number; side?: 'self' | 'opponent' }
  | { op: 'fillBoard'; card: CardId }
  | { op: 'buff'; attack?: number; health?: number; to: Selector }
  | { op: 'grant'; keyword: Keyword; to: Selector }
  | { op: 'stun'; to: Selector }
  | { op: 'destroy'; to: Selector }
  | { op: 'bounce'; to: Selector }
  | { op: 'gainAether'; amount: number; kind: 'max' | 'temporary' }
  | { op: 'addCard'; card: CardId | 'randomCollectible'; count?: number }
  | { op: 'sequence'; effects: Effect[] }                 // e.g. "deal 3, then heal 3"
  | { op: 'ifTargetDied'; then: Effect }                  // must directly follow a damage effect

type Selector =
  | 'target'                     // the chosen target; card declares its TargetRule
  | 'self' | 'ownChampion' | 'enemyChampion'
  | 'allEnemyMinions' | 'allFriendlyMinions' | 'otherFriendlyMinions' | 'allMinions' | 'allOtherMinions'
  | 'allEnemies' | 'allFriendlyCharacters'
  | 'randomEnemy' | 'randomEnemyMinion' | 'randomOtherFriendlyMinion'
  | 'stunnedEnemyMinions' | 'lowestCostEnemyMinion' | 'weakestFriendlyMinion' | 'leftmostEnemyMinion'

type TargetRule = 'any' | 'minion' | 'enemyMinion' | 'friendlyMinion' | 'otherFriendlyMinion'
                | 'enemyMinionAttack5Plus'

type Trigger = 'deploy' | 'lastBreath' | 'turnStart' | 'turnEnd' | 'spellCast'
             | 'friendlyDeath' | 'anyDeath' | 'survivedDamage'
```

Passive fields on a card: `aura?: { attack?: number; to: 'otherFriendlyMinions' }` and `costAura?: { spells: -1 }`.
Encounter modifiers and boss passives use the same `Trigger → Effect` pairs, attached to the champion.

---

## 4. Content

### 4.1 Champions

| Faction | Player champion | Skill (2 Aether, once per turn) | Playstyle |
|---|---|---|---|
| **Emberkin** | Kaela Ashborne | *Cinder Flick* — deal 1 damage to any target | Aggro, burn |
| **Verdant Circle** | Brae Thornwarden | *Tend* — give a friendly minion +1/+1 | Big minions, buffs, healing |
| **Tideborn** | Seer Maris | *Undertow Gaze* — Stun an enemy minion | Control, card draw |
| **Hollow Court** | Corvin Nightbloom | *Raise Husk* — summon a 1/1 Husk | Swarm, sacrifice, Last Breath |

### 4.2 Deck rules
24 cards exactly. One faction's cards plus neutrals. Max 2 copies per card, max 1 copy of a Legendary.

### 4.3 Card list (96 collectible)
Columns: Cost · Atk/HP · Rarity (C/R/E/L) · Text. Card ids are the kebab-case name.

**Neutral (32)**

| Name | Cost | A/H | R | Text |
|---|---|---|---|---|
| Lantern Sprite | 1 | 1/2 | C | — |
| Gutter Rat | 1 | 2/1 | C | — |
| Tin Squire | 1 | 1/1 | C | Ward |
| Clockwork Hatchling | 1 | 1/1 | R | Last Breath: Summon a 1/1 Cog. |
| Road Warden | 2 | 2/3 | C | — |
| Shield Novice | 2 | 1/4 | C | Guard |
| Courier Hawk | 2 | 1/1 | C | Deploy: Draw a card. |
| Tinker Apprentice | 2 | 2/2 | C | Deploy: Deal 1 damage to any target. |
| Bonfire Keeper | 2 | 1/3 | R | End of your turn: restore 1 health to all friendly characters. |
| Pit Fighter | 3 | 3/3 | C | Swift |
| Ironbark Sentinel | 3 | 2/4 | C | Guard |
| Market Alchemist | 3 | 2/3 | C | Deploy: Restore 3 health to your champion. |
| Dune Scorpion | 3 | 2/2 | R | Venom |
| Net Thrower | 3 | 2/3 | R | Deploy: Stun an enemy minion. |
| Grave Robber | 3 | 3/2 | R | Last Breath: Draw a card. |
| Alley Stalker | 3 | 3/2 | C | Veil |
| Pip, Lucky Vagabond | 3 | 2/3 | L | Deploy: Add 2 random collectible cards to your hand. |
| Caravan Guard | 4 | 3/5 | C | Guard |
| Storm Rider | 4 | 4/2 | C | Blitz |
| Lorekeeper | 4 | 3/3 | C | Deploy: Draw a card. |
| Bomb Juggler | 4 | 2/3 | R | Deploy: Deal 1 damage to all enemy minions. |
| Twinblade Duelist | 4 | 3/3 | R | Fury |
| Gravel Golem | 5 | 5/6 | C | — |
| Battle Chanter | 5 | 3/4 | R | Deploy: Give your other minions +1/+1. |
| Mirror Knight | 5 | 4/4 | E | Ward, Guard |
| Hill Giant | 6 | 6/7 | C | — |
| Warhorn Captain | 6 | 4/5 | R | Your other minions have +1 Attack. |
| Royal Executioner | 6 | 4/4 | E | Deploy: Destroy an enemy minion with 5 or more Attack. |
| Wandering Oracle | 7 | 5/5 | E | Deploy: Draw 2 cards. |
| Old Brakka, the Unbroken | 7 | 6/6 | L | Guard. Whenever this survives damage, gain +2 Attack. |
| Colossus of Slate | 8 | 8/8 | E | Guard |
| Zephyr, Skyfaring Wyrm | 9 | 8/8 | L | Deploy: Deal 2 damage to all other minions. |

**Emberkin (16)**

| Name | Cost | A/H | R | Text |
|---|---|---|---|---|
| Cinder Imp | 1 | 2/1 | C | Deploy: Deal 1 damage to the enemy champion. |
| Ash Runner | 1 | 1/1 | C | Blitz |
| Spark *(spell)* | 1 | — | C | Deal 2 damage to any target. |
| Kindle *(spell)* | 1 | — | C | Give a friendly minion +2 Attack. |
| Flamewhip Adept | 2 | 3/2 | C | — |
| Kiln Hound | 2 | 2/2 | C | Swift |
| Firebolt *(spell)* | 2 | — | C | Deal 3 damage to any target. |
| Pyre Dancer | 3 | 2/3 | R | Whenever you cast a spell, deal 1 damage to the enemy champion. |
| Scorch the Line *(spell)* | 3 | — | R | Deal 2 damage to all enemy minions. |
| Magma Brute | 4 | 4/3 | C | Last Breath: Deal 2 damage to the enemy champion. |
| Immolate *(spell)* | 4 | — | R | Deal 5 damage to any target. |
| Furnace Golem | 5 | 5/5 | R | Deploy: Deal 2 damage to any target. |
| Emberwing Drake | 6 | 5/4 | E | Blitz |
| Ignarok, the Last Flame | 7 | 6/5 | L | End of your turn: deal 2 damage to all enemies. |
| Inferno *(spell)* | 7 | — | E | Deal 4 damage to all enemy minions and 2 to the enemy champion. |
| Sunforge Titan | 8 | 7/7 | E | Deploy: Deal 3 damage to all enemy minions. |

**Verdant Circle (16)**

| Name | Cost | A/H | R | Text |
|---|---|---|---|---|
| Seedcaller | 1 | 1/2 | C | Deploy: Summon a 1/1 Sapling. |
| Nurture *(spell)* | 1 | — | C | Give a minion +1/+2. |
| Moss Tender | 2 | 2/2 | C | Deploy: Restore 3 health to any target. |
| Snare *(spell)* | 2 | — | C | Deal 2 damage to a minion and Stun it. |
| Thornback Boar | 3 | 3/4 | C | — |
| Vine Lasher | 3 | 2/4 | C | Guard. Deploy: Summon a 1/1 Sapling. |
| Overgrow *(spell)* | 3 | — | R | Gain an empty Aether crystal. |
| Rejuvenate *(spell)* | 3 | — | C | Restore 6 health to any target. Draw a card. |
| Elder Stag | 4 | 4/4 | R | Deploy: Give another friendly minion +2/+2. |
| Bloomheart Dryad | 4 | 3/4 | R | End of your turn: give a random other friendly minion +1/+1. |
| Canopy Stalker | 5 | 5/4 | R | Veil |
| Stampede *(spell)* | 5 | — | E | Summon three 2/2 Elk with Swift. |
| Ancient Treant | 6 | 5/8 | R | Guard |
| Wild Rally *(spell)* | 6 | — | E | Give your minions +2/+2. |
| Yllaria, Heart of the Grove | 7 | 5/7 | L | Deploy: Summon two 3/3 Treants with Guard. |
| Worldroot Behemoth | 9 | 9/9 | E | Guard. Deploy: Restore 6 health to your champion. |

**Tideborn (16)**

| Name | Cost | A/H | R | Text |
|---|---|---|---|---|
| Chill Touch *(spell)* | 1 | — | C | Deal 1 damage to a minion and Stun it. |
| Frostscale Minnow | 2 | 2/2 | C | Deploy: Stun an enemy minion. |
| Brine Scholar | 2 | 1/3 | C | Whenever you cast a spell, gain +1 Attack. |
| Undertow *(spell)* | 2 | — | R | Return a minion to its owner's hand. |
| Shell Guardian | 3 | 1/6 | C | Guard |
| Wave Caller | 3 | 2/3 | R | Deploy: Return an enemy minion to its owner's hand. |
| Foresight *(spell)* | 3 | — | C | Draw 2 cards. |
| Mistweaver | 4 | 3/4 | R | Your spells cost 1 less (minimum 0). |
| Riptide Elemental | 5 | 4/5 | R | Deploy: Stun all enemy minions. |
| Stormcaller Adept | 5 | 4/4 | E | Whenever you cast a spell, deal 1 damage to a random enemy. |
| Drown *(spell)* | 5 | — | R | Destroy a minion. |
| Deluge *(spell)* | 5 | — | E | Deal 2 damage to all enemy minions and Stun them. |
| Glacier Turtle | 6 | 4/8 | C | Guard |
| Nerissa, Tidemother | 6 | 4/6 | L | End of your turn: draw a card and restore 2 health to your champion. |
| Mind Tide *(spell)* | 6 | — | E | Draw 3 cards. Restore 4 health to your champion. |
| Leviathan of the Deep | 9 | 9/9 | E | Deploy: Destroy all Stunned enemy minions. |

**Hollow Court (16)**

| Name | Cost | A/H | R | Text |
|---|---|---|---|---|
| Bone Rattler | 1 | 1/1 | C | Last Breath: Summon a 1/1 Husk. |
| Crypt Bat | 1 | 1/2 | C | Leech |
| Dark Bargain *(spell)* | 1 | — | C | Destroy a friendly minion. Draw 2 cards. |
| Pallid Acolyte | 2 | 2/2 | C | Whenever another friendly minion dies, gain +1/+1. |
| Wither *(spell)* | 2 | — | C | Deal 3 damage to a minion. If it dies, summon a 1/1 Husk. |
| Corpse Collector | 3 | 2/4 | R | Whenever another friendly minion dies, deal 1 damage to the enemy champion. |
| Raise the Fallen *(spell)* | 3 | — | R | Summon three 1/1 Husks. |
| Sepulcher Knight | 4 | 4/3 | C | Last Breath: Summon two 1/1 Husks. |
| Soul Broker | 4 | 3/4 | R | Deploy: Destroy another friendly minion. If you do, gain +3/+3. |
| Siphon Life *(spell)* | 4 | — | C | Deal 3 damage to any target. Restore 3 health to your champion. |
| Doom *(spell)* | 4 | — | R | Destroy an enemy minion. Your champion takes 3 damage. |
| Dread Matron | 5 | 4/5 | R | Leech, Guard |
| Bonelord | 6 | 4/4 | E | Deploy: Fill your board with 1/1 Husks. |
| Mortis, the Twice-Dead | 6 | 6/4 | L | Last Breath: Summon Mortis Reborn (4/2). |
| Mass Grave *(spell)* | 6 | — | E | Destroy all minions. |
| Reaper of Echoes | 8 | 6/6 | E | Deploy: Destroy an enemy minion. |

**Tokens (not collectible):** Sapling 1/1 · Husk 1/1 · Cog 1/1 · Elk 2/2 Swift · Treant 3/3 Guard · Mortis Reborn 4/2 · Spare Shard (0-cost spell).

Soul Broker needs one extra DSL op: `{ op: 'ifTargetDestroyed'; then: Effect }` handled like `ifTargetDied`. Old Brakka uses the `survivedDamage` trigger.

### 4.4 Starter decks
One per faction, authored in `starterDecks.ts`: 12 faction cards + 12 neutral cards, Common and Rare only (max 2 Rares), at least 8 cards costing ≤ 2 and at most 4 costing ≥ 6. A test enforces these constraints and deck legality.

---

## 5. AI

The AI plays through the same `legalActions`/`applyAction` as the player. It never reads the player's hand or either deck's order (evaluate on a view with those hidden).

`evaluate(state, side)` =
`(ownChampionHP − enemyChampionHP) × 1.0`
`+ Σ own minions (attack × 1.2 + health × 1.0 + keyword bonus) − Σ enemy minions (same)`
`+ (ownHand − enemyHand) × 1.5 + lethal bonus (±10 000)`.
Keyword bonus: Guard 1.5, Ward 2, Venom 2, Leech 1, Veil 1, Fury = attack × 0.8.

| Level | Behavior | Used in |
|---|---|---|
| **Easy** | 30% of the time picks a random legal non-endTurn action; otherwise greedy best-eval single action. Never checks lethal. | Chapter 1, Gauntlet fights 1–2 |
| **Normal** | Greedy: repeatedly applies the single action with the best resulting eval; ends turn when no action improves eval. Random outcomes evaluated on one sample. | Chapters 2–3, Gauntlet 3–5, Daily |
| **Hard** | First runs `solver` for lethal this turn. Otherwise beam search over action sequences within the turn (beam 8, depth 10), then subtracts the player's best greedy reply. 400 ms wall-clock budget, falls back to Normal's choice. | Chapter 4, Finale, Heroic, Gauntlet 6–7 |

Mulligan: replace cards costing ≥ 4. The UI plays AI actions one at a time with a 600 ms gap, yielding to the event animator between them. The AI must always terminate its turn: after 40 actions in one turn it is forced to `endTurn`.

---

## 6. Story mode — "The Shattered Crown"

**Premise.** The Crown of Seasons kept Vael's four realms in balance. It has shattered, and each shard is twisting the realm it fell into. The player is a newly sworn Warden who must recover the four shards, then face whoever broke the crown.

**Structure.** 4 chapters × 5 encounters (3 fights, 1 elite, 1 boss) + a finale = **21 encounters**. Encounters unlock linearly. Each has: 2–4 lines of intro dialogue, 1–2 lines on victory, 1 line on defeat, an enemy champion (name, health, skill), an enemy deck, an optional modifier, and rewards. Dialogue is written in `campaign.ts` by the builder following the beats below; keep each line under 140 characters.

**Onboarding.** On first launch the player picks one of the four champions and receives that starter deck. Encounter 1 is a guided tutorial: scripted opening hands (fixed seed and deck order) and tooltip callouts for Aether, playing a card, attacking, Guard, the skill, and ending the turn.

| # | Encounter | Enemy HP / AI | Twist | Story beat |
|---|---|---|---|---|
| **Chapter 1 — The Ashen Reach** (Emberkin foes) |
| 1 | Ember Scout Rikk | 15 / Easy | Tutorial | A scout mistakes you for a looter. |
| 2 | The Kiln Pack | 20 / Easy | Enemy starts with a Kiln Hound in play | Hounds driven mad by the heat. |
| 3 | Ashmonger Dall | 25 / Easy | — | A smuggler selling shard-ash. |
| 4 | **Elite:** The Forge That Walks | 30 / Easy | *Molten Ground:* end of every turn, deal 1 damage to all minions | The shard has animated a foundry. |
| 5 | **Boss:** Pyrelord Vashk | 30 / Normal | Skill *Eruption* (2): deal 2 damage to a random enemy | Vashk will not give up the Flame Shard. |
| **Chapter 2 — The Deepwood** (Verdant foes) |
| 6 | Thicket Poachers | 25 / Normal | Neutral-only deck | Opportunists in a forest growing too fast. |
| 7 | The Hungry Grove | 25 / Normal | Enemy minions have +0/+1 | The trees themselves bar the path. |
| 8 | Stagmother Ilse | 28 / Normal | Enemy starts with 1 extra Aether crystal | A guardian who trusts no outsider. |
| 9 | **Elite:** Rootbound Colossus | 40 / Normal | *Overgrowth:* start of enemy turn, summon a Sapling | A hill that stood up. |
| 10 | **Boss:** Eldest Oak Morwen | 35 / Normal | Skill *Regrowth* (2): restore 3 to self, give a random friendly minion +1/+1 | Morwen believes endless spring is mercy. |
| **Chapter 3 — The Sunken Archive** (Tideborn foes) |
| 11 | The Drowned Librarian | 25 / Normal | Both sides draw an extra card each turn | Knowledge floods the halls. |
| 12 | Reef Wardens | 28 / Normal | Enemy starts with a Shell Guardian in play | Sentinels who never stopped guarding. |
| 13 | The Mirror Pool | 25 / Normal | Enemy plays a copy of **your** deck and champion | You fight your reflection. |
| 14 | **Elite:** The Undertow | 35 / Normal | *Cold Depths:* start of enemy turn, Stun a random player minion | The sea itself has opinions. |
| 15 | **Boss:** Archivist Sel | 35 / Hard | Skill *Redact* (2): return the lowest-cost enemy minion to its owner's hand | Sel has read how this ends and disagrees. |
| **Chapter 4 — The Hollow Court** (Hollow foes) |
| 16 | The Gravewatch | 28 / Hard | — | The dead keep the gate. |
| 17 | The Banquet of Ash | 30 / Hard | Whenever a minion dies, its owner's champion takes 1 damage | Every loss is served at the table. |
| 18 | The Twin Heralds | 20 / Hard | *Second Herald:* the first time the enemy champion would die, it returns to 20 health | Two voices, one announcement. |
| 19 | **Elite:** The Ossuary | 35 / Hard | Enemy minions have "Last Breath: Summon a 1/1 Husk" | The walls are made of soldiers. |
| 20 | **Boss:** Queen Veyra the Hollow | 40 / Hard | Skill *Tithe* (2): destroy her weakest minion; deal 3 damage to the enemy champion | She did not break the crown — she knows who did. |
| **Finale** |
| 21 | **The Crownless King** | 3 phases × 25 / Hard | Phase 1 skill *Eruption*, phase 2 *Redact*, phase 3 *Tithe*. On reaching 0 in phases 1–2 he restores to 25 and the player's champion heals 8. Board and hands persist. | The first Warden, who shattered the crown to stop serving it. |

Enemy decks: 24 cards each, authored by the builder from the matching faction + neutrals (plus up to 4 boss-only cards in `boss.ts` for encounters 5, 10, 15, 20, 21 — each boss card must use only the DSL above). Enemy decks ignore rarity and copy limits. The enemy champion uses its faction's normal skill unless the table gives one.

**Rewards.**
- First clear of a normal/elite fight: 40 gold. Boss: 100 gold + 1 pack.
- Chapter bosses 5/10/15/20 also unlock that chapter's faction champion and starter deck (if already owned: 2 packs instead).
- Finale: Legendary of the player's choice + "Crownbearer" card back (CSS variant).
- **Heroic mode** unlocks per chapter after its boss falls: enemy +10 health, Hard AI, enemy starts with +1 Aether crystal. First Heroic clear: 60 gold; Heroic boss: 1 pack + 100 shards.

---

## 7. Challenge modes

### 7.1 Trials (puzzles) — 12 hand-authored
A fixed board, hand, and Aether; no deck, no RNG. The goal is one of: **Lethal** (win this turn), **Survive** (end the turn in a state where the scripted enemy attack does not kill you), **Clear** (end the turn with no enemy minions). Unlimited retries with an instant Reset button. Each first solve: 30 gold; all 12: 1 pack.

Required themes, in order: (1) trade through a Guard then go face, (2) Fury + Kindle, (3) Venom to remove a huge Guard, (4) Ward popping with a 1-damage ping first, (5) sacrifice with Dark Bargain to draw into lethal — deck order fixed, (6) Stun vs. Guard does *not* bypass — find the real line, (7) Leviathan after Deluge clear, (8) survive by healing and making Guards, (9) Corpse Collector chain with Husks, (10) bounce your own Deploy minion to reuse it, (11) Mass Grave with Last Breath payoff, (12) exact Aether math using Mistweaver and the Spare Shard.

**Solvability gate:** `tests/sim/puzzles.test.ts` runs `solver.ts` (DFS over all action sequences within the turn) and asserts each puzzle has ≥ 1 solution and that the Normal AI's greedy line does **not** solve puzzles 4–12.

### 7.2 Gauntlet (draft run)
Pick a champion (any, even locked). Draft 24 cards over 12 picks: each pick shows 3 bundles of 2 cards (faction + neutral pool, rarity-weighted as packs); take one bundle. Then fight up to 7 AI opponents with random factions and starter-style decks (difficulty per section 5). Run ends at 7 wins or 2 losses. Rewards by wins: 0→20 gold · 1→40 · 2→60 · 3→90 · 4→120 · 5→150+pack · 6→200+pack · 7→250+2 packs. Entry is free; one active run at a time, saved between sessions.

### 7.3 Daily challenge
Seeded from the local date (`YYYY-MM-DD` hashed). Deterministically picks: a pre-built deck for the player (one of the starters plus 4 seeded random swaps), an enemy faction on Normal AI, and one modifier from the encounter twist pool. First win each day: 50 gold. Shows a streak counter.

### 7.4 Quests and achievements
- **Quests:** up to 3 active; one new quest per local day (first launch grants 3). Pool of 12, e.g. "Win 2 battles" (40g), "Play 15 spells" (40g), "Deal 30 damage to enemy champions" (50g), "Win with each of two factions" (60g). One reroll per day.
- **Achievements:** 20, each granting 25–100 shards. Examples: clear each chapter, clear each chapter on Heroic, 7-win Gauntlet, solve all Trials, own every Common, own a full faction, win with 1 health left, win by turn 6, win by fatigue, play 6 minions on one board, 7-day Daily streak.
- Progress is tracked by feeding battle `GameEvent`s into `meta/progress.ts` reducers — the engine knows nothing about quests.

---

## 8. Collection and economy

| Item | Rule |
|---|---|
| **Gold** | Earned from story, challenges, quests. Spent on packs. |
| **Pack** | 100 gold. 5 cards from all 96. Per-card odds: C 70%, R 22%, E 6.5%, L 1.5%. At least one card is Rare or better. Pity: a Legendary is guaranteed if none appeared in the last 19 packs. |
| **Duplicates** | Copies beyond the deck limit (2, or 1 for Legendary) convert automatically to shards. |
| **Shards** | Disenchant value C 5 · R 20 · E 100 · L 400. Craft cost C 30 · R 80 · E 300 · L 1200. Any owned card can be disenchanted; any collectible can be crafted. |
| **Decks** | Up to 12 saved decks. Starter decks are read-only but can be copied. |

Pack opening uses a dedicated RNG seeded from `save.rngCounter` (incremented per pack), never `Math.random`, so results are reproducible in tests.

Pacing target: finishing the story without Heroic yields ~1 700 gold and 5 packs — roughly 22 packs total — enough for one refined deck, not the full collection. Heroic, Gauntlet, Daily, and quests carry the long tail.

### Save data

```ts
interface SaveData {
  version: 1
  createdAt: string
  gold: number; shards: number
  collection: Record<CardId, number>
  decks: Deck[]                      // { id, name, champion, cards: CardId[] }
  champions: FactionId[]             // unlocked
  campaign: { cleared: number[]; heroicCleared: number[] }
  trials: number[]                   // solved ids
  gauntlet: GauntletRun | null
  daily: { lastWin: string | null; streak: number }
  quests: { active: QuestState[]; lastGranted: string; rerolledOn: string | null }
  achievements: Record<string, number>   // progress; complete when ≥ goal
  stats: { wins: number; losses: number; packsOpened: number; packsSinceLegendary: number }
  rngCounter: number
  battle: { config: GameConfig; state: GameState; context: BattleContext } | null   // resume
  settings: { sound: boolean; volume: number; animSpeed: 1 | 2; reducedMotion: boolean }
}
```

- Stored under `localStorage['wov.save']`, written through one `saveGame()` function, debounced 250 ms, flushed on `visibilitychange`/`pagehide`.
- `loadGame()` validates shape; on a corrupt save it backs the raw string up to `wov.save.corrupt` and starts fresh. A `migrations` array is in place from day one even though only v1 exists.
- Settings screen offers **Export save** (copyable base64 string + download) and **Import save** (paste, validated, confirm before overwrite), and **Reset progress** (type-to-confirm).

---

## 9. UI and UX

### 9.1 Screens
Title → Home (Story, Challenges, Collection, Shop, Quests, Settings; shows gold, shards, quest badges, "Resume battle" if one is saved) → Campaign map (chapter tabs, 5 nodes each, locked/cleared/heroic states) → Encounter intro (dialogue, enemy info, twist, deck picker) → **Battle** → Result (rewards, quest progress, next/retry). Plus Collection, Deck Builder, Shop, Pack Opening, Challenges hub, Trial, Gauntlet draft/run, Daily, Quests & Achievements, Settings.

Routing is hash-based (`#/campaign/2`) so back/forward and refresh work. A battle in progress blocks navigation behind a "Concede?" confirm.

### 9.2 Battle layout
- **Portrait (phone, default below 700 px wide):** top to bottom — enemy champion bar (portrait, health, Aether, hand count, deck count) · enemy board row · player board row · player champion bar with skill button and End Turn · player hand as an overlapping fan pinned to the bottom. Board rows hold 6 minions at ≥ 52 px wide on a 360 px viewport.
- **Landscape (laptop):** same vertical order, centered at max 1100 px wide, with a battle log panel on the right and the End Turn button at the right edge between the boards.
- Use `100dvh`, `env(safe-area-inset-*)`, `touch-action: manipulation`, and disable text selection and long-press callouts on the battle screen. Minimum tap target 44 px.

### 9.3 Interaction (tap-first)
1. Tap a hand card → it lifts and shows full text; valid targets or the board glow. Unaffordable cards are dimmed and show why on tap.
2. Minion card: tap the board (or a gap between minions to choose position) to play. Targeted Deploy: then tap a target; a Cancel chip is always visible.
3. Spell: tap a glowing target, or tap the "Cast" drop zone for untargeted spells.
4. Attack: tap a ready minion (green border) → legal targets glow red → tap one.
5. Skill: tap the skill button → target if needed.
6. Long-press (phone) or hover/right-click (laptop) on any card or minion opens a detail popup with keyword explanations.
7. Drag-and-drop with pointer events is an optional layer over the same actions; a drag shorter than 8 px counts as a tap.
8. End Turn turns gold when no actions remain. Keyboard on laptop: `E` end turn, `Esc` cancel, `1–9` select hand card.

The UI only ever dispatches entries from `legalActions(state)`; highlight logic is derived from that list, not re-implemented.

### 9.4 Animation
`anim.ts` consumes the `GameEvent[]` from each action sequentially: card fly-in, attack lunge, damage number pop, shake on hit, fade on death, draw slide, heal sparkle. Durations 150–400 ms, halved at 2× speed, replaced by instant state swaps under `prefers-reduced-motion` or the setting. Input is locked while the queue plays; the rendered state is the post-event snapshot for each step so the board never shows a future state.

### 9.5 Visual design
- Dark slate table, parchment card faces. Faction colors: Emberkin `#d9542b`, Verdant `#4c9a52`, Tideborn `#3b8fc4`, Hollow `#8a5fb5`, Neutral `#9a8f7a`. Rarity gem: grey / blue / purple / gold.
- **Card art from game-icons.net:** every card, token, champion, and boss declares `art: { icon, hue? }`, where `icon` is a game-icons name chosen to depict that specific card (e.g. a scorpion for Dune Scorpion). No two collectible cards share an icon. `cardArt.tsx` renders the icon large over a faction gradient with a soft glow and a deterministic background pattern seeded by card id.
- A build script (`scripts/build-icons.ts`) reads `@iconify-json/game-icons`, extracts only the icons referenced by card data into `src/ui/art/icons.ts`, and fails if any referenced name does not exist. Do not import the whole set into the bundle.
- **Attribution is required by the licence:** a Credits screen (linked from Settings) and `README.md` state "Icons from game-icons.net by Lorc, Delapouite and contributors, licensed CC BY 3.0", with a link. Keep the licence note in `icons.ts` too.
- Stats in bold corner badges (Attack left, Health right, cost top-left). Damaged health in red, buffed in green. Keywords get small icon chips on minions: Guard = heavy shield frame, Ward = gold shimmer ring, Veil = 60% opacity with mist, Stun = blue frost overlay.
- System font stack only.

### 9.6 Audio
`audio.ts` synthesizes short WebAudio effects (card play, hit, death, heal, draw, turn start, victory, defeat, pack open, rarity sting). AudioContext is created on first user gesture. Mute and volume in settings; default on, volume 50%. No music.

### 9.7 PWA
`manifest.webmanifest` (standalone, portrait-preferred, SVG icon) and a small hand-written `sw.js` that precaches the built assets (cache name includes the build hash; old caches deleted on activate). Service worker registers only in production builds.

---

## 10. Testing and verification gates

| Suite | What it must prove |
|---|---|
| **Rules unit tests** | One test per keyword, per trigger type, per DSL op; resolution order cases (simultaneous deaths, Last Breath chains, aura removal on death, Ward vs. Venom, Veil vs. area damage, full board, full hand, fatigue, both champions dying). |
| **Card tests** | Table-driven: every one of the 96 cards and every token/boss card is played or triggered at least once in a minimal scenario and asserts its text. |
| **Data lint** | Every card's rules text is *generated* from its DSL by `describe(card)` and shown in the UI, so text and behavior cannot drift. Lint: unique ids, unique icon per collectible card, costs 0–10, starter/enemy deck legality, every referenced card id exists. |
| **Fuzz** | 2 000 games of random legal actions with random decks: no throw, no effect-cap hit, game always ends, invariants hold after every action (board ≤ 6, hand ≤ 9, health ≤ max, Aether 0–10, no dead minion on board). |
| **Determinism** | Same seed and actions ⇒ deep-equal state; state survives `JSON.parse(JSON.stringify())` mid-game and continues identically. |
| **Balance sim** | Normal AI vs Normal AI, every starter deck pairing × 200 games: each pairing 35–65% win rate, first-player win rate 45–58%, median game length 7–14 turns per side. Tune card numbers until it passes, and record final numbers in `BALANCE.md`. |
| **Campaign beatability** | Hard AI piloting each starter deck vs each of the 21 encounters × 50 games: encounters 1–5 ≥ 60% best-deck win rate; 6–20 between 25% and 80%; finale ≥ 15%. Adjust enemy health/decks to fit. |
| **Puzzles** | Section 7.1 solvability gate. |
| **Meta tests** | Pack odds over 100 000 seeded cards within ±1% of spec; pity works; duplicate conversion; craft/disenchant round trips; deck validation; save migrate/corrupt/import/export; quest and achievement reducers. |
| **E2E (Playwright)** | At 390×844 (touch) and 1366×768 (mouse): new game → pick champion → complete tutorial by taps only → reward screen → open a pack → build and save a deck → reload mid-battle and resume. No console errors; no horizontal scroll; all tap targets ≥ 44 px on the battle screen. Screenshot each screen at both sizes for manual review. |

`npm run verify` runs typecheck, lint, all Vitest suites, build, and e2e. The game is done only when it passes.

---

## 11. Build order

Each milestone ends with its gate green before the next begins. Commit per milestone.

1. **Scaffold** — Vite + Preact + TS strict, Vitest, Playwright config, CI workflow, empty `verify` passing.
2. **Engine core** — types, RNG, turn loop, playing minions, combat, keywords, death phase, fatigue, mulligan. *Gate: rules unit tests.*
3. **Effect DSL + all cards** — interpreter, selectors, triggers, auras, `describe()`, all 96 cards + tokens. *Gate: card tests, data lint, fuzz, determinism.*
4. **AI** — evaluate, three levels, solver. *Gate: AI never throws or stalls in 500 AI-vs-AI games; balance sim passes (tune cards now, before UI).*
5. **Battle UI** — board, hand, tap interactions, event animator, mulligan, result screen, portrait + landscape, battle resume. *Gate: a full battle vs Normal AI by taps only in e2e at both viewports.*
6. **Meta** — save system, Home, Collection, Deck Builder, Shop, Pack Opening. *Gate: meta tests.*
7. **Story** — campaign data, modifiers, boss skills and cards, multi-phase finale, dialogue, tutorial, rewards, Heroic. *Gate: campaign beatability sim.*
8. **Challenges** — Trials, Gauntlet, Daily, quests, achievements. *Gate: puzzle solvability, reducers tested.*
9. **Polish** — card art, audio, settings, keyword help, reduced motion, PWA, GitHub Pages deploy. *Gate: full `npm run verify`, screenshots reviewed at both sizes.*

---

## 12. Known traps (read before coding)

- **Don't write per-card code.** If a card can't be expressed in the DSL, extend the DSL with a tested op — never special-case an id in the engine.
- **Don't store derived values.** Effective stats and costs come from `auras.ts` every time; storing them causes stale-aura bugs when the source dies.
- **Don't resolve triggers recursively.** Queue them. Recursion breaks ordering and overflows on chains.
- **Don't let the UI compute legality.** It filters `legalActions`.
- **Don't animate from state diffs.** Animate from events with per-step snapshots.
- **Don't use `Math.random` or `Date` in `engine/` or pack generation.** Lint rule forbids both in those folders.
- **Don't use `100vh` on mobile**, hover-only tooltips, or drag-only actions.
- **Ids, not indices, for entities.** Minions get a stable `EntityId` at creation; board indices shift when things die mid-resolution.
- **Save after every battle action**, but write the save through one debounced function so a burst of AI actions doesn't thrash `localStorage`.
- **Balance before UI.** Card numbers in this plan are a starting point; the balance and beatability sims are the authority. Change numbers, not rules, to pass them.

---

## 13. Definition of done

- `npm run verify` passes from a clean clone.
- On a 390 px-wide touch viewport and a 1366 px mouse viewport, a new player can: pick a champion, finish the tutorial, clear Chapter 1, open packs, craft a card, build a deck, solve a Trial, complete a Gauntlet run, play the Daily, and claim a quest — and every step survives a page reload.
- All 21 encounters, 12 Trials, 96 cards, 4 champions, 20 achievements, and 12 quests exist and are reachable.
- The built site works offline after one visit and is deployed to GitHub Pages.
- `README.md` covers how to run, test, and deploy; `BALANCE.md` records the final simulation numbers.

---

## 14. Kickoff prompt

> Implement the game specified in `PLAN.md` in full, following the build order in section 11.
> Do not stop between milestones; run each milestone's gate and fix failures before moving on.
> Where the plan leaves authoring to you (starter and enemy deck lists, boss-only cards,
> dialogue, puzzle layouts, quest and achievement lists, the icon chosen for each card), make the content and
> validate it with the tests the plan names. Where simulation gates fail, tune card or
> encounter numbers and record the changes in `BALANCE.md`. Finish only when
> `npm run verify` passes and section 13 is satisfied; report anything that is not.
