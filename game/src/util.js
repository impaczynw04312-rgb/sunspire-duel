// Sunspire Duel — small shared helpers: seeded RNG, canvas shapes, text.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export function panel(ctx, x, y, w, h, r, fill, stroke, lw = 2) {
  rr(ctx, x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
export function text(ctx, s, x, y, size, color, align = 'center', weight = 800, font = 'Verdana, Geneva, sans-serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
export function textShadow(ctx, s, x, y, size, color, align = 'center', weight = 900) {
  ctx.font = `${weight} ${size}px Verdana, Geneva, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(60,30,0,.45)';
  ctx.fillText(s, x + 2, y + 3);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
export function wrap(ctx, s, x, y, maxW, size, color, lh, weight = 700, align = 'center') {
  ctx.font = `${weight} ${size}px Verdana, Geneva, sans-serif`;
  const words = s.split(' '); const lines = []; let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, x, y + i * lh, size, color, align, weight));
  return lines.length;
}
export function pill(ctx, x, y, label, bg, fg, size = 12) {
  ctx.font = `800 ${size}px Verdana, Geneva, sans-serif`;
  const w = ctx.measureText(label).width + 18;
  panel(ctx, x, y, w, size + 12, (size + 12) / 2, bg, 'rgba(255,255,255,.65)', 1.5);
  text(ctx, label, x + w / 2, y + (size + 12) / 2 + 0.5, size, fg);
  return w;
}
export function star(ctx, cx, cy, r, color, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = rot + i * Math.PI / 5;
    const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
export function heart(ctx, cx, cy, s, color) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.75);
  ctx.bezierCurveTo(cx - s * 1.25, cy - s * 0.1, cx - s * 0.62, cy - s * 1.05, cx, cy - s * 0.38);
  ctx.bezierCurveTo(cx + s * 0.62, cy - s * 1.05, cx + s * 1.25, cy - s * 0.1, cx, cy + s * 0.75);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.6; ctx.stroke();
}
export function gem(ctx, cx, cy, r, color) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.78, cy - r * 0.25); ctx.lineTo(cx + r * 0.45, cy + r);
  ctx.lineTo(cx - r * 0.45, cy + r); ctx.lineTo(cx - r * 0.78, cy - r * 0.25);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.78, cy - r * 0.25); ctx.lineTo(cx + r * 0.78, cy - r * 0.25);
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2; ctx.stroke();
}
