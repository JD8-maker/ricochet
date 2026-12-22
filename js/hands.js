// Everything a hand does. Priority each frame:
//  holding projectile -> charge/aim/release (redirect or surf-deploy)
//  holding object     -> carry or anchor (move yourself)
//  empty: catch (grip within 0.3s) | grab | swat | fist punch | force-pull
import * as THREE from '../vendor/three.module.min.js?v=12220300';
import * as P from './physics.js?v=12220300';
import { mesh } from './gfx.js?v=12220300';
import { active as projectiles, pushback } from './projectiles.js?v=12220300';
import { bodies } from './world.js?v=12220300';
import { fighters } from './combat.js?v=12220300';
import { impact } from './fx.js?v=12220300';
import { play } from './sfx.js?v=12220300';
import { bladeFor, BLADES } from './blades.js?v=12220300';
import { stun } from './combat.js?v=12220300';

const HIST = 5;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3(), _g = new THREE.Vector3(), _h = new THREE.Vector3(), _i = new THREE.Vector3(), _q = new THREE.Quaternion();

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
    this.slashReady = 0; this.slashUntil = 0;
    const slashGeometry = new THREE.BufferGeometry();
    slashGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(42), 3));
    const slashIndices = [];
    for (let n = 0; n < 6; n++) slashIndices.push(n * 2, n * 2 + 1, n * 2 + 2, n * 2 + 1, n * 2 + 3, n * 2 + 2);
    slashGeometry.setIndex(slashIndices);
    this.slash = new THREE.Mesh(slashGeometry, new THREE.MeshBasicMaterial({ color: 0x8cf6ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    this.slashPoints = Array.from({ length: 7 }, () => new THREE.Vector3());
    this.slashDirs = Array.from({ length: 7 }, () => new THREE.Vector3());
    this.slash.frustumCulled = false; this.slash.visible = false; game.scene.add(this.slash);
    // trajectory preview
    this.trajPts = new Float32Array(24 * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.trajPts, 3));
    this.traj = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.15, gapSize: 0.1 }));
    this.traj.frustumCulled = false; this.traj.visible = false;
    game.scene.add(this.traj);
  }

  get blade() { return this.heldBody?.kind === 'sword' ? BLADES.katana : bladeFor(this.game, this); }
  get team() { return this.game.player.team; }
  get holding() { return !!(this.heldProj || this.heldBody || this.climbCol); }
  forward(out) { return out.set(0, 0, -1).applyQuaternion(this.obj.getWorldQuaternion(_q)); }
  worldPos(out) { return this.obj.getWorldPosition(out); }
  holdPoint(out) { return this.worldPos(out).addScaledVector(this.forward(_c), 0.05); }
  label() {
    if (this.heldProj) return `HOLD ${this.heldProj.cfg.name} c${this.heldProj.charge.toFixed(1)}`;
    if (this.heldBody) return this.anchored ? 'ANCHOR' : this.heldBody.kind === 'sword' ? 'SWORD · SWING' : this.heldBody.debris ? 'SCRAP · THROW' : 'CARRY';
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
    this.slash.visible = !!this.blade && now < this.slashUntil;
    if (this.slash.visible) this.slash.material.opacity = Math.max(0, (this.slashUntil - now) / 0.24) * 0.9;
    if (input.grip.pressed) this.gripTime = now;
    this.traj.visible = false;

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
      if (this.heldBody?.kind === 'sword' && input.grip.held) this.tryPunch();
      return;
    }
    if (this.climbCol) return this.updateClimb();
    // Holding grip = ready to catch. A fast swing swats instead (handled below).
    if (input.grip.held && this.vel.length() < 2.2 && this.tryCatch()) return;
    if (input.grip.pressed && this.tryGrab()) return;
    const cmd = this.game.commander;
    if (input.grip.pressed && this.game.vr && cmd.hasTagged(this)) { cmd.send(this, this.worldPos(_a), this.forward(_b)); return; }
    this.trySwat();
    if (input.grip.held) { this.updateChargePunch(dt); this.tryPunch(); this.tryPull(); }
    else { this.pulling = null; this.chargeT = 0; this.punchCharged = false; this.chargeSpent = false; }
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
    const hs = this.vel.length();
    if (hs < 2.2) return;
    const hp = this.worldPos(_a);
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      if (!p || p.state !== 'flying' || !p.cfg.canReflect || !p.canInteract || p.ridden || p.team === this.team) continue;
      if (P.segPointDist(p.prev, p.pos, hp) > 0.2 + p.radius) continue;
      const dir = _b.copy(this.vel).divideScalar(hs);
      if (p.shooter && p.shooter.feet) {
        const toS = _c.copy(p.shooter.feet()).setY(p.shooter.feet().y + 1).sub(p.pos).normalize();
        if (dir.dot(toS) > 0.6) dir.copy(toS);
      }
      this.aimAssist(dir, 6);
      const speed = Math.max(p.vel.length() * 1.25, hs * 4);
      p.redirect(dir.clone().multiplyScalar(speed), this.team, this.game.player, this.now);
      this.pulse(1, 80);
      this.game.overdrive.register('redirect');
      impact(hp, p.cfg.color, 'SWAT!', 0.7);
      play('swat', hp);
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
    if (!best) {   // forgiving reach: anything small within ~0.55 m of the hand (swords especially) still counts
      for (const b of bodies) {
        if (b.anchor || b.mass > 25) continue;
        const d = b.pos.distanceTo(hp) - (b.kind === 'sword' ? 0.35 : b.radius);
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
    if (!this.isLeft) return;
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
    const positions = this.slash.geometry.attributes.position.array;
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      _e.lerpVectors(this.bladePrevPos, this.bladePos, t);
      _f.lerpVectors(this.bladePrevDir, this.bladeDir, t).normalize();
      this.slashPoints[i].copy(_e).addScaledVector(_f, 1.25);
      this.slashDirs[i].copy(_f);
    }
    for (let i = 0; i < 7; i++) {
      const tangent = _g.subVectors(this.slashPoints[Math.min(6, i + 1)], this.slashPoints[Math.max(0, i - 1)]);
      const side = _h.crossVectors(tangent, this.slashDirs[i]);
      if (side.lengthSq() < 1e-4) side.crossVectors(tangent, _i.set(0, 0, 1));
      if (side.lengthSq() < 1e-4) side.crossVectors(tangent, _i.set(0, 1, 0));
      side.normalize();
      const width = 0.05 + 0.08 * Math.sin((i / 6) * Math.PI), center = this.slashPoints[i], j = i * 6;
      positions[j] = center.x + side.x * width; positions[j + 1] = center.y + side.y * width; positions[j + 2] = center.z + side.z * width;
      positions[j + 3] = center.x - side.x * width; positions[j + 4] = center.y - side.y * width; positions[j + 5] = center.z - side.z * width;
    }
    this.slash.geometry.attributes.position.needsUpdate = true;
    this.slash.geometry.computeBoundingSphere();
    this.slash.material.color.set(charged ? 0xffd16b : 0xa9f8ff);
    this.slashUntil = this.now + 0.24;
    this.slash.visible = true;
    this.slash.material.opacity = 0.95;
  }

  tryPunch() {
    const linearSpeed = this.vel.length();
    const B = this.blade, sword = !!B;
    const hs = sword ? Math.max(linearSpeed, this.angVel.length() * 0.9) : linearSpeed;
    if (hs < (sword ? 1 : 2) || this.now < this.punchReady) return;
    const hp = this.worldPos(_a), bladeDir = sword ? this.bladeDir : null;
    if (sword && this.now >= this.slashReady) { this.drawSwordTrail(); this.slashReady = this.now + 0.1; }
    const magnetTarget = sword || !this.punchCharged ? null : this.magnet(hs, hp);
    let swingDir = null;
    if (sword) {
      _e.copy(this.bladePrevPos).addScaledVector(this.bladePrevDir, 1.1);
      _f.copy(this.bladePos).addScaledVector(bladeDir, 1.1);
      swingDir = _g.copy(_f).sub(_e);
      if (swingDir.lengthSq() < 0.0025) swingDir.copy(this.vel);
      if (swingDir.lengthSq() < 0.0025) swingDir.copy(bladeDir);
      swingDir.normalize();
    }
    for (const f of fighters) {
      if (f.team === this.team || f.dead) continue;
      let gap = Infinity;
      if (sword) {
        for (let step = 0; step <= 4; step++) {
          const t = step / 4;
          _e.lerpVectors(this.bladePrevPos, this.bladePos, t);
          _f.lerpVectors(this.bladePrevDir, bladeDir, t).normalize();
          for (const reach of [0.16, 0.44, 0.72, 1.0, 1.24]) {
            const point = _c.copy(_e).addScaledVector(_f, reach * B.reach);
            gap = Math.min(gap, P.capsulePointDist(f.feet(), f.radius, f.height, point));
          }
        }
      } else {
        const start = this.hasPrevHandPos ? this.prevHandPos : hp;
        const steps = this.hasPrevHandPos ? 4 : 1;
        for (let step = 0; step <= steps; step++) {
          _e.lerpVectors(start, hp, steps === 1 ? 1 : step / steps);
          gap = Math.min(gap, P.capsulePointDist(f.feet(), f.radius, f.height, _e));
        }
      }
      const magnetHit = magnetTarget && magnetTarget.f === f && magnetTarget.d <= 1.6;
      if (sword ? gap > 0.34 : gap > 0.3 && !magnetHit) continue;
      const charged = this.punchCharged;
      const player = this.game.player;
      const comboStage = player.meleeComboUntil > this.now ? (player.meleeComboStage % 3) + 1 : 1;
      const comboMul = [1, 1.12, 1.3][comboStage - 1];
      player.meleeComboStage = comboStage; player.meleeComboUntil = this.now + 0.9; player.attackAnimUntil = this.now + 0.26;
      const mult = comboMul * (charged ? (sword ? 1.85 : 2.5) : 1);
      const dir = sword
        ? _b.copy(swingDir).add(_c.set(0, 0.35, 0)).normalize()
        : _b.copy(this.vel).divideScalar(linearSpeed).add(_c.set(0, 0.35, 0)).normalize();
      if (!sword && comboStage === 3) { dir.y = Math.max(dir.y, 0.72); dir.normalize(); }
      const assistMul = magnetHit && gap > 0.3 ? 0.8 : 1;
      const damage = sword ? Math.min(6 + hs * 1.25, 16) * B.dmg : Math.min(3 + hs * 1.2, 12);
      f.hit({ damage: damage * mult * assistMul, base: (sword ? 6 * B.kb : 4) * mult * assistMul, melee: true,
        growth: sword ? 9 : 8, dir: dir.clone(),
        point: sword ? this.bladePos.clone().addScaledVector(bladeDir, 0.55) : hp.clone(), source: this.game.player });
      this.punchCharged = false; this.chargeSpent = charged && this.in.trigger.held;
      this.chargeT = 0; this.punchReady = this.now + (sword ? B.cd : 0.35);
      if (sword && B.stun) stun(f, B.stun, this.now);
      if (sword && B === BLADES.flamebrand) this.game.player.addBoost(8);
      if (sword) {
        const strike = this.bladePos.clone().addScaledVector(bladeDir, 0.85);
        impact(strike, charged ? 0xffe17a : B.color, charged ? 'POWER SLASH!' : `SLASH x${comboStage}`, charged ? 1.1 : 0.8);
        if (charged) {
          this.game.player.vel.addScaledVector(bladeDir, 2.4);
          this.game.player.addBoost(14);
        }
        this.drawSwordTrail(charged); this.slashReady = this.now + 0.08;
      } else if (charged) {
        impact(hp, 0xffbb32, 'HAYMAKER!', 1.2);
        this.game.player.addBoost(12);
      } else { impact(hp, comboStage === 3 ? 0xffd16b : 0xa9f8ff, ['JAB', 'CROSS', 'UPPERCUT!'][comboStage - 1], comboStage === 3 ? 1 : 0.65); play('punch', hp, comboStage === 3 ? 0.9 : 0.6); }
      this.pulse(1, 100);
      this.game.overdrive.register('hit');
      return;
    }
    for (const b of bodies) {
      if (b.anchor || b.heldBy) continue;
      const tmp = { n: new THREE.Vector3(), depth: 0 };
      if (P.sphereContact(b.col, hp, 0.12, tmp)) {
        b.vel.addScaledVector(this.vel, 1.5 * Math.min(1, 6 / b.mass));
        b.thrownTime = this.now; b.throwerTeam = this.team;
        this.punchReady = this.now + 0.35; this.pulse(0.6, 50); play('punch', hp, 0.5);
        return;
      }
    }
  }
}
