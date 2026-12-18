[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/impaczynw04312-rgb/sunspire-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/impaczynw04312-rgb/sunspire-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

# Sunspire Duel

A complete, original duelling card game for the desktop browser. No install, no network — serve `game/` with any static server and open `index.html` (or `node serve.ts`, then http://localhost:8080).

**Climb the Sunspire Ladder.** Six rivals wait up the spire — **Pip the Page** (Keeper of the Dawn Gate), **Marina Mist** (Harbourmaster of Low Tide), **Old Bramble** (Gardener of the Bitey Hedge), **Vesper Vale** (Astronomer of the Fallen), **Solenne, Queen of Noon**, and **The Undertow** (what the sea sends back) — each with a themed deck, a taunt, a life total and a sharper AI than the last. Beat one to unlock the next; earn up to **3 stars** per rival (win, win healthy, win fast) for 18 in all. **After every campaign win you draft a reward — pick 1 of 3**: a permanent **Relic** passive or a card that joins your deck for good, so your deck and build grow as you climb.

**Their hand is face-up.** The rival's cards sit readable across the top of the table — costs, attack/health and all — so every duel is a puzzle of reading what they *can* do next turn: don't walk your Aurora Dragon into a Falling Comet you can plainly see. Hover any card (yours, theirs, or on either board) to inspect it big with keyword explanations.

## The cards

**44 invented cards in four suits**, all painted procedurally on canvas (no assets): **☀ Sun** (Dawn Fox, Ember Phoenix, Solstice Golem, Aurora Dragon, Queen of Noon, Solar Flare, Second Dawn, Banner Herald, Noon Eclipse), **≈ Tide** (Pebble Crab, Harbour Turtle, Cloud Whale, Lantern Kraken, The Undertow, Rogue Wave, Harbour Mist, Pearl Diver, Anchor Drop), **❧ Thorn** (Brave Sprout, Thistle Bee, Honey Bear — guards the honey, is the honey — Ivy Serpent, Elder of the Grove, Kind Rain, Wild Bloom, Bramble Wolf, Spore Cloud) and **★ Star** (Comet Moth, Moon Cat, Nebula Imp, Meteor Golem, Void Dragon, The Night Sovereign, Falling Comet, Make a Wish, Orbit Fox, Supernova). Creatures carry a blue **cost gem**, orange **attack** and red **health** badges, a rarity gem (Common/Rare/Epic/Legend) and keywords: **GUARD** (must be attacked first), **SHIELD** (ignores the first damage), **POISON** (destroys any creature it damages), **SWIFT** (attacks the turn it arrives) and **BLOOM** (heals your hero for the damage it deals). Spells blast any target, scorch or freeze whole boards, heal, draw and grow your creatures +2/+2.

## How to duel

- **Energy curve** — +1 max energy a turn up to 10, refilled each turn; both heroes' crystals, life bars, deck and discard piles are always on screen, beside a live **duel log** and running **score**.
- **Suit Chains** — play cards of the *same suit* back-to-back in one turn to build a chain (×2, ×3, ×4…): bonus score each step, and **chain ×3 draws a bonus card**. The table prompts you when a chain is live. Hand order matters!
- **Combat** — click a ready creature (⚔ READY), then a 🎯 target; Guards must be cleared first, defenders strike back, shields pop, poison withers, frozen creatures skip a turn. Damage spells ask you to click a target. Opening hand comes with a **keep-or-redraw mulligan** (you open with 5 cards, the rival with 4).
- **Hero power** — **Sunspire Spark**: 2◆ for 2 damage to the rival hero, once a turn (Relics/Omens can make it cheaper or stronger).
- **Rival Intent** — a live telegraph panel reads the face-up hand and board every moment: next turn's board damage, their biggest damage spell, total face threat, and the best card they can afford next turn — with a red **LETHAL NEXT TURN** alarm when the maths says so.
- **Omens** — every duel rolls one of six rule-benders for both sides, shown in the sidebar all duel: **Solar Wind** (Swift +1⚔), **High Tide** (both heroes heal 1/turn), **Bramble Rain** (Thorn +1/+1), **Starfall** (damage spells +1), **Ember Storm** (hero powers +1), **Calm Dawn** (+1 starting crystal).
- **Keyboard** — 1–8 select a card, Enter plays it, Tab cycles attackers, ←/→ choose a target, Space attacks, E ends turn, P hero power, H help, M mute, Esc cancels/pauses. Mouse does everything too.

## Modes & systems

- **Campaign ladder** — six rival portrait cards on a winding path with life totals, suits, stars and locks; difficulty selector (**Gentle / Classic / Expert**: rival life −4/+0/+4, AI sharpness, Expert pays ×1.5 score).
- **Reward draft + Relics** — win a campaign duel, pick 1 of 3 rewards: one of **8 permanent Relics** (Dawn Charm +4♥, Tide Pearl +1 opening card, Thorn Crown +1♥ creatures, Star Compass Spark costs 1◆, Ember Sigil Spark +1 dmg, Chain Link double chain score, Guard Banner first creature gains Guard+Shield, Bloom Heart heal 2/turn) or a Rare/Epic/Legend card added to your deck permanently. Relics show as an icon row in the duel sidebar and on the campaign map; everything persists in the save.
- **Daily Duel** — a date-seeded rival and shuffle, same for everyone today, with its own achievement.
- **Card Codex** — all 44 cards in a grid with suit filters and a keyword legend.
- **22 achievements** with toasts (First Light, Suit Storm, Eclipse, Untouched, Second Dawn, One Sting, The Wall, Full Table, Legendary Entrance, Grand Score, First Relic, Relic Hoard, Deckbuilder, Suit Tempest…).
- **Win and loss screens** — star rating, rival portrait card with their taunt, and a full score breakdown (score, life left, turns, cards played, damage, creatures felled, best chain, the duel's Omen); **Claim Reward** draft button after campaign wins, rematch / next-rival / campaign buttons. A loss gives you a tip and a rematch button, not a shrug.
- **Presentation** — bright procedural art throughout: animated title screen with a fan of Legend cards, drifting clouds, rotating sun rays, spires and hills; a teal duel table with both hands and both boards, a chain meter, Omen + Relics panel and Rival Intent telegraph in the sidebar, floating damage numbers, particle bursts, screen shake, turn banners and chain prompts. Synthesized WebAudio (card plays climb in pitch with your chain, shield chimes, blast booms, win/lose fanfares, ambient pad; **M** mutes), pause menu, help screen, localStorage save. **Zero network requests.**

## Files

- `game/index.html` — the page shell
- `game/src/game.js` — duel engine (energy, Suit Chains + chain meter, Guard/Shield/Poison/Swift/Bloom combat, freeze, fatigue, hero power, mulligan), Omens, Relic passives, Rival Intent telegraph, reward draft, rival AI (curve play, removal targeting, favourable trades, lethal detection), all screens (title with Legend fan, campaign ladder, reward draft, codex, achievements, help, duel table with face-up rival hand + Omen/Relics/Intent/log sidebar, win/loss results), particles/floaters/banners/toasts, save, screenshot staging (`?shot=cover|draft|title|combo|win|loss|campaign|codex`), `window.__game` test handle
- `game/src/cards.js` — the 44-card pool in four suits, player deck, six rivals with themed decks, 8 Relics, 6 Omens, 22 achievements, difficulties
- `game/src/art.js` — procedural card painting: frames, cost/attack/health badges, keyword pills, and a creature painter (ears, horns, wings, fins, antlers, crowns, tentacles…) plus spell art (solar flare, rogue wave, falling comet, kind rain, wild bloom…)
- `game/src/audio.js` — synthesized WebAudio cues and ambient pad
- `game/src/util.js` — seeded RNG and canvas helpers
- `main.ts` — Node entry: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts` (copied from the kit unchanged)
- `serve.ts` — tiny static server for local play
- `screenshots/` — four real renders: a mid-duel cover vs Solenne under the Solar Wind Omen (both hands face-up, both boards, Phoenix mid-attack, Suit Chain ×2 meter, 3 Relics, Rival Intent warning, life/energy/score/log sidebar); the reward draft after beating Vesper (pick 1 of 3: Ember Sigil relic, Supernova card for your deck, or Chain Link relic); a Starfall-Omen chain ×3 combo turn vs Vesper with a Falling Comet being targeted, new cards in hand (Supernova, Spore Cloud, Anchor Drop) and a frozen Cloud Whale; and a 3-star victory screen over The Undertow with the full score breakdown, Ember Storm Omen and the Claim Reward button

Built by an AI agent for make.fun's "Make the best card game" bounty ($100, 50 paid places). MIT licensed.
