// BOSS: OVERCLOCK — a hovering war-core the size of a house. It circles you, telegraphs every attack with its eye,
// and gets meaner at 66% and 33% health. Every bullet it fires can be caught / reflected like any other shot, so
// the best damage is its own ammo thrown back. After a SLAM it sits stunned in the dirt: its core takes DOUBLE damage.
//   RING   - a flat ring of orbs at your height: jump it
//   SWARM  - homing mini-missiles: outrun them, or swat them back
//   SNIPE  - three leading sniper rounds (eye glows green first): keep strafing
//   SLAM   - eye goes red, it rises, then crashes down on you with a shockwave: dash out
import * as THREE from '../vendor/three.module.min.js?v=12252308';
import { GEO, mesh, setColor } from './gfx.js?v=12252308';
import { fighters, applyHit } from './combat.js?v=12252308';
import { spawn, ORB, BOLT, SNIPE, SWARM } from './projectiles.js?v=12252308';
import { homingTargets } from './world.js?v=12252308';
import { impact } from './fx.js?v=12252308';
import { play } from './sfx.js?v=12252308';

const TEAM = 66;
const EYE = { idle: 0xffd21f, ring: 0x48f0d4, swarm: 0xff6bd5, snipe: 0x7dff4d, slam: 0xff2a3a, stun: 0x6a6a7a, hail: 0x9ae8ff };

