// Sunspire Duel — a complete original duelling card game for the desktop
// browser. Sail the Nine Ports: nine rivals (Pip the Page to the Eclipse
// Sovereign), each with a themed deck and a face-up hand you can read and
// plan around. 72 invented cards across four suits (Sun / Tide / Thorn /
// Star, 18 each) — creatures with cost / attack / health and nine keywords
// (Guard, Shield, Poison, Swift, Bloom, Rally, Armor, Frenzy, Echo), plus
// blasts, frost, summons, mirror wishes and discounts — all painted
// procedurally on canvas. Play same-suit cards back-to-back to build a Suit
// Chain for score and a bonus draw at x3; spend a growing energy curve and
// a hero power; watch the duel log, life bars, deck/discard piles and
// floating damage. After every campaign win, draft 1 of 3 rewards: a
// permanent Relic passive (14 to collect) or a card added to your deck.
// Every duel rolls one of 12 weather Omens that bends the rules for both
// sides (with matching rain / snow / ember / leaf / star weather on the
// table), and a Rival Intent telegraph reads their face-up hand and board
// to warn of next turn's damage, biggest spell and best play (red LETHAL
// alarm included). Nine-port campaign map with stars and unlocks, a
// Deckbuilder (30-40 cards, curve + suit analytics, max 2 copies / 1
// Legend), a 72-card collection codex with seen-card progress, season rank
// and win-streak record panel, date-seeded Daily Duel, three difficulties,
// 30 achievements, opening-hand mulligan, synthesized WebAudio, full
// keyboard + mouse play and a localStorage save. Zero network requests.
import { CARDS, CARD_BY_ID, PLAYER_DECK, RIVALS, ACHIEVEMENTS, DIFFICULTIES, SUITS, KEYWORDS, RELICS, RELIC_BY_ID, OMENS } from './cards.js';
import { drawCard, drawCardBack, paintArt } from './art.js';
import { audioInit, setMuted, isMuted, sfx } from './audio.js';
import { mulberry32, hashStr, clamp, rr, panel, text, textShadow, wrap, pill, star, heart, gem } from './util.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let scale = 1, offX = 0, offY = 0;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  canvas.style.width = window.innerWidth + 'px';
  canvas.style.height = window.innerHeight + 'px';
  scale = Math.min(canvas.width / W, canvas.height / H);
  offX = (canvas.width - W * scale) / 2;
  offY = (canvas.height - H * scale) / 2;
}
window.addEventListener('resize', resize); resize();

// ---------------- save ----------------
const SAVE_KEY = 'sunspire-duel-v1';
let save = { unlocked: 1, stars: {}, wins: 0, losses: 0, bestScore: 0, achievements: [], difficulty: 'classic', dailyWins: [], muted: false, duels: 0,
  relics: [], extraCards: [], drafts: 0, customDeck: null, seenCards: [], streak: 0, bestStreak: 0 };
const hasRelic = (id) => save.relics.includes(id);
const playerDeckIds = () => {
  if (Array.isArray(save.customDeck)) {
    const ids = save.customDeck.filter((id) => CARD_BY_ID[id]);
    if (ids.length >= 30 && ids.length <= 40) return ids;
  }
  return [...PLAYER_DECK, ...save.extraCards.filter((id) => CARD_BY_ID[id])];
};
const totalStars = () => Object.values(save.stars).reduce((a, b) => a + b, 0);
const SEASON_RANKS = [[0, 'Deckhand'], [3, 'Harbour Runner'], [7, 'Tide Captain'], [12, 'Spire Knight'], [18, 'Noon Admiral'], [24, 'Eclipse Champion']];
function seasonRank() {
  const st = totalStars();
  let cur = SEASON_RANKS[0], next = null;
  for (const r of SEASON_RANKS) { if (st >= r[0]) cur = r; else { next = r; break; } }
  return { name: cur[1], stars: st, maxStars: RIVALS.length * 3, nextAt: next ? next[0] : null, nextName: next ? next[1] : null };
}
function markSeen(id) {
  if (!id || save.seenCards.includes(id)) return;
  save.seenCards.push(id);
  if (save.seenCards.length >= 36) unlock('collector-36');
}
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s) save = { ...save, ...s }; } catch (e) { /* fresh save */ }
setMuted(!!save.muted);
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* private mode */ } }
const difficulty = () => DIFFICULTIES.find((d) => d.id === save.difficulty) || DIFFICULTIES[1];

// ---------------- global UI state ----------------
let screen = 'title'; // title | campaign | codex | deckbuilder | achievements | help | duel | result | draft
let codexPage = 0;
let deckSuit = 'sun';
let deckEdit = null; // working copy while in the Deckbuilder
let draft = null; // {choices:[{kind:'relic'|'card', id}], rivalIdx, picked}
let buttons = [];
let mouse = { x: -99, y: -99 };
let toasts = []; // {title, desc, until}
let codexFilter = 'all';
let helpReturn = 'title';
let duel = null;
let result = null;
let duelSeq = 0;
const now = () => performance.now() / 1000;

function toast(title, desc) { toasts.push({ title, desc, until: now() + 4.2 }); }
function unlock(id) {
  if (save.achievements.includes(id)) return;
  const a = ACHIEVEMENTS.find((x) => x.id === id); if (!a) return;
  save.achievements.push(id); persist();
  toast(`🏆 ${a.name}`, a.desc); sfx.ach();
  if (duel) duel.newAchievements.push(a);
}

// ---------------- duel engine ----------------
let uidSeq = 1;
function makeInst(cardId) {
  const def = CARD_BY_ID[cardId];
  return { uid: uidSeq++, def, atk: def.atk, hp: def.hp, maxHp: def.hp,
    shield: def.kw.includes('shield'), frozen: 0, sick: !def.kw.includes('swift'), attacked: false, justPlayed: false };
}
function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
function newSide(life, deckIds, rng) {
  return { life, maxLife: life, deck: shuffle(deckIds.slice(), rng), hand: [], board: [],
    discard: 0, energy: 0, maxEnergy: 0, fatigue: 0, heroPowerUsed: false, discount: 0 };
}
function startDuel(rivalIdx, opts = {}) {
  const rival = RIVALS[rivalIdx];
  const diff = difficulty();
  const seed = opts.seed !== undefined ? opts.seed : (Math.random() * 1e9) | 0;
  const rng = mulberry32(seed);
  duelSeq++;
  const omen = opts.omen ? OMENS.find((o) => o.id === opts.omen) || OMENS[0] : OMENS[(rng() * OMENS.length) | 0];
  duel = {
    id: duelSeq, rival, rivalIdx, daily: !!opts.daily, seed, rng, omen,
    player: newSide(30 + (hasRelic('dawn-charm') ? 4 : 0), playerDeckIds(), rng),
    enemy: newSide(Math.max(10, rival.life + diff.lifeDelta), rival.deck, rng),
    bannerUsed: false, rewardClaimed: false, lensUsed: false, medalTurn: -1,
    heroShield: hasRelic('ward-stone'),
    turn: 0, phase: 'mulligan', score: 0, log: [], floaters: [], particles: [],
    selectedHand: -1, selectedAttacker: -1, targetingSpell: -1, targetCursor: 0,
    chainSuit: null, chain: 0, cardsThisTurn: 0, suitCounts: {},
    banner: null, shake: 0, heroFlash: { player: 0, enemy: 0 },
    stats: { played: 0, damage: 0, kills: 0, maxChain: 0, lowestLife: 30, overkill: 0 },
    newAchievements: [], aiBusy: false, mulliganUsed: false,
  };
  if (omen.id === 'calm-dawn') { duel.player.maxEnergy = 1; duel.enemy.maxEnergy = 1; }
  if (hasRelic('anchor-charm')) duel.player.maxEnergy += 1;
  const opening = 5 + (hasRelic('tide-pearl') ? 1 : 0) + (omen.id === 'spring-tide' ? 1 : 0);
  for (let i = 0; i < opening; i++) drawCardTo(duel.player, true); // you open with 5 (+1 Tide Pearl / Spring Tide), rival with 4 (+1)
  for (let i = 0; i < 4 + (omen.id === 'spring-tide' ? 1 : 0); i++) drawCardTo(duel.enemy, true);
  if (hasRelic('seed-pouch')) {
    const sprout = makeInst('thorn-sprout'); sprout.sick = false;
    duel.player.board.push(sprout);
    log('❀ Seed Pouch: a Brave Sprout starts on your board!');
  }
  if (duel.heroShield) log('◈ Ward Stone: the first damage to your hero is ignored.');
  log(`⚔ Duel vs ${rival.name} — ${rival.title}`);
  log(`${omen.icon} Omen: ${omen.name} — ${omen.desc}`);
  if (save.relics.length) log(`Relics: ${save.relics.map((id) => RELIC_BY_ID[id]?.icon || '?').join(' ')} (${save.relics.length} active)`);
  log('Their hand is face-up. Watch the Intent warning!');
  screen = 'duel'; result = null;
  announce(`Duel against ${rival.name}. Choose to keep your opening hand or redraw.`);
}
function announce(s) { if (statusEl) statusEl.textContent = s; }
function log(s) { if (!duel) return; duel.log.push(s); if (duel.log.length > 40) duel.log.shift(); }
function banner(s, color = '#f59e0b', dur = 1.5) { if (duel) duel.banner = { s, color, until: now() + dur }; }
function floater(x, y, s, color, size = 30) {
  if (!duel) return;
  duel.floaters.push({ x, y, s, color, size, born: now() });
}
function burst(x, y, color, n = 22, speed = 190) {
  if (!duel) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.85);
    duel.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, born: now(), life: 0.55 + Math.random() * 0.5, color, r: 2.5 + Math.random() * 4 });
  }
}
function drawCardTo(side, silent = false) {
  if (side.deck.length === 0) {
    side.fatigue++;
    side.life -= side.fatigue;
    log(`🌀 Fatigue! ${side === duel.player ? 'You take' : 'Rival takes'} ${side.fatigue} damage (empty deck).`);
    checkEnd(); return null;
  }
  const id = side.deck.pop();
  if (side.hand.length >= 8) { side.discard++; log(`🔥 Hand full — ${CARD_BY_ID[id].name} burned!`); return null; }
  side.hand.push(makeInst(id));
  markSeen(id);
  if (!silent && side === duel.player) sfx.draw();
  return id;
}
function addScore(n, why) {
  if (!duel) return;
  const mul = save.difficulty === 'expert' ? 1.5 : 1;
  duel.score += Math.round(n * mul);
  if (why) log(`✦ +${Math.round(n * mul)} score — ${why}`);
  if (duel.score >= 5000) unlock('score-5000');
}
const sideName = (side) => side === duel.player ? 'You' : duel.rival.name;
const other = (side) => side === duel.player ? duel.enemy : duel.player;

function beginTurn(side) {
  side.maxEnergy = Math.min(10, side.maxEnergy + 1);
  side.energy = side.maxEnergy;
  if (duel.omen.id === 'high-tide' && side.life > 0 && side.life < side.maxLife) {
    side.life = Math.min(side.maxLife, side.life + 1);
    log(`≈ High Tide: ${sideName(side)} heal${side === duel.player ? '' : 's'} 1 ♥.`);
  }
  if (side === duel.player && hasRelic('bloom-heart') && side.life > 0 && side.life < side.maxLife) {
    const healed = Math.min(2, side.maxLife - side.life);
    side.life += healed;
    log(`♥ Bloom Heart heals you ${healed} ♥ (life ${side.life}).`);
    const p = heroPos(side); floater(p.x, p.y - 40, `+${healed} ♥`, '#db2777', 28);
  }
  side.heroPowerUsed = false;
  for (const m of side.board) { m.attacked = false; m.justPlayed = false; if (m.sick) m.sick = false; }
  if (duel.turn > 0 || side === duel.enemy) drawCardTo(side);
  // frozen creatures thaw at the start of their owner's turn after skipping
  for (const m of side.board) if (m.frozen > 0) m.frozen--;
}
function playerTurnStart() {
  duel.turn++;
  duel.phase = 'player';
  duel.chain = 0; duel.chainSuit = null; duel.cardsThisTurn = 0; duel.suitCounts = {};
  duel.selectedHand = -1; duel.selectedAttacker = -1; duel.targetingSpell = -1;
  beginTurn(duel.player);
  banner(`YOUR TURN ${duel.turn}`, '#16a34a', 1.1);
  log(`— Turn ${duel.turn}: your move (energy ${duel.player.energy}) —`);
  sfx.turn();
  checkEnd();
}
function endPlayerTurn() {
  if (!duel || duel.phase !== 'player') return;
  duel.phase = 'enemy'; duel.selectedHand = -1; duel.selectedAttacker = -1; duel.targetingSpell = -1;
  banner(`${duel.rival.name.toUpperCase()}'S TURN`, '#dc2626', 1.1);
  log(`— ${duel.rival.name}'s turn —`);
  const id = duel.id;
  setTimeout(() => { if (duel && duel.id === id && duel.phase === 'enemy') aiTurn(); }, 650);
}

// ---- playing cards ----
function effCost(side, inst) {
  let c = inst.def.cost - (side.discount || 0);
  if (side === duel.player && inst.def.type === 'spell' && hasRelic('star-lens') && !duel.lensUsed) c -= 1;
  return Math.max(0, c);
}
function canPlay(side, inst) {
  if (side.energy < effCost(side, inst)) return 'Not enough energy';
  if (inst.def.type === 'creature' && side.board.length >= 5) return 'Board is full (5)';
  return null;
}
const isPlayerSpellDiscount = (side, def) =>
  side === duel.player && def.type === 'spell' && hasRelic('star-lens') && !duel.lensUsed;
