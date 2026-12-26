// THE ALLEY TV. You know the cartoon that plays over the lane when you bowl a strike? That. Tiny canvas (256x192), 15 fps,
// lathe-turned pins, a chrome ball and spinning gold letters, all faked in 2D so it costs nothing on a headset.
// screens.play('strike') pops a TV up in the corner of your view. The same picture is on the big TVs in the maps.
import * as THREE from '../vendor/three.module.min.js?v=12260031';
import { mayPaint } from './gfx.js?v=12260031';
import { drawLogo } from './logo.js?v=12260031';
import { play as sfx } from './sfx.js?v=12260031';

const W = 256, H = 192, FPS = 15, TAU = Math.PI * 2;
const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
let x = canvas.getContext('2d');
const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
/** Put this on a plane anywhere in a map and it's an alley TV. */
export const tvMaterial = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false });

const lerp = (a, b, k) => a + (b - a) * k, cl = (v) => Math.max(0, Math.min(1, v)), ease = (k) => 1 - (1 - cl(k)) ** 3, rnd = (n) => ((Math.sin(n * 127.1) * 43758.5453) % 1 + 1) % 1;
// camera over a lane: (lx -1..1 across, z 0 near .. 1 far, y up) -> screen
const LANE = (lx, z, y = 0) => { const p = 1 / (0.42 + z * 2.6); return [W / 2 + lx * 62 * p, 62 + 52 * p - y * 62 * p, p]; };

function sky(a, b, c) { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(0.45, b); g.addColorStop(1, c); x.fillStyle = g; x.fillRect(0, 0, W, H); }
function stars(t, n = 40) { for (let i = 0; i < n; i++) { const s = (rnd(i) * 1.3 + t * 0.5) % 1, a = rnd(i + 90) * TAU, r = s * s * 190; x.fillStyle = `hsl(${rnd(i + 7) * 360} 90% ${60 + s * 30}%)`; const z = 1 + s * 2.4; x.fillRect(W / 2 + Math.cos(a) * r, 80 + Math.sin(a) * r, z, z); } }
function burst(cx, cy, t, n = 18) { x.save(); x.translate(cx, cy); for (let i = 0; i < n; i++) { x.rotate(TAU / n); x.fillStyle = i % 2 ? '#ff0f6a' : '#ffc524'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-26, -260); x.lineTo(26, -260); x.fill(); } x.restore(); void t; }
function squiggles(t) { for (let i = 0; i < 26; i++) { const px = (rnd(i) * W + t * 9 * (i % 3 - 1) + W) % W, py = rnd(i + 40) * H; x.save(); x.translate(px, py); x.rotate(rnd(i + 3) * 6 + t * 0.4); x.strokeStyle = x.fillStyle = ['#ff0f6a', '#ffc524', '#39e6ff', '#5bff7a', '#b06bff'][i % 5]; x.lineWidth = 3;
  if (i % 3 === 0) { x.beginPath(); for (let k = 0; k < 5; k++) x.lineTo(k * 5 - 10, k % 2 ? 4 : -4); x.stroke(); } else if (i % 3 === 1) { x.beginPath(); x.arc(0, 0, 5, 0, TAU); x.stroke(); } else { x.beginPath(); x.moveTo(0, -6); x.lineTo(6, 5); x.lineTo(-6, 5); x.fill(); } x.restore(); } }
