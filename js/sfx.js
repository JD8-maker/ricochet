// Synthesized sound effects (WebAudio). No audio files. Volume falls off with distance to the listener.
let ctx = null, master = null, listener = null;

export function initAudio(listenerObj) {
  listener = listenerObj;
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
}

function env(g, t0, attack, dur, peak) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

function tone(type, f0, f1, dur, vol, delay = 0) {
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  env(g, t0, 0.005, dur, vol);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

let noiseBuf = null;
function noise(dur, vol, freq, q = 1) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t0 = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); env(g, t0, 0.01, dur, vol);
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t0); s.stop(t0 + dur + 0.02);
}

const recipes = {
  jump: (v) => tone('square', 300, 620, 0.12, 0.12 * v),
  boing: (v) => { tone('sine', 170, 520, 0.35, 0.35 * v); tone('sine', 340, 900, 0.2, 0.1 * v); },
  pew: (v) => tone('square', 1500, 280, 0.09, 0.07 * v),
  orb: (v) => { tone('sawtooth', 240, 70, 0.4, 0.18 * v); noise(0.3, 0.15 * v, 400); },
  catch: (v) => { tone('sine', 500, 1300, 0.14, 0.3 * v); tone('triangle', 1000, 2000, 0.1, 0.1 * v, 0.05); },
  cyloop: (v) => { tone('sine', 220, 740, 0.22, 0.18 * v); tone('triangle', 480, 1280, 0.28, 0.1 * v, 0.06); noise(0.12, 0.12 * v, 1500, 0.9); },
  perfect: (v) => { tone('triangle', 800, 1400, 0.16, 0.16 * v); tone('sine', 360, 980, 0.22, 0.13 * v, 0.04); noise(0.08, 0.1 * v, 2400, 1.3); },
  swat: (v) => { noise(0.12, 0.5 * v, 3500, 2); tone('square', 900, 1800, 0.08, 0.08 * v); },
  punch: (v) => { tone('sine', 170, 45, 0.16, 0.6 * v); noise(0.08, 0.3 * v, 1500); },
  pop: (v) => { noise(0.15, 0.4 * v, 1800, 0.8); tone('sine', 600, 120, 0.12, 0.2 * v); },
  fire: (v) => { noise(0.5, 0.5 * v, 700, 0.5); tone('sawtooth', 220, 60, 0.35, 0.12 * v); [0, 0.03].forEach((d) => tone('triangle', 2600, 1700, 0.06, 0.1 * v, d)); },
  crackle: (v) => { noise(0.06, 0.3 * v, 2600, 2); },
  zap: (v) => { tone('sawtooth', 1800, 90, 0.18, 0.16 * v); tone('square', 90, 1400, 0.1, 0.07 * v, 0.04); noise(0.16, 0.35 * v, 4200, 1.5); },
  ice: (v) => { [1800, 2400, 3100].forEach((f, i) => tone('sine', f, f * 1.05, 0.25, 0.09 * v, i * 0.04)); noise(0.2, 0.2 * v, 6000, 2); },
  shrink: (v) => { for (let i = 0; i < 5; i++) tone('square', 300 + i * 220, 420 + i * 260, 0.07, 0.07 * v, i * 0.05); },
  bees: (v) => { for (let i = 0; i < 4; i++) tone('sawtooth', 190 + i * 23, 240 - i * 14, 0.7, 0.05 * v, i * 0.03); },
  disco: (v) => { [0, 0.12, 0.24].forEach((d, i) => { tone('square', [110, 220, 165][i], [110, 220, 165][i], 0.1, 0.1 * v, d); }); noise(0.05, 0.25 * v, 8000, 1); },
  honk: (v) => { [311, 370, 466].forEach((f) => { tone('sawtooth', f, f * 0.98, 0.55, 0.12 * v); }); noise(0.3, 0.12 * v, 900, 0.7); },
  pins: (v) => { for (let i = 0; i < 9; i++) { const d = i * 0.028 + Math.random() * 0.05; tone('triangle', 700 + Math.random() * 900, 380, 0.09, 0.22 * v, d); } noise(0.35, 0.4 * v, 1700, 0.8); },
  groan: (v) => { const f = 70 + Math.random() * 50; tone('sawtooth', f, f * 0.7, 0.7, 0.1 * v); tone('sawtooth', f * 1.52, f * 1.02, 0.6, 0.05 * v, 0.05); },
  click: (v) => { for (let i = 0; i < 5; i++) tone('square', 1500 - i * 90, 900, 0.018, 0.12 * v, i * 0.055 + Math.random() * 0.02); },
  whoosh: (v) => noise(0.3, 0.3 * v, 800, 0.6),
  homing: (v) => tone('square', 400, 1700, 0.18, 0.08 * v),
  block: (v) => { tone('square', 900, 650, 0.1, 0.12 * v); noise(0.06, 0.2 * v, 5000); },
  ringout: (v) => { tone('square', 900, 110, 0.7, 0.15 * v); tone('square', 450, 60, 0.7, 0.08 * v); },
  overdrive: (v) => [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.12, 0.1 * v, i * 0.08)),
  draw: (v) => { noise(0.09, 0.3 * v, 3200, 1.2); tone('square', 420, 980, 0.07, 0.08 * v, 0.03); },
  stow: (v) => { noise(0.08, 0.25 * v, 1600, 1); tone('square', 700, 300, 0.07, 0.08 * v, 0.03); },
  hum: (v) => { tone('sawtooth', 92, 150, 0.3, 0.14 * v); tone('triangle', 186, 310, 0.26, 0.12 * v); },
  ignite: (v) => { noise(0.25, 0.3 * v, 4200, 1); tone('sawtooth', 60, 120, 0.5, 0.18 * v); },
  rifle: (v) => { noise(0.07, 0.5 * v, 2400, 0.8); tone('square', 420, 90, 0.06, 0.14 * v); },
  grab: (v) => tone('triangle', 300, 200, 0.08, 0.15 * v),
  // the OOMPH: sub drop + chest-thump + crunchy air
  oomph: (v) => { tone('sine', 110, 28, 0.7, 0.9 * v); tone('triangle', 220, 50, 0.35, 0.35 * v); noise(0.45, 0.55 * v, 700, 0.5); noise(0.12, 0.35 * v, 4000, 2); },
  swish: (v) => { noise(0.16, 0.34 * v, 2600, 1.4); tone('sine', 620, 210, 0.13, 0.08 * v); },
  slash: (v) => { noise(0.1, 0.6 * v, 5200, 1.2); tone('sawtooth', 1500, 260, 0.12, 0.16 * v); tone('sine', 130, 48, 0.2, 0.55 * v); },
  clang: (v) => { tone('square', 2350, 2280, 0.16, 0.07 * v); tone('triangle', 3720, 3600, 0.26, 0.13 * v); noise(0.05, 0.3 * v, 6000, 2); },
  thunk: (v) => { tone('sine', 150, 55, 0.25, 0.5 * v); noise(0.14, 0.3 * v, 900); },
  slam: (v) => { tone('sine', 90, 35, 0.3, 0.6 * v); noise(0.2, 0.35 * v, 500, 0.7); },
  ring: (v) => { tone('square', 1568, 1568, 0.05, 0.07 * v); tone('square', 2093, 2093, 0.16, 0.07 * v, 0.05); },
  ringloss: (v) => { for (let i = 0; i < 5; i++) tone('square', 2100 - i * 180, 1400 - i * 120, 0.09, 0.05 * v, i * 0.04); },
  ui: (v) => { tone('triangle', 880, 1320, 0.06, 0.12 * v); },
  slowin: (v) => { tone('sine', 400, 90, 0.5, 0.18 * v); noise(0.5, 0.12 * v, 300, 0.4); },
};

export function play(name, pos, vol = 1) {
  if (!ctx || ctx.state !== 'running') return;
  let v = vol;
  if (pos && listener) {
    const d = pos.distanceTo(listener.getWorldPosition(_lp));
    v *= Math.max(0, 1 - d / 60);
    if (v < 0.01) return;
  }
  const r = recipes[name]; if (r) r(v);
}
import * as THREE from '../vendor/three.module.min.js?v=12252342';
const _lp = new THREE.Vector3();
export function audioCtx() { return ctx; }
export function audioOut() { return master; }
