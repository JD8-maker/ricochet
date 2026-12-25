// THE ART. Airbrushed 90s bowling alley: chrome, flames, lightning, squiggles, black light. Everything is painted in code.
// Graffiti tags, stickers, skateboard decks and wall murals all come from here.
import * as THREE from '../vendor/three.module.min.js?v=12250900';
import { paintWith } from './screens.js?v=12250900';
import { drawLogo } from './logo.js?v=12250900';

export const NEON = ['#ee1068', '#ffc524', '#39e6ff', '#5bff7a', '#8a5bff', '#ff7a1a'];
const TAU = Math.PI * 2, W = 256, H = 192, rnd = (n) => ((Math.sin(n * 127.1) * 43758.5453) % 1 + 1) % 1;

const poly = (x, pts, fill, stroke, lw = 3) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.lineWidth = lw; x.lineJoin = 'round'; x.strokeStyle = stroke; x.stroke(); } };
function bolt(x, x0, y0, x1, y1, w, c = '#ffc524') {   // a cartoon lightning bolt
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L * w, ny = dx / L * w, P = (t, s) => [x0 + dx * t + nx * s, y0 + dy * t + ny * s];
  poly(x, [P(0, -0.6), P(0.42, 0.7), P(0.4, 0.1), P(0.72, 0.75), P(0.68, 0.15), P(1, 0), P(0.6, -0.7), P(0.62, -0.1), P(0.32, -0.75), P(0.34, -0.1)], c, '#0a0520', 3);
}
function flames(x, cx, cy, r, len, ang, seed = 1) {   // hot-rod flames streaming off something round
  x.save(); x.translate(cx, cy); x.rotate(ang); x.lineJoin = 'round';
  [['#0a0520', 1.12, 1.06], ['#ee1068', 1, 1], ['#ff7a1a', 0.8, 0.84], ['#ffc524', 0.6, 0.66], ['#fff6c0', 0.36, 0.42]].forEach(([c, k, l]) => {
    x.fillStyle = c; x.beginPath(); x.moveTo(0, -r * k); const n = 5; for (let i = 0; i < n; i++) { const y0 = -r * k + (i / n) * 2 * r * k, y1 = y0 + 2 * r * k / n, tip = len * l * (0.62 + rnd(seed + i * 3) * 0.5) * (1 - Math.abs(i - 2) * 0.14), m = (y0 + y1) / 2 + (i - 2) * 3; x.bezierCurveTo(tip * 0.35, y0 - 2, tip * 0.55, m + 6, tip, m - 4); x.bezierCurveTo(tip * 0.6, m + 10, tip * 0.4, y1 + 3, r * 0.55, y1); }
    x.lineTo(0, r * k); x.fill();
  }); x.restore();
}
function confetti(x, n, seed, w = W, h = H, s = 1) {
  for (let i = 0; i < n; i++) { x.save(); x.translate(rnd(i + seed) * w, rnd(i * 3 + seed + 40) * h); x.rotate(rnd(i + seed + 3) * 6); x.scale(s, s); x.strokeStyle = x.fillStyle = NEON[i % 6]; x.lineWidth = 3; x.lineCap = 'round'; x.beginPath();
    if (i % 4 === 0) { for (let k = 0; k < 6; k++) x.lineTo(k * 6 - 15, k % 2 ? 5 : -5); x.stroke(); } else if (i % 4 === 1) { for (let a = 0; a < 11; a += 0.4) x.lineTo(Math.cos(a) * a * 0.8, Math.sin(a) * a * 0.8); x.stroke(); } else if (i % 4 === 2) { x.moveTo(0, -7); x.lineTo(7, 6); x.lineTo(-7, 6); x.closePath(); x.fill(); } else { x.arc(0, 0, 5, 0, TAU); x.stroke(); } x.restore(); }
}
function backdrop(x, a, b, c, seed) {   // sunburst over a gradient, squiggles, halftone dots in the corner
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(1, c); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.save(); x.globalAlpha = 0.16; x.translate(W / 2, H * 0.55); x.fillStyle = '#fff'; for (let i = 0; i < 14; i++) { x.rotate(TAU / 14); x.beginPath(); x.moveTo(0, 0); x.lineTo(-22, -260); x.lineTo(22, -260); x.fill(); } x.restore();
  confetti(x, 20, seed); x.fillStyle = 'rgba(10,5,32,0.35)'; for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) { const r = 4.2 - (i + j) * 0.32; if (r > 0) { x.beginPath(); x.arc(W - i * 9 - (j % 2) * 4.5, H - j * 8, r, 0, TAU); x.fill(); } }
}
function board(x, cx, cy, w, rot, c = '#5bff7a') { x.save(); x.translate(cx, cy); x.rotate(rot); x.lineCap = 'round'; for (const [col, lw] of [['#0a0520', 13], [c, 7]]) { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); x.moveTo(-w / 2, -7); x.quadraticCurveTo(-w / 2 + 8, 0, -w / 2 + 18, 0); x.lineTo(w / 2 - 18, 0); x.quadraticCurveTo(w / 2 - 8, 0, w / 2, -7); x.stroke(); } for (const s of [-1, 1]) for (const [col, r] of [['#0a0520', 9], ['#fff6e0', 6], ['#ee1068', 2.5]]) { x.fillStyle = col; x.beginPath(); x.arc(s * w * 0.29, 11, r, 0, TAU); x.fill(); } x.restore(); }
function shades(x, cx, cy, s) { x.save(); x.translate(cx, cy); x.scale(s, s); poly(x, [[-22, -7], [22, -7], [20, 6], [6, 8], [2, -1], [-2, -1], [-6, 8], [-20, 6]], '#0a0520', '#0a0520', 3); x.strokeStyle = '#39e6ff'; x.lineWidth = 2.4; for (const q of [-1, 1]) { x.beginPath(); x.moveTo(q * 12 - 5, 3); x.lineTo(q * 12 + 3, -4); x.stroke(); } x.restore(); }
function grin(x, cx, cy, w, h) { x.save(); x.translate(cx, cy); x.beginPath(); x.moveTo(-w, -h * 0.5); x.quadraticCurveTo(0, h * 0.3, w, -h * 0.5); x.quadraticCurveTo(w * 0.7, h * 1.4, 0, h * 1.4); x.quadraticCurveTo(-w * 0.7, h * 1.4, -w, -h * 0.5); x.fillStyle = '#fffbe8'; x.fill(); x.save(); x.clip(); x.strokeStyle = '#0a0520'; x.lineWidth = w * 0.06; for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(i * w * 0.27, -h); x.lineTo(i * w * 0.24, h * 2); x.stroke(); } x.beginPath(); x.moveTo(-w, h * 0.45); x.quadraticCurveTo(0, h * 0.9, w, h * 0.45); x.stroke(); x.restore(); x.lineWidth = w * 0.11; x.strokeStyle = '#0a0520'; x.lineJoin = 'round'; x.stroke(); x.restore(); }

