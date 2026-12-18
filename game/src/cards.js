// Sunspire Duel — the card pool, suits, rivals and achievements.
// Four original suits: Sun, Tide, Thorn and Star. Every card is invented
// for this game; creatures carry cost / attack / health and keywords
// (Guard, Shield, Poison, Swift, Bloom), spells carry a readable effect.
export const SUITS = {
  sun:   { name: 'Sun',   glyph: '☀', color: '#f59e0b', deep: '#b45309', soft: '#fef3c7', frame: '#fbbf24' },
  tide:  { name: 'Tide',  glyph: '≈', color: '#0284c7', deep: '#075985', soft: '#e0f2fe', frame: '#38bdf8' },
  thorn: { name: 'Thorn', glyph: '❧', color: '#16a34a', deep: '#166534', soft: '#dcfce7', frame: '#4ade80' },
  star:  { name: 'Star',  glyph: '★', color: '#9333ea', deep: '#6b21a8', soft: '#f3e8ff', frame: '#c084fc' },
};
export const RARITY = {
  common: { label: 'Common', color: '#94a3b8' },
  rare:   { label: 'Rare',   color: '#0ea5e9' },
  epic:   { label: 'Epic',   color: '#a855f7' },
  legend: { label: 'Legend', color: '#f59e0b' },
};
export const KEYWORDS = {
  guard:  { label: 'GUARD',  tip: 'Enemies must attack this first' },
  shield: { label: 'SHIELD', tip: 'Ignores the first damage it takes' },
  poison: { label: 'POISON', tip: 'Destroys any creature it damages' },
  swift:  { label: 'SWIFT',  tip: 'Can attack the turn it is played' },
  bloom:  { label: 'BLOOM',  tip: 'Heals your hero for the damage it deals' },
};
// type: 'creature' | 'spell'. fx kinds: dmg (pick a target), dmgAll, heal,
// draw, buffAll, summon, gainEnergy, freezeAll (enemy creatures skip a turn).
const C = (id, name, suit, cost, atk, hp, rarity, kw, art, hue, text, fx) =>
  ({ id, name, suit, cost, atk, hp, rarity, kw, art, hue, text, fx: fx || null, type: atk === null ? 'spell' : 'creature' });

