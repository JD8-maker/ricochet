// Momentum motor: a persistent velocity bent by states. Same design as the Unity PlayerMotor.
import * as THREE from '../vendor/three.module.min.js?v=12252307';
import * as P from './physics.js?v=12252307';
import { stun } from './combat.js?v=12252307';
import { wheels, ride, leftGround, inAir, hopOn, R } from './ride.js?v=12252307';
import { GRAVITY, FALL_MUL, ENV, trampolineLaunch, nearestRail, railPoint, railTangent, gates, loops } from './world.js?v=12252307';
import { CHARS } from './characters.js?v=12252307';

export const T = {
  walk: 5, sprint: 9, groundAccel: 45, friction: 35, overspeedDecay: 3.5, overspeedTurn: 3, maxGroundAngleCos: Math.cos(50 * Math.PI / 180),
  jump: 7.5, maxFall: 45, coyote: 0.12, buffer: 0.12, airAccel: 16, airCap: 7, hitstunControl: 0.2,
  dash: 15, dashGravityPause: 0.15, dashCooldown: 0.25, airDashes: 2, groundDash: 16, groundDashCooldown: 0.6,
  boostDelay: 0.16, boostDrain: 45, boostRegenDelay: 0.5, airJumpMul: 0.92,
  glideFall: 2.2, glideSpeed: 13, glideDive: 12, glideTurn: 1.8, flipPop: 5, maxFlips: 2,
  slideMin: 6, slideBoost: 2.5, slideFriction: 2.5, slideMaxTime: 1.2, slideJumpBonus: 1.5,
  wallMin: 3.5, wallFloor: 9.5, wallGravity: 4, wallMaxSlip: 3, wallLift: 3.2, wallMaxTime: 3.2, wallCooldown: 0.35,
  wallJumpOut: 7, wallJumpUp: 8, maxWallJumps: 3,
  homingSpeed: 24, homingMaxTime: 1.2, anchorMax: 22, anchorFling: 1.15, radius: 0.3,
  // grind rails: catch radius, minimum + max grind speed, the rail's own push, jump-off bonus
  grindCatch: 0.85, grindMin: 12, grindMax: 75, grindPush: 3, grindJump: 1.08, railBoost: 32,
  // chain hops: jump within hopWindow of landing and you keep every bit of speed, plus a little more each hop
  hopWindow: 0.16, hopBonus: 0.6, hopMax: 8,
};

const UP = new THREE.Vector3(0, 1, 0);
const _zeroV = new THREE.Vector3();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();

// Tagged wall-run walls, plus any tall solid box/pillar (no props, pads, bullets or floors).
function wallable(col) {
  const t = col.tags; if (t.wallrun) return true;
  if (t.trampoline || t.projectile || t.body || t.rideable || t.lava || t.boostpad) return false;
  if (col.kind === 'box') return col.max.y - col.min.y > 2.2;
  if (col.kind === 'cyl') return col.y1 - col.y0 > 2.2 && col.r < 30;
  return false;
}
export class Player {
  constructor(spawn) {
    this.spawn = spawn.clone();
    this.root = new THREE.Group(); this.root.position.copy(spawn);
    this.rig = new THREE.Group(); this.root.add(this.rig);
    this.rig.rotation.y = 0; // spawn facing -Z (toward the dummy)
    this.vel = new THREE.Vector3();
    this.platformVel = new THREE.Vector3();
    this.groundNormal = new THREE.Vector3(0, 1, 0);
    this.wallNormal = new THREE.Vector3();
    this.state = 'air';
    this.height = 1.7; this.radius = T.radius; this.team = 0;
    this.statMul = 1; this.bonusDashes = 0;
    this.t = { grounded: -99, jumpPressed: -99, flipPressed: -99, dashGravityUntil: 0, dashReady: 0, homingReady: 0, hitstunUntil: 0, wallCooldownUntil: 0, wallContact: -99, landed: -99, railReady: 0, padReady: 0, surgeReady: 0, tornadoReady: 0 };
    this.rail = null; this.railS = 0; this.railDir = 1; this.grindSpeed = 0; this.lastRail = null; this.hopChain = 0; this.preVy = 0; this.skipMove = false;
    this.loopRoute = null; this.loopAngle = 0; this.loopDistance = 0; this.loopSpeed = 0;
    this.airDashes = 1; this.wallJumps = 0; this.wallRunTime = 0; this.slideTime = 0; this.homingTime = 0; this.homingStart = 0;
    this.lastWallCol = null; this.wallContactNormal = new THREE.Vector3(); this.wallContactCol = null;
    this.homingTarget = null; this.surfing = false; this.wasSurfing = false; this.gliding = false; this.flips = 0;
    this.anchorCount = 0; this.anchorSum = new THREE.Vector3(); this.anchorSamples = 0;
    this.onEvent = () => {}; this.onRespawn = () => {};
    this.contacts = [];
    this.damage = 0; this.maxHealth = 100; this.health = this.maxHealth; this.ringOuts = 0;
    this.boost = 100; this.boosting = false; this.dashHeld = 0; this.boostIdle = 0; this.airJumps = 1;
    this.meleeComboStage = 0; this.meleeComboUntil = 0; this.attackAnimUntil = 0;
    this.setCharacter(CHARS[0]);
  }

  setCharacter(c) {
    this.char = c; this.weight = c.weight; this.t.surgeReady = 0;
    this.refill();
    this.onEvent('character');
  }

  get pos() { return this.root.position; }
  get grounded() { return this.state === 'ground' || this.state === 'slide'; }
  get inHitstun() { return this.now < this.t.hitstunUntil; }
  center(out) { return out.copy(this.pos).setY(this.pos.y + this.height * 0.5); }
  feet() { return this.pos; }