function playCard(side, handIdx, target) {
  const inst = side.hand[handIdx];
  if (!inst || canPlay(side, inst)) return false;
  const def = inst.def;
  const paid = effCost(side, inst);
  if (side.discount) { log(`✧ Discount: ${def.name} costs ${paid}◆ instead of ${def.cost}◆.`); side.discount = 0; }
  if (isPlayerSpellDiscount(side, def)) { duel.lensUsed = true; log(`✧ Star Lens: ${def.name} costs 1◆ less.`); }
  side.energy -= paid;
  side.hand.splice(handIdx, 1);
  const isPlayer = side === duel.player;
  log(`${isPlayer ? '🃏 You play' : '🃏 ' + duel.rival.name + ' plays'} ${def.name} (${def.cost}◆ ${SUITS[def.suit].glyph})`);
  if (isPlayer) {
    duel.stats.played++;
    duel.cardsThisTurn++;
    duel.suitCounts[def.suit] = (duel.suitCounts[def.suit] || 0) + 1;
    if (duel.chainSuit === def.suit) duel.chain++; else { duel.chainSuit = def.suit; duel.chain = 1; }
    duel.stats.maxChain = Math.max(duel.stats.maxChain, duel.chain);
    addScore(40 + def.cost * 20);
    if (duel.chain >= 2) {
      addScore(50 * duel.chain * (hasRelic('chain-link') ? 2 : 1),
        `Suit Chain ×${duel.chain} (${SUITS[def.suit].name})${hasRelic('chain-link') ? ' ⛓ doubled' : ''}`);
      banner(`SUIT CHAIN ×${duel.chain}!`, SUITS[def.suit].color, 1.2);
      burst(512, 300, SUITS[def.suit].color, 30, 240);
      if (duel.chain === 3) { log('⛓ Chain ×3 — draw a bonus card!'); drawCardTo(side); unlock('suit-chain'); }
      if (duel.chain === 4 && hasRelic('chain-crown')) { log('♛ Chain Crown: chain ×4 draws too!'); drawCardTo(side); }
      if (duel.chain >= 4) unlock('chain-4');
      if (duel.chain >= 5) unlock('chain-5');
    }
    if (duel.cardsThisTurn === 3) unlock('combo-3');
    if (duel.cardsThisTurn === 5) unlock('combo-5');
    if (def.rarity === 'legend') unlock('legend');
    sfx.play(duel.chain);
  }
  if (def.type === 'creature') {
    inst.justPlayed = true;
    inst.sick = !def.kw.includes('swift');
    // Omen + Relic arrival bonuses (real stat changes, logged)
    if (duel.omen.id === 'solar-wind' && def.kw.includes('swift')) { inst.atk += 1; log(`☀ Solar Wind: ${def.name} arrives at ${inst.atk}⚔.`); }
    if (duel.omen.id === 'bramble-rain' && def.suit === 'thorn') { inst.atk += 1; inst.hp += 1; inst.maxHp += 1; log(`❧ Bramble Rain: ${def.name} grows +1/+1.`); }
    if (duel.omen.id === 'monsoon' && def.suit === 'tide') { inst.atk += 1; inst.hp += 1; inst.maxHp += 1; log(`🌧 Monsoon: ${def.name} grows +1/+1.`); }
    if (duel.omen.id === 'golden-hour' && def.suit === 'sun') { inst.atk += 1; log(`🌇 Golden Hour: ${def.name} arrives at ${inst.atk}⚔.`); }
    if (duel.omen.id === 'meteor-shower' && def.suit === 'star' && !inst.shield) { inst.shield = true; log(`☄ Meteor Shower: ${def.name} arrives with Shield.`); }
    if (isPlayer && hasRelic('thorn-crown')) { inst.hp += 1; inst.maxHp += 1; log(`❧ Thorn Crown: ${def.name} +1 ♥.`); }
    if (isPlayer && hasRelic('sun-medal') && duel.medalTurn !== duel.turn) {
      duel.medalTurn = duel.turn; inst.atk += 1; inst.hp += 1; inst.maxHp += 1;
      log(`◎ Sun Medal: ${def.name} gains +1/+1 (first creature this turn).`);
    }
    if (isPlayer && hasRelic('guard-banner') && !duel.bannerUsed) {
      duel.bannerUsed = true;
      if (!inst.def.kw.includes('guard')) inst.bonusGuard = true;
      inst.shield = true;
      log(`▦ Guard Banner: ${def.name} gains Guard + Shield!`);
    }
    side.board.push(inst);
    if (def.kw.includes('rally')) {
      const others = side.board.filter((m) => m !== inst);
      for (const m of others) m.atk += 1;
      if (others.length) log(`⚑ Rally! ${def.name} rallies ${others.length} creature(s): +1⚔ each.`);
    }
    if (isPlayer) {
      sfx.summon();
      if (side.board.length >= 5) unlock('full-board');
      if (side.board.filter(isGuard).length >= 3) unlock('guard-wall');
    }
    if (def.fx) applyFx(side, def, target, inst);
  } else {
    side.discard++;
    applyFx(side, def, target, null);
  }
  checkEnd();
  return true;
}
// target: {kind:'hero', side} | {kind:'minion', side, inst}
function applyFx(side, def, target, sourceInst) {
  const foe = other(side), isPlayer = side === duel.player;
  const fx = def.fx; if (!fx) return;
  const spellBonus = duel.omen.id === 'starfall' ? 1 : 0; // Starfall omen
  if ((fx.kind === 'dmg' || fx.kind === 'frost') && target) {
    if (spellBonus) log(`★ Starfall: ${def.name} deals +1 damage!`);
    dealDamage(side, target, fx.amt + spellBonus, def.name);
    if (fx.amt + spellBonus >= 5) sfx.blast(); else sfx.hit();
    if (fx.kind === 'frost' && target.kind === 'minion' && target.side.board.includes(target.inst)) {
      target.inst.frozen = 2;
      log(`❄ ${target.inst.def.name} is frozen solid!`);
      sfx.shield();
    }
  } else if (fx.kind === 'buffOne') {
    const m = target && target.kind === 'minion' ? target.inst
      : side.board.slice().sort((a, b) => b.atk - a.atk)[0];
    if (m) {
      m.atk += fx.amt; m.hp += fx.amt; m.maxHp += fx.amt;
      if (fx.shield) m.shield = true;
      log(`✦ ${def.name}: ${m.def.name} gains +${fx.amt}/+${fx.amt}${fx.shield ? ' and Shield' : ''} (now ${m.atk}⚔/${m.hp}♥)!`);
      sfx.heal();
      const p = minionPos(side, m); if (p) { floater(p.x, p.y - 60, `+${fx.amt}/+${fx.amt}`, '#f59e0b', 26); burst(p.x, p.y, '#fde047', 16, 140); }
    } else log(`✦ ${def.name} fizzles — no friendly creature.`);
  } else if (fx.kind === 'summon') {
    let made = 0;
    for (let i = 0; i < fx.amt && side.board.length < 5; i++) {
      const tok = makeInst(fx.id);
      tok.sick = !tok.def.kw.includes('swift');
      if (duel.omen.id === 'bramble-rain' && tok.def.suit === 'thorn') { tok.atk += 1; tok.hp += 1; tok.maxHp += 1; }
      if (duel.omen.id === 'monsoon' && tok.def.suit === 'tide') { tok.atk += 1; tok.hp += 1; tok.maxHp += 1; }
      if (isPlayer && hasRelic('thorn-crown')) { tok.hp += 1; tok.maxHp += 1; }
      side.board.push(tok); made++;
      markSeen(fx.id);
    }
    log(`⚑ ${def.name} summons ${made}× ${CARD_BY_ID[fx.id].name}!`);
    if (isPlayer && made >= 2) unlock('summon-2');
    if (isPlayer && side.board.length >= 5) unlock('full-board');
    sfx.summon();
  } else if (fx.kind === 'dmgRandom') {
    sfx.blast(); duel.shake = Math.max(duel.shake, 0.35);
    for (let i = 0; i < fx.hits; i++) {
      if (duel.phase === 'over') break;
      const pool = [...foe.board.map((m) => ({ kind: 'minion', side: foe, inst: m })), { kind: 'hero', side: foe }];
      const tg = pool[(duel.rng() * pool.length) | 0];
      log(`☄ Meteor ${i + 1}/${fx.hits} falls on ${tg.kind === 'hero' ? sideName(foe) : tg.inst.def.name}!`);
      dealDamage(side, tg, fx.amt + spellBonus, def.name);
    }
  } else if (fx.kind === 'echoHand') {
    if (foe.hand.length && side.hand.length < 8) {
      const copy = foe.hand[(duel.rng() * foe.hand.length) | 0].def;
      side.hand.push(makeInst(copy.id));
      markSeen(copy.id);
      log(`🪞 Mirror Wish: ${sideName(side)} cop${isPlayer ? 'y' : 'ies'} ${copy.name} from the face-up hand!`);
    } else { drawCardTo(side); log(`🪞 Mirror Wish: nothing to copy — draw a card instead.`); }
    sfx.draw();
  } else if (fx.kind === 'discount') {
    side.discount = (side.discount || 0) + fx.amt;
    for (let i = 0; i < (fx.draw || 0); i++) drawCardTo(side);
    log(`✧ ${def.name}: draw ${fx.draw || 0}, next card costs ${fx.amt}◆ less.`);
    sfx.draw();
  } else if (fx.kind === 'atkAll' || fx.kind === 'shieldAll') {
    for (const m of side.board) {
      if (fx.kind === 'atkAll') m.atk += fx.amt;
      else { m.shield = true; m.hp += fx.amt; m.maxHp += fx.amt; }
    }
    log(fx.kind === 'atkAll'
      ? `⚑ ${def.name}: your creatures gain +${fx.amt}⚔!`
      : `🛡 ${def.name}: your creatures gain Shield and +${fx.amt}♥!`);
    sfx.heal();
    for (const m of side.board) { const p = minionPos(side, m); if (p) burst(p.x, p.y, fx.kind === 'atkAll' ? '#fde047' : '#7dd3fc', 12, 120); }
  } else if (fx.kind === 'healDraw') {
    const healed = Math.min(fx.amt, side.maxLife - side.life);
    side.life += healed;
    for (let i = 0; i < (fx.draw || 0); i++) drawCardTo(side);
    log(`💚 ${def.name}: ${sideName(side)} heal${isPlayer ? '' : 's'} ${healed} and draw${isPlayer ? '' : 's'} ${fx.draw || 0}.`);
    sfx.heal();
    const p = heroPos(side); floater(p.x, p.y - 40, `+${healed} ♥`, '#16a34a', 32);
  } else if (fx.kind === 'dmgAll' || fx.kind === 'nova') {
    log(`☀ ${def.name} scorches all enemy creatures for ${fx.amt + spellBonus}!${spellBonus ? ' (★ Starfall +1)' : ''}`);
    sfx.blast(); duel.shake = Math.max(duel.shake, 0.35);
    for (const m of foe.board.slice()) dealDamage(side, { kind: 'minion', side: foe, inst: m }, fx.amt + spellBonus, def.name);
    if (fx.kind === 'nova') { drawCardTo(side); log(`★ ${sideName(side)} draw${isPlayer ? '' : 's'} a card from the Supernova.`); }
  } else if (fx.kind === 'spores') {
    const healed = Math.min(4, side.maxLife - side.life);
    side.life += healed;
    for (const m of side.board) { m.atk += fx.amt; m.hp += fx.amt; m.maxHp += fx.amt; }
    log(`🌸 Spore Cloud: heal ${healed} ♥, your creatures +${fx.amt}/+${fx.amt}!`);
    sfx.heal();
    for (const m of side.board) { const p = minionPos(side, m); if (p) { floater(p.x, p.y - 60, `+${fx.amt}/+${fx.amt}`, '#db2777', 24); burst(p.x, p.y, '#f9a8d4', 12, 120); } }
  } else if (fx.kind === 'freezeAll') {
    for (const m of foe.board) m.frozen = 2;
    log(`❄ ${def.name} freezes ${foe.board.length} enemy creature(s)!`);
    sfx.shield();
  } else if (fx.kind === 'heal') {
    const healed = Math.min(fx.amt, side.maxLife - side.life);
    side.life += healed;
    log(`💚 ${sideName(side)} heal${isPlayer ? '' : 's'} for ${healed} (life ${side.life}).`);
    sfx.heal();
    const p = heroPos(side); floater(p.x, p.y - 40, `+${healed} ♥`, '#16a34a', 32); burst(p.x, p.y, '#4ade80', 18, 140);
  } else if (fx.kind === 'draw') {
    for (let i = 0; i < fx.amt; i++) drawCardTo(side);
    log(`🂡 ${sideName(side)} draw${isPlayer ? '' : 's'} ${fx.amt} card(s).`);
  } else if (fx.kind === 'buffAll') {
    for (const m of side.board) { m.atk += fx.amt; m.hp += fx.amt; m.maxHp += fx.amt; }
    log(`🌸 ${def.name}: your creatures grow +${fx.amt}/+${fx.amt}!`);
    sfx.heal();
    for (const m of side.board) { const p = minionPos(side, m); if (p) { floater(p.x, p.y - 60, `+${fx.amt}/+${fx.amt}`, '#db2777', 24); burst(p.x, p.y, '#f9a8d4', 12, 120); } }
  } else if (fx.kind === 'gainEnergy') {
    side.energy += fx.amt;
    log(`◆ ${sideName(side)} gain${isPlayer ? '' : 's'} ${fx.amt} energy.`);
  }
  void sourceInst;
}
function dealDamage(fromSide, target, amt, sourceName) {
  if (amt <= 0) return;
  if (target.kind === 'hero') {
    if (target.side === duel.player && duel.heroShield) {
      duel.heroShield = false;
      log(`◈ Ward Stone absorbs ${sourceName} — no damage!`);
      sfx.shield();
      const p = heroPos(target.side); floater(p.x, p.y - 46, 'WARD!', '#57534e', 30); burst(p.x, p.y, '#d6d3d1', 18, 160);
      return;
    }
    target.side.life -= amt;
    duel.heroFlash[target.side === duel.player ? 'player' : 'enemy'] = now();
    duel.shake = Math.max(duel.shake, 0.3);
    const p = heroPos(target.side);
    floater(p.x, p.y - 46, `-${amt}`, '#dc2626', 40);
    burst(p.x, p.y, '#f87171', 24, 220);
    log(`💥 ${sourceName} hits ${target.side === duel.player ? 'you' : duel.rival.name} for ${amt}! (life ${Math.max(0, target.side.life)})`);
    if (fromSide === duel.player) { duel.stats.damage += amt; addScore(60 * amt); if (amt >= 8) unlock('big-hit'); }
    if (target.side === duel.player) duel.stats.lowestLife = Math.min(duel.stats.lowestLife, duel.player.life);
    if (target.side === duel.enemy && duel.enemy.life < 0) duel.stats.overkill = Math.max(duel.stats.overkill, -duel.enemy.life);
  } else {
    const m = target.inst;
    if (m.shield) {
      m.shield = false;
      log(`🛡 ${m.def.name}'s Shield absorbs ${sourceName}!`);
      sfx.shield();
      const p = minionPos(target.side, m); if (p) { floater(p.x, p.y - 66, 'SHIELD!', '#0284c7', 24); burst(p.x, p.y, '#7dd3fc', 16, 150); }
      if (fromSide === duel.player) unlock('shield-pop');
      return;
    }
    if (duel.omen.id === 'frost-moon' && m.frozen > 0) { amt += 1; log(`🌙 Frost Moon: frozen ${m.def.name} takes +1 damage!`); }
    if (m.def.kw.includes('armor') && amt > 1) { amt -= 1; log(`🛡 Armor: ${m.def.name} shrugs off 1 damage.`); }
    m.hp -= amt;
    if (m.hp > 0 && m.def.kw.includes('frenzy') && !m.frenzied) {
      m.frenzied = true; m.atk += 2;
      log(`✸ Frenzy! ${m.def.name} surges to ${m.atk}⚔.`);
      if (target.side === duel.player) unlock('frenzy');
    }
    const p = minionPos(target.side, m);
    if (p) { floater(p.x, p.y - 66, `-${amt}`, '#dc2626', 34); burst(p.x, p.y, '#fb923c', 16, 170); }
    log(`💥 ${sourceName} deals ${amt} to ${m.def.name} (${Math.max(0, m.hp)}/${m.maxHp} left).`);
    if (fromSide === duel.player && amt >= 8) unlock('big-hit');
    if (m.hp <= 0) killMinion(target.side, m, fromSide);
  }
  checkEnd();
}
function killMinion(side, m, fromSide) {
  const i = side.board.indexOf(m);
  if (i < 0) return;
  side.board.splice(i, 1); side.discard++;
  log(`☠ ${m.def.name} is destroyed!`);
  sfx.die();
  if (m.def.kw.includes('echo') && duel.phase !== 'over') {
    log(`✉ Echo: ${sideName(side)} draw${side === duel.player ? '' : 's'} a card from ${m.def.name}.`);
    if (side === duel.player) unlock('echo-draw');
    drawCardTo(side);
  }
  if (fromSide === duel.player && side === duel.enemy) { duel.stats.kills++; addScore(150, `destroyed ${m.def.name}`); }
}
const isGuard = (m) => m.def.kw.includes('guard') || !!m.bonusGuard;
function validTargets(side) {
  // targets `side` may attack: guards first if any
  const foe = other(side);
  const guards = foe.board.filter(isGuard);
  if (guards.length) return guards.map((m) => ({ kind: 'minion', side: foe, inst: m }));
  return [...foe.board.map((m) => ({ kind: 'minion', side: foe, inst: m })), { kind: 'hero', side: foe }];
}
function canAttack(m) { return m && !m.attacked && !m.sick && m.frozen === 0 && m.atk > 0; }
function attack(side, attacker, target) {
  if (!canAttack(attacker)) return false;
  attacker.attacked = true;
  const foe = other(side);
  log(`⚔ ${attacker.def.name} (${attacker.atk}⚔) attacks ${target.kind === 'hero' ? (foe === duel.player ? 'you' : duel.rival.name) : target.inst.def.name}!`);
  sfx.attack();
  const ap = minionPos(side, attacker);
  if (ap) burst(ap.x, ap.y, '#fde047', 10, 130);
  const dealtBefore = target.kind === 'minion' ? target.inst.hp : foe.life;
  dealDamage(side, target, attacker.atk, attacker.def.name);
  if (attacker.def.kw.includes('bloom') && attacker.atk > 0) {
    const bloomAmt = attacker.atk * (duel.omen.id === 'harvest-moon' ? 2 : 1);
    if (duel.omen.id === 'harvest-moon') log(`🌕 Harvest Moon: Bloom heals double!`);
    const healed = Math.min(bloomAmt, side.maxLife - side.life);
    if (healed > 0) { side.life += healed; log(`🌸 Bloom: ${sideName(side)} heal${side === duel.player ? '' : 's'} ${healed}.`); sfx.heal(); }
  }
  if (target.kind === 'minion') {
    const defender = target.inst;
    if (attacker.def.kw.includes('poison') && foe.board.includes(defender)) {
      log(`☠ Poison! ${defender.def.name} withers away.`);
      if (side === duel.player) unlock('poison-kill');
      killMinion(foe, defender, side);
    }
    if (foe.board.includes(defender) && defender.atk > 0) {
      // defender strikes back
      if (defender.def.kw.includes('poison')) {
        dealDamage(foe, { kind: 'minion', side, inst: attacker }, defender.atk, defender.def.name);
        if (side.board.includes(attacker)) { log(`☠ Poison! ${attacker.def.name} withers away.`); killMinion(side, attacker, foe); }
      } else {
        dealDamage(foe, { kind: 'minion', side, inst: attacker }, defender.atk, defender.def.name);
      }
    }
    if (side === duel.player && attacker.justPlayed && attacker.def.kw.includes('swift') && dealtBefore > 0 && !foe.board.includes(defender)) unlock('swift-kill');
  }
  checkEnd();
  return true;
}
const sparkCost = (side) => (side === duel.player && hasRelic('star-compass') ? 1 : 2);
const sparkDmg = (side) => 2 + (duel.omen.id === 'ember-storm' ? 1 : 0) + (side === duel.player && hasRelic('ember-sigil') ? 1 : 0);
function heroPower(side) {
  const cost = sparkCost(side), dmg = sparkDmg(side);
  if (side.heroPowerUsed || side.energy < cost) return false;
  side.energy -= cost; side.heroPowerUsed = true;
  log(`☀ ${sideName(side)} use${side === duel.player ? '' : 's'} Sunspire Spark (${cost}◆): ${dmg} damage to the enemy hero!`);
  dealDamage(side, { kind: 'hero', side: other(side) }, dmg, 'Sunspire Spark');
  return true;
}
function checkEnd() {
  if (!duel || duel.phase === 'over') return;
  if (duel.enemy.life <= 0 && duel.player.life > 0) finishDuel(true);
  else if (duel.player.life <= 0) finishDuel(false);
}
function finishDuel(won) {
  duel.phase = 'over';
  const lifeLeft = Math.max(0, duel.player.life);
  let stars = 0;
  if (won) {
    stars = 1 + (lifeLeft >= 15 ? 1 : 0) + (duel.turn <= 12 ? 1 : 0);
    addScore(500 + lifeLeft * 60, 'victory bonus');
    unlock('first-win');
    if (lifeLeft >= duel.player.maxLife) unlock('untouched');
    if (duel.stats.lowestLife <= 5) unlock('comeback');
    if (duel.stats.overkill >= 10) unlock('overkill');
    if (duel.daily) {
      unlock('daily');
      const today = new Date().toISOString().slice(0, 10);
      if (!save.dailyWins.includes(today)) save.dailyWins.push(today);
    }
    save.wins++;
    save.streak++; save.bestStreak = Math.max(save.bestStreak, save.streak);
    if (save.difficulty === 'expert') unlock('expert-win');
    save.stars[duel.rival.id] = Math.max(save.stars[duel.rival.id] || 0, stars);
    save.unlocked = Math.max(save.unlocked, Math.min(RIVALS.length, duel.rivalIdx + 2));
    const beaten = RIVALS.filter((r) => save.stars[r.id]).length;
    if (beaten >= 3) unlock('ladder-3');
    if (beaten >= RIVALS.length) unlock('champion');
    sfx.win();
  } else {
    save.losses++;
    save.streak = 0;
    sfx.lose();
  }
  save.duels++;
  save.bestScore = Math.max(save.bestScore, duel.score);
  persist();
  result = { won, stars, score: duel.score, rival: duel.rival, rivalIdx: duel.rivalIdx,
    turn: duel.turn, lifeLeft, maxLife: duel.player.maxLife, stats: { ...duel.stats }, newAchievements: duel.newAchievements.slice(), daily: duel.daily,
    omen: duel.omen, relics: save.relics.slice(), reward: won && !duel.daily };
  if (result.reward) draft = { choices: rollDraftChoices(), rivalIdx: duel.rivalIdx, picked: -1, forDuel: duel.id };
  const id = duel.id;
  setTimeout(() => { if (duel && duel.id === id) { screen = 'result'; announce(won ? `Victory over ${duel.rival.name}!` : `Defeat. ${duel.rival.name} wins this time.`); } }, 1400);
  banner(won ? 'VICTORY!' : 'DEFEAT', won ? '#16a34a' : '#dc2626', 1.4);
  if (won) for (let i = 0; i < 5; i++) setTimeout(() => burst(180 + Math.random() * 680, 140 + Math.random() * 320, ['#f59e0b', '#38bdf8', '#4ade80', '#c084fc', '#fb7185'][i], 36, 280), i * 160);
}

