// EXTRAS: the web gun, vending machines, GUN LADDER and THE FLOOR IS LAVA.
import * as THREE from '../vendor/three.module.min.js?v=12270555';
import * as P from './physics.js?v=12270555';
import { GEO, mesh, textSprite } from './gfx.js?v=12270555';
import { fighters, stun } from './combat.js?v=12270555';
import { impact } from './fx.js?v=12270555';
import { play } from './sfx.js?v=12270555';
import { ballistic, pads, trampolines } from './world.js?v=12270555';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), HOT = [0xee1068, 0xffc524, 0x39e6ff, 0x5bff7a];
export const LADDER = ['rifle', 'shotgun', 'magnum', 'bouncer', 'sawblade', 'bowler', 'boomerang', 'bazooka', 'sniper', 'FISTS'];
const SODAS = [['speed', 'TURBO COLA', 0x39e6ff, 'YOU ARE SO FAST'], ['burp', 'BURP FIZZ', 0x5bff7a, 'BUUUUURP'], ['hic', 'HICCUP LIME', 0xffc524, 'HIC!'], ['milk', 'WARM MILK', 0xfff3d6, '+35 HP. GROSS'], ['huge', 'GROWTH GRAPE', 0x8a5bff, 'OH NO']];
const NO = new Set(['race', 'rings', 'tutorial', 'targets', 'combo', 'lava']);
const hostile = (f, pl) => f && f !== pl && f.team !== pl.team && f.feet && !f.dead && f.active !== false && !f.arenaOut && f.health > 0;

