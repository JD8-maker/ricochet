// SKATEBOARDS: the board under your feet, boards lying around the maps, trick names, and the kit skateparks are built from.
import * as THREE from '../vendor/three.module.min.js?v=12252342';
import * as P from './physics.js?v=12252342';
import { shieldModel } from './shields.js?v=12252342';
import { GEO, mesh, toonMap, toon } from './gfx.js?v=12252342';
import { makeRail } from './world.js?v=12252342';
import { deckTexture, laneTexture, swirlTexture } from './murals.js?v=12252342';
import { hopOn } from './ride.js?v=12252342';
import { impact } from './fx.js?v=12252342';
import { play } from './sfx.js?v=12252342';

const UP = new THREE.Vector3(0, 1, 0), V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- ramps
/** Shape of a ramp from the side. u runs from the bottom of the slope toward the deck, y is up. Returns distance, fills o with (nu, ny). */
function profile(k, u, y, o) {
  const { L, H, D, rad } = k, set = (d, a, b) => { o[0] = a; o[1] = b; return d; }, corner = (cu, cy) => { const a = u - cu, b = y - cy, m = Math.hypot(a, b) || 1e-6; return set(m, a / m, b / m); };
  // just past the top edge the slope is still the closest thing until you're square with the lip
  const before = u < L && u > 0 && (rad ? Math.atan2(u, rad - y) < Math.acos(1 - H / rad) : (u * L + y * H) < L * L + H * H);
  if (y > H && !before) return u < L ? corner(L, H) : u <= D ? set(y - H, 0, 1) : corner(D, H);
  if (u < 0) return corner(0, 0);
  if (u > D) return set(u - D, 1, 0);
  let d = 1e9, a = 0, b = 1; if (u <= L || !rad) { if (rad) { const m = Math.hypot(u, y - rad) || 1e-6; d = rad - m; a = -u / m; b = (rad - y) / m; } else { const m = Math.hypot(H, L); d = (L * y - H * u) / m; a = -H / m; b = L / m; } if (d > 0 && u <= L) return set(d, a, b); }
  const best = [[u <= L ? d : -1e9, a, b], [y - H, 0, 1], [u - D, 1, 0]].sort((p, q) => q[0] - p[0])[0]; return set(...best);
}
const o2 = [0, 1];
export class RampKit {
  constructor(scene) { this.scene = scene; this.parts = {}; }
  /** rad = quarter pipe radius (0 = straight bank). dir: which way is up the ramp. */
  spec({ R = 0, H = R, L, deck = 2 }) { const len = L ?? (H >= R ? R : Math.sqrt(R * R - (R - H) ** 2)); return { L: len, H, D: len + deck, rad: R }; }
  curve(k, n = 12) { const pts = []; if (!k.rad) return [[0, 0], [k.L, k.H]]; const a1 = Math.acos(1 - k.H / k.rad); for (let i = 0; i <= n; i++) { const a = a1 * i / n; pts.push([k.rad * Math.sin(a), k.rad * (1 - Math.cos(a))]); } return pts; }
  quad(mat, p, n, uv) { const b = this.parts[mat] || (this.parts[mat] = { p: [], n: [], u: [] }), e1 = p[1].clone().sub(p[0]), e2 = p[2].clone().sub(p[0]), flip = e1.cross(e2).dot(n[0]) < 0; for (const i of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { b.p.push(p[i].x, p[i].y, p[i].z); const m = n[i] || n[0]; b.n.push(m.x, m.y, m.z); b.u.push(...uv[i]); } }
  /** A straight ramp: (x, z) = middle of its bottom edge, ry = direction it climbs (0 = +z). */
  ramp({ x, z, y = 0, ry = 0, w, mat = 'lane', side = '#3a2a9a', cope = 0x39e6ff, top = 'top', ...r }) {
    const k = this.spec(r), dx = Math.sin(ry), dz = Math.cos(ry), at = (u, h, s) => V(x + dx * u + dz * s, y + h, z + dz * u - dx * s), hw = w / 2;
    const c = [at(0, 0, -hw), at(k.D, 0, -hw), at(0, k.H, hw), at(k.D, k.H, hw)], min = c[0].clone(), max = c[0].clone(); for (const q of c) { min.min(q); max.max(q); }
    const col = P.addShape(min, max, (p, n) => { const px = p.x - x, pz = p.z - z, u = px * dx + pz * dz, s = px * dz - pz * dx, d = profile(k, u, p.y - y, o2), ds = Math.abs(s) - hw; const sg = Math.sign(s) || 1;
      if (ds <= 0) { if (d <= 0 && ds > d) { n.set(dz * sg, 0, -dx * sg); return ds; } n.set(dx * o2[0], o2[1], dz * o2[0]); return d; } if (d <= 0) { n.set(dz * sg, 0, -dx * sg); return ds; }
      const m = Math.hypot(d, ds); n.set(dx * o2[0] * d + dz * sg * ds, o2[1] * d, dz * o2[0] * d - dx * sg * ds).divideScalar(m); return m; });
    const pts = this.curve(k), nrm = (i) => { const [u, h] = pts[i], b = k.rad ? V(-u, k.rad - h, 0).normalize() : V(-k.H, k.L, 0).normalize(); return V(dx * b.x, b.y, dz * b.x); }, sN = [V(-dz, 0, dx), V(dz, 0, -dx)]; let len = 0;
    for (let i = 0; i < pts.length - 1; i++) { const [a, b] = pts[i], [e, f] = pts[i + 1], l2 = len + Math.hypot(e - a, f - b); this.quad(mat, [at(a, b, -hw), at(e, f, -hw), at(e, f, hw), at(a, b, hw)], [nrm(i), nrm(i + 1), nrm(i + 1), nrm(i)], [[len / 6, 0], [l2 / 6, 0], [l2 / 6, w / 6], [len / 6, w / 6]]); len = l2; [-hw, hw].forEach((s, j) => this.quad(side, [at(a, 0, s), at(e, 0, s), at(e, f, s), at(a, b, s)], [sN[j]], [[0, 0], [0, 0], [0, 0], [0, 0]])); }
    if (k.D > k.L) { this.quad(top, [at(k.L, k.H, -hw), at(k.D, k.H, -hw), at(k.D, k.H, hw), at(k.L, k.H, hw)], [UP], [[0, 0], [(k.D - k.L) / 9, 0], [(k.D - k.L) / 9, w / 9], [0, w / 9]]); [-hw, hw].forEach((s, j) => this.quad(side, [at(k.L, 0, s), at(k.D, 0, s), at(k.D, k.H, s), at(k.L, k.H, s)], [sN[j]], [[0, 0], [0, 0], [0, 0], [0, 0]])); }
    this.quad(side, [at(k.D, 0, -hw), at(k.D, 0, hw), at(k.D, k.H, hw), at(k.D, k.H, -hw)], [V(dx, 0, dz)], [[0, 0], [0, 0], [0, 0], [0, 0]]);
    if (cope && k.rad) makeRail(this.scene, [at(k.L, k.H + 0.06, -hw + 0.3), at(k.L, k.H + 0.06, 0), at(k.L, k.H + 0.06, hw - 0.3)], cope, { posts: false }).coping = true; return col;
  }
  /** Round one: a bowl you ride inside (out = false) or a volcano you ride up the outside of (out = true). flat = radius where the slope starts. */
  round({ x, z, y = 0, flat, out = false, mat = 'swirl', side = '#3a2a9a', cope = 0xffc524, seg = 40, top = 'top', ...r }) {
    const k = this.spec(r), sg = out ? -1 : 1, rad = (u) => flat + sg * u, outer = out ? flat : flat + k.D;
    P.addShape(V(x - outer, y, z - outer), V(x + outer, y + k.H, z + outer), (p, n) => { const px = p.x - x, pz = p.z - z, m = Math.hypot(px, pz) || 1e-6, d = profile(k, sg * (m - flat), p.y - y, o2); n.set(px / m * o2[0] * sg, o2[1], pz / m * o2[0] * sg); return d; });
    const pts = this.curve(k); pts.push([k.D, k.H]); const at = (u, h, a) => V(x + Math.cos(a) * Math.max(0, rad(u)), y + h, z + Math.sin(a) * Math.max(0, rad(u)));
    for (let j = 0; j < seg; j++) { const a0 = j / seg * Math.PI * 2, a1 = (j + 1) / seg * Math.PI * 2; let len = 0;
      for (let i = 0; i < pts.length - 1; i++) { const [a, b] = pts[i], [e, f] = pts[i + 1], deck = i === pts.length - 2, l2 = len + Math.hypot(e - a, f - b), N = (u, h, an) => { if (deck) return UP; const q = k.rad ? V(-u, k.rad - h, 0).normalize() : V(-k.H, k.L, 0).normalize(); return V(Math.cos(an) * q.x * sg, q.y, Math.sin(an) * q.x * sg); }, U = (q, an) => [an / Math.PI * 2, q / 8]; this.quad(deck ? top : mat, [at(a, b, a0), at(e, f, a0), at(e, f, a1), at(a, b, a1)], [N(a, b, a0), N(e, f, a0), N(e, f, a1), N(a, b, a1)], [U(len, a0), U(l2, a0), U(l2, a1), U(len, a1)]); len = l2; }
      if (!out) this.quad(side, [at(k.D, 0, a0), at(k.D, k.H, a0), at(k.D, k.H, a1), at(k.D, 0, a1)], [V(Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2))], [[0, 0], [0, 0], [0, 0], [0, 0]]); }
    if (cope) { const c = []; for (let j = 0; j <= 24; j++) c.push(at(k.L, k.H + 0.06, j / 24 * Math.PI * 2)); makeRail(this.scene, c, cope, { posts: false }).coping = true; }
  }
  floorMat() { return swirlMat(); }
  ballMat() { return swirlMat(); }
  finish() {
    for (const [key, b] of Object.entries(this.parts)) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      const m = new THREE.Mesh(g, key === 'lane' ? laneMat() : key === 'swirl' ? swirlMat() : key === 'top' ? toon(0x2a1a7a) : toon(new THREE.Color(key).getHex())); m.userData.keep = true; this.scene.add(m); }
    this.parts = {};
  }
}
let lm = null, sm = null; const laneMat = () => lm || (lm = toonMap({ color: 0xffffff, map: laneTexture() })), swirlMat = () => sm || (sm = toonMap({ color: 0xffffff, map: swirlTexture() }));

