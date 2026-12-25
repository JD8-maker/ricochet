// GRAVEYARD SHIFT. League night at the alley went wrong: something grew in the shoes. Endless waves of fungus-riddled
// bowlers, in their league shirts, on any map.
//   SHAMBLER  slow, grabby, there are always more
//   SPRINTER  fast, leaps the last few metres
//   LISTENER  blind. Its fan-shaped ears hear guns, sprinting and hits. Walk past it, or throw something and it chases the noise
//   PUFFBALL  fat, lobs spore balls (catch them, throw them back) and bursts into a spore cloud
//   HEADPIN   every 5th wave: a giant in pin armour. Armour takes 70% off everything until you crack it with an explosion, a
//             bowling ball, fire, or its own spore ball
// The whole horde is seven instanced meshes, however many there are.
import * as THREE from '../vendor/three.module.min.js?v=12252342';
import * as P from './physics.js?v=12252342';
import { GRAVITY, ENV, homingTargets, ballistic, trampolineLaunch } from './world.js?v=12252342';
import { toonMap, outlineMat, textSprite, setSpriteText } from './gfx.js?v=12252342';
import { makeHittable, fighters } from './combat.js?v=12252342';
import { spawn, SPORE, SHAPES, hooks } from './projectiles.js?v=12252342';
import { impact } from './fx.js?v=12252342';
import { play } from './sfx.js?v=12252342';

const V = (x, y, z) => new THREE.Vector3(x, y, z), MAX = 16, DOWN = V(0, -1, 0);
const _p = V(0, 0, 0), _d = V(0, 0, 0), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = V(1, 1, 1), _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _b = new THREE.Matrix4(), _c = new THREE.Color();
const solid = (c) => !c.tags.projectile && !c.tags.body;

export const KINDS = {
  shambler: { name: 'SHAMBLER', hp: 34, speed: 3.1, hit: 6, reach: 1.7, wind: 0.5, scale: 1, pts: 10 },
  sprinter: { name: 'SPRINTER', hp: 22, speed: 7.4, hit: 5, reach: 1.7, wind: 0.28, scale: 0.94, pts: 15, leap: true },
  listener: { name: 'LISTENER', hp: 52, speed: 8.6, hit: 13, reach: 1.9, wind: 0.32, scale: 1.05, pts: 30, blind: true },
  puffball: { name: 'PUFFBALL', hp: 80, speed: 2.4, hit: 9, reach: 2, wind: 0.6, scale: 1.15, pts: 30, spit: true, wide: 0.55 },
  headpin:  { name: 'HEADPIN', hp: 620, speed: 4.4, hit: 16, reach: 3.6, wind: 0.7, scale: 2.4, pts: 250, boss: true, spit: true, wide: 0.5, armor: true },
};
/** Who turns up on wave n (1, 2, 3...). Pure, so the tests can check it. */
export function waveList(n) {
  const out = [], total = Math.min(44, 4 + Math.round(n * 2.6)); if (n % 5 === 0) out.push('headpin');
  for (let i = 0; i < total; i++) { const r = (Math.sin(n * 91.7 + i * 37.3) * 43758.5453 % 1 + 1) % 1; out.push(n >= 3 && r < 0.12 + n * 0.006 ? 'listener' : n >= 2 && r < 0.42 + n * 0.012 ? 'sprinter' : n >= 4 && r > 0.88 - n * 0.004 ? 'puffball' : 'shambler'); }
  return out;
}