  // ------------------------------------------------------------ step
  simulate(f, head, dt, now) {
    this.now = now;
    if (dt <= 0) return;
    dt = Math.min(dt, 0.05);
    this.jumped = false;
    this.jumpHeld = f.jump.held;
    if (f.jump.pressed) this.t.jumpPressed = now;
    if (this.crawling) f.flip.pressed = false;   // no backflips on your belly
    if (f.flip.pressed) this.t.flipPressed = now;

    this.roomscale(head);
    const wish = this.wishDir(f.move, head);
    // MANTLE: climbing / hanging on something and you hit JUMP -> let go and vault up and over the ledge
    if (this.state === 'anchor' && f.jump.pressed) {
      const fwd = wish.lengthSq() > 0.01 ? v2.copy(wish).setY(0).normalize() : this.headFlat(v2);
      if (this.onMantle) this.onMantle();
      this.anchorCount = 0; this.state = 'air'; this.t.grounded = -99; this.jumped = true;
      this.vel.set(fwd.x * 5, 10.5 * Math.sqrt(ENV.grav), fwd.z * 5);
      this.refill(); f.jump.pressed = false;
      this.onEvent('mantle');
    }
    const tornado = f.slide.pressed && f.dash.held && this.boost >= 28 && now >= this.t.tornadoReady &&
      !this.inHitstun && ['ground', 'slide', 'air', 'wall'].includes(this.state);

    this.platformVel.set(0, 0, 0); this.surfing = false;
    let rideable = null;
    const g = this.skate ? wheels(this) : this.probeGround(this.grounded ? 0.3 : 0.08); this.stick = f.move;
    let groundOk = false;
    if (g) {
      const tr = g.col.tags.trampoline;
      if (g.col.tags.lava) this.burn(g.col);
      else if (tr && this.state !== 'homing' && this.state !== 'anchor' && this.vel.y <= 0.5) this.launchTrampoline(tr);
      else if (g.n.y >= T.maxGroundAngleCos || (this.skate && g.col.kind === 'shape')) {
        groundOk = true;
        this.groundNormal.copy(g.n);
        this.platformVel.copy(g.col.vel);
        rideable = g.col.tags.rideable || null;
        this.board = rideable;
        this.onIce = !!g.col.tags.ice || ENV.slick;
        if (g.col.tags.boostpad) this.hitPad(g.col.tags.boostpad);
      }
    }
    if (this.state !== 'grind' && this.state !== 'loop' && !(rideable && rideable.seek)) this.tryGrind(groundOk);
    const rising = !(this.skate && groundOk) && this.vel.y - this.platformVel.y > 1;
    if ((this.state === 'air' || this.state === 'wall') && groundOk && !rising && !this.jumped) {
      if (ENV.bouncy && this.preVy < -5 && !this.stomping) {
        // BOUNCE HOUSE event: the floor throws you back up with 85% of your fall speed
        this.vel.y = -this.preVy * 0.85; this.jumped = true; this.onEvent('trampoline');
      } else if (this.char.special === 'rebound' && this.jumpHeld && this.preVy < -6 && !this.stomping) {
        this.vel.y = Math.min(36, Math.max(14, -this.preVy * 1.04)); this.refill(); this.t.grounded = -99; this.jumped = true; this.onEvent('trampoline');   // TRIXIE: the whole world is a trampoline
      } else {
        this.state = 'ground'; this.t.landed = this.now;
        if (this.preVy < -13) this.onEvent('slam');
        if (this.stomping) { this.stomping = false; this.onEvent('stomp'); }
      }
    }
    else if (this.grounded && !groundOk) { this.state = 'air'; if (this.skate) leftGround(this); }

    if (tornado) {
      const dir = v1.set(this.vel.x, 0, this.vel.z);
      if (dir.lengthSq() < 0.25) dir.copy(wish);
      if (dir.lengthSq() < 0.25) dir.copy(this.headFlat(v2));
      dir.normalize();
      this.vel.addScaledVector(dir, 7.5);
      this.vel.y = Math.max(this.vel.y, 5.5);
      this.state = 'air'; this.t.grounded = -99; this.jumped = true; this.gliding = false; this.stomping = false;
      this.boost -= 28; this.boostIdle = 0; this.t.tornadoReady = now + 2.5; this.t.tornadoUntil = now + 0.58;
      f.slide.pressed = false; f.slide.held = false;
      this.onEvent('tornado');
    }

    if (this.state === 'ground') this.tryStartLoop(groundOk);

    switch (this.state) {
      case 'ground': this.updateGround(f, wish, dt, rideable); break;
      case 'slide': this.updateSlide(wish, dt); break;
      case 'air': this.updateAir(f, wish, dt, head); break;
      case 'wall': this.updateWall(f, dt); break;
      case 'homing': this.updateHoming(dt); break;
      case 'anchor': this.updateAnchor(dt); break;
      case 'grind': this.updateGrind(f, dt); break;
      case 'loop': this.updateLoop(f, dt); break;
    }
    if (this.surfing && !this.wasSurfing) this.onEvent('surf');
    this.wasSurfing = this.surfing;

    if (this.state !== 'loop') this.updateBoost(f, wish, head, dt);
    if (ENV.turbo) this.boost = 100;
    this.preVy = this.vel.y;
    if (this.skipMove) this.skipMove = false; else this.move(dt);
    if (this.grounded && !this.jumped && !(this.skate && this.groundNormal.y < 0.98)) this.snap();
    this.checkGates();
    if (this.pos.y < ENV.killY) this.respawn();
  }

  // Marked Overpass loops take over the movement arc so gravity and collision response cannot
  // knock a runner off the inside. Entry remains skill-gated by line, direction, and speed.
  tryStartLoop(groundOk) {
    if (!groundOk || this.state !== 'ground' || this.inHitstun || this.now < (this.t.loopReadyAt || 0) || this.now - this.t.jumpPressed <= T.buffer) return false;
    for (const loop of loops) {
      const offset = v1.copy(this.pos).sub(loop.entry);
      const along = offset.dot(loop.forward), lane = offset.dot(loop.lateral);
      if (along < -1.0 || along > 0.9 || Math.abs(lane) > loop.width * 0.5 - this.radius) continue;
      const speed = this.vel.dot(loop.forward);
      if (speed < loop.minSpeed) continue;
      this.loopRoute = loop; this.loopDistance = 0; this.loopSpeed = speed;
      this.state = 'loop'; this.t.jumpPressed = -99; this.t.grounded = -99;
      this.boosting = false; this.onEvent('loopstart');
      return true;
    }
    return false;
  }