// ---- AI ----
function aiTurn() {
  if (!duel || duel.phase !== 'enemy') return;
  duel.aiBusy = true;
  beginTurn(duel.enemy);
  const id = duel.id;
  const step = (fn, delay) => setTimeout(() => { if (duel && duel.id === id && duel.phase === 'enemy') fn(); }, delay);
  const playPhase = () => {
    if (duel.phase !== 'enemy') return;
    const e = duel.enemy;
    // play the most expensive affordable card (creatures first if board empty)
    const playable = e.hand.map((inst, i) => ({ inst, i })).filter(({ inst }) => !canPlay(e, inst));
    if (playable.length) {
      playable.sort((a, b) => (b.inst.def.cost + (b.inst.def.type === 'creature' ? 0.5 : 0)) - (a.inst.def.cost + (a.inst.def.type === 'creature' ? 0.5 : 0)));
      const pick = playable[0];
      let target = null;
      if (pick.inst.def.fx && (pick.inst.def.fx.kind === 'dmg' || pick.inst.def.fx.kind === 'frost')) {
        target = aiSpellTarget(pick.inst.def.fx.amt);
        if (!target) { /* hold the spell */ }
      }
      if (pick.inst.def.fx && pick.inst.def.fx.kind === 'buffOne' && !e.board.length) {
        step(attackPhase, 500); return; // hold the blessing until a creature exists
      }
      if (!((pick.inst.def.fx && (pick.inst.def.fx.kind === 'dmg' || pick.inst.def.fx.kind === 'frost')) && !target)) {
        playCard(e, pick.i, target);
        step(playPhase, 720);
        return;
      }
    }
    step(attackPhase, 500);
  };
  const attackPhase = () => {
    if (duel.phase !== 'enemy') return;
    const e = duel.enemy;
    const attacker = e.board.find((m) => canAttack(m));
    if (attacker) {
      const target = aiAttackTarget(attacker);
      if (target) attack(e, attacker, target);
      step(attackPhase, 780);
      return;
    }
    if (e.energy >= 2 && !e.heroPowerUsed && duel.player.life <= 14) heroPower(e);
    duel.aiBusy = false;
    step(() => { if (duel.phase === 'enemy') playerTurnStart(); }, 550);
  };
  step(playPhase, 500);
}
function aiSpellTarget(amt) {
  const p = duel.player, skill = duel.rival.skill * difficulty().skillMul;
  // kill the biggest threat it can, else go face if lethal-ish / high skill
  const killable = p.board.filter((m) => m.hp <= amt && !m.shield).sort((a, b) => b.atk - a.atk);
  if (killable.length && (killable[0].atk >= 3 || Math.random() < skill)) return { kind: 'minion', side: p, inst: killable[0] };
  if (p.life <= amt) return { kind: 'hero', side: p };
  const guards = p.board.filter(isGuard);
  if (guards.length && Math.random() < skill) return { kind: 'minion', side: p, inst: guards.sort((a, b) => b.hp - a.hp)[0] };
  if (Math.random() < skill * 0.55) return { kind: 'hero', side: p };
  if (p.board.length) return { kind: 'minion', side: p, inst: p.board.slice().sort((a, b) => b.atk - a.atk)[0] };
  return { kind: 'hero', side: p };
}
function aiAttackTarget(attacker) {
  const p = duel.player, skill = clamp(duel.rival.skill * difficulty().skillMul, 0, 1);
  const targets = validTargets(duel.enemy);
  const minions = targets.filter((t) => t.kind === 'minion');
  const hero = targets.find((t) => t.kind === 'hero');
  if (hero && p.life <= attacker.atk) return hero; // lethal
  if (minions.length) {
    // favourable trade: kill without dying, or kill a bigger threat
    const good = minions.filter((t) => t.inst.hp <= attacker.atk && (t.inst.atk < attacker.hp || t.inst.atk > attacker.atk))
      .sort((a, b) => b.inst.atk - a.inst.atk);
    if (good.length && Math.random() < 0.35 + skill * 0.65) return good[0];
    if (!hero) return minions.sort((a, b) => b.inst.atk - a.inst.atk)[0]; // must clear guards
    if (Math.random() > skill && minions.length) return minions[(Math.random() * minions.length) | 0];
  }
  return hero || minions[0] || null;
}

// Rival Intent: reads the face-up hand + board and telegraphs next turn.
function rivalIntent() {
  const e = duel.enemy, p = duel.player;
  const boardAtk = e.board.filter((m) => !m.frozen).reduce((s, m) => s + m.atk, 0);
  const nextEnergy = Math.min(10, e.maxEnergy + 1);
  const affordable = e.hand.filter((c) => c.def.cost <= nextEnergy)
    .sort((a, b) => b.def.cost - a.def.cost)[0];
  const spell = e.hand.filter((c) => c.def.fx && (c.def.fx.kind === 'dmg' || c.def.fx.kind === 'frost'))
    .sort((a, b) => b.def.fx.amt - a.def.fx.amt)[0];
  const spellDmg = spell ? spell.def.fx.amt + (duel.omen.id === 'starfall' ? 1 : 0) : 0;
  const faceThreat = boardAtk + spellDmg + (!e.heroPowerUsed && nextEnergy >= 2 ? sparkDmg(e) : 0);
  return { boardAtk, nextEnergy, affordable, spell, spellDmg, faceThreat,
    lethal: faceThreat >= p.life && !p.board.some(isGuard) };
}

// ---------------- reward draft (pick 1 of 3 after a campaign win) ----------------
// Choices are rolled the moment you win, so the victory screen can preview
// exactly what is on offer before you claim.
function rollDraftChoices() {
  const rng = mulberry32((Math.random() * 1e9) | 0);
  const relicPool = shuffle(RELICS.filter((r) => !hasRelic(r.id)).map((r) => r.id), rng);
  const cardPool = shuffle(CARDS.filter((c) => c.rarity === 'epic' || c.rarity === 'legend' || c.rarity === 'rare').map((c) => c.id), rng);
  const choices = [];
  if (relicPool[0]) choices.push({ kind: 'relic', id: relicPool[0] });
  choices.push({ kind: 'card', id: cardPool[0] });
  if (relicPool[1]) choices.push({ kind: 'relic', id: relicPool[1] });
  else choices.push({ kind: 'card', id: cardPool[1] });
  return choices;
}
function openDraft(rivalIdx) {
  if (!draft || draft.rivalIdx !== rivalIdx || draft.picked >= 0 || draft.forDuel !== (duel && duel.id)) {
    draft = { choices: rollDraftChoices(), rivalIdx, picked: -1, forDuel: duel && duel.id };
  }
  screen = 'draft';
  announce('Choose one reward: a permanent Relic, or a card for your deck.');
}
function pickDraft(i) {
  if (!draft || draft.picked >= 0) return;
  const c = draft.choices[i]; if (!c) return;
  draft.picked = i;
  save.drafts++;
  if (c.kind === 'relic') {
    save.relics.push(c.id);
    unlock('relic-1');
    if (save.relics.length >= 3) unlock('relic-3');
    if (save.relics.length >= 6) unlock('relic-6');
    toast(`${RELIC_BY_ID[c.id].icon} ${RELIC_BY_ID[c.id].name}`, RELIC_BY_ID[c.id].desc);
  } else {
    save.extraCards.push(c.id);
    unlock('draft-card');
    toast(`🂡 ${CARD_BY_ID[c.id].name} added`, `Your deck now has ${playerDeckIds().length} cards.`);
  }
  persist(); sfx.win();
  if (duel) duel.rewardClaimed = true;
}

// ---------------- layout ----------------
const SIDE_X = 1028, MAIN_W = 1016;
function heroPos(side) {
  if (!duel) return { x: 80, y: 100 };
  return side === duel.player ? { x: 78, y: 548 } : { x: 78, y: 104 };
}
function handLayout(side) {
  const n = side.hand.length; const out = [];
  if (side === duel.player) {
    // 144-wide cards with real gaps: a 6-card hand fits the table with no
    // overlap, so every name/cost/value stays readable (overlap only at 7+).
    const w = 144, h = 200;
    const spacing = n <= 1 ? 0 : Math.min(w + 4, (872 - w) / (n - 1));
    const total = w + spacing * (n - 1);
    const x0 = 140 + (872 - total) / 2;
    for (let i = 0; i < n; i++) out.push({ x: x0 + i * spacing, y: 502, w, h });
  } else {
    // the rival hand is face-up information — keep it big enough to read
    const w = 94, h = 108;
    const spacing = n <= 1 ? 0 : Math.min(w + 4, (MAIN_W - 300 - w) / (n - 1));
    const total = w + spacing * (n - 1);
    const x0 = 168 + (MAIN_W - 190 - total) / 2;
    for (let i = 0; i < n; i++) out.push({ x: x0 + i * spacing, y: 62, w, h });
  }
  return out;
}
function boardLayout(side) {
  const n = side.board.length; const out = [];
  const w = 116, h = 140;
  const spacing = w + 10;
  const total = n ? w + spacing * (n - 1) : 0;
  const x0 = 150 + (MAIN_W - 170 - total) / 2;
  const y = side === duel.player ? 324 : 174;
  for (let i = 0; i < n; i++) out.push({ x: x0 + i * spacing, y, w, h });
  return out;
}
function minionPos(side, inst) {
  if (!duel) return null;
  const i = side.board.indexOf(inst);
  if (i < 0) return null;
  const r = boardLayout(side)[i];
  return { x: r.x + r.w / 2, y: r.y + r.h / 2, rect: r };
}

// ---------------- shared drawing ----------------
function skyBackground(t, warm = true) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (warm) { g.addColorStop(0, '#7dd3fc'); g.addColorStop(0.45, '#bae6fd'); g.addColorStop(0.75, '#fef9c3'); g.addColorStop(1, '#fde68a'); }
  else { g.addColorStop(0, '#312e81'); g.addColorStop(0.6, '#6d28d9'); g.addColorStop(1, '#f59e0b'); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sun with rotating rays
  ctx.save(); ctx.translate(1150, 92);
  ctx.fillStyle = 'rgba(253,224,71,.5)';
  for (let i = 0; i < 12; i++) { ctx.save(); ctx.rotate(i * Math.PI / 6 + t * 0.05);
    ctx.beginPath(); ctx.moveTo(52, -9); ctx.lineTo(96, 0); ctx.lineTo(52, 9); ctx.closePath(); ctx.fill(); ctx.restore(); }
  ctx.beginPath(); ctx.arc(0, 0, 50, 0, 7); ctx.fillStyle = '#fde047'; ctx.fill();
  ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 4; ctx.stroke();
  ctx.restore();
  // drifting clouds
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 263 + t * (7 + i * 2.3)) % (W + 260)) - 130;
    const cy = 42 + (i % 3) * 54, s = 0.75 + (i % 3) * 0.22;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 58 * s, 20 * s, 0, 0, 7);
    ctx.ellipse(cx - 34 * s, cy + 6 * s, 38 * s, 15 * s, 0, 0, 7);
    ctx.ellipse(cx + 36 * s, cy + 6 * s, 42 * s, 16 * s, 0, 0, 7);
    ctx.fill();
  }
  // rolling hills + spires
  ctx.fillStyle = 'rgba(74,222,128,.55)';
  ctx.beginPath(); ctx.ellipse(180, H + 90, 520, 210, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(34,197,94,.5)';
  ctx.beginPath(); ctx.ellipse(1080, H + 110, 560, 230, 0, 0, 7); ctx.fill();
  for (const [sx, sh] of [[64, 210], [1206, 250], [150, 140], [1120, 150]]) {
    ctx.beginPath(); ctx.moveTo(sx - 26, H); ctx.lineTo(sx, H - sh); ctx.lineTo(sx + 26, H); ctx.closePath();
    ctx.fillStyle = 'rgba(255,251,235,.9)'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx - 26, H - sh + 44); ctx.lineTo(sx, H - sh); ctx.lineTo(sx + 26, H - sh + 44);
    ctx.lineTo(sx + 10, H - sh + 44); ctx.lineTo(sx, H - sh + 26); ctx.lineTo(sx - 10, H - sh + 44); ctx.closePath();
    ctx.fillStyle = '#f59e0b'; ctx.fill();
    star(ctx, sx, H - sh - 14, 11, '#f59e0b', t * 0.6);
  }
}
function button(x, y, w, h, label, action, opts = {}) {
  const disabled = !!opts.disabled;
  const hover = !disabled && mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  const bg = disabled ? '#d6d3d1' : opts.color || (hover ? '#fbbf24' : '#f59e0b');
  ctx.save();
  if (!disabled) { ctx.shadowColor = 'rgba(120,60,0,.4)'; ctx.shadowBlur = hover ? 16 : 8; ctx.shadowOffsetY = 3; }
  panel(ctx, x, y, w, h, h / 2, bg, '#ffffff', 2.5);
  ctx.restore();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 19, disabled ? '#78716c' : opts.fg || '#451a03');
  if (opts.sub) text(ctx, opts.sub, x + w / 2, y + h + 13, 12.5, opts.subColor || '#57534e', 'center', 700);
  buttons.push({ x, y, w, h, label, action, disabled });
  return hover;
}
function drawToasts(t) {
  toasts = toasts.filter((x) => x.until > t);
  toasts.slice(0, 2).forEach((x, i) => {
    const y = 56 + i * 74;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 14;
    panel(ctx, W / 2 - 230, y, 460, 64, 16, '#fffbeb', '#f59e0b', 3);
    ctx.restore();
    text(ctx, x.title, W / 2, y + 22, 20, '#92400e');
    text(ctx, x.desc, W / 2, y + 46, 14.5, '#57534e', 'center', 700);
  });
}
function logo(cx, cy, size, t) {
  ctx.save(); ctx.translate(cx, cy);
  for (let i = 0; i < 12; i++) { ctx.save(); ctx.rotate(i * Math.PI / 6 + t * 0.12);
    ctx.beginPath(); ctx.moveTo(size * 1.55, -size * 0.12); ctx.lineTo(size * 2.05, 0); ctx.lineTo(size * 1.55, size * 0.12);
    ctx.closePath(); ctx.fillStyle = 'rgba(245,158,11,.65)'; ctx.fill(); ctx.restore(); }
  ctx.beginPath(); ctx.arc(0, 0, size * 1.5, 0, 7);
  const g = ctx.createRadialGradient(-size * 0.4, -size * 0.4, 4, 0, 0, size * 1.55);
  g.addColorStop(0, '#fef9c3'); g.addColorStop(1, '#f59e0b');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.stroke();
  text(ctx, '☀', 0, -size * 0.42, size * 1.05, '#b45309');
  text(ctx, 'SUNSPIRE', 0, size * 0.42, size * 0.52, '#7c2d12');
  text(ctx, 'D U E L', 0, size * 0.88, size * 0.5, '#9a3412');
  ctx.restore();
}

// ---------------- title ----------------
function drawTitle(t) {
  skyBackground(t);
  // fanned hero cards behind the logo
  const fan = ['sun-queen', 'tide-leviathan', 'star-titan', 'thorn-elder', 'star-sovereign'];
  fan.forEach((id, i) => {
    ctx.save();
    ctx.translate(640 + (i - 2) * 205, 416 + Math.abs(i - 2) * 24 + Math.sin(t * 1.6 + i) * 5);
    ctx.rotate((i - 2) * 0.13);
    drawCard(ctx, CARD_BY_ID[id], -84, -118, 168, 236, { t });
    ctx.restore();
  });
  logo(640, 168, 74, t);
  panel(ctx, 330, 262, 620, 40, 20, 'rgba(255,251,235,.92)', '#f59e0b', 2);
  text(ctx, `${CARDS.length} cards · ${RIVALS.length} rival ports · Deckbuilder · ${RELICS.length} Relics · ${OMENS.length} weather Omens`, 640, 283, 17.5, '#7c2d12');
  const beaten = RIVALS.filter((r) => save.stars[r.id]).length;
  button(490, 548, 300, 58, beaten ? '▶  CONTINUE THE LADDER' : '▶  START THE LADDER', () => { screen = 'campaign'; }, { size: 21 });
  button(224, 622, 196, 46, '🗺 CAMPAIGN', () => { screen = 'campaign'; }, { color: '#38bdf8', fg: '#082f49', size: 17 });
  button(436, 622, 196, 46, '⚓ DECKBUILDER', () => openDeckbuilder(), { color: '#fbbf24', fg: '#451a03', size: 17 });
  button(648, 622, 196, 46, '🂡 CARD CODEX', () => { screen = 'codex'; }, { color: '#4ade80', fg: '#052e16', size: 17 });
  button(860, 622, 196, 46, '❓ HOW TO PLAY', () => { helpReturn = 'title'; screen = 'help'; }, { color: '#c084fc', fg: '#3b0764', size: 17 });
  // stats strip
  const rank = seasonRank();
  pill(ctx, 28, 24, `♛ Ports beaten ${beaten}/${RIVALS.length} · ${rank.name}`, 'rgba(255,251,235,.94)', '#92400e', 15);
  pill(ctx, 28, 62, `★ Stars ${rank.stars}/${rank.maxStars}`, 'rgba(255,251,235,.94)', '#92400e', 15);
  pill(ctx, 28, 100, `🏆 Achievements ${save.achievements.length}/${ACHIEVEMENTS.length}`, 'rgba(255,251,235,.94)', '#92400e', 15);
  pill(ctx, 28, 138, `✦ Best score ${save.bestScore.toLocaleString()}`, 'rgba(255,251,235,.94)', '#92400e', 15);
  pill(ctx, 28, 176, `⚔ Wins ${save.wins} · Losses ${save.losses} · Streak ${save.streak}`, 'rgba(255,251,235,.94)', '#92400e', 15);
  pill(ctx, 28, 214, `✦ Relics ${save.relics.length}/${RELICS.length} · Deck ${playerDeckIds().length} · Seen ${save.seenCards.length}/${CARDS.length}`, 'rgba(255,251,235,.94)', '#92400e', 15);
  button(1112, 24, 140, 40, save.muted ? '🔇 MUTED (M)' : '🔊 SOUND (M)', toggleMute, { color: '#fffbeb', fg: '#92400e', size: 14 });
  const di = dailyRivalIdx();
  const dailyDone = save.dailyWins.includes(new Date().toISOString().slice(0, 10));
  button(1092, 76, 160, 44, `☼ DAILY DUEL${dailyDone ? ' ✓' : ''}`,
    () => startDuel(di, { daily: true, seed: hashStr('daily-duel-' + new Date().toISOString().slice(0, 10)) }),
    { color: '#38bdf8', fg: '#082f49', size: 15 });
  pill(ctx, 1092, 128, `today: ${RIVALS[di].name}`, 'rgba(255,251,235,.94)', '#075985', 13);
  text(ctx, 'Keyboard + mouse · no network · your save lives in this browser', 640, 700, 13.5, 'rgba(69,26,3,.75)', 'center', 700);
}
function toggleMute() {
  save.muted = !save.muted; setMuted(save.muted); persist();
  if (!save.muted) { audioInit(); sfx.click(); }
}

