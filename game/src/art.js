// Sunspire Duel — all card art is original procedural canvas painting:
// a bright sky panel, hills, and a creature built from ears / horns / wings /
// fins / leaves / hats chosen per archetype, in the card's own hue.
import { SUITS, RARITY, KEYWORDS } from './cards.js';
import { rr, panel, text, wrap, heart, gem, star, clamp } from './util.js';

const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

// archetype -> feature flags for the creature painter
const FEATURES = {
  fox: { ears: 'point', tail: 1, snout: 1 }, knight: { helm: 1, shieldArm: 1 }, lion: { mane: 1 },
  phoenix: { wings: 1, crest: 1, beak: 1 }, golem: { rock: 1, arms: 1 }, dragon: { wings: 1, horns: 1, snout: 1, tail: 1 },
  queen: { crown: 1, gown: 1 }, crab: { claws: 1, legs: 1 }, sprite: { wings: 1, antenna: 1 },
  turtle: { shell: 1 }, seer: { hood: 1, orb: 1 }, whale: { fins: 1, spout: 1 }, kraken: { tentacles: 1, lantern: 1 },
  leviathan: { fins: 1, horns: 1, teeth: 1 }, sprout: { leaves: 1 }, bee: { wings: 1, stripes: 1, antenna: 1 },
  stag: { antlers: 1, snout: 1 }, owl: { wings: 1, bigEyes: 1, earTufts: 1 }, bear: { roundEars: 1, snout: 1 },
  serpent: { coils: 1, tongue: 1 }, elder: { beard: 1, leaves: 1, staff: 1 }, moth: { wings: 1, antenna: 1, fuzzy: 1 },
  cat: { ears: 'point', tail: 1, whiskers: 1 }, imp: { horns: 1, wings: 1, grin: 1 }, witch: { hat: 1, orb: 1 },
  meteor: { rock: 1, arms: 1, flame: 1 }, voiddragon: { wings: 1, horns: 1, teeth: 1, tail: 1 },
  sovereign: { crown: 1, gown: 1, wings: 1 },
  shark: { fins: 1, teeth: 1, dorsal: 1 }, jelly: { dome: 1, tentacles: 1, antenna: 1 },
  mushroom: { cap: 1, leaves: 1 }, bat: { wings: 1, ears: 'point', teeth: 1 },
  kirin: { antlers: 1, tail: 1, snout: 1, mane: 1 }, sphinx: { mane: 1, wings: 1, ears: 'point' },
};
const SPELLS = new Set(['flare', 'dawn', 'wave', 'mist', 'rain', 'bloom', 'comet', 'wish', 'meteors']);

export function paintArt(ctx, def, x, y, w, h, t = 0) {
  const suit = SUITS[def.suit];
  ctx.save();
  rr(ctx, x, y, w, h, Math.min(10, w * 0.07)); ctx.clip();
  const sky = ctx.createLinearGradient(x, y, x, y + h);
  sky.addColorStop(0, hsl(def.hue, 85, 82));
  sky.addColorStop(0.55, hsl(def.hue, 80, 68));
  sky.addColorStop(1, hsl(def.hue, 70, 55));
  ctx.fillStyle = sky; ctx.fillRect(x, y, w, h);
  // suit motif in the sky
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  if (def.suit === 'sun') { ctx.beginPath(); ctx.arc(x + w * 0.82, y + h * 0.2, w * 0.13, 0, 7); ctx.fill(); }
  if (def.suit === 'star') for (let i = 0; i < 9; i++) star(ctx, x + w * ((i * 0.37 + 0.08) % 1), y + h * (0.1 + (i % 3) * 0.16), 3.5 + (i % 3), 'rgba(255,255,255,.85)');
  if (def.suit === 'tide') for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(x + w * (0.2 + i * 0.3), y + h * 0.16, w * 0.13, h * 0.045, 0, 0, 7); ctx.fill(); }
  if (def.suit === 'thorn') for (let i = 0; i < 6; i++) { ctx.save(); ctx.translate(x + w * (0.1 + i * 0.16), y + h * 0.13); ctx.rotate(0.6); ctx.beginPath(); ctx.ellipse(0, 0, w * 0.045, h * 0.07, 0, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill(); ctx.restore(); }
  // hills
  ctx.fillStyle = hsl(def.hue, 55, 46, 0.55);
  ctx.beginPath(); ctx.ellipse(x + w * 0.15, y + h * 1.02, w * 0.55, h * 0.34, 0, 0, 7); ctx.fill();
  ctx.fillStyle = hsl(def.hue, 60, 38, 0.65);
  ctx.beginPath(); ctx.ellipse(x + w * 0.88, y + h * 1.05, w * 0.55, h * 0.36, 0, 0, 7); ctx.fill();
  const bob = Math.sin(t * 2 + def.hue) * h * 0.012;
  if (SPELLS.has(def.art)) paintSpell(ctx, def, x + w / 2, y + h * 0.52 + bob, Math.min(w, h) * 0.34, t);
  else paintCreature(ctx, def, x + w / 2, y + h * 0.56 + bob, Math.min(w, h) * 0.36, t);
  ctx.restore();
  rr(ctx, x, y, w, h, Math.min(10, w * 0.07));
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2; ctx.stroke();
  void suit;
}

