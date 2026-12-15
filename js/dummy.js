// Practice dummy: takes real hits and knockback, can be rung out, can shoot at you (with a flash telegraph).
import * as THREE from '../vendor/three.module.min.js?v=12150410';
import * as P from './physics.js?v=12150410';
import { GEO, mesh, setColor, textSprite, setSpriteText } from './gfx.js?v=12150410';
import { GRAVITY, KILL_Y, homingTargets, trampolineLaunch } from './world.js?v=12150410';
import { makeHittable, ringOut } from './combat.js?v=12150410';
import { spawn, BOLT, ORB } from './projectiles.js?v=12150410';
import { impact } from './fx.js?v=12150410';
import { play } from './sfx.js?v=12150410';

export const MODES = ['Idle', 'Bolts', 'Orbs', 'Mixed'];

export class Dummy {
  constructor(scene, spawnPos, target) {
    this.spawn = spawnPos.clone(); this.target = target;
    this.root = new THREE.Group(); this.root.position.copy(spawnPos); scene.add(this.root);
    this.body = mesh(GEO.capsule, 0xff7333, { parent: this.root }); this.body.scale.set(0.7, 0.6, 0.7); this.body.position.y = 0.9;
    for (const x of [-0.12, 0.12]) {
      const e = mesh(GEO.lowSphere, 0xffffff, { parent: this.root }); e.scale.setScalar(0.14); e.position.set(x, 1.5, -0.3);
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
  knockback(dv) { this.vel.add(dv); }
  cycleMode() { this.mode = (this.mode + 1) % 4; this.nextFire = 0; }

  update(dt, now) {
    const pos = this.root.position;
    this.vel.y -= GRAVITY * dt;
    const steps = Math.max(1, Math.ceil((this.vel.length() * dt) / 0.2));
    for (let s = 0; s < steps; s++) {
      pos.addScaledVector(this.vel, dt / steps);
      for (const o of [this.radius, 0.9, this.height - this.radius]) {
        const c = new THREE.Vector3(pos.x, pos.y + o, pos.z), before = c.clone();
        let tramp = null;
        P.resolveSphere(c, this.radius, (col) => !col.tags.projectile, (col, n) => {
          if (col.tags.trampoline) tramp = col.tags.trampoline;
          const vn = this.vel.dot(n); if (vn < 0) this.vel.addScaledVector(n, -vn);
          if (n.y > 0.6) { this.vel.x *= 1 - Math.min(1, 6 * dt / steps); this.vel.z *= 1 - Math.min(1, 6 * dt / steps); }
        });
        pos.add(c.sub(before));
        if (tramp && this.vel.y <= 0.5) { trampolineLaunch(tramp, this.vel, false, this.vel); play('boing', pos, 0.6); }
      }
    }
    if (pos.y < KILL_Y) {
      ringOut(this); pos.copy(this.spawn); this.vel.set(0, 0, 0);
      impact(pos.clone().setY(pos.y + 1), 0x33ffff, 'RING OUT!', 1.5); play('ringout', pos);
    }
    // face the player
    const tp = this.target.pos;
    const yaw = Math.atan2(-(tp.x - pos.x), -(tp.z - pos.z));
    this.root.rotation.y += (((yaw - this.root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, 3 * dt);

    const txt = `${Math.round(this.damage)}%  KO ${this.ringOuts}  [${MODES[this.mode]}]`;
    if (txt !== this.lastLabel) { setSpriteText(this.label, txt, this.damage > 100 ? '#ff6655' : '#ffffff', 0.22); this.lastLabel = txt; }

    if (this.mode === 0) { setColor(this.body, 0xff7333); return; }
    if (!this.nextFire) this.nextFire = now + 2;
    const tele = now > this.nextFire - 0.6;
    setColor(this.body, tele && (now * 10) % 1 > 0.5 ? 0xffffff : 0xff7333, tele ? 0.8 : 0);
    if (now >= this.nextFire) this.fire(now);
  }

  fire(now) {
    this.nextFire = now + 3.5;
    const orb = this.mode === 2 || (this.mode === 3 && this.shot % 2 === 1);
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