// ---------------- campaign ----------------
function dailyRivalIdx() {
  const today = new Date().toISOString().slice(0, 10);
  return hashStr('daily-' + today) % RIVALS.length;
}
function drawCampaign(t) {
  skyBackground(t);
  const rank = seasonRank();
  textShadow(ctx, 'THE NINE PORTS OF SUNSPIRE', 452, 44, 38, '#7c2d12');
  text(ctx, 'Beat a rival port to unlock the next — then draft a Relic or a card for your deck!', 452, 74, 15.5, '#57534e', 'center', 700);
  // serpentine route through 9 ports (3 x 3)
  const pos = RIVALS.map((r, i) => {
    const row = (i / 3) | 0;
    let col = i % 3; if (row % 2) col = 2 - col;
    return { x: 160 + col * 292, y: 176 + row * 168 };
  });
  ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 7; ctx.setLineDash([2, 15]); ctx.lineCap = 'round';
  ctx.beginPath();
  pos.forEach((pt, i) => { i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y); });
  ctx.stroke(); ctx.setLineDash([]);
  // little ship sailing the route to the furthest unlocked port
  const shipIdx = clamp(save.unlocked - 1, 0, RIVALS.length - 1);
  const sp = pos[shipIdx];
  ctx.save(); ctx.translate(sp.x + (sp.x > 600 ? -150 : 118), sp.y - 66 + Math.sin(t * 2) * 3); ctx.rotate(Math.sin(t * 1.6) * 0.05);
  ctx.beginPath(); ctx.moveTo(-26, 10); ctx.lineTo(26, 10); ctx.lineTo(16, 24); ctx.lineTo(-16, 24); ctx.closePath();
  ctx.fillStyle = '#92400e'; ctx.fill();
  ctx.fillRect(-2, -34, 4, 44); ctx.fillStyle = '#78350f'; ctx.fillRect(-2, -34, 4, 44);
  ctx.beginPath(); ctx.moveTo(3, -34); ctx.lineTo(3, 6); ctx.lineTo(30, 6); ctx.closePath(); ctx.fillStyle = '#fffbeb'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-3, -28); ctx.lineTo(-3, 6); ctx.lineTo(-24, 6); ctx.closePath(); ctx.fillStyle = '#fde68a'; ctx.fill();
  star(ctx, 14, -14, 7, '#f59e0b');
  ctx.restore();
  RIVALS.forEach((r, i) => {
    const { x, y } = pos[i];
    const locked = i + 1 > save.unlocked;
    const stars = save.stars[r.id] || 0;
    const hover = mouse.x >= x - 132 && mouse.x <= x + 132 && mouse.y >= y - 76 && mouse.y <= y + 76;
    ctx.save();
    if (hover && !locked) { ctx.shadowColor = '#fde047'; ctx.shadowBlur = 24; }
    panel(ctx, x - 132, y - 76, 264, 152, 18, locked ? 'rgba(231,229,228,.94)' : '#fffbeb', SUITS[r.suit].color, 3.5);
    ctx.restore();
    ctx.save(); rr(ctx, x - 120, y - 64, 92, 104, 12); ctx.clip();
    paintArt(ctx, { suit: r.suit, hue: r.hue, art: r.art }, x - 120, y - 64, 92, 104, t);
    ctx.restore();
    if (locked) text(ctx, '🔒', x - 74, y - 12, 38, '#57534e');
    // port number badge
    ctx.beginPath(); ctx.arc(x - 120, y - 64, 17, 0, 7);
    ctx.fillStyle = locked ? '#a8a29e' : SUITS[r.suit].color; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, String(i + 1), x - 120, y - 63, 17, '#ffffff');
    text(ctx, r.name, x + 48, y - 48, r.name.length > 18 ? 13.5 : r.name.length > 14 ? 15.5 : 17.5, locked ? '#78716c' : '#292524');
    wrap(ctx, r.title, x + 48, y - 24, 158, 12, '#78716c', 15, 700);
    heart(ctx, x + 2, y + 22, 12, '#e11d48');
    text(ctx, String(r.life + difficulty().lifeDelta), x + 26, y + 22, 17, '#9f1239', 'left');
    text(ctx, `${SUITS[r.suit].glyph} ${SUITS[r.suit].name}`, x + 86, y + 22, 14, SUITS[r.suit].deep);
    for (let sIdx = 0; sIdx < 3; sIdx++) star(ctx, x + 18 + sIdx * 30, y + 50, 12, sIdx < stars ? '#f59e0b' : '#d6d3d1');
    text(ctx, locked ? 'locked' : hover ? '⚔ DUEL!' : 'duel →', x + 102, y + 50, 12.5, hover && !locked ? '#b45309' : '#a8a29e');
    buttons.push({ x: x - 132, y: y - 76, w: 264, h: 152, label: 'Duel ' + r.name, disabled: locked,
      action: () => startDuel(i) });
  });
  // difficulty strip under the map
  text(ctx, 'DIFFICULTY', 92, 628, 13.5, '#7c2d12');
  DIFFICULTIES.forEach((d, i) => {
    button(160 + i * 164, 606, 152, 42, (save.difficulty === d.id ? '● ' : '') + d.name.toUpperCase(),
      () => { save.difficulty = d.id; persist(); sfx.click(); },
      { color: save.difficulty === d.id ? '#f59e0b' : '#fffbeb', fg: '#7c2d12', size: 15.5 });
  });
  text(ctx, difficulty().desc, 404, 668, 13, '#57534e', 'center', 700);
  button(28, 24, 130, 40, '← TITLE', () => { screen = 'title'; }, { color: '#fffbeb', fg: '#92400e', size: 14.5 });
  // ---- season record panel (right) ----
  const px = 884, pw = 372;
  panel(ctx, px, 24, pw, 672, 22, 'rgba(255,251,235,.96)', '#f59e0b', 3);
  textShadow(ctx, '⚓ SEASON RECORD', px + pw / 2, 58, 26, '#7c2d12');
  text(ctx, rank.name.toUpperCase(), px + pw / 2, 92, 21, '#b45309');
  // star progress to next rank
  panel(ctx, px + 36, 108, pw - 72, 20, 10, '#e7e5e4', null);
  panel(ctx, px + 36, 108, Math.max(14, (pw - 72) * rank.stars / rank.maxStars), 20, 10, '#f59e0b', null);
  text(ctx, `★ ${rank.stars}/${rank.maxStars} stars${rank.nextAt ? ` · ${rank.nextAt - rank.stars} to ${rank.nextName}` : ' · top rank!'}`, px + pw / 2, 146, 13.5, '#78716c', 'center', 700);
  const rows = [
    ['⚔ Record', `${save.wins}W – ${save.losses}L (${save.duels} duels)`],
    ['🔥 Win streak', `${save.streak} now · best ${save.bestStreak}`],
    ['✦ Best score', save.bestScore.toLocaleString()],
    ['♛ Ports beaten', `${RIVALS.filter((r) => save.stars[r.id]).length}/${RIVALS.length}`],
    ['🏆 Achievements', `${save.achievements.length}/${ACHIEVEMENTS.length}`],
    ['🂡 Deck', `${playerDeckIds().length} cards${save.customDeck ? ' (custom)' : ''}`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 178 + i * 34;
    text(ctx, k, px + 36, y, 15, '#92400e', 'left');
    text(ctx, v, px + pw - 36, y, 15, '#292524', 'right', 700);
  });
  // collection progress
  text(ctx, `🗺 COLLECTION — seen ${save.seenCards.length}/${CARDS.length} cards`, px + pw / 2, 398, 14.5, '#166534');
  panel(ctx, px + 36, 412, pw - 72, 18, 9, '#e7e5e4', null);
  panel(ctx, px + 36, 412, Math.max(12, (pw - 72) * save.seenCards.length / CARDS.length), 18, 9, '#22c55e', null);
  // relics owned
  text(ctx, `✦ RELICS ${save.relics.length}/${RELICS.length}`, px + pw / 2, 460, 14.5, '#92400e');
  if (save.relics.length) {
    save.relics.slice(0, 14).forEach((id, i) => {
      const r = RELIC_BY_ID[id]; if (!r) return;
      const cx = px + 52 + (i % 7) * 46, cy = 492 + ((i / 7) | 0) * 44;
      ctx.beginPath(); ctx.arc(cx, cy, 18, 0, 7);
      ctx.fillStyle = r.color; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
      text(ctx, r.icon, cx, cy + 0.5, 18, '#ffffff');
    });
  } else {
    text(ctx, 'Win a port duel → draft your first Relic!', px + pw / 2, 492, 13.5, '#a8a29e', 'center', 700);
  }
  const di = dailyRivalIdx();
  const today = new Date().toISOString().slice(0, 10);
  const dailyDone = save.dailyWins.includes(today);
  button(px + 30, 552, pw - 60, 46, `☼ DAILY DUEL — ${RIVALS[di].name}${dailyDone ? ' ✓' : ''}`,
    () => startDuel(di, { daily: true, seed: hashStr('daily-duel-' + today) }),
    { color: '#38bdf8', fg: '#082f49', size: 16 });
  button(px + 30, 606, (pw - 70) / 2, 42, '⚓ DECKBUILDER', () => openDeckbuilder(), { color: '#fbbf24', fg: '#451a03', size: 14.5 });
  button(px + 40 + (pw - 70) / 2, 606, (pw - 70) / 2, 42, '🂡 CODEX', () => { screen = 'codex'; }, { color: '#4ade80', fg: '#052e16', size: 14.5 });
  button(px + 30, 654, pw - 60, 34, `🏆 BADGES ${save.achievements.length}/${ACHIEVEMENTS.length}`,
    () => { screen = 'achievements'; }, { color: '#fffbeb', fg: '#92400e', size: 14 });
}

// ---------------- codex / achievements / help ----------------
function drawCodex(t) {
  skyBackground(t);
  textShadow(ctx, `CARD CODEX — ALL ${CARDS.length} CARDS`, 640, 38, 32, '#7c2d12');
  const filters = [['all', 'ALL SUITS'], ...Object.entries(SUITS).map(([k, s]) => [k, `${s.glyph} ${s.name.toUpperCase()}`])];
  filters.forEach(([k, label], i) => {
    button(300 + i * 140, 56, 130, 36, label, () => { codexFilter = k; codexPage = 0; sfx.click(); },
      { color: codexFilter === k ? '#f59e0b' : '#fffbeb', fg: '#7c2d12', size: 14 });
  });
  const list = CARDS.filter((c) => codexFilter === 'all' || c.suit === codexFilter);
  const perPage = 24, pages = Math.max(1, Math.ceil(list.length / perPage));
  codexPage = clamp(codexPage, 0, pages - 1);
  const pageList = list.slice(codexPage * perPage, codexPage * perPage + perPage);
  const cols = 8, w = 140, h = 162, gapX = 8, gapY = 9;
  const totalW = cols * w + (cols - 1) * gapX;
  const x0 = (W - totalW) / 2, y0 = 104;
  pageList.forEach((c, i) => {
    const x = x0 + (i % cols) * (w + gapX), y = y0 + ((i / cols) | 0) * (h + gapY);
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    const seen = save.seenCards.includes(c.id);
    drawCard(ctx, c, x, y, w, h, { t, lift: hover ? 6 : 0, selected: hover, dim: !seen && !hover });
    if (seen) {
      ctx.beginPath(); ctx.arc(x + w - 13, y + h - 13, 11, 0, 7);
      ctx.fillStyle = '#16a34a'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, '✓', x + w - 13, y + h - 12.5, 12, '#ffffff');
    }
  });
  // collection bar + pager
  const seenN = save.seenCards.length;
  text(ctx, `🗺 Collection: seen ${seenN}/${CARDS.length} in duels`, 250, 640, 15, '#166534', 'left');
  panel(ctx, 250, 654, 380, 16, 8, 'rgba(255,255,255,.65)', null);
  panel(ctx, 250, 654, Math.max(10, 380 * seenN / CARDS.length), 16, 8, '#22c55e', null);
  if (pages > 1) {
    button(700, 628, 110, 40, '← PREV', () => { codexPage = Math.max(0, codexPage - 1); sfx.click(); },
      { disabled: codexPage === 0, color: '#fffbeb', fg: '#92400e', size: 14.5 });
    text(ctx, `page ${codexPage + 1}/${pages}`, 880, 649, 15, '#57534e', 'center', 700);
    button(950, 628, 110, 40, 'NEXT →', () => { codexPage = Math.min(pages - 1, codexPage + 1); sfx.click(); },
      { disabled: codexPage >= pages - 1, color: '#fffbeb', fg: '#92400e', size: 14.5 });
  } else if (codexFilter !== 'all') {
    const blurb = { sun: 'Sun — swift attackers, rally banners, direct light.',
      tide: 'Tide — guards, shields, frost and card draw.',
      thorn: 'Thorn — poison, healing, echoes and growing things.',
      star: 'Star — tricks, mirror wishes and falling meteors.' }[codexFilter];
    text(ctx, blurb, 880, 649, 15, SUITS[codexFilter].deep, 'center', 700);
  }
  // keyword legend (two rows, nine keywords)
  const kws = Object.values(KEYWORDS);
  ctx.font = '800 12px Verdana, Geneva, sans-serif';
  const kwTotal = kws.reduce((sum, k) => sum + ctx.measureText(k.label).width + 18 + 8, -8);
  let kwx = 640 - kwTotal / 2;
  for (const k of kws) kwx += pill(ctx, kwx, 684, k.label, 'rgba(255,251,235,.95)', '#44403c', 12) + 8;
  button(28, 24, 130, 40, '← BACK', () => { screen = 'campaign'; }, { color: '#fffbeb', fg: '#92400e', size: 14.5 });
  button(1122, 24, 130, 40, '⚓ DECK', () => openDeckbuilder(), { color: '#fbbf24', fg: '#451a03', size: 14.5 });
}

