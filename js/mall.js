// CLEARANCE SALE's moving parts: shop windows that smash, escalators that carry you, mannequins that only move when you
// aren't looking, and a tannoy that hates you. The map builder fills the lists; loading another map empties them.
import * as THREE from '../vendor/three.module.min.js?v=12252342';
import * as P from './physics.js?v=12252342';
import { GEO, mesh, toonMap, textSprite } from './gfx.js?v=12252342';
import { fighters, makeHittable } from './combat.js?v=12252342';
import { active as shots } from './projectiles.js?v=12252342';
import { ENV } from './world.js?v=12252342';
import { impact } from './fx.js?v=12252342';
import { play } from './sfx.js?v=12252342';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), _m = new THREE.Matrix4(), _v = V(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
export const panes = [], stairs = [], stands = [], shops = [];
export const resetMall = () => { panes.length = stairs.length = stands.length = shops.length = 0; };
const glassMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });

/** A window. axis = the way you go through it. */
export function pane(scene, x, y, z, w, h, axis = 'x') {
  const m = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? 0.08 : w, h, axis === 'x' ? w : 0.08), glassMat); m.position.set(x, y + h / 2, z); m.userData.keep = true; m.renderOrder = 3; scene.add(m);
  const a = V(axis === 'x' ? 0.09 : w / 2, h / 2, axis === 'x' ? w / 2 : 0.09); panes.push({ m, axis, half: a, p: m.position, col: null, back: 0 }); const q = panes[panes.length - 1]; q.col = P.addBox(m.position.clone().sub(a), m.position.clone().add(a), {}); return q;
}
/** Moving steps drawn over a ramp. from = bottom, to = top, dir 1 = up. */
export function escalator(from, to, w, dir, col) { const d = to.clone().sub(from).normalize(); col.vel.copy(d).multiplyScalar(3.4 * dir); stairs.push({ from, to, w, dir, len: from.distanceTo(to) }); }
export const mannequin = (x, y, z, ry) => stands.push({ x, y, z, ry });

let bodyGeo = null;
function dummyGeo() {
  if (bodyGeo) return bodyGeo; const pos = [], nor = [], q = new THREE.Quaternion(), add = (g, sx, sy, sz, x, y, z, rx = 0, rz = 0) => { const c = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), q.setFromEuler(new THREE.Euler(rx, 0, rz)), V(sx, sy, sz))); pos.push(...c.attributes.position.array); nor.push(...c.attributes.normal.array); };
  add(GEO.sphere, 0.3, 0.4, 0.34, 0, 1.78, 0); add(GEO.cyl, 0.1, 0.16, 0.1, 0, 1.53, 0); add(GEO.sphere, 0.5, 0.62, 0.3, 0, 1.22, 0); add(GEO.sphere, 0.4, 0.34, 0.28, 0, 0.92, 0); for (const s of [-1, 1]) add(GEO.cyl, 0.15, 0.86, 0.15, s * 0.11, 0.45, 0);
  add(GEO.cyl, 0.1, 0.62, 0.1, -0.31, 1.13, 0, 0, -0.2); add(GEO.cyl, 0.1, 0.62, 0.1, 0.26, 1.36, -0.28, 1.35, 0); add(GEO.cyl, 0.7, 0.06, 0.7, 0, 0.03, 0);
  bodyGeo = new THREE.BufferGeometry(); bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bodyGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return bodyGeo;
}
const LINES = [['ATTENTION SHOPPERS', 'WE CLOSED IN 1997. PLEASE LEAVE'], ['ATTENTION SHOPPERS', 'THE MANNEQUINS ARE NOT FOR SALE'], ['ATTENTION SHOPPERS', 'WHOEVER IS IN THE FOUNTAIN: GET OUT'], ['ATTENTION SHOPPERS', 'YOUR MOM IS AT THE FRONT DESK']];

