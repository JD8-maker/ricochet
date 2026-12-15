// Practice dummy: takes real hits and knockback, can be rung out, can shoot at you (with a flash telegraph).
import * as THREE from '../vendor/three.module.min.js?v=12150602';
import * as P from './physics.js?v=12150602';
import { GEO, mesh, setColor, textSprite, setSpriteText } from './gfx.js?v=12150602';
import { GRAVITY, ENV, homingTargets, trampolineLaunch } from './world.js?v=12150602';
import { makeHittable, ringOut } from './combat.js?v=12150602';
import { spawn, BOLT, ORB } from './projectiles.js?v=12150602';
import { impact } from './fx.js?v=12150602';
import { play } from './sfx.js?v=12150602';
import { CHARS, buildFigure } from './characters.js?v=12150602';

export const MODES = ['Idle', 'Bolts', 'Orbs', 'Mixed', 'CPU'];
const CPU = 4;
const _v = new THREE.Vector3(), _down = new THREE.Vector3(0, -1, 0);
const solid = (col) => !col.tags.projectile;

export class Dummy {
  constructor(scene, spawnPos, target) {
    this.spawn = spawnPos.clone(); this.target = target;
    this.root = new THREE.Group(); this.root.position.copy(spawnPos); scene.add(this.root);
    this.vis = new THREE.Group(); this.root.add(this.vis);
    this.body = mesh(GEO.capsule, 0xff7333, { parent: this.vis }); this.body.scale.set(0.7, 0.6, 0.7); this.body.position.y = 0.9;
    for (const x of [-0.12, 0.12]) {
      const e = mesh(GEO.lowSphere, 0xffffff, { parent: this.vis }); e.scale.setScalar(0.14); e.position.set(x, 1.5, -0.3);
      const pu = mesh(GEO.lowSphere, 0x111111, { parent: e, outline: false }); pu.scale.setScalar(0.5); pu.position.set(0, 0, -0.4);
    }
    this.label = textSprite('0%', '#ffffff', 0.25); this.label.position.y = 2.3; this.root.add(this.label);
    this.vel = new THREE.Vector3(); this.mode = 0; this.nextFire = 0; this.shot = 0; this.lastLabel = '';
    this.team = 1; this.damage = 0; this.ringOuts = 0; this.radius = 0.35; this.height = 1.8; this.weight = 1;
    makeHittable(this);
    homingTargets.push({ kind: 'opponent', ref: this, range: 30, bounceUp: 10, arriveRadius: 0.6, owner: this,
      point: (o) => o.copy(this.root.position).setY(this.root.position.y + 1) });
  }
  feet() { return this.root.position; }
  get pos() { return this.root.position; }
  center(o) { return o.copy(this.root.position).setY(this.root.position.y + 0.9); }
  knockback(dv, stun = 0) { this.vel.add(dv); this.stunT = Math.max(this.stunT || 0, (this.clock || 0) + stun); }
  cycleMode() {
    this.mode = (this.mode + 1) % MODES.length; this.nextFire = 0;
    if (this.mode === CPU) this.becomeCPU(); else this.becomeDummy();
  }
  setMode(m) { this.mode = (m + MODES.length - 1) % MODES.length; this.cycleMode(); }

  // CPU opponent: a real fighter with a random character's body, jumps, speed and weight
  becomeCPU() {
    const pool = CHARS.filter((c) => c.id !== (this.target.char && this.target.char.id));
    this.char = pool[Math.floor(Math.random() * pool.length)];
    if (this.fig) this.root.remove(this.fig);
    this.fig = buildFigure(this.char); this.fig.scale.setScalar(1.05); this.root.add(this.fig);
    this.vis.visible = false;
    this.weight = this.char.weight; this.jumpsLeft = this.char.jumps; this.nextPunch = 0; this.windup = 0;
    this.lastGround = this.spawn.clone(); this.edgeT = 0; this.edgeAhead = false; this.voidBelow = false;
    impact(this.root.position.clone().setY(this.root.position.y + 2), 0xff5fa8, 'CPU: ' + this.char.name, 1.2);
  }
  becomeDummy() {
    if (this.fig) { this.root.remove(this.fig); this.fig = null; }
    this.vis.visible = true; this.weight = 1; this.char = null;
  }