function lane(t, speed = 0) {
  const seg = (l, r, z0, z1, c) => { const a = LANE(l, z0), b = LANE(r, z0), d = LANE(r, z1), e = LANE(l, z1); x.fillStyle = c; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(d[0], d[1]); x.lineTo(e[0], e[1]); x.fill(); };
  for (let i = 9; i >= 0; i--) {
    const z0 = Math.max(-0.12, i / 9 - 0.12 - (t * speed % (2 / 9))), z1 = i / 9 + 0.01;
    seg(-3.4, -1.35, z0, z1, i % 2 ? '#1a0f4a' : '#2b1680'); seg(1.35, 3.4, z0, z1, i % 2 ? '#2b1680' : '#1a0f4a'); seg(-1.35, -1, z0, z1, '#07051c'); seg(1, 1.35, z0, z1, '#07051c');
    for (let k = 0; k < 5; k++) seg(-1 + k * 0.4, -0.6 + k * 0.4, z0, z1, (k + i) % 2 ? '#f0b45c' : '#dc9440');
  }
  x.globalAlpha = 0.25; seg(-0.16, 0.16, -0.12, 1, '#fff'); x.globalAlpha = 1;
}
/** 90s chrome sphere: sky above, floor below, hard horizon, white hot spot. */
function ball(cx, cy, r, spin = 0, hue = 258, fire = false) {
  if (r < 0.6) return;
  if (fire) for (let i = 0; i < 14; i++) { const a = rnd(i + Math.floor(spin * 5)) * TAU; x.fillStyle = ['#ffe14d', '#ff8a1a', '#ff2a3a'][i % 3]; x.beginPath(); x.arc(cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7 - r * 0.25, r * (0.4 + rnd(i) * 0.35), 0, TAU); x.fill(); }
  const g = x.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.05, cx, cy, r);
  g.addColorStop(0, '#fff'); g.addColorStop(0.16, `hsl(${hue} 95% 82%)`); g.addColorStop(0.5, `hsl(${hue} 85% 52%)`); g.addColorStop(0.72, `hsl(${hue} 90% 20%)`); g.addColorStop(0.86, `hsl(${hue + 60} 85% 45%)`); g.addColorStop(1, `hsl(${hue} 90% 12%)`);
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
  x.save(); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.clip(); x.fillStyle = '#0a0520';
  for (const [a, b] of [[0, 0.35], [0.45, 0.2], [-0.45, 0.2]]) { const v = spin + b, s = Math.sin(v); if (Math.cos(v) > 0) { x.beginPath(); x.ellipse(cx + a * r * 0.55, cy - s * r * 0.8, r * 0.1, r * 0.1 * Math.max(0.3, Math.cos(v)), 0, 0, TAU); x.fill(); } }
  x.restore();
}
const PIN = [[0, 0], [0.09, 0], [0.16, 0.2], [0.165, 0.34], [0.12, 0.56], [0.065, 0.7], [0.062, 0.77], [0.09, 0.87], [0.08, 0.95], [0.04, 0.99], [0, 1]];
function pin(px, py, h, rot = 0, face = null, skin = null) {
  if (h < 1.5) return;
  x.save(); x.translate(px, py); x.rotate(rot);
  x.beginPath(); for (const [a, b] of PIN) x.lineTo(a * h, -b * h); for (let i = PIN.length - 1; i >= 0; i--) x.lineTo(-PIN[i][0] * h, -PIN[i][1] * h); x.closePath();
  const g = x.createLinearGradient(-h * 0.17, 0, h * 0.17, 0), [c0, c1, c2] = skin || ['#c9c0e8', '#ffffff', '#6d5fa8']; g.addColorStop(0, c0); g.addColorStop(0.32, c1); g.addColorStop(0.65, c0); g.addColorStop(1, c2); x.fillStyle = g; x.fill(); if (h > 24) { x.lineWidth = Math.max(1, h * 0.02); x.strokeStyle = '#0a0520'; x.stroke(); }
  x.fillStyle = skin ? '#8a2f8f' : '#ff1050'; x.fillRect(-h * 0.074, -h * 0.735, h * 0.148, h * 0.03); x.fillRect(-h * 0.066, -h * 0.79, h * 0.132, h * 0.03);
  if (face && h > 20) {
    const ey = -h * 0.875; x.fillStyle = '#fff'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * h * 0.038, ey, h * 0.032, h * 0.042, 0, 0, TAU); x.fill(); }
    x.fillStyle = face === 'zombie' ? '#ff2a3a' : '#000'; for (const s of [-1, 1]) { x.beginPath(); x.arc(s * h * 0.036, ey + (face === 'scared' ? 0 : h * 0.008), h * (face === 'scared' ? 0.01 : 0.018), 0, TAU); x.fill(); }
    x.strokeStyle = x.fillStyle = '#0a0520'; x.lineWidth = Math.max(1, h * 0.014); x.beginPath();
    if (face === 'scared') { x.ellipse(0, -h * 0.5, h * 0.035, h * 0.055, 0, 0, TAU); x.fill(); } else if (face === 'sad') { x.arc(0, -h * 0.46, h * 0.05, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); } else if (face === 'zombie') { for (let i = 0; i < 6; i++) x.lineTo(-h * 0.07 + i * h * 0.028, -h * 0.5 + (i % 2) * h * 0.03); x.stroke(); } else { x.arc(0, -h * 0.54, h * 0.055, 0.15, Math.PI - 0.15); x.stroke(); }
  }
  x.restore();
}
/** Extruded gold/chrome letters. ry spins them like a sign on a pole. */
function word(text, cx, cy, size, { ry = 0, hue = 0, chrome = false, squash = 1 } = {}) {
  x.save(); x.translate(cx, cy); const c = Math.cos(ry); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `italic 900 ${size}px "Arial Black", Impact, sans-serif`;
  const fit = Math.min(1, (W - 14) / Math.max(1, x.measureText(text).width)); x.scale(Math.max(0.06, Math.abs(c)) * Math.sign(c || 1) * fit, squash); const d = Math.ceil(size * 0.16), dx = Math.sin(ry) >= 0 ? 1 : -1;
  x.lineJoin = 'round'; x.lineWidth = size * 0.17; x.strokeStyle = '#0a0520'; x.strokeText(text, dx * d * 0.6, d); x.strokeText(text, 0, 0);
  for (let i = d; i > 0; i--) { x.fillStyle = `hsl(${330 + hue + i * 4} 95% ${24 + (d - i) * 2.4}%)`; x.fillText(text, dx * i * 0.6, i); }
  const g = x.createLinearGradient(0, -size * 0.42, 0, size * 0.42), S = chrome ? ['#f7fbff', '#7fb4ff', '#1b2f8f', '#ffe9c9', '#c77b3a'] : ['#fffbe0', '#ffd21f', '#c24a00', '#fff3a8', '#ff8a1a'];
  g.addColorStop(0, S[0]); g.addColorStop(0.42, S[1]); g.addColorStop(0.52, S[2]); g.addColorStop(0.58, S[3]); g.addColorStop(1, S[4]); x.fillStyle = g; x.fillText(text, 0, 0); x.restore();
}
const rack = (() => { const a = []; for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) a.push([(i - r / 2) * 0.42, 0.8 + r * 0.055]); return a; })();
function pins(t, hit, face, keep = []) {   // t since the ball got there
  for (let i = 9; i >= 0; i--) { const [lx, z] = rack[i]; if (!hit || keep.includes(i)) { const [px, py, p] = LANE(lx, z); pin(px, py, 62 * p, hit ? Math.sin(t * 22) * 0.14 * Math.exp(-t * 2) : Math.sin(t * 3 + i) * 0.03, face); continue; }
    const a = (rnd(i + 5) - 0.5) * 2.4 + lx * 2, y = Math.max(-0.2, t * (2.2 + rnd(i)) - t * t * 2.2), [px, py, p] = LANE(lx + a * t, Math.max(-0.05, z - t * (0.5 + rnd(i + 2) * 0.7)), y); pin(px, py, 62 * p, a * t * 6, face); }
}
function flash(t) { if (t > 0 && t < 0.16) { x.fillStyle = `rgba(255,255,255,${1 - t / 0.16})`; x.fillRect(0, 0, W, H); } }
function roll(t, T, o = {}) { const z = lerp(-0.1, 0.8, cl(t / T)), [px, py, p] = LANE((o.curve || 0) * Math.sin(cl(t / T) * Math.PI) + (o.lx || 0) * cl(t / T), z, 0.2); ball(px, py, 13.5 * p, t * 14, o.hue, o.fire); }
function turkey(cx, cy, s, t) {   // three in a row. it's tradition
  x.save(); x.translate(cx, cy + Math.abs(Math.sin(t * 8)) * -8); x.scale(s, s); for (let i = 0; i < 9; i++) { x.save(); x.rotate(-1.35 + i * 0.3375 + Math.sin(t * 8) * 0.05); x.fillStyle = ['#ff0f6a', '#ffc524', '#5b50ff'][i % 3]; x.beginPath(); x.ellipse(0, -44, 10, 28, 0, 0, TAU); x.fill(); x.restore(); }
  const g = x.createRadialGradient(-10, -14, 2, 0, 0, 34); g.addColorStop(0, '#ffd9a0'); g.addColorStop(0.5, '#a8561c'); g.addColorStop(1, '#3a1503'); x.fillStyle = g; x.beginPath(); x.ellipse(0, 4, 31, 27, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(0, -28, 11, 19, 0, 0, TAU); x.fill();
  x.fillStyle = '#fff'; for (const e of [-5, 5]) { x.beginPath(); x.arc(e, -36, 5, 0, TAU); x.fill(); } x.fillStyle = '#000'; for (const e of [-4, 4]) { x.beginPath(); x.arc(e, -35, 2, 0, TAU); x.fill(); } x.fillStyle = '#ffb000'; x.beginPath(); x.moveTo(-5, -30); x.lineTo(5, -30); x.lineTo(0, -21); x.fill(); x.fillStyle = '#ff1030'; x.beginPath(); x.ellipse(5, -20, 3, 8, 0.2, 0, TAU); x.fill();
  x.strokeStyle = '#ffb000'; x.lineWidth = 4; for (const e of [-10, 10]) { x.beginPath(); x.moveTo(e, 28); x.lineTo(e + Math.sin(t * 8) * 5, 42); x.stroke(); } x.restore();
}
function glove(px, py, s) { x.save(); x.translate(px, py); x.scale(s, s); x.strokeStyle = '#c9d4ff'; x.lineWidth = 5; x.beginPath(); for (let i = 0; i < 12; i++) x.lineTo(-30 - i * 9, i % 2 ? 9 : -9); x.stroke(); const g = x.createRadialGradient(-8, -10, 2, 0, 0, 30); g.addColorStop(0, '#fff'); g.addColorStop(0.3, '#ff5a7a'); g.addColorStop(1, '#8f0020'); x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 28, 23, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(-4, 17, 14, 9, 0.3, 0, TAU); x.fill(); x.fillStyle = '#fff'; x.fillRect(-36, -14, 11, 28); x.restore(); }

// ---------------------------------------------------------------- the cartoons. [seconds, draw(t, opts)]
const SHOWS = {
  strike: [2.7, (t, o) => { const T = 0.75; if (t < T) { sky('#12063e', '#5b2bd6', '#0a0520'); lane(t, 0.3); pins(t, false, 'scared'); roll(t, T, { curve: 0.5 }); } else { const u = t - T; sky('#ff0f6a', '#ff8a1a', '#2a0640'); burst(W / 2, 80, u); lane(t); pins(u, true); flash(u); word(o.text || 'STRIKE!', W / 2, lerp(96, 78, ease(u * 2)), lerp(8, 58, ease(u * 2.4)), { ry: Math.max(0, 1 - u * 1.4) * 9 }); } }],
  double: [2.6, (t) => { sky('#06123e', '#1e5bff', '#0a0520'); stars(t); for (const s of [-1, 1]) ball(W / 2 + s * lerp(150, 34, ease(t * 1.6)), 78 + Math.sin(t * 6 + s) * 7, 30, t * 9 * s, s > 0 ? 330 : 190); flash(t - 0.6); word('DOUBLE!', W / 2, 146, lerp(6, 50, ease((t - 0.4) * 2)), { chrome: true, ry: Math.sin(t * 5) * 0.4 }); }],
  turkey: [3.2, (t) => { sky('#ffc524', '#ff5a1a', '#8f0050'); burst(W / 2, 84, t, 14); turkey(W / 2 + Math.sin(t * 4) * 34, 92, 1.15, t); word('TURKEY!!', W / 2, 166, 40 + Math.sin(t * 9) * 3, { ry: Math.sin(t * 4) * 0.3 }); }],
  hambone: [3.2, (t, o) => { sky('#000', '#3a0070', '#ff0f6a'); stars(t * 2, 80); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + t * 3, r = 70 + Math.sin(t * 5) * 12; pin(W / 2 + Math.cos(a) * r, 104 + Math.sin(a) * r * 0.5, 36 + Math.sin(a) * 14, t * 8 + i, 'happy'); } ball(W / 2, 88, 26, t * 14, 20, true); word(o.text || 'UNREAL!', W / 2, 160, 42, { chrome: true, ry: Math.sin(t * 6) * 0.5 }); }],
  ko: [2.3, (t, o) => { const T = 0.55; sky('#0a0520', '#5b50ff', '#ff0f6a'); squiggles(t); if (t < T) { pin(168, 160, 112, Math.sin(t * 40) * 0.03, 'scared'); glove(lerp(-40, 40, t / T) - (t < 0.4 ? 20 : 0), 78, 1.25); } else { const u = t - T, k = 1 / (1 + u * 2.6); pin(168 + u * 40, 130 - u * 50, 112 * k, u * 14, 'scared'); glove(lerp(128, 60, ease(u * 1.5)), 78, 1.25); flash(u); word(o.text || 'K.O.!', W / 2, 142, lerp(6, 62, ease(u * 3)), { ry: Math.max(0, 1 - u * 2) * 6 }); } }],
  sliced: [2.4, (t, o) => { sky('#06123e', '#0f8fb0', '#0a0520'); squiggles(t); const u = Math.max(0, t - 0.55), s = ease(u * 1.4) * 34; if (!u) pin(128, 160, 118, Math.sin(t * 40) * 0.03, 'scared'); else for (const k of [0, 1]) { x.save(); x.beginPath(); x.rect(0, k ? 104 : 0, W, k ? H : 104); x.clip(); x.translate(k ? -s * 0.4 : s, k ? 0 : -s * 0.3); pin(128, 160, 118, k ? 0 : u * 0.25, 'scared'); x.restore(); } if (t > 0.4 && t < 0.75) { x.strokeStyle = '#fff'; x.lineWidth = 9 * (1 - (t - 0.4) / 0.35); x.beginPath(); x.moveTo(20, 124); x.lineTo(236, 84); x.stroke(); } flash(u); if (u) word(o.text || 'SLICED!', W / 2, 40, lerp(6, 50, ease(u * 3))); }],
  shot: [2.4, (t, o) => { sky('#12063e', '#8a5bff', '#0a0520'); squiggles(t); const T = 0.8, u = Math.max(0, t - T); if (!u) { const p = [[-20, 40], [226, 24], [30, 166], [150, 104]], k = t / T * 3, i = Math.min(2, Math.floor(k)), f = k - i; pin(178, 164, 108, Math.sin(t * 40) * 0.03, 'scared'); x.strokeStyle = '#ffc524'; x.lineWidth = 3; x.beginPath(); x.moveTo(...p[0]); for (let j = 1; j <= i; j++) x.lineTo(...p[j]); const b = [lerp(p[i][0], p[i + 1][0], f), lerp(p[i][1], p[i + 1][1], f)]; x.lineTo(...b); x.stroke(); ball(b[0], b[1], 11, t * 20, 45); } else { pin(178 + u * 50, 150 - u * 60, 108 / (1 + u * 2), u * 16, 'scared'); flash(u); word(o.text || 'BANK SHOT!', W / 2, 142, lerp(6, 46, ease(u * 3))); } }],
  kaboom: [2.5, (t, o) => { const T = 0.8, u = Math.max(0, t - T); sky('#1a0000', '#ff5a1a', '#2a0640'); if (!u) { pin(150, 166, 110, Math.sin(t * 50) * 0.04, 'scared'); ball(74, 140, 26 + Math.sin(t * 30) * 2, 0, 0); x.fillStyle = '#ffc524'; x.beginPath(); x.arc(92 + rnd(Math.floor(t * 20)) * 4, 112, 6 + rnd(Math.floor(t * 25)) * 5, 0, TAU); x.fill(); } else { burst(W / 2, 90, t); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; pin(W / 2 + Math.cos(a) * u * 130, 100 + Math.sin(a) * u * 95, 34, u * 11 + i, 'scared'); } flash(u); word(o.text || 'KABOOM!', W / 2, 104, lerp(6, 56, ease(u * 3))); } }],
  byebye: [2.6, (t, o) => { sky('#1e5bff', '#8fd8ff', '#ffffff'); for (let i = 0; i < 7; i++) { x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.ellipse(rnd(i) * W, H - ((rnd(i + 9) * H + t * 230) % (H + 40)) + 20, 34, 12, 0, 0, TAU); x.fill(); } const u = Math.max(0, t - 1); pin(128 + Math.sin(t * 5) * 14, 150 + u * u * 60, 100 / (1 + u * 1.6), Math.sin(t * 7) * 0.5, 'scared'); if (u) word(o.text || 'BYE BYE!', W / 2, 46, lerp(6, 50, ease(u * 3))); }],
  gutter: [2.8, (t, o) => { sky('#05081c', '#1d2f6e', '#0a0520'); lane(t); pins(t, false, 'happy'); const k = cl(t / 1.1), [px, py, p] = LANE(lerp(0, 1.17, ease(k * 1.2)), lerp(-0.1, 0.75, k), 0.05); ball(px, py + 3, 12 * p, t * 12, 215); if (t > 0.9) { for (let i = 0; i < 18; i++) { x.fillStyle = '#7fb4ff'; x.fillRect(rnd(i) * W, (rnd(i + 9) * H + t * 260) % H, 1.5, 9); } pin(60, 176, 74, -0.12 + Math.sin(t * 3) * 0.05, 'sad'); word(o.text || 'GUTTER BALL', W / 2 + 14, 62, 30, { chrome: true, squash: lerp(0.1, 1, ease((t - 0.9) * 3)) }); } }],
  win: [4, (t, o) => { sky('#12063e', '#b0128f', '#ff8a1a'); for (let i = 0; i < 6; i++) { const u = (t * 0.8 + i * 0.29) % 1, cx = rnd(i + Math.floor(t * 0.8 + i * 0.29) * 7) * W, cy = 30 + rnd(i + 20) * 50; for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; x.fillStyle = `hsl(${(i * 67 + k * 8) % 360} 95% ${80 - u * 40}%)`; x.fillRect(cx + Math.cos(a) * u * 46, cy + Math.sin(a) * u * 46 + u * u * 22, 3, 3); } } for (let i = 0; i < 5; i++) pin(36 + i * 46, 176 - Math.abs(Math.sin(t * 6 + i * 0.6)) * 16, 70, Math.sin(t * 6 + i * 0.6) * 0.22, 'happy'); word(o.text || 'YOU WIN!', W / 2, 70, 50 + Math.sin(t * 8) * 3, { ry: t < 0.8 ? (1 - t / 0.8) * 8 : Math.sin(t * 3) * 0.25 }); }],
  lose: [3.4, (t, o) => { sky('#000', '#1a0f3a', '#3a0a2a'); lane(t); const f = cl(t * 1.4); pin(W / 2, 168, 100, f * 1.5, 'sad'); word(o.text || 'YOU LOSE', W / 2, lerp(-20, 62, ease(t * 1.5)), 42, { chrome: true, ry: Math.sin(t * 2) * 0.2 }); }],
  wave: [2.9, (t, o) => { sky('#04140a', '#1f5a2a', '#0a0520'); x.fillStyle = '#e9ffd0'; x.beginPath(); x.arc(200, 40, 22, 0, TAU); x.fill(); lane(t); const g = ['#5f8f52', '#c4f09a', '#24401f']; for (let i = 0; i < 5; i++) { const u = ease((t - 0.15 * i) * 1.3), [px, py, p] = LANE([-0.75, 0.75, -0.3, 0.35, 0][i], [0.55, 0.5, 0.3, 0.25, 0.06][i]); x.save(); x.beginPath(); x.rect(0, 0, W, py); x.clip(); pin(px, py + (1 - u) * 70 * p, 66 * p, Math.sin(t * 5 + i) * 0.2, 'zombie', g); x.restore(); } word(o.text || 'THEY\'RE UP', W / 2, 52, 44, { hue: 130, ry: t < 0.7 ? (1 - t / 0.7) * 6 : 0 }); }],
  boss: [3, (t, o) => { sky('#1a0000', '#c21010', '#200008'); burst(W / 2, 90, t); const r = lerp(4, 58, ease(t * 0.9)); ball(W / 2 + Math.sin(t * 30) * 2, 84, r, t * 7, 0, true); flash(t - 0.95); if (t > 0.9) word(o.text || 'BOSS!!', W / 2, 154, 54 + Math.sin(t * 14) * 3, {}); }],
  idle: [9, (t) => { sky('#0a0520', '#3b1fa8', '#ff0f6a'); squiggles(t); const k = t % 9; if (k < 5) { drawLogo(x, 10, 34 + Math.sin(t * 2) * 5, W - 20, { t }); } else { lane(t, 0.4); pins(t, false, 'happy'); word(k < 7 ? 'BOWL!' : 'OR ELSE!', W / 2, 56, 42, { ry: Math.sin(t * 2.4) * 0.6, chrome: k > 7 }); } }],
};
export const SHOW_NAMES = Object.keys(SHOWS);