// ---------------------------------------------------------------- bodies: [mesh, bone, colour, sx,sy,sz, x,y,z, rx,rz]
// meshes: 0 capsule, 1 ball, 2 shelf (flat fungus), 3 glow ball (no shading), 4 pin. bones: 0 body 1 head 2/3 arms 4/5 legs
const SKIN = 'skin', SHIRT = 'shirt', TRIM = 'trim', PANTS = 'pants', CAP = 'cap';
const human = [
  [0, 0, SHIRT, 0.5, 0.33, 0.36, 0, 1.1, 0], [0, 0, PANTS, 0.4, 0.16, 0.32, 0, 0.8, 0], [2, 0, TRIM, 0.53, 0.1, 0.4, 0, 1.18, 0],
  [1, 1, SKIN, 0.36, 0.4, 0.38, 0, 0.14, 0], [0, 2, SHIRT, 0.17, 0.12, 0.17, 0, -0.1, 0], [0, 2, SKIN, 0.12, 0.26, 0.12, 0, -0.36, 0], [0, 3, SHIRT, 0.17, 0.12, 0.17, 0, -0.1, 0], [0, 3, SKIN, 0.12, 0.26, 0.12, 0, -0.36, 0],
  [1, 2, SKIN, 0.17, 0.2, 0.13, 0, -0.64, 0], [1, 3, SKIN, 0.17, 0.2, 0.13, 0, -0.64, 0],
  [0, 4, PANTS, 0.18, 0.32, 0.18, 0, -0.34, 0], [0, 5, PANTS, 0.18, 0.32, 0.18, 0, -0.34, 0], [1, 4, TRIM, 0.2, 0.14, 0.34, 0, -0.7, -0.06], [1, 5, TRIM, 0.2, 0.14, 0.34, 0, -0.7, -0.06],
];
const jaw = [[1, 1, 0x1a0512, 0.17, 0.13, 0.1, 0, 0.02, -0.17]];
const eyes = [[3, 1, 0xffe14d, 0.08, 0.06, 0.05, -0.08, 0.18, -0.17], [3, 1, 0xffe14d, 0.05, 0.05, 0.05, 0.08, 0.17, -0.17]];
const shelves = [[2, 1, CAP, 0.4, 0.07, 0.34, 0.08, 0.33, 0.02, 0.2, -0.3], [2, 1, CAP, 0.3, 0.06, 0.28, -0.13, 0.29, 0.06, -0.1, 0.5], [2, 0, CAP, 0.36, 0.07, 0.3, 0.2, 1.36, 0.1, 0.3, -0.7]];
const PARTS = {
  shambler: [...human, ...jaw, ...eyes, ...shelves],
  sprinter: [...human, ...jaw, ...eyes, [2, 1, CAP, 0.26, 0.28, 0.07, 0, 0.38, 0.06, -0.5], [2, 1, CAP, 0.2, 0.22, 0.06, 0.1, 0.34, 0.14, -0.9]],
  // no eyes: just two big pleated ears where the face should be
  listener: [...human, [1, 1, 0x1a0512, 0.2, 0.2, 0.12, 0, 0.04, -0.16], ...[-1, 1].flatMap((s) => [0, 1, 2].map((i) => [2, 1, i % 2 ? 0xffa0c8 : CAP, 0.62 - i * 0.14, 0.05, 0.56 - i * 0.12, s * (0.2 + i * 0.02), 0.24 + i * 0.03, -0.1 - i * 0.05, 0.3, s * (1.05 - i * 0.12)])), [3, 1, 0xff4dd2, 0.09, 0.09, 0.07, 0, 0.26, -0.2]],
  puffball: [...human, ...jaw, ...eyes, [1, 0, SKIN, 1.05, 0.95, 1.0, 0, 1.02, -0.06], [1, 0, CAP, 0.5, 0.46, 0.44, 0.38, 1.38, 0.2], [1, 0, CAP, 0.42, 0.4, 0.4, -0.42, 1.3, 0.1], [1, 0, CAP, 0.36, 0.34, 0.34, 0.1, 1.5, 0.3], [3, 0, 0xc8ff5a, 0.2, 0.2, 0.16, 0.26, 1.08, -0.46], [3, 0, 0xc8ff5a, 0.15, 0.15, 0.13, -0.22, 0.92, -0.48], [3, 0, 0xc8ff5a, 0.12, 0.12, 0.1, 0.02, 1.28, -0.46]],
  headpin: [...human, ...jaw, ...eyes, ...shelves],
};
const ARMOR = [[4, 0, 0xffffff, 1.7, 1.25, 1.7, 0, 1.12, -0.24], [4, 0, 0xffffff, 1.5, 1.1, 1.5, 0.1, 1.16, 0.28], [4, 2, 0xffffff, 0.9, 0.7, 0.9, 0, -0.3, -0.05, Math.PI], [4, 3, 0xffffff, 0.9, 0.7, 0.9, 0, -0.3, -0.05, Math.PI], [4, 1, 0xffffff, 1.15, 0.62, 1.15, 0, 0.44, 0.02]];
const SHIRTS = [[0xee1068, 0xffc524], [0x5b50ff, 0xffffff], [0x19b8a6, 0xff8a1a], [0xffa21a, 0x5b2bd6], [0x9b3bd6, 0x5bff7a], [0x2a7dff, 0xee1068]];
const local = (q) => new THREE.Matrix4().compose(V(q[6], q[7], q[8]), new THREE.Quaternion().setFromEuler(new THREE.Euler(q[9] || 0, 0, q[10] || 0)), V(q[3], q[4], q[5]));
for (const list of [...Object.values(PARTS), ARMOR]) for (const q of list) q.m = local(q);