// ---------------- deckbuilder ----------------
function openDeckbuilder() {
  // working copy: current effective deck, clamped to deckbuilding rules
  const counts = {};
  deckEdit = [];
  for (const id of playerDeckIds()) {
    const def = CARD_BY_ID[id]; if (!def) continue;
    const max = def.rarity === 'legend' ? 1 : 2;
    if ((counts[id] || 0) >= max || deckEdit.length >= 40) continue;
    counts[id] = (counts[id] || 0) + 1;
    deckEdit.push(id);
  }
  screen = 'deckbuilder';
  announce('Deckbuilder. Click cards to add copies, click deck rows to remove. Save a 30 to 40 card deck.');
}
function deckCounts(ids) {
  const m = {};
  for (const id of ids) m[id] = (m[id] || 0) + 1;
  return m;
}
function drawDeckbuilder(t) {
  skyBackground(t);
  if (!deckEdit) deckEdit = playerDeckIds().slice(0, 40);
  const counts = deckCounts(deckEdit);
  textShadow(ctx, '⚓ DECKBUILDER', 452, 42, 36, '#7c2d12');
  text(ctx, 'Click a card to add a copy (max 2, Legends 1) · click a deck row to remove · 30–40 cards to sail', 452, 72, 14.5, '#57534e', 'center', 700);
  Object.entries(SUITS).forEach(([k, su], i) => {
    const n = deckEdit.filter((id) => CARD_BY_ID[id].suit === k).length;
    button(96 + i * 196, 88, 184, 40, `${su.glyph} ${su.name.toUpperCase()} (${n})`,
      () => { deckSuit = k; sfx.click(); },
      { color: deckSuit === k ? su.color : '#fffbeb', fg: deckSuit === k ? '#ffffff' : su.deep, size: 15.5 });
  });
  const list = CARDS.filter((c) => c.suit === deckSuit);
  const cols = 6, w = 132, h = 154, gap = 8;
  const x0 = 44, y0 = 140;
  list.forEach((c, i) => {
    const x = x0 + (i % cols) * (w + gap), y = y0 + ((i / cols) | 0) * (h + gap);
    const n = counts[c.id] || 0;
    const max = c.rarity === 'legend' ? 1 : 2;
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    drawCard(ctx, c, x, y, w, h, { t, lift: hover ? 5 : 0, selected: n > 0, dim: n >= max && !hover });
    if (n > 0) {
      ctx.beginPath(); ctx.arc(x + w - 14, y + h * 0.2, 14, 0, 7);
      ctx.fillStyle = '#16a34a'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
      text(ctx, `×${n}`, x + w - 14, y + h * 0.2 + 0.5, 14, '#ffffff');
    }
    if (save.seenCards.includes(c.id)) text(ctx, '✓ seen', x + w / 2, y + h + 1, 0.1, 'rgba(0,0,0,0)');
    buttons.push({ x, y, w, h, label: 'Add ' + c.name, disabled: n >= max || deckEdit.length >= 40,
      action: () => { deckEdit.push(c.id); sfx.play(1); } });
  });
  // right analytics panel
  const px = 892, pw = 364;
  panel(ctx, px, 24, pw, 672, 22, 'rgba(255,251,235,.96)', '#f59e0b', 3);
  const valid = deckEdit.length >= 30 && deckEdit.length <= 40;
  textShadow(ctx, `YOUR DECK ${deckEdit.length}/40`, px + pw / 2, 56, 25, valid ? '#166534' : '#b91c1c');
  text(ctx, valid ? '✓ ready to sail' : deckEdit.length < 30 ? `add ${30 - deckEdit.length} more cards` : 'too many cards',
    px + pw / 2, 84, 14, '#78716c', 'center', 700);
  // mana curve
  text(ctx, 'ENERGY CURVE', px + pw / 2, 112, 13.5, '#92400e');
  const curve = Array(10).fill(0);
  for (const id of deckEdit) curve[Math.min(9, CARD_BY_ID[id].cost)]++;
  const maxCurve = Math.max(1, ...curve);
  curve.forEach((n, cost) => {
    const bx = px + 34 + cost * 32, bh = 50 * n / maxCurve;
    panel(ctx, bx, 182 - bh, 24, bh, 5, n ? '#0284c7' : 'rgba(120,113,108,.25)', null);
    text(ctx, String(n), bx + 12, 172 - bh, 12.5, '#075985');
    gem(ctx, bx + 12, 196, 9, '#0284c7');
    text(ctx, String(cost), bx + 12, 196.5, 11, '#ffffff');
  });
  // suit split bar
  let sx = px + 34;
  for (const [k, su] of Object.entries(SUITS)) {
    const n = deckEdit.filter((id) => CARD_BY_ID[id].suit === k).length;
    const bw = deckEdit.length ? (pw - 68) * n / deckEdit.length : 0;
    if (bw > 2) panel(ctx, sx, 218, bw, 18, 6, su.color, null);
    if (bw > 34) text(ctx, `${su.glyph}${n}`, sx + bw / 2, 228, 12.5, '#ffffff');
    sx += bw;
  }
  // deck list rows (click to remove one copy)
  const distinct = Object.keys(counts).sort((a, b) =>
    CARD_BY_ID[a].cost - CARD_BY_ID[b].cost || CARD_BY_ID[a].name.localeCompare(CARD_BY_ID[b].name));
  text(ctx, `DECK LIST (${distinct.length} distinct) — click row to remove`, px + pw / 2, 256, 12.5, '#92400e');
  distinct.slice(0, 15).forEach((id, i) => {
    const c = CARD_BY_ID[id];
    const y = 268 + i * 24;
    const hover = mouse.x >= px + 24 && mouse.x <= px + pw - 24 && mouse.y >= y && mouse.y <= y + 22;
    panel(ctx, px + 24, y, pw - 48, 22, 8, hover ? '#fecaca' : SUITS[c.suit].soft, SUITS[c.suit].color, 1.2);
    gem(ctx, px + 42, y + 11, 9, '#0284c7');
    text(ctx, String(c.cost), px + 42, y + 11.5, 11, '#ffffff');
    text(ctx, `${SUITS[c.suit].glyph} ${c.name}${c.type === 'creature' ? ` ${c.atk}⚔/${c.hp}♥` : ' ✦'}`, px + 60, y + 11, 13, '#292524', 'left', 700);
    text(ctx, `×${counts[id]}`, px + pw - 42, y + 11, 14, '#166534', 'right');
    buttons.push({ x: px + 24, y, w: pw - 48, h: 22, label: 'Remove ' + c.name, disabled: false,
      action: () => { const j = deckEdit.indexOf(id); if (j >= 0) deckEdit.splice(j, 1); sfx.click(); } });
  });
  if (distinct.length > 15) text(ctx, `…and ${distinct.length - 15} more distinct cards`, px + pw / 2, 268 + 15 * 24 + 6, 12.5, '#78716c', 'center', 700);
  button(px + 30, 632, pw - 60, 48, valid ? '✓ SAVE & USE THIS DECK' : `SAVE (need 30–40, have ${deckEdit.length})`,
    () => {
      save.customDeck = deckEdit.slice();
      persist(); unlock('custom-deck');
      toast('⚓ Deck saved', `Your ${deckEdit.length}-card custom deck sets sail!`);
      sfx.win(); screen = 'campaign';
    }, { disabled: !valid, color: '#22c55e', fg: '#052e16', size: 16.5 });
  button(44, 646, 200, 44, '↺ STARTER DECK', () => {
    save.customDeck = null; persist(); openDeckbuilder();
    toast('↺ Starter deck', 'Back to the 40-card starter + drafted cards.');
  }, { color: '#fffbeb', fg: '#92400e', size: 14.5 });
  button(258, 646, 200, 44, '✕ CLEAR ALL', () => { deckEdit = []; sfx.click(); },
    { color: '#fecaca', fg: '#7f1d1d', size: 14.5 });
  button(472, 646, 200, 44, '🗺 CAMPAIGN MAP', () => { screen = 'campaign'; },
    { color: '#38bdf8', fg: '#082f49', size: 14.5 });
  button(686, 646, 170, 44, '🂡 CODEX', () => { screen = 'codex'; },
    { color: '#4ade80', fg: '#052e16', size: 14.5 });
}

function drawAchievements(t) {
  skyBackground(t);
  textShadow(ctx, `ACHIEVEMENTS ${save.achievements.length}/${ACHIEVEMENTS.length}`, 640, 52, 36, '#7c2d12');
  ACHIEVEMENTS.forEach((a, i) => {
    const col = i % 5, row = (i / 5) | 0;
    const x = 28 + col * 246, y = 88 + row * 100;
    const got = save.achievements.includes(a.id);
    panel(ctx, x, y, 234, 90, 16, got ? '#fffbeb' : 'rgba(231,229,228,.88)', got ? '#f59e0b' : '#d6d3d1', 2.5);
    ctx.beginPath(); ctx.arc(x + 34, y + 45, 23, 0, 7);
    ctx.fillStyle = got ? '#f59e0b' : '#d6d3d1'; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, got ? a.icon : '?', x + 34, y + 46, 22, '#ffffff');
    text(ctx, a.name, x + 66, y + 28, 15, got ? '#292524' : '#78716c', 'left');
    wrap(ctx, a.desc, x + 66, y + 52, 158, 12, '#78716c', 15, 700, 'left');
    if (got) text(ctx, '✓', x + 212, y + 24, 20, '#16a34a');
  });
  button(28, 24, 150, 42, '← BACK', () => { screen = 'campaign'; }, { color: '#fffbeb', fg: '#92400e', size: 15 });
}
function drawHelp(t) {
  skyBackground(t);
  panel(ctx, 190, 46, 900, 628, 24, 'rgba(255,251,235,.97)', '#f59e0b', 3.5);
  textShadow(ctx, 'HOW TO DUEL', 640, 92, 38, '#7c2d12');
  const lines = [
    ['🎯 Goal', 'Reduce the rival hero to 0 life before they do it to you. You start at 30 ♥.'],
    ['◆ Energy', 'You gain +1 max energy each turn (up to 10) and refill. Card costs are the blue gems.'],
    ['🃏 Playing', 'Click a glowing card in your hand to play it. Creatures join your board (max 5);'],
    ['', 'damage spells then ask you to click a target. Number keys 1–8 select, Enter plays.'],
    ['⚔ Attacking', 'Click one of your ready creatures, then an enemy creature or the rival hero.'],
    ['', 'Creatures rest the turn they arrive unless SWIFT. Defenders strike back!'],
    ['🛡 Guard', 'Enemy GUARD creatures must be attacked before anything behind them.'],
    ['⛓ Suit Chain', 'Play cards of the SAME suit back-to-back in one turn: chain ×2, ×3… for bonus'],
    ['', 'score — and chain ×3 draws you a bonus card. Watch your hand order!'],
    ['☀ Hero Power', 'Sunspire Spark: 2◆, deal 2 damage to the rival hero, once per turn (key P).'],
    ['👁 Intent', "The rival's hand is face-up, and the INTENT panel warns you about next"],
    ['', "turn's board damage, biggest spell and best play. Plan around it!"],
    ['🌅 Omen', 'Every duel rolls one of 12 weather Omens (Monsoon, Frost Moon…)'],
    ['', 'the rules for both sides. It is shown in the sidebar all duel long.'],
    ['🎁 Rewards', 'Win a port duel, then draft 1 of 3: a permanent Relic passive'],
    ['', '(14 to collect: Ward Stone, Seed Pouch, Chain Crown…) or a card.'],
    ['⚓ Deckbuilder', 'Rebuild your deck from all 72 cards (30–40, max 2 copies,'],
    ['', '1 Legend) with a live energy curve and suit analytics.'],
    ['🗺 Collection', 'Every card you see in a duel joins your Codex collection.'],
    ['⌨ Keys', '1–8 select card · Enter play · Tab cycle attacker · ←/→ choose target · Space attack'],
    ['', 'E end turn · P hero power · H help · M mute · Esc cancel / pause'],
  ];
  lines.forEach(([k, v], i) => {
    if (k) text(ctx, k, 250, 132 + i * 26, 15.5, '#b45309', 'left');
    text(ctx, v, 420, 132 + i * 26, 14.5, '#44403c', 'left', 700);
  });
  const kwList = Object.values(KEYWORDS);
  [kwList.slice(0, 3), kwList.slice(3, 6), kwList.slice(6)].forEach((row, ri) => {
    let px = 252;
    for (const k of row) px += pill(ctx, px, 588 + ri * 30, `${k.label}: ${k.tip}`, '#fef3c7', '#92400e', 11.5) + 8;
  });
  button(28, 24, 150, 42, '← BACK', () => { screen = helpReturn; }, { color: '#fffbeb', fg: '#92400e', size: 15 });
  void t;
}

