// Sunspire Duel — synthesized WebAudio cues (no assets). M toggles mute.
let ac = null, master = null, muted = false, padNodes = null;
export function audioInit() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
    startPad();
  } catch (e) { /* no audio — game still plays */ }
}
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; }
export function isMuted() { return muted; }
function tone(freq, dur, type = 'sine', vol = 0.22, slide = 0, delay = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, vol = 0.16, freq = 900, delay = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const len = Math.max(1, (ac.sampleRate * dur) | 0);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  const g = ac.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master); src.start(t);
}
function startPad() {
  if (!ac || padNodes) return;
  const g = ac.createGain(); g.gain.value = 0.028; g.connect(master);
  const oscs = [261.6, 329.6, 392.0].map((f) => {
    const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(g); o.start(); return o;
  });
  const lfo = ac.createOscillator(), lg = ac.createGain();
  lfo.frequency.value = 0.07; lg.gain.value = 0.012; lfo.connect(lg); lg.connect(g.gain); lfo.start();
  padNodes = { g, oscs, lfo };
}
export const sfx = {
  click() { tone(660, 0.07, 'triangle', 0.14); },
  draw() { noise(0.12, 0.1, 2400); tone(880, 0.09, 'sine', 0.08, 220); },
  play(combo = 0) { tone(440 + combo * 60, 0.16, 'triangle', 0.2); tone(660 + combo * 60, 0.2, 'sine', 0.16, 0, 0.06); noise(0.1, 0.08, 1600); },
  summon() { [523, 659, 784].forEach((f, i) => tone(f, 0.18, 'triangle', 0.16, 0, i * 0.05)); },
  attack() { noise(0.16, 0.2, 700); tone(180, 0.18, 'sawtooth', 0.1, -90); },
  hit() { tone(140, 0.16, 'square', 0.12, -60); noise(0.12, 0.16, 500); },
  shield() { tone(1175, 0.22, 'sine', 0.16); tone(1568, 0.26, 'sine', 0.1, 0, 0.05); },
  poison() { tone(392, 0.3, 'sine', 0.14, -180); },
  heal() { [659, 784, 988].forEach((f, i) => tone(f, 0.22, 'sine', 0.13, 0, i * 0.07)); },
  blast() { noise(0.4, 0.26, 380); tone(90, 0.4, 'sine', 0.28, -40); },
  die() { tone(320, 0.3, 'triangle', 0.16, -200); noise(0.2, 0.1, 900); },
  turn() { tone(587, 0.14, 'triangle', 0.14); tone(880, 0.18, 'triangle', 0.14, 0, 0.09); },
  error() { tone(196, 0.16, 'square', 0.1); },
  ach() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.2, 'triangle', 0.14, 0, i * 0.07)); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.34, 'triangle', 0.18, 0, i * 0.13)); },
  lose() { [392, 370, 349, 311].forEach((f, i) => tone(f, 0.42, 'triangle', 0.16, 0, i * 0.2)); },
};
