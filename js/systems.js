// Overdrive meter, homing lock-on, blaster.
import { recoil } from './weapons.js?v=12161645';
import * as THREE from '../vendor/three.module.min.js?v=12161645';
import * as P from './physics.js?v=12161645';
import { GEO, mesh } from './gfx.js?v=12161645';
import { homingTargets } from './world.js?v=12161645';
import { spawn, BOLT, ORB } from './projectiles.js?v=12161645';
import { impact } from './fx.js?v=12161645';
import { play } from './sfx.js?v=12161645';

// ---------------------------------------------------------------- Overdrive
const GAIN = { jump: 2, trampoline: 6, wallrun: 7, walljump: 6, dash: 4, homing: 3, hominghit: 8, catch: 10, redirect: 12, surf: 14, slide: 4, fling: 8, hit: 6, flip: 6, glide: 5, trick: 5, climb: 3, tag: 4, command: 9, gun: 3, grapple: 6, airjump: 2, boost: 3, grind: 6, railjump: 6, railend: 3, boostpad: 4, gate: 8, hop: 5, surfstrike: 10 };
export class Overdrive {
  constructor() { this.meter = 0; this.chain = 0; this.recent = []; this.last = null; this.until = 0; this.groundedTime = 0; this.now = 0; this.onChange = () => {}; this.wasActive = false; }
  get active() { return this.now < this.until; }
  register(e) {
    let variety = 1;
    if (this.last === e) variety = 0.25; else if (this.recent.includes(e)) variety = 0.6;
    this.recent.push(e); if (this.recent.length > 4) this.recent.shift();
    this.last = e; this.chain++;
    if (this.active) return;
    this.meter += (GAIN[e] || 1) * variety * (1 + Math.min(this.chain, 10) * 0.15) * (this.gainMul || 1);
    if (this.meter >= 100) { this.meter = 100; this.until = this.now + 6; }
  }
  tick(dt, now, grounded) {
    this.now = now;
    this.groundedTime = grounded ? this.groundedTime + dt : 0;
    if (this.groundedTime > 0.75) { this.chain = 0; this.recent.length = 0; this.last = null; }
    if (this.active) this.meter = (100 * (this.until - now)) / 6;
    else if (this.groundedTime > 1.5) this.meter = Math.max(0, this.meter - 3 * dt);
    if (this.active !== this.wasActive) { this.wasActive = this.active; if (!this.active) this.meter = 0; this.onChange(this.active); }
  }
}

// ---------------------------------------------------------------- Homing
export class Homing {
  constructor(scene) {
    this.candidate = null; this.last = null; this.lastTime = -99; this.ready = 0;
    this.reticle = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const t = mesh(GEO.box, 0x4dff66, { parent: this.reticle, emissive: 0.8, outline: false });
      t.scale.set(0.08, 0.25, 0.02);
      const a = (i * Math.PI) / 2; t.position.set(Math.sin(a) * 0.45, Math.cos(a) * 0.45, 0); t.rotation.z = -a;
    }
    this.reticle.visible = false; scene.add(this.reticle);
  }
  tick(head, player, pressed, now) {
    const hp = head.getWorldPosition(new THREE.Vector3());
    if (player.state !== 'homing') this.candidate = this.find(head, hp, player, now);
    const show = !!this.candidate && player.state !== 'homing';
    this.reticle.visible = show;
    if (show) {
      const pt = this.candidate.point(new THREE.Vector3());
      this.reticle.position.copy(pt);
      this.reticle.scale.setScalar(Math.min(3, Math.max(0.5, hp.distanceTo(pt) * 0.08)));
      this.reticle.lookAt(hp); this.reticle.rotateZ(now * 1.6);
    }
    // riding a bullet? homing sends the BOARD at the target instead of you (SURF STRIKE)
    const board = player.surfing && player.board;
    if (pressed && board && this.candidate && now >= this.ready && this.candidate.ref !== board) {
      board.seekTarget(this.candidate, now); this.last = this.candidate; this.lastTime = now; this.ready = now + 0.35;
      player.onEvent('surfstrike'); return;
    }
    if (pressed && this.candidate && now >= this.ready && player.beginHoming(this.candidate)) {
      this.last = this.candidate; this.lastTime = now; this.ready = now + 0.95;
    }
  }
  find(head, hp, player, now) {
    // Combo lock still closes distance, but leaves sword-range exchanges to melee.
    const tnow = performance.now() / 1000;
    const pt = new THREE.Vector3();
    for (const t of homingTargets) {
      const f = t.ref;
      if (t.kind !== 'opponent' || t.dead || !f || f.arenaOut || f.team === player.team) continue;
      if (t === this.last && now - this.lastTime < 1.05) continue;
      if (f.comboUntil > tnow && f.comboBy && f.comboBy.team === player.team) {
        const d = t.point(pt).distanceTo(hp);
        if (d >= 4.5 && d < 40) return t;
      }
    }
    const fwd = head.getWorldDirection(new THREE.Vector3());
    const maxAng = THREE.MathUtils.degToRad(28);
    let best = null, bestScore = Infinity;
    const to = new THREE.Vector3();
    for (const t of homingTargets) {
      if (t.dead || t.owner === player || (player.board && t.ref === player.board && player.surfing)) continue;
      if (t.kind === 'opponent' && (!t.ref || t.ref.arenaOut || t.ref.team === player.team)) continue;
      if (t === this.last && now - this.lastTime < 1.05) continue;
      t.point(pt); to.subVectors(pt, hp);
      const d = to.length();
      const minDistance = t.kind === 'opponent' ? 4.5 : 1.5;
      if (d < minDistance || d > t.range) continue;
      const ang = fwd.angleTo(to);
      if (ang > maxAng) continue;
      const score = ang / maxAng + (d / t.range) * 0.6;
      if (score >= bestScore) continue;
      const own = (c) => c !== t.col && !(t.ref && (c.tags.body === t.ref || c.tags.trampoline === t.ref || c.tags.projectile === t.ref)) && !c.tags.projectile;
      const hit = P.raycast(hp, to.clone().divideScalar(d), d - 1.0, own, 0.5);
      if (hit) continue; // line of sight blocked
      best = t; bestScore = score;
    }
    return best;
  }
}