// ---------------- duel drawing ----------------
function drawHero(side, t) {
  const isPlayer = side === duel.player;
  const p = heroPos(side);
  const rival = duel.rival;
  const flash = now() - (duel.heroFlash[isPlayer ? 'player' : 'enemy'] || -9) < 0.45;
  const targetable = isPlayer === false && duel.phase === 'player' &&
    ((duel.selectedAttacker >= 0 && validTargets(duel.player).some((x) => x.kind === 'hero')) ||
     (duel.targetingSpell >= 0));
  ctx.save();
  if (targetable) { ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 26; }
  ctx.beginPath(); ctx.arc(p.x, p.y, 52, 0, 7);
  ctx.fillStyle = flash ? '#fecaca' : '#fffbeb'; ctx.fill();
  ctx.strokeStyle = targetable ? '#ef4444' : isPlayer ? '#16a34a' : SUITS[rival.suit].color;
  ctx.lineWidth = targetable ? 5 : 4; ctx.stroke();
  ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, 47, 0, 7); ctx.clip();
  if (isPlayer) paintArt(ctx, { suit: 'sun', hue: 42, art: 'knight' }, p.x - 47, p.y - 47, 94, 94, t);
  else paintArt(ctx, { suit: rival.suit, hue: rival.hue, art: rival.art }, p.x - 47, p.y - 47, 94, 94, t);
  ctx.restore();
  // life heart
  heart(ctx, p.x + 40, p.y + 40, 25, side.life <= 8 ? '#dc2626' : '#e11d48');
  text(ctx, String(Math.max(0, side.life)), p.x + 40, p.y + 38, 25, '#ffffff');
  // name + deck
  if (isPlayer) {
    panel(ctx, 8, p.y + 57, 142, 34, 17, 'rgba(22,101,52,.94)', 'rgba(255,255,255,.8)', 2);
    text(ctx, 'YOU · Sunspire', 79, p.y + 75, 14.5, '#ffffff');
  }
  // deck + discard mini piles
  const pileY = isPlayer ? p.y - 92 : p.y + 62;
  drawCardBack(ctx, 18, pileY, 44, 60, isPlayer ? 'sun' : rival.suit);
  panel(ctx, 52, pileY + 38, 40, 24, 12, '#1c1917', '#fde047', 2);
  text(ctx, `🂠${side.deck.length}`, 72, pileY + 51, 13, '#fde047');
  panel(ctx, 96, pileY + 38, 44, 24, 12, 'rgba(87,83,78,.95)', '#e7e5e4', 1.5);
  text(ctx, `♻${side.discard}`, 118, pileY + 51, 13, '#ffffff');
  if (targetable) pill(ctx, p.x + 56, p.y - 14, '🎯 CLICK!', '#dc2626', '#ffffff', 14);
}
// Ambient weather matching the duel's Omen, drifting over the table felt.
function drawWeather(t) {
  const kind = duel.omen.weather || 'sun';
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 42, MAIN_W, H - 42); ctx.clip();
  if (kind === 'rain') {
    ctx.strokeStyle = 'rgba(186,230,253,.5)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const x = ((i * 173 + t * 130) % (MAIN_W + 60)) - 30;
      const y = 42 + ((i * 97 + t * 340) % (H - 42));
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 15); ctx.stroke();
    }
  } else if (kind === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 42; i++) {
      const x = ((i * 211 + Math.sin(t + i) * 22 + MAIN_W) % MAIN_W);
      const y = 42 + ((i * 83 + t * 46) % (H - 42));
      ctx.beginPath(); ctx.arc(x, y, 2 + (i % 3), 0, 7); ctx.fill();
    }
  } else if (kind === 'embers') {
    for (let i = 0; i < 38; i++) {
      const x = (i * 167 + Math.sin(t * 1.4 + i * 2) * 26 + MAIN_W) % MAIN_W;
      const y = H - ((i * 71 + t * 62) % (H - 42));
      ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(t * 2 + i));
      ctx.beginPath(); ctx.arc(x, y, 2.2 + (i % 3), 0, 7);
      ctx.fillStyle = i % 3 ? '#fbbf24' : '#fb923c'; ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (kind === 'leaves') {
    for (let i = 0; i < 30; i++) {
      const x = ((i * 197 + t * 58) % (MAIN_W + 40)) - 20;
      const y = 42 + ((i * 113 + t * 40 + Math.sin(t * 2 + i) * 18) % (H - 42));
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 1.6 + i);
      ctx.beginPath(); ctx.ellipse(0, 0, 7, 3.6, 0, 0, 7);
      ctx.fillStyle = i % 3 ? 'rgba(74,222,128,.65)' : 'rgba(251,191,36,.7)'; ctx.fill();
      ctx.restore();
    }
  } else if (kind === 'stars') {
    for (let i = 0; i < 34; i++) {
      const x = (i * 181) % MAIN_W;
      const y = 50 + ((i * 89 + t * 26) % (H - 90));
      ctx.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(t * 1.8 + i * 1.7));
      star(ctx, x, y, 4 + (i % 3) * 1.6, '#e9d5ff');
    }
    ctx.globalAlpha = 1;
  } else { // sun: slow golden motes
    for (let i = 0; i < 30; i++) {
      const x = (i * 157 + Math.sin(t * 0.7 + i) * 30 + MAIN_W) % MAIN_W;
      const y = 50 + ((i * 101 + t * 18) % (H - 90));
      ctx.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(t + i));
      ctx.beginPath(); ctx.arc(x, y, 2.6 + (i % 3), 0, 7);
      ctx.fillStyle = '#fde047'; ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
function drawDuel(t) {
  // table felt
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0e7490'); g.addColorStop(0.5, '#0f766e'); g.addColorStop(1, '#166534');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // felt pattern: sun rings
  ctx.strokeStyle = 'rgba(255,255,255,.09)'; ctx.lineWidth = 3;
  for (const r of [90, 150, 215]) { ctx.beginPath(); ctx.arc(512, 322, r, 0, 7); ctx.stroke(); }
  star(ctx, 512, 322, 34, 'rgba(253,224,71,.2)', t * 0.15);
  ctx.fillStyle = 'rgba(255,255,255,.06)';
  for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.arc((i * 173) % MAIN_W, (i * 97) % H, 3, 0, 7); ctx.fill(); }
  // board zones
  panel(ctx, 156, 166, MAIN_W - 176, 152, 20, 'rgba(127,29,29,.28)', 'rgba(254,202,202,.55)', 2);
  panel(ctx, 156, 320, MAIN_W - 176, 150, 20, 'rgba(20,83,45,.32)', 'rgba(187,247,208,.55)', 2);
  text(ctx, 'RIVAL BOARD', 176, 184, 13, 'rgba(254,226,226,.9)', 'left');
  text(ctx, 'YOUR BOARD', 176, 338, 13, 'rgba(220,252,231,.9)', 'left');
  if (!duel.enemy.board.length) text(ctx, '— no creatures —', 572, 244, 17, 'rgba(255,255,255,.55)');
  if (!duel.player.board.length) text(ctx, '— play a creature from your hand —', 572, 394, 17, 'rgba(255,255,255,.6)');

  // header
  panel(ctx, 0, 0, W, 42, 0, 'rgba(28,25,23,.88)', null);
  text(ctx, `☀ SUNSPIRE DUEL`, 16, 22, 17, '#fde047', 'left');
  text(ctx, `${duel.daily ? '☼ DAILY DUEL · ' : ''}vs ${duel.rival.name}, ${duel.rival.title}`, 512, 22, 16.5, '#ffffff');
  text(ctx, `TURN ${Math.max(1, duel.turn)}`, 986, 22, 16, '#fde047', 'right');
  text(ctx, duel.phase === 'player' ? '● YOUR MOVE' : duel.phase === 'enemy' ? '● RIVAL MOVING…' : duel.phase === 'mulligan' ? '● OPENING HAND' : '● DUEL OVER',
    1258, 22, 15, duel.phase === 'player' ? '#4ade80' : '#fca5a5', 'right');

  // nine-port progress strip under the header
  RIVALS.forEach((r, i) => {
    const cx = 196 + i * 88, cy = 52;
    if (i > 0) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2.5; ctx.setLineDash([2, 6]);
      ctx.beginPath(); ctx.moveTo(cx - 88, cy); ctx.lineTo(cx, cy); ctx.stroke(); ctx.setLineDash([]); }
    ctx.beginPath(); ctx.arc(cx, cy, i === duel.rivalIdx ? 10 : 8, 0, 7);
    ctx.fillStyle = save.stars[r.id] ? '#f59e0b' : i === duel.rivalIdx ? '#ef4444' : 'rgba(255,255,255,.35)';
    ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, String(i + 1), cx, cy + 0.5, i === duel.rivalIdx ? 12 : 10, '#ffffff');
  });
  text(ctx, `PORT ${duel.rivalIdx + 1}/${RIVALS.length}`, 972, 54, 12.5, 'rgba(255,255,255,.85)', 'right');
  drawWeather(t);
  drawHero(duel.enemy, t);
  drawHero(duel.player, t);

  const targets = duel.phase === 'player' && duel.selectedAttacker >= 0 ? validTargets(duel.player) : [];
  const spellTargeting = duel.phase === 'player' && duel.targetingSpell >= 0;

  // enemy hand (face-up!)
  const eh = handLayout(duel.enemy);
  duel.enemy.hand.forEach((inst, i) => {
    const r = eh[i];
    const hover = mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h;
    drawCard(ctx, inst, r.x, r.y, r.w, r.h, { t, lift: hover ? 8 : 0, selected: hover, inHand: true });
  });
  if (!duel.enemy.hand.length) text(ctx, `${duel.rival.name}'s hand is empty!`, 572, 104, 17, 'rgba(255,255,255,.75)');
  // enemy board
  const eb = boardLayout(duel.enemy);
  duel.enemy.board.forEach((inst, i) => {
    const r = eb[i];
    const isTarget = spellTargeting || targets.some((x) => x.kind === 'minion' && x.inst === inst);
    drawCard(ctx, inst, r.x, r.y, r.w, r.h, { t, selected: isTarget });
    if (isTarget) { panel(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 14, null, '#ef4444', 4);
      text(ctx, '🎯', r.x + r.w / 2, r.y + r.h * 0.42, 30, '#ffffff'); }
    if (isGuard(inst)) { ctx.beginPath(); ctx.arc(r.x + r.w - 2, r.y + r.h * 0.46, 14, 0, 7);
      ctx.fillStyle = '#7c2d12'; ctx.fill(); ctx.strokeStyle = '#ffedd5'; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, '🛡', r.x + r.w - 2, r.y + r.h * 0.46 + 1, 15, '#ffedd5'); }
  });
  // player board
  const pb = boardLayout(duel.player);
  duel.player.board.forEach((inst, i) => {
    const r = pb[i];
    const ready = duel.phase === 'player' && canAttack(inst);
    drawCard(ctx, inst, r.x, r.y, r.w, r.h, { t, selected: duel.selectedAttacker === i,
      playable: ready && duel.selectedAttacker !== i, dim: duel.phase === 'player' && !canAttack(inst) && !inst.frozen });
    if (ready) { ctx.font = '800 12.5px Verdana, Geneva, sans-serif';
      const rw = ctx.measureText('⚔ READY').width + 16;
      panel(ctx, r.x + r.w / 2 - rw / 2, r.y + r.h - 17, rw, 21, 10, 'rgba(20,83,45,.96)', '#fde047', 1.5);
      text(ctx, '⚔ READY', r.x + r.w / 2, r.y + r.h - 6, 12.5, '#fde047'); }
    if (isGuard(inst)) { ctx.beginPath(); ctx.arc(r.x + r.w - 2, r.y + r.h * 0.46, 14, 0, 7);
      ctx.fillStyle = '#14532d'; ctx.fill(); ctx.strokeStyle = '#dcfce7'; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, '🛡', r.x + r.w - 2, r.y + r.h * 0.46 + 1, 15, '#dcfce7'); }
  });
  // player hand
  const ph = handLayout(duel.player);
  // draw unhovered first, hovered/selected last so it pops
  const order = duel.player.hand.map((_, i) => i).sort((a, b) => {
    const score = (i) => (i === duel.selectedHand ? 2 : 0) + (mouse.x >= ph[i].x && mouse.x <= ph[i].x + ph[i].w && mouse.y >= ph[i].y ? 1 : 0);
    return score(a) - score(b);
  });
  for (const i of order) {
    const inst = duel.player.hand[i], r = ph[i];
    const hover = mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h;
    const playable = duel.phase === 'player' && !canPlay(duel.player, inst);
    drawCard(ctx, inst, r.x, r.y, r.w, r.h, { t, inHand: true,
      lift: hover || i === duel.selectedHand ? 26 : 0,
      selected: i === duel.selectedHand || i === duel.targetingSpell,
      playable, dim: duel.phase === 'player' && !playable,
      keyHint: String(i + 1) });
  }
  if (!duel.player.hand.length && duel.phase !== 'over') text(ctx, 'Your hand is empty — end turn to draw.', 572, 590, 18, 'rgba(255,255,255,.85)');

  drawSidebar(t);
  // prompt bar in the gap between your board and your hand — it never covers
  // a card, so both boards stay fully readable while you aim.
  const prompt = spellTargeting
    ? (() => { const def = duel.player.hand[duel.targetingSpell]?.def;
        return def && def.fx && def.fx.kind === 'buffOne'
          ? `✦ ${def.name}: click one of YOUR creatures (Esc cancels)`
          : `🎯 ${def ? def.name : 'Spell'}: click an enemy creature or the rival hero (Esc cancels)`; })()
    : duel.selectedAttacker >= 0 && duel.phase === 'player'
      ? `⚔ ${duel.player.board[duel.selectedAttacker]?.def.name || ''} attacks… click a 🎯 target (Esc cancels)`
      : null;
  if (prompt) {
    ctx.font = '800 16px Verdana, Geneva, sans-serif';
    const pw = Math.min(860, ctx.measureText(prompt).width + 44);
    panel(ctx, 572 - pw / 2, 470, pw, 30, 15, spellTargeting ? 'rgba(127,29,29,.96)' : 'rgba(69,26,3,.96)',
      spellTargeting ? '#fca5a5' : '#fde047', 2.5);
    text(ctx, prompt, 572, 486, 16, '#fef9c3');
  } else if (duel.chain >= 1 && duel.phase === 'player' && duel.player.hand.some((c) => c.def.suit === duel.chainSuit)) {
    const label = duel.chain >= 2
      ? `⛓ SUIT CHAIN ×${duel.chain} (${SUITS[duel.chainSuit].name}) — play another ${SUITS[duel.chainSuit].name} card → ×${duel.chain + 1}${duel.chain === 2 ? ' + bonus draw!' : ''}`
      : `⛓ play another ${SUITS[duel.chainSuit].name} card → CHAIN ×${duel.chain + 1}`;
    ctx.font = '800 14.5px Verdana, Geneva, sans-serif';
    const pw = ctx.measureText(label).width + 24;
    pill(ctx, 572 - pw / 2, 471, label, SUITS[duel.chainSuit].deep, '#ffffff', 14.5);
  }

  // particles + floaters
  duel.particles = duel.particles.filter((p) => t - p.born < p.life);
  for (const p of duel.particles) {
    const age = t - p.born;
    ctx.globalAlpha = clamp(1 - age / p.life, 0, 1);
    ctx.beginPath(); ctx.arc(p.x + p.vx * age, p.y + p.vy * age + 160 * age * age, p.r, 0, 7);
    ctx.fillStyle = p.color; ctx.fill();
  }
  ctx.globalAlpha = 1;
  duel.floaters = duel.floaters.filter((f) => t - f.born < 1.25);
  for (const f of duel.floaters) {
    const age = t - f.born;
    ctx.globalAlpha = clamp(1.3 - age, 0, 1);
    textShadow(ctx, f.s, f.x, f.y - age * 56, f.size, f.color);
  }
  ctx.globalAlpha = 1;
  // banner
  if (duel.banner && duel.banner.until > t) {
    const remain = duel.banner.until - t;
    ctx.globalAlpha = clamp(remain * 2.2, 0, 1);
    panel(ctx, 322, 282, 500, 76, 38, 'rgba(28,25,23,.92)', duel.banner.color, 4);
    textShadow(ctx, duel.banner.s, 572, 321, 40, duel.banner.color);
    ctx.globalAlpha = 1;
  }
  if (duel.phase === 'mulligan') drawMulligan(t);
  if (duel.paused) drawPause(t);
  drawHoverPreview(t);
}
function drawSidebar(t) {
  panel(ctx, SIDE_X, 42, W - SIDE_X, H - 42, 0, 'rgba(28,25,23,.9)', null);
  const x = SIDE_X + 14, w = W - SIDE_X - 28;
  // score block + chain meter
  panel(ctx, x, 50, w, 84, 16, '#fffbeb', '#f59e0b', 2.5);
  text(ctx, '✦ SCORE', x + 52, 68, 13, '#92400e');
  text(ctx, duel.score.toLocaleString(), x + 52, 98, 32, '#7c2d12');
  text(ctx, `best ${save.bestScore.toLocaleString()} · kills ${duel.stats.kills}`, x + 52, 122, 11.5, '#78716c', 'center', 700);
  const chainCol = duel.chainSuit ? SUITS[duel.chainSuit].color : '#d6d3d1';
  text(ctx, `⛓ CHAIN ×${Math.max(1, duel.chain)}`, x + w - 56, 68, 13, duel.chain >= 2 ? SUITS[duel.chainSuit].deep : '#78716c');
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.arc(x + w - 92 + i * 24, 94, 9, 0, 7);
    ctx.fillStyle = i < duel.chain ? chainCol : 'rgba(120,113,108,.25)'; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.stroke();
    if (i === 2) text(ctx, '🂡', x + w - 92 + i * 24, 95, 11, '#ffffff');
  }
  text(ctx, duel.chain >= 3 ? 'bonus card drawn!' : '×3 draws a card', x + w - 56, 122, 11, '#78716c', 'center', 700);
  // life comparison bars
  const bar = (y, label, life, max, color) => {
    text(ctx, label, x + 2, y, 12.5, '#e7e5e4', 'left');
    panel(ctx, x + 62, y - 9, w - 104, 18, 9, 'rgba(255,255,255,.18)', null);
    panel(ctx, x + 62, y - 9, Math.max(0, (w - 104) * clamp(life / max, 0, 1)), 18, 9, color, null);
    text(ctx, `${Math.max(0, life)}♥`, x + w - 2, y, 15.5, '#ffffff', 'right');
  };
  bar(150, 'RIVAL', duel.enemy.life, duel.enemy.maxLife, '#ef4444');
  bar(174, 'YOU', duel.player.life, duel.player.maxLife, '#22c55e');
  const energyRow = (y, label, side) => {
    text(ctx, label, x + 2, y, 12.5, '#e7e5e4', 'left');
    for (let i = 0; i < 10; i++) {
      const cx = x + 70 + i * 15.5;
      if (i < side.maxEnergy) gem(ctx, cx, y, 7.5, i < side.energy ? '#38bdf8' : '#78716c');
      else { ctx.beginPath(); ctx.arc(cx, y, 3, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fill(); }
    }
    text(ctx, `${side.energy}/${side.maxEnergy}`, x + w - 2, y, 14, '#7dd3fc', 'right');
  };
  energyRow(198, 'RIVAL ◆', duel.enemy);
  energyRow(220, 'YOUR ◆', duel.player);
  // Omen + Relics panel
  panel(ctx, x, 234, w, 78, 14, 'rgba(255,251,235,.96)', duel.omen.color, 2.5);
  text(ctx, `${duel.omen.icon} ${duel.omen.name.toUpperCase()}`, x + 8, 250, 13.5, '#7c2d12', 'left');
  text(ctx, `✦ ${save.relics.length}/${RELICS.length}`, x + w - 8, 250, 12.5, '#92400e', 'right');
  wrap(ctx, duel.omen.desc, x + w / 2, 268, w - 18, 11.5, '#57534e', 14, 700);
  if (save.relics.length) {
    save.relics.slice(0, 14).forEach((id, i) => {
      const r = RELIC_BY_ID[id]; if (!r) return;
      const cx = x + 17 + i * 16.2, cy = 296;
      ctx.beginPath(); ctx.arc(cx, cy, 10.5, 0, 7);
      ctx.fillStyle = r.color; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.stroke();
      text(ctx, r.icon, cx, cy + 0.5, 11.5, '#ffffff');
    });
  } else {
    text(ctx, 'Win a campaign duel → draft a Relic!', x + w / 2, 296, 11.5, '#a8a29e', 'center', 700);
  }
  // Rival Intent telegraph
  const intent = rivalIntent();
  panel(ctx, x, 320, w, 72, 14, intent.lethal ? 'rgba(127,29,29,.97)' : 'rgba(69,26,3,.95)',
    intent.lethal ? '#ef4444' : '#f59e0b', 2.5);
  text(ctx, intent.lethal ? '⚠ INTENT: LETHAL NEXT TURN!' : '👁 RIVAL INTENT — NEXT TURN', x + w / 2, 336, 13.5,
    intent.lethal ? '#fecaca' : '#fde047');
  const intentLines = [
    `⚔ board ${intent.boardAtk}${intent.spell ? ` + ${intent.spell.def.name} ${intent.spellDmg}` : ''} = ${intent.faceThreat} face`,
    intent.affordable
      ? `🃏 can play ${intent.affordable.def.name} ${intent.affordable.def.cost}◆/${intent.nextEnergy}◆`
      : `🃏 nothing affordable at ${intent.nextEnergy}◆!`,
  ];
  intentLines.forEach((l, i) => {
    ctx.font = '700 12px Verdana, Geneva, sans-serif';
    let s = l;
    while (ctx.measureText(s).width > w - 16 && s.length > 4) s = s.slice(0, -2);
    if (s !== l) s += '…';
    text(ctx, s, x + 8, 356 + i * 18, 12, '#fef9c3', 'left', 700);
  });
  // combat log
  panel(ctx, x, 400, w, 70, 14, 'rgba(255,251,235,.07)', 'rgba(255,255,255,.22)', 1.5);
  const lines = duel.log.slice(-3);
  lines.forEach((l, i) => {
    ctx.font = '700 11.5px Verdana, Geneva, sans-serif';
    let s = l;
    while (ctx.measureText(s).width > w - 16 && s.length > 4) s = s.slice(0, -2);
    if (s !== l) s += '…';
    text(ctx, s, x + 8, 418 + i * 18, 11.5, i === lines.length - 1 ? '#fef9c3' : 'rgba(231,229,228,.82)', 'left', 700);
  });
  // actions
  const myTurn = duel.phase === 'player';
  button(x, 478, w, 56, myTurn ? '⏭ END TURN (E)' : duel.phase === 'enemy' ? '⏳ RIVAL TURN…' : '⏭ END TURN',
    () => endPlayerTurn(), { disabled: !myTurn, color: '#22c55e', fg: '#052e16', size: 20 });
  const hpReady = myTurn && !duel.player.heroPowerUsed && duel.player.energy >= sparkCost(duel.player);
  button(x, 544, w, 48, `☀ SPARK ${sparkCost(duel.player)}◆ → ${sparkDmg(duel.player)} dmg (P)${duel.player.heroPowerUsed ? ' ✓used' : ''}`,
    () => { if (heroPower(duel.player)) sfx.blast(); }, { disabled: !hpReady, color: '#fbbf24', fg: '#451a03', size: 15.5 });
  button(x, 602, (w - 10) / 2, 42, '❓ HELP (H)', () => { helpReturn = 'duel'; screen = 'help'; }, { color: '#e7e5e4', fg: '#292524', size: 14 });
  button(x + (w + 10) / 2, 602, (w - 10) / 2, 42, save.muted ? '🔇 MUTE (M)' : '🔊 SOUND (M)', toggleMute, { color: '#e7e5e4', fg: '#292524', size: 14 });
  button(x, 652, w, 40, '🏳 CONCEDE', () => { if (duel.phase !== 'over') finishDuel(false); },
    { disabled: duel.phase === 'over', color: 'rgba(254,226,226,.16)', fg: '#fca5a5', size: 14 });
  void t;
}
function drawMulligan(t) {
  ctx.fillStyle = 'rgba(12,20,16,.55)'; ctx.fillRect(0, 42, MAIN_W, H - 42);
  panel(ctx, 262, 196, 620, 128, 24, '#fffbeb', '#f59e0b', 3.5);
  textShadow(ctx, 'YOUR OPENING HAND', 572, 232, 30, '#7c2d12');
  wrap(ctx, `${duel.rival.name} waits across the table — their hand is face-up above. Keep these ${duel.player.hand.length} cards, or redraw once for a fresh hand?`,
    572, 264, 560, 15.5, '#57534e', 21, 700);
  button(322, 352, 240, 56, '✓ KEEP HAND', () => { duel.phase = 'player'; duel.turn = 0; playerTurnStart(); }, { color: '#22c55e', fg: '#052e16', size: 20 });
  button(582, 352, 240, 56, '↺ REDRAW ONCE', () => {
    if (duel.mulliganUsed) return;
    duel.mulliganUsed = true;
    const p = duel.player;
    const n = p.hand.length;
    p.deck.push(...p.hand.map((i) => i.def.id)); p.hand = [];
    shuffle(p.deck, duel.rng);
    for (let i = 0; i < n; i++) drawCardTo(p, true);
    log('↺ You redraw your opening hand.');
    sfx.draw();
  }, { disabled: duel.mulliganUsed, color: '#38bdf8', fg: '#082f49', size: 20 });
  void t;
}
function drawPause(t) {
  ctx.fillStyle = 'rgba(12,20,16,.6)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, 440, 190, 400, 340, 24, '#fffbeb', '#f59e0b', 3.5);
  textShadow(ctx, 'PAUSED', 640, 242, 38, '#7c2d12');
  button(520, 282, 240, 52, '▶ RESUME', () => { duel.paused = false; }, { color: '#22c55e', fg: '#052e16', size: 19 });
  button(520, 346, 240, 52, '↺ RESTART DUEL', () => { const i = duel.rivalIdx, d = duel.daily; startDuel(i, { daily: d }); }, { color: '#38bdf8', fg: '#082f49', size: 18 });
  button(520, 410, 240, 52, '🗺 CAMPAIGN MAP', () => { screen = 'campaign'; }, { color: '#fbbf24', fg: '#451a03', size: 18 });
  button(520, 474, 240, 44, '🏳 CONCEDE', () => { duel.paused = false; finishDuel(false); }, { color: '#fecaca', fg: '#7f1d1d', size: 16 });
  void t;
}
function drawHoverPreview(t) {
  if (!duel || duel.phase === 'mulligan') return;
  // hovering an enemy hand card or any board creature shows it big in the log corner
  let inst = null;
  const eh = handLayout(duel.enemy);
  duel.enemy.hand.forEach((c, i) => { const r = eh[i];
    if (mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h) inst = c; });
  for (const side of [duel.enemy, duel.player]) {
    const bl = boardLayout(side);
    side.board.forEach((c, i) => { const r = bl[i];
      if (mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h) inst = c; });
  }
  if (!inst) return;
  const w = 196, h = 272;
  const x = clamp(mouse.x + 24, 8, SIDE_X - w - 8), y = clamp(mouse.y - h / 2, 48, H - h - 8);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 22;
  drawCard(ctx, inst, x, y, w, h, { t, selected: true, inHand: true });
  ctx.restore();
  const tips = inst.def.kw.map((k) => `${KEYWORDS[k].label}: ${KEYWORDS[k].tip}`);
  if (tips.length) {
    panel(ctx, x, y + h + 6, w, 22 + tips.length * 17, 10, 'rgba(28,25,23,.94)', '#fde047', 1.5);
    tips.forEach((s, i) => text(ctx, s, x + w / 2, y + h + 24 + i * 17, 11.5, '#fef9c3', 'center', 700));
  }
}

