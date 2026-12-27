// THE JUNK DRAWER: vending machine launcher, plunger, ball return, leaf blower, and ONE BULLET.
import * as THREE from '../vendor/three.module.min.js?v=12270555';
import * as P from './physics.js?v=12270555';
import { GEO, mesh } from './gfx.js?v=12270555';
import { fighters, stun } from './combat.js?v=12270555';
import { active, spawn, hooks, BOWL } from './projectiles.js?v=12270555';
import { bodies, ENV } from './world.js?v=12270555';
import { machine } from './extras.js?v=12270555';
import { impact } from './fx.js?v=12270555';
import { play } from './sfx.js?v=12270555';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), DOWN = V(0, -1, 0), RANGE = 34;
const solid = (c) => c.active !== false && !c.tags.projectile && !c.tags.body && !c.tags.trigger;
const hostile = (f, pl) => f && f !== pl && f.team !== pl.team && f.feet && !f.dead && f.active !== false && !f.arenaOut && f.health > 0;
const mid = (f) => f.feet().clone().setY(f.feet().y + (f.height || 1.7) * 0.55);
export const ONE = {
  name: 'The One Bullet', speed: 55, gravity: 0, radius: 0.13, lifetime: Infinity, maxBounces: Infinity, restitution: 0.97, mass: 'medium', one: true,
  damage: 200, base: 12, growth: 6, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false, cooldown: 0.2, catchBonus: 0, maxHold: 6, color: 0xffd23a, trail: 0.3,
};
const BALLS = [];   // one recipe per size, so each is only worked out once
const ballCfg = (n) => BALLS[n] || (BALLS[n] = { ...BOWL, name: 'Returned Ball', radius: 0.22 + n * 0.055, damage: 5 + n * 2.4, base: 6 + n * 1.6, growth: 5 + n, speed: 24 + n, color: n > 7 ? 0xee1068 : n > 3 ? 0xffc524 : 0x39e6ff });