export class Boss {
  constructor(scene) {
    this.scene = scene;
    const g = this.g = new THREE.Group(); g.visible = false; scene.add(g);
    this.core = mesh(GEO.sphere, 0x2a2f4a, { parent: g }); this.core.scale.setScalar(4.4);
    for (let i = 0; i < 6; i++) {                         // armour plates
      const pl = mesh(GEO.box, i % 2 ? 0xff2a3a : 0xffd21f, { parent: g });
      const a = i / 6 * Math.PI * 2; pl.scale.set(1.6, 2.6, 0.5); pl.position.set(Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2); pl.lookAt(0, 0, 0);
    }
    this.eye = mesh(GEO.sphere, EYE.idle, { parent: g, emissive: 1, outline: false }); this.eye.scale.setScalar(1.5); this.eye.position.set(0, 0.3, -1.8);
    const pupil = mesh(GEO.sphere, 0x050814, { parent: this.eye, outline: false }); pupil.scale.setScalar(0.45); pupil.position.z = -0.4;
    this.halo = new THREE.Group(); g.add(this.halo);
    for (const [r, tilt, c] of [[3.6, 0.3, 0x48f0d4], [4.3, -0.5, 0xff4fa3]]) {
      const ring = mesh(GEO.torus, c, { parent: this.halo, emissive: 0.8, outline: false }); ring.scale.set(r * 2, r * 2, 2); ring.rotation.x = Math.PI / 2 + tilt;
    }
    for (const s of [-1, 1]) {                            // side cannons
      const c = mesh(GEO.cyl, 0x444a66, { parent: g }); c.scale.set(0.8, 2.4, 0.8); c.rotation.x = Math.PI / 2; c.position.set(s * 2.6, -0.6, -1.2);
    }
    // HP bar floating above it
    this.cv = document.createElement('canvas'); this.cv.width = 512; this.cv.height = 64;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true }));
    this.bar.scale.set(7, 0.875, 1); this.bar.position.y = 4.2; this.bar.renderOrder = 10; g.add(this.bar);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; scene.add(this.shadow);
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.active = false;
  }

  start(center, player, level = 'hard', now = 0, opts = {}) {
    this.player = player; this.center = center.clone(); this.groundY = center.y;
    this.name = opts.name || 'OVERCLOCK'; this.coreColor = opts.core || 0x2a2f4a;
    this.maxHealth = (opts.hp || 1) * ({ easy: 600, hard: 900, brutal: 1300 }[level] || 900); this.health = this.maxHealth;
    this.rate = (opts.rate || 1) * ({ easy: 1.3, hard: 1, brutal: 0.75 }[level] || 1);
    setColor(this.core, this.coreColor, 0);
    this.pos.copy(center).add(new THREE.Vector3(0, 7, -6)); this.vel.set(0, 0, 0);
    this.g.position.copy(this.pos); this.g.visible = true; this.active = true; this.dead = false;
    this.team = TEAM; this.radius = 2.4; this.height = 4.8; this.weight = 99; this.damage = 0; this.ringOuts = 0;
    // per-raider personality: attack order + slam shockwave size
    this.seq = opts.seq || ['ring', 'swarm', 'snipe', 'slam']; this.slamR = opts.slamR || 7.5;
    this.dmgBy = new Map();   // who did how much: raid rewards are split by contribution
    this.state = 'hover'; this.stateT = now + 2; this.attackIdx = 0; this.phase = 1; this.orbit = 0; this.stunUntil = 0;
    this.f = this.makeFighter();
    if (!fighters.includes(this.f)) fighters.push(this.f);
    this.homing = { kind: 'opponent', ref: this.f, range: 40, bounceUp: 12, arriveRadius: 2.4, owner: this.f, point: (o) => o.copy(this.pos) };
    homingTargets.push(this.homing);
    this.drawBar();
    return this;
  }

  makeFighter() {
    const b = this, base = new THREE.Vector3();
    const f = {
      team: TEAM, isBoss: true, radius: 2.4, height: 4.8, weight: 99, damage: 0, ringOuts: 0, rings: 0, active: true,
      get maxHealth() { return b.maxHealth; }, set maxHealth(v) {},
      get health() { return b.health; }, set health(v) { b.health = v; },
      pos: b.pos, vel: b.vel, get char() { return { name: b.name }; },
      feet: () => base.copy(b.pos).setY(b.pos.y - 2.4),
      center: (o) => o.copy(b.pos),
      knockback: (dv) => { b.vel.addScaledVector(dv, 0.15); },
      guard: () => (b.state === 'stunned' ? 2 : 1),          // stunned after a slam: core exposed, double damage
      onHit: (h) => { if (h.source && b.dmgBy) b.dmgBy.set(h.source, (b.dmgBy.get(h.source) || 0) + (f.lastDamage || 0)); setColor(b.core, 0xffffff, 0.8); b.flashT = 0.08; b.drawBar(); if (b.state === 'stunned') impact(h.point || b.pos, 0xff2a3a, 'CRIT!', 1); },
    };
    f.hit = (info) => applyHit(f, info);
    return f;
  }

  stop() {
    this.active = false; this.g.visible = false; this.shadow.material.opacity = 0;
    if (this.f) { const i = fighters.indexOf(this.f); if (i >= 0) fighters.splice(i, 1); }
    const h = homingTargets.indexOf(this.homing); if (h >= 0) homingTargets.splice(h, 1);
  }

  drawBar() {
    const x = this.cv.getContext('2d'), w = 512, k = Math.max(0, this.health / this.maxHealth);
    x.clearRect(0, 0, w, 64);
    x.fillStyle = '#050814'; x.beginPath(); x.moveTo(20, 8); x.lineTo(w, 8); x.lineTo(w - 20, 56); x.lineTo(0, 56); x.fill();
    x.fillStyle = k > 0.66 ? '#ffd21f' : k > 0.33 ? '#ff8a1a' : '#ff2a3a';
    x.beginPath(); x.moveTo(26, 14); x.lineTo(26 + (w - 40) * k, 14); x.lineTo(14 + (w - 40) * k, 50); x.lineTo(14, 50); x.fill();
    x.font = 'italic 900 26px "Arial Black", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 5; x.strokeStyle = '#050814'; x.strokeText(this.name || 'OVERCLOCK', w / 2, 33); x.fillStyle = '#ffffff'; x.fillText(this.name || 'OVERCLOCK', w / 2, 33);
    this.tex.needsUpdate = true;
  }

  eyeColor(c) { setColor(this.eye, c, 1); }

  shoot(cfg, from, dir, speed, now) {
    return spawn(cfg, from.clone(), dir.clone().normalize().multiplyScalar(speed), TEAM, this.f, now);
  }

  /** Returns 'dead' the frame it dies. */
  tick(dt, now) {
    if (!this.active) return null;
    const pl = this.player, ppos = pl.pos;
    if (this.flashT > 0 && (this.flashT -= dt) <= 0) setColor(this.core, this.coreColor || 0x2a2f4a, 0);
    this.halo.rotation.y += dt * (this.phase * 0.9);
    if (this.health <= 0 && !this.dead) {
      this.dead = true; this.active = false;
      for (let i = 0; i < 6; i++) impact(this.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5)), i % 2 ? 0xffd21f : 0xff2a3a, i === 0 ? 'SYSTEM CRASH!' : null, 1.6);
      play('ringout', this.pos, 1); this.stop(); return 'dead';
    }
    const k = this.health / this.maxHealth, newPhase = k < 0.33 ? 3 : k < 0.66 ? 2 : 1;
    if (newPhase > this.phase) { this.phase = newPhase; this.state = 'hover'; this.stateT = now + 1.2; this.vel.y += 6; play('overdrive', this.pos, 1); this.phaseChanged = newPhase; }
    const speedUp = this.rate * (this.phase === 3 ? 0.62 : this.phase === 2 ? 0.8 : 1);

    // face the player
    const look = ppos.clone().setY(this.pos.y);
    if (look.distanceToSquared(this.pos) > 0.01 && this.state !== 'stunned') { this.g.lookAt(look); this.g.rotateY(Math.PI); }

    if (this.state === 'hover' || this.state === 'ring' || this.state === 'swarm' || this.state === 'snipe') {
      // orbit the player at 15-20 m, bobbing at 6-9 m up
      this.orbit += dt * (0.25 + this.phase * 0.12);
      const r = 17 - this.phase * 1.5, want = new THREE.Vector3(ppos.x + Math.cos(this.orbit) * r, Math.max(this.groundY, ppos.y) + 7 + Math.sin(now * 1.3) * 1.2, ppos.z + Math.sin(this.orbit) * r);
      this.vel.lerp(want.sub(this.pos).multiplyScalar(1.4), Math.min(1, dt * 2));
    }
    if (this.state === 'hover' && now > this.stateT) {
      const seq = this.seq;
      this.state = seq[this.attackIdx++ % seq.length]; this.stateT = now + 0.9 * speedUp; this.shots = 0;
      this.eyeColor(EYE[this.state]); play('catch', this.pos, 0.7);
      if (this.state === 'slam') { this.slamAt = ppos.clone(); this.stateT = now + 1.1 * speedUp; }
    }
    const muzzle = this.pos.clone().add(new THREE.Vector3(0, -0.4, 0));
    const aimAt = ppos.clone().setY(ppos.y + 1.2);
    if (this.state === 'ring' && now > this.stateT) {
      const n = 14 + this.phase * 4, y = Math.max(ppos.y + 0.9, this.groundY + 0.9);
      const from = new THREE.Vector3(this.pos.x, y, this.pos.z);
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + this.shots * 0.2; this.shoot(i % 3 ? BOLT : ORB, from, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), 13, now); }
      play('orb', this.pos, 1);
      this.shots++;
      if (this.shots >= this.phase) this.toHover(now, 1.6 * speedUp); else this.stateT = now + 0.7;
    }
    if (this.state === 'swarm' && now > this.stateT) {
      const n = 4 + this.phase * 2;
      for (let i = 0; i < n; i++) {
        const fan = new THREE.Vector3(Math.cos(i / n * Math.PI * 2), 0.8, Math.sin(i / n * Math.PI * 2));
        const p = this.shoot(SWARM, muzzle, fan, SWARM.speed, now);
        p.command(aimAt.clone(), pl, SWARM.speed * 0.85, this.f, now); p.guide.turn = 1.6 + (i % 3) * 0.35; p.vel.copy(fan).normalize().multiplyScalar(SWARM.speed);
      }
      play('whoosh', this.pos, 1); this.toHover(now, 2 * speedUp);
    }
    if (this.state === 'hail' && now > this.stateT) {
      // HAIL: a cluster of ice orbs drops out of the sky around the target. Look up, keep moving.
      const n = 6 + this.phase * 3;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * 6;
        const from = new THREE.Vector3(ppos.x + Math.cos(a) * r + pl.vel.x * 0.5, ppos.y + 16, ppos.z + Math.sin(a) * r + pl.vel.z * 0.5);
        this.shoot(i % 2 ? ORB : BOLT, from, new THREE.Vector3((Math.random() - 0.5) * 0.2, -1, (Math.random() - 0.5) * 0.2), 17, now);
      }
      play('orb', this.pos, 1); this.shots++;
      if (this.shots >= 1 + this.phase) this.toHover(now, 1.5 * speedUp); else this.stateT = now + 0.8;
    }
    if (this.state === 'snipe' && now > this.stateT) {
      const dist = aimAt.distanceTo(muzzle), lead = aimAt.clone().addScaledVector(pl.vel, Math.min(0.6, dist / SNIPE.speed) * (0.5 + this.shots * 0.25));
      this.shoot(SNIPE, muzzle, lead.sub(muzzle), SNIPE.speed * 0.55, now); play('pew', this.pos, 1);
      this.shots++;
      if (this.shots >= 2 + this.phase) this.toHover(now, 1.4 * speedUp); else this.stateT = now + 0.35;
    }
    if (this.state === 'slam') {
      // telegraph: rise above the marked spot with a red target circle on the floor
      const above = this.slamAt.clone().setY(this.slamAt.y + 12);
      this.vel.lerp(above.sub(this.pos).multiplyScalar(2.5), Math.min(1, dt * 4));
      this.shadow.position.copy(this.slamAt).setY(this.slamAt.y + 0.06); this.shadow.scale.setScalar(this.slamR - 0.5);
      this.shadow.material.opacity = 0.25 + 0.25 * Math.sin(now * 20);
      if (now > this.stateT) { this.state = 'dive'; this.vel.set(0, -45, 0); this.vel.x = (this.slamAt.x - this.pos.x) * 3; this.vel.z = (this.slamAt.z - this.pos.z) * 3; }
    }
    if (this.state === 'dive' && this.pos.y - 2.4 <= this.slamAt.y + 0.1) {
      this.pos.y = this.slamAt.y + 2.4; this.vel.set(0, 0, 0); this.shadow.material.opacity = 0;
      this.state = 'stunned'; this.stateT = now + 2.4 * (this.phase === 3 ? 0.75 : 1); this.eyeColor(EYE.stun);
      impact(this.slamAt.clone().setY(this.slamAt.y + 0.5), 0xff2a3a, 'SLAM!', 1.8); play('ringout', this.pos, 1);
      for (const f of fighters) {
        if (f.team === TEAM || f.active === false || f.arenaOut || !f.feet) continue;
        const d = f.feet().distanceTo(this.slamAt); if (d > this.slamR) continue;
        const dir = f.feet().clone().sub(this.slamAt).setY(0); if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
        dir.normalize().setY(0.9);
        f.hit({ damage: 14 * (1 - d / (this.slamR + 1.5)), base: 12, growth: 10, dir, point: f.feet().clone().setY(f.feet().y + 1), source: this.f });
      }
      impact(this.pos.clone(), 0xffd21f, 'CORE EXPOSED!', 1.2);
    }
    if (this.state === 'stunned') { this.vel.multiplyScalar(0.8); if (now > this.stateT) { this.toHover(now, 0.6); this.vel.y = 10; } }
    this.vel.clampLength(0, 60);
    this.pos.addScaledVector(this.vel, dt);
    if (this.state !== 'dive' && this.state !== 'stunned') this.pos.y = Math.max(this.pos.y, this.groundY + 3);
    this.g.position.copy(this.pos);
    return null;
  }
  toHover(now, wait) { this.state = 'hover'; this.stateT = now + wait; this.eyeColor(EYE.idle); }
}