  updateLoop(f, dt) {
    const loop = this.loopRoute;
    if (!loop) { this.state = 'air'; return; }
    if (f.dash.held && this.boost > 0) {
      if (!this.boosting) this.onEvent('boost');
      this.boosting = true; this.boost = Math.max(0, this.boost - T.boostDrain * dt); this.boostIdle = 0;
      this.loopSpeed = Math.min(42, this.loopSpeed + 12 * dt);
    } else {
      this.boosting = false; this.boostIdle += dt;
      if (this.boostIdle > T.boostRegenDelay) this.boost = Math.min(100, this.boost + this.char.boostRegen * dt);
    }
    this.loopDistance += this.loopSpeed * dt;
    const at = Math.min(1, this.loopDistance / loop.length);
    const tangent = loop.curve.getTangentAt(at).normalize();
    const exitEarly = this.now - this.t.jumpPressed <= T.buffer && this.loopDistance > loop.radius * 0.65;
    const complete = this.loopDistance >= loop.length;
    if (exitEarly || complete) {
      this.pos.copy(loop.curve.getPointAt(at));
      this.vel.copy(tangent).multiplyScalar(this.loopSpeed);
      if (exitEarly) {
        this.vel.y = Math.max(this.vel.y + 2.5, 6.5); this.t.jumpPressed = -99; this.onEvent('loopjump');
      } else {
        this.pos.copy(loop.exit); this.t.landed = this.now; this.onEvent('loopexit');
      }
      this.loopRoute = null; this.state = exitEarly ? 'air' : 'ground'; this.t.loopReadyAt = this.now + 0.85;
      if (!exitEarly) this.t.grounded = this.now;
      this.skipMove = true; this.boosting = false;
      return;
    }
    this.pos.copy(loop.curve.getPointAt(at));
    this.vel.copy(tangent).multiplyScalar(this.loopSpeed);
    this.skipMove = true;
  }

  updateGround(f, wish, dt, rideable) {
    if (this.skate && !rideable) { ride(this, f, wish, dt); return; }
    this.t.grounded = this.now; this.refill();
    const vRel = v1.copy(this.vel).sub(this.platformVel); vRel.y = 0;
    if (this.hasBoard && !rideable && f.slide.pressed && vRel.length() < 3) { hopOn(this); return; }
    if (rideable) {
      this.surfing = true;
      vRel.multiplyScalar(Math.max(0, 1 - 20 * dt));
      rideable.onRidden(this, wish, dt);
    } else {
      const max = (f.sprint ? T.sprint : T.walk) * this.statMul * this.char.speed * ENV.speedMul;
      const fresh = this.now - this.t.landed < T.hopWindow; // just landed: friction waits so a quick hop keeps your speed
      const speed = vRel.length();
      if (fresh && speed > max) { /* hold your speed for the hop window */ }
      else if (speed > max + 0.1 && wish.lengthSq() > 0.01 && vRel.dot(wish) > 0) {
        const ns = Math.max(max, speed - T.overspeedDecay * (this.onIce ? 0.12 : 1) * dt);
        rotateTowards(vRel.divideScalar(speed), v2.copy(wish).normalize(), T.overspeedTurn * dt);
        vRel.multiplyScalar(ns);
      } else {
        // ice: barely any grip either way, so you keep whatever speed you brought (and can't stop)
        const rate = (wish.lengthSq() > 0.01 ? T.groundAccel : T.friction) * (this.onIce ? 0.08 : 1) * dt;
        moveTowards(vRel, v2.copy(wish).multiplyScalar(max), rate);
      }
      if (f.slide.pressed && vRel.length() >= T.slideMin) {
        this.state = 'slide'; this.slideTime = 0;
        vRel.addScaledVector(v2.copy(vRel).normalize(), T.slideBoost);
        this.onEvent('slide');
      }
    }
    if (!rideable && f.dash.pressed && this.now >= this.t.dashReady) {
      // ground dash: a burst along your stick (or where you look); overspeed decay bleeds it back off
      const dir = wish.lengthSq() > 0.01 ? v2.copy(wish).normalize() : this.headFlat(v2);
      vRel.copy(dir).multiplyScalar(Math.max(T.groundDash * this.statMul, vRel.length()));
      this.t.dashReady = this.now + T.groundDashCooldown;
      this.onEvent('dash');
    }
    this.alongGround(vRel);
    this.vel.copy(vRel).add(this.platformVel);
    if (this.wantsJump() || this.now - this.t.flipPressed <= 0.05) this.doJump(0); // flip on the ground = jump, then flip
  }

  updateSlide(wish, dt) {
    this.t.grounded = this.now; this.refill();
    this.slideTime += dt;
    const vRel = v1.copy(this.vel).sub(this.platformVel);
    const downhill = v2.set(0, -1, 0).projectOnPlane(this.groundNormal).multiplyScalar(GRAVITY * ENV.grav);
    vRel.addScaledVector(downhill, dt);
    const spd = Math.max(0, vRel.length() - T.slideFriction * dt);
    const dir = vRel.lengthSq() > 1e-4 ? vRel.normalize() : v3.set(0, 0, -1);
    if (wish.lengthSq() > 0.01) rotateTowards(dir, v3.copy(wish).normalize(), 1.2 * dt);
    dir.multiplyScalar(spd);
    this.alongGround(dir);
    this.vel.copy(dir).add(this.platformVel);
    const flat = downhill.lengthSq() < 1;
    if (spd < T.walk * 0.8 || (this.slideTime > T.slideMaxTime && flat)) this.state = 'ground';
    if (this.wantsJump()) this.doJump(T.slideJumpBonus);
  }

