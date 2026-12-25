// CHAOS: the mutator wheel, time stop, finishers, wall splats, mimic boxes and the skatepark's S-P-A-R-E letters.
import * as THREE from '../vendor/three.module.min.js?v=12252308';
import * as P from './physics.js?v=12252308';
import { GEO, mesh, textSprite } from './gfx.js?v=12252308';
import { ENV, LIGHTS, makeBody } from './world.js?v=12252308';
import { fighters, hitHooks, makeHittable, stun, RULES } from './combat.js?v=12252308';
import { impact } from './fx.js?v=12252308';
import { play } from './sfx.js?v=12252308';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), STOP = 4.5, COOL = 28, HOT = [0xee1068, 0xffc524, 0x39e6ff, 0x5bff7a];
const alive = (f) => f.feet && f.health > 0 && f.active !== false && !f.arenaOut && !f.dead;
/** env = kept that way every frame. on/off = once. */
export const MUTATORS = [
  { id: 'moon', name: 'MOON SHOES', env: () => { ENV.grav = ENV.baseGrav * 0.5; }, off: () => { ENV.grav = ENV.baseGrav; } },
  { id: 'ice', name: 'WAXED LANES', env: () => { ENV.slick = true; }, off: () => { ENV.slick = false; } },
  { id: 'bounce', name: 'BOUNCY FLOOR', env: () => { ENV.bouncy = true; }, off: () => { ENV.bouncy = false; } },
  { id: 'nitro', name: 'ENDLESS BOOST', env: () => { ENV.turbo = true; }, off: () => { ENV.turbo = false; } },
  { id: 'kick', name: 'GUNS KICK LIKE MULES', env: () => { ENV.recoilMul = 2.5; }, off: () => { ENV.recoilMul = 1; } },
  { id: 'heads', name: 'BIG HEADS' },
  { id: 'glass', name: 'GLASS BONES', env: () => { RULES.dmg = 2; }, off: () => { RULES.dmg = 1; } },
  { id: 'boom', name: 'EVERYTHING EXPLODES', env: () => { RULES.kb = 1.7; }, off: () => { RULES.kb = 1; } },
  { id: 'dark', name: 'BLACKLIGHT' },
];
const NO = new Set(['race', 'rings', 'tutorial', 'targets', 'combo', 'explore']), LETTERS = [['S', -46.6, 7.6, -6], ['P', 0, 4.3, 0], ['A', 44, 6.8, -8], ['R', -11, 5, 20.2], ['E', 0, 6.8, -47.5]];