export class Horde {
  constructor(game, scene, modes) {
    this.game = game; this.scene = scene; this.modes = modes; this.list = []; this.active = false; this.drops = []; this.corpses = [];
    const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.setColorAt(0, _c.set(0xffffff)); m.frustumCulled = false; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
    const lit = toonMap({ color: 0xffffff }), out = outlineMat.clone(); out.vertexShader = out.vertexShader.replace('modelMatrix * vec4(position, 1.0)', 'modelMatrix * instanceMatrix * vec4(position, 1.0)').replace('mat3(modelMatrix)', 'mat3(modelMatrix * instanceMatrix)'); out.side = THREE.BackSide;
    const cap = new THREE.CapsuleGeometry(0.5, 1, 3, 9), sph = new THREE.SphereGeometry(0.5, 12, 9), disc = new THREE.CylinderGeometry(0.5, 0.36, 1, 12), n = MAX * 14;
    this.ims = [inst(cap, lit, n), inst(sph, lit, n), inst(disc, lit, n), inst(sph, new THREE.MeshBasicMaterial({ toneMapped: false }), MAX * 5), inst(SHAPES.pin, lit, 10)]; this.outs = [inst(cap, out, n), inst(sph, out, n)];
    this.pool = Array.from({ length: MAX }, (_, i) => this.make(i));
    this.bar = textSprite('HEADPIN', '#ffffff', 0.7); this.bar.visible = false; scene.add(this.bar);
    hooks.noise = (at, r) => this.hear(at, r); const pe = (c, R) => { this.hear(c, 45); for (const z of this.list) if (z.K.armor && !z.cracked && z.root.position.distanceTo(c) < R + 3) this.crack(z); }; hooks.explode.push(pe);
  }
  make(i) {
    const root = { position: V(0, -900, 0), rotation: { y: 0 }, visible: false, scale: null };
    const z = { i, root, vel: V(0, 0, 0), team: 66, mode: 4, char: null, active: false, dead: true, damage: 0, ringOuts: 0, health: 0, maxHealth: 1, radius: 0.36, height: 1.75, weight: 1, zombie: true, grounded: false,
      feet: () => root.position, center: (o) => o.copy(root.position).setY(root.position.y + z.height * 0.55), get pos() { return root.position; },
      knockback: (dv, s = 0) => { if (z.K.boss) { z.vel.addScaledVector(dv, 0.12); return; } z.vel.add(dv); z.stunT = Math.max(z.stunT || 0, this.game.now + Math.min(0.7, s)); },
      guard: (h) => { if (!z.K?.armor || z.cracked) return 1; if (h.kind === 'fire' || h.source === null) { this.crack(z); return 1; } return 0.3; },
      onHit: (h) => { z.flash = this.game.now + 0.08; if (h.source) z.alert = this.game.now + 6; if (h.kind === 'fire') { z.burn = (z.burn || 0) + 1; if (z.K?.armor && z.burn > 5 && !z.cracked) this.crack(z); } },
      deafen: (now) => { if (z.K.blind) { z.stunT = now + 3; impact(z.center(V(0, 0, 0)).setY(z.pos.y + 2.2), 0xff4dd2, 'DEAFENED!', 1.1); } } };
    makeHittable(z); fighters.splice(fighters.indexOf(z), 1);
    z.homing = { kind: 'opponent', ref: z, range: 30, bounceUp: 10, arriveRadius: 0.7, owner: z, persist: true, get dead() { return !z.active; }, point: (o) => z.center(o) }; homingTargets.push(z.homing);
    return z;
  }