export class Junk {
  constructor(game) {
    this.game = game; const s = game.scene; this.fly = []; this.n = 0; this.p = null; this.tokens = []; this.need = false;
    this.ball = mesh(GEO.sphere, 0x39e6ff, { parent: s, emissive: 0.4 }); this.cup = new THREE.Group(); s.add(this.cup);
    const a = mesh(GEO.cone, 0xee1068, { parent: this.cup }); a.scale.set(0.3, 0.2, 0.3); a.rotation.x = Math.PI / 2; const b = mesh(GEO.cyl, 0xc98a4b, { parent: this.cup, outline: false }); b.scale.set(0.045, 0.5, 0.045); b.rotation.x = Math.PI / 2; b.position.z = 0.3;
    this.rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V()]), new THREE.LineBasicMaterial({ color: 0xffc524 })); this.rope.frustumCulled = false; s.add(this.rope);
    for (const o of [this.ball, this.cup, this.rope]) { o.visible = false; o.userData.keep = true; }
    this.lost = Array.from({ length: 8 }, () => { const g = new THREE.Group(), m = mesh(GEO.capsule, 0xffd23a, { parent: g, emissive: 0.8 }); m.scale.set(0.24, 0.24, 0.24); m.position.y = 0.5; const l = mesh(GEO.cyl, 0xffd23a, { parent: g, emissive: 1, outline: false }); l.scale.set(0.07, 9, 0.07); l.position.y = 5; g.visible = false; g.userData.keep = true; s.add(g); return g; });
    const h0 = hooks.hitFighter; hooks.hitFighter = (p, f) => { if (h0) h0(p, f); if (p.cfg === ONE) this.scored(p, f); };
  }
  reset() { const s = this.game.scene; for (const q of this.fly) s.remove(q.g); this.fly = []; this.n = 0; this.p = null; this.tokens = []; this.need = true; this.ball.visible = this.cup.visible = this.rope.visible = false; for (const l of this.lost) l.visible = false; }

  // ---------------------------------------------------------------- VENDING MACHINE LAUNCHER
  vendor(pos, d, now) {
    const g = this.game, { o } = machine(Math.floor(Math.random() * 4)); o.userData.keep = true; o.scale.setScalar(0.25); g.scene.add(o);
    this.fly.push({ g: o, pos: pos.clone().addScaledVector(d, 0.9), v: d.clone().multiplyScalar(25).addScaledVector(g.player.vel, 0.5).add(V(0, 3, 0)), t: now, spin: 0, hit: new Set(), i: 0 });
    play('oomph', pos, 1); play('thunk', pos, 1); impact(pos.clone().addScaledVector(d, 1.5), 0xffc524, 'EXACT CHANGE ONLY', 0.8);
  }
  tickFly(dt, now) {
    const g = this.game, pl = g.player;
    for (let i = this.fly.length - 1; i >= 0; i--) {
      const q = this.fly[i], n = Math.max(1, Math.ceil(q.v.length() * dt / 0.4)), s = dt / n; let land = null;
      for (let k = 0; k < n && !land; k++) {
        q.v.y -= 17 * ENV.grav * s; q.pos.addScaledVector(q.v, s);
        for (const f of fighters) {
          if (!hostile(f, pl) || q.hit.has(f) || P.capsulePointDist(f.feet(), f.radius || 0.4, f.height || 1.7, q.pos) > 1) continue; q.hit.add(f); const top = q.v.y < -5, at = mid(f);
          f.hit({ damage: top ? 26 : 17, base: 15, growth: 13, dir: q.v.clone().normalize().setY(top ? 0.2 : 0.5).normalize(), point: at, source: pl, time: now }); if (!f.isBoss && !f.isCore) stun(f, top ? 1.2 : 0.5, now);
          impact(at.setY(at.y + 1.2), 0xffc524, top ? 'SQUASHED!' : 'VENDED!', 1.4); play('slam', at, 1); g.juice.burst(at, 0xff4d6d, 24, 8, { size: 0.13, life: 0.7, colors: [0xee1068, 0x39e6ff, 0xffc524, 0x5bff7a] }); g.hitStop(0.06); g.overdrive.register('hit');
        }
        const c = P.overlapSphere(q.pos, 0.62, solid); if (!c) continue; q.pos.addScaledVector(c.n, c.depth); const vn = q.v.dot(c.n);
        if (c.n.y > 0.6) { if (vn < -11 && !q.i) { q.i = 1; q.v.y = -vn * 0.32; q.v.x *= 0.55; q.v.z *= 0.55; play('slam', q.pos, 1); g.juice.burst(q.pos.clone(), 0xffc524, 14, 6, { size: 0.12, life: 0.5 }); } else land = c; }
        else if (vn < 0) { q.v.addScaledVector(c.n, -1.35 * vn); play('thunk', q.pos, 0.8); }
      }
      q.spin += dt * 9; const k = Math.min(1, 0.25 + (now - q.t) * 3.5); q.g.scale.setScalar(k); q.g.rotation.set(q.spin, 0, q.spin * 0.4); q.g.position.copy(q.pos).sub(V(0, 1.05 * k, 0).applyEuler(q.g.rotation));
      if (land) { this.fly.splice(i, 1); this.wreck(q, now); } else if (now - q.t > 8 || q.pos.y < ENV.killY) { g.scene.remove(q.g); this.fly.splice(i, 1); }
    }
  }
  /** It landed: now it's a real machine you can stand on and punch for a drink. */
  wreck(q, now) {
    const g = this.game, ex = g.extras, h = P.raycast(q.pos, DOWN, 3, solid, 0.1), y = h ? h.point.y - 0.02 : q.pos.y - 0.6, p = V(q.pos.x, y, q.pos.z); q.g.scale.setScalar(1); q.g.rotation.set(0, Math.round(Math.atan2(g.player.pos.x - p.x, g.player.pos.z - p.z) / (Math.PI / 2)) * Math.PI / 2, 0); q.g.position.copy(p);
    const mine = ex.vend.filter((v) => v.until); if (mine.length >= 3) ex.scrap(mine[0]);
    ex.vend.push({ g: q.g, col: P.addBox(V(p.x - 0.55, y, p.z - 0.55), V(p.x + 0.55, y + 2.1, p.z + 0.55), {}), l: q.g.userData.label, p: V(p.x, y + 1.1, p.z), back: 0, wob: 1, until: now + 25 }); play('slam', p, 1); g.juice.ring(p.clone().setY(y + 0.1), UP, 0xffc524, 3, 0.35);
  }

  // ---------------------------------------------------------------- PLUNGER. Hold to stay stuck, let go (or yank your hand back) to rip.
  plunger(h, w, now) {
    const from = w.muzzle.getWorldPosition(V()); if (h.trigger.pressed && !this.p) { const d = w.dir(V()); this.p = { pos: from.clone(), v: d.multiplyScalar(48), t: now, f: null, col: null, off: null, back: false }; play('swish', from, 1); w.hand.pulse(0.5, 50); this.game.overdrive.register('gun'); }
    if (this.p && !h.trigger.held && !this.p.back) this.rip(now);
  }
  rip(now) {
    const q = this.p, g = this.game, pl = g.player, w = g.weapons; if (!q || !(q.f || q.col)) return;   // still flying: let it fly
    q.back = true; play('pop', q.pos, 1); w.hand.pulse(1, 120); const f = q.f; q.f = null;
    if (q.col) { q.col = null; if (!pl.grounded) { pl.vel.y += 5; pl.refill(); } return; } if (!hostile(f, pl)) return;
    const at = mid(f), to = pl.pos.clone().sub(f.feet()), d = to.length(); f.hit({ damage: 6, base: 0, growth: 0, knockbackScale: 0, dir: UP.clone(), point: at, source: pl, time: now });
    if (f.isBoss || f.isCore || !f.vel) { pl.vel.copy(to).multiplyScalar(-1).normalize().multiplyScalar(24).setY(Math.max(6, pl.vel.y)); pl.state = 'air'; pl.t.grounded = -99; pl.jumped = true; impact(at, 0xee1068, 'TOO BIG. YOU MOVE.', 1); return; }
    stun(f, 0.9, now); f.vel.copy(to.setY(0).normalize().multiplyScalar(Math.min(20, 5 + d * 0.9))).setY(5.5);
    if (f.mapGun && g.weaponTable[f.mapGun] && g.settings.mode !== 'ladder') { const id = f.mapGun; f.mapGun = null; w.grant(id, now); g.modes.say('YOINK!', '#ee1068', 1.3, `THEIR ${w.nameOf(id)} IS YOURS NOW`); } else impact(at.setY(at.y + 1), 0xee1068, 'SHLOOP!', 1.3);
  }
  tickPlunger(dt, now) {
    const q = this.p, g = this.game, pl = g.player, w = g.weapons, on = !!q; this.cup.visible = this.rope.visible = on; if (!on) return; const from = w.muzzle.getWorldPosition(V());
    if (w.current !== 'plunger' || w.holstered || pl.arenaOut || pl.health <= 0) { this.p = null; this.cup.visible = this.rope.visible = false; return; }
    if (q.back) { const to = from.clone().sub(q.pos), d = to.length(); if (d < 0.7) { this.p = null; return; } q.pos.addScaledVector(to, Math.min(1, 60 * dt / d)); }
    else if (q.f) {
      if (!hostile(q.f, pl)) { q.f = null; q.back = true; } else {
        const p = q.f.feet(), a = from.clone().sub(p).setY(0).normalize(); q.pos.copy(p).setY(p.y + (q.f.height || 1.7) * 0.86).addScaledVector(a, (q.f.radius || 0.4) + 0.05); if (!q.f.isBoss) stun(q.f, 0.15, now);
        const hv = w.hand.worldPos(V()).sub(pl.pos), pull = q.hv ? hv.clone().sub(q.hv).divideScalar(Math.max(dt, 1e-3)).dot(a) : 0; q.hv = hv; if (now - q.t > 2.2 || (g.vr && now - q.t > 0.12 && pull > 2.6)) this.rip(now);
      }
    } else if (q.col) {
      if (q.col.removed || q.col.active === false) { q.col = null; q.back = true; } else { q.pos.copy(P.colliderCenter(q.col, V())).add(q.off); const to = q.pos.clone().sub(pl.center(V())), d = to.length(); to.divideScalar(d || 1); if (pl.state === 'ground' || pl.state === 'slide') { pl.state = 'air'; pl.jumped = true; } pl.t.grounded = -99; if (d > 1.7) { pl.vel.lerp(to.multiplyScalar(Math.min(26, 10 + d * 1.5)), Math.min(1, 9 * dt)); } else pl.vel.multiplyScalar(Math.max(0, 1 - 14 * dt)).add(V(0, 22 * ENV.grav * dt, 0)); }
    } else {
      const n = Math.max(1, Math.ceil(48 * dt / 0.3)), s = dt / n;
      for (let i = 0; i < n; i++) {
        q.pos.addScaledVector(q.v, s); let hit = null; for (const f of fighters) if (hostile(f, pl) && P.capsulePointDist(f.feet(), f.radius || 0.4, f.height || 1.7, q.pos) < 0.35) { hit = f; break; }
        if (hit) { q.f = hit; q.t = now; q.hv = null; impact(mid(hit).setY(hit.feet().y + 2.1), 0xee1068, hit.isBoss ? 'STUCK!' : 'MMMPH!', 1.2); play('thunk', q.pos, 1); w.hand.pulse(0.9, 90); break; }
        const c = P.overlapSphere(q.pos, 0.12, solid); if (c) { q.col = c.col; q.off = q.pos.clone().sub(P.colliderCenter(c.col, V())); play('thunk', q.pos, 1); w.hand.pulse(0.7, 70); break; }
        if (q.pos.distanceTo(from) > RANGE) { q.back = true; break; }
      }
    }
    this.cup.position.copy(q.pos); this.cup.lookAt(from); const a = this.rope.geometry.attributes.position; a.setXYZ(0, from.x, from.y, from.z); a.setXYZ(1, q.pos.x, q.pos.y, q.pos.z); a.needsUpdate = true;
  }

  // ---------------------------------------------------------------- BALL RETURN. Left hand eats bullets, right hand bowls them back.
  tickBall(now) {
    const g = this.game, pl = g.player, w = g.weapons, on = w.current === 'ballreturn' && !w.holstered && !pl.arenaOut && pl.health > 0; if (!on) { this.ball.visible = false; return; }
    const at = g.hands.left.worldPos(V()); at.y += 0.12 + this.n * 0.03;
    for (let i = active.length - 1; i >= 0; i--) {
      const p = active[i]; if (p.team === pl.team || p.state !== 'flying' || p.ridden || p.vortex || p.cfg === ONE || p.pos.distanceToSquared(at) > 8.4) continue;
      const big = p.cfg.mass === 'heavy' ? 3 : p.cfg.mass === 'medium' ? 2 : 1; g.juice.burst(p.pos.clone(), p.cfg.color, 6, 4, { size: 0.09, life: 0.3 }); p.despawn(); const was = this.n; this.n = Math.min(12, this.n + big); play('catch', at, 0.6 + this.n * 0.03); g.hands.left.pulse(0.6, 40); if (was < 12) impact(at.clone().setY(at.y + 0.4), 0x39e6ff, this.n >= 12 ? 'FULL!' : '+' + big, 0.6);
    }
    const r = this.n ? 0.12 + this.n * 0.028 : 0; this.ball.visible = r > 0; if (r) { this.ball.position.copy(at); this.ball.scale.setScalar(r * 2); this.ball.rotation.x = now * 6; if (this.look !== this.n) { this.look = this.n; this.ball.material = this.tint(ballCfg(this.n).color); } }
  }
  tint(c) { this.mats = this.mats || {}; return this.mats[c] || (this.mats[c] = mesh(GEO.sphere, c, { emissive: 0.4, outline: false }).material); }
  bowl(pos, d, now) {
    const g = this.game, n = this.n, cfg = ballCfg(n), pl = g.player; this.n = 0; const p = spawn(cfg, pos.clone().addScaledVector(d, 0.3 + cfg.radius), d.clone().multiplyScalar(cfg.speed).addScaledVector(pl.vel, 0.5), pl.team, pl, now); void p;
    play('thunk', pos, 1); if (n) { play('oomph', pos, 0.7); impact(pos.clone().addScaledVector(d, 1.4), 0xffc524, n >= 8 ? 'RETURN TO SENDER!!' : 'BALL RETURN!', 0.8 + n * 0.06); } g.weapons.hand.pulse(0.5 + n * 0.04, 90 + n * 12);
  }

  // ---------------------------------------------------------------- LEAF BLOWER. No damage. All disrespect.
  blow(pos, d, now) {
    const g = this.game, pl = g.player; if (now > (this.blowT || 0)) { this.blowT = now + 0.16; play('whoosh', pos, 0.5); g.juice.burst(pos.clone().addScaledVector(d, 2.4), 0xffffff, 5, 7, { size: 0.09, life: 0.35, colors: [0x5bff7a, 0xffc524, 0xffffff, 0xff7a1a] }); } g.weapons.hand.pulse(0.25, 40);
    for (const f of fighters) { if (!hostile(f, pl) || f.isCore || !f.knockback) continue; const to = mid(f).sub(pos), l = to.length(); if (l > 13 || (l > 1.2 && to.dot(d) < l * 0.86)) continue; const k = (f.isBoss ? 0.25 : 1) * (1 - l / 17); f.knockback(d.clone().multiplyScalar(2.6 * k).add(V(0, 0.95 * k, 0)), 0.18); f.lastHitBy = pl; }
    for (const p of active) { if (p.team === pl.team || p.state !== 'flying' || p.vortex) continue; const to = p.pos.clone().sub(pos), l = to.length(); if (l > 11 || to.dot(d) < l * 0.82) continue; p.redirect(d.clone().multiplyScalar(Math.max(20, p.vel.length())), pl.team, pl, now, false); impact(p.pos.clone(), 0x5bff7a, 'NOPE!', 0.6); }
    for (const b of bodies) { if (b.anchor || b.heldBy) continue; const to = b.pos.clone().sub(pos), l = to.length(); if (l < 11 && to.dot(d) > l * 0.82) b.vel.addScaledVector(d, 1.6 / Math.max(0.6, (b.mass || 5) / 6)); }
    for (const q of this.fly) if (q.pos.distanceTo(pos) < 11) q.v.addScaledVector(d, 0.8);
    const air = pl.state !== 'ground' && pl.state !== 'slide'; if (air || d.y < -0.45) { pl.vel.addScaledVector(d, -1.75); if (d.y < -0.45) { pl.vel.y = Math.min(11, pl.vel.y); pl.state = 'air'; pl.t.grounded = -99; pl.jumped = true; pl.stomping = false; } } else pl.vel.addScaledVector(d, -0.5);
  }

  // ---------------------------------------------------------------- ONE BULLET
  get one() { return this.game.modes.mode === 'onebullet'; }
  holding(f) { let n = 0; for (const t of this.tokens) if (t.who === f) n++; return n; }
  shootOne(f, pos, d, speed, now) {
    const t = this.tokens.find((q) => q.who === f); if (!t) return false; t.who = null; t.floor = false; t.p = spawn(ONE, pos.clone(), d.clone().multiplyScalar(speed), f.team, f, now); t.t = now; t.last = pos.clone(); play('pew', pos, 1); play('punch', pos, 0.8); return true;
  }
  /** The bullet found somebody: it goes straight back to whoever fired it. */
  scored(p, f) { const t = this.tokens.find((q) => q.p === p); if (!t) return; const g = this.game, o = p.owner; t.p = null; if (o && !o.arenaOut && o.health > 0) { t.who = o; if (o === g.player) g.modes.say('KEEP IT!', '#ffd23a', 1.2, 'YOUR BULLET CAME BACK'); } else this.drop(t, f.feet()); }
  drop(t, at) {
    const g = this.game; let p = at.clone(); const h = P.raycast(V(p.x, p.y + 0.4, p.z), DOWN, 60, (c) => solid(c) && !c.tags.lava, 0.2); t.who = t.p = null; t.floor = true;
    if (h && h.point.y > ENV.killY + 1) p = h.point.clone(); else { const s = g.modes.spots(20, 6, g.modes.mapRange(), 0.2); p = (s[Math.floor(Math.random() * s.length)] || g.player.spawn).clone(); }
    t.pos.copy(p); t.at = g.now;
  }
  /** Where an unarmed CPU should run. */
  wants(f) { if (!this.one || this.holding(f)) return null; let b = null, d = 1e9; for (const t of this.tokens) if (t.floor) { const l = t.pos.distanceToSquared(f.pos); if (l < d) { d = l; b = t; } } return b; }
  tickOne(now) {
    const g = this.game, m = g.modes, pl = g.player, w = g.weapons, live = m.phase === 'live', R = m.arenaRoster || [];
    if (!this.tokens.length) { this.tokens = R.map((f) => { const t = { who: f, p: null, floor: false, t: 0, at: 0, last: V(), pos: V(), obj: null }; t.obj = { visible: true, position: t.pos }; f.oneT = now + 5 + Math.random() * 3; return t; }); g.swords.grant('katana'); m.say('ONE BULLET', '#ffd23a', 2.4, 'DON\'T MISS. IF YOU MISS, GO GET IT'); }
    const n = this.holding(pl); w.owned = new Set(['grapple', 'magnum']); w.ammo.magnum = n; w.regenT.magnum = 0; if (g.leftWeapons) { g.leftWeapons.ammo.magnum = 0; g.leftWeapons.regenT.magnum = 0; } if (!w.owned.has(w.current)) w._setCurrent('magnum', now, false);
    let k = 0, near = null, nd = 1e9;
    for (const t of this.tokens) {
      if (t.who && t.who.arenaOut) this.drop(t, t.who.lastSeen || t.who.spawn);
      if (t.p) { const p = t.p; if (p.state === 'inactive' || p.cfg !== ONE) this.drop(t, t.last); else { t.last.copy(p.pos); if (p.state !== 'flying') t.t = now; else if (now - t.t > 4.5) { p.despawn(); impact(t.last.clone(), 0xffd23a, 'CLINK', 0.7); this.drop(t, t.last); } } }
      if (!t.floor) continue; const l = this.lost[k++]; if (l) { l.visible = true; l.position.copy(t.pos); l.rotation.y = now * 3; } const d = t.pos.distanceTo(pl.pos); if (d < nd) { nd = d; near = t; }
      if (live && now > t.at + 0.35) for (const f of R) { if (f.arenaOut || f.active === false || f.health <= 0 || this.holding(f) || f.pos.distanceToSquared(t.pos) > 3.2) continue; t.floor = false; t.who = f; f.oneT = now + 1.2 + Math.random(); play('grab', t.pos, 1); if (f === pl) { m.say('GOT IT', '#ffd23a', 0.9, 'MAKE IT COUNT'); w.hand.pulse(0.8, 90); } else impact(t.pos.clone().setY(t.pos.y + 1.6), 0xff4d4d, 'RELOADED', 0.8); break; }
    }
    for (; k < this.lost.length; k++) this.lost[k].visible = false; m.point(live && !n && !pl.arenaOut && near ? near.pos : null); this.near = near ? nd : 0;
    for (const f of R) {
      if (f === pl || f.arenaOut) continue; (f.lastSeen = f.lastSeen || V()).copy(f.pos); f.gunMode = 'map'; f.mapGun = null; if (!live || f.active === false || !f.target || f.health <= 0 || now < (f.stunT || 0) || !this.holding(f)) { f.oneAim = 0; continue; }
      if (f.oneAim) { if (now < f.oneAim) continue; f.oneAim = 0; const o = V(f.pos.x, f.pos.y + 1.4, f.pos.z), d = V(f.target.pos.x, f.target.pos.y + 1, f.target.pos.z).sub(o).normalize(); d.add(V(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5).multiplyScalar(0.16)).normalize(); f.attackAnimUntil = now + 0.25; this.shootOne(f, o.addScaledVector(d, 0.6), d, 34, now); f.oneT = now + 2; continue; }
      if (now < (f.oneT || 0)) continue; f.oneT = now + 0.5; const o = V(f.pos.x, f.pos.y + 1.4, f.pos.z), to = V(f.target.pos.x, f.target.pos.y + 1, f.target.pos.z).sub(o), l = to.length(); if (l < 3 || l > 34 || P.raycast(o, to.divideScalar(l), l - 0.6, solid, 0.35)) continue;
      f.oneAim = now + 0.55; if (f.target === pl) { impact(o.clone().setY(o.y + 1), 0xff4d4d, '!', 1.4); play('draw', o, 1); }   // half a second of warning, because they only need one
    }
  }
  status() { const pl = this.game.player; return this.holding(pl) ? 'LOADED' : this.near ? `GO GET IT · ${Math.round(this.near)}M` : 'SWORD TIME'; }

  tick(dt, now) {
    const g = this.game; if (g.inLobby) { if (this.fly.length || this.p || this.n || this.tokens.length) this.reset(); return; } if (dt <= 0) return;
    this.tickFly(g.worldDt ?? dt, now); this.tickPlunger(dt, now); this.tickBall(now); if (this.one) this.tickOne(now);
  }
}