export class Chaos {
  constructor(game) {
    this.game = game; this.on = []; this.heads = []; this.splats = new Map(); this.kinds = new Map(); this.mimics = []; this.letters = []; this.fat = new Map(); this.queue = []; this.stopT = 0; this.readyAt = 0;
    hitHooks.push((f, h) => this.onHit(f, h));
  }
  has(id) { return this.on.some((m) => m.id === id); }
  get stopped() { return this.game.now < this.stopT; }
  reset() {
    for (const m of this.on) if (m.off) m.off(); this.on = []; this.skinny(); for (const m of [...this.mimics]) this.kill(m); for (const l of this.letters) this.game.scene.remove(l.s); this.letters = []; for (const b of this.heads) this.game.scene.remove(b.mesh); this.heads = []; this.splats.clear(); this.kinds.clear(); this.queue = [];
    this.stopT = 0; this.readyAt = (this.game.now || 0) + 10; this.told = false; this.spin = null; this.letT = 0; this.base = LIGHTS.hemi && { h: LIGHTS.hemi.intensity, hc: LIGHTS.hemi.color.getHex(), hg: LIGHTS.hemi.groundColor.getHex(), s: LIGHTS.sun.intensity, sc: LIGHTS.sun.color.getHex() };
  }
  start() { const s = this.game.settings; if (s.wheel !== false && !NO.has(s.mode)) this.spinWheel(5); if (this.game.modes.map === 'skatepark' && !NO.has(s.mode)) this.lay(); }
  light() {
    const b = this.base; if (!b) return; const H = LIGHTS.hemi, S = LIGHTS.sun, dark = this.has('dark'), st = this.stopped; H.color.setHex(st ? 0x7fb4ff : dark ? 0x7a3cff : b.hc); H.groundColor.setHex(dark ? 0x2a0a7a : b.hg); H.intensity = b.h * (dark ? 0.3 : st ? 0.7 : 1); S.color.setHex(dark ? 0x5a2bff : b.sc); S.intensity = b.s * (dark ? 0.12 : st ? 0.25 : 1);
  }
  // ---------------------------------------------------------------- the wheel
  spinWheel(wait = 0.3) { for (const m of this.on) if (m.off) m.off(); this.on = []; this.skinny(); this.light(); const l = [...MUTATORS].sort(() => Math.random() - 0.5); this.spin = { t: this.game.now + wait, n: 0, pick: l.slice(0, 2) }; }
  stopWheel() { for (const m of this.on) if (m.off) m.off(); this.on = []; this.spin = null; this.skinny(); this.light(); }
  tickWheel(now) {
    const s = this.spin; if (!s || now < s.t) return; const m = this.game.modes; if (s.n < 7) { m.say(MUTATORS[(s.n * 4 + 2) % MUTATORS.length].name, ['#ee1068', '#ffc524', '#39e6ff'][s.n % 3], 0.5, 'SPINNING THE WHEEL'); play('click', null, 0.7); s.n++; s.t = now + 0.13 + s.n * 0.045; return; }
    this.on = s.pick; this.spin = null; m.say(this.on.map((q) => q.name).join(' + '), '#5bff7a', 3, 'ALL MATCH LONG'); play('overdrive', null, 0.8); this.light();
  }
  /** BIG HEADS: everything a figure has above the neck, blown up. */
  fatten() { for (const f of fighters) { const g = f.fig; if (!g || this.fat.has(g) || f.isBoss) continue; const l = g.children.filter((m) => m.position.y > 1.22).map((m) => ({ m, p: m.position.clone(), s: m.scale.clone() })); this.fat.set(g, l); for (const q of l) { q.m.position.set(q.p.x * 1.75, 1.22 + (q.p.y - 1.22) * 1.75, q.p.z * 1.75); q.m.scale.copy(q.s).multiplyScalar(1.75); } } }
  skinny() { for (const l of this.fat.values()) for (const q of l) { q.m.position.copy(q.p); q.m.scale.copy(q.s); } this.fat.clear(); }

