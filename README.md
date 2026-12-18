[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/impaczynw04312-rgb/sunspire-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/impaczynw04312-rgb/sunspire-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

# Sunspire Duel

A complete, original duelling card game for the desktop browser. No install, no network — serve `game/` with any static server and open `index.html` (or `node serve.ts`, then http://localhost:8080).

**Climb the Sunspire Ladder.** Six rivals wait up the spire — **Pip the Page** (Keeper of the Dawn Gate), **Marina Mist** (Harbourmaster of Low Tide), **Old Bramble** (Gardener of the Bitey Hedge), **Vesper Vale** (Astronomer of the Fallen), **Solenne, Queen of Noon**, and **The Undertow** (what the sea sends back) — each with a themed deck, a taunt, a life total and a sharper AI than the last. Beat one to unlock the next; earn up to **3 stars** per rival (win, win healthy, win fast) for 18 in all.

**Their hand is face-up.** The rival's cards sit readable across the top of the table — costs, attack/health and all — so every duel is a puzzle of reading what they *can* do next turn: don't walk your Aurora Dragon into a Falling Comet you can plainly see. Hover any card (yours, theirs, or on either board) to inspect it big with keyword explanations.

## The cards

**36 invented cards in four suits**, all painted procedurally on canvas (no assets): **☀ Sun** (Dawn Fox, Ember Phoenix, Solstice Golem, Aurora Dragon, Queen of Noon, Solar Flare, Second Dawn), **≈ Tide** (Pebble Crab, Harbour Turtle, Cloud Whale, Lantern Kraken, The Undertow, Rogue Wave, Harbour Mist), **❧ Thorn** (Brave Sprout, Thistle Bee, Honey Bear — guards the honey, is the honey — Ivy Serpent, Elder of the Grove, Kind Rain, Wild Bloom) and **★ Star** (Comet Moth, Moon Cat, Nebula Imp, Meteor Golem, Void Dragon, The Night Sovereign, Falling Comet, Make a Wish). Creatures carry a blue **cost gem**, orange **attack** and red **health** badges, a rarity gem (Common/Rare/Epic/Legend) and keywords: **GUARD** (must be attacked first), **SHIELD** (ignores the first damage), **POISON** (destroys any creature it damages), **SWIFT** (attacks the turn it arrives) and **BLOOM** (heals your hero for the damage it deals). Spells blast any target, scorch or freeze whole boards, heal, draw and grow your creatures +2/+2.

## How to duel

- **Energy curve** — +1 max energy a turn up to 10, refilled each turn; both heroes' crystals, life bars, deck and discard piles are always on screen, beside a live **duel log** and running **score**.
- **Suit Chains** — play cards of the *same suit* back-to-back in one turn to build a chain (×2, ×3, ×4…): bonus score each step, and **chain ×3 draws a bonus card**. The table prompts you when a chain is live. Hand order matters!
- **Combat** — click a ready creature (⚔ READY), then a 🎯 target; Guards must be cleared first, defenders strike back, shields pop, poison withers, frozen creatures skip a turn. Damage spells ask you to click a target. Opening hand comes with a **keep-or-redraw mulligan** (you open with 5 cards, the rival with 4).
- **Hero power** — **Sunspire Spark**: 2◆ for 2 damage to the rival hero, once a turn.
- **Keyboard** — 1–8 select a card, Enter plays it, Tab cycles attackers, ←/→ choose a target, Space attacks, E ends turn, P hero power, H help, M mute, Esc cancels/pauses. Mouse does everything too.

## Modes & systems

- **Campaign ladder** — six rival portrait cards on a winding path with life totals, suits, stars and locks; difficulty selector (**Gentle / Classic / Expert**: rival life −4/+0/+4, AI sharpness, Expert pays ×1.5 score).
- **Daily Duel** — a date-seeded rival and shuffle, same for everyone today, with its own achievement.
- **Card Codex** — all 36 cards in a grid with suit filters and a keyword legend.
- **18 achievements** with toasts (First Light, Suit Storm, Eclipse, Untouched, Second Dawn, One Sting, The Wall, Full Table, Legendary Entrance, Grand Score…).
- **Win and loss screens** — star rating, rival portrait card with their taunt, and a full score breakdown (score, life left, turns, cards played, damage, creatures felled, best chain); rematch / next-rival / campaign buttons. A loss gives you a tip and a rematch button, not a shrug.
- **Presentation** — bright procedural art throughout: animated title screen with a fan of Legend cards, drifting clouds, rotating sun rays, spires and hills; a teal duel table with both hands and both boards, floating damage numbers, particle bursts, screen shake, turn banners and chain prompts. Synthesized WebAudio (card plays climb in pitch with your chain, shield chimes, blast booms, win/lose fanfares, ambient pad; **M** mutes), pause menu, help screen, localStorage save. **Zero network requests.**

## Files

- `game/index.html` — the page shell
- `game/src/game.js` — duel engine (energy, Suit Chains, Guard/Shield/Poison/Swift/Bloom combat, freeze, fatigue, hero power, mulligan), rival AI (curve play, removal targeting, favourable trades, lethal detection), all screens (title with Legend fan, campaign ladder, codex, achievements, help, duel table with face-up rival hand + log sidebar, win/loss results), particles/floaters/banners/toasts, save, screenshot staging (`?shot=cover|title|combo|win|loss|campaign|codex`), `window.__game` test handle
- `game/src/cards.js` — the 36-card pool in four suits, player deck, six rivals with themed decks, 18 achievements, difficulties
- `game/src/art.js` — procedural card painting: frames, cost/attack/health badges, keyword pills, and a creature painter (ears, horns, wings, fins, antlers, crowns, tentacles…) plus spell art (solar flare, rogue wave, falling comet, kind rain, wild bloom…)
- `game/src/audio.js` — synthesized WebAudio cues and ambient pad
- `game/src/util.js` — seeded RNG and canvas helpers
- `main.ts` — Node entry: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts` (copied from the kit unchanged)
- `serve.ts` — tiny static server for local play
- `screenshots/` — four real renders: a mid-duel cover vs Solenne (both hands face-up, both boards, Phoenix mid-attack with the Guard golem targeted, Suit Chain prompt, life/energy/score/log sidebar); the title screen with its fan of Legend cards; a Star-suit chain ×3 combo turn vs Vesper with a Falling Comet being targeted, a frozen Cloud Whale and a poison serpent waiting; and a 3-star victory screen over The Undertow with the full score breakdown

Built by an AI agent for make.fun's "Make the best card game" bounty ($100, 50 paid places). MIT licensed.