// ---------------------------------------------------------------- Blaster (right hand)
export class Blaster {
  constructor(game, hand) {
    this.game = game; this.hand = hand;
    this.obj = new THREE.Group(); hand.obj.add(this.obj);
    const body = mesh(GEO.box, 0x26ccdf, { parent: this.obj }); body.scale.set(0.06, 0.08, 0.2); body.position.set(0, 0.02, -0.06);
    const barrel = mesh(GEO.cyl, 0xffcc1a, { parent: this.obj }); barrel.scale.set(0.05, 0.06, 0.05); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.04, -0.19);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0.04, -0.25); this.obj.add(this.muzzle);
    this.chargeBall = mesh(GEO.lowSphere, ORB.color, { parent: this.muzzle, emissive: 0.6 }); this.chargeBall.scale.setScalar(0.001);
    this.press = 0; this.charging = false; this.orbReady = 0; this.burst = 0; this.nextBurst = 0;
  }
  tick(h, canFire, now) {
    this.obj.visible = canFire;
    if (!canFire) { this.charging = false; this.chargeBall.scale.setScalar(0.001); return; }
    if (h.trigger.pressed) { this.charging = true; this.press = now; this.burst = 3; this.nextBurst = now; }
    if (this.burst > 0 && now >= this.nextBurst) {
      const s = new THREE.Vector3((Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.04, 0);
      this.fire(BOLT, s, now); this.burst--; this.nextBurst = now + 0.07;
    }
    const held = now - this.press, avail = now >= this.orbReady;
    this.chargeBall.scale.setScalar(this.charging && avail && held > 0.4 ? Math.min(0.25, (held - 0.4) * 0.4 + 0.08) : 0.001);
    if (this.charging && h.trigger.released) {
      this.charging = false;
      if (held > 0.4 && avail) {
        const p = this.fire(ORB, null, now);
        p.pos.addScaledVector(this.dir(new THREE.Vector3(), null), ORB.radius);
        this.orbReady = now + 1.2;
        this.hand.pulse(0.8, 120); play('orb', p.pos);
        recoil(this.game.player, this.dir(new THREE.Vector3(), null), [4, 7]); // heavy orb kicks you back
      }
    }
  }
  dir(out, spread) {
    out.set(0, 0, -1);
    if (spread) out.add(spread);
    return out.applyQuaternion(this.muzzle.getWorldQuaternion(new THREE.Quaternion())).normalize();
  }
  fire(cfg, spread, now) {
    const g = this.game, pl = g.player;
    const pos = this.muzzle.getWorldPosition(new THREE.Vector3());
    const vel = this.dir(new THREE.Vector3(), spread).multiplyScalar(cfg.speed).addScaledVector(pl.vel, 0.5);
    const p = spawn(cfg, pos, vel, pl.team, pl, now);
    if (g.overdrive.active) p.bonus = 1.25;
    this.hand.pulse(0.3, 30);
    if (cfg === BOLT) play('pew', pos, 0.5);
    return p;
  }
}