  jump(dir) {
    this.vel.y = 9.5 * Math.sqrt(this.char.grav * ENV.grav);
    if (dir) { this.vel.x = dir.x * 7 * this.char.speed; this.vel.z = dir.z * 7 * this.char.speed; }
    this.jumpsLeft--; play('jump', this.root.position, 0.5);
  }

  think(dt, now) {
    const pos = this.root.position, ch = this.char, tp = this.target.pos;
    if (now < (this.stunT || 0)) return;                      // tumbling from a hit: no control
    const to = _v.set(tp.x - pos.x, 0, tp.z - pos.z); const flat = to.length();
    const dir = flat > 1e-3 ? to.clone().divideScalar(flat) : new THREE.Vector3(0, 0, -1);
    // probes (throttled): is there floor ahead? is there anything at all below us?
    if (now > this.edgeT) {
      this.edgeT = now + 0.12;
      const ahead = pos.clone().addScaledVector(dir, 1.6).setY(pos.y + 0.6);
      this.edgeAhead = !P.raycast(ahead, _down, 5, solid, 0.4);
      this.voidBelow = !this.grounded && !P.raycast(pos.clone().setY(pos.y + 0.2), _down, 40, solid, 0.8);
    }
    if (this.grounded) {
      this.jumpsLeft = ch.jumps; this.lastGround.copy(pos);
      let want = flat > 1.3 ? 1 : 0;
      if (want && this.edgeAhead) {
        // gap ahead: jump it if the player is across and reachable, else hold the edge
        if (flat < 14 && tp.y > pos.y - 3) this.jump(dir); else want = 0;
      } else if (tp.y > pos.y + 2.5 && flat < 6 && Math.random() < dt * 2) this.jump(dir);  // chase upward
      const sp = 6.5 * ch.speed;
      this.vel.x += (dir.x * sp * want - this.vel.x) * Math.min(1, 10 * dt);
      this.vel.z += (dir.z * sp * want - this.vel.z) * Math.min(1, 10 * dt);
    } else {
      // recovery: falling over nothing -> burn jumps heading back to the last floor we stood on
      if (this.voidBelow && this.vel.y < 0) {
        const back = this.lastGround.clone().sub(pos).setY(0);
        if (back.lengthSq() > 0.01) back.normalize();
        if (this.jumpsLeft > 0) this.jump(back);
        else { this.vel.x += back.x * 8 * dt; this.vel.z += back.z * 8 * dt; }
      } else {
        this.vel.x += dir.x * 5 * ch.speed * dt; this.vel.z += dir.z * 5 * ch.speed * dt;
        if (tp.y > pos.y + 1.5 && this.vel.y < 1 && this.jumpsLeft > 0 && flat < 8) this.jump(null);
      }
      if (ch.special === 'float' || ch.special === 'hover') this.vel.y = Math.max(this.vel.y, -3);
    }
    // melee: short flashy wind-up so you can see it coming, then a punch
    const d3 = pos.distanceTo(tp);
    if (!this.windup && d3 < 1.9 && now > this.nextPunch) { this.windup = now + 0.28; }
    if (this.windup && now >= this.windup) {
      this.windup = 0; this.nextPunch = now + 0.9;
      if (pos.distanceTo(tp) < 2.3) {
        const k = dir.clone().setY(0.45);
        this.target.hit({ damage: 7 * ch.punch, base: 7, growth: 9, dir: k, point: tp.clone().setY(tp.y + 1.1), source: this });
      }
    }
    if (this.fig) this.fig.scale.setScalar(this.windup ? 1.12 : 1.05);
    // ranged: keep peppering you when you run
    if (flat > 6) {
      if (!this.nextFire) this.nextFire = now + 1.5;
      if (now >= this.nextFire) { this.fire(now, this.shot % 3 === 2); this.nextFire = now + 2.4; }
    }
  }

