// Sunspire Duel — a complete original duelling card game for the desktop
// browser. Climb a ladder of six rivals (Pip the Page to The Undertow),
// play creatures and spells from four suits (Sun / Tide / Thorn / Star)
// with Guard, Shield, Poison, Swift and Bloom keywords, chain same-suit
// Suit Chains for score and card draw, spend a growing energy curve, use
// your hero power, and read the rival's face-up hand to plan around it.
// NEW in v2: after every campaign win, draft 1 of 3 rewards — a permanent
// Relic (eight passives: +life, bigger opening hand, cheaper/stronger
// Spark, Guard+Shield banner, turn-start healing…) or a card added to
// your deck for good. Every duel rolls an Omen (Solar Wind, High Tide,
// Bramble Rain, Starfall, Ember Storm, Calm Dawn) that bends the rules
// for both sides, and a Rival Intent telegraph reads their face-up hand
// and board to warn you about next turn's damage and biggest play.
// Campaign ladder with stars and unlocks, Daily Duel (date-seeded), three
// difficulties, a 44-card codex, 22 achievements, synthesized WebAudio,
// full keyboard + mouse play, localStorage save. Zero network requests.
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
  relics: [], extraCards: [], drafts: 0 };
const hasRelic = (id) => save.relics.includes(id);
const playerDeckIds = () => [...PLAYER_DECK, ...save.extraCards.filter((id) => CARD_BY_ID[id])];
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s) save = { ...save, ...s }; } catch (e) { /* fresh save */ }
setMuted(!!save.muted);
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* private mode */ } }
const difficulty = () => DIFFICULTIES.find((d) => d.id === save.difficulty) || DIFFICULTIES[1];