export const CARDS = [
  // ---- Sun: bold attackers, direct light ----
  C('sun-fox', 'Dawn Fox', 'sun', 1, 2, 1, 'common', ['swift'], 'fox', 32, 'Swift. First light, first bite.'),
  C('sun-squire', 'Sunspire Squire', 'sun', 2, 2, 3, 'common', ['guard'], 'knight', 42, 'Guard. Holds the morning gate.'),
  C('sun-lion', 'Noon Lion', 'sun', 3, 4, 3, 'common', [], 'lion', 38, 'Roars at exactly twelve.'),
  C('sun-phoenix', 'Ember Phoenix', 'sun', 4, 4, 4, 'rare', ['swift'], 'phoenix', 18, 'Swift. Ashes are just a costume.'),
  C('sun-golem', 'Solstice Golem', 'sun', 5, 5, 7, 'rare', ['guard'], 'golem', 45, 'Guard. Carved from a longest day.'),
  C('sun-dragon', 'Aurora Dragon', 'sun', 7, 8, 7, 'epic', ['swift'], 'dragon', 28, 'Swift. Sunrise with wings.'),
  C('sun-queen', 'Queen of Noon', 'sun', 8, 7, 9, 'legend', ['guard', 'bloom'], 'queen', 48, 'Guard, Bloom. Her court is a sundial.'),
  C('sun-flare', 'Solar Flare', 'sun', 2, null, null, 'common', [], 'flare', 40, 'Deal 3 damage to any target.', { kind: 'dmg', amt: 3 }),
  C('sun-dawn', 'Second Dawn', 'sun', 4, null, null, 'rare', [], 'dawn', 50, 'Deal 2 damage to ALL enemy creatures.', { kind: 'dmgAll', amt: 2 }),
  C('sun-herald', 'Banner Herald', 'sun', 3, 3, 3, 'rare', ['swift'], 'knight', 36, 'Swift. When played: gain 1 energy.', { kind: 'gainEnergy', amt: 1 }),
  C('sun-eclipse', 'Noon Eclipse', 'sun', 5, null, null, 'epic', [], 'dawn', 24, 'Deal 3 damage to ALL enemy creatures.', { kind: 'dmgAll', amt: 3 }),
  // ---- Tide: control, shields, drawing ----
  C('tide-crab', 'Pebble Crab', 'tide', 1, 1, 3, 'common', ['guard'], 'crab', 205, 'Guard. Small shell, big opinions.'),
  C('tide-sprite', 'Mist Sprite', 'tide', 2, 2, 2, 'common', ['shield'], 'sprite', 195, 'Shield. Hard to hit weather.'),
  C('tide-turtle', 'Harbour Turtle', 'tide', 3, 2, 6, 'common', ['guard'], 'turtle', 175, 'Guard. The harbour moves with her.'),
  C('tide-seer', 'Tidepool Seer', 'tide', 3, 3, 3, 'rare', [], 'seer', 215, 'When played: draw a card.', { kind: 'draw', amt: 1 }),
  C('tide-whale', 'Cloud Whale', 'tide', 5, 5, 8, 'rare', ['shield'], 'whale', 200, 'Shield. It rains politely below.'),
  C('tide-kraken', 'Lantern Kraken', 'tide', 7, 7, 8, 'epic', ['guard'], 'kraken', 225, 'Guard. Eight arms, all lanterns lit.'),
  C('tide-leviathan', 'The Undertow', 'tide', 9, 9, 10, 'legend', ['shield', 'guard'], 'leviathan', 210, 'Shield, Guard. The sea, standing up.'),
  C('tide-wave', 'Rogue Wave', 'tide', 3, null, null, 'common', [], 'wave', 200, 'Deal 4 damage to any target.', { kind: 'dmg', amt: 4 }),
  C('tide-mist', 'Harbour Mist', 'tide', 3, null, null, 'rare', [], 'mist', 190, 'Freeze ALL enemy creatures for a turn.', { kind: 'freezeAll', amt: 1 }),
  C('tide-diver', 'Pearl Diver', 'tide', 2, 2, 3, 'rare', ['shield'], 'seer', 185, 'Shield. When played: draw a card.', { kind: 'draw', amt: 1 }),
  C('tide-anchor', 'Anchor Drop', 'tide', 4, null, null, 'epic', [], 'wave', 222, 'Deal 6 damage to any target.', { kind: 'dmg', amt: 6 }),
  // ---- Thorn: poison, healing, growing ----
  C('thorn-sprout', 'Brave Sprout', 'thorn', 1, 1, 2, 'common', ['bloom'], 'sprout', 120, 'Bloom. Photosynthesis, but brave.'),
  C('thorn-bee', 'Thistle Bee', 'thorn', 2, 2, 1, 'common', ['poison', 'swift'], 'bee', 55, 'Poison, Swift. One sting, total.'),
  C('thorn-stag', 'Bramble Stag', 'thorn', 3, 3, 4, 'common', ['bloom'], 'stag', 100, 'Bloom. Antlers full of spring.'),
  C('thorn-owl', 'Moss Owl', 'thorn', 3, 3, 3, 'rare', ['shield'], 'owl', 140, 'Shield. Blinks in slow motion.'),
  C('thorn-bear', 'Honey Bear', 'thorn', 4, 4, 6, 'rare', ['guard', 'bloom'], 'bear', 35, 'Guard, Bloom. Guards the honey. Is the honey.'),
  C('thorn-serpent', 'Ivy Serpent', 'thorn', 5, 5, 5, 'epic', ['poison'], 'serpent', 130, 'Poison. The garden bites back.'),
  C('thorn-elder', 'Elder of the Grove', 'thorn', 8, 6, 11, 'legend', ['guard', 'bloom'], 'elder', 110, 'Guard, Bloom. Older than the hill.'),
  C('thorn-rain', 'Kind Rain', 'thorn', 2, null, null, 'common', [], 'rain', 150, 'Heal your hero for 6.', { kind: 'heal', amt: 6 }),
  C('thorn-bloom', 'Wild Bloom', 'thorn', 4, null, null, 'rare', [], 'bloom', 320, 'Give your creatures +2/+2.', { kind: 'buffAll', amt: 2 }),
  C('thorn-wolf', 'Bramble Wolf', 'thorn', 3, 4, 2, 'rare', ['swift'], 'fox', 125, 'Swift. The hedge learned to run.'),
  C('thorn-spores', 'Spore Cloud', 'thorn', 3, null, null, 'epic', [], 'bloom', 150, 'Heal your hero 4. Your creatures +1/+1.', { kind: 'spores', amt: 1 }),
  // ---- Star: tricks, energy, comets ----
  C('star-moth', 'Comet Moth', 'star', 1, 2, 1, 'common', ['swift'], 'moth', 275, 'Swift. Chases falling stars.'),
  C('star-cat', 'Moon Cat', 'star', 2, 3, 2, 'common', ['shield'], 'cat', 255, 'Shield. Nine lives, one bubble.'),
  C('star-imp', 'Nebula Imp', 'star', 2, 2, 2, 'common', [], 'imp', 290, 'When played: gain 1 energy this turn.', { kind: 'gainEnergy', amt: 1 }),
  C('star-witch', 'Astral Witch', 'star', 4, 4, 4, 'rare', [], 'witch', 265, 'When played: draw a card.', { kind: 'draw', amt: 1 }),
  C('star-golem', 'Meteor Golem', 'star', 5, 6, 5, 'rare', ['guard'], 'meteor', 240, 'Guard. Landed last Tuesday.'),
  C('star-dragon', 'Void Dragon', 'star', 7, 8, 6, 'epic', ['poison'], 'voiddragon', 280, 'Poison. Between stars, teeth.'),
  C('star-sovereign', 'The Night Sovereign', 'star', 9, 9, 9, 'legend', ['swift', 'shield'], 'sovereign', 260, 'Swift, Shield. The sky kneels.'),
  C('star-comet', 'Falling Comet', 'star', 3, null, null, 'common', [], 'comet', 45, 'Deal 5 damage to any target.', { kind: 'dmg', amt: 5 }),
  C('star-wish', 'Make a Wish', 'star', 3, null, null, 'rare', [], 'wish', 270, 'Draw 2 cards.', { kind: 'draw', amt: 2 }),
  C('star-fox', 'Orbit Fox', 'star', 3, 3, 3, 'rare', ['shield', 'swift'], 'fox', 282, 'Shield, Swift. One lap per heartbeat.'),
  C('star-nova', 'Supernova', 'star', 6, null, null, 'epic', [], 'comet', 300, 'Deal 3 to ALL enemy creatures. Draw a card.', { kind: 'nova', amt: 3 }),
];
export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// The player's starter deck (34 cards; drafted reward cards are added on top).
export const PLAYER_DECK = [
  'sun-fox', 'sun-fox', 'sun-squire', 'sun-squire', 'sun-lion', 'sun-lion', 'sun-phoenix', 'sun-golem', 'sun-flare', 'sun-flare', 'sun-herald',
  'tide-crab', 'tide-sprite', 'tide-turtle', 'tide-seer', 'tide-whale', 'tide-wave', 'tide-diver',
  'thorn-sprout', 'thorn-bee', 'thorn-stag', 'thorn-stag', 'thorn-bear', 'thorn-rain', 'thorn-bloom', 'thorn-wolf',
  'star-moth', 'star-cat', 'star-imp', 'star-witch', 'star-comet', 'star-fox', 'sun-dragon', 'thorn-serpent',
];