  // ---------------------------------------------------------------- the shift
  start() {
    this.stop(); this.active = true; this.wave = 0; this.queue = []; this.kills = 0; this.score = 0; this.breakUntil = 0; this.nextSpawn = 0; this.doubleT = 0; this.icedT = 0;
    this.best = Number(localStorage.getItem('ricochet.best.zombies.' + this.modes.map)) || 0;
  }
  stop() { for (const z of this.list) this.park(z); this.list = []; this.corpses = []; this.active = false; for (const d of this.drops) this.scene.remove(d.obj); this.drops = []; this.game.player.dealMul = 1; this.bar.visible = false; for (const m of [...this.ims, ...this.outs]) { m.visible = false; m.count = 0; } }
  park(z) { z.active = false; z.dead = true; z.root.visible = false; z.root.position.set(0, -900, 0); const i = fighters.indexOf(z); if (i >= 0) fighters.splice(i, 1); }
  nextWave(now) {
    this.wave++; this.queue = waveList(this.wave); this.nextSpawn = now + 1.4; const boss = this.wave % 5 === 0, g = this.game;
    this.modes.say(boss ? 'THE HEADPIN' : 'WAVE ' + this.wave, boss ? '#ff4d4d' : '#b6ff4d', 1.8, boss ? 'CRACK ITS ARMOUR: BLOW IT UP, BOWL IT, BURN IT' : this.wave === 1 ? 'LEAGUE NIGHT GOT WEIRD' : this.wave === 3 ? 'LISTENERS CAN\'T SEE. THEY CAN HEAR.' : this.queue.length + ' COMING');
    g.screens.play(boss ? 'boss' : 'wave', { pri: 3, text: boss ? 'HEADPIN!!' : 'WAVE ' + this.wave }); play('groan', null, 1);
  }
  spot(far) {
    const c = this.game.player.pos;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.283, r = far * (0.55 + Math.random() * 0.6), p = V(c.x + Math.cos(a) * r, c.y + 3 + (i > 12 ? 7 : 0), c.z + Math.sin(a) * r), h = P.raycast(p, DOWN, 16, solid, 0.3);
      if (!h || h.col.tags.lava || h.col.tags.trampoline || h.point.y < ENV.killY + 3) continue; if (!P.overlapSphere(V(p.x, h.point.y + 1, p.z), 0.4, solid)) return V(p.x, h.point.y + 0.05, p.z);
    }
    return null;
  }
  add(kind, now, at = null) {
    const z = this.pool.find((q) => !q.active && !this.corpses.includes(q)); if (!z) return null; const p = at || this.spot(kind === 'headpin' ? 18 : 15); if (!p) return null;
    const K = z.K = KINDS[kind], w = this.wave || 1; z.kind = kind; z.maxHealth = z.health = Math.round(K.hp * (1 + (w - 1) * (K.boss ? 0.1 : 0.055))); z.root.position.copy(p); z.vel.set(0, 0, 0); z.radius = K.wide || 0.36; z.height = 1.75 * K.scale; if (K.boss) z.radius = 1; z.weight = K.boss ? 6 : kind === 'puffball' ? 1.8 : 1;
    Object.assign(z, { active: true, dead: false, tough: !!K.boss, isBoss: false, stunT: now + 0.9, rise: now, windup: 0, nextHit: now + 1.5, nextSpit: now + 3 + Math.random() * 3, alert: 0, ear: null, stuckT: now + 4, stuckP: p.clone(), cracked: false, burn: 0, comboUntil: 0, dealMul: 1, chill: 0, seed: Math.random() * 99, look: SHIRTS[Math.floor(Math.random() * SHIRTS.length)], capHue: [0.92, 0.07, 0.5, 0.14][Math.floor(Math.random() * 4)], phase: Math.random() * 6, last: null });
    z.root.visible = true; z.root.scale = { setScalar: (s) => { z.tiny = s; } }; z.tiny = 1; z.speed = K.speed * (0.88 + Math.random() * 0.24) * (1 + Math.min(0.35, w * 0.015)) * ({ easy: 0.82, hard: 1, brutal: 1.15 }[this.level] || 1);
    fighters.push(z); this.list.push(z); impact(p.clone().setY(p.y + 0.2), 0x7a5a3a, null, 0.8); if (Math.random() < 0.5) play(K.blind ? 'click' : 'groan', p, 0.8); return z;
  }
  crack(z) { if (z.cracked) return; z.cracked = true; z.stunT = this.game.now + 2.4; const c = z.center(V(0, 0, 0)); impact(c, 0xffffff, 'ARMOUR CRACKED!', 2.2); play('pins', c, 1); this.game.juice.burst(c, 0xffffff, 40, 12, { size: 0.2, life: 0.9, colors: [0xffffff, 0xee1068] }); this.game.screens.play('strike', { pri: 4, text: 'CRACKED!' }); }
  hear(at, r) { if (!this.active) return; for (const z of this.list) if (z.K.blind && z.root.position.distanceTo(at) < r) { if (!z.ear) { play('click', z.root.position, 1); impact(V(z.pos.x, z.pos.y + 2.2, z.pos.z), 0xff4dd2, '!', 0.9); } z.ear = (z.ear || V(0, 0, 0)).copy(at); z.earT = this.game.now + 4.5; } }

  die(z, now) {
    const c = z.center(V(0, 0, 0)), g = this.game, K = z.K, by = z.lastHitBy === g.player || !z.lastHitBy; this.list.splice(this.list.indexOf(z), 1); const i = fighters.indexOf(z); if (i >= 0) fighters.splice(i, 1);
    z.active = false; z.dead = true; z.deadT = now; this.corpses.push(z); this.kills++; const pts = K.pts * (now < this.doubleT ? 2 : 1); this.score += pts;
    impact(c, 0xb6ff4d, K.boss ? 'HEADPIN DOWN!!' : '+' + pts, K.boss ? 3 : 0.9); play('pop', c, 0.8); g.juice.burst(c, 0xb6ff4d, K.boss ? 60 : 12, K.boss ? 14 : 6, { size: 0.1, life: 0.6, up: 2, colors: [0xb6ff4d, z.look[0], 0x7a2a5a] });
    if (by) { g.screens.ko(now); g.overdrive.register('trick'); }
    if (z.kind === 'puffball') { g.gadgets.zone('spore', z.pos.clone(), 2.8, 4.5, 66, null, now); g.gadgets.zones.at(-1).team = -5; impact(c, 0xb6ff4d, 'BURST!', 1.4); }
    if (K.boss) { for (let k = 0; k < 3; k++) this.drop(c.clone().add(V(Math.cos(k * 2.1) * 2, 0, Math.sin(k * 2.1) * 2)), now, ['heal', 'double', 'nuke'][k]); g.bulletTime(1.4); } else if (Math.random() < 0.13) this.drop(z.pos.clone(), now);
  }
  drop(at, now, id = null) {
    const h = P.raycast(at.clone().setY(at.y + 1), DOWN, 8, solid, 0.3); if (!h) return; id = id || ['heal', 'ammo', 'double', 'freeze', 'nuke', 'heal', 'ammo'][Math.floor(Math.random() * 7)];
    const [name, color] = { heal: ['+50 HP', '#5bff7a'], ammo: ['FULL AMMO', '#39e6ff'], double: ['DOUBLE EVERYTHING', '#ffc524'], freeze: ['DEEP FREEZE', '#bff4ff'], nuke: ['GUTTER THEM ALL', '#ff4d4d'] }[id], obj = new THREE.Group();
    const m = new THREE.Mesh(SHAPES.pin, toonMap({ color, emissive: color, emissiveIntensity: 0.55 })); m.scale.setScalar(1.1); obj.add(m); const l = textSprite(name, color, 0.26); l.position.y = 0.95; obj.add(l); obj.position.copy(h.point).setY(h.point.y + 0.9); this.scene.add(obj); this.drops.push({ id, obj, m, until: now + 18, name, color });
  }
  take(d, now) {
    const g = this.game, pl = g.player;
    if (d.id === 'heal') pl.health = Math.min(pl.maxHealth, pl.health + 50); else if (d.id === 'ammo') { for (const w of [g.weapons, g.leftWeapons]) for (const id in w.ammo) w.ammo[id] = Math.max(w.ammo[id], g.weaponTable[id].ammo); pl.boost = 100; }
    else if (d.id === 'double') { this.doubleT = now + 14; } else if (d.id === 'freeze') { for (const z of this.list) if (!z.K.boss) g.gadgets.freeze(z, 5, now); } else { for (const z of [...this.list]) z.hit({ damage: z.K.boss ? 60 : 999, base: 8, growth: 0, dir: V(0, 1, 0), point: z.center(V(0, 0, 0)), source: pl, time: now }); g.screens.play('strike', { pri: 5 }); }
    this.modes.say(d.name, d.color, 1.1); play('overdrive', null, 0.7);
  }

  // ---------------------------------------------------------------- one zombie's brain and legs
  think(z, dt, now, level) {
    const pos = z.root.position, K = z.K, pl = this.game.player, tp = pl.pos; let goal = tp, sees = true;
    if (K.blind) {
      const loud = Math.hypot(pl.vel.x, pl.vel.z) > 6.5 && pos.distanceTo(tp) < 17; if (loud || (pos.distanceTo(tp) < 2.2)) this.hear(tp, 24);
      sees = now < (z.earT || 0) || now < z.alert; if (now < z.alert && !(now < (z.earT || 0))) goal = tp; else if (sees) goal = z.ear; else { z.ear = null; if (!z.wander || now > z.wanderT) { z.wanderT = now + 3; const a = Math.random() * 6.28; z.wander = V(pos.x + Math.cos(a) * 7, pos.y, pos.z + Math.sin(a) * 7); if (Math.random() < 0.5) play('click', pos, 0.6); } goal = z.wander; }
    }
    _d.set(goal.x - pos.x, 0, goal.z - pos.z); const flat = _d.length(), up = goal.y - pos.y, pd = pos.distanceTo(tp); if (flat > 0.01) _d.divideScalar(flat);
    const yaw = Math.atan2(-_d.x, -_d.z); let dy = ((yaw - z.root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI; if (dy < -Math.PI) dy += Math.PI * 2; if (!z.windup) z.root.rotation.y += dy * Math.min(1, 6 * dt);
    // swing: wind up (you can see it), then it only lands if you're still there
    if (z.windup) {
      z.vel.x *= 1 - Math.min(1, 8 * dt); z.vel.z *= 1 - Math.min(1, 8 * dt); if (now < z.windup) return; z.windup = 0; z.swing = now; z.nextHit = now + (K.boss ? 1.6 : 0.95);
      const reach = K.reach + 0.5; if (pd < reach + 0.3 && Math.abs(tp.y - pos.y) < 1.9 * K.scale) {
        pl.hit({ melee: !K.boss, damage: K.hit * 0.5 * level * (now < (pl.t.zombieGrace || 0) ? 0.35 : 1), base: K.boss ? 12 : 1, growth: 2, knockbackScale: K.boss ? 1 : 0.35, dir: _d.clone(), point: pl.center(V(0, 0, 0)), source: z, time: now }); pl.t.zombieGrace = now + 0.35; play('punch', pos, 0.7);
      } else play('whoosh', pos, 0.4);
      if (K.boss) { impact(pos.clone().setY(pos.y + 0.3), 0xffc524, 'WHAM!', 2); play('slam', pos, 0.9); this.game.juice.ring(pos.clone().setY(pos.y + 0.1), V(0, 1, 0), 0xffc524, 9, 0.5); }
      return;
    }
    if (sees && pd < K.reach && Math.abs(tp.y - pos.y) < 1.7 * K.scale && now > z.nextHit) { z.windup = now + K.wind; if (Math.random() < 0.5) play(K.blind ? 'click' : 'groan', pos, 0.7); return; }
    // spore lob
    if (K.spit && now > z.nextSpit && pd > 5 && pd < 28) { z.nextSpit = now + (K.boss ? 2.4 : 5) + Math.random() * 2; const from = z.center(V(0, 0, 0)).add(V(0, 0.7 * K.scale, 0)).addScaledVector(_d, z.radius + 0.3), aim = pl.center(V(0, 0, 0)).addScaledVector(pl.vel, 0.4);
      for (let k = 0; k < (K.boss ? 3 : 1); k++) { const to = aim.clone().add(V((k - 1) * (K.boss ? 2.4 : 0), 0, 0)), T = Math.max(0.6, from.distanceTo(to) / SPORE.speed), v = to.sub(from).divideScalar(T); v.y += 0.5 * SPORE.gravity * T; spawn(SPORE, from.clone(), v, 66, z, now); } play('pop', from, 0.7); z.swing = now; return; }
    // walk, and jump whatever you can't walk over
    const want = z.speed * (sees ? 1 : 0.3) * (K.blind && !sees ? 0.6 : 1) * (z.tiny < 1 ? 0.7 : 1), acc = (z.grounded ? 9 : 1.6) * dt; if (flat > (sees ? K.reach * 0.7 : 0.5)) { z.vel.x += (_d.x * want - z.vel.x) * Math.min(1, acc); z.vel.z += (_d.z * want - z.vel.z) * Math.min(1, acc); } else if (z.grounded) { z.vel.x *= 0.8; z.vel.z *= 0.8; }
    if (z.grounded && now > (z.hopT || 0) && sees) {
      const ahead = _p.copy(pos).addScaledVector(_d, 1.1 + want * 0.12).setY(pos.y + 0.7), gap = !P.raycast(ahead, DOWN, 3.4, solid, 0.35), wall = P.overlapSphere(ahead.setY(pos.y + 0.75), 0.25, solid);
      if ((K.leap && flat < 7.5 && flat > 3.4 && Math.abs(up) < 3 && Math.random() < 0.06) || (gap && flat < 22) || (wall && flat > 1.6) || (up > 1.6 && flat < 7 && up < 9)) {
        if (gap || up > 1.6) { const to = goal.clone().addScaledVector(_d, -0.8), v = ballistic(pos.clone(), to, Math.max(pos.y, goal.y) + 2.2); if (v.length() < 26) z.vel.copy(v); else z.vel.y = 9; } else { z.vel.set(_d.x * Math.max(want, 6), wall ? 9.5 : 6, _d.z * Math.max(want, 6)); if (K.leap) z.vel.addScaledVector(_d, 4); }
        z.grounded = false; z.hopT = now + 1.3;
      } else if (gap) { z.vel.x = z.vel.z = 0; }
    }
    // lost? sink back into the floor and come up somewhere useful
    if (now > z.stuckT) { const lost = pos.distanceTo(z.stuckP) < 1.2 && pd > K.reach + 1.5 && !(K.blind && !sees); if (lost || pd > 46) { const p = this.spot(13); if (p) { impact(pos.clone(), 0x7a5a3a, null, 0.8); pos.copy(p); z.vel.set(0, 0, 0); z.rise = now; z.stunT = now + 0.8; } } z.stuckP.copy(pos); z.stuckT = now + 3; }
  }
  move(z, dt, now) {
    const pos = z.root.position; z.vel.y -= GRAVITY * ENV.grav * dt; z.grounded = false; const steps = Math.max(1, Math.ceil(z.vel.length() * dt / 0.28)), hi = z.height - z.radius;
    for (let s = 0; s < steps; s++) { pos.addScaledVector(z.vel, dt / steps);
      for (const o of [z.radius, hi]) { _p.set(pos.x, pos.y + o, pos.z); const bx = _p.x, by = _p.y, bz = _p.z; let tr = null;
        P.resolveSphere(_p, z.radius, solid, (col, n) => { if (col.tags.trampoline) tr = col.tags.trampoline; if (col.tags.lava && n.y > 0.5 && now > (z.burnT || 0)) { z.burnT = now + 0.5; z.hit({ damage: 10, base: 12, growth: 0, dir: V(0, 1, 0), point: pos.clone(), time: now }); } const vn = z.vel.dot(n); if (vn < 0) z.vel.addScaledVector(n, -vn); if (n.y > 0.6) z.grounded = true; });
        pos.x += _p.x - bx; pos.y += _p.y - by; pos.z += _p.z - bz; if (tr && z.vel.y <= 0.5) trampolineLaunch(tr, z.vel, false, z.vel); } }
    if (z.grounded && now < (z.stunT || 0)) { z.vel.x *= 1 - Math.min(1, 5 * dt); z.vel.z *= 1 - Math.min(1, 5 * dt); }
    if (pos.y < ENV.killY) { z.health = 0; z.root.position.y = Math.max(pos.y, ENV.killY + 1); impact(z.pos.clone(), 0xffffff, 'GUTTER!', 1.2); }
  }

  tick(dt, now, live) {
    if (!this.active) return; const g = this.game, pl = g.player; pl.dealMul = now < this.doubleT ? 2 : g.party.huge ? 1.7 : g.gadgets.tiny.has(pl) ? 0.5 : 1;
    if (live) {
      if (!this.queue.length && !this.list.length) { if (!this.breakUntil) { this.breakUntil = now + (this.wave ? 5 : 0.5); if (this.wave) { this.score += this.wave * 25; pl.health = Math.min(pl.maxHealth, pl.health + 25); this.modes.say('SHIFT CLEAR', '#5bff7a', 1.6, `+25 HP · ${this.score} PTS`); play('overdrive', null, 0.6); } } else if (now > this.breakUntil) { this.breakUntil = 0; this.nextWave(now); } }
      const cap = Math.min(g.vr ? 11 : 14, 5 + this.wave); if (this.queue.length && this.list.length < cap && now > this.nextSpawn) { this.nextSpawn = now + Math.max(0.25, 0.9 - this.wave * 0.04); const k = this.queue[0]; if (this.add(k, now)) this.queue.shift(); }
    }
    const level = this.level === 'easy' ? 0.7 : this.level === 'brutal' ? 1.35 : 1;
    for (const z of [...this.list]) {
      if (z.health <= 0) { this.die(z, now); continue; }
      if (dt > 0) { if (now > (z.stunT || 0) && live) this.think(z, dt, now, level); this.move(z, dt, now); }
      for (const o of this.list) if (o.i > z.i) { const dx = z.pos.x - o.pos.x, dz = z.pos.z - o.pos.z, d = dx * dx + dz * dz, r = z.radius + o.radius; if (d < r * r && d > 1e-4 && Math.abs(z.pos.y - o.pos.y) < 1.5) { const s = Math.sqrt(d), k = (r - s) / s * 0.3; if (!z.K.boss) { z.pos.x += dx * k; z.pos.z += dz * k; } if (!o.K.boss) { o.pos.x -= dx * k; o.pos.z -= dz * k; } } }
      if (z.health <= 0) this.die(z, now);
    }
    this.corpses = this.corpses.filter((z) => { if (now - z.deadT < 0.9) return true; this.park(z); return false; });
    for (let i = this.drops.length - 1; i >= 0; i--) { const d = this.drops[i]; d.m.rotation.y += dt * 3; d.obj.visible = d.until - now > 4 || Math.sin(now * 18) > 0; if (d.obj.position.distanceTo(pl.center(_p)) < 1.7) this.take(d, now); else if (now < d.until) continue; this.scene.remove(d.obj); this.drops.splice(i, 1); }
    const b = this.list.find((z) => z.K.boss); this.bar.visible = !!b; if (b) { this.bar.position.copy(b.pos).setY(b.pos.y + b.height + 1.1); const s = (b.cracked ? 'HEADPIN ' : 'ARMOURED HEADPIN ') + Math.ceil(b.health / b.maxHealth * 20) * 5 + '%'; if (s !== this.barText) { this.barText = s; setSpriteText(this.bar, s, b.cracked ? '#ff6b6b' : '#ffffff', 0.7); } }
    this.draw(now);
  }

  draw(now) {
    const cnt = [0, 0, 0, 0, 0], bones = this.bones || (this.bones = Array.from({ length: 6 }, () => new THREE.Matrix4()));
    const each = (z, fallen) => {
      const K = z.K, sp = Math.hypot(z.vel.x, z.vel.z), t = now * (2.2 + sp * 1.15) + z.phase, run = Math.min(1, sp / 6), stun = now < z.stunT && !fallen, wind = z.windup ? 1 - Math.max(0, z.windup - now) / K.wind : 0, hit = Math.max(0, 1 - (now - (z.swing || -9)) / 0.28), rise = Math.min(1, (now - z.rise) / 0.8);
      const s = K.scale * z.tiny, boss = K.boss, leg = Math.sin(t) * Math.min(0.85, 0.12 + sp * 0.12), lurch = Math.sin(t * 0.5 + z.seed) * (K.blind ? 0.05 : 0.14) * (1 - run * 0.5), blindTwitch = K.blind ? Math.sin(now * 31 + z.seed) * 0.13 * (Math.sin(now * 2.3 + z.seed) > 0.2) : 0;
      _r.compose(_p.copy(z.pos).setY(z.pos.y - (1 - rise) * z.height + Math.abs(Math.sin(t)) * 0.05 * s - fallen * 0.0), _q.setFromEuler(_e.set(-(fallen * 1.5), z.root.rotation.y + (stun ? Math.sin(now * 26) * 0.06 : 0), 0, 'YXZ')), _s.set(s, s * (fallen > 0.6 ? 1 - (fallen - 0.6) * 1.6 : 1), s));
      const lean = -0.16 - run * 0.42 + wind * 0.35 - hit * 0.5, B = (i, x, y, zz, rx, ry, rz) => bones[i].compose(_p.set(x, y, zz), _q.setFromEuler(_e.set(rx, ry, rz, 'XYZ')), _s.set(1, 1, 1)).premultiply(i === 0 || i > 3 ? _r : bones[0]);
      B(0, 0, 0, 0, lean * 0.6, 0, lurch); B(1, 0, 1.52, -0.06, lean * -0.5 + blindTwitch, blindTwitch * 2, -lurch * 1.6 + 0.12);
      const reach = K.leap && run > 0.5 ? 0.6 + Math.sin(t) * 0.9 : 1.25 + Math.sin(t * 0.7) * 0.16; B(2, -0.33, 1.42, 0, reach + wind * 1.3 - hit * 0.9, 0, -0.12 - wind * 0.3); B(3, 0.33, 1.42, 0, (K.leap && run > 0.5 ? 0.6 - Math.sin(t) * 0.9 : reach * 0.82) + wind * 1.3 - hit * 0.9, 0, 0.16 + wind * 0.3); B(4, -0.14, 0.78, 0, leg, 0, 0); B(5, 0.14, 0.78, 0, -leg, 0, 0);
      const white = now < z.flash, hot = wind > 0.2;
      const put = (list) => { for (const q of list) {
        const k = q[0], n = cnt[k]; if (n >= this.ims[k].instanceMatrix.count) continue; _m.multiplyMatrices(bones[q[1]], q.m); this.ims[k].setMatrixAt(n, _m); if (k < 2) this.outs[k].setMatrixAt(n, _m); const c = q[2];
        if (white && k !== 3) _c.set(0xffffff); else if (c === SKIN) _c.setHSL(boss ? 0.8 : 0.25 + (z.seed % 7) * 0.02, 0.55, 0.5); else if (c === SHIRT) _c.set(z.look[0]); else if (c === TRIM) _c.set(z.look[1]); else if (c === PANTS) _c.set(0x3a3560); else if (c === CAP) _c.setHSL(z.capHue, 0.9, 0.6); else _c.set(k === 3 && hot ? 0xff2a2a : c);
        this.ims[k].setColorAt(n, _c); cnt[k]++; } };
      put(PARTS[z.kind]); if (K.armor && !z.cracked) put(ARMOR);
    };
    for (const z of this.list) each(z, 0); for (const z of this.corpses) each(z, Math.min(1, (now - z.deadT) / 0.8));
    this.ims.forEach((m, i) => { m.count = cnt[i]; m.visible = cnt[i] > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }); this.outs.forEach((m, i) => { m.count = cnt[i]; m.visible = cnt[i] > 0; m.instanceMatrix.needsUpdate = true; });
  }
  status() { const n = this.list.length + this.queue.length, pl = this.game.player; return `WAVE ${Math.max(1, this.wave)}   ${n} LEFT   ${this.score} PTS   YOU ${Math.ceil(pl.health)} HP${this.game.now < this.doubleT ? '   DOUBLE ' + Math.ceil(this.doubleT - this.game.now) : ''}`; }
}