  updateAir(f, wish, dt, head) {
    if (this.skate) { if (f.dash.pressed || f.jump.pressed) this.vert = null; inAir(this, dt, wish); }
    const control = this.inHitstun ? T.hitstunControl : 1;
    const vh = v1.set(this.vel.x, 0, this.vel.z);
    if (wish.lengthSq() > 1e-4) {
      const cap = Math.max(vh.length(), T.airCap * this.statMul * this.char.speed);
      vh.addScaledVector(wish, T.airAccel * control * dt);
      if (vh.length() > cap) vh.setLength(cap);
    }
    this.vel.x = vh.x; this.vel.z = vh.z;
    const sp = this.char.special;
    // GROUND POUND: everybody has one. Click slide in the air. Jump or dash out of it if you aimed at a hole.
    const surges = sp === 'surge' && wish.lengthSq() > 1e-4 && this.boost >= 24 && this.now >= this.t.surgeReady;   // MAKO: stick pushed = surge, stick still = pound
    if (this.stomping && (f.dash.pressed || f.jump.pressed)) { this.stomping = false; this.vel.y = -6; }
    if (f.slide.pressed && !surges && !this.stomping && !this.inHitstun && (this.duelMul ?? 1) === 1 && !this.probeGround(1)) {
      this.stomping = true; this.gliding = false; this.vel.set(0, -38, 0); this.onEvent('stompstart');
    }
    if (sp === 'surge' && f.slide.pressed && !this.stomping && !this.inHitstun && this.boost >= 24 && this.now >= this.t.surgeReady) {
      const dir = v2.copy(wish);
      if (dir.lengthSq() < 1e-4) { head.getWorldDirection(v3); dir.copy(v3).setY(0); }
      if (dir.lengthSq() > 1e-4) {
        dir.normalize(); this.vel.addScaledVector(dir, 12);
        this.vel.y = Math.max(this.vel.y, -1) + 2.6;
        this.boost -= 24; this.boostIdle = 0; this.t.surgeReady = this.now + 1.15;
        this.onEvent('surge');
      }
    }
    if (this.stomping) { this.vel.set(0, Math.min(this.vel.y, -38), 0); return; }
    const falling = this.vel.y < 0 && f.jump.held && this.now - this.t.jumpPressed > 0.15;
    if (sp === 'float' && falling && !this.inHitstun) { this.vel.y += (-2.2 - this.vel.y) * Math.min(1, 8 * dt); this.floating = true; }
    else this.floating = false;
    if (sp === 'hover' && falling && this.boost > 0 && !this.inHitstun) {
      if (!this.hovering) this.onEvent('hover');
      this.hovering = true; this.boost = Math.max(0, this.boost - 22 * dt); this.boostIdle = 0;
      this.vel.y += (0.6 - this.vel.y) * Math.min(1, 6 * dt);
    } else this.hovering = false;
    if (this.now - this.t.flipPressed <= 0.3 && this.flips < T.maxFlips && !this.inHitstun) {
      this.flips++; this.t.flipPressed = -99; this.vel.y = Math.max(this.vel.y, 0) + T.flipPop; this.onEvent('flip');
    }
    // WHIRL: hold jump in the air = rotor flight (3 s per airtime, refilled on landing)
    if (sp === 'fly' && f.jump.held && this.now - this.t.jumpPressed > 0.2 && this.flyTime > 0 && !this.inHitstun) {
      if (!this.flying) this.onEvent('hover');
      this.flying = true; this.flyTime -= dt;
      this.vel.y += (5.5 - this.vel.y) * Math.min(1, 4 * dt);
    } else this.flying = false;
    // SABLE / GRIT: hold jump while falling = glide (slow fall, keeps forward speed)
    if ((sp === 'treasure' || sp === 'climb') && falling && !this.inHitstun) {
      this.vel.y += (-2.6 - this.vel.y) * Math.min(1, 7 * dt);
      const fw = head.getWorldDirection(new THREE.Vector3()).setY(0).normalize(), hs = Math.hypot(this.vel.x, this.vel.z);
      if (hs < 12) this.vel.addScaledVector(fw, (12 - hs) * Math.min(1, 3 * dt));
      this.floating = true;
    }
    // GRIT: hold jump against a wall = climb straight up it
    if (sp === 'climb' && f.jump.held && this.now - this.t.wallContact < 0.12 && !this.inHitstun) {
      const n = this.wallContactNormal;
      this.vel.set(-n.x * 2, 5.5, -n.z * 2); this.floating = true; this.climbing = true;
      this.refill();
    } else this.climbing = false;
    const wasGliding = this.gliding;
    this.gliding = f.glide && this.vel.y < 1 && !this.inHitstun && this.now >= this.t.dashGravityUntil;
    if (this.gliding) {
      if (!wasGliding) this.onEvent('glide');
      this.glide(head, dt);
      if (f.dash.pressed && this.airDashes > 0 && this.now >= this.t.dashReady) this.airDash(wish, head);
      if (this.wantsJump()) this.doJump(0); else if (this.now - this.t.jumpPressed <= T.buffer) this.tryAirJump();
      this.probeWallRun(); this.tryStartWallRun();
      return;
    }
    if (f.dash.pressed && !this.inHitstun && this.airDashes > 0 && this.now >= this.t.dashReady) this.airDash(wish, head);
    if (this.wantsJump()) this.doJump(0);
    else if (this.now - this.t.jumpPressed <= T.buffer && !this.tryWallJump()) this.tryAirJump();
    this.probeWallRun();
    this.tryStartWallRun();
    if (!this.floating && !this.hovering && !this.flying) this.gravity(dt);
  }

  updateWall(f, dt) {
    this.wallRunTime += dt;
    const c = this.center(v3);
    const probe = v4.copy(c).addScaledVector(this.wallNormal, -0.35);
    const hit = P.overlapSphere(probe, 0.36, wallable);
    if (!hit) { this.endWall(); return; }
    this.wallNormal.copy(hit.n).setY(0).normalize();
    const along = v1.copy(this.vel).projectOnPlane(this.wallNormal); along.y = 0;
    if (along.lengthSq() < 0.01) { this.endWall(); return; }
    let spd = along.length();
    spd += Math.sign(T.wallFloor * this.statMul - spd) * Math.min(Math.abs(T.wallFloor * this.statMul - spd), 1.5 * dt);
    const wm = this.char.special === 'wallmaster';
    const poweredClimb = f.dash.held && this.boost > 0 && !wm;
    if (poweredClimb) { this.boost = Math.max(0, this.boost - 18 * dt); this.boostIdle = 0; }
    const climbSpeed = poweredClimb ? 8.5 : T.wallLift;
    const vy = wm ? this.vel.y * Math.max(0, 1 - 3 * dt) : Math.max(this.vel.y - T.wallGravity * dt, climbSpeed);
    this.vel.copy(along.normalize().multiplyScalar(spd)).setY(vy).addScaledVector(this.wallNormal, -2);
    if (this.now - this.t.jumpPressed <= T.buffer) { this.wallRunJump(); return; }
    if (this.wallRunTime > T.wallMaxTime && !wm) this.endWall();
  }

  updateHoming(dt) {
    this.homingTime += dt;
    const ht = this.homingTarget;
    if (!ht || ht.dead || this.homingTime > T.homingMaxTime * 1.5) { this.homingTarget = null; this.state = 'air'; return; }
    const to = ht.point(v1).sub(this.center(v2));
    const dist = to.length();
    // Opponent homing keeps your current speed, but never escalates into an automatic combo lock.
    const spd = Math.max(T.homingSpeed * this.statMul, this.homingStart);
    if (dist <= ht.arriveRadius + this.radius + spd * dt) { this.arriveHoming(); return; }
    this.vel.copy(to).divideScalar(dist).multiplyScalar(spd);
  }

  updateAnchor(dt) {
    if (this.anchorSamples > 0) this.vel.copy(this.anchorSum).divideScalar(this.anchorSamples * dt).clampLength(0, T.anchorMax);
    else this.vel.multiplyScalar(Math.max(0, 1 - 10 * dt));
    this.anchorSum.set(0, 0, 0); this.anchorSamples = 0;
    this.refill();
  }