  // ---------------------------------------------------------------- hits
  onHit(f, h) {
    const g = this.game, pl = g.player, now = g.now; if (g.inLobby || !f.feet) return; const at = (h.point || f.feet()).clone();
    if (this.has('boom') && now > (this.boomT || 0)) { this.boomT = now + 0.12; g.juice.burst(at, 0xff6a1a, 16, 9, { size: 0.2, life: 0.5, colors: [0xff6a1a, 0xffc524, 0xffffff] }); g.juice.ring(at, UP, 0xffa53a, 2.4, 0.3); play('pop', at, 0.7); }
    if (h.source !== pl || f === pl || h.dot || f.isCore) return;
    if (f.health <= 0) { this.splats.delete(f); this.kinds.delete(f); if (h.kind === 'blade' && !f.isBoss) this.finish(f, at); return; }
    if (this.busy || h.trio) return; if (f.vel && !f.isBoss) { if (this.splats.has(f)) { this.splats.delete(f); this.queue.push({ f, damage: h.damage * 0.5, base: 6, word: 'SPLAT BONUS!' }); } else f.flung = now + 1; }
    const k = this.kinds.get(f) || {}; k[h.kind || (h.melee ? 'fist' : 'gun')] = now; this.kinds.set(f, k);
    if (now - (k.gun ?? -9) < 3 && now - (k.blade ?? -9) < 3 && now - (k.fist ?? -9) < 3) { this.kinds.delete(f); this.queue.push({ f, damage: 11, base: 17, word: 'TRIPLE THREAT!', big: true }); }
  }
  /** Killed with a sword. Their head is a bowling ball now. */
  finish(f, at) {
    const g = this.game, B = g.swords.current, flat = B === 'breaker' || B === 'hammer', c = f.char?.colors || {}, p = f.feet().clone(); g.bulletTime(0.7); g.hitStop(0.14); g.juice.burst(at, 0xffc524, 40, 10, { size: 0.2, life: 1, up: 4, colors: [c.body ?? 0xee1068, 0xffc524, 0xffffff, 0x39e6ff] }); play('slash', at, 1); play('pins', at, 0.8); g.outfits.style(15);
    const word = flat ? 'FLATTENED!' : B === 'daggers' ? 'SHAVED!' : B === 'flamebrand' ? 'WELL DONE!' : 'OFF WITH IT!'; impact(p.clone().setY(p.y + 2.4), 0xffffff, word, 1.8); if (g.screens) g.screens.play('strike', { pri: 3, text: word });
    if (flat) { const m = mesh(GEO.cyl, c.body ?? 0xee1068, { parent: g.scene }); m.scale.set(1.7, 0.07, 1.7); m.position.copy(p).setY(p.y + 0.06); this.heads.push({ mesh: m, flat: true, t: g.now }); }
    else { const b = makeBody(g.scene, 'ball', p.clone().setY(p.y + 1.7), 0.5, c.body ?? 0xee1068, { mass: 1.5, bounce: 0.55 }); for (const [x, y] of [[-0.12, 0.3], [0.12, 0.3], [0, 0.42]]) { const h = mesh(GEO.sphere, 0x05031a, { parent: b.mesh, outline: false }); h.scale.setScalar(0.16); h.position.set(x, y, -0.27); } const d = g.player.headFlat(V()); b.vel.set(d.x * 9, 9, d.z * 9); this.heads.push(b); b.t = g.now; }
    while (this.heads.length > 5) this.bin(this.heads.shift());
  }
  bin(b) { this.game.scene.remove(b.mesh); if (b.col) P.removeCollider(b.col); if (!b.flat) { const l = this.game.bodies, i = l.indexOf(b); if (i >= 0) l.splice(i, 1); } }
  tickSplats(now) {
    const g = this.game;
    for (const f of fighters) { if (!f.flung || now > f.flung || f === g.player || !f.vel || !alive(f)) continue; const sp = Math.hypot(f.vel.x, f.vel.z); if (sp < 9) continue; const d = V(f.vel.x / sp, 0, f.vel.z / sp), c = f.feet().clone().setY(f.feet().y + 0.9), w = P.overlapSphere(c.clone().addScaledVector(d, 0.55), 0.45, (k) => k.active !== false && !k.dynamic && !k.tags.projectile && !k.tags.body && !k.tags.trampoline); if (!w || Math.abs(w.n.y) > 0.4 || d.dot(w.n) > -0.5) continue;
      f.flung = 0; this.splats.set(f, { t: now + 1.2, p: f.pos.clone() }); stun(f, 1.3, now); f.health = Math.max(1, f.health - 6); impact(c.clone().addScaledVector(w.n, 0.6), 0xffc524, 'SPLAT!', 1.5); play('thunk', c, 1); g.juice.burst(c, 0xffc524, 20, 7, { size: 0.16, life: 0.5 }); g.juice.ring(c, w.n.clone(), 0xffffff, 2.4, 0.4); g.hitStop(0.07); }
    for (const [f, s] of this.splats) { if (now > s.t || !alive(f)) { this.splats.delete(f); continue; } f.pos.copy(s.p); f.vel.set(0, 0, 0); }
  }
  // ---------------------------------------------------------------- TIME STOP
  timeStop() {
    const g = this.game, now = g.now; if (now < this.readyAt || g.inLobby || g.player.arenaOut) { play('block', null, 0.4); return; } this.stopT = now + STOP; this.readyAt = now + STOP + COOL; this.told = false; play('slowin', null, 1); play('oomph', null, 0.7); g.modes.say('TIME OUT', '#7fb4ff', 1.6, 'LINE IT ALL UP'); this.light(); this.wasStop = true;
    for (const f of fighters) if (f !== g.player && f.team !== g.player.team) f.stunT = Math.max(f.stunT || 0, now + STOP + 0.35);
  }
  // ---------------------------------------------------------------- MIMICS
  /** A box that bites. Returns true if this one did. */
  bite(b, force = false) {
    if (!force && Math.random() > 0.13) return false; const g = this.game, pl = g.player, at = b.g.position.clone(), o = new THREE.Group(), add = (geo, c, x, y, z, px, py, pz, r = 0) => { const m = mesh(geo, c, { parent: o }); m.scale.set(x, y, z); m.position.set(px, py, pz); m.rotation.x = r; return m; };
    add(GEO.box, 0x8a2bd6, 1.1, 0.6, 1.1, 0, 0.3, 0); const lid = new THREE.Group(); lid.position.set(0, 0.62, 0.5); o.add(lid); const L = mesh(GEO.box, 0xffc524, { parent: lid }); L.scale.set(1.2, 0.3, 1.2); L.position.set(0, 0.15, -0.5); for (let i = 0; i < 5; i++) { add(GEO.cone, 0xffffff, 0.16, 0.24, 0.16, -0.42 + i * 0.21, 0.7, -0.5); const t = mesh(GEO.cone, 0xffffff, { parent: lid }); t.scale.set(0.16, 0.24, 0.16); t.rotation.x = Math.PI; t.position.set(-0.42 + i * 0.21, -0.08, -1.02); } for (const k of [-1, 1]) { const e = mesh(GEO.sphere, 0xffffff, { parent: lid, emissive: 0.4 }); e.scale.setScalar(0.26); e.position.set(k * 0.26, 0.38, -0.95); const q = mesh(GEO.sphere, 0x10061e, { parent: lid, outline: false }); q.scale.setScalar(0.13); q.position.set(k * 0.26, 0.38, -1.07); } add(GEO.box, 0xee1068, 0.4, 0.08, 0.8, 0, 0.62, -0.5, 0.2);
    o.userData.keep = true; g.scene.add(o); const m = { isCore: true, isMimic: true, team: 77, damage: 0, ringOuts: 0, radius: 0.65, height: 1.3, weight: 2, health: 45, maxHealth: 45, pos: at.clone().setY(at.y - 0.8), vel: V(), o, lid, tier: b.tier, nip: g.now + 1.1, t: g.now }; m.feet = () => m.pos; m.center = (q) => q.copy(m.pos).setY(m.pos.y + 0.6); m.knockback = (v) => { m.vel.addScaledVector(v, 0.6); }; makeHittable(m); this.mimics.push(m);
    impact(at.clone().setY(at.y + 1), 0xee1068, 'IT HAS TEETH!', 1.7); play('groan', at, 1); pl.vel.addScaledVector(pl.pos.clone().sub(at).setY(0).normalize(), 7); return true;
  }
  kill(m) { this.game.scene.remove(m.o); let i = this.mimics.indexOf(m); if (i >= 0) this.mimics.splice(i, 1); i = fighters.indexOf(m); if (i >= 0) fighters.splice(i, 1); }
  tickMimics(dt, now) {
    const g = this.game, pl = g.player;
    for (const m of [...this.mimics]) {
      if (m.health <= 0) { const at = m.pos.clone().setY(m.pos.y + 1); g.juice.burst(at, 0xffc524, 40, 10, { size: 0.2, life: 0.9, colors: HOT }); impact(at, 0xffc524, 'COUGH IT UP!', 1.6); play('pins', at, 1); const tier = Math.min(3, Math.max(2, m.tier + 1)); this.kill(m); g.loot.drop(at, tier).safe = true; continue; }
      if (m.pos.y < ENV.killY || now - m.t > 40) { this.kill(m); continue; } const to = pl.pos.clone().sub(m.pos), d = Math.hypot(to.x, to.z); m.vel.y -= 22 * dt; const h = P.overlapSphere(m.pos.clone().setY(m.pos.y + 0.45), 0.45, (c) => c.active !== false && !c.tags.projectile && !c.tags.body);
      if (h) { m.pos.addScaledVector(h.n, h.depth); const vn = m.vel.dot(h.n); if (vn < 0) m.vel.addScaledVector(h.n, -vn); if (h.n.y > 0.5 && now > m.t + 0.8) { m.vel.set(to.x / (d || 1) * 6, 6.5 + Math.min(5, Math.max(0, to.y)), to.z / (d || 1) * 6); play('thunk', m.pos, 0.3); } }
      m.pos.addScaledVector(m.vel, dt); m.o.position.copy(m.pos); m.o.rotation.y = Math.atan2(-to.x, -to.z); m.lid.rotation.x = 0.35 + Math.sin(now * 14) * 0.3;
      if (d < 1.6 && Math.abs(to.y) < 1.7 && now > m.nip && pl.health > 0) { m.nip = now + 1.3; pl.hit({ damage: 5, base: 5, growth: 3, dir: to.setY(1).normalize(), point: pl.center(V()), source: m, melee: true }); impact(pl.center(V()), 0xee1068, 'CHOMP!', 1.1); play('punch', m.pos, 0.9); }
    }
  }
  // ---------------------------------------------------------------- S P A R E
  lay() { LETTERS.forEach(([c, x, y, z], i) => { const s = textSprite(c, ['#ee1068', '#ffc524', '#39e6ff', '#5bff7a', '#ff7a1a'][i], 1.5); s.position.set(x, y, z); this.game.scene.add(s); this.letters.push({ c, s, y, got: false }); }); }
  tickLetters(now) {
    if (!this.letters.length) return; const g = this.game, c = g.player.center(V()); if (this.letT && now > this.letT) { this.letT = 0; for (const l of this.letters) { l.got = false; l.s.visible = true; } g.modes.say('TOO SLOW', '#ff5a5a', 1.5, 'THE LETTERS ARE BACK'); play('ringloss', null, 0.7); }
    for (const l of this.letters) { if (l.got) continue; l.s.position.y = l.y + Math.sin(now * 2 + l.s.position.x) * 0.15; if (l.s.position.distanceTo(c) > 2) continue; l.got = true; l.s.visible = false; if (!this.letT) this.letT = now + 120; const n = this.letters.filter((q) => q.got).length; play('perfect', null, 0.8); g.juice.burst(l.s.position.clone(), 0xffc524, 24, 7, { size: 0.18, life: 0.7, colors: HOT }); g.modes.say(this.letters.map((q) => (q.got ? q.c : '_')).join(' '), '#ffc524', 1.8, n < 5 ? `${Math.ceil(this.letT - now)} SECONDS LEFT` : 'LEGENDARY BOX!');
      if (n === 5) { this.letT = 0; for (const q of this.letters) this.game.scene.remove(q.s); this.letters = []; g.screens.play('win', { pri: 4, text: 'SPARE!' }); g.loot.drop(g.player.pos.clone().addScaledVector(g.player.headFlat(V()), 3).setY(g.player.pos.y + 1.2), 3).safe = true; break; } }
  }
  tick(frame, dt, wdt, now) {
    const g = this.game; if (g.inLobby) { if (this.on.length || this.letters.length || this.mimics.length || this.spin || this.stopT || this.heads.length) { this.reset(); this.light(); } return; } if (dt <= 0) return; this.tickWheel(now); for (const m of this.on) if (m.env) m.env(); if (this.has('heads')) this.fatten();
    frame.timeReady = now >= this.readyAt; if (frame.timeReady && !this.told) { this.told = true; if (!this.taught) { this.taught = true; g.modes.say('TIME STOP READY', '#7fb4ff', 2.4, g.vr ? 'LEFT GRIP + B' : '` (NEXT TO 1)'); } else impact(g.hands.left.worldPos(V()), 0x7fb4ff, 'TIME STOP READY', 0.5); } if (frame.timeBtn.pressed) this.timeStop();
    if (this.wasStop && !this.stopped) { this.wasStop = false; this.light(); play('oomph', null, 1); g.modes.say('TIME IN', '#ffc524', 0.9); }
    for (const q of this.queue.splice(0)) { if (!alive(q.f)) continue; const at = q.f.feet().clone().setY(q.f.feet().y + 1.1); this.busy = true; q.f.hit({ damage: q.damage, base: q.base, growth: 8, trio: true, dir: at.clone().sub(g.player.pos).setY(q.big ? 3 : 1).normalize(), point: at, source: g.player, time: now }); this.busy = false; impact(at.clone().setY(at.y + 1.2), 0xffc524, q.word, q.big ? 2 : 1.1); if (q.big) { g.juice.burst(at, 0xffc524, 44, 11, { size: 0.22, life: 0.9, colors: HOT }); g.juice.ring(at, UP, 0xee1068, 5, 0.5); g.bulletTime(0.6); play('oomph', at, 1); g.outfits.style(12); g.screens.play('strike', { pri: 3, text: q.word }); } }
    this.tickSplats(now); this.tickMimics(wdt, now); this.tickLetters(now); for (let i = this.heads.length - 1; i >= 0; i--) if (now - this.heads[i].t > (this.heads[i].flat ? 5 : 20)) this.bin(this.heads.splice(i, 1)[0]);
  }
}