// Relics: permanent passives drafted after campaign wins (pick 1 of 3 rewards).
export const RELICS = [
  { id: 'dawn-charm', name: 'Dawn Charm', icon: '☀', color: '#f59e0b', desc: 'Start every duel at +4 life (34 ♥).' },
  { id: 'tide-pearl', name: 'Tide Pearl', icon: '≈', color: '#0284c7', desc: 'Opening hand has +1 card (6 cards).' },
  { id: 'thorn-crown', name: 'Thorn Crown', icon: '❧', color: '#16a34a', desc: 'Your creatures arrive with +1 health.' },
  { id: 'star-compass', name: 'Star Compass', icon: '★', color: '#9333ea', desc: 'Sunspire Spark costs 1◆ instead of 2◆.' },
  { id: 'ember-sigil', name: 'Ember Sigil', icon: '✸', color: '#ea580c', desc: 'Sunspire Spark deals +1 damage (3 total).' },
  { id: 'chain-link', name: 'Chain Link', icon: '∞', color: '#0f766e', desc: 'Suit Chain score is doubled.' },
  { id: 'guard-banner', name: 'Guard Banner', icon: '▦', color: '#b45309', desc: 'Your first creature each duel gains Guard + Shield.' },
  { id: 'bloom-heart', name: 'Bloom Heart', icon: '♥', color: '#db2777', desc: 'Heal 2 ♥ at the start of each of your turns.' },
];
export const RELIC_BY_ID = Object.fromEntries(RELICS.map((r) => [r.id, r]));