// ---------------------------------------------------------------- the board
let deckGeo = null;
export function boardModel(i = 0) {
  if (!deckGeo) { const s = new THREE.Shape(), w = 0.125, l = 0.3; s.moveTo(-w, -l); s.absarc(0, -l, w, Math.PI, 0, false); s.lineTo(w, l); s.absarc(0, l, w, 0, Math.PI, false); s.closePath(); deckGeo = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: false, curveSegments: 10 }); deckGeo.rotateX(-Math.PI / 2); const p = deckGeo.attributes.position, uv = deckGeo.attributes.uv; for (let k = 0; k < p.count; k++) { const z = p.getZ(k), e = Math.max(0, Math.abs(z) - 0.27); p.setY(k, p.getY(k) + e * e * 2.6); uv.setXY(k, p.getX(k) / 0.25 + 0.5, z / 0.85 + 0.5); } deckGeo.computeVertexNormals(); }
  const g = new THREE.Group(), d = new THREE.Mesh(deckGeo, toonMap({ color: 0xffffff, map: deckTexture(i) })); d.position.y = 0.085; g.add(d); const grip = new THREE.Mesh(deckGeo, toon(0x1a1428)); grip.scale.set(0.97, 0.5, 0.98); grip.position.y = 0.1; g.add(grip);
  for (const s of [-1, 1]) { const t = mesh(GEO.box, 0xcfd6e4, { parent: g, outline: false }); t.scale.set(0.16, 0.03, 0.05); t.position.set(0, 0.06, s * 0.22); for (const q of [-1, 1]) { const w = mesh(GEO.cyl, [0xffc524, 0xee1068, 0x39e6ff][i % 3], { parent: g, outline: false, emissive: 0.5 }); w.scale.set(0.07, 0.045, 0.07); w.rotation.z = Math.PI / 2; w.position.set(q * 0.09, 0.035, s * 0.22); } }
  g.traverse((o) => { o.userData.keep = true; }); return g;
}
const AIR = [['kickflip', 'KICKFLIP'], ['heelflip', 'HEELFLIP'], ['shuvit', '360 SHOVE-IT'], ['impossible', 'IMPOSSIBLE'], ['ollie', 'OLLIE']], GRINDS = ['50-50', 'BOARDSLIDE', 'NOSEGRIND', 'TAILSLIDE', 'SMITH GRIND', 'GUTTER SLIDE'];
export const TRICK_NAMES = Object.fromEntries([...AIR, ...GRINDS.map((g) => [g, g]), ['VERT', 'VERT AIR'], ['BIG', 'BIG AIR']]);
const _n = V(0, 1, 0), _f = V(0, 0, -1), _r = V(1, 0, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), AX = { x: V(1, 0, 0), y: V(0, 1, 0), z: V(0, 0, 1) };
const NO = new Set(['race', 'rings', 'tutorial', 'targets', 'combo']);
export class Skate {
  constructor(game) { this.game = game; this.boards = []; this.board = null; this.kind = 0; this.nrm = V(0, 1, 0); this.fwd = V(0, 0, -1); this.spinT = 9; this.reset(); }
  reset() { for (const b of this.boards) this.game.scene.remove(b.g); this.boards.length = 0; const pl = this.game.player; if (pl) { pl.skate = pl.hasBoard = false; pl.vert = null; } this.on = false; this.need = true; this.grindT = 0; this.rollT = 0; this.airT = 0; if (this.board) this.board.visible = false; }
  place() {
    const g = this.game; this.need = false; if (NO.has(g.settings.mode)) return; const park = g.modes.map === 'skatepark'; if (park) { this.kind = Math.floor(Math.random() * 3); hopOn(g.player); }
    const pts = g.modes.spots(30, 9, g.modes.mapRange(), 0.25).filter((p) => !P.overlapSphere(p.clone().setY(p.y + 0.5), 0.45, (c) => !c.tags.projectile)).slice(0, park ? 5 : 4); const s = g.player.spawn; if (!park) pts.unshift(V(s.x - 3, s.y + 0.15, s.z - 1.5));
    pts.forEach((p, i) => { const b = boardModel(i); b.position.copy(p); const halo = mesh(GEO.ring, [0xffc524, 0xee1068, 0x39e6ff][i % 3], { parent: b, emissive: 1, outline: false }); halo.rotation.x = Math.PI / 2; halo.position.y = 0.02; halo.scale.setScalar(1.3); g.scene.add(b); this.boards.push({ g: b, kind: i, y: p.y, back: 0 }); });
  }
  tick(dt, now) {
    const g = this.game, pl = g.player; if (g.inLobby) { if (this.boards.length || pl.skate) this.reset(); return; } if (this.need && dt > 0) this.place();
    for (const b of this.boards) { const up = now > b.back; b.g.visible = up && b.g.position.distanceToSquared(pl.pos) < 2500; if (!up) continue; b.g.rotation.y = now * 1.3; b.g.position.y = b.y + 0.35 + Math.sin(now * 2 + b.kind) * 0.1; if (pl.skate || pl.health <= 0 || pl.arenaOut || b.g.position.distanceTo(pl.pos) > 1.25) continue; b.back = now + 12; this.kind = b.kind; this.dress = null; hopOn(pl); g.modes.say('GOT A BOARD', '#ffc524', 1.6, g.vr ? 'STAND STILL + CLICK RIGHT STICK = HOP OFF / ON' : 'STAND STILL + C = HOP OFF / ON'); }
    if (this.dress !== this.kind) { if (this.board) g.scene.remove(this.board); { if (String(this.kind).startsWith('surf:')) { this.board = new THREE.Group(); const m = shieldModel(this.kind.slice(5), 0); m.rotation.x = -Math.PI / 2; m.position.y = 0.06; m.scale.setScalar(this.kind === 'surf:door' ? 0.8 : 1); this.board.add(m); } else this.board = boardModel(this.kind); } g.scene.add(this.board); this.dress = this.kind; this.board.visible = false; }
    this.board.visible = !!pl.skate && !pl.arenaOut; if (!pl.skate) return;
    const grind = pl.state === 'grind', ground = pl.grounded; _n.copy(ground ? pl.groundNormal : UP); if (!ground && pl.vert) _n.copy(pl.vert.n).addScaledVector(UP, 0.25).normalize(); this.nrm.lerp(_n, Math.min(1, dt * 14)).normalize();
    _f.copy(pl.vel).projectOnPlane(this.nrm); if (_f.lengthSq() < 1) pl.headFlat(_f).projectOnPlane(this.nrm); _f.normalize(); if (_f.dot(this.fwd) < -0.2) _f.negate();   // rolling backwards doesn't flip the board round
    this.fwd.lerp(_f, Math.min(1, dt * 12)).projectOnPlane(this.nrm).normalize(); _r.crossVectors(this.fwd, this.nrm).normalize(); _m.makeBasis(_r, this.nrm, _f.copy(this.fwd).negate()); _q.setFromRotationMatrix(_m);
    this.spinT += dt; const k = Math.min(1, this.spinT / 0.42), e = k * k * (3 - 2 * k); if (k < 1 && this.trick !== 4) _q.multiply(_q2.setFromAxisAngle([AX.z, AX.z, AX.y, AX.x][this.trick], (this.trick === 1 ? -1 : 1) * e * Math.PI * 2)); if (grind) _q.multiply(_q2.setFromAxisAngle(AX.y, [0, Math.PI / 2, 0.15, Math.PI / 2, 0.5, Math.PI / 2][this.gk || 0]));
    const b = this.board; b.quaternion.slerp(_q, k < 1 ? 1 : Math.min(1, dt * 20)); b.position.copy(pl.pos); if (!grind) b.position.y += pl.radius; if (!grind) b.position.addScaledVector(this.nrm, -pl.radius); if (k < 1 && !ground) b.position.y -= 0.12 * Math.sin(k * Math.PI);
    if (grind) { this.grindT += dt; if (this.grindT > 0.7) { this.grindT = 0; g.tricks.push(GRINDS[this.gk], false); } } if (ground) { this.rollT += pl.vel.length() * dt; if (this.rollT > 4.5) { this.rollT = 0; play('thunk', pl.pos, 0.07); } if (this.airT > 1.15 && this.wasAir) { this.wasAir = false; g.outfits.style(6); } this.airT = 0; this.vertSaid = false; } else if (!grind) { this.airT += dt; this.wasAir = true; if (pl.vert && !this.vertSaid) { this.vertSaid = true; g.tricks.push('VERT', true); } if (this.airT > 1.3 && !this.big) { this.big = true; g.tricks.push('BIG', true); } } if (ground) this.big = false;
  }
  /** A trick, picked by where your left stick is. */
  event(e) {
    const pl = this.game.player; if (!pl.skate) return; if (e === 'board') { play('grab', pl.pos, 1); return; } if (e === 'unboard') return;
    if (e === 'jump' || e === 'airjump' || e === 'railjump' || e === 'walljump') { const s = pl.stick || { x: 0, y: 0 }; this.trick = Math.abs(s.x) > 0.45 ? (s.x < 0 ? 0 : 1) : s.y < -0.4 ? 2 : s.y > 0.4 ? (this.last === 3 ? 0 : 3) : 4; this.last = this.trick; this.spinT = 0; this.game.tricks.push(AIR[this.trick][0], this.trick !== 4); play('swish', pl.pos, 0.5); }
    if (e === 'grind') { const s = pl.stick || { x: 0, y: 0 }; this.gk = Math.abs(s.x) > 0.4 ? (s.x < 0 ? 1 : 3) : (((this.gk || 0) + 1) % GRINDS.length); this.grindT = 0; this.game.tricks.push(GRINDS[this.gk], true); }
  }
}