// ---------------- reward draft screen ----------------
function drawDraft(t) {
  skyBackground(t);
  const rival = RIVALS[draft.rivalIdx];
  const won = result && result.won && result.rivalIdx === draft.rivalIdx;
  textShadow(ctx, won ? '🏆 VICTORY! CHOOSE YOUR REWARD' : '🎁 CHOOSE YOUR REWARD', 640, 56, won ? 40 : 44, '#7c2d12');
  text(ctx, won
    ? `${rival.name} is beaten ${'★'.repeat(result.stars)}${'☆'.repeat(3 - result.stars)} · score ${result.score.toLocaleString()} · ${result.lifeLeft}♥ left — pick 1 of 3: Relics are permanent, drafted cards join your deck (${playerDeckIds().length} cards).`
    : `${rival.name} is beaten! Pick 1 of 3 — Relics are permanent passives, drafted cards join your deck (${playerDeckIds().length} cards) for every future duel.`,
    640, 96, 15.5, '#57534e', 'center', 700);
  // current relics strip
  if (save.relics.length) {
    let px = 640 - (save.relics.length * 128) / 2;
    for (const id of save.relics) {
      const r = RELIC_BY_ID[id]; if (!r) continue;
      px += pill(ctx, px, 116, `${r.icon} ${r.name}`, r.color, '#ffffff', 13) + 8;
    }
  } else {
    pill(ctx, 520, 116, 'No relics yet — your first pick starts the collection!', 'rgba(255,251,235,.95)', '#92400e', 13);
  }
  draft.choices.forEach((c, i) => {
    const x = 150 + i * 345, y = 168, w = 300, h = 392;
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    const picked = draft.picked === i, dimmed = draft.picked >= 0 && !picked;
    ctx.save();
    if (hover && draft.picked < 0) { ctx.shadowColor = '#fde047'; ctx.shadowBlur = 30; }
    if (picked) { ctx.shadowColor = '#22c55e'; ctx.shadowBlur = 34; }
    panel(ctx, x, y, w, h, 24, dimmed ? 'rgba(231,229,228,.9)' : '#fffbeb',
      picked ? '#22c55e' : c.kind === 'relic' ? RELIC_BY_ID[c.id].color : SUITS[CARD_BY_ID[c.id].suit].color, picked ? 5 : 3.5);
    ctx.restore();
    if (c.kind === 'relic') {
      const r = RELIC_BY_ID[c.id];
      text(ctx, '✦ RELIC — PERMANENT', x + w / 2, y + 34, 15, r.color);
      ctx.beginPath(); ctx.arc(x + w / 2, y + 132, 64, 0, 7);
      const g = ctx.createRadialGradient(x + w / 2 - 20, y + 108, 6, x + w / 2, y + 132, 70);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, r.color);
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
      text(ctx, r.icon, x + w / 2, y + 134, 62, '#ffffff');
      star(ctx, x + w / 2 - 84, y + 84, 15, '#f59e0b', t * 1.4);
      star(ctx, x + w / 2 + 84, y + 176, 12, '#f59e0b', -t * 1.2);
      textShadow(ctx, r.name, x + w / 2, y + 236, 28, '#292524');
      wrap(ctx, r.desc, x + w / 2, y + 276, w - 44, 17, '#57534e', 24, 700);
      text(ctx, 'Active in every duel from now on', x + w / 2, y + 338, 13.5, '#a8a29e', 'center', 700);
    } else {
      const def = CARD_BY_ID[c.id];
      text(ctx, '🂡 CARD — JOINS YOUR DECK', x + w / 2, y + 34, 15, SUITS[def.suit].deep);
      drawCard(ctx, def, x + w / 2 - 84, y + 48, 168, 236, { t, selected: hover || picked });
      text(ctx, `${SUITS[def.suit].glyph} ${def.rarity.toUpperCase()} · cost ${def.cost}◆${def.type === 'creature' ? ` · ${def.atk}⚔/${def.hp}♥` : ' · spell'}`,
        x + w / 2, y + 306, 14.5, SUITS[def.suit].deep);
    }
    button(x + 40, y + h - 58, w - 80, 44,
      picked ? '✓ YOURS!' : draft.picked >= 0 ? '—' : `PICK ${i + 1}`,
      () => pickDraft(i),
      { disabled: draft.picked >= 0, color: picked ? '#22c55e' : '#f59e0b', fg: picked ? '#052e16' : '#451a03', size: 18 });
    buttons.push({ x, y, w, h: h - 66, label: 'Draft choice ' + (i + 1), disabled: draft.picked >= 0, action: () => pickDraft(i) });
  });
  if (draft.picked >= 0) {
    const nextIdx = draft.rivalIdx + 1;
    if (nextIdx < RIVALS.length) {
      button(330, 592, 300, 56, `▶ NEXT: ${RIVALS[nextIdx].name.toUpperCase()}`, () => startDuel(nextIdx), { color: '#22c55e', fg: '#052e16', size: 18 });
    } else {
      button(330, 592, 300, 56, '♛ CHAMPION — PLAY AGAIN', () => startDuel(draft.rivalIdx), { color: '#22c55e', fg: '#052e16', size: 17 });
    }
    button(660, 592, 300, 56, '🗺 CAMPAIGN MAP', () => { screen = 'campaign'; }, { color: '#38bdf8', fg: '#082f49', size: 18 });
  } else {
    const beaten = RIVALS.filter((r) => save.stars[r.id]).length;
    const rank = seasonRank();
    pill(ctx, 640 - 330, 582, `♛ Ports beaten ${beaten}/${RIVALS.length}`, 'rgba(255,251,235,.95)', '#92400e', 14);
    pill(ctx, 640 - 140, 582, `★ Stars ${rank.stars}/${rank.maxStars} · ${rank.name}`, 'rgba(255,251,235,.95)', '#92400e', 14);
    pill(ctx, 640 + 90, 582, `✦ Relics ${save.relics.length}/${RELICS.length} · Deck ${playerDeckIds().length} · Seen ${save.seenCards.length}/${CARDS.length}`, 'rgba(255,251,235,.95)', '#92400e', 14);
    text(ctx, 'Keys 1 / 2 / 3 also pick · no wrong answer — build your deck your way', 640, 648, 15, '#57534e', 'center', 700);
  }
}

// ---------------- result (win & loss) ----------------
function drawResult(t) {
  const r = result;
  skyBackground(t, r.won);
  if (r.won && Math.random() < 0.12 && duel) burst(140 + Math.random() * 1000, 90 + Math.random() * 200,
    ['#f59e0b', '#38bdf8', '#4ade80', '#c084fc', '#fb7185'][(Math.random() * 5) | 0], 16, 200);
  if (duel) {
    duel.particles = duel.particles.filter((p) => t - p.born < p.life);
    for (const p of duel.particles) { const age = t - p.born;
      ctx.globalAlpha = clamp(1 - age / p.life, 0, 1);
      ctx.beginPath(); ctx.arc(p.x + p.vx * age, p.y + p.vy * age + 170 * age * age, p.r, 0, 7);
      ctx.fillStyle = p.color; ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  // rival portrait card on the left, player hero on the right of the panel
  ctx.save(); ctx.translate(196, 330); ctx.rotate(-0.06);
  drawCard(ctx, { def: { id: 'rival-' + r.rival.id, name: r.rival.name, suit: r.rival.suit, hue: r.rival.hue,
      art: r.rival.art, type: 'creature', rarity: 'legend', kw: [], cost: r.rivalIdx + 1,
      atk: Math.round(r.rival.skill * 10), hp: r.rival.life, text: `${r.rival.title}. “${r.rival.taunt}”` } },
    -105, -150, 210, 300, { t, dim: r.won });
  ctx.restore();
  panel(ctx, 400, 66, 640, 588, 28, 'rgba(255,251,235,.97)', r.won ? '#f59e0b' : '#9333ea', 4);
  if (r.won) {
    textShadow(ctx, '🏆 VICTORY!', 720, 126, 58, '#b45309');
    text(ctx, `${r.rival.name} bows to the Sunspire${r.daily ? ' — Daily Duel complete!' : ''}`, 720, 168, 19, '#57534e', 'center', 700);
    for (let s = 0; s < 3; s++) {
      const pop = 1 + Math.max(0, Math.sin(t * 3 + s)) * 0.06;
      star(ctx, 640 + s * 80, 222, 34 * pop, s < r.stars ? '#f59e0b' : '#e7e5e4');
      if (s < r.stars) star(ctx, 640 + s * 80, 222, 20 * pop, '#fde047');
    }
    text(ctx, r.stars === 3 ? 'PERFECT — fast and untouched-ish!' : r.stars === 2 ? 'A shining win!' : 'A win is a win!',
      720, 268, 16.5, '#92400e');
  } else {
    textShadow(ctx, '🌒 DEFEAT', 720, 126, 58, '#6b21a8');
    text(ctx, `${r.rival.name} keeps the spire… this time.`, 720, 168, 19, '#57534e', 'center', 700);
    wrap(ctx, `“${r.rival.taunt}”  Tip: their hand is face-up — save removal for their biggest threat, chain same-suit cards, and don't forget your 2◆ Spark.`,
      720, 206, 560, 15.5, '#78716c', 22, 700);
  }
  // stat grid
  const stats = [
    ['✦ SCORE', r.score.toLocaleString()], ['♥ LIFE LEFT', `${r.lifeLeft} / ${r.maxLife || 30}`],
    ['⏱ TURNS', String(r.turn)], ['🃏 CARDS PLAYED', String(r.stats.played)],
    ['💥 DAMAGE DEALT', String(r.stats.damage)], ['☠ CREATURES FELLED', String(r.stats.kills)],
    ['⛓ BEST CHAIN', `×${Math.max(1, r.stats.maxChain)}`],
    [r.omen ? `${r.omen.icon} OMEN` : '✦ BEST SCORE', r.omen ? r.omen.name : save.bestScore.toLocaleString()],
  ];
  stats.forEach(([k, v], i) => {
    const x = 440 + (i % 2) * 310, y = 306 + ((i / 2) | 0) * 62;
    panel(ctx, x, y, 290, 52, 14, r.won ? '#fef3c7' : '#f3e8ff', r.won ? '#fbbf24' : '#c084fc', 2);
    text(ctx, k, x + 16, y + 27, 14.5, '#78716c', 'left');
    text(ctx, v, x + 274, y + 27, 24, '#292524', 'right');
  });
  if (r.newAchievements.length) {
    text(ctx, '🏆 New: ' + r.newAchievements.map((a) => a.name).join(' · '), 720, 566, 15.5, '#b45309');
  }
  // right column: the reward draft on offer after a win, else your season record
  const rx = 1056, rw = 196;
  panel(ctx, rx, 66, rw, 588, 24, 'rgba(255,251,235,.96)', r.won ? '#f59e0b' : '#9333ea', 3);
  if (r.won && r.reward && draft && draft.rivalIdx === r.rivalIdx && draft.picked < 0) {
    textShadow(ctx, '🎁 REWARD', rx + rw / 2, 102, 21, '#7c2d12');
    textShadow(ctx, 'DRAFT', rx + rw / 2, 130, 21, '#7c2d12');
    text(ctx, 'pick 1 of 3', rx + rw / 2, 158, 14.5, '#92400e', 'center', 700);
    draft.choices.forEach((c, i) => {
      const y = 182 + i * 132;
      const isRelic = c.kind === 'relic';
      const name = isRelic ? RELIC_BY_ID[c.id].name : CARD_BY_ID[c.id].name;
      const col = isRelic ? RELIC_BY_ID[c.id].color : SUITS[CARD_BY_ID[c.id].suit].color;
      panel(ctx, rx + 14, y, rw - 28, 118, 16, '#fffbeb', col, 3);
      ctx.beginPath(); ctx.arc(rx + rw / 2, y + 38, 24, 0, 7);
      ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
      text(ctx, isRelic ? RELIC_BY_ID[c.id].icon : SUITS[CARD_BY_ID[c.id].suit].glyph, rx + rw / 2, y + 39, 26, '#ffffff');
      wrap(ctx, name, rx + rw / 2, y + 80, rw - 40, 16, '#292524', 19, 900);
      text(ctx, isRelic ? '✦ RELIC — permanent' : `🂡 ${CARD_BY_ID[c.id].rarity.toUpperCase()} — joins deck`,
        rx + rw / 2, y + 104, 11.5, '#78716c', 'center', 700);
    });
    text(ctx, 'claim below ↓', rx + rw / 2, 606, 14.5, '#b45309', 'center', 800);
  } else {
    const rank = seasonRank();
    textShadow(ctx, '⚓ SEASON', rx + rw / 2, 102, 21, '#7c2d12');
    textShadow(ctx, 'RECORD', rx + rw / 2, 130, 21, '#7c2d12');
    text(ctx, rank.name, rx + rw / 2, 160, 15.5, '#b45309');
    const rows = [
      ['⚔ RECORD', `${save.wins}W – ${save.losses}L`],
      ['🔥 STREAK', `${save.streak} · best ${save.bestStreak}`],
      ['♛ PORTS', `${RIVALS.filter((x) => save.stars[x.id]).length}/${RIVALS.length} beaten`],
      ['★ STARS', `${rank.stars}/${rank.maxStars}`],
      ['✦ RELICS', `${save.relics.length}/${RELICS.length}`],
      ['🗺 COLLECTION', `${save.seenCards.length}/${CARDS.length} seen`],
      ['🏆 BADGES', `${save.achievements.length}/${ACHIEVEMENTS.length}`],
      ['✦ BEST SCORE', save.bestScore.toLocaleString()],
    ];
    rows.forEach(([k, v], i) => {
      const y = 186 + i * 54;
      panel(ctx, rx + 14, y, rw - 28, 46, 12, r.won ? '#fef3c7' : '#f3e8ff', r.won ? '#fbbf24' : '#c084fc', 1.5);
      text(ctx, k, rx + rw / 2, y + 14, 11, '#78716c');
      text(ctx, v, rx + rw / 2, y + 33, 17, '#292524');
    });
  }
  const nextIdx = r.rivalIdx + 1;
  if (r.won && r.reward && !(duel && duel.rewardClaimed)) {
    button(448, 584, 272, 54, '🎁 CLAIM REWARD (1 OF 3)', () => openDraft(r.rivalIdx), { color: '#f59e0b', fg: '#451a03', size: 15.5 });
  } else if (r.won && nextIdx < RIVALS.length && !r.daily) {
    button(448, 584, 272, 54, `▶ NEXT: ${RIVALS[nextIdx].name.toUpperCase()}`, () => startDuel(nextIdx), { color: '#22c55e', fg: '#052e16', size: 17 });
  } else if (!r.won) {
    button(448, 584, 272, 54, '↺ REMATCH!', () => startDuel(r.rivalIdx, { daily: r.daily }), { color: '#22c55e', fg: '#052e16', size: 19 });
  } else {
    button(448, 584, 272, 54, '♛ CHAMPION — PLAY AGAIN', () => startDuel(r.rivalIdx, { daily: r.daily }), { color: '#22c55e', fg: '#052e16', size: 16 });
  }
  button(736, 584, 272, 54, '🗺 CAMPAIGN MAP', () => { screen = 'campaign'; }, { color: '#38bdf8', fg: '#082f49', size: 18 });
}

// ---------------- input ----------------
function toGame(ev) {
  const rect = canvas.getBoundingClientRect();
  const dpr = canvas.width / rect.width;
  return { x: ((ev.clientX - rect.left) * dpr - offX) / scale, y: ((ev.clientY - rect.top) * dpr - offY) / scale };
}
canvas.addEventListener('pointermove', (ev) => { mouse = toGame(ev); });
canvas.addEventListener('pointerdown', (ev) => {
  audioInit();
  const p = toGame(ev); mouse = p;
  handleClick(p.x, p.y);
});
function handleClick(x, y) {
  // buttons first (topmost last drawn)
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (!b.disabled && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { sfx.click(); b.action(); return; }
  }
  if (screen !== 'duel' || !duel || duel.paused || duel.phase !== 'player') return;
  const d = duel;
  // targeting a spell / attack target?
  const eb = boardLayout(d.enemy);
  const heroP = heroPos(d.enemy);
  if (d.targetingSpell >= 0) {
    const spellKind = d.player.hand[d.targetingSpell]?.def.fx?.kind;
    if (spellKind === 'buffOne') {
      const pb2 = boardLayout(d.player);
      for (let i = 0; i < d.player.board.length; i++) {
        const r = pb2[i];
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
          const idx = d.targetingSpell; d.targetingSpell = -1; d.selectedHand = -1;
          playCard(d.player, idx, { kind: 'minion', side: d.player, inst: d.player.board[i] });
          return;
        }
      }
      d.targetingSpell = -1; d.selectedHand = -1; return;
    }
    for (let i = 0; i < d.enemy.board.length; i++) {
      const r = eb[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        const idx = d.targetingSpell; d.targetingSpell = -1; d.selectedHand = -1;
        playCard(d.player, idx, { kind: 'minion', side: d.enemy, inst: d.enemy.board[i] });
        return;
      }
    }
    if (Math.hypot(x - heroP.x, y - heroP.y) <= 58) {
      const idx = d.targetingSpell; d.targetingSpell = -1; d.selectedHand = -1;
      playCard(d.player, idx, { kind: 'hero', side: d.enemy });
      return;
    }
    // own board / hero as spell target too (heal-by-blast is allowed, brave)
    const pb = boardLayout(d.player);
    for (let i = 0; i < d.player.board.length; i++) {
      const r = pb[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        const idx = d.targetingSpell; d.targetingSpell = -1; d.selectedHand = -1;
        playCard(d.player, idx, { kind: 'minion', side: d.player, inst: d.player.board[i] });
        return;
      }
    }
    d.targetingSpell = -1; return;
  }
  if (d.selectedAttacker >= 0) {
    const targets = validTargets(d.player);
    for (const tg of targets) {
      if (tg.kind === 'hero' && Math.hypot(x - heroP.x, y - heroP.y) <= 58) {
        const atk = d.player.board[d.selectedAttacker]; d.selectedAttacker = -1;
        attack(d.player, atk, tg); return;
      }
      if (tg.kind === 'minion') {
        const r = eb[d.enemy.board.indexOf(tg.inst)];
        if (r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
          const atk = d.player.board[d.selectedAttacker]; d.selectedAttacker = -1;
          attack(d.player, atk, tg); return;
        }
      }
    }
    // clicking another ready creature switches attacker (below); else cancel
    const pb = boardLayout(d.player);
    let onOwn = false;
    pb.forEach((r) => { if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) onOwn = true; });
    if (!onOwn) { d.selectedAttacker = -1; return; }
  }
  // own board: select attacker
  const pb = boardLayout(d.player);
  for (let i = d.player.board.length - 1; i >= 0; i--) {
    const r = pb[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      if (canAttack(d.player.board[i])) { d.selectedAttacker = i; d.selectedHand = -1; sfx.click(); }
      else { banner(d.player.board[i].frozen ? '❄ FROZEN' : d.player.board[i].sick ? '💤 RESTING — ready next turn' : '💤 ALREADY ATTACKED', '#38bdf8', 0.9); sfx.error(); }
      return;
    }
  }
  // hand cards (topmost = rightmost drawn last among overlaps; test reverse)
  const ph = handLayout(d.player);
  for (let i = d.player.hand.length - 1; i >= 0; i--) {
    const r = ph[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y - 26 && y <= r.y + r.h) {
      tryPlayFromHand(i);
      return;
    }
  }
}
function tryPlayFromHand(i) {
  const d = duel; if (!d || d.phase !== 'player') return;
  const inst = d.player.hand[i]; if (!inst) return;
  const err = canPlay(d.player, inst);
  if (err) { banner(`✕ ${err.toUpperCase()}`, '#ef4444', 0.9); sfx.error(); d.selectedHand = i; return; }
  if (inst.def.fx && ['dmg', 'frost', 'buffOne'].includes(inst.def.fx.kind)) {
    d.targetingSpell = i; d.selectedHand = i; d.selectedAttacker = -1; sfx.click();
    log(inst.def.fx.kind === 'buffOne'
      ? `✦ Choose a friendly creature for ${inst.def.name}…`
      : `🎯 Choose a target for ${inst.def.name}…`);
    return;
  }
  d.selectedHand = -1; d.selectedAttacker = -1;
  playCard(d.player, i, null);
}
window.addEventListener('keydown', (ev) => {
  audioInit();
  const k = ev.key;
  if (k === 'm' || k === 'M') { toggleMute(); return; }
  if (screen === 'title' && (k === 'Enter' || k === ' ')) { screen = 'campaign'; return; }
  if (screen === 'draft' && draft && /^[1-3]$/.test(k)) { pickDraft(Number(k) - 1); return; }
  if (screen === 'help' && (k === 'Escape' || k === 'h' || k === 'H')) { screen = helpReturn; return; }
  if ((screen === 'campaign' || screen === 'codex' || screen === 'achievements' || screen === 'deckbuilder') && k === 'Escape') { screen = 'campaign'; return; }
  if (screen === 'codex' && (k === 'ArrowRight' || k === 'ArrowLeft')) {
    codexPage = Math.max(0, codexPage + (k === 'ArrowRight' ? 1 : -1)); return;
  }
  if (screen === 'deckbuilder' && /^[1-4]$/.test(k)) {
    deckSuit = ['sun', 'tide', 'thorn', 'star'][Number(k) - 1]; return;
  }
  if (screen !== 'duel' || !duel) return;
  const d = duel;
  if (k === 'h' || k === 'H') { helpReturn = 'duel'; screen = 'help'; return; }
  if (k === 'Escape') {
    if (d.targetingSpell >= 0 || d.selectedAttacker >= 0 || d.selectedHand >= 0) {
      d.targetingSpell = -1; d.selectedAttacker = -1; d.selectedHand = -1;
    } else if (d.phase === 'player' || d.phase === 'mulligan') d.paused = !d.paused;
    return;
  }
  if (d.paused) return;
  if (d.phase === 'mulligan' && k === 'Enter') { d.phase = 'player'; d.turn = 0; playerTurnStart(); return; }
  if (d.phase !== 'player') return;
  if (/^[1-8]$/.test(k)) {
    const i = Number(k) - 1;
    if (d.player.hand[i]) { d.selectedHand = i; d.selectedAttacker = -1; sfx.click(); }
    return;
  }
  if (k === 'Enter') { if (d.selectedHand >= 0) tryPlayFromHand(d.selectedHand); return; }
  if (k === 'e' || k === 'E') { endPlayerTurn(); return; }
  if (k === 'p' || k === 'P') { if (heroPower(d.player)) sfx.blast(); else sfx.error(); return; }
  if (k === 'Tab') {
    ev.preventDefault();
    const ready = d.player.board.map((m, i) => i).filter((i) => canAttack(d.player.board[i]));
    if (!ready.length) { sfx.error(); return; }
    const cur = ready.indexOf(d.selectedAttacker);
    d.selectedAttacker = ready[(cur + 1) % ready.length];
    d.selectedHand = -1; d.targetCursor = 0; sfx.click();
    return;
  }
  if ((k === 'ArrowLeft' || k === 'ArrowRight') && d.selectedAttacker >= 0) {
    const targets = validTargets(d.player);
    d.targetCursor = (d.targetCursor + (k === 'ArrowRight' ? 1 : targets.length - 1)) % targets.length;
    const tg = targets[d.targetCursor];
    const p = tg.kind === 'hero' ? heroPos(d.enemy) : minionPos(d.enemy, tg.inst);
    if (p) floater(p.x, p.y - 84, '🎯', '#ffffff', 30);
    sfx.click();
    return;
  }
  if (k === ' ' && d.selectedAttacker >= 0) {
    ev.preventDefault();
    const targets = validTargets(d.player);
    const tg = targets[clamp(d.targetCursor, 0, targets.length - 1)];
    const atk = d.player.board[d.selectedAttacker];
    d.selectedAttacker = -1; d.targetCursor = 0;
    if (tg) attack(d.player, atk, tg);
  }
});