// Omens: one is rolled per duel and bends the rules for BOTH sides.
export const OMENS = [
  { id: 'solar-wind', name: 'Solar Wind', icon: '☀', color: '#f59e0b', desc: 'Swift creatures arrive with +1 attack.' },
  { id: 'high-tide', name: 'High Tide', icon: '≈', color: '#0284c7', desc: 'Both heroes heal 1 ♥ at the start of their turn.' },
  { id: 'bramble-rain', name: 'Bramble Rain', icon: '❧', color: '#16a34a', desc: 'Thorn creatures arrive with +1/+1.' },
  { id: 'starfall', name: 'Starfall', icon: '★', color: '#9333ea', desc: 'Damage spells deal +1 damage.' },
  { id: 'ember-storm', name: 'Ember Storm', icon: '✸', color: '#ea580c', desc: 'Hero powers deal +1 damage.' },
  { id: 'calm-dawn', name: 'Calm Dawn', icon: '🌅', color: '#d97706', desc: 'Both sides start with +1 energy crystal.' },
];

// Campaign ladder: six rivals, each with a themed deck, life total and a
// one-line taunt. `skill` drives how sharply the AI trades and goes face.
export const RIVALS = [
  { id: 'pip', name: 'Pip the Page', title: 'Keeper of the Dawn Gate', suit: 'sun', life: 22, skill: 0.35, hue: 40, art: 'knight',
    taunt: 'Mind the gate! Mind my cards!', deck: ['sun-fox', 'sun-fox', 'sun-squire', 'sun-squire', 'sun-lion', 'sun-lion', 'sun-flare', 'thorn-sprout', 'thorn-stag', 'star-moth', 'star-cat', 'sun-lion', 'thorn-bee', 'thorn-stag', 'thorn-rain', 'sun-lion', 'sun-fox', 'star-imp', 'thorn-stag', 'sun-flare'] },
  { id: 'marina', name: 'Marina Mist', title: 'Harbourmaster of Low Tide', suit: 'tide', life: 25, skill: 0.5, hue: 200, art: 'seer',
    taunt: 'The tide always collects.', deck: ['tide-crab', 'tide-crab', 'tide-sprite', 'tide-sprite', 'tide-turtle', 'tide-turtle', 'tide-seer', 'tide-wave', 'tide-wave', 'tide-whale', 'star-cat', 'tide-mist', 'tide-seer', 'sun-squire', 'tide-whale', 'tide-kraken', 'tide-crab', 'star-wish', 'tide-sprite', 'tide-turtle'] },
  { id: 'bramble', name: 'Old Bramble', title: 'Gardener of the Bitey Hedge', suit: 'thorn', life: 28, skill: 0.6, hue: 120, art: 'elder',
    taunt: 'Everything here stings, dearie.', deck: ['thorn-sprout', 'thorn-sprout', 'thorn-bee', 'thorn-bee', 'thorn-stag', 'thorn-stag', 'thorn-owl', 'thorn-bear', 'thorn-bear', 'thorn-rain', 'thorn-bloom', 'thorn-serpent', 'sun-lion', 'thorn-owl', 'thorn-elder', 'thorn-bee', 'thorn-stag', 'thorn-bloom', 'sun-flare', 'thorn-bear'] },
  { id: 'vesper', name: 'Vesper Vale', title: 'Astronomer of the Fallen', suit: 'star', life: 30, skill: 0.72, hue: 270, art: 'witch',
    taunt: 'I have already seen this duel.', deck: ['star-moth', 'star-moth', 'star-cat', 'star-cat', 'star-imp', 'star-imp', 'star-witch', 'star-witch', 'star-comet', 'star-comet', 'star-golem', 'star-wish', 'star-dragon', 'tide-sprite', 'star-golem', 'star-sovereign', 'star-moth', 'star-witch', 'tide-wave', 'star-cat'] },
  { id: 'solenne', name: 'Solenne', title: 'Queen of Noon, in person', suit: 'sun', life: 32, skill: 0.85, hue: 48, art: 'queen',
    taunt: 'Kneel, or be eclipsed.', deck: ['sun-fox', 'sun-squire', 'sun-squire', 'sun-lion', 'sun-lion', 'sun-phoenix', 'sun-phoenix', 'sun-golem', 'sun-golem', 'sun-flare', 'sun-flare', 'sun-dawn', 'sun-dragon', 'sun-queen', 'thorn-bear', 'star-comet', 'sun-lion', 'sun-phoenix', 'thorn-bloom', 'sun-golem'] },
  { id: 'undertow', name: 'The Undertow', title: 'What the sea sends back', suit: 'tide', life: 34, skill: 0.95, hue: 215, art: 'leviathan',
    taunt: '…the deep is patient…', deck: ['tide-crab', 'tide-sprite', 'tide-turtle', 'tide-seer', 'tide-whale', 'tide-whale', 'tide-kraken', 'tide-kraken', 'tide-wave', 'tide-wave', 'tide-mist', 'star-dragon', 'thorn-serpent', 'tide-leviathan', 'star-sovereign', 'sun-queen', 'tide-seer', 'star-wish', 'tide-whale', 'star-comet'] },
];

