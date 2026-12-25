// The machines inside HIGH ROLLER HEAVEN and AIRHEAD ARENA: a slot machine you punch, a roulette wheel you ride, hoops you
// dunk yourself through and trampolines that send you higher every time you don't touch the floor.
// The map builders fill the lists below; loading another map empties them.
import * as THREE from '../vendor/three.module.min.js?v=12250340';
import * as P from './physics.js?v=12250340';
import { GEO, mesh, toonMap } from './gfx.js?v=12250340';
import { fighters } from './combat.js?v=12250340';
import { bodies } from './world.js?v=12250340';
import { active, spawn, BOMB } from './projectiles.js?v=12250340';
import { impact } from './fx.js?v=12250340';
import { play } from './sfx.js?v=12250340';

const V = (x, y, z) => new THREE.Vector3(x, y, z), _a = V(0, 0, 0);
export const wheels = [], slots = [], hoops = [], foams = [];
export const resetVenues = () => { wheels.length = slots.length = hoops.length = foams.length = 0; };

const tex = {};   // canvas pictures, drawn once and kept
function paint(name, w, h, draw) {
  if (tex[name]) return tex[name];
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (tex[name] = t);
}
const mats = {}, picture = (name, w, h, draw) => mats[name] || (mats[name] = new THREE.MeshBasicMaterial({ map: paint(name, w, h, draw) }));
const keep = (m, scene, x, y, z) => { m.position.set(x, y, z); m.userData.keep = true; scene.add(m); return m; };
const text = (x, s, px, py, size, fill, stroke = '#05031a') => { x.font = `italic 900 ${size}px Impact, "Arial Black", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = size * 0.18; x.lineJoin = 'round'; x.strokeStyle = stroke; x.strokeText(s, px, py); x.fillStyle = fill; x.fillText(s, px, py); };

// ---------------------------------------------------------------- playing cards + dice faces
const suit = (x, k, cx, cy, s) => {
  x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = k % 2 ? '#ee1068' : '#160a44'; x.beginPath();
  if (k === 1 || k === 0) { const f = k ? 1 : -1; x.moveTo(0, 0.5 * f); x.bezierCurveTo(-0.9, -0.1 * f, -0.45, -0.7 * f, 0, -0.25 * f); x.bezierCurveTo(0.45, -0.7 * f, 0.9, -0.1 * f, 0, 0.5 * f); }
  else if (k === 3) { x.moveTo(0, -0.55); x.lineTo(0.4, 0); x.lineTo(0, 0.55); x.lineTo(-0.4, 0); }
  else for (const [a, b] of [[0, -0.27], [-0.26, 0.1], [0.26, 0.1]]) { x.moveTo(a + 0.24, b); x.arc(a, b, 0.24, 0, 7); }
  x.fill(); if (k === 0 || k === 2) { x.beginPath(); x.moveTo(0, 0); x.lineTo(0.18, 0.6); x.lineTo(-0.18, 0.6); x.fill(); } x.restore();
};
/** A playing card lying flat on top of a platform (or standing up, with rx = 0). */
export function card(scene, rank, k, pos, w, h, rx = -Math.PI / 2, ry = 0) {
  const m = picture('card' + rank + k, 256, 384, (x, W, H) => { x.fillStyle = '#f8f4e6'; x.fillRect(0, 0, W, H); x.strokeStyle = '#ffc524'; x.lineWidth = 12; x.strokeRect(14, 14, W - 28, H - 28); suit(x, k, W / 2, H / 2, 150); for (const f of [0, 1]) { x.save(); if (f) { x.translate(W, H); x.rotate(Math.PI); } text(x, rank, 48, 58, 58, k % 2 ? '#ee1068' : '#160a44', '#f8f4e6'); suit(x, k, 48, 112, 40); x.restore(); } });
  const c = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); c.rotation.set(rx, ry, 0, 'YXZ'); return keep(c, scene, pos.x, pos.y, pos.z);
}
export function dieSkin(b) {   // turn a crate into a die
  const g = new THREE.BoxGeometry(1, 1, 1), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + Math.floor(i / 4)) / 6);
  if (!mats.die) mats.die = toonMap({ color: 0xffffff, map: paint('die', 768, 128, (x) => { for (let f = 0; f < 6; f++) { x.fillStyle = '#ee1068'; x.fillRect(f * 128, 0, 128, 128); x.fillStyle = '#ff5a9a'; x.fillRect(f * 128 + 8, 8, 112, 112); x.fillStyle = '#fff'; const n = [1, 6, 2, 5, 3, 4][f], at = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [0, 2], [2, 2], [1, 1]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] }[n]; for (const [a, c] of at) { x.beginPath(); x.arc(f * 128 + 32 + a * 32, 32 + c * 32, 12, 0, 7); x.fill(); } } }) });
  b.mesh.geometry = g; b.mesh.material = mats.die; b.isDie = true; return b;
}

// ---------------------------------------------------------------- roulette
export function rouletteWheel(scene, x, y, z, r) {
  const top = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), picture('wheel', 1024, 1024, (c, W) => {
    const R = W / 2; c.translate(R, R); for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, i * Math.PI / 6, (i + 1) * Math.PI / 6); c.fillStyle = i % 2 ? '#1a0a3a' : '#ee1068'; c.fill(); c.save(); c.rotate((i + 0.5) * Math.PI / 6); c.translate(R * 0.82, 0); c.rotate(Math.PI / 2); text(c, String((i * 7 + 3) % 36 + 1), 0, 0, 74, '#f8f4e6'); c.restore(); }
    c.lineWidth = 26; c.strokeStyle = '#ffc524'; for (const q of [0.97, 0.64, 0.2]) { c.beginPath(); c.arc(0, 0, R * q, 0, 7); c.stroke(); } c.fillStyle = '#ffc524'; c.beginPath(); c.arc(0, 0, R * 0.2, 0, 7); c.fill(); }));
  keep(top, scene, x, y + 0.03, z); P.addCyl(x, z, r, y - 1.2, y);
  const side = mesh(GEO.cyl, 0x6b3d20, { parent: scene }); side.scale.set(r * 2.02, 1.2, r * 2.02); side.position.set(x, y - 0.62, z);
  const ball = mesh(GEO.sphere, 0xffffff, { parent: scene, emissive: 0.3 }); ball.scale.setScalar(1.1); ball.userData.keep = true;
  wheels.push({ x, y, z, r, top, ball, ang: 0, t: 0, state: 'spin', until: 0, ballA: 0 });
}

// ---------------------------------------------------------------- the slot machine
const SYM = ['7', 'CHERRY', 'BELL', 'PIN', 'BOMB'];
const symArt = (x, i, cx, cy) => {
  if (i === 0) return text(x, '7', cx, cy, 120, '#ee1068', '#ffc524');
  if (i === 1) { x.strokeStyle = '#2f9a3a'; x.lineWidth = 7; x.beginPath(); x.moveTo(cx - 24, cy + 14); x.quadraticCurveTo(cx, cy - 40, cx + 14, cy - 44); x.lineTo(cx + 26, cy + 18); x.stroke(); x.fillStyle = '#ee1030'; for (const [a, b] of [[-26, 24], [28, 28]]) { x.beginPath(); x.arc(cx + a, cy + b, 24, 0, 7); x.fill(); } x.fillStyle = '#fff'; x.beginPath(); x.arc(cx - 34, cy + 16, 6, 0, 7); x.fill(); return; }
  if (i === 2) { x.fillStyle = '#ffb31a'; x.beginPath(); x.moveTo(cx - 46, cy + 30); x.quadraticCurveTo(cx - 28, cy + 10, cx - 28, cy - 14); x.arc(cx, cy - 14, 28, Math.PI, 0); x.quadraticCurveTo(cx + 28, cy + 10, cx + 46, cy + 30); x.fill(); x.fillStyle = '#7a3a00'; x.beginPath(); x.arc(cx, cy + 38, 11, 0, 7); x.fill(); return; }
  if (i === 3) { x.fillStyle = '#ffffff'; x.strokeStyle = '#160a44'; x.lineWidth = 6; x.beginPath(); x.moveTo(cx - 14, cy + 54); x.bezierCurveTo(cx - 44, cy + 6, cx - 10, cy - 6, cx - 12, cy - 26); x.arc(cx, cy - 38, 17, 2.5, 0.6); x.bezierCurveTo(cx + 10, cy - 6, cx + 44, cy + 6, cx + 14, cy + 54); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#ee1068'; x.fillRect(cx - 11, cy - 20, 22, 7); return; }
  x.fillStyle = '#160a44'; x.beginPath(); x.arc(cx, cy + 8, 38, 0, 7); x.fill(); x.strokeStyle = '#a5642a'; x.lineWidth = 8; x.beginPath(); x.moveTo(cx + 20, cy - 24); x.quadraticCurveTo(cx + 34, cy - 50, cx + 48, cy - 38); x.stroke(); x.fillStyle = '#ffc524'; x.beginPath(); x.arc(cx + 50, cy - 38, 10, 0, 7); x.fill();
};
export function slotMachine(scene, x, y, z, s = 1) {
  const box = (sx, sy, sz, px, py, pz, c, e = 0) => { const m = mesh(GEO.box, c, { parent: scene, emissive: e }); m.scale.set(sx * s, sy * s, sz * s); m.position.set(x + px * s, y + py * s, z + pz * s); return m; };
  box(12, 1.4, 5, 0, 0.7, 0, 0x5b2bd6); box(11, 13, 4, 0, 7.5, -0.3, 0xee1068); box(10, 5.4, 0.3, 0, 8.2, 1.62, 0x05031a); box(10.6, 0.4, 0.5, 0, 11.1, 1.7, 0xffc524, 0.8); box(10.6, 0.4, 0.5, 0, 5.3, 1.7, 0xffc524, 0.8); box(7, 1.2, 1.2, 0, 2.3, 2.1, 0xffc524);
  P.addBox(V(x - 6 * s, y, z - 2.5 * s), V(x + 6 * s, y + 14 * s, z + 2 * s)).tags.wallrun = true;
  const reels = [-1, 0, 1].map((i) => { const g = new THREE.CylinderGeometry(3, 3, 2.9, 30, 1, true); const m = new THREE.Mesh(g, picture('reel', 1280, 256, (c, W, H) => { c.fillStyle = '#f8f4e6'; c.fillRect(0, 0, W, H); for (let k = 0; k < 10; k++) { c.fillStyle = k % 2 ? '#fff3cf' : '#f8f4e6'; c.fillRect(k * 128, 0, 128, H); c.save(); c.translate(k * 128 + 64, H / 2); c.rotate(Math.PI / 2); c.scale(1.7, 0.95); symArt(c, k % 5, 0, 0); c.restore(); } }));
    m.scale.setScalar(s); m.rotation.set(0, 0, Math.PI / 2); m.rotation.order = 'XYZ'; keep(m, scene, x + i * 3.15 * s, y + 8.2 * s, z - 0.9 * s); return m; });
  const lever = new THREE.Group(); lever.position.set(x + 6.5 * s, y + 5 * s, z + 0.4 * s); lever.userData.keep = true; scene.add(lever);
  const stick = mesh(GEO.cyl, 0xd8dde6, { parent: lever }); stick.scale.set(0.5 * s, 4 * s, 0.5 * s); stick.position.y = 2 * s; const knob = mesh(GEO.sphere, 0xffc524, { parent: lever, emissive: 0.6 }); knob.scale.setScalar(1.7 * s); knob.position.y = 4.3 * s;
  slots.push({ x, y, z, s, reels, lever, knob: V(x + 6.5 * s, y + 4.2 * s, z + 0.9 * s), front: V(x, y + 3 * s, z + 5 * s), state: 'idle', readyAt: 0, from: [0, 0, 0], to: [0, 0, 0], ang: [0, 0, 0], res: [0, 0, 0] });
}
/** What the reels land on. Generous on purpose: 45% three of a kind, 35% a pair. rnd() is 0..1. Pure. */
export function spinResult(rnd = Math.random) {
  const a = Math.floor(rnd() * 5), k = rnd(); if (k < 0.45) return [a, a, a]; const b = (a + 1 + Math.floor(rnd() * 4)) % 5; if (k < 0.8) return [[a, a, b], [a, b, a], [b, a, a]][Math.floor(rnd() * 3)]; return [a, b, [0, 1, 2, 3, 4].filter((q) => q !== a && q !== b)[Math.floor(rnd() * 3)]];
}

// ---------------------------------------------------------------- hoops + foam
export function hoop(scene, x, y, z, ry = 0, r = 1.9) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g); const add = (geo, c, sx, sy, sz, px, py, pz, rx = 0, e = 0) => { const m = mesh(geo, c, { parent: g, emissive: e }); m.scale.set(sx, sy, sz); m.position.set(px, py, pz); m.rotation.x = rx; return m; };
  add(GEO.ring, 0xff7a1a, r * 2, r * 2, r * 2, 0, 0, 0, Math.PI / 2, 0.7); add(GEO.box, 0xf8f4e6, 6, 4, 0.25, 0, 1.9, -r - 0.5); add(GEO.box, 0xee1068, 2.4, 1.7, 0.3, 0, 1.5, -r - 0.48); add(GEO.box, 0xf8f4e6, 1.9, 1.2, 0.34, 0, 1.5, -r - 0.47); add(GEO.box, 0xff7a1a, 0.5, 0.2, 0.8, 0, 0, -r - 0.2);
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, m = add(GEO.box, 0xffffff, 0.05, 1.5, 0.05, Math.cos(a) * r * 0.82, -0.75, Math.sin(a) * r * 0.82); m.rotation.set(Math.sin(a) * 0.22, 0, -Math.cos(a) * -0.22); }
  hoops.push({ pos: V(x, y, z), r, t: 0 });
}
export function foamPit(scene, x, z, w, d, yTop, depth, colors) {
  const n = Math.floor(w * d * 0.55), im = new THREE.InstancedMesh(GEO.box, toonMap({ color: 0xffffff }), n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (let i = 0; i < n; i++) { const r = (k) => { const v = Math.sin((i + k * 71) * 127.1) * 43758.5453; return v - Math.floor(v); }; e.set(r(1) * 3, r(2) * 3, r(3) * 3); m.compose(V(x + (r(4) - 0.5) * (w - 1), yTop - 0.35 - r(5) * 0.5, z + (r(6) - 0.5) * (d - 1)), q.setFromEuler(e), V(1.25, 1.25, 1.25)); im.setMatrixAt(i, m); im.setColorAt(i, c.set(colors[i % colors.length])); }
  im.userData.keep = true; im.computeBoundingSphere(); scene.add(im); foams.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: yTop - depth, y1: yTop });
}

export class Venues {
  constructor(game) { this.game = game; this.chain = 0; this.floorT = 0; this.was = new WeakMap(); }
  reset() { this.chain = 0; for (const s of slots) { s.state = 'idle'; s.readyAt = 0; } }
  /** Player landed on a trampoline. Every bounce in a row without touching solid ground goes higher. */
  bounced(now) {
    if (!foams.length) return; const pl = this.game.player; this.chain++; this.floorT = 0; if (this.chain < 2) return;
    pl.vel.y = Math.min(44, pl.vel.y * (1 + Math.min(0.42, this.chain * 0.06))); pl.addBoost(6); const c = pl.pos.clone().setY(pl.pos.y + 1);
    if (this.chain === 5 || this.chain === 10 || this.chain % 25 === 0) { impact(c, 0xffc524, this.chain === 5 ? 'BIG AIR!' : this.chain === 10 ? 'AIRHEAD!!' : 'TOUCH GRASS!!', 2); this.game.overdrive.register('trick'); this.game.outfits.style(20); pl.health = Math.min(pl.maxHealth, pl.health + 10); } else impact(c, 0x39e6ff, 'x' + this.chain, 0.9);
  }
  tick(dt, now) {
    if (!wheels.length && !slots.length && !hoops.length && !foams.length) return; const g = this.game, pl = g.player;
    if (pl.grounded) { this.floorT += dt; if (this.floorT > 0.35) this.chain = 0; } else this.floorT = 0;
    for (const w of wheels) this.wheel(w, dt, now); for (const s of slots) this.slot(s, dt, now); if (dt > 0) this.dunks(now);
    for (const f of fighters) { const p = f.feet && f.vel && f.feet(); if (!p) continue; for (const q of foams) if (p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1 && p.y < q.y1 - 0.5 && p.y > q.y0 - 0.5) { const k = Math.max(0, 1 - 4 * dt); if (f.vel.y < -7) { f.vel.y = -7; if (f === pl && now > (this.pufT || 0)) { this.pufT = now + 1; play('pop', p, 0.4); g.juice.burst(p.clone().setY(q.y1), 0xffc524, 14, 5, { size: 0.3, life: 0.7, up: 3, colors: [0xee1068, 0xffc524, 0x39e6ff, 0x5bff7a] }); } } if (Math.hypot(f.vel.x, f.vel.z) > 6) { f.vel.x *= k; f.vel.z *= k; } } }
  }
  wheel(w, dt, now) { const pl = this.game.player;
    if (!w.until) w.until = now + 12; const spd = w.state === 'spin' ? 0.85 : 0.18; w.sp = (w.sp ?? spd) + (spd - (w.sp ?? spd)) * Math.min(1, 1.5 * dt); const da = w.sp * dt; w.ang += da; w.top.rotation.y = w.ang;
    const on = []; for (const f of fighters) { const p = f.feet && f.feet(); if (!p || f.isBoss) continue; const dx = p.x - w.x, dz = p.z - w.z; if (dx * dx + dz * dz > w.r * w.r || p.y < w.y - 0.3 || p.y > w.y + 0.5) continue; on.push(f); const c = Math.cos(da), s = Math.sin(da); p.x = w.x + dx * c + dz * s; p.z = w.z - dx * s + dz * c; }
    for (const b of bodies) { const dx = b.pos.x - w.x, dz = b.pos.z - w.z; if (dx * dx + dz * dz < w.r * w.r && Math.abs(b.pos.y - b.radius - w.y) < 0.4) { b.vel.x += dz * da * 0.6; b.vel.z -= dx * da * 0.6; } }
    const color = (px, pz) => { let a = Math.atan2(pz - w.z, px - w.x) + w.ang; a = ((a % 6.28319) + 6.28319) % 6.28319; return Math.floor(a / (Math.PI / 6)) % 2 === 0; };   // true = red
    if (w.state === 'spin') { w.ballA -= dt * 2.4; if (now > w.until) { w.state = 'drop'; w.until = now + 2.2; w.dropA = w.ballA + w.ang; if (on.includes(pl)) this.game.modes.say('NO MORE BETS', '#ffc524', 1.2, 'STAND ON THE COLOUR THE BALL PICKS'); play('ui', w.ball.position, 0.8); } }
    else { w.ballA = w.dropA - w.ang; if (now > w.until && w.state === 'drop') {
      const red = color(w.ball.position.x, w.ball.position.z), at = V(w.x, w.y + 3, w.z); w.state = 'spin'; w.until = now + 13; impact(at, red ? 0xee1068 : 0x5b50ff, red ? 'RED!' : 'BLACK!', 2.6); play('catch', at, 1);
      for (const f of on) { const p = f.feet(), win = color(p.x, p.z) === red, c = p.clone().setY(p.y + 1.6); if (win) { f.health = Math.min(f.maxHealth || 100, f.health + 20); if (f === pl) { pl.addBoost(50); g_win(this.game, c); } impact(c, 0x5bff7a, 'WINNER! +20', 1.5); } else { const d = V(p.x - w.x, 0, p.z - w.z).normalize().multiplyScalar(13); d.y = 14; f.knockback(d, 0.2); impact(c, 0xff4d4d, 'HOUSE WINS', 1.4); play('boing', p, 0.9); } }
    } }
    const br = w.state === 'spin' ? w.r * 0.9 : w.r * (0.9 - 0.12 * Math.min(1, 1 - Math.max(0, w.until - now - 1.4) / 0.8)); w.ball.position.set(w.x + Math.cos(w.ballA) * br, w.y + 0.55 + (w.state === 'drop' ? Math.abs(Math.sin(now * 9)) * Math.max(0, w.until - now - 1) * 0.8 : 0), w.z + Math.sin(w.ballA) * br);
  }
  slot(s, dt, now) {
    const g = this.game, pl = g.player;
    if (s.state === 'idle' && now > s.readyAt) {
      let who = null; const near = (p, r) => p.distanceTo(s.knob) < r * s.s;
      for (const h of [g.hands.left, g.hands.right]) if (h && near(h.worldPos(_a), 1.5)) who = 'hand'; if (!who && near(pl.center(_a), 2.2) && pl.vel.length() > 5) who = 'body'; if (!who) for (const p of active) if (near(p.pos, 1.7) && p.owner === pl) { who = 'shot'; break; }
      if (who) { s.state = 'spin'; s.t0 = now; s.res = spinResult(); s.from = [...s.ang]; s.to = s.res.map((r, i) => { const step = Math.PI / 5, base = (r + 5 * (i % 2)) * step; let to = base; while (to < s.ang[i] + 12 + i * 4) to += Math.PI * 2; return to; }); play('clang', s.knob, 0.6); play('ui', s.knob, 1); }
    }
    const t = s.state === 'spin' ? now - s.t0 : 9; s.lever.rotation.x = t < 0.9 ? Math.sin(Math.min(1, t / 0.9) * Math.PI) * 1.5 : 0;
    for (let i = 0; i < 3; i++) { if (s.state === 'spin') { const D = 1.5 + i * 0.65, k = Math.min(1, t / D), was = s.ang[i], e = 1 - (1 - k) ** 2.2; s.ang[i] = s.from[i] + (s.to[i] - s.from[i]) * e; if (k === 1 && was !== s.to[i]) play('thunk', s.knob, 0.8); if (k === 1) s.ang[i] = s.to[i]; } this.pose(s.reels[i], s.ang[i]); }
    if (s.state === 'spin' && t > 3.05) { s.state = 'idle'; s.readyAt = now + 4; this.pay(s, now); }
  }
  pose(m, a) { m.rotation.set(REEL0 + a, 0, Math.PI / 2, 'XYZ'); }
  pay(s, now) {
    const g = this.game, pl = g.player, [a, b, c] = s.res; if (a === b && b === c) g.outfits.style(15); const at = s.front.clone().setY(s.front.y + 3), gold = (n) => g.juice.burst(at, 0xffc524, n, 11, { size: 0.22, life: 1.4, up: 7, colors: [0xffc524, 0xffe88a, 0xffa21a] });
    if (a === b && b === c) {
      const k = SYM[a]; if (k === 'BOMB') { impact(at, 0xff4d4d, 'UH OH', 2.6); play('ringout', at, 0.8); for (let i = 0; i < 5; i++) spawn(BOMB, at.clone().add(V((i - 2) * 0.8, 1, 0)), V((i - 2) * 4, 8, 7 + Math.random() * 5), 77, null, now); return; }
      gold(60); play('overdrive', at, 1); g.screens.play('win', { pri: 4, text: 'JACKPOT!' });
      if (k === '7') { pl.health = pl.maxHealth; pl.boost = 100; if (g.overdrive.trigger) g.overdrive.trigger(now); for (let i = 0; i < 4; i++) g.overdrive.register('trick'); this.game.outfits.style(20); g.modes.say('JACKPOT! 777', '#ffc524', 1.8, 'FULL HP · FULL BOOST'); }
      else if (k === 'CHERRY') { pl.health = Math.min(pl.maxHealth, pl.health + 50); g.modes.say('CHERRIES! +50 HP', '#ff5a7a', 1.4); }
      else if (k === 'BELL') { pl.boost = 100; g.bulletTime(3); g.modes.say('BELLS!', '#ffc524', 1.4, 'FULL BOOST · BULLET TIME'); }
      else { for (const w of [g.weapons, g.leftWeapons]) if (w) for (const id in w.ammo) w.ammo[id] = Math.max(w.ammo[id], g.weaponTable[id].ammo); g.modes.say('PINS!', '#ffffff', 1.4, 'EVERY GUN RELOADED'); }
    } else if (a === b || b === c || a === c) { gold(16); pl.health = Math.min(pl.maxHealth, pl.health + 12); impact(at, 0x5bff7a, 'PAIR! +12 HP', 1.8); play('catch', at, 0.9); }
    else { impact(at, 0xbfb6ff, 'BUST', 1.8); play('whoosh', at, 0.5); }
  }
  dunks(now) {
    const pl = this.game.player; for (const h of hoops) {
      const check = (o, p, r) => { const y0 = this.was.get(o); if (y0 !== undefined && y0 > h.pos.y && p.y <= h.pos.y && Math.hypot(p.x - h.pos.x, p.z - h.pos.z) < h.r + r) return true; return false; };
      if (now > h.t) { if (check(pl, pl.center(_a), -0.2)) { h.t = now + 1.5; pl.health = Math.min(pl.maxHealth, pl.health + 20); pl.addBoost(50); g_win(this.game, h.pos); impact(h.pos.clone().setY(h.pos.y + 1.5), 0xff7a1a, 'SLAM DUNK!', 2.6); this.game.overdrive.register('trick'); this.game.outfits.style(20); }
        else for (const b of bodies) if (b.kind === 'ball' && check(b, b.pos, -0.1)) { h.t = now + 1; pl.health = Math.min(pl.maxHealth, pl.health + 12); impact(h.pos.clone().setY(h.pos.y + 1.5), 0xffc524, 'SWISH! +12 HP', 2); play('catch', h.pos, 1); break; } }
    }
    this.was.set(pl, pl.center(_a).y); for (const b of bodies) if (b.kind === 'ball') this.was.set(b, b.pos.y);
  }
}
const REEL0 = Math.PI / 10;
function g_win(g, at) { play('overdrive', at, 0.7); g.juice.burst(at.clone(), 0xffc524, 26, 8, { size: 0.16, life: 0.9, up: 4, colors: [0xffc524, 0xee1068, 0x39e6ff] }); }