function paintSpell(ctx, def, cx, cy, r, t) {
  const suit = SUITS[def.suit];
  ctx.save(); ctx.translate(cx, cy);
  const glow = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.5);
  glow.addColorStop(0, 'rgba(255,255,255,.9)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, r * 1.5, 0, 7); ctx.fill();
  if (def.art === 'flare' || def.art === 'dawn') {
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + t * 0.4;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
      ctx.lineTo(Math.cos(a + 0.16) * r * 1.05, Math.sin(a + 0.16) * r * 1.05);
      ctx.lineTo(Math.cos(a - 0.16) * r * 1.05, Math.sin(a - 0.16) * r * 1.05); ctx.closePath();
      ctx.fillStyle = hsl(42, 100, 55); ctx.fill(); }
    ctx.beginPath(); ctx.arc(0, 0, r * 0.58, 0, 7); ctx.fillStyle = hsl(48, 100, 65); ctx.fill();
    ctx.beginPath(); ctx.arc(-r * 0.18, -r * 0.1, r * 0.07, 0, 7); ctx.arc(r * 0.18, -r * 0.1, r * 0.07, 0, 7); ctx.fillStyle = '#7c2d12'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, r * 0.08, r * 0.2, 0.15, Math.PI - 0.15); ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = r * 0.06; ctx.stroke();
  } else if (def.art === 'wave') {
    ctx.beginPath(); ctx.moveTo(-r * 1.1, r * 0.7);
    ctx.bezierCurveTo(-r * 0.9, -r * 0.9, r * 0.2, -r * 1.1, r * 0.75, -r * 0.35);
    ctx.bezierCurveTo(r * 0.3, -r * 0.55, r * 0.1, -r * 0.1, r * 0.55, r * 0.15);
    ctx.bezierCurveTo(r * 0.85, r * 0.45, r * 0.95, r * 0.7, r * 1.1, r * 0.7);
    ctx.closePath(); ctx.fillStyle = hsl(202, 90, 48); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = r * 0.09; ctx.stroke();
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-r * 0.7 + i * r * 0.3, -r * 0.75 + (i % 2) * r * 0.22, r * 0.09, 0, 7); ctx.fillStyle = '#e0f2fe'; ctx.fill(); }
  } else if (def.art === 'comet') {
    for (let i = 0; i < 5; i++) { ctx.beginPath();
      ctx.moveTo(-r * 0.2, -r * 0.25 + i * r * 0.14); ctx.lineTo(-r * (1.25 - i * 0.12), -r * 0.95 + i * r * 0.2);
      ctx.lineTo(-r * 0.05, r * 0.05 + i * r * 0.1); ctx.closePath();
      ctx.fillStyle = hsl(28 + i * 8, 100, 55, 0.75); ctx.fill(); }
    star(ctx, r * 0.35, r * 0.3, r * 0.62, hsl(48, 100, 62), t * 0.5);
    star(ctx, r * 0.35, r * 0.3, r * 0.34, '#fff7ed', t * 0.5);
  } else if (def.art === 'meteors') {
    for (let i = 0; i < 5; i++) {
      const mx = -r * 0.75 + i * r * 0.38, my = -r * 0.55 + (i % 3) * r * 0.42;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - r * 0.55, my - r * 0.5);
      ctx.lineTo(mx + r * 0.14, my + r * 0.1); ctx.closePath();
      ctx.fillStyle = hsl(28 + i * 9, 100, 56, 0.8); ctx.fill();
      star(ctx, mx + r * 0.1, my + r * 0.12, r * (0.2 + (i % 2) * 0.09), hsl(48, 100, 64), t * 0.6 + i);
    }
  } else if (def.art === 'rain') {
    ctx.fillStyle = '#f8fafc';
    [[-0.45, 0, 0.5], [0, -0.22, 0.62], [0.48, 0, 0.48]].forEach(([ox, oy, rr2]) => { ctx.beginPath(); ctx.arc(ox * r, oy * r, rr2 * r, 0, 7); ctx.fill(); });
    ctx.strokeStyle = hsl(205, 90, 55); ctx.lineWidth = r * 0.09; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-r * 0.7 + i * r * 0.35, r * 0.42); ctx.lineTo(-r * 0.82 + i * r * 0.35, r * 0.78); ctx.stroke(); }
  } else if (def.art === 'bloom') {
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + t * 0.3;
      ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, -r * 0.62, r * 0.3, r * 0.55, 0, 0, 7);
      ctx.fillStyle = hsl(325, 85, 72); ctx.fill(); ctx.restore(); }
    ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, 7); ctx.fillStyle = hsl(48, 100, 62); ctx.fill();
    ctx.beginPath(); ctx.arc(-r * 0.13, -r * 0.05, r * 0.055, 0, 7); ctx.arc(r * 0.13, -r * 0.05, r * 0.055, 0, 7); ctx.fillStyle = '#713f12'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, r * 0.05, r * 0.15, 0.2, Math.PI - 0.2); ctx.strokeStyle = '#713f12'; ctx.lineWidth = r * 0.05; ctx.stroke();
  } else if (def.art === 'mist') {
    ctx.fillStyle = 'rgba(248,250,252,.92)';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse((i % 2 ? 0.25 : -0.25) * r, (-0.45 + i * 0.3) * r, r * 0.95, r * 0.26, 0, 0, 7); ctx.fill(); }
    text(ctx, '❄', 0, 0, r * 0.9, hsl(200, 90, 45));
  } else { // wish
    star(ctx, 0, -r * 0.15, r * 0.75, hsl(48, 100, 65), t * 0.4);
    star(ctx, 0, -r * 0.15, r * 0.45, '#fffbeb', t * 0.4);
    for (let i = 0; i < 7; i++) star(ctx, Math.cos(i * 2.4) * r * 0.95, Math.sin(i * 2.4) * r * 0.8, r * 0.13, 'rgba(255,255,255,.95)');
  }
  void suit;
  ctx.restore();
}

