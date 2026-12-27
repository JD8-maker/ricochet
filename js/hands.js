// Everything a hand does. Priority each frame:
//  holding projectile -> charge/aim/release (redirect or surf-deploy)
//  holding object     -> carry or anchor (move yourself)
//  empty: catch (grip within 0.3s) | grab | swat | fist punch | force-pull
import * as THREE from '../vendor/three.module.min.js?v=12270555';
import * as P from './physics.js?v=12270555';
import { mesh } from './gfx.js?v=12270555';
import { active as projectiles, pushback, hooks } from './projectiles.js?v=12270555';
import { bodies } from './world.js?v=12270555';
import { fighters } from './combat.js?v=12270555';
import { impact } from './fx.js?v=12270555';
import { play } from './sfx.js?v=12270555';
import { bladeFor, BLADES } from './blades.js?v=12270555';
import { stun } from './combat.js?v=12270555';

const HIST = 5;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3(), _g = new THREE.Vector3(), _h = new THREE.Vector3(), _i = new THREE.Vector3(), _q = new THREE.Quaternion();

const TRAIL = 12;
export class Hand {
  constructor(game, isLeft) {
    this.game = game; this.isLeft = isLeft; this.side = isLeft ? 'left' : 'right';
    this.obj = new THREE.Group();
    this.vel = new THREE.Vector3(); this.angVel = new THREE.Vector3();
    this.hist = Array.from({ length: HIST }, () => ({ p: new THREE.Vector3(), t: 0 })); this.hi = 0;
    this.lastQuat = new THREE.Quaternion();
    this.heldProj = null; this.heldBody = null; this.anchored = false; this.pulling = null; this.climbCol = null; this.climbLocal = new THREE.Vector3();
    this.anchorLocal = new THREE.Vector3(); this.objLocalPos = new THREE.Vector3(); this.objLocalQuat = new THREE.Quaternion();
    this.gripTime = -99; this.punchReady = 0; this.chargeT = 0; this.punchCharged = false; this.chargeSpent = false;
    this.prevHandPos = new THREE.Vector3(); this.hasPrevHandPos = false;
    this.bladePrevPos = new THREE.Vector3(); this.bladePrevDir = new THREE.Vector3(0, 0, -1);
    this.bladePos = new THREE.Vector3(); this.bladeDir = new THREE.Vector3(0, 0, -1); this.bladeReady = false;
    this.slashReady = 0; this.slashUntil = 0; this.clankReady = 0; this.swinging = false;
    this.swing = 0; this.tipHist = Array.from({ length: 4 }, () => new THREE.Vector3()); this.tipDt = [0, 0, 0, 0]; this.tipI = 0; this.tipN = 0;
    // swing trail: the sheet the whole blade swept over the last dozen frames, bright at the edge, fading behind
    const tg = new THREE.BufferGeometry(), ti = [];
    for (let n = 0; n < TRAIL - 1; n++) for (let k = 0; k < 2; k++) { const a = n * 3 + k; ti.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 9), 3)); tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL * 9), 3)); tg.setIndex(ti);
    this.slash = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    this.trail = Array.from({ length: TRAIL }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), t: 0 })); this.trailN = 0; this.trailCol = new THREE.Color();
    this.slash.frustumCulled = false; this.slash.visible = false; game.scene.add(this.slash);
    // trajectory preview
    this.trajPts = new Float32Array(24 * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.trajPts, 3));
    this.traj = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.15, gapSize: 0.1 }));
    this.traj.frustumCulled = false; this.traj.visible = false;
    game.scene.add(this.traj);
  }

  get blade() { return this.holding ? null : bladeFor(this.game, this); }
  /** how far down the blade still cuts (a bit past the drawn tip, because VR arms lie) */
  bladeLen(B) { return 1.24 * B.reach; }
  get team() { return this.game.player.team; }
  get holding() { return !!(this.heldProj || this.heldBody || this.climbCol); }
  forward(out) { return out.set(0, 0, -1).applyQuaternion(this.obj.getWorldQuaternion(_q)); }
  worldPos(out) { return this.obj.getWorldPosition(out); }
  holdPoint(out) { return this.worldPos(out).addScaledVector(this.forward(_c), 0.05); }
  label() {
    if (this.heldProj) return `HOLD ${this.heldProj.cfg.name} c${this.heldProj.charge.toFixed(1)}`;
    if (this.heldBody) return this.anchored ? 'ANCHOR' : this.heldBody.debris ? 'SCRAP · THROW' : 'CARRY';
    if (this.climbCol) return 'CLIMB';
    if (this.pulling) return 'PULL';
    return this.in.grip.held ? (this.punchCharged ? 'FIST*' : 'FIST') : 'open';
  }
  pulse(a, ms) { this.game.input.pulse(this.side, a, ms); }

  tick(input, dt, now) {
    this.in = input; this.now = now;
    this.trackVelocity(dt, now);
    if (this.bladeReady) { this.bladePrevPos.copy(this.bladePos); this.bladePrevDir.copy(this.bladeDir); }
    this.worldPos(this.bladePos); this.forward(this.bladeDir).normalize();
    if (!this.bladeReady) { this.bladePrevPos.copy(this.bladePos); this.bladePrevDir.copy(this.bladeDir); this.bladeReady = true; }
    this.trackSwing(dt);
    this.updateTrail(now);
    if (input.grip.pressed) this.gripTime = now;
    this.traj.visible = false;
    if (this.drawing && !input.grip.held) this.drawing = false;

    if (this.game.commander?.menu) {
      if (this.heldProj) return this.updateHeldProj(dt);
      if (this.heldBody) return this.updateHeldBody();
      if (this.climbCol) return this.updateClimb();
      this.pulling = null;
      return;
    }

    if (this.heldProj) return this.updateHeldProj(dt);
    if (this.heldBody) {
      this.updateHeldBody();
      return;
    }
    if (this.climbCol) return this.updateClimb();
    if (this.game.holsters.grip(this)) return;
    if (this.drawing && !this.blade) return;   // still squeezing the thing you just pulled out
    if (this.game.shields.hand === this.side && !this.game.shields.fly) { if (input.grip.pressed && !this.game.shields.S.bubble && this.tryGrab()) return; this.game.shields.handTick(this, input, now); return; }
    // Holding grip = ready to catch. A fast swing swats instead (handled below).
    if (input.grip.held && this.vel.length() < 2.2 && this.tryCatch()) return;
    if (input.grip.pressed && this.tryGrab()) return;
    const cmd = this.game.commander;
    if (input.grip.pressed && this.game.vr && cmd.hasTagged(this)) { cmd.send(this, this.worldPos(_a), this.forward(_b)); return; }
    this.trySwat();
    // The LEFT hand is your close-combat hand: sword or fist, it hits when you swing it. No button needed.
    const melee = input.grip.held || (this.game.vr && (this.isLeft || !!this.blade || this.game.weapons.holstered)) && !this.game.inLobby;
    if (melee) { if (input.grip.held || !this.game.settings.dual) this.updateChargePunch(dt); this.tryPunch(); }
    if (input.grip.held) this.tryPull(); else this.pulling = null;
    if (!melee) { this.chargeT = 0; this.punchCharged = false; this.chargeSpent = false; }
  }

  /** Swing speed in YOUR play space, so sprinting, falling or snap-turning never counts as a swing, but a wrist flick does. */
  trackSwing(dt) {
    const B = this.blade, tip = this.tipHist[this.tipI = (this.tipI + 1) % 4];
    tip.set(0, 0, B ? -(0.08 + B.len) : -0.05).applyQuaternion(this.obj.quaternion).add(this.obj.position);
    this.tipDt[this.tipI] = dt; this.tipN = this.tipB === B ? Math.min(4, this.tipN + 1) : 1; this.tipB = B;
    let far = 0, t = 0;
    for (let k = 0; k < this.tipN - 1; k++) { const i = (this.tipI - k + 4) % 4, j = (i + 3) % 4; far += this.tipHist[i].distanceTo(this.tipHist[j]); t += this.tipDt[i]; }
    this.swing = t > 1e-4 ? far / t : 0;
  }

  trackVelocity(dt, now) {
    const previous = this.hist[this.hi];
    this.prevHandPos.copy(previous.p); this.hasPrevHandPos = previous.t > 0;
    this.hi = (this.hi + 1) % HIST;
    const h = this.hist[this.hi]; this.worldPos(h.p); h.t = now;
    const o = this.hist[(this.hi + 1) % HIST];
    const span = h.t - o.t;
    if (span > 1e-4 && o.t > 0) this.vel.copy(h.p).sub(o.p).divideScalar(span); else this.vel.set(0, 0, 0);
    const q = this.obj.getWorldQuaternion(_q);
    const dq = q.clone().multiply(this.lastQuat.clone().invert());
    const ang = 2 * Math.acos(Math.min(1, Math.abs(dq.w)));
    if (dt > 0 && ang > 1e-4) { const s = Math.sqrt(1 - dq.w * dq.w) || 1; this.angVel.set(dq.x / s, dq.y / s, dq.z / s).multiplyScalar((ang / dt) * Math.sign(dq.w || 1)); }
    else this.angVel.set(0, 0, 0);
    this.lastQuat.copy(q);
  }

  // ---------------------------------------------------- projectiles
  tryCatch() {
    const hp = this.holdPoint(_a);
    let best = null, bestD = Infinity;
    for (const p of projectiles) {
      if (p.state !== 'flying' || !p.cfg.canCatch || !p.canInteract || p.ridden) continue;
      if (p.owner === this.game.player && p.age < 0.25) continue;
      const r = 0.22 + p.cfg.catchBonus + p.vel.length() * 0.008;
      const d = P.segPointDist(p.prev, p.pos, hp);
      if (d < r && d < bestD) { best = p; bestD = d; }
    }
    if (!best) return false;
    this.heldProj = best;
    const incoming = best.vel.clone();
    best.catchBy(this, this.now);
    const pb = pushback(best.cfg);
    if (pb > 0) this.game.player.vel.addScaledVector(incoming.normalize(), pb);
    this.pulse(0.9, 100);
    this.game.overdrive.register('catch');
    impact(hp, best.cfg.color, 'CATCH!', 0.6);
    play('catch', hp);
    return true;
  }

  surfGesture(p) { return p.cfg.canRide && this.forward(_b).y < -0.6; }

  releaseVelocity(p, out) {
    const pl = this.game.player;
    const hv = _b.copy(this.vel).addScaledVector(pl.vel, -0.5);
    const hs = hv.length();
    const aim = this.forward(out);
    if (hs > 2 && hv.dot(aim) > 0.3 * hs) aim.lerp(hv.divideScalar(hs), 0.6).normalize(); // only trust hand motion that roughly goes where you point
    this.aimAssist(aim, 8);
    let speed = Math.min(Math.max(p.cfg.speed * 1.1, hs * 3), p.cfg.speed * 1.8);
    if (this.game.overdrive.active) speed *= 1.15;
    return aim.multiplyScalar(speed).addScaledVector(pl.vel, 0.5);
  }

  updateHeldProj(dt) {
    const p = this.heldProj;
    const hp = this.holdPoint(_a).addScaledVector(this.forward(_b), p.radius * 0.8);
    p.heldTick(hp, dt);
    if (p.cfg.canCharge) this.pulse(0.1 + p.charge * 0.2, dt * 1000);
    this.drawTrajectory(p);
    if (this.in.grip.released || p.holdTime > p.cfg.maxHold) this.releaseProj();
  }

  releaseProj() {
    const p = this.heldProj; this.heldProj = null;
    if (this.surfGesture(p)) {
      p.deployAsBoard(this.game.player, this.now);
      this.game.overdrive.register('surf');
      impact(p.pos, p.cfg.color, 'SURF!', 0.8);
      play('boing', p.pos);
    } else {
      p.release(this.releaseVelocity(p, new THREE.Vector3()), this.team, this.game.player, this.now);
      if (this.game.overdrive.active) p.bonus = 1.25;
      this.game.overdrive.register('redirect');
      play('whoosh', p.pos, 0.6);
    }
    this.pulse(0.6, 60);
  }

  drawTrajectory(p) {
    this.traj.visible = true;
    const pts = this.trajPts;
    if (this.surfGesture(p)) {
      const feet = this.game.player.pos;
      for (let i = 0; i < 24; i++) { _c.lerpVectors(p.pos, feet, i / 23); pts.set([_c.x, _c.y, _c.z], i * 3); }
    } else {
      const v = this.releaseVelocity(p, new THREE.Vector3()), pos = _d.copy(p.pos);
      for (let i = 0; i < 24; i++) { pts.set([pos.x, pos.y, pos.z], i * 3); v.y -= p.cfg.gravity * 0.05; pos.addScaledVector(v, 0.05); }
    }
    this.traj.geometry.attributes.position.needsUpdate = true;
    this.traj.computeLineDistances();
  }

  trySwat() {
    const B = this.blade, hs = B ? Math.max(this.vel.length(), this.swing) : this.vel.length();
    const guard = !!B && (this.in.grip.held || !!B.deflect);       // grip + sword = GUARD: bullets that touch the blade bounce off, swing or not
    if (hs < 2.2 && !guard) return;
    const hp = this.worldPos(_a);
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      if (!p || p.state !== 'flying' || !p.cfg.canReflect || !p.canInteract || p.ridden || p.team === this.team) continue;
      let gap = P.segPointDist(p.prev, p.pos, hp);
      if (B) for (let k = 1; k <= 4; k++) gap = Math.min(gap, P.segPointDist(p.prev, p.pos, _d.copy(hp).addScaledVector(this.bladeDir, (0.08 + B.len) * k / 4)));
      if (gap > 0.2 + p.radius) continue;
      const dir = _b;
      if (hs >= 2.2) dir.copy(this.vel).addScaledVector(this.bladeDir, 0.01).normalize(); else dir.copy(p.vel).negate().normalize();
      if (p.shooter && p.shooter.feet) {
        const toS = _c.copy(p.shooter.feet()).setY(p.shooter.feet().y + 1).sub(p.pos).normalize();
        if (dir.dot(toS) > (B ? (B.deflect ? -2 : 0.2) : 0.6)) dir.copy(toS);
      }
      this.aimAssist(dir, 6);
      const speed = Math.max(p.vel.length() * (hs < 2.2 ? (B && B.deflect ? 1.1 : 0.8) : 1.25), Math.min(hs, 9) * 4 * (hs < 2.2 ? 0 : 1));
      p.redirect(dir.clone().multiplyScalar(speed), this.team, this.game.player, this.now);
      this.pulse(1, 80);
      this.game.overdrive.register('redirect');
      impact(p.pos, p.cfg.color, B ? (hs < 2.2 ? 'BLOCK!' : 'DEFLECT!') : 'SWAT!', 0.7);
      play(B ? 'clang' : 'swat', hp);
    }
  }

  projectileGone(p) { if (this.heldProj === p) this.heldProj = null; }

  aimAssist(dir, maxDeg) {
    const origin = this.worldPos(_c);
    let best = null, bestAng = THREE.MathUtils.degToRad(maxDeg);
    for (const f of fighters) {
      if (f.team === this.team) continue;
      const to = new THREE.Vector3().copy(f.feet()).setY(f.feet().y + f.height * 0.55).sub(origin);
      const a = dir.angleTo(to);
      if (a < bestAng) { bestAng = a; best = to.normalize(); }
    }
    if (best) dir.lerp(best, 0.7).normalize();
    return dir;
  }

  // ---------------------------------------------------- objects
  tryGrab() {
    const hp = this.worldPos(_a);
    let best = null, bestD = Infinity;
    for (const b of bodies) {
      if (b.heldBy && b.heldBy !== this && !b.anchor) { /* steal from other hand allowed */ }
      const tmp = { n: new THREE.Vector3(), depth: 0 };
      if (P.sphereContact(b.col, hp, 0.15, tmp) && 0.15 - tmp.depth < bestD) { best = b; bestD = 0.15 - tmp.depth; }
    }
    if (!best) {   // forgiving reach: anything small within ~0.55 m of the hand still counts
      for (const b of bodies) {
        if (b.anchor || b.mass > 25) continue;
        const d = b.pos.distanceTo(hp) - b.radius;
        if (d < 0.55 && d < bestD) { best = b; bestD = d; }
      }
    }
    if (!best) return this.tryClimb(hp);
    this.grab(best);
    return true;
  }

  // ---------------------------------------------------- climbing
  // Grip any solid wall/ledge/platform (not trampolines, props or bullets) and your hand sticks to it:
  // pull down to climb up, push off to launch. Both hands = hand-over-hand.
  tryClimb(hp) {
    const hit = P.overlapSphere(hp, 0.13, (c) => !c.tags.trampoline && !c.tags.projectile && !c.tags.body && !c.tags.rideable);
    if (!hit) return false;
    this.climbCol = hit.col;
    this.climbLocal.copy(hp).sub(P.colliderCenter(hit.col, _c));
    this.game.player.beginAnchor();
    this.game.player.onEvent('climb');
    this.pulse(0.6, 40);
    return true;
  }

  updateClimb() {
    const anchorWorld = P.colliderCenter(this.climbCol, _a).add(this.climbLocal);
    this.game.player.addAnchorDelta(anchorWorld.sub(this.worldPos(_b)));
    if (!this.in.grip.held) this.endClimb();
  }

  endClimb() { if (!this.climbCol) return; this.climbCol = null; this.game.player.endAnchor(); }

  grab(b) {
    this.pulling = null;
    this.heldBody = b;
    this.anchored = b.anchor || b.mass > 25;
    const hp = this.worldPos(_a);
    if (this.anchored) {
      this.anchorLocal.copy(hp).sub(b.pos);
      this.game.player.beginAnchor();
    } else {
      if (b.heldBy && b.heldBy !== this) b.heldBy.forceRelease();
      b.heldBy = this;
      const inv = this.obj.getWorldQuaternion(_q).clone().invert();
      this.objLocalPos.copy(b.pos).sub(hp).applyQuaternion(inv);
      this.objLocalQuat.copy(inv).multiply(b.mesh.quaternion);
    }
    this.pulse(0.5, 50); play('grab', hp, 0.6);
  }

  updateHeldBody() {
    const b = this.heldBody;
    if (this.anchored) {
      const anchorWorld = _a.copy(b.pos).add(this.anchorLocal);
      this.game.player.addAnchorDelta(anchorWorld.sub(this.worldPos(_b)));
      if (!this.in.grip.held) { this.heldBody = null; this.anchored = false; this.game.player.endAnchor(); }
      return;
    }
    const q = this.obj.getWorldQuaternion(_q);
    b.target = b.target || new THREE.Vector3();
    b.target.copy(this.objLocalPos).applyQuaternion(q).add(this.worldPos(_a));
    b.targetQuat = (b.targetQuat || new THREE.Quaternion()).copy(q).multiply(this.objLocalQuat);
    if (!this.in.grip.held) this.forceRelease();
  }

  forceRelease() {
    const b = this.heldBody; if (!b) return;
    if (this.anchored) this.game.player.endAnchor();
    else {
      b.heldBy = null; b.target = null;
      b.vel.copy(this.vel).multiplyScalar(1.25).addScaledVector(this.game.player.vel, 0.35).clampLength(0, 50);
      b.spin.copy(this.angVel);
      b.thrownTime = this.now; b.lastRelease = this.now; b.throwerTeam = this.team;
    }
    this.heldBody = null; this.anchored = false;
  }

  tryPull() {
    if (this.now - this.gripTime < 0.25 || this.vel.length() > 1.5) { this.pulling = null; return; }
    const hp = this.worldPos(_a);
    if (!this.pulling) {
      const dir = this.forward(_b);
      const hit = P.raycast(hp, dir, 18, (c) => !!c.tags.body || (!c.tags.projectile && !c.tags.skipRay), 0.4);
      if (hit && hit.col.tags.body && hit.col.tags.body.pullable && !hit.col.tags.body.heldBy) this.pulling = hit.col.tags.body;
      if (!this.pulling) return;
    }
    const b = this.pulling;
    const to = _c.copy(hp).sub(b.pos);
    b.vel.lerp(to.clone().normalize().multiplyScalar(12), 0.5);
    b.lastRelease = this.now;
    if (this.game.debugVisible) this.game.debugLine(hp, b.pos, 0x00ffff);
    if (to.length() < 0.6) this.grab(b);
  }

  // ---------------------------------------------------- melee
  updateChargePunch(dt) {
    if (!this.isLeft && !this.game.weapons.holstered) return;
    if (!this.in.trigger.held) { this.chargeT = 0; this.punchCharged = false; this.chargeSpent = false; return; }
    if (this.chargeSpent) return;
    this.chargeT += dt;
    if (this.chargeT >= 0.6 && !this.punchCharged) {
      this.punchCharged = true; this.pulse(0.65, 120);
      const at = this.worldPos(_a); impact(at, 0xffd23a, 'CHARGED!', 0.65); play('whoosh', at, 0.35);
    }
  }

  // full fist (grip + trigger) + a hard forward punch that didn't connect = the fist rockets off (ARM SHOT)
  tryArmShot() {
    const a = this.game.armShots && this.game.armShots[this.side];
    if (!a || !this.game.vr || !this.in.trigger.held || this.now < this.punchReady) return;
    const hs = this.vel.length(), fwd = this.forward(_b);
    if (hs < 3 || this.vel.dot(fwd) < 2.4) return;
    const dir = _c.copy(this.vel).normalize().lerp(fwd, 0.5).normalize();
    if (a.fire(dir, this.now)) { this.punchReady = this.now + 0.4; this.punchCharged = false; this.chargeSpent = this.in.trigger.held; this.chargeT = 0; }
  }

  // CHARGED IMPACT LUNGE: a deliberate, aimed haymaker can carry your momentum into close range.
  magnet(hs, hp) {
    if (!this.punchCharged || hs < 3.2 || this.now < (this.magnetReady || 0)) return null;
    const pl = this.game.player, swing = _b.copy(this.vel).divideScalar(hs);
    const me = pl.center(new THREE.Vector3());
    let best = null, bestA = THREE.MathUtils.degToRad(35);
    for (const f of fighters) {
      if (f.team === this.team || f.dead) continue;
      const c = f.feet().clone(); c.y += (f.height || 1.6) * 0.55;
      const to = c.sub(me), d = to.length();
      if (d > 3.6 || d < 0.6) continue;
      const a = swing.angleTo(to); if (a < bestA) { bestA = a; best = { f, to, d }; }
    }
    if (!best) return null;
    this.magnetReady = this.now + 1.2;
    const lunge = best.to.normalize().multiplyScalar(Math.min(9, 4 + best.d * 1.35));
    lunge.y += 1.2;
    pl.vel.add(lunge).addScaledVector(best.f.vel || _g.set(0, 0, 0), 0.2).clampLength(0, 42);
    if (pl.state === 'ground') pl.state = 'air';
    this.pulse(0.7, 70); impact(hp, 0xffbb32, 'IMPACT DASH!', 0.75); play('whoosh', hp, 0.6);
    return best;
  }

  drawSwordTrail(charged = this.punchCharged) {
    this.trailCol.set(charged ? 0xffd16b : this.blade && this.blade.glow ? this.blade.color : 0x8cdcff); this.slashUntil = this.now + 0.16;
  }
  updateTrail(now) {
    const B = this.blade, T = this.trail, on = B && (this.swing > 2.2 || now < this.slashUntil);
    if (this.trailN && T[0].a.distanceToSquared(this.bladePos) > 4) this.trailN = 0;   // teleported
    if (on) {
      if (now >= this.slashUntil) this.trailCol.set(B.glow ? B.color : 0x8cdcff);
      const t = T.pop(); T.unshift(t); t.t = now; t.a.copy(this.bladePos).addScaledVector(this.bladeDir, 0.12); t.b.copy(this.bladePos).addScaledVector(this.bladeDir, 0.08 + B.len);
      this.trailN = Math.min(TRAIL, this.trailN + 1);
    }
    while (this.trailN && now - T[this.trailN - 1].t > 0.15) this.trailN--;
    this.slash.visible = this.trailN > 1; if (!this.slash.visible) return;
    const p = this.slash.geometry.attributes.position, c = this.slash.geometry.attributes.color, k = this.trailCol;
    for (let i = 0; i < TRAIL; i++) {
      const t = T[Math.min(i, this.trailN - 1)], f = Math.max(0, 1 - i / (this.trailN - 1)), g = f * f * 0.4, j = i * 3;
      p.setXYZ(j, t.a.x, t.a.y, t.a.z); _e.lerpVectors(t.a, t.b, 0.88); p.setXYZ(j + 1, _e.x, _e.y, _e.z); p.setXYZ(j + 2, t.b.x, t.b.y, t.b.z);
      c.setXYZ(j, 0, 0, 0); c.setXYZ(j + 1, k.r * g, k.g * g, k.b * g); c.setXYZ(j + 2, f * 0.75, f * 0.75, f * 0.75);
    }
    p.needsUpdate = c.needsUpdate = true;
  }

  tryPunch() {
    const linearSpeed = this.vel.length(), B = this.blade, sword = !!B, held = this.in.grip.held;
    const hs = sword ? this.swing : held ? linearSpeed : this.swing;
    // desktop: looking around swings the camera-mounted hand, so only the F punch / a held grip counts there (tick() already checks)
    if (hs < (sword ? 2.2 : held ? 2 : 2.6)) { this.swinging = false; return; }
    const hp = this.worldPos(_a);
    if (sword) {
      if (!this.swinging) { this.swinging = true; play(B.glow === 2 ? 'hum' : 'swish', hp, Math.min(1, 0.35 + hs * 0.06)); this.pulse(0.2, 25); }
      this.game.arsenal.slashJump(this, B);
      if (this.now >= this.slashReady) { this.drawSwordTrail(); this.slashReady = this.now + 0.1; }
    }
    if (this.now < this.punchReady) return;
    const magnetTarget = this.punchCharged ? this.magnet(Math.max(hs, linearSpeed), hp) : null;
    if (sword) return this.cut(B, hs);
    for (const f of fighters) {
      if (f.team === this.team || f.dead) continue;
      let gap = Infinity;
      const start = this.hasPrevHandPos ? this.prevHandPos : hp, steps = this.hasPrevHandPos ? 4 : 1;
      for (let step = 0; step <= steps; step++) {
        _e.lerpVectors(start, hp, steps === 1 ? 1 : step / steps);
        gap = Math.min(gap, P.capsulePointDist(f.feet(), f.radius, f.height, _e));
      }
      const magnetHit = magnetTarget && magnetTarget.f === f && magnetTarget.d <= 1.6;
      if (gap > 0.3 && !magnetHit) continue;
      const charged = this.punchCharged, comboStage = this.nextCombo();
      const mult = [1, 1.12, 1.3][comboStage - 1] * (charged ? 2.5 : 1);
      const dir = _b.copy(this.vel).addScaledVector(this.bladeDir, 0.01).normalize().add(_c.set(0, 0.35, 0)).normalize();
      if (comboStage === 3) { dir.y = Math.max(dir.y, 0.72); dir.normalize(); }
      const assistMul = magnetHit && gap > 0.3 ? 0.8 : 1;
      f.hit({ damage: Math.min(3 + hs * 1.2, 12) * mult * assistMul, base: 4 * mult * assistMul, melee: true, growth: 8, dir: dir.clone(), point: hp.clone(), source: this.game.player });
      this.spendCharge(charged); this.punchReady = this.now + 0.35;
      if (charged) { impact(hp, 0xffbb32, 'HAYMAKER!', 1.2); this.game.player.addBoost(12); }
      else { impact(hp, comboStage === 3 ? 0xffd16b : 0xa9f8ff, ['JAB', 'CROSS', 'UPPERCUT!'][comboStage - 1], comboStage === 3 ? 1 : 0.65); play('punch', hp, comboStage === 3 ? 0.9 : 0.6); }
      this.pulse(1, 100);
      this.game.overdrive.register('hit');
      return;
    }
    this.shoveProps(hp, 0.12);
  }

  nextCombo() {
    const pl = this.game.player, stage = pl.meleeComboUntil > this.now ? (pl.meleeComboStage % 3) + 1 : 1;
    pl.meleeComboStage = stage; pl.meleeComboUntil = this.now + 0.9; pl.attackAnimUntil = this.now + 0.26;
    return stage;
  }
  spendCharge(charged) { this.punchCharged = false; this.chargeSpent = charged && this.in.trigger.held; this.chargeT = 0; }

  shoveProps(at, r, power = 1.5) {
    for (const b of bodies) {
      if (b.anchor || b.heldBy) continue;
      const tmp = { n: new THREE.Vector3(), depth: 0 };
      if (!P.sphereContact(b.col, at, r, tmp)) continue;
      const v = _b.copy(this.vel); if (this.blade) v.addScaledVector(this.cutDir(_g), this.swing * 0.6);
      b.vel.addScaledVector(v, power * Math.min(1, 6 / b.mass));
      b.thrownTime = this.now; b.throwerTeam = this.team;
      this.punchReady = this.now + 0.35; this.pulse(0.6, 50); play(this.blade ? 'clang' : 'punch', at, 0.5);
      return true;
    }
    return false;
  }

  /** which way the edge is travelling */
  cutDir(out) {
    out.copy(this.bladePos).addScaledVector(this.bladeDir, 0.9).sub(this.bladePrevPos).addScaledVector(this.bladePrevDir, -0.9);
    if (out.lengthSq() < 1e-5) out.copy(this.vel);
    if (out.lengthSq() < 1e-5) out.copy(this.bladeDir);
    return out.normalize();
  }

  /** One frame of a sword swing. The whole sheet of space between last frame's blade and this frame's blade cuts. */
  cut(B, hs) {
    const g = this.game, len = this.bladeLen(B), solid = 0.08 + B.len;
    const travel = this.bladePos.distanceTo(this.bladePrevPos) + this.bladeDir.distanceTo(this.bladePrevDir) * len;
    const jumped = this.bladePos.distanceToSquared(this.bladePrevPos) > 9;   // teleported, don't slice the whole map
    const steps = jumped ? 0 : Math.min(12, Math.max(3, Math.ceil(travel / 0.18)));
    const charged = this.punchCharged; let stage = 0;
    const dir = this.cutDir(new THREE.Vector3()), launch = dir.clone().add(_c.set(0, 0.35, 0)).normalize();
    for (const f of fighters) {
      if (f.team === this.team || f.dead || f.active === false || f.arenaOut) continue;
      if (f.feet().distanceToSquared(this.bladePos) > 36) continue;
      let gap = Infinity; const at = _h;
      for (let s = 0; s <= steps && gap > 0.05; s++) {
        const t = steps ? s / steps : 1;
        _e.lerpVectors(this.bladePrevPos, this.bladePos, t); _f.lerpVectors(this.bladePrevDir, this.bladeDir, t).normalize();
        for (let k = 0; k <= 6; k++) {
          const d = P.capsulePointDist(f.feet(), f.radius, f.height, _d.copy(_e).addScaledVector(_f, 0.1 + (len - 0.1) * k / 6));
          if (d < gap) { gap = d; at.copy(_d); }
        }
      }
      if (gap > 0.22) continue;
      if (!stage) stage = this.nextCombo();
      const point = at.clone(), mult = [1, 1.12, 1.3][stage - 1] * (charged ? 1.85 : 1);
      const low = !f.isBoss && !f.isCore && f.health <= 24;   // nearly dead + a sword = finisher
      f.hit({ kind: 'blade', damage: Math.max(low ? f.health : 0, Math.min(6 + hs * 0.9, 16) * B.dmg * mult), base: 6 * B.kb * mult, melee: true, growth: 9, dir: launch.clone(), point: point.clone(), source: g.player });
      if (B.stun) stun(f, B.stun, this.now);
      if (B === BLADES.flamebrand) g.player.addBoost(8);
      impact(point, charged ? 0xffe17a : B.color, charged ? 'POWER SLASH!' : `SLASH x${stage}`, charged ? 1.1 : 0.8);
      play('slash', point, charged ? 1 : 0.85);
    }
    if (stage) {
      this.spendCharge(charged); this.punchReady = this.now + B.cd; g.hitStop(charged ? 0.09 : 0.05);
      if (charged) { g.player.vel.addScaledVector(this.bladeDir, 2.4); g.player.addBoost(14); }
      this.drawSwordTrail(charged); this.slashReady = this.now + 0.08; this.pulse(1, 110); g.overdrive.register('hit');
      return;
    }
    // nobody home: the blade still hits crates, block towers and walls
    const start = this.worldPos(_i);
    for (let k = 1; k <= 4; k++) if (this.shoveProps(_e.copy(start).addScaledVector(this.bladeDir, solid * k / 4), 0.1, 1)) return;
    if (this.now < this.clankReady) return;
    for (let k = 4; k >= 1; k--) {
      const p = _e.copy(start).addScaledVector(this.bladeDir, solid * k / 4);
      const hit = P.overlapSphere(p, 0.05, (c) => !c.tags.projectile && !c.tags.body && !c.tags.rideable);
      if (!hit) continue;
      const block = hit.col.tags.block; this.clankReady = this.now + 0.3;
      if (block && hooks.hitBlock) { hooks.hitBlock(block, 14 * B.dmg); this.punchReady = this.now + B.cd * 0.6; }
      impact(p.clone(), 0xffe9a0, null, 0.3); play(block ? 'slash' : 'clang', p, block ? 0.6 : 0.45); this.pulse(0.7, 45);
      return;
    }
  }
}