// ---------------- screenshot staging (?shot=…) ----------------
function stageDuel(rivalIdx, setup, omenId) {
  save.relics = ['dawn-charm', 'guard-banner', 'ember-sigil', 'sun-medal', 'chain-crown', 'ward-stone'];
  save.seenCards = CARDS.map((c) => c.id);
  save.stars = { pip: 3, marina: 3, bramble: 3, vesper: 2, solenne: 2, undertow: 2, brine: 1, thornmother: 1 };
  save.extraCards = ['sun-eclipse', 'star-nova'];
  startDuel(rivalIdx, { seed: 20261218, omen: omenId });
  const d = duel;
  d.phase = 'player'; d.turn = 6;
  const setSide = (side, life, maxLife, energy, maxEnergy, handIds, boardSpec, deckN, discard) => {
    side.life = life; side.maxLife = maxLife; side.energy = energy; side.maxEnergy = maxEnergy;
    side.hand = handIds.map(makeInst);
    side.board = boardSpec.map(([id, hp, flags]) => {
      const m = makeInst(id); m.sick = false; m.justPlayed = false;
      if (hp !== undefined) m.hp = hp;
      if (flags) Object.assign(m, flags);
      return m;
    });
    side.deck = side.deck.slice(0, deckN); side.discard = discard;
  };
  setup(d, setSide);
  screen = 'duel';
}
function stageShot(name) {
  if (name === 'title') {
    save.unlocked = 9; save.stars = { pip: 3, marina: 3, bramble: 3, vesper: 2, solenne: 2, undertow: 2, brine: 1, thornmother: 1 };
    save.relics = ['dawn-charm', 'guard-banner', 'ember-sigil', 'sun-medal', 'chain-crown', 'ward-stone'];
    save.wins = 21; save.losses = 6; save.duels = 27; save.streak = 4; save.bestStreak = 7;
    save.bestScore = 9120; save.seenCards = CARDS.slice(0, 58).map((c) => c.id);
    save.achievements = ACHIEVEMENTS.slice(0, 19).map((a) => a.id);
    screen = 'title'; return;
  }
  if (name === 'campaign') {
    save.unlocked = 9; save.stars = { pip: 3, marina: 3, bramble: 3, vesper: 2, solenne: 2, undertow: 2, brine: 1, thornmother: 1 };
    save.relics = ['dawn-charm', 'guard-banner', 'ember-sigil', 'sun-medal', 'chain-crown', 'ward-stone'];
    save.wins = 21; save.losses = 6; save.duels = 27; save.streak = 4; save.bestStreak = 7;
    save.bestScore = 9120; save.seenCards = CARDS.slice(0, 58).map((c) => c.id);
    save.achievements = ACHIEVEMENTS.slice(0, 19).map((a) => a.id);
    screen = 'campaign'; return;
  }
  if (name === 'codex') { codexFilter = 'all'; codexPage = 0; save.seenCards = CARDS.slice(0, 58).map((c) => c.id); screen = 'codex'; return; }
  if (name === 'deckbuilder') {
    save.seenCards = CARDS.slice(0, 58).map((c) => c.id);
    save.relics = ['dawn-charm', 'guard-banner', 'ember-sigil', 'sun-medal'];
    openDeckbuilder(); deckSuit = 'star'; return;
  }
  if (name === 'achievements') {
    save.achievements = ACHIEVEMENTS.slice(0, 19).map((a) => a.id);
    screen = 'achievements'; return;
  }
  if (name === 'draft') {
    save.relics = ['dawn-charm', 'guard-banner', 'ember-sigil', 'sun-medal'];
    save.extraCards = ['sun-eclipse'];
    save.unlocked = 8; save.stars = { pip: 3, marina: 3, bramble: 3, vesper: 2, solenne: 2, undertow: 2, brine: 1 };
    save.seenCards = CARDS.slice(0, 58).map((c) => c.id);
    save.wins = 18; save.losses = 5; save.duels = 23; save.streak = 3; save.bestStreak = 7; save.bestScore = 9120;
    save.achievements = ACHIEVEMENTS.slice(0, 19).map((a) => a.id);
    draft = { rivalIdx: 6, picked: -1, choices: [
      { kind: 'relic', id: 'ward-stone' }, { kind: 'card', id: 'star-titan' }, { kind: 'relic', id: 'chain-crown' }] };
    result = { won: true, stars: 3, score: 6840, rival: RIVALS[6], rivalIdx: 6, turn: 9, lifeLeft: 21, maxLife: 34,
      stats: { played: 16, damage: 29, kills: 7, maxChain: 4, lowestLife: 14, overkill: 2 },
      newAchievements: [], daily: false, omen: OMENS.find((o) => o.id === 'meteor-shower'), relics: save.relics.slice(), reward: true };
    screen = 'draft'; return;
  }
  if (name === 'cover') {
    stageDuel(8, (d, setSide) => {
      d.turn = 7;
      setSide(d.player, 24, 34, 4, 7,
        ['sun-banner', 'star-meteors', 'sun-paladin', 'tide-frost', 'star-unicorn', 'sun-blessing'],
        [['sun-chariot', 3, { atk: 6 }], ['thorn-kirin'], ['star-sphinx'], ['tide-captain', 4], ['thorn-bat']],
        21, 7);
      setSide(d.enemy, 17, 38, 4, 7,
        ['star-titan', 'star-nova', 'sun-queen', 'star-mirror', 'thorn-titan'],
        [['star-unicorn', 4, { shield: true }], ['sun-paladin', 5], ['star-bat', 2], ['tide-deepserpent', 6], ['star-golem', 3]],
        9, 8);
      save.bestScore = 9120; d.score = 4860; d.chain = 3; d.chainSuit = 'sun'; d.cardsThisTurn = 3;
      d.stats = { played: 15, damage: 21, kills: 6, maxChain: 3, lowestLife: 18, overkill: 0 };
      d.log = ['☄ Omen: Meteor Shower — Star +Shield',
        '⚑ Rally! Grove Kirin rallies the board +1⚔',
        '⛓ Suit Chain ×3 (Sun) — bonus card drawn!',
        '✸ Frenzy! Sun Chariot surges to 6⚔',
        '◈ Ward Stone ready · 6 Relics active',
        '👁 Intent: Eclipse Titan next turn!'];
      d.selectedAttacker = 0;
      setTimeout(() => { floater(509, 262, '-6', '#fca5a5', 42); burst(447, 254, '#fb923c', 22, 210); floater(175, 488, 'CHAIN ×3!', '#fde047', 33); }, 80);
    }, 'meteor-shower');
    return;
  }
  if (name === 'combo') {
    stageDuel(3, (d, setSide) => {
      d.turn = 8;
      setSide(d.player, 16, 34, 4, 8,
        ['star-comet', 'star-nova', 'thorn-spores', 'sun-dragon', 'tide-anchor'],
        [['star-fox'], ['thorn-serpent'], ['sun-golem', 5, { bonusGuard: true }], ['tide-diver'], ['thorn-wolf']], 11, 8);
      setSide(d.enemy, 9, 30, 3, 8,
        ['star-sovereign', 'star-dragon', 'star-wish', 'tide-wave'],
        [['star-golem', 3], ['star-witch'], ['tide-whale', 6, { frozen: 2 }], ['star-moth', 1]], 8, 9);
      save.bestScore = 6840; d.score = 4120; d.chain = 3; d.chainSuit = 'star'; d.cardsThisTurn = 4;
      d.stats = { played: 16, damage: 21, kills: 6, maxChain: 3, lowestLife: 9, overkill: 0 };
      d.log = ['★ Omen: Starfall — spells +1 dmg',
        '⛓ Chain ×3 (Star) — bonus card drawn!',
        '❄ Harbour Mist freezes Cloud Whale',
        '☠ Ivy Serpent: poison ready',
        '👁 Intent: Void Dragon next turn!',
        '🎯 Comet (5+1) can finish Golem…'];
      d.targetingSpell = 0; d.selectedHand = 0;
      setTimeout(() => { floater(700, 200, 'CHAIN ×3!', '#9333ea', 40); burst(512, 320, '#c084fc', 34, 260); }, 30);
    }, 'starfall');
    return;
  }
  if (name === 'win' || name === 'loss') {
    stageDuel(name === 'win' ? 8 : 4, (d, setSide) => {
      setSide(d.player, name === 'win' ? 22 : 0, 34, 3, 9, ['sun-dragon'], [['sun-queen'], ['tide-whale']], 6, 12);
      setSide(d.enemy, name === 'win' ? 0 : 11, 38, 2, 9, ['star-nova'], [['star-titan', 2]], 5, 13);
      d.turn = 11; d.phase = 'over'; d.score = name === 'win' ? 7340 : 3980;
    }, 'ember-storm');
    result = name === 'win'
      ? { won: true, stars: 3, score: 7340, rival: RIVALS[8], rivalIdx: 8, turn: 11, lifeLeft: 22, maxLife: 34,
          stats: { played: 19, damage: 34, kills: 8, maxChain: 4, lowestLife: 12, overkill: 3 },
          newAchievements: [ACHIEVEMENTS[2], ACHIEVEMENTS[21]], daily: false,
          omen: OMENS.find((o) => o.id === 'ember-storm'), relics: save.relics.slice(), reward: true }
      : { won: false, stars: 0, score: 3980, rival: RIVALS[4], rivalIdx: 4, turn: 11, lifeLeft: 0, maxLife: 34,
          stats: { played: 17, damage: 21, kills: 5, maxChain: 3, lowestLife: 0, overkill: 0 },
          newAchievements: [], daily: false, omen: OMENS[4], relics: save.relics.slice(), reward: false };
    save.wins = name === 'win' ? 22 : 21; save.losses = name === 'win' ? 6 : 7; save.duels = 28;
    save.streak = name === 'win' ? 5 : 0; save.bestStreak = 7; save.bestScore = 9120;
    save.seenCards = CARDS.slice(0, 58).map((c) => c.id);
    save.achievements = ACHIEVEMENTS.slice(0, 19).map((a) => a.id);
    if (name === 'win') {
      save.stars = { pip: 3, marina: 3, bramble: 3, vesper: 2, solenne: 2, undertow: 2, brine: 1, thornmother: 1, eclipse: 3 };
      draft = { rivalIdx: 8, picked: -1, choices: [
        { kind: 'relic', id: 'chain-link' }, { kind: 'card', id: 'star-sovereign' }, { kind: 'relic', id: 'star-compass' }] };
    }
    screen = 'result';
    return;
  }
}

// ---------------- main loop ----------------
let frames = 0;
function frame() {
  const t = now();
  buttons = [];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0c4a6e'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  let sx = 0, sy = 0;
  if (duel && duel.shake > 0) {
    duel.shake = Math.max(0, duel.shake - 0.016);
    sx = (Math.random() - 0.5) * duel.shake * 22;
    sy = (Math.random() - 0.5) * duel.shake * 16;
  }
  ctx.setTransform(scale, 0, 0, scale, offX + sx * scale, offY + sy * scale);
  if (screen === 'title') drawTitle(t);
  else if (screen === 'campaign') drawCampaign(t);
  else if (screen === 'codex') drawCodex(t);
  else if (screen === 'deckbuilder') drawDeckbuilder(t);
  else if (screen === 'achievements') drawAchievements(t);
  else if (screen === 'help') drawHelp(t);
  else if (screen === 'duel' && duel) drawDuel(t);
  else if (screen === 'result' && result) drawResult(t);
  else if (screen === 'draft' && draft) drawDraft(t);
  drawToasts(t);
  frames++;
  if (frames === 12) window.__shotReady = true;
  requestAnimationFrame(frame);
}
const params = new URLSearchParams(location.search);
if (params.get('shot')) stageShot(params.get('shot'));
requestAnimationFrame(frame);

// Test / automation handle (also handy for curious players in devtools).
window.__game = {
  get screen() { return screen; },
  get buttons() { return buttons; },
  get duel() { return duel; },
  get result() { return result; },
  get save() { return save; },
  cards: CARDS.length, rivals: RIVALS.length, achievements: ACHIEVEMENTS.length,
  relics: RELICS.length, omens: OMENS.length,
  get deckEdit() { return deckEdit; },
  openDeckbuilder, seasonRank,
  get draft() { return draft; },
  intent: () => (duel ? rivalIntent() : null),
  openDraft, pickDraft,
  startDuel: (i, opts) => startDuel(i, opts),
  goto: (s) => { screen = s; },
  stageShot,
  // debug helpers for headless verification (real UI clicks still drive play)
  debugSetLives: (p, e) => { if (duel) { duel.player.life = p; duel.enemy.life = e; } },
  debugGiveBoard: (side, ids) => {
    if (!duel) return;
    const s = side === 'player' ? duel.player : duel.enemy;
    s.board = ids.map((id) => { const m = makeInst(id); m.sick = false; return m; });
  },
  debugSetHand: (side, ids) => {
    if (!duel) return;
    const s = side === 'player' ? duel.player : duel.enemy;
    s.hand = ids.map(makeInst);
  },
  debugEnergy: (n) => { if (duel) { duel.player.energy = n; duel.player.maxEnergy = Math.max(duel.player.maxEnergy, n); } },
};