export class Mall {
  constructor(game) { this.game = game; this.list = []; this.steps = null; this.special = null; this.next = 0; this.n = 0; this.signs = []; this.cull(); }
  clear() { for (const d of [...this.list]) this.drop(d); if (this.steps) { this.game.scene.remove(this.steps); this.steps.dispose(); this.steps = null; } if (this.special) { this.game.scene.remove(this.special.g); this.special = null; } this.live = false; }
  drop(d) { this.game.scene.remove(d.m); let i = this.list.indexOf(d); if (i >= 0) this.list.splice(i, 1); i = fighters.indexOf(d); if (i >= 0) fighters.splice(i, 1); }
  reset() { this.clear(); for (const p of panes) if (!p.col) this.mend(p); }
  build() {
    this.live = true; this.signs = []; const root = this.game.scene.children.find((o) => o.name === 'map:deadmall'); if (root) for (const o of root.children) if (o.isSprite) this.signs.push(o); this.next = this.game.now + 22; const mat = this.mat || (this.mat = toonMap({ color: 0xf6e3d0 }));
    if (!['race', 'rings', 'targets', 'combo', 'tutorial', 'explore'].includes(this.game.settings.mode)) stands.forEach((s) => {
      const m = new THREE.Mesh(dummyGeo(), mat); m.userData.keep = true; m.position.set(s.x, s.y, s.z); m.rotation.y = s.ry; this.game.scene.add(m);
      const d = { isCore: true, isProp: true, team: 78, damage: 0, ringOuts: 0, radius: 0.35, height: 1.9, weight: 3, health: 14, maxHealth: 14, pos: m.position, vel: V(), m, home: s, wait: 0 }; d.feet = () => d.pos; d.center = (q) => q.copy(d.pos).setY(d.pos.y + 1); d.knockback = () => {}; makeHittable(d); this.list.push(d);
    });
    if (stairs.length) { this.steps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.1, 0.16), new THREE.MeshBasicMaterial({ color: 0xffc524 }), stairs.length * 16); this.steps.frustumCulled = false; this.steps.userData.keep = true; this.game.scene.add(this.steps); }
  }
  smash(p, by) { const g = this.game; P.removeCollider(p.col); p.col = null; p.m.visible = false; p.back = g.now + 25; play('ice', p.p, 1); const c = p.p.clone(); for (let i = 0; i < 3; i++) g.juice.burst(c.clone().add(V(p.half.x * (Math.random() * 1.6 - 0.8), p.half.y * (Math.random() * 1.6 - 0.8), p.half.z * (Math.random() * 1.6 - 0.8))), 0xbff4ff, 14, 7, { size: 0.16, life: 0.8, colors: [0xffffff, 0x9fe8ff, 0x39e6ff] }); if (by === g.player) { impact(c, 0x9fe8ff, 'SMASH!', 1.1); g.outfits.style(1); } }
  mend(p) { p.m.visible = true; p.col = P.addBox(p.p.clone().sub(p.half), p.p.clone().add(p.half), {}); }
  tickGlass(dt, now) {
    for (const p of panes) {
      const hit = (at, v, r, min) => { const o = p.axis, q = o === 'x' ? 'z' : 'x', s = Math.abs(v[o]); return s > min && Math.abs(at[q] - p.p[q]) < p.half[q] + r * 0.5 && Math.abs(at.y - p.p.y) < p.half.y + r && Math.abs(at[o] - p.p[o]) < r + s * dt * 1.6 + 0.15 && (p.p[o] - at[o]) * v[o] > -0.2; };
      if (!p.col) { if (now > p.back && fighters.every((f) => !f.feet || f.feet().distanceToSquared(p.p) > 25)) this.mend(p); continue; }
      let by = null; for (const f of fighters) if (f.vel && f.feet && !f.isCore && f.active !== false && f.feet().distanceToSquared(p.p) < 60 && hit(_v.copy(f.feet()).setY(f.feet().y + 0.9), f.vel, 0.65, 7)) { by = f; break; }
      if (!by) for (const s of shots) if (s.vel && s.pos.distanceToSquared(p.p) < 90 && hit(s.pos, s.vel, s.radius || s.cfg?.radius || 0.15, 5)) { by = s.owner || s.source || s; break; } if (by) this.smash(p, by);
    }
  }
  tickSteps(now) { if (!this.steps) return; let k = 0; for (const s of stairs) for (let i = 0; i < 16; i++) { const t = (((i / 16 + now * 3.4 * s.dir / s.len) % 1) + 1) % 1; _v.lerpVectors(s.from, s.to, t); _m.makeScale(s.w, 1, 1).setPosition(_v.x, _v.y + 0.03, _v.z); this.steps.setMatrixAt(k++, s.from.distanceToSquared(this.game.player.pos) < 4000 ? _m : HIDE); } this.steps.instanceMatrix.needsUpdate = true; }
  /** They walk when nobody is looking. Look at them and they stop dead. */
  tickCreeps(dt, now) {
    const g = this.game, pl = g.player, eye = g.camera.getWorldPosition(V()), look = g.camera.getWorldDirection(V());
    for (const d of [...this.list]) {
      if (d.health <= 0) { const at = d.pos.clone().setY(d.pos.y + 1); g.juice.burst(at, 0xf6e3d0, 34, 8, { size: 0.24, life: 1, colors: [0xf6e3d0, 0xffffff, 0xee1068] }); play('pins', at, 0.8); impact(at.clone().setY(at.y + 1), 0xf6e3d0, 'MARKED DOWN!', 1.2); for (let i = 0; i < 6; i++) g.rings.add(at, V(Math.cos(i) * 4, 7, Math.sin(i) * 4)); this.drop(d); continue; }
      const to = pl.pos.clone().sub(d.pos), dist = Math.hypot(to.x, to.z), dir = d.pos.clone().setY(d.pos.y + 1.2).sub(eye).normalize(), seen = dir.dot(look) > 0.45; if (dist > 26 || Math.abs(to.y) > 2 || now < d.wait || pl.health <= 0) continue; if (seen) { d.wait = now + 0.25; continue; }
      if (dist < 1.35) { d.wait = now + 9; pl.hit({ damage: 4, base: 5, growth: 3, dir: to.setY(1).normalize(), point: pl.center(V()), source: d, melee: true, time: now }); impact(pl.center(V()).setY(pl.pos.y + 2.1), 0xee1068, 'BOO!', 1.5); play('groan', d.pos, 1); play('punch', d.pos, 0.8); d.pos.set(d.home.x, d.home.y, d.home.z); d.m.rotation.y = d.home.ry; continue; }
      to.y = 0; to.normalize(); d.m.rotation.y = Math.atan2(-to.x, -to.z); const step = Math.min(3.1 * dt, dist - 1.2), solid = (c) => c.active !== false && !c.tags.projectile && !c.tags.body && !c.dynamic; if (P.raycast(d.pos.clone().setY(d.pos.y + 0.8), to, 0.7, solid, 0.15)) { to.set(-to.z * d.side || -to.z, 0, to.x * d.side || to.x); if (P.raycast(d.pos.clone().setY(d.pos.y + 0.8), to, 0.7, solid, 0.15)) { d.side = -(d.side || 1); continue; } }
      if (step > 0 && P.raycast(d.pos.clone().addScaledVector(to, 0.4).setY(d.pos.y + 0.6), V(0, -1, 0), 1.2, solid, 0.1)) d.pos.addScaledVector(to, step); if (now > (this.tapT || 0) && dist < 9) { this.tapT = now + 0.45; play('thunk', d.pos, 0.16); }
    }
  }
  tannoy(now) {
    const g = this.game; if (this.special) { this.special.g.rotation.y = now * 3; if (now > this.special.t) { g.scene.remove(this.special.g); this.special = null; } } if (now < this.next || !shops.length) return; this.next = now + 38 + Math.random() * 14; if (g.modes.phase === 'done') return;
    if (this.n++ % 2) { const l = LINES[Math.floor(this.n / 2) % LINES.length]; g.modes.say(l[0], '#39e6ff', 2.6, l[1]); play('catch', null, 0.5); return; }
    const s = shops[Math.floor(Math.random() * shops.length)]; g.modes.say('BLUE LIGHT SPECIAL', '#39a0ff', 2.8, 'FREE BOX AT ' + s.name); play('overdrive', null, 0.6); if (g.loot.on) g.loot.drop(s.p.clone().setY(s.p.y + 1.2), 2).safe = true;
    const o = new THREE.Group(); o.position.copy(s.p); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.6, 13, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0x39a0ff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })); b.position.y = 6.5; o.add(b); o.userData.keep = true; g.scene.add(o); this.special = { g: o, t: now + 16 };
  }
  /** Only while drawing: skip small things that are miles off, or in a shop you can't see into. */
  cull() {
    const g = this.game, sc = g.scene, hid = []; const before = (r, sce, cam) => {
      if (!this.live) return; _v.setFromMatrixPosition(cam.matrixWorld); const cx = _v.x, cy = _v.y, cz = _v.z, m = g.modes, down = cy < 7, test = (o, far) => { if (!o || !o.visible) return; const p = o.position, d = Math.hypot(p.x - cx, p.y - cy, p.z - cz), low = p.y < 6.6, room = low && Math.abs(p.x) > 27.5 && Math.abs(p.z) < 31; if (d > far || (d > 7 && low !== down && Math.abs(p.x) > 16) || (room && d > 13 && (Math.abs(cz - p.z) > 17 || cx * p.x > 27 * 27.5 && Math.abs(cz - p.z) > 11))) { o.visible = false; hid.push(o); } };
      for (const l of [m.gunPickups, m.swordPickups, m.healingPickups]) if (l) for (const p of l) test(p.obj, 36); for (const p of g.shields.picks) test(p.g, 34); for (const b of g.skate.boards) test(b.g, 34); for (const v of g.extras.vend) test(v.g, 45); for (const s of this.signs) test(s, 42);
    };
    sc.onBeforeRender = before; sc.onAfterRender = () => { for (const o of hid) o.visible = true; hid.length = 0; };
  }
  tick(dt, now) { const g = this.game; if (g.inLobby || !panes.length) { if (this.live) this.clear(); return; } if (dt <= 0) return; if (!this.live) this.build(); this.tickGlass(dt, now); this.tickSteps(now); this.tickCreeps(g.worldDt ?? dt, now); this.tannoy(now); }
}