/** The graffiti you spray. Each paints itself on a 256 x 192 canvas. */
export const ART = [
  { id: 'strike', name: 'STRIKE!', draw(x, b) { backdrop(x, '#2a0a8a', '#a01a9a', '#ff5a3a', 5); for (const [px, py, h, r] of [[150, 96, 74, 0.5], [205, 120, 84, 1.0], [186, 70, 70, -0.35], [228, 78, 66, 0.9], [128, 66, 60, -0.8]]) b.pin(px, py, h, r); bolt(x, 118, 14, 172, 92, 13); flames(x, 98, 100, 38, 128, Math.PI - 0.32, 3); b.ball(104, 98, 42, 0.5, 258); b.word('STRIKE!', 128, 158, 54); } },
  { id: 'shred', name: 'SHRED OR GUTTER', draw(x, b) { backdrop(x, '#04203a', '#0a7a8a', '#5bff7a', 22); flames(x, 96, 134, 12, 100, Math.PI + 0.1, 8); b.pin(134, 128, 112, 0.16); x.save(); x.lineCap = 'round'; for (const [c, w] of [['#0a0520', 11], ['#fffbe8', 6]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(126, 72); x.quadraticCurveTo(98, 74, 88, 50); x.moveTo(152, 74); x.quadraticCurveTo(178, 78, 186, 58); x.stroke(); } x.restore(); shades(x, 151, 30, 0.72); grin(x, 143, 48, 10, 7); board(x, 128, 132, 112, 0.16, '#ee1068'); b.word('SHRED', 128, 166, 48, { chrome: true }); } },
  { id: 'gutter', name: 'GUTTER PUNK', draw(x, b) { backdrop(x, '#1a0440', '#6a0a8a', '#ee1068', 41); for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.2; poly(x, [[128 + Math.cos(a - 0.12) * 50, 88 + Math.sin(a - 0.12) * 50], [128 + Math.cos(a) * (88 - Math.abs(i - 4) * 5), 88 + Math.sin(a) * (88 - Math.abs(i - 4) * 5)], [128 + Math.cos(a + 0.12) * 50, 88 + Math.sin(a + 0.12) * 50]], i % 2 ? '#5bff7a' : '#ffc524', '#0a0520', 3); } b.ball(128, 88, 56, 9, 285); for (const s of [-1, 1]) { x.save(); x.translate(128 + s * 21, 78); x.fillStyle = '#fffbe8'; x.strokeStyle = '#0a0520'; x.lineWidth = 4; x.beginPath(); x.ellipse(0, 0, 14, 15, 0, 0, TAU); x.fill(); x.stroke(); x.fillStyle = '#ee1068'; x.beginPath(); x.arc(s * -3, 3, 6, 0, TAU); x.fill(); x.fillStyle = '#0a0520'; x.beginPath(); x.arc(s * -3, 3, 3, 0, TAU); x.fill(); x.lineWidth = 7; x.beginPath(); x.moveTo(s * 17, -20); x.lineTo(s * -14, -8); x.stroke(); x.restore(); } grin(x, 128, 108, 32, 17); x.strokeStyle = '#ffc524'; x.lineWidth = 4; x.beginPath(); x.arc(184, 98, 8, 0, TAU); x.stroke(); b.word('GUTTER PUNK', 128, 168, 34); } },
  { id: 'turkey', name: 'TURKEY!', draw(x, b) { backdrop(x, '#ff7a1a', '#ffc524', '#ee1068', 63); for (let i = 0; i < 9; i++) { const a = -Math.PI + 0.12 + i * 0.36; x.save(); x.translate(128, 104); x.rotate(a + Math.PI / 2); x.fillStyle = NEON[i % 6]; x.strokeStyle = '#0a0520'; x.lineWidth = 4; x.beginPath(); x.ellipse(0, -60, 14, 34, 0, 0, TAU); x.fill(); x.stroke(); x.fillStyle = '#fffbe8'; x.beginPath(); x.arc(0, -78, 6, 0, TAU); x.fill(); x.restore(); } b.ball(128, 104, 40, 9, 18); x.fillStyle = '#c25a1a'; x.strokeStyle = '#0a0520'; x.lineWidth = 4; x.beginPath(); x.ellipse(128, 66, 17, 22, 0, 0, TAU); x.fill(); x.stroke(); shades(x, 128, 60, 0.75); poly(x, [[122, 70], [134, 70], [128, 82]], '#ffc524', '#0a0520', 3); poly(x, [[134, 72], [141, 76], [136, 96], [130, 80]], '#ee1068', '#0a0520', 3); b.word('TURKEY!', 128, 160, 52, { chrome: true }); } },
  { id: 'bones', name: 'PIN HEAD', draw(x, b) { backdrop(x, '#05031a', '#1a1a5a', '#39e6ff', 84); for (const s of [-1, 1]) { b.pin(128 - s * 66, 146, 158, s * 0.98); } x.fillStyle = '#fffbe8'; x.strokeStyle = '#0a0520'; x.lineWidth = 6; x.beginPath(); x.arc(128, 70, 46, Math.PI * 0.86, Math.PI * 0.14); x.quadraticCurveTo(166, 104, 152, 108); x.lineTo(152, 128); x.lineTo(104, 128); x.lineTo(104, 108); x.quadraticCurveTo(90, 104, 87, 90); x.closePath(); x.fill(); x.stroke(); for (const s of [-1, 1]) { b.ball(128 + s * 20, 74, 14, s * 0.4, s > 0 ? 330 : 190); } poly(x, [[128, 88], [134, 100], [122, 100]], '#0a0520'); x.lineWidth = 3.5; for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(128 + i * 9.5, 110); x.lineTo(128 + i * 9.5, 127); x.stroke(); } x.fillStyle = '#ee1068'; x.fillRect(91, 34, 74, 9); poly(x, [[164, 34], [190, 24], [184, 40], [194, 50], [164, 43]], '#ee1068', '#0a0520', 3); b.word('PIN HEAD', 128, 164, 42); } },
  { id: 'logo', name: 'BREAK THE MOMENTUM', draw(x, b) { backdrop(x, '#ee1068', '#5b1aa0', '#05031a', 107); b.burst(128, 92, 1, 16); b.ball(128, 60, 34, 0.5, 200); bolt(x, 40, 20, 92, 86, 12); bolt(x, 216, 20, 164, 86, 12, '#39e6ff'); drawLogo(x, 4, 84, 248); } },
];
/** Small die-cut stickers, one tap each. */
export const STICKERS = [
  (x, b) => { b.ball(64, 64, 50, 0.5, 258); }, (x, b) => { b.pin(64, 122, 116, 0); shades(x, 64, 21, 0.62); }, (x, b) => { bolt(x, 40, 6, 88, 122, 26); },
  (x) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 26 : 56; x.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r); } x.closePath(); x.fillStyle = '#ffc524'; x.fill(); x.lineJoin = 'round'; x.lineWidth = 7; x.strokeStyle = '#ee1068'; x.stroke(); shades(x, 64, 58, 0.9); grin(x, 64, 74, 14, 9); },
  (x, b) => { flames(x, 60, 78, 30, 78, -Math.PI / 2, 6); b.ball(62, 80, 34, 9, 330); }, (x) => { x.lineCap = x.lineJoin = 'round'; for (const [c, w] of [['#0a0520', 34], ['#fffbe8', 24], ['#ee1068', 15]]) { x.strokeStyle = c; x.lineWidth = w; for (const d of [[28, 28, 100, 100], [100, 28, 28, 100]]) { x.beginPath(); x.moveTo(d[0], d[1]); x.lineTo(d[2], d[3]); x.stroke(); } } },
  (x) => { x.lineCap = x.lineJoin = 'round'; for (const [c, w] of [['#0a0520', 26], ['#39e6ff', 16], ['#fffbe8', 4]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); for (const [a, q] of [[14, 84], [36, 40], [54, 88], [76, 40], [94, 88], [114, 44]]) x.lineTo(a, q); x.stroke(); } },
];

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, tx = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }, made = {};
export function artCanvas(i, k = 2.5) { const c = cv(W * k, H * k), x = c.getContext('2d'); x.scale(k, k); paintWith(x, (b) => ART[i].draw(x, b)); return c; }
export const artTexture = (i) => made['a' + i] || (made['a' + i] = tx(artCanvas(i)));
/** 4 x 4 sheet: 0-2 soft spray blobs, 3 a drip, then the stickers. */
export function sprayAtlas() {
  if (made.spray) return made.spray; const c = cv(1024, 1024), x = c.getContext('2d');
  for (let i = 0; i < 3; i++) { x.save(); x.translate(i * 256 + 128, 128); const g = x.createRadialGradient(0, 0, 20, 0, 0, 104); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.62, 'rgba(255,255,255,0.96)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 106, 0, TAU); x.fill(); x.fillStyle = '#fff'; for (let k = 0; k < 90; k++) { const a = rnd(k + i * 99) * TAU, r = 70 + rnd(k * 3 + i) * 50; x.globalAlpha = 0.7; x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, 0.8 + rnd(k + 9) * 2.6, 0, TAU); x.fill(); } x.restore(); }
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(768 + 104, 16); x.quadraticCurveTo(768 + 118, 120, 768 + 114, 210); x.arc(768 + 128, 214, 15, Math.PI, 0, true); x.quadraticCurveTo(768 + 138, 120, 768 + 152, 16); x.fill();
  paintWith(x, (b) => STICKERS.forEach((f, i) => { x.save(); x.translate(((i + 4) % 4) * 256 + 14, Math.floor((i + 4) / 4) * 256 + 14); x.scale(1.78, 1.78); f(x, b); x.restore(); })); return (made.spray = tx(c));
}
/** Bottom of the skateboard: long and thin, nose at the top. */
export function deckTexture(i = 0) {
  if (made['d' + i]) return made['d' + i]; const c = cv(256, 1024), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 1024); const [a, b2, d] = [['#5b1aa0', '#ee1068', '#ffc524'], ['#04203a', '#0a9aaa', '#5bff7a'], ['#05031a', '#2a1a9a', '#39e6ff']][i % 3]; g.addColorStop(0, a); g.addColorStop(0.5, b2); g.addColorStop(1, d); x.fillStyle = g; x.fillRect(0, 0, 256, 1024); confetti(x, 34, 11 + i, 256, 1024, 2.2);
  paintWith(x, (b) => { flames(x, 128, 330, 84, 560, Math.PI / 2, 4 + i); b.ball(128, 300, 98, 0.5, [258, 330, 190][i % 3]); b.pin(128, 860, 280, 0.1); }); return (made['d' + i] = tx(c));
}
/** Lane boards with arrows and dots: what the ramps are made of. u runs up the ramp. */
export function laneTexture() {
  if (made.lane) return made.lane; const c = cv(512, 512), x = c.getContext('2d'); for (let i = 0; i < 16; i++) { x.fillStyle = ['#f2bb68', '#e39a45', '#eaa955', '#f7c87c'][(i * 7) % 4]; x.fillRect(0, i * 32, 512, 32); x.fillStyle = 'rgba(120,60,10,0.35)'; x.fillRect(0, i * 32, 512, 2); x.fillStyle = 'rgba(140,70,20,0.18)'; for (let k = 0; k < 5; k++) x.fillRect(rnd(i * 5 + k) * 512, i * 32 + 6 + rnd(k + i) * 20, 60 + rnd(k) * 120, 1.5); }
  for (let k = -1; k <= 1; k++) poly(x, [[300 - Math.abs(k) * 60, 256 + k * 128 - 20], [384 - Math.abs(k) * 60, 256 + k * 128], [300 - Math.abs(k) * 60, 256 + k * 128 + 20]], '#ee1068'); x.fillStyle = '#2a1a5a'; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(96, 64 + k * 128, 9, 0, TAU); x.fill(); } return (made.lane = tx(c, true));
}
/** Swirled polyurethane, like the inside of a very expensive ball. */
export function swirlTexture() {
  if (made.swirl) return made.swirl; const c = cv(512, 512), x = c.getContext('2d'), im = x.createImageData(512, 512), P = [[24, 8, 90], [91, 26, 200], [200, 16, 120]];
  for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) { const u = i / 512 * TAU, v = j / 512 * TAU, q = Math.sin(u + 1.6 * Math.sin(v + 1.2 * Math.sin(2 * u))) + Math.sin(2 * v + 1.4 * Math.sin(u + v)) * 0.8, t = ((q * 0.9 + 4) % 3 + 3) % 3, k = Math.floor(t), f = t - k, s = f * f * (3 - 2 * f), o = (j * 512 + i) * 4, a = P[k], b = P[(k + 1) % 3]; for (let z = 0; z < 3; z++) im.data[o + z] = a[z] + (b[z] - a[z]) * s; im.data[o + 3] = 255; if (Math.abs(Math.sin(q * 6)) < 0.06) { im.data[o] = 255; im.data[o + 1] = 190; im.data[o + 2] = 240; } }
  x.putImageData(im, 0, 0); return (made.swirl = tx(c, true));
}
