// Everything a hand does. Priority each frame:
//  holding projectile -> charge/aim/release (redirect or surf-deploy)
//  holding object     -> carry or anchor (move yourself)
//  empty: guard (open hand + trigger, left) | catch (grip within 0.3s) | grab | swat | fist punch | force-pull
import * as THREE from '../vendor/three.module.min.js?v=12150609';
import * as P from './physics.js?v=12150609';
import { GEO, mesh, basic } from './gfx.js?v=12150609';
import { active as projectiles, pushback } from './projectiles.js?v=12150609';
import { bodies } from './world.js?v=12150609';
import { fighters } from './combat.js?v=12150609';
import { impact } from './fx.js?v=12150609';
import { play } from './sfx.js?v=12150609';

const HIST = 5;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();

export class Hand {
  constructor(game, isLeft) {
    this.game = game; this.isLeft = isLeft; this.side = isLeft ? 'left' : 'right';
    this.obj = new THREE.Group();
    this.vel = new THREE.Vector3(); this.angVel = new THREE.Vector3();
    this.hist = Array.from({ length: HIST }, () => ({ p: new THREE.Vector3(), t: 0 })); this.hi = 0;
    this.lastQuat = new THREE.Quaternion();
    this.heldProj = null; this.heldBody = null; this.anchored = false; this.pulling = null; this.climbCol = null; this.climbLocal = new THREE.Vector3();
    this.anchorLocal = new THREE.Vector3(); this.objLocalPos = new THREE.Vector3(); this.objLocalQuat = new THREE.Quaternion();
    this.gripTime = -99; this.punchReady = 0; this.chargeT = 0; this.punchCharged = false;
    // trajectory preview
    this.trajPts = new Float32Array(24 * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.trajPts, 3));
    this.traj = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.15, gapSize: 0.1 }));
    this.traj.frustumCulled = false; this.traj.visible = false;
    game.scene.add(this.traj);
    if (isLeft) {
      this.guardDisc = new THREE.Mesh(GEO.cyl, basic(0x80e6ff, 0.45));
      this.guardDisc.scale.set(0.5, 0.01, 0.5); this.guardDisc.rotation.x = Math.PI / 2; this.guardDisc.position.z = -0.08;
      this.guardDisc.visible = false; this.obj.add(this.guardDisc);
    }
  }

  get team() { return this.game.player.team; }
  get holding() { return !!(this.heldProj || this.heldBody || this.climbCol); }
  get guarding() { return this.isLeft && !this.game.settings.dual && !this.in.grip.held && this.in.trigger.held && !this.holding; }
  forward(out) { return out.set(0, 0, -1).applyQuaternion(this.obj.getWorldQuaternion(_q)); }
  worldPos(out) { return this.obj.getWorldPosition(out); }
  holdPoint(out) { return this.worldPos(out).addScaledVector(this.forward(_c), 0.05); }
  label() {
    if (this.heldProj) return `HOLD ${this.heldProj.cfg.name} c${this.heldProj.charge.toFixed(1)}`;
    if (this.heldBody) return this.anchored ? 'ANCHOR' : 'CARRY';
    if (this.climbCol) return 'CLIMB';
    if (this.pulling) return 'PULL';
    if (this.guarding) return 'GUARD';
    return this.in.grip.held ? (this.punchCharged ? 'FIST*' : 'FIST') : 'open';
  }
  pulse(a, ms) { this.game.input.pulse(this.side, a, ms); }

  tick(input, dt, now) {
    this.in = input; this.now = now;
    this.trackVelocity(dt, now);
    if (input.grip.pressed) this.gripTime = now;
    this.traj.visible = false;
    if (this.guardDisc) this.guardDisc.visible = this.guarding;

    if (this.heldProj) return this.updateHeldProj(dt);
    if (this.heldBody) return this.updateHeldBody();
    if (this.climbCol) return this.updateClimb();
    if (this.guarding) return this.block();
    // Holding grip = ready to catch. A fast swing swats instead (handled below).
    if (input.grip.held && this.vel.length() < 2.2 && this.tryCatch()) return;
    if (input.grip.pressed && this.tryGrab()) return;
    const cmd = this.game.commander;
    if (input.grip.pressed && this.game.vr && cmd.hasTagged(this)) { cmd.send(this, this.worldPos(_a), this.forward(_b)); return; }
    if (cmd.tryTag(this)) return;
    this.trySwat();
    if (input.grip.held) { this.updateChargePunch(dt); this.tryPunch(); this.tryArmShot(); this.tryPull(); }
    else { this.pulling = null; this.chargeT = 0; }
  }

  trackVelocity(dt, now) {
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

  block() {
    const hp = this.worldPos(_a).addScaledVector(this.forward(_b), 0.08);
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      if (!p || p.state !== 'flying' || p.team === this.team || p.ridden) continue;
      if (P.segPointDist(p.prev, p.pos, hp) > 0.3 + p.radius) continue;
      if (p.cfg.mass !== 'light') this.game.player.vel.addScaledVector(_c.copy(p.vel).normalize(), pushback(p.cfg) * 0.8);
      impact(hp, 0x80e6ff, 'BLOCK', 0.6); play('block', hp); this.pulse(0.7, 60);
      p.pop();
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
      b.vel.copy(this.vel).multiplyScalar(1.3);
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
    if (this.in.trigger.held) {
      this.chargeT += dt;
      if (this.chargeT >= 0.6 && !this.punchCharged) { this.punchCharged = true; this.pulse(0.5, 100); }
    } else this.chargeT = 0;
  }

  // full fist (grip + trigger) + a hard forward punch that didn't connect = the fist rockets off (ARM SHOT)
  tryArmShot() {
    const a = this.game.armShots && this.game.armShots[this.side];
    if (!a || !this.game.vr || !this.in.trigger.held || this.now < this.punchReady) return;
    const hs = this.vel.length(), fwd = this.forward(_b);
    if (hs < 3 || this.vel.dot(fwd) < 2.4) return;
    const dir = _c.copy(this.vel).normalize().lerp(fwd, 0.5).normalize();
    if (a.fire(dir, this.now)) { this.punchReady = this.now + 0.4; this.punchCharged = false; this.chargeT = 0; }
  }

  // PUNCH MAGNET: swing at someone within ~4 m roughly in front of you and you lunge into them, so close
  // combat actually connects at this game's speeds. Your speed is matched to theirs + a shove toward them.
  magnet(hs, hp) {
    if (hs < 3 || this.now < (this.magnetReady || 0)) return;
    const pl = this.game.player, swing = _b.copy(this.vel).divideScalar(hs);
    const me = pl.center(new THREE.Vector3());
    let best = null, bestA = THREE.MathUtils.degToRad(50);
    for (const f of fighters) {
      if (f.team === this.team || f.dead) continue;
      const c = f.feet().clone(); c.y += (f.height || 1.6) * 0.55;
      const to = c.sub(me), d = to.length();
      if (d > 4.2 || d < 0.6) continue;
      const a = swing.angleTo(to); if (a < bestA) { bestA = a; best = { f, to, d }; }
    }
    if (!best) return;
    this.magnetReady = this.now + 0.5;
    const fv = best.f.vel || new THREE.Vector3();
    const lunge = best.to.normalize().multiplyScalar(Math.min(14, 6 + best.d * 2.5));
    pl.vel.copy(fv).add(lunge); pl.vel.y = Math.max(pl.vel.y, lunge.y + 1.5);
    if (pl.state === 'ground') pl.state = 'air';
    this.pulse(0.4, 30);
  }

  tryPunch() {
    const hs = this.vel.length();
    if (hs < 2 || this.now < this.punchReady) return;
    const hp = this.worldPos(_a);
    this.magnet(hs, hp);
    for (const f of fighters) {
      if (f.team === this.team) continue;
      if (P.capsulePointDist(f.feet(), f.radius, f.height, hp) > 0.3) continue;   // generous fist
      const mult = this.punchCharged ? 2.5 : 1;
      const dir = _b.copy(this.vel).divideScalar(hs).add(_c.set(0, 0.35, 0)).normalize();
      f.hit({ damage: Math.min(3 + hs * 1.2, 12) * mult, base: 4 * mult, growth: 8, dir: dir.clone(), point: hp.clone(), source: this.game.player });
      this.punchCharged = false; this.chargeT = 0; this.punchReady = this.now + 0.35;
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