  // Boost: keep holding dash. Rockets you along your stick (or where you look) at the character's boost speed,
  // nearly cancels gravity in the air, drains the BOOST meter; meter refills when you let go.
  updateBoost(f, wish, head, dt) {
    this.dashHeld = f.dash.held ? this.dashHeld + dt : 0;
    const can = (this.state === 'ground' || this.state === 'slide' || this.state === 'air') && !this.inHitstun && !this.surfing && !(this.skate && this.grounded);
    const want = this.dashHeld > T.boostDelay && this.boost > 0 && can;
    if (want && !this.boosting) this.onEvent('boost');
    this.boosting = want;
    if (this.boosting) {
      this.boost = Math.max(0, this.boost - T.boostDrain * dt);
      this.boostIdle = 0;
      const dir = wish.lengthSq() > 0.01 ? v2.copy(wish).normalize() : this.headFlat(v2);
      const spd = this.char.boost * this.statMul * ENV.speedMul;
      const vy = this.vel.y;
      const base = this.grounded ? this.platformVel : _zeroV;
      // steer hard toward the boost direction at full speed
      const vh = v3.set(this.vel.x - base.x, 0, this.vel.z - base.z);
      const cur = Math.max(vh.length(), spd * 0.6);
      const d = vh.lengthSq() > 0.01 ? vh.normalize() : dir.clone();
      rotateTowards(d, dir, 5 * dt);
      const ns = Math.min(spd, cur + 120 * dt);
      this.vel.set(d.x * ns + base.x, vy, d.z * ns + base.z);
      if (this.state === 'air') this.vel.y = vy * Math.max(0, 1 - 6 * dt) + (vy < 0 ? 0 : 0);
    } else {
      this.boostIdle += dt;
      if (this.boostIdle > T.boostRegenDelay) this.boost = Math.min(100, this.boost + this.char.boostRegen * dt);
    }
  }
  addBoost(n) { this.boost = Math.min(100, this.boost + n); }

  // Glide: arms out = wings. Steer with your head, look down to dive for speed, look up to trade speed for height.
  glide(head, dt) {
    const fwd = head.getWorldDirection(v3); // camera: already the look direction
    const pitch = fwd.y; // -1 straight down .. +1 straight up
    const flat = v4.set(fwd.x, 0, fwd.z); if (flat.lengthSq() < 1e-4) flat.set(0, 0, -1); flat.normalize();
    const vh = v1.set(this.vel.x, 0, this.vel.z);
    let spd = vh.length();
    const dir = spd > 0.5 ? vh.divideScalar(spd) : flat.clone();
    rotateTowards(dir, flat, T.glideTurn * dt);
    const dive = Math.max(0, -pitch), climb = Math.max(0, pitch);
    const target = (T.glideSpeed + dive * T.glideDive) * this.statMul;
    if (spd < target) spd = Math.min(target, spd + (6 + dive * 14) * dt);
    else spd = Math.max(target, spd - (climb > 0.2 ? 6 : 1.5) * dt);
    let vyTarget = -T.glideFall - dive * 9;
    if (climb > 0.2 && spd > T.glideSpeed * 0.8) { vyTarget = climb * 6; spd -= climb * 5 * dt; } // pull up: bleed speed into lift
    this.vel.y += (vyTarget - this.vel.y) * Math.min(1, 4 * dt);
    this.vel.x = dir.x * spd; this.vel.z = dir.z * spd;
  }

  headFlat(out) {
    // direction the player faces on the ground plane, robust to the camera's -Z convention
    const q = this.rig.getWorldQuaternion(new THREE.Quaternion());
    return out.set(0, 0, -1).applyQuaternion(q).setY(0).normalize();
  }

  // ------------------------------------------------------------ actions
  wantsJump() { return this.now - this.t.jumpPressed <= T.buffer && this.now - this.t.grounded <= T.coyote; }

  doJump(bonus) {
    const vRel = v1.copy(this.vel).sub(this.platformVel); vRel.y = 0;
    // chain hop: land and jump again fast, while moving fast, and every hop in the chain adds speed
    if (this.now - this.t.landed < T.hopWindow && vRel.length() > T.sprint * 0.9) {
      this.hopChain = Math.min(T.hopMax, this.hopChain + 1);
      bonus += T.hopBonus * this.hopChain;
      if (this.hopChain >= 2) this.onEvent('hop');
    } else this.hopChain = 0;
    if (bonus > 0 && vRel.lengthSq() > 0.01) vRel.addScaledVector(v2.copy(vRel).normalize(), bonus);
    this.vel.copy(vRel).add(this.platformVel);
    this.vel.y = Math.max(0, this.platformVel.y) + T.jump;
    this.state = 'air'; this.t.jumpPressed = -99; this.t.grounded = -99; this.jumped = true;
    this.onEvent('jump');
  }

  airDash(wish, head) {
    const dir = wish.lengthSq() > 0.01 ? v2.copy(wish).normalize() : head.getWorldDirection(v2);
    if (this.char.special === 'warp') {   // UMBRA: blink up to 7 m along the dash, stopping short of walls
      const from = this.center(new THREE.Vector3());
      const hit = P.raycast(from, dir, 7.6, (c) => !c.tags || (!c.tags.trigger && !c.tags.boostpad && !c.tags.projectile));
      const dist = hit ? Math.max(0, hit.dist - 0.7) : 7;
      this.pos.addScaledVector(dir, dist); this.onEvent('warp');
    }
    const spd = Math.max(T.dash * this.statMul * this.char.dash, Math.hypot(this.vel.x, this.vel.z));
    this.vel.copy(dir).multiplyScalar(spd);
    if (Math.abs(dir.y) < 0.3) this.vel.y = Math.max(this.vel.y, 1.5);
    this.t.dashGravityUntil = this.now + T.dashGravityPause; this.t.dashReady = this.now + T.dashCooldown;
    this.airDashes--;
    this.onEvent('dash');
  }

  tryAirJump() {
    if (this.airJumps <= 0 || this.inHitstun) return false;
    this.airJumps--;
    const n = this.char.jumps - 1 - this.airJumps; // which extra jump this is
    this.vel.y = Math.max(this.vel.y, T.jump * T.airJumpMul * (1 - Math.min(0.25, (n - 1) * 0.05)));
    this.t.jumpPressed = -99; this.jumped = true; this.gliding = false;
    this.onEvent('airjump');
    return true;
  }

