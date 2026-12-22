// Arcade speed-combat layer on top of the base fighting:
//   CYCLONE   - the boost tornado now leaves a spinning twister behind that SUCKS rivals in, lifts them, chips
//               them every 0.35 s (each tick counts as a combo hit) and flings them out when it dies
//   HOMING CHAIN - land a homing attack and another rival within 14 m = the homing cooldown resets (up to x5)
//   AIR HANG  - land a hit in the air on a juggled rival: you both float for a beat so the combo keeps going
//   FINISHER  - every 5th hit of one combo is a FINISHER: double launch + a slice of bullet time
//   PARRY     - dash just before a melee hit lands: no damage, the attacker is stunned, bullet time, counter!
import * as THREE from '../vendor/three.module.min.js?v=12221200';
import { fighters, hitHooks } from './combat.js?v=12221200';
import { impact } from './fx.js?v=12221200';
import { play } from './sfx.js?v=12221200';

const cyclones = [];
const MATS = [0x63efff, 0x81a8ff, 0xffffff, 0x48f0d4].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
const RING = new THREE.TorusGeometry(1, 0.05, 5, 28);
const enemies = (player) => fighters.filter((f) => f !== player && f.team !== player.team && !f.dead && f.active !== false && !f.arenaOut && f.feet && f.health > 0);

export class Frontiers {
  constructor(game, scene) {
    this.game = game; this.scene = scene; this.homingChain = 0;
    hitHooks.push((f, h) => this.onHit(f, h));
  }

  spawnCyclone(pos, now) {
    const g = new THREE.Group(); g.position.copy(pos); this.scene.add(g);
    for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(RING, MATS[i % 4]); const s = 0.9 + i * 0.32; r.scale.set(s, s, 1); r.rotation.x = Math.PI / 2; r.position.y = i * 0.6; g.add(r); }
    cyclones.push({ g, pos: pos.clone(), born: now, until: now + 2.2, nextTick: now + 0.3, caught: new Set() });
    play('whoosh', pos, 1);
  }

  onHit(f, h) {
    const g = this.game, pl = g.player, now = g.now || 0;
    if (h.source !== pl || f === pl) return;
    // AIR HANG: juggling in the air keeps you both up
    if (pl.state === 'air' && (f.comboCount || 0) >= 2) {
      pl.vel.y = Math.max(pl.vel.y, 3); pl.vel.x *= 0.7; pl.vel.z *= 0.7;
      if (f.vel && !f.isBoss) f.vel.y = Math.max(f.vel.y, 5);
    }
    // FINISHER on every 5th hit of a combo
    if ((f.comboCount || 0) >= 5 && (f.comboCount % 5) === 0 && f.knockback && !f.isBoss) {
      const dir = (h.dir ? h.dir.clone() : new THREE.Vector3(0, 1, 0)).setY(0).normalize().setY(0.9).normalize();
      f.knockback(dir.multiplyScalar(9), 0.6);
      impact((h.point || f.feet()).clone().setY((h.point || f.feet()).y + 0.8), 0xffd21f, 'FINISHER!', 2);
      play('overdrive', h.point, 0.8); g.bulletTime(0.5);
      if (g.overdrive) g.overdrive.register('trick');
    }
  }

  // PARRY: wraps the player's guard. Melee hits only (projectiles carry a trajectoryAction/time from a shot).
  installParry(player) {
    const prev = player.guard;
    player.guard = (h) => {
      const now = this.game.now || 0, dashAt = player.t.lastDashAt ?? -99;
      const melee = h.source && h.source !== player && h.time === undefined && !h.trajectoryAction && !(h.source.isBoss);
      if (melee && now - dashAt < 0.25 && now > (this.parryCd || 0)) {
        this.parryCd = now + 0.6;
        const src = h.source;
        if (src) { src.stunT = now + 1.1; src.windup = 0; src.nextPunch = now + 1.2; if (src.vel && src.feet) src.vel.add(src.feet().clone().sub(player.pos).setY(0).normalize().multiplyScalar(6).setY(3)); }
        impact(player.center(new THREE.Vector3()).add(new THREE.Vector3(0, 0.4, 0)), 0x80e6ff, 'PARRY! COUNTER!', 1.6);
        play('swat', player.pos, 1); this.game.bulletTime(0.6);
        if (this.game.overdrive) this.game.overdrive.register('trick');
        return 0;
      }
      return prev ? prev(h) : 1;
    };
  }

  /** Called from player.arriveHoming after an opponent hit; returns the cooldown to use. */
  homingCooldown(player, target, now) {
    const near = enemies(player).some((f) => f.feet().distanceTo(player.pos) < 14);
    if (near && this.homingChain < 5) {
      this.homingChain++;
      if (this.homingChain >= 2) impact(player.center(new THREE.Vector3()), 0x62efff, `HOMING x${this.homingChain}`, 0.9 + this.homingChain * 0.1);
      this.chainUntil = now + 2;
      return 0.22;
    }
    this.homingChain = 0;
    return 1.55;
  }

  tick(dt, now) {
    if (this.chainUntil && now > this.chainUntil) { this.homingChain = 0; this.chainUntil = 0; }
    const pl = this.game.player;
    for (let i = cyclones.length - 1; i >= 0; i--) {
      const c = cyclones[i], life = (now - c.born) / (c.until - c.born);
      c.g.rotation.y += dt * 14;
      c.g.children.forEach((r, k) => { r.position.x = Math.sin(now * 6 + k) * 0.25; r.position.z = Math.cos(now * 6 + k) * 0.25; });
      for (const m of MATS) m.opacity = 0.5 * Math.min(1, (1 - life) * 4);
      const tickNow = now >= c.nextTick; if (tickNow) c.nextTick = now + 0.35;
      for (const f of enemies(pl)) {
        if (f.isBoss || !f.vel) continue;
        const p = f.feet(), dx = c.pos.x - p.x, dz = c.pos.z - p.z, d = Math.hypot(dx, dz);
        if (d > 6.5 || p.y > c.pos.y + 7 || p.y < c.pos.y - 2) continue;
        c.caught.add(f);
        // swirl: pull in + spin around + lift to ~3 m
        const tang = new THREE.Vector3(-dz, 0, dx).normalize().multiplyScalar(9);
        const pull = new THREE.Vector3(dx, 0, dz).multiplyScalar(d > 1.2 ? 2.2 : 0);
        const want = tang.add(pull); want.y = (c.pos.y + 3 - p.y) * 3;
        f.vel.lerp(want, Math.min(1, dt * 6));
        if (f.stunT !== undefined) f.stunT = Math.max(f.stunT, now + 0.2);
        if (tickNow) f.hit({ damage: 1.1, base: 0, growth: 0, knockbackScale: 0, dir: new THREE.Vector3(0, 1, 0), point: p.clone().setY(p.y + 1), source: pl });
      }
      if (now >= c.until) {
        for (const f of c.caught) {
          if (!f.feet || f.health <= 0) continue;
          const out = f.feet().clone().sub(c.pos).setY(0); if (out.lengthSq() < 0.01) out.set(1, 0, 0);
          f.hit({ damage: 4, base: 9, growth: 7, dir: out.normalize().setY(1.1), point: f.feet().clone().setY(f.feet().y + 1), source: pl });
        }
        if (c.caught.size) impact(c.pos.clone().setY(c.pos.y + 3), 0x62efff, 'CYCLONE!', 1.6);
        this.scene.remove(c.g); cyclones.splice(i, 1);
      }
    }
  }
  clear() { for (const c of cyclones) this.scene.remove(c.g); cyclones.length = 0; this.homingChain = 0; }
}