/** A vending machine, feet at 0. */
export function machine(i) {
  const o = new THREE.Group(), box = (c, x, yy, z, px, py, pz, em = 0) => { const m = mesh(GEO.box, c, { parent: o, emissive: em, outline: em === 0 }); m.scale.set(x, yy, z); m.position.set(px, py, pz); return m; };
      box(HOT[i % 4], 1.15, 2.1, 0.85, 0, 1.05, 0); box(0x12063e, 0.72, 1.3, 0.06, -0.14, 1.25, 0.43); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const m = mesh(GEO.cyl, SODAS[(r + c) % 5][2], { parent: o, emissive: 0.5, outline: false }); m.scale.set(0.15, 0.27, 0.15); m.position.set(-0.36 + c * 0.22, 0.85 + r * 0.4, 0.47); } box(0xfff3d6, 0.18, 0.5, 0.06, 0.4, 1.35, 0.43, 0.5); box(0x05031a, 0.7, 0.2, 0.06, -0.1, 0.35, 0.43);
      const l = textSprite('PUNCH ME', '#ffc524', 0.34); l.position.set(0, 2.45, 0); o.add(l);
  o.userData.label = l; return { o, l };
}
export class Extras {
  constructor(game) { this.game = game; this.vend = []; this.wraps = []; this.steps = []; this.lava = null; this.soda = null; this.need = false; this.webT = 0; this.rung = -1; }
  reset() {
    const s = this.game.scene; for (const v of this.vend) { s.remove(v.g); P.removeCollider(v.col); } for (const w of this.wraps) s.remove(w.m); for (const p of this.steps) { s.remove(p.m); P.removeCollider(p.col); } if (this.lava) s.remove(this.lava);
    this.vend = []; this.wraps = []; this.steps = []; this.lava = null; this.soda = null; this.need = true; this.webT = 0; this.rung = -1; this.level = -999;
  }
  // ---------------------------------------------------------------- WEB GUN
  web(h, w, dt, now) {
    const g = this.game, pl = g.player, o = w.muzzle.getWorldPosition(V());
    if (h.trigger.pressed && now > this.webT) {
      this.webT = now + 0.25; const d = w.dir(V()); let best = null, ba = 0.13;
      for (const f of fighters) { if (!hostile(f, pl) || f.isCore) continue; const to = f.feet().clone().setY(f.feet().y + (f.height || 1.6) * 0.55).sub(o), l = to.length(); if (l > 30 || l < 0.2) continue; const a = d.angleTo(to); if (a < ba && !P.raycast(o, to.clone().divideScalar(l), l - 0.6, (c) => c.active !== false && !c.tags.projectile && !c.tags.body && !c.dynamic, 0.3)) { ba = a; best = f; } }
      if (best) { this.webT = now + 0.9; this.wrap(best, now); return; }
      const hit = P.raycast(o, d, 60, (c) => c.active !== false && !c.tags.projectile && !c.tags.body, 0.4), at = hit ? hit.point.clone() : d.y > 0.25 ? o.clone().addScaledVector(d, 30) : null;   // nothing up there? it sticks to the sky, don't ask
      if (!at) { impact(o.clone().addScaledVector(d, 3), 0xffffff, 'MISS', 0.4); play('swish', o, 0.5); return; }
      w.hook = { web: true, col: hit ? hit.col : null, off: hit ? at.clone().sub(P.colliderCenter(hit.col, V())) : at, len: Math.max(3, at.distanceTo(pl.center(V()))) }; play('swish', o, 1); play('grab', at, 0.5); w.hand.pulse(0.7, 60);
    }
    const k = w.hook; if (!k) { w.rope.visible = false; return; }
    if (!h.trigger.held) { w.releaseHook(); if (!pl.grounded) { pl.vel.multiplyScalar(1.1).clampLength(0, 42); pl.vel.y += 2.5; pl.refill(); } return; }
    const to = k.col ? P.colliderCenter(k.col, V()).add(k.off) : k.off.clone(), r = to.clone().sub(pl.center(V())), d = r.length(); r.divideScalar(d || 1);
    k.len = Math.max(2.5, k.len - 4.5 * dt); if (d > k.len) { if (pl.state === 'ground' || pl.state === 'slide') { pl.state = 'air'; pl.t.grounded = -99; pl.jumped = true; } const want = Math.min(12, (d - k.len) * 9), v = pl.vel.dot(r); if (v < want) pl.vel.addScaledVector(r, want - v); }
    if (!pl.grounded) { const f = pl.headFlat(V()); pl.vel.addScaledVector(f, 13 * dt); } pl.vel.clampLength(0, 40);
    const p = w.rope.geometry.attributes.position; p.setXYZ(0, o.x, o.y, o.z); p.setXYZ(1, to.x, to.y, to.z); p.needsUpdate = true; w.rope.visible = true;
  }
  wrap(f, now) {
    const g = this.game, pl = g.player, at = f.feet().clone().setY(f.feet().y + 0.9); play('swish', at, 1); play('grab', at, 0.8); g.weapons.hand.pulse(0.9, 90);
    f.hit({ damage: 3, base: 0, growth: 0, knockbackScale: 0, dir: UP.clone(), point: at, source: pl, time: now }); if (f.isBoss || !f.vel) { impact(at, 0xffffff, 'TOO BIG', 0.8); return; }
    stun(f, 2, now); const to = pl.pos.clone().sub(f.feet()), d = to.length(); f.vel.copy(to.setY(0).normalize().multiplyScalar(Math.min(17, 4 + d * 0.8))).setY(5.5); impact(at.clone().setY(at.y + 1.2), 0xffffff, 'WEBBED!', 1.2);
    let w = this.wraps.find((q) => q.f === f); if (!w) { w = { f, m: mesh(GEO.sphere, 0xf4f4ff, { parent: g.scene, outline: false }) }; w.m.material = new THREE.MeshBasicMaterial({ color: 0xf4f4ff, wireframe: true }); w.m.userData.keep = true; this.wraps.push(w); } w.t = now + 2;
  }
  // ---------------------------------------------------------------- VENDING MACHINES
  place() {
    const g = this.game; this.need = false; if (NO.has(g.settings.mode)) return;
    const solid = (c) => c.active !== false && !c.tags.projectile && !c.tags.body;
    const room = (p, r) => { const d = V(Math.sin(r), 0, Math.cos(r)); return Math.min(...[0, -0.7].map((y) => P.raycast(V(p.x, p.y + y, p.z), d, 8, solid, 0.15)?.dist ?? 8)); }, face = (p) => [0, 1, 2, 3].map((k) => k * Math.PI / 2).sort((a, b) => room(p, b) - room(p, a))[0];   // front towards open space
    const pts = g.modes.spots(30, 9, g.modes.mapRange(), 1.15).filter((p) => p.distanceTo(g.player.spawn) > 4 && ![...pads, ...trampolines].some((q) => q.pos && q.pos.distanceTo(p) < 5.5) && !P.overlapSphere(p.clone().setY(p.y + 0.1), 0.85, solid) && P.raycast(p, V(0, -1, 0), 1.6, solid, 0.1) && [0, 1, 2, 3].some((k) => room(p, k * Math.PI / 2) > 3)).slice(0, 4);
    pts.forEach((p, i) => {
      const y = p.y - P.raycast(p, V(0, -1, 0), 1.6, solid, 0.1).dist, { o, l } = machine(i); o.position.set(p.x, y, p.z); o.rotation.y = face(p); g.scene.add(o); o.userData.keep = true;
      this.vend.push({ g: o, col: P.addBox(V(p.x - 0.55, y, p.z - 0.5), V(p.x + 0.55, y + 2.1, p.z + 0.5), {}), l, p: V(p.x, y + 1.1, p.z), back: 0, wob: 0 });
    });
  }
  scrap(v) { this.game.scene.remove(v.g); P.removeCollider(v.col); const i = this.vend.indexOf(v); if (i >= 0) this.vend.splice(i, 1); impact(v.p.clone(), 0xffc524, 'OUT OF ORDER', 0.8); play('pop', v.p, 0.8); }
  tickVend(dt, now) {
    for (let i = this.vend.length - 1; i >= 0; i--) if (this.vend[i].until && now > this.vend[i].until) this.scrap(this.vend[i]);
    const g = this.game, pl = g.player;
    const fast = {}; for (const k of ['left', 'right']) { const q = g.frame[k].pos, o = (this.hp = this.hp || {})[k]; const v = o ? o.distanceTo(q) / dt : 0, l = this[k + 'V'] || 0; this[k + 'V'] = v > 25 ? 0 : v; fast[k] = Math.max(l, this[k + 'V']); this.hp[k] = (o || V()).copy(q); }   // the hand's own speed, so running into it isn't a punch
    for (const v of this.vend) {
      const ready = now > v.back; v.l.visible = ready && v.p.distanceToSquared(pl.pos) < 900; v.wob = Math.max(0, v.wob - dt * 2.2); v.g.rotation.z = Math.sin(now * 40) * 0.07 * v.wob; if (!ready || v.p.distanceToSquared(pl.pos) > 9 || pl.health <= 0) continue;
      for (const h of [g.hands.left, g.hands.right]) { const q = h.worldPos(V()); if (Math.hypot(q.x - v.p.x, q.z - v.p.z) > 1.15 || Math.abs(q.y - v.p.y) > 1.5 || fast[h.side] < 2.2) continue; v.back = now + 14; v.wob = 1; h.pulse(1, 120); play('thunk', v.p, 1); this.drink(SODAS[Math.floor(Math.random() * SODAS.length)], now); break; }
    }
  }
  drink([id, name, color, sub], now) {
    const g = this.game, pl = g.player, c = pl.center(V()); g.modes.say(name, '#' + new THREE.Color(color).getHexString(), 1.6, sub); play('pop', c, 1); g.juice.burst(c.clone().addScaledVector(pl.headFlat(V()), 0.8), color, 24, 5, { size: 0.12, life: 0.6 });
    if (id === 'milk') { pl.health = Math.min(pl.maxHealth, pl.health + 35); return; } if (id === 'huge') { if (!g.party.grow(now)) pl.health = Math.min(pl.maxHealth, pl.health + 35); return; }
    if (id === 'burp') { const d = pl.headFlat(V()); play('groan', c, 1); g.juice.ring(c.clone().addScaledVector(d, 2), d.clone(), 0x5bff7a, 5, 0.5); for (const f of [...fighters]) { if (!hostile(f, pl) || f.isCore) continue; const to = f.feet().clone().sub(pl.pos), l = to.length(); if (l > 10 || (l > 2 && to.normalize().dot(d) < 0.3)) continue; f.hit({ damage: 9, base: 15, growth: 9, dir: d.clone().setY(0.7).normalize(), point: f.feet().clone(), source: pl, time: now }); impact(f.feet().clone().setY(f.feet().y + 2), 0x5bff7a, 'EWWW!', 1.1); } pl.vel.addScaledVector(d, -8); return; }
    this.soda = { id, t: now + (id === 'speed' ? 10 : 8), n: now + 0.8 };
  }
  tickSoda(dt, now) {
    const s = this.soda, pl = this.game.player; if (!s) return; if (now > s.t || pl.health <= 0) { this.soda = null; return; }
    if (s.id === 'speed') { const h = Math.hypot(pl.vel.x, pl.vel.z); pl.boost = 100; if (h > 2 && h < 24) { const m = Math.min(24, h + 40 * dt) / h; pl.vel.x *= m; pl.vel.z *= m; } }
    else if (now > s.n) { s.n = now + 0.7 + Math.random() * 1.1; if (pl.state === 'grind') return; pl.vel.y = Math.max(pl.vel.y, 9); pl.state = 'air'; pl.t.grounded = -99; pl.jumped = true; pl.refill(); play('boing', pl.pos, 0.6); impact(pl.center(V()).addScaledVector(pl.headFlat(V()), 1.4), 0xffc524, 'HIC!', 0.7); }
  }
  // ---------------------------------------------------------------- GUN LADDER
  /** One weapon at a time. Called every frame of the mode with both K.O. counts. */
  ladder(mine, theirs, now) {
    const g = this.game, w = g.weapons, i = Math.min(mine, LADDER.length - 1), id = LADDER[i], gun = id === 'FISTS' ? null : id; w.owned = new Set(gun ? ['grapple', gun] : ['grapple']);
    if (i !== this.rung) { this.rung = i; if (gun) { w.ammo[gun] = w.ammo[gun] || 1; w.grant(gun, now); w.holstered = false; w.select(w.slotOf(gun), now); } else { w.releaseHook(); w._setCurrent('grapple', now, false); w.holstered = true; } if (now > 1) g.modes.say(gun ? w.nameOf(gun) : 'BARE HANDS', '#ffc524', 1.4, `WEAPON ${i + 1} OF ${LADDER.length}${gun ? '' : ' · FINISH IT'}`); }
    else if (!w.owned.has(w.current)) w._setCurrent(gun || 'grapple', now, false);
    const d = LADDER[Math.min(theirs, LADDER.length - 1)]; g.dummy.mapGun = d === 'FISTS' ? null : d; g.dummy.gunTarget = null;
  }
  // ---------------------------------------------------------------- THE FLOOR IS LAVA
  buildLava() {
    const g = this.game, a = g.player.spawn, b = g.dummy.spawn; this.base = a.y; this.level = a.y - 1.5; const c = V(a.x, a.y, a.z - 4); this.mid = c;
    for (let i = 0; i < 26; i++) { const t = i * 1.05, r = 6.5 + (i % 3) * 1.6, w = i % 5 === 4 ? 3.4 : 2.3, p = V(c.x + Math.cos(t) * r, a.y + 2 + i * 2.1, c.z + Math.sin(t) * r), m = mesh(GEO.box, HOT[i % 4], { parent: g.scene }); m.scale.set(w * 2, 0.5, w * 2); m.position.copy(p); m.userData.keep = true; this.steps.push({ m, p, w, col: P.addBox(V(p.x - w, p.y - 0.25, p.z - w), V(p.x + w, p.y + 0.25, p.z + w), {}) }); }
    this.lava = new THREE.Mesh(new THREE.CircleGeometry(280, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff4a10, transparent: true, opacity: 0.93, toneMapped: false })); this.lava.userData.keep = true; this.lava.position.set(c.x, this.level, c.z); g.scene.add(this.lava);
  }
  tickLava(dt, now, live, t, roster) {
    const g = this.game, pl = g.player; if (!this.lava) this.buildLava(); this.lava.material.color.setHSL(0.045 + Math.sin(now * 2) * 0.012, 1, 0.53); if (!live) return;
    if (t > 5) this.level += Math.min(1.3, 0.35 + (t - 5) * 0.008) * dt; this.lava.position.y = this.level; if (t > 4 && !this.warned) { this.warned = true; g.modes.say('LAVA RISING', '#ff6a1a', 1.8, 'CLIMB!'); play('oomph', null, 1); }
    for (const f of roster) {
      if (f.arenaOut || f.active === false || f.health <= 0) continue; const p = f.feet();
      if (p.y < this.level && now > (f.cookT || 0)) { f.cookT = now + 0.7; f.health = Math.max(0, f.health - 20); f.vel.y = Math.max(f.vel.y, 19); impact(p.clone().setY(this.level + 1), 0xff6a1a, 'HOT HOT HOT!', 1); play('pop', p, 1); g.juice.burst(p.clone().setY(this.level + 0.2), 0xff6a1a, 18, 7, { size: 0.2, life: 0.6 }); if (f === pl) { pl.state = 'air'; pl.t.grounded = -99; pl.jumped = true; pl.refill(); } else f.climbT = now + 0.35; }
      if (f === pl || !f.think || now < (f.climbT || 0) || now < (f.stunT || 0) || p.y > this.level + 5) continue;   // CPUs: hop to a higher step when it gets warm
      const up = this.steps.filter((s) => s.p.y > Math.max(this.level + 2.5, p.y + 0.8)).slice(0, 3), s = up[Math.floor(Math.random() * up.length)]; f.climbT = now + 1.6 + Math.random() * 1.6; if (!s) continue; const miss = Math.random() < 0.14 ? 3 : 0.9, to = s.p.clone().add(V((Math.random() - 0.5) * 2 * miss, 0.4, (Math.random() - 0.5) * 2 * miss)); f.vel.copy(ballistic(p.clone().setY(p.y + 0.3), to, to.y + 2)); f.stunT = now + 0.9; play('jump', p, 0.5);
    }
  }
  tick(dt, now) {
    const g = this.game; if (g.inLobby) { if (this.vend.length || this.steps.length || this.lava || this.wraps.length) { this.reset(); } this.warned = false; return; } if (dt <= 0) return; if (this.need) { this.place(); this.warned = false; } this.tickVend(dt, now); this.tickSoda(dt, now);
    for (let i = this.wraps.length - 1; i >= 0; i--) { const w = this.wraps[i]; if (now > w.t || w.f.health <= 0 || w.f.active === false) { g.scene.remove(w.m); this.wraps.splice(i, 1); continue; } const p = w.f.feet(); w.m.position.copy(p).setY(p.y + 0.85); w.m.scale.set(1.15, 1.9, 1.15); }
  }
}