  tryWallJump() {
    if (this.now - this.t.wallContact > 0.15 || (this.wallJumps >= T.maxWallJumps && this.char.special !== 'wallmaster')) return false;
    const n = this.wallContactNormal;
    const vh = v1.set(this.vel.x, 0, this.vel.z).reflect(n);
    if (vh.dot(n) < 0) vh.projectOnPlane(n);
    const incomingY = this.vel.y;
    this.vel.copy(vh).multiplyScalar(1.12).addScaledVector(n, T.wallJumpOut);
    this.vel.y = Math.max(T.wallJumpUp, incomingY * 0.65 + T.wallJumpUp * 0.5);
    this.wallJumps++; this.t.jumpPressed = -99; this.jumped = true;
    this.onEvent('walljump');
    return true;
  }

  probeWallRun() {
    const vh = v1.set(this.vel.x, 0, this.vel.z);
    if (vh.length() < T.wallMin) return;
    const side = v2.set(vh.z, 0, -vh.x).normalize();
    const c = this.center(v3);
    for (const s of [-1, 1]) {
      const p = v4.copy(c).addScaledVector(side, s * 0.5);
      const hit = P.overlapSphere(p, 0.4, wallable);
      if (hit && Math.abs(hit.n.y) < 0.3) { this.wallContactNormal.copy(hit.n); this.wallContactCol = hit.col; this.t.wallContact = this.now; return; }
    }
  }

  tryStartWallRun() {
    if (this.state !== 'air' || !this.wallContactCol || !wallable(this.wallContactCol)) return;
    if (this.now - this.t.wallContact > 0.25) return;
    if (this.now < this.t.wallCooldownUntil && this.wallContactCol === this.lastWallCol) return;
    if (this.vel.y < -16) return;
    const n = this.wallContactNormal;
    const along = v1.set(this.vel.x, 0, this.vel.z).projectOnPlane(n); along.y = 0;
    if (along.length() < T.wallMin) {
      // ran nearly head-on into the wall: still catch it, peeling off along the side you were leaning toward
      const flat = Math.hypot(this.vel.x, this.vel.z); if (flat < 3) return;
      const t = v2.set(-n.z, 0, n.x); if (t.dot(this.headFlat(v4)) < 0) t.negate();
      along.copy(t).multiplyScalar(Math.max(flat, T.wallMin));
    }
    this.state = 'wall'; this.wallNormal.copy(n); this.wallRunTime = 0; this.lastWallCol = this.wallContactCol;
    const spd = Math.max(along.length(), T.wallFloor * this.statMul);
    this.vel.copy(along.normalize().multiplyScalar(spd)).setY(Math.max(this.vel.y * 0.3, T.wallLift));
    this.refill();
    this.onEvent('wallrun');
  }

  wallRunJump() {
    const along = v1.copy(this.vel).projectOnPlane(this.wallNormal); along.y = 0;
    const incomingY = this.vel.y;
    this.vel.copy(along).multiplyScalar(1.2).addScaledVector(this.wallNormal, T.wallJumpOut);
    this.vel.y = Math.max(T.wallJumpUp, incomingY + 4.5);
    this.state = 'air'; this.t.wallCooldownUntil = this.now + T.wallCooldown; this.t.jumpPressed = -99; this.jumped = true;
    this.onEvent('walljump');
  }

  endWall() { this.state = 'air'; this.t.wallCooldownUntil = this.now + T.wallCooldown; this.vel.add(this.wallNormal); }

  launchTrampoline(tr) {
    if (performance.now() - tr.lastLaunch < 200) return;
    trampolineLaunch(tr, this.vel, this.jumpHeld, this.vel);
    this.state = 'air'; this.refill(); this.t.grounded = -99; this.jumped = true;
    this.onEvent('trampoline'); this.onBed && this.onBed(tr);
  }

  // ------------------------------------------------------------ grind rails
  tryGrind(groundOk) {
    if (this.state === 'homing' || this.state === 'anchor' || this.state === 'loop' || this.stomping || this.inHitstun) return;
    if (this.vel.y > 3 || (this.skate && this.vert)) return;                                   // still rising off a jump: let it peak
    if (groundOk && Math.hypot(this.vel.x, this.vel.z) < 3) return; // standing next to a rail shouldn't suck you on
    const hit = nearestRail(this.pos, T.grindCatch * (this.skate ? R.catch : 1), this.now < this.t.railReady ? this.lastRail : null);
    if (!hit || this.pos.y < hit.point.y - (this.skate ? 0.7 : 0.3)) return;
    const tan = railTangent(hit.rail, hit.s, v2);
    let along = this.vel.dot(tan);
    if (hit.rail.coping && (!this.skate || Math.abs(along) < 5 || (groundOk && this.groundNormal.y > 0.9))) return;   // the lip of a ramp: only if you come at it sideways
    if (Math.abs(along) < 1) along = this.headFlat(v3).dot(tan) || 1;
    this.rail = hit.rail; this.railS = hit.s; this.railDir = along >= 0 ? 1 : -1;
    // you keep (almost) all your speed: falling onto a rail turns the fall into forward speed
    this.grindSpeed = Math.min(T.grindMax, Math.max(T.grindMin, this.vel.length() * 0.92));
    this.state = 'grind'; this.t.jumpPressed = -99; this.gliding = false; this.stomping = false;
    this.refill();
    this.onEvent('grind');
  }

  updateGrind(f, dt) {
    const r = this.rail;
    if (!r) { this.state = 'air'; return; }
    const tan = railTangent(r, this.railS, v2).multiplyScalar(this.railDir);
    // downhill speeds you up, uphill slows you (never below grindMin), and the rail always pushes a bit
    this.grindSpeed += (-GRAVITY * ENV.grav * tan.y * 0.9 + T.grindPush * (this.skate ? 2 : 1)) * dt;
    this.railBoosting = f.dash.held && this.boost > 0;
    if (this.railBoosting) { this.grindSpeed += T.railBoost * dt; this.boost = Math.max(0, this.boost - 35 * dt); this.boostIdle = 0; }
    this.grindSpeed = Math.max(T.grindMin, Math.min(T.grindMax, this.grindSpeed));
    this.railS += this.railDir * this.grindSpeed * dt;
    this.t.grounded = -99;
    if (this.railS <= 0 || this.railS >= r.len) {             // ran off the end: fly on with all of it
      this.vel.copy(tan).multiplyScalar(this.grindSpeed); this.vel.y += 3;
      this.leaveRail(); this.onEvent('railend'); return;
    }
    railPoint(r, this.railS, v3);
    this.pos.set(v3.x, v3.y + 0.06, v3.z);
    this.vel.copy(tan).multiplyScalar(this.grindSpeed);
    this.skipMove = true;
    if (this.now - this.t.jumpPressed <= T.buffer) {           // jump off: keep the speed, add a bit, pop up
      this.vel.multiplyScalar(T.grindJump); this.vel.y = Math.max(this.vel.y, 0) + T.jump * 1.15;
      this.t.jumpPressed = -99; this.jumped = true; this.leaveRail(); this.onEvent('railjump'); return;
    }
    if (f.slide.pressed) { this.vel.y -= 2; this.leaveRail(); }   // drop off
  }