// ---------------- global UI state ----------------
let screen = 'title'; // title | campaign | codex | achievements | help | duel | result | draft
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
    discard: 0, energy: 0, maxEnergy: 0, fatigue: 0, heroPowerUsed: false };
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
    bannerUsed: false, rewardClaimed: false,
    turn: 0, phase: 'mulligan', score: 0, log: [], floaters: [], particles: [],
    selectedHand: -1, selectedAttacker: -1, targetingSpell: -1, targetCursor: 0,
    chainSuit: null, chain: 0, cardsThisTurn: 0, suitCounts: {},
    banner: null, shake: 0, heroFlash: { player: 0, enemy: 0 },
    stats: { played: 0, damage: 0, kills: 0, maxChain: 0, lowestLife: 30, overkill: 0 },
    newAchievements: [], aiBusy: false, mulliganUsed: false,
  };
  if (omen.id === 'calm-dawn') { duel.player.maxEnergy = 1; duel.enemy.maxEnergy = 1; }
  const opening = 5 + (hasRelic('tide-pearl') ? 1 : 0);
  for (let i = 0; i < opening; i++) drawCardTo(duel.player, true); // you open with 5 (+1 Tide Pearl), rival with 4
  for (let i = 0; i < 4; i++) drawCardTo(duel.enemy, true);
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
function canPlay(side, inst) {
  if (side.energy < inst.def.cost) return 'Not enough energy';
  if (inst.def.type === 'creature' && side.board.length >= 5) return 'Board is full (5)';
  return null;
}
function playCard(side, handIdx, target) {
  const inst = side.hand[handIdx];
  if (!inst || canPlay(side, inst)) return false;
  const def = inst.def;
  side.energy -= def.cost;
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
      if (duel.chain >= 4) unlock('chain-4');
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
    if (isPlayer && hasRelic('thorn-crown')) { inst.hp += 1; inst.maxHp += 1; log(`❧ Thorn Crown: ${def.name} +1 ♥.`); }
    if (isPlayer && hasRelic('guard-banner') && !duel.bannerUsed) {
      duel.bannerUsed = true;
      if (!inst.def.kw.includes('guard')) inst.bonusGuard = true;
      inst.shield = true;
      log(`▦ Guard Banner: ${def.name} gains Guard + Shield!`);
    }
    side.board.push(inst);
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
  if (fx.kind === 'dmg' && target) {
    if (spellBonus) log(`★ Starfall: ${def.name} deals +1 damage!`);
    dealDamage(side, target, fx.amt + spellBonus, def.name);
    if (fx.amt + spellBonus >= 5) sfx.blast(); else sfx.hit();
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
    m.hp -= amt;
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
    const healed = Math.min(attacker.atk, side.maxLife - side.life);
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
    save.stars[duel.rival.id] = Math.max(save.stars[duel.rival.id] || 0, stars);
    save.unlocked = Math.max(save.unlocked, Math.min(RIVALS.length, duel.rivalIdx + 2));
    const beaten = RIVALS.filter((r) => save.stars[r.id]).length;
    if (beaten >= 3) unlock('ladder-3');
    if (beaten >= RIVALS.length) unlock('champion');
    sfx.win();
  } else {
    save.losses++;
    sfx.lose();
  }
  save.duels++;
  save.bestScore = Math.max(save.bestScore, duel.score);
  persist();
  result = { won, stars, score: duel.score, rival: duel.rival, rivalIdx: duel.rivalIdx,
    turn: duel.turn, lifeLeft, maxLife: duel.player.maxLife, stats: { ...duel.stats }, newAchievements: duel.newAchievements.slice(), daily: duel.daily,
    omen: duel.omen, relics: save.relics.slice(), reward: won && !duel.daily };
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
      if (pick.inst.def.fx && pick.inst.def.fx.kind === 'dmg') {
        target = aiSpellTarget(pick.inst.def.fx.amt);
        if (!target) { /* hold the spell */ }
      }
      if (!(pick.inst.def.fx && pick.inst.def.fx.kind === 'dmg' && !target)) {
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
  const spell = e.hand.filter((c) => c.def.fx && c.def.fx.kind === 'dmg')
    .sort((a, b) => b.def.fx.amt - a.def.fx.amt)[0];
  const spellDmg = spell ? spell.def.fx.amt + (duel.omen.id === 'starfall' ? 1 : 0) : 0;
  const faceThreat = boardAtk + spellDmg + (!e.heroPowerUsed && nextEnergy >= 2 ? sparkDmg(e) : 0);
  return { boardAtk, nextEnergy, affordable, spell, spellDmg, faceThreat,
    lethal: faceThreat >= p.life && !p.board.some(isGuard) };
}

// ---------------- reward draft (pick 1 of 3 after a campaign win) ----------------
function openDraft(rivalIdx) {
  const rng = mulberry32((Math.random() * 1e9) | 0);
  const relicPool = shuffle(RELICS.filter((r) => !hasRelic(r.id)).map((r) => r.id), rng);
  const cardPool = shuffle(CARDS.filter((c) => c.rarity === 'epic' || c.rarity === 'legend' || c.rarity === 'rare').map((c) => c.id), rng);
  const choices = [];
  if (relicPool[0]) choices.push({ kind: 'relic', id: relicPool[0] });
  choices.push({ kind: 'card', id: cardPool[0] });
  if (relicPool[1]) choices.push({ kind: 'relic', id: relicPool[1] });
  else choices.push({ kind: 'card', id: cardPool[1] });
  draft = { choices, rivalIdx, picked: -1 };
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
    const w = 152, h = 212;
    const spacing = n <= 1 ? 0 : Math.min(w * 0.94, (MAIN_W - 170 - w) / (n - 1));
    const total = w + spacing * (n - 1);
    const x0 = 158 + (MAIN_W - 168 - total) / 2;
    for (let i = 0; i < n; i++) out.push({ x: x0 + i * spacing, y: 492, w, h });
  } else {
    const w = 82, h = 112;
    const spacing = n <= 1 ? 0 : Math.min(w * 1.04, (MAIN_W - 300 - w) / (n - 1));
    const total = w + spacing * (n - 1);
    const x0 = 168 + (MAIN_W - 190 - total) / 2;
    for (let i = 0; i < n; i++) out.push({ x: x0 + i * spacing, y: 50, w, h });
  }
  return out;
}
function boardLayout(side) {
  const n = side.board.length; const out = [];
  const w = 110, h = 142;
  const spacing = w + 14;
  const total = n ? w + spacing * (n - 1) : 0;
  const x0 = 150 + (MAIN_W - 170 - total) / 2;
  const y = side === duel.player ? 330 : 172;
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
  const fan = ['sun-queen', 'tide-leviathan', 'thorn-elder', 'star-sovereign', 'sun-dragon'];
  fan.forEach((id, i) => {
    ctx.save();
    ctx.translate(640 + (i - 2) * 205, 416 + Math.abs(i - 2) * 24 + Math.sin(t * 1.6 + i) * 5);
    ctx.rotate((i - 2) * 0.13);
    drawCard(ctx, CARD_BY_ID[id], -84, -118, 168, 236, { t });
    ctx.restore();
  });
  logo(640, 168, 74, t);
  panel(ctx, 330, 262, 620, 40, 20, 'rgba(255,251,235,.92)', '#f59e0b', 2);
  text(ctx, '44 cards · 6 rivals · Suit Chains · Relic drafts · Omens · Intent', 640, 283, 17.5, '#7c2d12');
  const beaten = RIVALS.filter((r) => save.stars[r.id]).length;
  button(490, 540, 300, 58, beaten ? '▶  CONTINUE THE LADDER' : '▶  START THE LADDER', () => { screen = 'campaign'; }, { size: 21 });
  button(330, 614, 196, 46, '🗺 CAMPAIGN', () => { screen = 'campaign'; }, { color: '#38bdf8', fg: '#082f49', size: 17 });
  button(542, 614, 196, 46, '🂡 CARD CODEX', () => { screen = 'codex'; }, { color: '#4ade80', fg: '#052e16', size: 17 });
  button(754, 614, 196, 46, '❓ HOW TO PLAY', () => { helpReturn = 'title'; screen = 'help'; }, { color: '#c084fc', fg: '#3b0764', size: 17 });
  // stats strip
  const totalStars = Object.values(save.stars).reduce((a, b) => a + b, 0);
  pill(ctx, 28, 24, `♛ Rivals beaten ${beaten}/6`, 'rgba(255,251,235,.94)', '#92400e', 15);
  pill(ctx, 28, 62, `★ Stars ${totalStars}/18`, 'rgba(255,251,235,.94)', '#92400e', 15);
  pill(ctx, 28, 100, `🏆 Achievements ${save.achievements.length}/${ACHIEVEMENTS.length}`, 'rgba(255,251,235,.94)', '#92400e', 15);
  pill(ctx, 28, 138, `✦ Best score ${save.bestScore.toLocaleString()}`, 'rgba(255,251,235,.94)', '#92400e', 15);
  pill(ctx, 28, 176, `⚔ Wins ${save.wins} · Losses ${save.losses}`, 'rgba(255,251,235,.94)', '#92400e', 15);
  pill(ctx, 28, 214, `✦ Relics ${save.relics.length}/8 · Deck ${playerDeckIds().length} cards`, 'rgba(255,251,235,.94)', '#92400e', 15);
  button(1112, 24, 140, 40, save.muted ? '🔇 MUTED (M)' : '🔊 SOUND (M)', toggleMute, { color: '#fffbeb', fg: '#92400e', size: 14 });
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
  textShadow(ctx, 'THE SUNSPIRE LADDER', 640, 52, 42, '#7c2d12');
  text(ctx, 'Beat a rival to unlock the next — then draft a Relic or a card for your deck!', 640, 88, 16.5, '#57534e', 'center', 700);
  if (save.relics.length) {
    let px = 640 - (save.relics.length * 126) / 2;
    for (const id of save.relics) { const r = RELIC_BY_ID[id]; if (r) px += pill(ctx, px, 104, `${r.icon} ${r.name}`, r.color, '#ffffff', 12.5) + 8; }
  }
  // winding path
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 7; ctx.setLineDash([2, 16]); ctx.lineCap = 'round';
  ctx.beginPath();
  RIVALS.forEach((r, i) => { const x = 140 + i * 200, y = 330 + (i % 2 ? -58 : 58); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.stroke(); ctx.setLineDash([]);
  RIVALS.forEach((r, i) => {
    const x = 140 + i * 200, y = 330 + (i % 2 ? -58 : 58);
    const locked = i + 1 > save.unlocked;
    const stars = save.stars[r.id] || 0;
    const hover = mouse.x >= x - 88 && mouse.x <= x + 88 && mouse.y >= y - 118 && mouse.y <= y + 128;
    ctx.save();
    if (hover && !locked) { ctx.shadowColor = '#fde047'; ctx.shadowBlur = 24; }
    panel(ctx, x - 88, y - 118, 176, 246, 18, locked ? 'rgba(231,229,228,.94)' : '#fffbeb', SUITS[r.suit].color, 3.5);
    ctx.restore();
    // portrait
    ctx.save(); rr(ctx, x - 74, y - 104, 148, 104, 12); ctx.clip();
    paintArt(ctx, { suit: r.suit, hue: r.hue, art: r.art }, x - 74, y - 104, 148, 104, t);
    ctx.restore();
    if (locked) { text(ctx, '🔒', x, y - 52, 44, '#57534e'); }
    text(ctx, `${i + 1}. ${r.name}`, x, y + 16, 16.5, locked ? '#78716c' : '#292524');
    wrap(ctx, r.title, x, y + 38, 162, 12, '#78716c', 15, 700);
    heart(ctx, x - 42, y + 72, 13, '#e11d48');
    text(ctx, String(r.life + difficulty().lifeDelta), x - 14, y + 72, 18, '#9f1239', 'left');
    text(ctx, `${SUITS[r.suit].glyph} ${SUITS[r.suit].name}`, x + 52, y + 72, 14, SUITS[r.suit].deep);
    for (let s = 0; s < 3; s++) star(ctx, x - 30 + s * 30, y + 102, 13, s < stars ? '#f59e0b' : '#d6d3d1');
    buttons.push({ x: x - 88, y: y - 118, w: 176, h: 246, label: 'Duel ' + r.name, disabled: locked,
      action: () => startDuel(i) });
    if (!locked) text(ctx, hover ? '⚔ DUEL!' : 'click to duel', x, y + 142, 13.5, hover ? '#b45309' : '#a8a29e');
  });
  // difficulty + daily + nav
  text(ctx, 'DIFFICULTY', 250, 566, 14, '#7c2d12');
  DIFFICULTIES.forEach((d, i) => {
    button(130 + i * 168, 584, 156, 44, (save.difficulty === d.id ? '● ' : '') + d.name.toUpperCase(),
      () => { save.difficulty = d.id; persist(); sfx.click(); },
      { color: save.difficulty === d.id ? '#f59e0b' : '#fffbeb', fg: '#7c2d12', size: 16 });
  });
  text(ctx, difficulty().desc, 382, 648, 13.5, '#57534e', 'center', 700);
  const di = dailyRivalIdx();
  const today = new Date().toISOString().slice(0, 10);
  const dailyDone = save.dailyWins.includes(today);
  button(730, 584, 300, 52, `☼ DAILY DUEL — ${RIVALS[di].name}${dailyDone ? ' ✓' : ''}`,
    () => startDuel(di, { daily: true, seed: hashStr('daily-duel-' + today) }),
    { color: '#38bdf8', fg: '#082f49', size: 17 });
  text(ctx, 'Same shuffle for everyone today · win for the Daily Duelist badge', 880, 652, 13, '#57534e', 'center', 700);
  button(28, 24, 150, 42, '← TITLE', () => { screen = 'title'; }, { color: '#fffbeb', fg: '#92400e', size: 15 });
  button(1062, 24, 190, 42, `🏆 BADGES ${save.achievements.length}/${ACHIEVEMENTS.length}`, () => { screen = 'achievements'; }, { color: '#fffbeb', fg: '#92400e', size: 15 });
  button(1062, 76, 190, 42, '🂡 CARD CODEX', () => { screen = 'codex'; }, { color: '#fffbeb', fg: '#166534', size: 15 });
}

// ---------------- codex / achievements / help ----------------
function drawCodex(t) {
  skyBackground(t);
  textShadow(ctx, `CARD CODEX — ALL ${CARDS.length} CARDS`, 640, 40, 34, '#7c2d12');
  const filters = [['all', 'ALL SUITS'], ...Object.entries(SUITS).map(([k, s]) => [k, `${s.glyph} ${s.name.toUpperCase()}`])];
  filters.forEach(([k, label], i) => {
    button(300 + i * 140, 62, 130, 38, label, () => { codexFilter = k; sfx.click(); },
      { color: codexFilter === k ? '#f59e0b' : '#fffbeb', fg: '#7c2d12', size: 14 });
  });
  const list = CARDS.filter((c) => codexFilter === 'all' || c.suit === codexFilter);
  const cols = codexFilter === 'all' ? 11 : 6;
  const w = codexFilter === 'all' ? 104 : 150, h = codexFilter === 'all' ? 126 : 190, gapX = 8, gapY = 10;
  const rows = Math.ceil(list.length / cols);
  const totalW = cols * w + (cols - 1) * gapX;
  const x0 = (W - totalW) / 2, y0 = rows > 2 ? 112 : 128;
  list.forEach((c, i) => {
    const x = x0 + (i % cols) * (w + gapX), y = y0 + ((i / cols) | 0) * (h + gapY);
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    drawCard(ctx, c, x, y, w, h, { t, lift: hover ? 6 : 0, selected: hover });
  });
  if (codexFilter !== 'all') {
    const s = SUITS[codexFilter];
    const blurb = { sun: 'Sun — swift attackers and direct light. Burn them down before noon.',
      tide: 'Tide — guards, shields and card draw. The harbour always holds.',
      thorn: 'Thorn — poison, healing and growing things. The garden bites back.',
      star: 'Star — tricks, energy and falling comets. Wish carefully.' }[codexFilter];
    panel(ctx, 340, 536, 600, 48, 24, 'rgba(255,251,235,.95)', s.color, 2.5);
    text(ctx, blurb, 640, 561, 16, s.deep);
    // keyword legend
    let px = 250;
    for (const k of Object.values(KEYWORDS)) px += pill(ctx, px, 602, `${k.label}: ${k.tip}`, 'rgba(255,251,235,.95)', '#44403c', 12.5) + 10;
  }
  button(28, 24, 150, 42, '← BACK', () => { screen = 'campaign'; }, { color: '#fffbeb', fg: '#92400e', size: 15 });
}
function drawAchievements(t) {
  skyBackground(t);
  textShadow(ctx, `ACHIEVEMENTS ${save.achievements.length}/${ACHIEVEMENTS.length}`, 640, 52, 36, '#7c2d12');
  ACHIEVEMENTS.forEach((a, i) => {
    const col = i % 4, row = (i / 4) | 0;
    const x = 36 + col * 306, y = 92 + row * 100;
    const got = save.achievements.includes(a.id);
    panel(ctx, x, y, 292, 88, 16, got ? '#fffbeb' : 'rgba(231,229,228,.88)', got ? '#f59e0b' : '#d6d3d1', 2.5);
    ctx.beginPath(); ctx.arc(x + 38, y + 44, 25, 0, 7);
    ctx.fillStyle = got ? '#f59e0b' : '#d6d3d1'; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, got ? a.icon : '?', x + 38, y + 45, 24, '#ffffff');
    text(ctx, a.name, x + 74, y + 28, 16.5, got ? '#292524' : '#78716c', 'left');
    wrap(ctx, a.desc, x + 74, y + 54, 202, 12.5, '#78716c', 16, 700, 'left');
    if (got) text(ctx, '✓', x + 266, y + 26, 22, '#16a34a');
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
    ['🌅 Omen', 'Every duel rolls an Omen (Solar Wind, Starfall, High Tide…) that bends'],
    ['', 'the rules for both sides. It is shown in the sidebar all duel long.'],
    ['🎁 Rewards', 'Win a campaign duel, then draft 1 of 3: a permanent Relic passive'],
    ['', '(+life, cheaper Spark, Guard Banner…) or a card for your deck.'],
    ['⌨ Keys', '1–8 select card · Enter play · Tab cycle attacker · ←/→ choose target · Space attack'],
    ['', 'E end turn · P hero power · H help · M mute · Esc cancel / pause'],
  ];
  lines.forEach(([k, v], i) => {
    if (k) text(ctx, k, 250, 138 + i * 29, 16, '#b45309', 'left');
    text(ctx, v, 420, 138 + i * 29, 15, '#44403c', 'left', 700);
  });
  let px = 250;
  for (const k of Object.values(KEYWORDS)) px += pill(ctx, px, 640, `${k.label}: ${k.tip}`, '#fef3c7', '#92400e', 12) + 8;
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
  panel(ctx, 156, 164, MAIN_W - 176, 158, 20, 'rgba(127,29,29,.28)', 'rgba(254,202,202,.55)', 2);
  panel(ctx, 156, 322, MAIN_W - 176, 158, 20, 'rgba(20,83,45,.32)', 'rgba(187,247,208,.55)', 2);
  text(ctx, `${duel.rival.name.toUpperCase()}'S BOARD`, 176, 182, 13, 'rgba(254,226,226,.9)', 'left');
  text(ctx, 'YOUR BOARD', 176, 340, 13, 'rgba(220,252,231,.9)', 'left');
  if (!duel.enemy.board.length) text(ctx, '— no creatures —', 572, 243, 17, 'rgba(255,255,255,.55)');
  if (!duel.player.board.length) text(ctx, '— play a creature from your hand —', 572, 401, 17, 'rgba(255,255,255,.6)');

  // header
  panel(ctx, 0, 0, W, 42, 0, 'rgba(28,25,23,.88)', null);
  text(ctx, `☀ SUNSPIRE DUEL`, 16, 22, 17, '#fde047', 'left');
  text(ctx, `${duel.daily ? '☼ DAILY DUEL · ' : ''}vs ${duel.rival.name}, ${duel.rival.title}`, 512, 22, 16.5, '#ffffff');
  text(ctx, `TURN ${Math.max(1, duel.turn)}`, 986, 22, 16, '#fde047', 'right');
  text(ctx, duel.phase === 'player' ? '● YOUR MOVE' : duel.phase === 'enemy' ? '● RIVAL MOVING…' : duel.phase === 'mulligan' ? '● OPENING HAND' : '● DUEL OVER',
    1258, 22, 15, duel.phase === 'player' ? '#4ade80' : '#fca5a5', 'right');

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
      text(ctx, '🎯', r.x + r.w / 2, r.y - 14, 20, '#ffffff'); }
    if (isGuard(inst)) { ctx.beginPath(); ctx.arc(r.x + r.w - 15, r.y + 15, 14, 0, 7);
      ctx.fillStyle = '#7c2d12'; ctx.fill(); ctx.strokeStyle = '#ffedd5'; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, '🛡', r.x + r.w - 15, r.y + 16, 15, '#ffedd5'); }
  });
  // player board
  const pb = boardLayout(duel.player);
  duel.player.board.forEach((inst, i) => {
    const r = pb[i];
    const ready = duel.phase === 'player' && canAttack(inst);
    drawCard(ctx, inst, r.x, r.y, r.w, r.h, { t, selected: duel.selectedAttacker === i,
      playable: ready && duel.selectedAttacker !== i, dim: duel.phase === 'player' && !canAttack(inst) && !inst.frozen });
    if (ready) text(ctx, '⚔ READY', r.x + r.w / 2, r.y - 13, 14.5, '#fde047');
    if (isGuard(inst)) { ctx.beginPath(); ctx.arc(r.x + r.w - 15, r.y + 15, 14, 0, 7);
      ctx.fillStyle = '#14532d'; ctx.fill(); ctx.strokeStyle = '#dcfce7'; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, '🛡', r.x + r.w - 15, r.y + 16, 15, '#dcfce7'); }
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
  if (!duel.player.hand.length && duel.phase !== 'over') text(ctx, 'Your hand is empty — end turn to draw.', 572, 580, 18, 'rgba(255,255,255,.85)');
  if (duel.chain >= 1 && duel.phase === 'player' && duel.player.hand.some((c) => c.def.suit === duel.chainSuit)) {
    const label = `⛓ play another ${SUITS[duel.chainSuit].name} card → CHAIN ×${duel.chain + 1}${duel.chain === 2 ? ' + draw!' : ''}`;
    ctx.font = '800 13px Verdana, Geneva, sans-serif';
    const pw = ctx.measureText(label).width + 24;
    pill(ctx, 572 - pw / 2, 462, label, SUITS[duel.chainSuit].deep, '#ffffff', 13);
  }

  drawSidebar(t);
  // centre prompts
  if (spellTargeting) {
    const def = duel.player.hand[duel.targetingSpell]?.def;
    panel(ctx, 262, 292, 620, 44, 22, 'rgba(127,29,29,.95)', '#fca5a5', 2.5);
    text(ctx, `🎯 ${def ? def.name : 'Spell'}: click an enemy creature or the rival hero (Esc cancels)`, 572, 315, 17, '#ffffff');
  } else if (duel.selectedAttacker >= 0 && duel.phase === 'player') {
    const m = duel.player.board[duel.selectedAttacker];
    panel(ctx, 292, 292, 560, 44, 22, 'rgba(69,26,3,.95)', '#fde047', 2.5);
    text(ctx, `⚔ ${m ? m.def.name : ''} attacks… click a 🎯 target (Esc cancels)`, 572, 315, 17, '#fef9c3');
  } else if (duel.chain >= 2 && duel.phase === 'player') {
    panel(ctx, 402, 292, 340, 44, 22, 'rgba(255,251,235,.96)', SUITS[duel.chainSuit].color, 3);
    text(ctx, `⛓ SUIT CHAIN ×${duel.chain} (${SUITS[duel.chainSuit].name})${duel.chain === 2 ? ' — one more draws!' : ''}`, 572, 315, 17.5, SUITS[duel.chainSuit].deep);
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
    text(ctx, `${Math.max(0, life)}♥`, x + w - 2, y, 14, '#ffffff', 'right');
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
  text(ctx, `${duel.omen.icon} OMEN: ${duel.omen.name.toUpperCase()}`, x + w / 2, 250, 14, '#7c2d12');
  wrap(ctx, duel.omen.desc, x + w / 2, 268, w - 18, 11.5, '#57534e', 14, 700);
  if (save.relics.length) {
    save.relics.slice(0, 8).forEach((id, i) => {
      const r = RELIC_BY_ID[id]; if (!r) return;
      const cx = x + 26 + i * 27, cy = 296;
      ctx.beginPath(); ctx.arc(cx, cy, 12, 0, 7);
      ctx.fillStyle = r.color; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, r.icon, cx, cy + 0.5, 13, '#ffffff');
    });
    text(ctx, `${save.relics.length} RELIC${save.relics.length > 1 ? 'S' : ''}`, x + w - 8, 296, 11, '#92400e', 'right');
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
    ctx.font = '700 11.5px Verdana, Geneva, sans-serif';
    let s = l;
    while (ctx.measureText(s).width > w - 16 && s.length > 4) s = s.slice(0, -2);
    if (s !== l) s += '…';
    text(ctx, s, x + 8, 356 + i * 18, 11.5, '#fef9c3', 'left', 700);
  });
  // combat log
  panel(ctx, x, 400, w, 70, 14, 'rgba(255,251,235,.07)', 'rgba(255,255,255,.22)', 1.5);
  const lines = duel.log.slice(-3);
  lines.forEach((l, i) => {
    ctx.font = '700 11px Verdana, Geneva, sans-serif';
    let s = l;
    while (ctx.measureText(s).width > w - 16 && s.length > 4) s = s.slice(0, -2);
    if (s !== l) s += '…';
    text(ctx, s, x + 8, 418 + i * 18, 11, i === lines.length - 1 ? '#fef9c3' : 'rgba(231,229,228,.82)', 'left', 700);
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
  textShadow(ctx, '🎁 CHOOSE YOUR REWARD', 640, 56, 44, '#7c2d12');
  text(ctx, `${rival.name} is beaten! Pick 1 of 3 — Relics are permanent passives, drafted cards join your deck (${playerDeckIds().length} cards) for every future duel.`,
    640, 96, 16, '#57534e', 'center', 700);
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
    const totalStars = Object.values(save.stars).reduce((a, b) => a + b, 0);
    pill(ctx, 640 - 300, 582, `♛ Rivals beaten ${beaten}/6`, 'rgba(255,251,235,.95)', '#92400e', 14);
    pill(ctx, 640 - 110, 582, `★ Stars ${totalStars}/18`, 'rgba(255,251,235,.95)', '#92400e', 14);
    pill(ctx, 640 + 40, 582, `✦ Relics ${save.relics.length}/8 · Deck ${playerDeckIds().length}`, 'rgba(255,251,235,.95)', '#92400e', 14);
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
  const nextIdx = r.rivalIdx + 1;
  if (r.won && r.reward && !(duel && duel.rewardClaimed)) {
    button(448, 584, 272, 54, '🎁 CLAIM REWARD — PICK 1 OF 3', () => openDraft(r.rivalIdx), { color: '#f59e0b', fg: '#451a03', size: 16 });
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
  if (inst.def.fx && inst.def.fx.kind === 'dmg') {
    d.targetingSpell = i; d.selectedHand = i; d.selectedAttacker = -1; sfx.click();
    log(`🎯 Choose a target for ${inst.def.name}…`);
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
  if ((screen === 'campaign' || screen === 'codex' || screen === 'achievements') && k === 'Escape') { screen = 'campaign'; return; }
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
  save.relics = ['dawn-charm', 'guard-banner', 'ember-sigil'];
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
  if (name === 'title') { screen = 'title'; return; }
  if (name === 'campaign') {
    save.unlocked = 5; save.stars = { pip: 3, marina: 3, bramble: 2, vesper: 2 };
    save.relics = ['dawn-charm', 'guard-banner', 'ember-sigil'];
    save.wins = 9; save.bestScore = 6840; screen = 'campaign'; return;
  }
  if (name === 'codex') { codexFilter = 'all'; screen = 'codex'; return; }
  if (name === 'draft') {
    save.relics = ['dawn-charm', 'guard-banner'];
    save.extraCards = ['sun-eclipse'];
    save.unlocked = 5; save.stars = { pip: 3, marina: 3, bramble: 2, vesper: 2 };
    draft = { rivalIdx: 3, picked: -1, choices: [
      { kind: 'relic', id: 'ember-sigil' }, { kind: 'card', id: 'star-nova' }, { kind: 'relic', id: 'chain-link' }] };
    screen = 'draft'; return;
  }
  if (name === 'cover') {
    stageDuel(4, (d, setSide) => {
      setSide(d.player, 25, 34, 6, 6,
        ['sun-flare', 'sun-lion', 'thorn-bloom', 'star-comet', 'sun-dragon', 'sun-herald'],
        [['sun-phoenix', 4, { atk: 5 }], ['thorn-bear', 4, { bonusGuard: true }], ['tide-whale'], ['star-fox']], 16, 5);
      setSide(d.enemy, 14, 32, 5, 6,
        ['sun-queen', 'sun-dawn', 'sun-golem', 'sun-flare', 'thorn-bear'],
        [['sun-lion', 2], ['sun-golem'], ['sun-fox'], ['sun-phoenix', 3]], 11, 6);
      save.bestScore = 6840; d.score = 2840; d.chain = 2; d.chainSuit = 'sun'; d.cardsThisTurn = 2;
      d.stats = { played: 11, damage: 18, kills: 4, maxChain: 2, lowestLife: 21, overkill: 0 };
      d.log = ['☀ Omen: Solar Wind — Swift +1⚔',
        '▦ Guard Banner: Honey Bear Guard+Shield',
        '⚔ Ember Phoenix (5⚔) attacks Noon Lion!',
        '⛓ Suit Chain ×2 — one more draws!',
        '✸ Ember Sigil Spark hits Solenne: 14♥',
        '👁 Intent: Queen of Noon next turn!'];
      d.selectedAttacker = 0;
      setTimeout(() => { floater(560, 210, '-5', '#dc2626', 42); burst(560, 250, '#fb923c', 20, 200); }, 30);
    }, 'solar-wind');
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
    stageDuel(name === 'win' ? 5 : 4, (d, setSide) => {
      setSide(d.player, name === 'win' ? 22 : 0, 34, 3, 9, ['sun-dragon'], [['sun-queen'], ['tide-whale']], 6, 12);
      setSide(d.enemy, name === 'win' ? 0 : 11, 34, 2, 9, ['tide-wave'], [['tide-kraken', 2]], 5, 13);
      d.turn = 11; d.phase = 'over'; d.score = name === 'win' ? 7340 : 3980;
    }, 'ember-storm');
    result = name === 'win'
      ? { won: true, stars: 3, score: 7340, rival: RIVALS[5], rivalIdx: 5, turn: 11, lifeLeft: 22, maxLife: 34,
          stats: { played: 19, damage: 34, kills: 8, maxChain: 4, lowestLife: 12, overkill: 3 },
          newAchievements: [ACHIEVEMENTS[2], ACHIEVEMENTS[21]], daily: false,
          omen: OMENS.find((o) => o.id === 'ember-storm'), relics: save.relics.slice(), reward: true }
      : { won: false, stars: 0, score: 3980, rival: RIVALS[4], rivalIdx: 4, turn: 11, lifeLeft: 0, maxLife: 34,
          stats: { played: 17, damage: 21, kills: 5, maxChain: 3, lowestLife: 0, overkill: 0 },
          newAchievements: [], daily: false, omen: OMENS[4], relics: save.relics.slice(), reward: false };
    if (name === 'win') save.bestScore = Math.max(save.bestScore, 7340);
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