export class Screens {
  constructor(game, camera) {
    this.game = game; this.show = null; this.t0 = 0; this.last = -1; this.queue = null; this.worldTvs = false; try { if (localStorage.getItem('ricochet.tv') === '0') game.settings.tv = false; } catch (e) {} this.kos = 0; this.koT = -99;
    this.root = new THREE.Group(); camera.add(this.root); this.root.visible = false; this.root.position.set(0.76, 0.4, -1.1); this.root.rotation.y = -0.5;   // out of the way, up and to the right
    const mk = (w, h, c, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, toneMapped: false, fog: false, depthTest: false, transparent: true })); m.position.z = z; m.renderOrder = 1003 + z * 100; this.root.add(m); return m; };
    mk(0.372, 0.29, 0x07051c, -0.003); mk(0.36, 0.278, 0xff0f6a, -0.002); mk(0.348, 0.266, 0x07051c, -0.001);
    const pic = mk(0.336, 0.252, 0xffffff, 0); pic.material.map = tex;
    this.draw(0); 
  }
  get on() { return this.game.settings.tv !== false; }
  /** pri: a bigger moment interrupts a smaller one, never the other way round. */
  play(name, { text = '', pri = 1, quiet = false } = {}) {
    if (!SHOWS[name]) return; if (this.show && this.show.pri > pri && this.game.now < this.t0 + SHOWS[this.show.name][0]) return;
    this.show = { name, text, pri }; this.t0 = this.game.now; this.last = -1; if (!quiet && this.on) sfx(name === 'strike' || name === 'turkey' || name === 'hambone' ? 'pins' : name === 'gutter' ? 'thunk' : 'catch', null, 0.5);
  }
  /** Count your KOs like a bowling card: one, DOUBLE, TURKEY, then it stops being bowling. */
  ko(now, f) { this.kos = now - this.koT < 9 ? this.kos + 1 : 1; this.koT = now; const n = this.kos; this.play(n === 1 ? this.game.party.toon(f, now) : n === 2 ? 'double' : n === 3 ? 'turkey' : 'hambone', { pri: Math.min(4, n + 1), text: n > 3 ? `${n} IN A ROW!` : '' }); }
  draw(now) {
    if (this.show && (now >= this.t0 + SHOWS[this.show.name][0] || now < this.t0)) this.show = null;
    const s = this.show, frame = Math.floor(now * (s ? 12 : 4)); if (frame === this.last || !mayPaint()) return; this.last = frame;
    x.globalAlpha = 1; if (s) SHOWS[s.name][1](now - this.t0, s); else SHOWS.idle[1](now % 900, {});
    x.fillStyle = 'rgba(5,3,26,0.22)'; for (let y = frame % 2; y < H; y += 3) x.fillRect(0, y, W, 1);   // it's a CRT, let it be a CRT
    tex.needsUpdate = true;
  }
  tick(now) {
    const vis = !!this.show && this.on && !this.game.inLobby; if (vis || this.show || (this.worldTvs && !this.game.inLobby)) this.draw(now);
    this.root.visible = vis && !!this.show; if (!this.root.visible) return;
    const t = now - this.t0, left = SHOWS[this.show.name][0] - t, k = Math.min(1, t / 0.16, left / 0.16); this.root.scale.set(Math.max(0.02, k), Math.max(0.02, Math.min(1, k * 1.6)), 1);
  }
  clear() { this.show = null; this.root.visible = false; this.kos = 0; }
}

/** Borrow the alley TV's brushes (chrome balls, lathe pins, gold letters) to paint on any canvas, in the same 256 x 192 space. */
export function paintWith(ctx, fn) { const old = x; x = ctx; try { fn({ ball, pin, word, burst, stars, sky, lane }); } finally { x = old; } }