  leaveRail() {
    this.lastRail = this.rail; this.rail = null; this.state = 'air'; this.skipMove = false;
    this.t.railReady = this.now + 0.4; this.refill();
  }

  // ------------------------------------------------------------ boost pads + speed gates
  hitPad(pad) {
    if (this.now < this.t.padReady) return;
    this.t.padReady = this.now + 0.3;
    const vh = v1.set(this.vel.x - this.platformVel.x, 0, this.vel.z - this.platformVel.z);
    const along = vh.dot(pad.dir), side = vh.addScaledVector(pad.dir, -along).multiplyScalar(0.4);
    const ns = Math.max(pad.speed * ENV.speedMul, along + 8);
    this.vel.x = pad.dir.x * ns + side.x + this.platformVel.x; this.vel.z = pad.dir.z * ns + side.z + this.platformVel.z;
    this.t.landed = this.now; // counts as a fresh landing: hop off it and keep everything
    this.onEvent('boostpad');
  }

  checkGates() {
    if (!gates.length) return;
    const c = this.center(v3);
    for (const g of gates) {
      if (this.now < g.readyAt) continue;
      v4.copy(c).sub(g.pos);
      const ax = v4.dot(g.n);
      if (Math.abs(ax) > 1.4 || v4.addScaledVector(g.n, -ax).length() > g.r) continue;
      g.readyAt = this.now + 1;
      if (g.dash) {                                               // dash ring: exact launch, refill air jumps
        if (this.state === 'grind') { this.rail = null; }
        this.state = 'air'; this.t.grounded = -99; this.jumped = true;
        this.vel.copy(g.dash.dir).multiplyScalar(g.dash.speed);
        if (this.refill) this.refill();
        this.onEvent('dashring');
        continue;
      }
      const spd = Math.min(80, Math.max(this.vel.length() * 1.3, 24));
      const dir = this.vel.lengthSq() > 1 ? v4.copy(this.vel).normalize() : v4.copy(g.n);
      if (dir.dot(g.n) < 0) g.n.negate();                        // gates work both ways
      dir.lerp(g.n, 0.5).normalize();
      this.vel.copy(dir).multiplyScalar(spd);
      if (this.state === 'grind') this.grindSpeed = Math.min(T.grindMax, spd);
      this.onEvent('gate');
    }
  }

  refill() { this.flyTime = 3; this.airDashes = (this.char ? this.char.airDashes : T.airDashes) + this.bonusDashes; this.wallJumps = 0; this.flips = 0; this.airJumps = (this.char ? this.char.jumps : 2) - 1; }

  gravity(dt) {
    if (this.now < this.t.dashGravityUntil) return;
    const g = GRAVITY * ENV.grav * this.char.grav * (this.vel.y < 0 ? FALL_MUL : 1);
    this.vel.y = Math.max(this.vel.y - g * dt, -T.maxFall);
  }

  // ------------------------------------------------------------ homing
  beginHoming(t) {
    if (!t || this.state === 'anchor' || this.now < this.t.homingReady) return false;
    this.homingTarget = t; this.state = 'homing'; this.homingTime = 0; this.homingStart = this.vel.length() * 0.9;
    this.onEvent('homing');
    return true;
  }

  arriveHoming() {
    const t = this.homingTarget; this.homingTarget = null;
    const opponentHit = t && t.kind === 'opponent';
    this.state = 'air';
    if (opponentHit) {
      this.t.homingReady = this.now + (this.homingCooldown ? this.homingCooldown(t, this.now) : 1.55);
      this.t.dashReady = Math.max(this.t.dashReady, this.now + 0.45);
    } else {
      this.refill();
      this.t.dashReady = 0;
    }
    const flat = v1.set(this.vel.x, 0, this.vel.z).normalize();
    const inSpeed = this.vel.length();
    if (t.kind === 'trampoline') { trampolineLaunch(t.ref, this.vel, true, this.vel); this.onEvent('trampoline'); return; }
    if (t.kind === 'opponent') {
      // homing hits STUN instead of launching: they hang right in front of you for a close-up follow-up
      t.ref.hit({ melee: true, damage: 7, base: 0, growth: 0, knockbackScale: 0, dir: this.vel.clone().normalize(), point: t.point(new THREE.Vector3()), source: this });
      if (this.startDuel && this.startDuel(t.ref)) { this.onEvent('hominghit'); return; }
      stun(t.ref, 1.1, this.now);
      this.vel.copy(flat).multiplyScalar(-1.5).setY(Math.min(t.bounceUp, 6));
      this.onEvent('hominghit'); return;
    }
    if (t.kind === 'projectile') {
      const p = t.ref;
      if (p.cfg.canRide && p.state === 'flying') { this.boardProjectile(p); return; }
      p.pop();
    }
    this.vel.copy(flat).multiplyScalar(Math.min(inSpeed * 0.75, 16)).setY(t.bounceUp);
    this.onEvent('hominghit');
  }

  boardProjectile(p) {
    this.pos.copy(p.pos).setY(p.pos.y + p.radius + 0.03); // small correction (< arrive radius), not a real teleport
    this.vel.copy(p.vel);
    this.state = 'air';
    p.markRidden(this);
  }

  // ------------------------------------------------------------ anchor
  beginAnchor() { this.anchorCount++; this.homingTarget = null; this.state = 'anchor'; }
  addAnchorDelta(d) { this.anchorSum.add(d); this.anchorSamples++; }
  endAnchor() {
    this.anchorCount = Math.max(0, this.anchorCount - 1);
    if (this.anchorCount > 0 || this.state !== 'anchor') return;
    this.state = 'air';
    this.vel.multiplyScalar(T.anchorFling).clampLength(0, T.anchorMax);
    if (this.vel.length() > 4) this.onEvent('fling');
  }