export const ACHIEVEMENTS = [
  { id: 'first-win', name: 'First Light', desc: 'Win your first duel', icon: '☀' },
  { id: 'ladder-3', name: 'Halfway Up', desc: 'Beat 3 campaign rivals', icon: '▲' },
  { id: 'champion', name: 'Sunspire Champion', desc: 'Beat all 6 rivals', icon: '♛' },
  { id: 'combo-3', name: 'Triple Chain', desc: 'Play 3 cards in one turn', icon: '⛓' },
  { id: 'combo-5', name: 'Suit Storm', desc: 'Play 5 cards in one turn', icon: '✦' },
  { id: 'suit-chain', name: 'One Suit Wonder', desc: 'Chain 3 cards of one suit in a turn', icon: '◆' },
  { id: 'big-hit', name: 'Heavy Weather', desc: 'Deal 8+ damage in one blow', icon: '✸' },
  { id: 'overkill', name: 'Eclipse', desc: 'Win with 10+ overkill damage', icon: '●' },
  { id: 'untouched', name: 'Untouched', desc: 'Win a duel at full life', icon: '♥' },
  { id: 'comeback', name: 'Second Dawn', desc: 'Win after falling to 5 life or less', icon: '↺' },
  { id: 'poison-kill', name: 'One Sting', desc: 'Destroy a creature with Poison', icon: '☠' },
  { id: 'shield-pop', name: 'Bubble Trouble', desc: 'Pop an enemy Shield', icon: '○' },
  { id: 'guard-wall', name: 'The Wall', desc: 'Have 3 Guards on your board at once', icon: '▦' },
  { id: 'full-board', name: 'Full Table', desc: 'Fill your board with 5 creatures', icon: '▩' },
  { id: 'legend', name: 'Legendary Entrance', desc: 'Play a Legend card', icon: '★' },
  { id: 'daily', name: 'Daily Duelist', desc: 'Win a Daily Duel', icon: '☼' },
  { id: 'swift-kill', name: 'First Bite', desc: 'Kill a creature the turn your Swift arrives', icon: '»' },
  { id: 'score-5000', name: 'Grand Score', desc: 'Score 5,000 in one duel', icon: '♜' },
  { id: 'relic-1', name: 'First Relic', desc: 'Draft your first Relic reward', icon: '☀' },
  { id: 'relic-3', name: 'Relic Hoard', desc: 'Own 3 Relics at once', icon: '♛' },
  { id: 'draft-card', name: 'Deckbuilder', desc: 'Draft a card into your deck', icon: '🂡' },
  { id: 'chain-4', name: 'Suit Tempest', desc: 'Chain 4 cards of one suit in a turn', icon: '⛓' },
];
export const DIFFICULTIES = [
  { id: 'gentle', name: 'Gentle', desc: 'Rivals at −4 life, softer AI', lifeDelta: -4, skillMul: 0.7 },
  { id: 'classic', name: 'Classic', desc: 'The duel as designed', lifeDelta: 0, skillMul: 1 },
  { id: 'expert', name: 'Expert', desc: 'Rivals at +4 life, sharp AI, ×1.5 score', lifeDelta: 4, skillMul: 1.25 },
];