function paintCreature(ctx, def, cx, cy, r, t) {
  const f = FEATURES[def.art] || {};
  const body = hsl(def.hue, 72, 58), dark = hsl(def.hue, 70, 42), light = hsl(def.hue, 85, 80), belly = hsl(def.hue, 90, 90);
  ctx.save(); ctx.translate(cx, cy);
  // tail / coils / tentacles behind
  if (f.tail) { ctx.beginPath(); ctx.ellipse(r * 0.85, r * 0.55, r * 0.5, r * 0.24, -0.7, 0, 7); ctx.fillStyle = dark; ctx.fill();
    ctx.beginPath(); ctx.ellipse(r * 1.12, r * 0.32, r * 0.24, r * 0.16, -0.7, 0, 7); ctx.fillStyle = belly; ctx.fill(); }
  if (f.coils) for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, r * (0.75 - i * 0.22), r * (0.95 - i * 0.2), r * 0.3, 0, 0, 7); ctx.fillStyle = i % 2 ? dark : body; ctx.fill(); }
  if (f.tentacles) for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * r * 0.34, r * 0.45);
    ctx.quadraticCurveTo(i * r * 0.5, r * 1.05, i * r * 0.34 + Math.sin(t * 3 + i) * r * 0.12, r * 1.25);
    ctx.strokeStyle = dark; ctx.lineWidth = r * 0.2; ctx.lineCap = 'round'; ctx.stroke(); }
  if (f.legs) for (let i = -1; i <= 1; i += 2) for (let j = 0; j < 3; j++) { ctx.beginPath();
    ctx.moveTo(i * r * 0.6, r * (0.3 + j * 0.2)); ctx.lineTo(i * r * 1.15, r * (0.55 + j * 0.28));
    ctx.strokeStyle = dark; ctx.lineWidth = r * 0.11; ctx.lineCap = 'round'; ctx.stroke(); }
  // wings
  if (f.wings) for (let i = -1; i <= 1; i += 2) { const flap = Math.sin(t * 6) * 0.12;
    ctx.save(); ctx.translate(i * r * 0.55, -r * 0.25); ctx.rotate(i * (0.5 + flap)); ctx.scale(i, 1);
    ctx.beginPath(); ctx.ellipse(r * 0.55, 0, r * 0.68, r * 0.3, -0.45, 0, 7);
    ctx.fillStyle = hsl(def.hue, 85, 76, 0.92); ctx.fill();
    ctx.beginPath(); ctx.ellipse(r * 0.45, r * 0.28, r * 0.5, r * 0.2, -0.3, 0, 7);
    ctx.fillStyle = hsl(def.hue, 80, 66, 0.9); ctx.fill(); ctx.restore(); }
  if (f.fins) for (let i = -1; i <= 1; i += 2) { ctx.beginPath();
    ctx.moveTo(i * r * 0.7, r * 0.15); ctx.quadraticCurveTo(i * r * 1.45, -r * 0.1, i * r * 1.3, r * 0.55);
    ctx.quadraticCurveTo(i * r * 0.95, r * 0.55, i * r * 0.7, r * 0.5); ctx.closePath(); ctx.fillStyle = dark; ctx.fill(); }
  if (f.mane) { ctx.beginPath(); ctx.arc(0, -r * 0.28, r * 0.92, 0, 7); ctx.fillStyle = hsl(28, 90, 48); ctx.fill();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.88, -r * 0.28 + Math.sin(a) * r * 0.88, r * 0.24, 0, 7); ctx.fillStyle = hsl(32, 92, 54); ctx.fill(); } }
  // body
  const bw = f.shell || f.claws ? r * 1.05 : r * 0.78, bh = f.gown ? r * 1.05 : r * 0.88;
  if (f.rock) { ctx.beginPath(); const pts = [[-0.8, 0.7], [-0.95, -0.1], [-0.55, -0.75], [0.1, -0.95], [0.7, -0.6], [0.92, 0.25], [0.6, 0.85]];
    pts.forEach(([px, py], i) => i ? ctx.lineTo(px * r, py * r) : ctx.moveTo(px * r, py * r));
    ctx.closePath(); ctx.fillStyle = hsl(def.hue, 28, 55); ctx.fill(); ctx.strokeStyle = hsl(def.hue, 30, 38); ctx.lineWidth = r * 0.06; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.4); ctx.lineTo(-r * 0.1, r * 0.05); ctx.lineTo(-r * 0.35, r * 0.45);
    ctx.strokeStyle = hsl(def.hue, 90, 65); ctx.lineWidth = r * 0.07; ctx.stroke(); }
  else if (f.gown) { ctx.beginPath(); ctx.moveTo(0, -r * 0.55); ctx.quadraticCurveTo(r * 0.85, r * 0.9, r * 0.95, r * 1.05);
    ctx.lineTo(-r * 0.95, r * 1.05); ctx.quadraticCurveTo(-r * 0.85, r * 0.9, 0, -r * 0.55); ctx.closePath();
    ctx.fillStyle = dark; ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, r * 0.45, r * 0.42, r * 0.55, 0, 0, 7); ctx.fillStyle = light; ctx.fill(); }
  else { ctx.beginPath(); ctx.ellipse(0, r * 0.12, bw, bh, 0, 0, 7); ctx.fillStyle = body; ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, r * 0.42, bw * 0.58, bh * 0.55, 0, 0, 7); ctx.fillStyle = belly; ctx.fill(); }
  if (f.shell) { ctx.beginPath(); ctx.ellipse(0, r * 0.05, r * 0.88, r * 0.72, 0, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = hsl(150, 55, 38); ctx.fill();
    ctx.strokeStyle = hsl(150, 50, 28); ctx.lineWidth = r * 0.05;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(i * r * 0.42, -r * 0.18, r * 0.2, 0, 7); ctx.stroke(); } }
  if (f.stripes) { ctx.save(); ctx.beginPath(); ctx.ellipse(0, r * 0.12, bw, bh, 0, 0, 7); ctx.clip();
    ctx.fillStyle = '#292524'; [-0.35, 0.05, 0.45].forEach((oy) => ctx.fillRect(-bw, r * oy, bw * 2, r * 0.22)); ctx.restore(); }
  if (f.arms) for (let i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.ellipse(i * r * 1.02, r * 0.3, r * 0.3, r * 0.52, i * 0.35, 0, 7);
    ctx.fillStyle = hsl(def.hue, 30, 46); ctx.fill(); }
  if (f.claws) for (let i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.arc(i * r * 1.05, -r * 0.35, r * 0.34, 0, 7); ctx.fillStyle = hsl(8, 85, 55); ctx.fill();
    ctx.beginPath(); ctx.moveTo(i * r * 1.05, -r * 0.35); ctx.lineTo(i * r * 1.42, -r * 0.62); ctx.lineTo(i * r * 1.3, -r * 0.18); ctx.closePath(); ctx.fillStyle = hsl(8, 85, 62); ctx.fill(); }
  if (f.flame) for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.4;
    ctx.beginPath(); ctx.ellipse(Math.cos(a) * r * 0.8, -r * 0.75 + Math.sin(a) * r * 0.2, r * 0.16, r * 0.34, a + Math.PI / 2, 0, 7);
    ctx.fillStyle = hsl(24 + i * 6, 100, 55, 0.9); ctx.fill(); }
  if (f.spout) { ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = r * 0.09; ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(0, -r * 0.8);
      ctx.quadraticCurveTo(i * r * 0.3, -r * 1.35, i * r * 0.55, -r * 1.15); ctx.stroke(); } }
  if (f.dorsal) { ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.72);
    ctx.quadraticCurveTo(r * 0.25, -r * 1.45, r * 0.62, -r * 0.78);
    ctx.quadraticCurveTo(r * 0.2, -r * 0.95, -r * 0.1, -r * 0.72); ctx.closePath();
    ctx.fillStyle = dark; ctx.fill(); }
  if (f.dome) { ctx.beginPath(); ctx.arc(0, -r * 0.28, r * 0.98, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = hsl(def.hue, 85, 72, 0.9); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = r * 0.05; ctx.stroke();
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.arc(i * r * 0.36, -r * (0.62 - Math.abs(i) * 0.1), r * 0.09, 0, 7);
      ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fill(); } }
  if (f.cap) { ctx.beginPath(); ctx.arc(0, -r * 0.52, r * 1.02, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = hsl(8, 82, 54); ctx.fill();
    for (const [ox, oy, orr] of [[-0.5, -0.85, 0.17], [0.05, -1.12, 0.22], [0.55, -0.8, 0.15], [-0.15, -0.72, 0.11]]) {
      ctx.beginPath(); ctx.arc(ox * r, oy * r, orr * r, 0, 7); ctx.fillStyle = '#fff7ed'; ctx.fill(); } }
  // head
  const hy = f.gown || f.hood || f.hat || f.helm ? -r * 0.72 : -r * 0.42;
  const hr = f.bigEyes ? r * 0.62 : r * 0.55;
  if (f.ears === 'point' || f.earTufts) for (let i = -1; i <= 1; i += 2) { ctx.beginPath();
    ctx.moveTo(i * hr * 0.75, hy - hr * 0.55); ctx.lineTo(i * hr * 1.05, hy - hr * 1.45); ctx.lineTo(i * hr * 0.15, hy - hr * 0.95);
    ctx.closePath(); ctx.fillStyle = dark; ctx.fill();
    ctx.beginPath(); ctx.moveTo(i * hr * 0.62, hy - hr * 0.72); ctx.lineTo(i * hr * 0.85, hy - hr * 1.2); ctx.lineTo(i * hr * 0.3, hy - hr * 0.88);
    ctx.closePath(); ctx.fillStyle = hsl(340, 85, 82); ctx.fill(); }
  if (f.roundEars) for (let i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.arc(i * hr * 0.8, hy - hr * 0.72, hr * 0.34, 0, 7); ctx.fillStyle = dark; ctx.fill();
    ctx.beginPath(); ctx.arc(i * hr * 0.8, hy - hr * 0.72, hr * 0.17, 0, 7); ctx.fillStyle = belly; ctx.fill(); }
  if (f.horns) for (let i = -1; i <= 1; i += 2) { ctx.beginPath();
    ctx.moveTo(i * hr * 0.55, hy - hr * 0.7); ctx.quadraticCurveTo(i * hr * 1.25, hy - hr * 1.15, i * hr * 1.05, hy - hr * 1.7);
    ctx.quadraticCurveTo(i * hr * 0.8, hy - hr * 1.05, i * hr * 0.25, hy - hr * 0.9); ctx.closePath();
    ctx.fillStyle = '#fef3c7'; ctx.fill(); ctx.strokeStyle = 'rgba(120,80,0,.35)'; ctx.lineWidth = 1.5; ctx.stroke(); }
  if (f.antlers) for (let i = -1; i <= 1; i += 2) { ctx.strokeStyle = hsl(30, 55, 32); ctx.lineWidth = r * 0.09; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(i * hr * 0.5, hy - hr * 0.8); ctx.quadraticCurveTo(i * hr * 1.1, hy - hr * 1.5, i * hr * 0.95, hy - hr * 2.0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i * hr * 0.82, hy - hr * 1.35); ctx.lineTo(i * hr * 1.35, hy - hr * 1.55); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i * hr * 0.95, hy - hr * 1.7); ctx.lineTo(i * hr * 1.4, hy - hr * 1.95); ctx.stroke(); }
  if (f.antenna) for (let i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.moveTo(i * hr * 0.4, hy - hr * 0.85);
    ctx.quadraticCurveTo(i * hr * 0.9, hy - hr * 1.6, i * hr * 1.15, hy - hr * 1.5);
    ctx.strokeStyle = dark; ctx.lineWidth = r * 0.05; ctx.stroke();
    star(ctx, i * hr * 1.18, hy - hr * 1.52, r * 0.13, hsl(48, 100, 62)); }
  if (f.leaves) for (let i = -2; i <= 2; i++) { ctx.save(); ctx.translate(i * hr * 0.3, hy - hr * 0.85); ctx.rotate(i * 0.45);
    ctx.beginPath(); ctx.ellipse(0, -hr * 0.42, hr * 0.2, hr * 0.48, 0, 0, 7); ctx.fillStyle = hsl(130, 70, 45); ctx.fill(); ctx.restore(); }
  if (f.crest) for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(i * hr * 0.28, hy - hr * 1.05, hr * 0.16, hr * 0.5, i * 0.35, 0, 7);
    ctx.fillStyle = hsl(16 + Math.abs(i) * 8, 95, 55); ctx.fill(); }
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, 7); ctx.fillStyle = f.rock ? hsl(def.hue, 30, 62) : body; ctx.fill();
  if (f.helm) { ctx.beginPath(); ctx.arc(0, hy - hr * 0.12, hr * 1.04, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = hsl(215, 25, 72); ctx.fill();
    ctx.fillRect(-hr * 0.1, hy - hr * 1.55, hr * 0.2, hr * 0.55); ctx.fillStyle = hsl(0, 80, 55); ctx.fillRect(-hr * 0.1, hy - hr * 1.55, hr * 0.2, hr * 0.55);
    ctx.fillStyle = hsl(45, 95, 55); ctx.fillRect(-hr * 1.04, hy - hr * 0.22, hr * 2.08, hr * 0.16); }
  if (f.hood) { ctx.beginPath(); ctx.arc(0, hy, hr * 1.22, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(hr * 0.9, hy + hr * 0.9);
    ctx.lineTo(-hr * 0.9, hy + hr * 0.9); ctx.closePath(); ctx.fillStyle = dark; ctx.fill();
    ctx.beginPath(); ctx.arc(0, hy, hr * 0.86, 0, 7); ctx.fillStyle = hsl(32, 80, 82); ctx.fill(); }
  if (f.hat) { ctx.beginPath(); ctx.moveTo(-hr * 0.75, hy - hr * 0.55); ctx.quadraticCurveTo(hr * 0.1, hy - hr * 2.3, hr * 0.95, hy - hr * 1.85);
    ctx.quadraticCurveTo(hr * 0.45, hy - hr * 1.15, hr * 0.75, hy - hr * 0.55); ctx.closePath(); ctx.fillStyle = hsl(262, 65, 42); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, hy - hr * 0.5, hr * 1.3, hr * 0.26, 0, 0, 7); ctx.fillStyle = hsl(262, 65, 50); ctx.fill();
    star(ctx, hr * 0.15, hy - hr * 1.25, hr * 0.22, hsl(48, 100, 65)); }
  if (f.crown) { ctx.beginPath(); const cw = hr * 1.05;
    ctx.moveTo(-cw, hy - hr * 0.72); ctx.lineTo(-cw, hy - hr * 1.35); ctx.lineTo(-cw * 0.5, hy - hr * 0.95);
    ctx.lineTo(0, hy - hr * 1.55); ctx.lineTo(cw * 0.5, hy - hr * 0.95); ctx.lineTo(cw, hy - hr * 1.35); ctx.lineTo(cw, hy - hr * 0.72);
    ctx.closePath(); ctx.fillStyle = hsl(45, 100, 58); ctx.fill(); ctx.strokeStyle = hsl(38, 90, 42); ctx.lineWidth = 2; ctx.stroke();
    gem(ctx, 0, hy - hr * 0.95, hr * 0.2, hsl(350, 85, 60)); }
  if (f.beard) { ctx.beginPath(); ctx.ellipse(0, hy + hr * 0.75, hr * 0.72, hr * 0.95, 0, 0, Math.PI); ctx.fillStyle = hsl(110, 35, 82); ctx.fill(); }
  // face
  const eyeY = hy - hr * 0.08, eyeDX = hr * 0.36, eyeR = f.bigEyes ? hr * 0.24 : hr * 0.13;
  for (let i = -1; i <= 1; i += 2) {
    if (f.bigEyes) { ctx.beginPath(); ctx.arc(i * eyeDX, eyeY, eyeR * 1.5, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); }
    ctx.beginPath(); ctx.arc(i * eyeDX, eyeY, eyeR, 0, 7); ctx.fillStyle = '#1c1917'; ctx.fill();
    ctx.beginPath(); ctx.arc(i * eyeDX + eyeR * 0.35, eyeY - eyeR * 0.35, eyeR * 0.38, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
  }
  // cheeks
  ctx.fillStyle = 'rgba(251,113,133,.55)';
  for (let i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.ellipse(i * hr * 0.62, hy + hr * 0.3, hr * 0.2, hr * 0.12, 0, 0, 7); ctx.fill(); }
  if (f.beak) { ctx.beginPath(); ctx.moveTo(-hr * 0.22, hy + hr * 0.22); ctx.lineTo(hr * 0.22, hy + hr * 0.22); ctx.lineTo(0, hy + hr * 0.62);
    ctx.closePath(); ctx.fillStyle = hsl(36, 100, 55); ctx.fill(); }
  else if (f.snout) { ctx.beginPath(); ctx.ellipse(0, hy + hr * 0.42, hr * 0.42, hr * 0.3, 0, 0, 7); ctx.fillStyle = belly; ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, hy + hr * 0.3, hr * 0.14, hr * 0.1, 0, 0, 7); ctx.fillStyle = '#44403c'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, hy + hr * 0.42, hr * 0.16, 0.25, Math.PI - 0.25); ctx.strokeStyle = '#44403c'; ctx.lineWidth = r * 0.04; ctx.stroke(); }
  else if (f.teeth || f.grin) { ctx.beginPath(); ctx.arc(0, hy + hr * 0.28, hr * 0.42, 0.15, Math.PI - 0.15);
    ctx.strokeStyle = '#1c1917'; ctx.lineWidth = r * 0.05; ctx.stroke();
    ctx.fillStyle = '#fff'; [-0.25, 0, 0.25].forEach((ox) => { ctx.beginPath();
      ctx.moveTo(ox * hr - hr * 0.09, hy + hr * 0.55); ctx.lineTo(ox * hr + hr * 0.09, hy + hr * 0.55); ctx.lineTo(ox * hr, hy + hr * 0.82); ctx.closePath(); ctx.fill(); }); }
  else { ctx.beginPath(); ctx.arc(0, hy + hr * 0.25, hr * 0.24, 0.2, Math.PI - 0.2);
    ctx.strokeStyle = '#292524'; ctx.lineWidth = r * 0.045; ctx.lineCap = 'round'; ctx.stroke(); }
  if (f.whiskers) { ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = r * 0.03;
    for (let i = -1; i <= 1; i += 2) for (let j = 0; j < 3; j++) { ctx.beginPath();
      ctx.moveTo(i * hr * 0.5, hy + hr * (0.25 + j * 0.14)); ctx.lineTo(i * hr * 1.25, hy + hr * (0.12 + j * 0.2)); ctx.stroke(); } }
  if (f.tongue) { ctx.strokeStyle = hsl(350, 85, 60); ctx.lineWidth = r * 0.06; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, hy + hr * 0.55); ctx.lineTo(0, hy + hr * 0.95);
    ctx.moveTo(0, hy + hr * 0.95); ctx.lineTo(-hr * 0.16, hy + hr * 1.12);
    ctx.moveTo(0, hy + hr * 0.95); ctx.lineTo(hr * 0.16, hy + hr * 1.12); ctx.stroke(); }
  if (f.orb) { const og = ctx.createRadialGradient(r * 0.85, r * 0.35, 2, r * 0.85, r * 0.35, r * 0.42);
    og.addColorStop(0, '#fff'); og.addColorStop(1, hsl(def.hue, 90, 60, 0.15));
    ctx.beginPath(); ctx.arc(r * 0.85, r * 0.35, r * 0.34, 0, 7); ctx.fillStyle = og; ctx.fill();
    star(ctx, r * 0.85, r * 0.35, r * 0.16, '#fff'); }
  if (f.shieldArm) { panel(ctx, -r * 1.25, -r * 0.15, r * 0.62, r * 0.95, r * 0.2, hsl(215, 30, 68), hsl(45, 95, 55), 3);
    star(ctx, -r * 0.94, r * 0.32, r * 0.2, hsl(45, 100, 60)); }
  if (f.staff) { ctx.strokeStyle = hsl(30, 55, 35); ctx.lineWidth = r * 0.09; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(r * 1.0, r * 1.05); ctx.lineTo(r * 0.9, -r * 0.9); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(r * 0.88, -r * 1.05, r * 0.16, r * 0.3, 0.4, 0, 7); ctx.fillStyle = hsl(130, 70, 45); ctx.fill(); }
  if (f.lantern) { gem(ctx, r * 1.05, -r * 0.5, r * 0.24, hsl(45, 100, 62)); }
  ctx.restore();
}