  // ------------------------------------------------------------ external
  knockback(dv, hitstun) {
    this.stomping = false; this.loopRoute = null; this.t.loopReadyAt = this.now + 0.75;
    this.anchorCount = 0; this.homingTarget = null; this.rail = null; this.skipMove = false;
    this.vel.add(dv); this.state = 'air'; this.t.grounded = -99; this.t.hitstunUntil = this.now + hitstun; this.jumped = true;
  }
  // lava: no instant death, Smash-style: it scorches you (+damage) and launches you straight up
  burn(col) {
    if (this.now < (this.t.burnReady || 0)) return;
    this.t.burnReady = this.now + 0.45;
    const p = this.pos.clone();
    if (this.hit) this.hit({ damage: 9, base: 19, growth: 3, dir: new THREE.Vector3(0, 1, 0), point: p, source: col });
    this.vel.y = Math.max(this.vel.y, 26 * Math.sqrt(ENV.grav));
    this.onEvent('lava');
  }

  respawn() {
    this.rail = null; this.loopRoute = null; this.skipMove = false; this.hopChain = 0;
    this.pos.copy(this.spawn); this.vel.set(0, 0, 0); this.state = 'air'; this.stomping = false; this.homingTarget = null; this.anchorCount = 0;
    this.onRespawn();
  }

  // ------------------------------------------------------------ collision
  roomscale(head) {
    head.getWorldPosition(v1);
    const dx = v1.x - this.pos.x, dz = v1.z - this.pos.z;
    if (dx * dx + dz * dz > 1e-6) {
      v2.copy(this.pos);
      this.pos.x += dx; this.pos.z += dz;
      this.resolve(null);
      v3.copy(this.pos).sub(v2);
      this.rig.position.sub(v3);
    }
    const headLocalY = v1.y - this.pos.y;
    // CRAWL: tight spaces lower you onto your belly. If you already ducked for real in the headset, it moves you less or not at all
    if (this.crawling || this.crawl > 0) {
      const tall = headLocalY - this.rig.position.y, want = this.crawling ? Math.max(0, tall - 0.78) : 0;
      this.crawl = (this.crawl || 0) + Math.max(-0.09, Math.min(0.09, want - (this.crawl || 0))); this.rig.position.y = -this.crawl;
    }
    this.height = Math.min(2.1, Math.max(this.crawling ? 0.85 : 1.0, headLocalY + 0.1));
  }

  wishDir(move, head) {
    const fwd = head.getWorldDirection(v4); fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();
    const right = v3.set(-fwd.z, 0, fwd.x);
    return new THREE.Vector3().addScaledVector(fwd, move.y).addScaledVector(right, move.x).clampLength(0, 1);
  }

  alongGround(v) {
    const m = v.length();
    v.projectOnPlane(this.groundNormal);
    if (v.lengthSq() > 1e-8) v.setLength(m);
  }

  colliderFilter(col) {
    if (col.tags.projectile && !col.tags.rideable) return false;
    if (col.tags.body && col.tags.body.heldBy) return false;
    return true;
  }

  probeGround(maxDist) {
    const r = this.radius * 0.9;
    const p = v4.copy(this.pos).setY(this.pos.y + r - maxDist);
    const hit = P.overlapSphere(p, r, (c) => this.colliderFilter(c) && !c.tags.skipGround);
    if (!hit || hit.n.y < 0.3) return null;
    return hit;
  }

  resolve(contacts) {
    const r = this.radius, h = this.height;
    const offs = [r, h * 0.5, h - r];
    for (let iter = 0; iter < 2; iter++) {
      for (const o of offs) {
        v4.copy(this.pos).setY(this.pos.y + o);
        const before = v3.copy(v4);
        P.resolveSphere(v4, r, (c) => this.colliderFilter(c) && !(o > r && c.kind === 'shape'), contacts ? (col, n, depth) => contacts.push({ col, n: n.clone() }) : null);
        this.pos.add(before.sub(v4).negate());
      }
    }
  }

  move(dt) {
    const dist = this.vel.length() * dt;
    const steps = Math.max(1, Math.ceil(dist / 0.2));
    const sdt = dt / steps;
    this.contacts.length = 0;
    for (let i = 0; i < steps; i++) {
      this.pos.addScaledVector(this.vel, sdt);
      const start = this.contacts.length;
      this.resolve(this.contacts);
      for (let k = start; k < this.contacts.length; k++) this.handleContact(this.contacts[k]);
    }
  }

  handleContact(c) {
    const col = c.col, n = c.n;
    if (col.tags.trampoline && this.state !== 'anchor' && this.vel.dot(col.tags.trampoline.normal) < 0) { this.launchTrampoline(col.tags.trampoline); return; }
    if (this.state === 'homing' && this.homingTarget && this.homingTarget.col === col) { this.arriveHoming(); return; }
    const into = v1.copy(this.vel).sub(col.vel).dot(n);
    if (into < 0) this.vel.addScaledVector(n, -into);
    if (Math.abs(n.y) < 0.3) {
      this.wallContactNormal.copy(n); this.wallContactCol = col; this.t.wallContact = this.now;
      const b = col.tags.body;
      if (b && !b.anchor && !b.heldBy && b.mass < 30) b.vel.addScaledVector(n, -1.5);
    }
  }

  snap() {
    const g = this.probeGround(0.35);
    if (!g) return;
    // step down until just touching
    for (let i = 0; i < 6; i++) {
      const p = v4.copy(this.pos).setY(this.pos.y + this.radius * 0.9 - 0.06);
      if (P.overlapSphere(p, this.radius * 0.9, (c) => this.colliderFilter(c))) break;
      this.pos.y -= 0.05;
    }
  }
}

// ------------------------------------------------------------ helpers
const _ax = new THREE.Vector3(), _q = new THREE.Quaternion();
export function rotateTowards(dir, target, maxAngle) {
  const ang = dir.angleTo(target);
  if (ang < 1e-5) return dir;
  if (ang <= maxAngle) return dir.copy(target).setLength(dir.length());
  _ax.crossVectors(dir, target);
  if (_ax.lengthSq() < 1e-10) _ax.set(0, 1, 0);
  _q.setFromAxisAngle(_ax.normalize(), maxAngle);
  return dir.applyQuaternion(_q);
}
export function moveTowards(v, target, maxDelta) {
  v2b.subVectors(target, v);
  const d = v2b.length();
  if (d <= maxDelta || d < 1e-6) return v.copy(target);
  return v.addScaledVector(v2b, maxDelta / d);
}
const v2b = new THREE.Vector3();