  update(dt, now) {
    const pos = this.root.position; this.clock = now;
    const cpu = this.mode === CPU && this.char;
    this.vel.y -= GRAVITY * ENV.grav * dt * (cpu ? this.char.grav : 1);
    this.grounded = false;
    const steps = Math.max(1, Math.ceil((this.vel.length() * dt) / 0.2));
    for (let s = 0; s < steps; s++) {
      pos.addScaledVector(this.vel, dt / steps);
      for (const o of [this.radius, 0.9, this.height - this.radius]) {
        const c = new THREE.Vector3(pos.x, pos.y + o, pos.z), before = c.clone();
        let tramp = null;
        P.resolveSphere(c, this.radius, (col) => !col.tags.projectile, (col, n) => {
          if (col.tags.trampoline) tramp = col.tags.trampoline;
          if (col.tags.lava && n.y > 0.5 && now > (this.burnT || 0)) { this.burnT = now + 0.45; this.hit({ damage: 9, base: 19, growth: 3, dir: new THREE.Vector3(0, 1, 0), point: pos.clone() }); }
          const vn = this.vel.dot(n); if (vn < 0) this.vel.addScaledVector(n, -vn);
          if (n.y > 0.6) this.grounded = true;
          if (n.y > 0.6 && !cpu) { this.vel.x *= 1 - Math.min(1, 6 * dt / steps); this.vel.z *= 1 - Math.min(1, 6 * dt / steps); }
        });
        pos.add(c.sub(before));
        if (tramp && this.vel.y <= 0.5) { trampolineLaunch(tramp, this.vel, false, this.vel); play('boing', pos, 0.6); }
      }
    }
    if (pos.y < ENV.killY) {
      ringOut(this); pos.copy(this.spawn); this.vel.set(0, 0, 0); if (cpu) this.jumpsLeft = this.char.jumps;
      impact(pos.clone().setY(pos.y + 1), 0x33ffff, 'RING OUT!', 1.5); play('ringout', pos);
    }
    // face the player
    const tp = this.target.pos;
    const yaw = Math.atan2(-(tp.x - pos.x), -(tp.z - pos.z));
    this.root.rotation.y += (((yaw - this.root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, 3 * dt);

    const txt = this.teamName ? `${this.teamName} ${Math.round(this.damage)}%` : `${Math.round(this.damage)}%  KO ${this.ringOuts}  [${MODES[this.mode]}]`;
    if (txt !== this.lastLabel) { setSpriteText(this.label, txt, this.damage > 100 ? '#ff6655' : '#ffffff', 0.22); this.lastLabel = txt; }

    if (cpu) { this.think(dt, now); return; }
    if (this.mode === 0) { setColor(this.body, 0xff7333); return; }
    if (!this.nextFire) this.nextFire = now + 2;
    const tele = now > this.nextFire - 0.6;
    setColor(this.body, tele && (now * 10) % 1 > 0.5 ? 0xffffff : 0xff7333, tele ? 0.8 : 0);
    if (now >= this.nextFire) this.fire(now);
  }

  fire(now, forceOrb) {
    this.nextFire = now + 3.5;
    const orb = forceOrb ?? (this.mode === 2 || (this.mode === 3 && this.shot % 2 === 1));
    this.shot++;
    const cfg = orb ? ORB : BOLT;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.root.quaternion);
    const muzzle = this.root.position.clone().setY(this.root.position.y + 1.4).addScaledVector(fwd, 0.5 + cfg.radius);
    const aim = this.target.pos.clone().setY(this.target.pos.y + 1.2);
    const dir = aim.sub(muzzle).normalize();
    spawn(cfg, muzzle, dir.multiplyScalar(orb ? cfg.speed : 14), this.team, this, now);
    play(orb ? 'orb' : 'pew', muzzle, 0.8);
  }
}