// Full card. inst: {def, atk, hp, maxHp, shield, frozen, exhausted} or a def.
// opts: {selected, playable, dim, t, compact}
export function drawCard(ctx, inst, x, y, w, h, opts = {}) {
  const def = inst.def || inst;
  const suit = SUITS[def.suit], rar = RARITY[def.rarity];
  const t = opts.t || 0;
  ctx.save();
  if (opts.lift) y -= opts.lift;
  // shadow + glow
  ctx.fillStyle = 'rgba(40,20,0,.35)';
  rr(ctx, x + 3, y + 6, w, h, w * 0.09); ctx.fill();
  if (opts.selected || opts.playable) {
    ctx.save();
    ctx.shadowColor = opts.selected ? '#fde047' : 'rgba(74,222,128,.95)';
    ctx.shadowBlur = opts.selected ? 26 : 16;
    panel(ctx, x - 2, y - 2, w + 4, h + 4, w * 0.1, 'rgba(255,255,255,.01)', opts.selected ? '#fde047' : '#4ade80', 3.5);
    ctx.restore();
  }
  // frame
  const frameGrad = ctx.createLinearGradient(x, y, x, y + h);
  frameGrad.addColorStop(0, suit.frame); frameGrad.addColorStop(0.5, suit.color); frameGrad.addColorStop(1, suit.deep);
  panel(ctx, x, y, w, h, w * 0.09, frameGrad, 'rgba(255,255,255,.85)', 2);
  panel(ctx, x + w * 0.035, y + h * 0.025, w * 0.93, h * 0.95, w * 0.07, '#fffbeb', null);
  // name banner (shifted right so the cost gem never hides the first letters)
  const nameSize = clamp(w * 0.11, 9.5, 17.5);
  panel(ctx, x + w * 0.235, y + h * 0.032, w * 0.715, h * 0.11, h * 0.045, suit.deep, 'rgba(255,255,255,.7)', 1.5);
  let ns = nameSize;
  ctx.font = `900 ${ns}px Verdana, Geneva, sans-serif`;
  while (ctx.measureText(def.name).width > w * 0.64 && ns > 6.5) { ns -= 0.5; ctx.font = `900 ${ns}px Verdana, Geneva, sans-serif`; }
  text(ctx, def.name, x + w * 0.592, y + h * 0.088, ns, '#ffffff');
  // art
  paintArt(ctx, def, x + w * 0.07, y + h * 0.155, w * 0.86, h * 0.42, t);
  // suit + rarity line
  text(ctx, `${suit.glyph} ${suit.name.toUpperCase()} · ${def.type === 'spell' ? 'SPELL' : 'CREATURE'}`, x + w * 0.09, y + h * 0.605, clamp(w * 0.076, 7, 12), suit.deep, 'left', 900);
  gem(ctx, x + w * 0.9, y + h * 0.605, w * 0.045, rar.color);
  // rules text (shrinks to fit 2 lines so badges/pills never eat the last line)
  let textSize = clamp(w * 0.086, 8.5, 14);
  const maxLines = 2;
  const lineCount = (size) => {
    ctx.font = `800 ${size}px Verdana, Geneva, sans-serif`;
    let lines = 1, line = '';
    for (const word of def.text.split(' ')) {
      const t2 = line ? line + ' ' + word : word;
      if (ctx.measureText(t2).width > w * 0.86 && line) { lines++; line = word; } else line = t2;
    }
    return lines;
  };
  while (lineCount(textSize) > maxLines && textSize > 8) textSize -= 0.5;
  wrap(ctx, def.text, x + w / 2, y + h * 0.682, w * 0.86, textSize, '#292524', textSize * 1.26, 800);
  // keyword pills
  if (def.kw && def.kw.length && w >= 140) {
    const pillW = (k) => { ctx.font = `900 ${clamp(w * 0.062, 7, 10.5)}px Verdana, Geneva, sans-serif`; return ctx.measureText(KEYWORDS[k].label).width + 12; };
    let px = x + w / 2 - (def.kw.reduce((s, k) => s + pillW(k) + 5, -5)) / 2;
    for (const k of def.kw) {
      const label = KEYWORDS[k].label;
      ctx.font = `900 ${clamp(w * 0.062, 7, 10.5)}px Verdana, Geneva, sans-serif`;
      const pw = ctx.measureText(label).width + 12;
      if (px + pw > x + w * 0.94) break;
      panel(ctx, px, y + h * 0.79, pw, h * 0.065, h * 0.032, suit.soft, suit.color, 1.2);
      text(ctx, label, px + pw / 2, y + h * 0.823, clamp(w * 0.062, 7, 10.5), suit.deep);
      px += pw + 5;
    }
  }
  // cost gem (top-left, big and readable)
  const cr = clamp(w * 0.165, 13.5, 25);
  gem(ctx, x + cr * 0.95, y + cr * 0.95, cr, '#0284c7');
  text(ctx, String(def.cost), x + cr * 0.95, y + cr * 0.98, cr * 1.05, '#ffffff');
  // attack / health badges
  if (def.type === 'creature') {
    const atk = inst.atk !== undefined ? inst.atk : def.atk;
    const hp = inst.hp !== undefined ? inst.hp : def.hp;
    const br = clamp(w * 0.155, 13, 23);
    // attack sword badge
    ctx.beginPath(); ctx.arc(x + br * 0.95, y + h - br * 0.95, br, 0, 7);
    ctx.fillStyle = '#f59e0b'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, String(atk), x + br * 0.95, y + h - br * 0.92, br * 1.18, '#ffffff');
    // health heart badge
    heart(ctx, x + w - br * 0.95, y + h - br * 0.95, br * 0.98, hp < (inst.maxHp || def.hp) ? '#dc2626' : '#e11d48');
    text(ctx, String(hp), x + w - br * 0.95, y + h - br * 0.92, br * 1.05, '#ffffff');
  } else {
    const br = clamp(w * 0.15, 12, 24);
    star(ctx, x + w / 2, y + h - br * 1.05, br, '#f59e0b');
    text(ctx, '✦', x + w / 2, y + h - br * 1.02, br * 0.9, '#fffbeb');
  }
  // status overlays
  if (inst.shield) {
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h * 0.42, w * 0.52, h * 0.4, 0, 0, 7);
    ctx.fillStyle = 'rgba(125,211,252,.28)'; ctx.fill();
    ctx.strokeStyle = 'rgba(224,242,254,.95)'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, '🛡', x + w * 0.86, y + h * 0.2, clamp(w * 0.16, 13, 24), '#0369a1');
  }
  if (inst.frozen) {
    panel(ctx, x, y, w, h, w * 0.09, 'rgba(186,230,253,.45)', 'rgba(224,242,254,.9)', 2.5);
    text(ctx, '❄ FROZEN', x + w / 2, y + h * 0.5, clamp(w * 0.13, 11, 20), '#075985');
  }
  if (inst.exhausted && !opts.inHand) {
    panel(ctx, x, y + h * 0.78, w, h * 0.22, 8, 'rgba(41,37,36,.45)', null);
    text(ctx, '💤 RESTING', x + w / 2, y + h * 0.89, clamp(w * 0.09, 8, 14), '#fef3c7');
  }
  if (opts.dim) panel(ctx, x, y, w, h, w * 0.09, 'rgba(41,37,36,.3)', null);
  if (opts.keyHint) {
    ctx.beginPath(); ctx.arc(x + w - 14, y + h * 0.2, 11.5, 0, 7);
    ctx.fillStyle = '#1c1917'; ctx.fill(); ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, opts.keyHint, x + w - 14, y + h * 0.2 + 0.5, 12.5, '#fde047');
  }
  ctx.restore();
}

export function drawCardBack(ctx, x, y, w, h, suitKey = 'sun') {
  const suit = SUITS[suitKey] || SUITS.sun;
  ctx.fillStyle = 'rgba(40,20,0,.35)'; rr(ctx, x + 3, y + 5, w, h, w * 0.09); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, suit.color); g.addColorStop(1, suit.deep);
  panel(ctx, x, y, w, h, w * 0.09, g, 'rgba(255,255,255,.85)', 2);
  panel(ctx, x + w * 0.08, y + h * 0.06, w * 0.84, h * 0.88, w * 0.06, null, 'rgba(255,255,255,.55)', 2);
  star(ctx, x + w / 2, y + h * 0.42, w * 0.26, 'rgba(255,255,255,.92)');
  text(ctx, suit.glyph, x + w / 2, y + h * 0.43, w * 0.24, suit.deep);
  text(ctx, 'SUNSPIRE', x + w / 2, y + h * 0.74, clamp(w * 0.13, 8, 15), '#ffffff');
  text(ctx, 'DUEL', x + w / 2, y + h * 0.85, clamp(w * 0.13, 8, 15), '#fef3c7');
}
