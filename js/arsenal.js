// The strange end of the armoury: the YO-YO, the LANE BREAKER's limit meter, and slashing the ground to throw yourself up.
import * as THREE from '../vendor/three.module.min.js?v=12252322';
import * as P from './physics.js?v=12252322';
import { GEO, mesh } from './gfx.js?v=12252322';
import { BLADES } from './blades.js?v=12252322';
import { fighters, hitHooks, stun } from './combat.js?v=12252322';
import { impact } from './fx.js?v=12252322';
import { play } from './sfx.js?v=12252322';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), LEN = 8;
export class Arsenal {
  constructor(game, scene) {
    this.game = game; this.limit = 0; this.rip = null; this.jumps = 0; this.jumpT = 0; this.yo = null;
    this.toy = new THREE.Group(); for (const k of [-1, 1]) { const d = mesh(GEO.cyl, k > 0 ? 0xee1068 : 0xffc524, { parent: this.toy }); d.scale.set(0.3, 0.09, 0.3); d.rotation.z = Math.PI / 2; d.position.x = k * 0.07; } this.toy.visible = false; this.toy.userData.keep = true; scene.add(this.toy);
    this.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V()]), new THREE.LineBasicMaterial({ color: 0xffffff })); this.line.frustumCulled = false; this.line.visible = false; this.line.userData.keep = true; scene.add(this.line);
    this.bar = mesh(GEO.box, 0x39e6ff, { parent: scene, emissive: 1, outline: false }); this.bar.visible = false; this.bar.userData.keep = true;
    hitHooks.push((f, h) => { if (!game.swords.has('breaker') || this.rip || h.dot) return; if (h.source === game.player && f !== game.player) this.gain(h.melee && game.swords.current === 'breaker' ? 14 : 4); else if (f === game.player) this.gain(9); });
  }
  reset() { this.limit = 0; this.rip = this.yo = null; this.jumps = 0; this.toy.visible = this.line.visible = this.bar.visible = false; }
  gain(n) { const was = this.limit; this.limit = Math.min(100, was + n); if (was < 100 && this.limit >= 100) { this.game.modes.say('LIMIT!', '#39e6ff', 2.2, this.game.vr ? 'LANE BREAKER OUT + LEFT TRIGGER' : 'LANE BREAKER OUT + G'); play('overdrive', null, 0.8); } }

  // ---------------------------------------------------------------- slash the ground, go up
  slashJump(hand, B) {
    const g = this.game, pl = g.player, now = g.now; if (!B.lift || pl.grounded || pl.state !== 'air' || this.jumps >= 2 || now < this.jumpT || hand.swing < 3.4) return; const d = hand.cutDir(V()); if (d.y > -0.55) return;
    this.jumps++; this.jumpT = now + 0.45; const up = B.lift * (this.jumps > 1 ? 0.75 : 1); pl.vel.y = Math.max(0, pl.vel.y * 0.35) + up; pl.stomping = false; pl.jumped = true; pl.t.grounded = -99;
    const at = pl.pos.clone().setY(pl.pos.y - 0.3); g.juice.ring(at, UP, B.color, 3.2, 0.4); g.juice.burst(at, B.color, 22, 9, { size: 0.16, life: 0.5 }); impact(at.clone().addScaledVector(pl.headFlat(V()), 1.6).setY(at.y + 1), B.color, this.jumps > 1 ? 'SLASH JUMP x2' : 'SLASH JUMP!', 0.9); play('slash', at, 1); play('jump', at, 0.8); hand.pulse(1, 110); g.overdrive.register('airjump');
    for (const f of fighters) if (f.team !== pl.team && f.feet && f.active !== false && f.health > 0 && f.feet().y < pl.pos.y + 0.5 && Math.hypot(f.feet().x - at.x, f.feet().z - at.z) < 1.8 && pl.pos.y - f.feet().y < 5) f.hit({ damage: 5 * B.dmg, base: 6, growth: 5, dir: V(0, -1, 0), point: f.feet().clone().setY(f.feet().y + 1.5), source: pl, time: now });
  }
  // ---------------------------------------------------------------- LIMIT
  enemies(r) { const pl = this.game.player; return fighters.filter((f) => f.team !== pl.team && f.feet && f.active !== false && !f.arenaOut && !f.dead && f.health > 0 && f.feet().distanceTo(pl.pos) < r); }
  startLimit(now) {
    if (this.limit < 100 || this.rip) return false; const l = this.enemies(18), g = this.game; if (!l.length) { impact(g.hands.left.worldPos(V()), 0x39e6ff, 'NOBODY CLOSE', 0.6); return false; }
    this.limit = 0; this.rip = { t: now + 0.25, n: 0 }; g.bulletTime(1.9); g.modes.say('TEN FRAMES', '#39e6ff', 1.6, 'NOBODY MOVE'); play('oomph', null, 1); return true;
  }
  tickLimit(now) {
    const r = this.rip, g = this.game, pl = g.player; pl.vel.y = Math.max(pl.vel.y, 0.6); if (now < r.t) return; const l = this.enemies(24); if (!l.length) { this.rip = null; return; }
    if (r.n < 10) { const f = l[r.n % l.length], at = f.feet().clone().setY(f.feet().y + (f.height || 1.6) * (0.35 + Math.random() * 0.4)), a = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); r.n++; r.t = now + 0.12; f.hit({ damage: 2, base: 0, growth: 0, knockbackScale: 0, dir: UP.clone(), point: at, source: pl, time: now }); if (!f.isBoss) stun(f, 0.5, now); g.juice.ring(at, a, [0x39e6ff, 0xee1068, 0xffc524][r.n % 3], 2.6, 0.28); impact(at, 0xffffff, String(r.n), 0.9); play('slash', at, 0.9); g.hands.left.pulse(0.8, 50); return; }
    for (const f of l) { const at = f.feet().clone().setY(f.feet().y + 1); f.hit({ damage: 10, base: 18, growth: 14, dir: at.clone().sub(pl.pos).setY(4).normalize(), point: at, source: pl, time: now }); g.juice.burst(at, 0x39e6ff, 26, 11, { size: 0.2, life: 0.7, colors: [0x39e6ff, 0xffffff, 0xee1068] }); } g.screens.play('win', { pri: 3, text: 'TEN FRAMES!' }); play('pins', null, 1); play('oomph', null, 1); g.hitStop(0.12); this.rip = null;
  }
  // ---------------------------------------------------------------- YO-YO
  /** Trigger = throw it. Keep holding = it hangs on the string and you can whip it round. Let go = it comes home. */
  yoyo(h, w, now) {
    const pl = this.game.player, from = w.muzzle.getWorldPosition(V()); if (h.trigger.pressed && !this.yo) { const d = w.dir(V()); this.yo = { pos: from.clone(), v: d.multiplyScalar(34).addScaledVector(pl.vel, 0.8), t: now, back: false, stuck: null, hit: new Map() }; play('whoosh', from, 0.8); w.hand.pulse(0.5, 50); if (this.game.overdrive) this.game.overdrive.register('gun'); }
    if (this.yo && !h.trigger.held && !this.yo.back) this.recall();
  }
  recall() { const y = this.yo; if (!y) return; if (y.stuck) { const pl = this.game.player; pl.vel.y += 4; play('jump', y.pos, 0.6); } y.stuck = null; y.back = true; }
  tickYo(dt, now) {
    const y = this.yo, g = this.game, pl = g.player, w = g.weapons; if (!y) { if (this.toy.visible) this.toy.visible = this.line.visible = false; return; }
    const from = w.muzzle.getWorldPosition(V()); if ((w.current !== 'yoyo' || w.holstered || pl.arenaOut) && !y.back) this.recall(); if (now - y.t > 9 && !y.stuck) y.back = true;
    if (y.stuck) {   // swinging off the ceiling
      y.len = Math.max(1.8, y.len - dt * 1.6); const c = pl.center(V()), to = y.pos.clone().sub(c), d = to.length(); if (d > y.len) { to.divideScalar(d); const out = pl.vel.dot(to); if (out < 0) pl.vel.addScaledVector(to, -out); pl.vel.addScaledVector(to, Math.min(30, (d - y.len) * 14) * dt * 6); if (pl.state === 'ground' || pl.state === 'slide') pl.state = 'air'; pl.t.grounded = -99; pl.jumped = true; pl.stomping = false; pl.vel.clampLength(0, 34); } if (d > LEN * 2.6) this.recall();
    } else {
      const n = Math.max(2, Math.ceil(y.v.length() * dt / 0.25)), s = dt / n;
      for (let i = 0; i < n; i++) {
        if (y.back) { const to = from.clone().sub(y.pos), d = to.length(); if (d < 0.5) { this.yo = null; w.hand.pulse(0.4, 30); play('grab', from, 0.6); return; } y.v.copy(to).multiplyScalar(Math.max(42, pl.vel.length() + 18) / d); } else y.v.y -= 16 * s;
        const was = y.pos.clone(); y.pos.addScaledVector(y.v, s);
        if (!y.back) {
          const to = y.pos.clone().sub(from), d = to.length(); if (d > LEN) { to.divideScalar(d); y.pos.copy(from).addScaledVector(to, LEN); const out = y.v.dot(to); if (s > 0) y.v.copy(y.pos).sub(was).divideScalar(s).clampLength(0, 40); void out; }
          const c = P.overlapSphere(y.pos, 0.17, (k) => k.active !== false && !k.tags.projectile && !k.tags.body); if (c) { y.pos.addScaledVector(c.n, c.depth); if (y.pos.y > pl.pos.y + 3 && !c.col.dynamic) { y.stuck = c.col; y.len = Math.max(2, y.pos.distanceTo(pl.center(V()))); impact(y.pos.clone(), 0xffc524, 'AROUND THE WORLD!', 0.8); play('grab', y.pos, 1); w.hand.pulse(0.9, 90); g.overdrive.register('grapple'); break; } const vn = y.v.dot(c.n); if (vn < 0) y.v.addScaledVector(c.n, -1.55 * vn); }
        }
        const sp = y.v.length(); if (sp < 5) continue; for (const f of fighters) { if (f.team === pl.team || f.active === false || f.arenaOut || f.dead || f.health <= 0 || now < (y.hit.get(f) || 0) || P.capsulePointDist(f.feet(), f.radius, f.height, y.pos) > 0.36) continue; y.hit.set(f, now + 0.32); f.hit({ damage: Math.max(3, Math.min(8, sp * 0.2)), base: 5, growth: 5, dir: y.v.clone().normalize(), point: y.pos.clone(), source: pl, time: now }); impact(y.pos.clone(), 0xffc524, 'WHACK!', 0.9); play('thunk', y.pos, 0.9); w.hand.pulse(0.8, 60); g.overdrive.register('hit'); if (!y.back) y.v.multiplyScalar(-0.45); }
      }
    }
    this.toy.visible = this.line.visible = true; this.toy.position.copy(y.pos); this.toy.rotation.x += dt * 30; const a = this.line.geometry.attributes.position; a.setXYZ(0, from.x, from.y, from.z); a.setXYZ(1, y.pos.x, y.pos.y, y.pos.z); a.needsUpdate = true;
  }
  tick(frame, dt, now) {
    const g = this.game, pl = g.player; if (g.inLobby) { if (this.yo || this.bar.visible) this.reset(); return; } if (dt <= 0) return; if (pl.grounded || pl.state === 'wall' || pl.state === 'grind') this.jumps = 0; this.tickYo(dt, now);
    const s = g.swords, out = s.current === 'breaker' && !s.holstered && g.shields.hand !== 'left' && !g.hands.left.holding; if (this.rip) this.tickLimit(now); else if (out && this.limit >= 100 && frame.left.trigger.pressed && !g.commander.menu) this.startLimit(now);
    this.bar.visible = out && !pl.arenaOut; if (this.bar.visible) { const h = g.hands.left, k = Math.max(0.02, this.limit / 100), L = BLADES.breaker.len * 0.62, f = h.forward(V()).normalize(); this.bar.quaternion.setFromUnitVectors(UP, f); this.bar.position.copy(h.worldPos(V())).addScaledVector(f, 0.26 + L * k / 2); this.bar.scale.set(this.limit >= 100 && Math.sin(now * 20) > 0 ? 0.11 : 0.05, L * k, 0.1); }
  }
}
