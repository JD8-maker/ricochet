// RINGS: gold hoops strung along boost pads, grind rails and the spawn lanes. Run through them at speed.
//   - each ring: +6 boost and a chime that climbs in pitch while you chain them
//   - HIT = LOSE RINGS = LOSE HEALTH: every hit spills rings in proportion to the damage (1 ring per 2 HP lost,
//     up to 20). Grab them back fast and you heal the hit right back (+2 HP a ring)
//   - CPUs spill rings on any hit (5 melee, 3 from you, 2 otherwise) and pick loose rings up themselves
//   - BANKS: vaults restock every 30 s; each fighter gets a 4 s looting window, then 40 s locked out of that vault
//   - COMEBACK curve: rings heal 3 HP under 35% health, 2 normally, 1 above 80%
import * as THREE from '../vendor/three.module.min.js?v=12250358';
import * as P from './physics.js?v=12250358';
import { pads, rails, railPoint, gates, ringVaults } from './world.js?v=12250358';
import { hitHooks, fighters } from './combat.js?v=12250358';
import { play } from './sfx.js?v=12250358';
import { impact } from './fx.js?v=12250358';
import { toonMap, pretty } from './gfx.js?v=12250358';

const MAX = 640, SPILL_LIFE = 5;
export const VAULT_WINDOW = 4, VAULT_LOCK = 40;   // loot a bank for 4 s, then that bank shuts you out for 40 s
// COMEBACK: rings heal more when you're hurting, less when you're topped up (stops winners snowballing)
export const ringHeal = (hp, max = 100) => hp < max * 0.35 ? 3 : hp > max * 0.8 ? 1 : 2;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Vector3();
const _hidden = new THREE.Matrix4().makeScale(0, 0, 0);
const solid = (c) => !c.tags || (!c.tags.boostpad && !c.tags.trigger);

export class Rings {
  constructor(scene, player) {
    this.player = player;
    const geo = new THREE.TorusGeometry(0.34, 0.07, 8, 22);
    const mat = pretty(toonMap({ color: 0xffc21a, emissive: 0xffa000, emissiveIntensity: 0.28 }), { gloss: 1.6 });
    this.im = new THREE.InstancedMesh(geo, mat, MAX); this.im.frustumCulled = false;
    this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX; i++) this.im.setMatrixAt(i, _hidden);
    scene.add(this.im);
    this.list = []; this.chain = 0; this.chainT = 0; this.spin = 0;
    player.rings = 0;
    hitHooks.push((f, h, kb) => this.onHit(f, h, kb));
  }

  add(pos, spill = null) {
    if (this.list.length >= MAX) return;
    this.list.push({ pos: pos.clone(), vel: spill ? spill.clone() : null, life: spill ? SPILL_LIFE : Infinity, born: this.t || 0 });
  }

  // trail of rings in a straight line, stopping at walls
  line(from, dir, n, gap) {
    const d = dir.clone().normalize();
    const hit = P.raycast(from, d, n * gap, solid);
    const max = hit ? Math.floor((hit.dist - 0.6) / gap) : n;
    for (let i = 0; i < max; i++) this.add(from.clone().addScaledVector(d, i * gap));
  }

  layout(spawn, dummySpawn) {
    this.list.length = 0; this.chain = 0;
    this.player.rings = 0;
    const up = new THREE.Vector3(0, 1.15, 0);
    for (const p of pads) this.line(p.pos.clone().add(up).addScaledVector(p.dir, 3), p.dir, 9, 2.2);
    for (const r of rails) for (let s = 3; s < r.len - 2; s += 3.2) this.add(railPoint(r, s, new THREE.Vector3()).add(new THREE.Vector3(0, 1.3, 0)));
    for (const g of gates) for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, side = new THREE.Vector3().crossVectors(g.n, Math.abs(g.n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
      const upv = new THREE.Vector3().crossVectors(side, g.n);
      this.add(g.pos.clone().addScaledVector(side, Math.cos(a) * g.r * 0.6).addScaledVector(upv, Math.sin(a) * g.r * 0.6));
    }
    // bank vaults: a stacked pile of rings that restocks
    this.vaults = ringVaults.map((v) => ({ ...v, next: 0, ids: [] }));
    for (const v of this.vaults) this.fillVault(v);
    // two spawn lanes so every map opens with a ring dash toward the action
    if (spawn && dummySpawn) {
      const d = dummySpawn.clone().sub(spawn).setY(0);
      if (d.lengthSq() > 4) {
        const side = new THREE.Vector3(-d.z, 0, d.x).normalize().multiplyScalar(2.2);
        for (const s of [-1, 1]) this.line(spawn.clone().add(up).addScaledVector(side, s).addScaledVector(d.clone().normalize(), 2), d, 8, 2);
      }
    }
  }

  fillVault(v) {
    for (let i = 0; i < v.n; i++) {
      const a = i * 2.39996, r = 0.35 * Math.sqrt(i);
      this.add(v.pos.clone().add(new THREE.Vector3(Math.cos(a) * r, 0.5 + (i % 3) * 0.55, Math.sin(a) * r)));
      this.list[this.list.length - 1].vault = v;
    }
    v.count = v.n;
  }

  onHit(f, h, kb) {
    if (h.damage <= 0) return;
    const pl = this.player, byPlayer = h.source && (h.source === pl || (h.source.team === pl.team && f.team !== pl.team));
    if (byPlayer && f !== pl && h.melee) pl.addBoost && pl.addBoost(6);   // melee pays boost + rings, NOT a free heal
    const lost = f.lastDamage || h.damage * 2;
    // CPUs spill on ANY hit now (they pick rings up too), more for melee. Bosses spill only on death.
    const n = f === pl ? Math.min(f.rings || 0, 20, Math.max(1, Math.round(lost / 2))) : f.isBoss ? 0 : Math.min(h.melee ? 5 : byPlayer ? 3 : 2, Math.round(lost / 3));   // chip damage must not feed the victim
    if (!n) return;
    if (f === pl) f.rings -= n;
    const c = f.center ? f.center(_c) : _c.copy(f.feet()).setY(f.feet().y + 1);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      this.add(c, new THREE.Vector3(Math.cos(a) * 6, 7 + Math.random() * 3, Math.sin(a) * 6));
    }
    if (f === this.player) { play('ringloss', null, 0.8); this.chain = 0; }
    else play('ringloss', c, 0.6);
  }

  // per-fighter bank lockout: first grab opens a 4 s looting window, then 40 s locked out of THAT vault
  vaultOk(f, v, now) {
    const m = f.vaultT || (f.vaultT = new Map()), t = m.get(v);
    if (t === undefined || now > t + VAULT_WINDOW + VAULT_LOCK) { m.set(v, now); return true; }
    if (now <= t + VAULT_WINDOW) return true;
    if (f === this.player && now > (this.lockMsgT || 0)) {
      this.lockMsgT = now + 2;
      impact(v.pos.clone().setY(v.pos.y + 2.2), 0xff6b4d, `VAULT LOCKED ${Math.ceil(t + VAULT_WINDOW + VAULT_LOCK - now)}s`, 0.8);
    }
    return false;
  }

  // CPUs grab loose rings (spilled + vault) they run through: +HP on the comeback curve
  cpuPickup(now) {
    const fs = fighters;
    for (const f of fs) {
      if (f === this.player || f.dead || f.isBoss || f.arenaOut || !(f.health > 0) || !f.root?.visible) continue;
      const p = f.feet(), cx = p.x, cy = p.y + 0.9, cz = p.z;
      for (let i = this.list.length - 1; i >= 0; i--) {
        const r = this.list[i];
        if (!r.vel && !r.vault) continue;
        if (r.vel && SPILL_LIFE - r.life < 0.35) continue;
        const dx = r.pos.x - cx, dy = r.pos.y - cy, dz = r.pos.z - cz;
        if (dx * dx + dy * dy + dz * dz > 2.2) continue;
        if (r.vault) { if (!this.vaultOk(f, r.vault, now)) continue; r.vault.count--; if (r.vault.count <= 0) r.vault.next = now + 30; }
        this.list.splice(i, 1);
        f.health = Math.min(f.maxHealth || 100, f.health + (r.vault ? ringHeal(f.health, f.maxHealth || 100) : 1));   // spilled rings: 1 HP, or flamethrowers HEAL people
      }
    }
  }

  // nearest loose ring for a CPU to go grab (or null)
  nearestLoose(pos, maxD = 18) {
    let best = null, bd = maxD * maxD;
    for (const r of this.list) {
      if (!r.vel && !r.vault) continue;
      const d = r.pos.distanceToSquared(pos); if (d < bd) { bd = d; best = r.pos; }
    }
    return best;
  }

  tick(dt, now) {
    this.t = now; this.spin += dt * 4;
    const pl = this.player, pc = pl.center(_c);
    const reach = 1.25 + Math.min(1, Math.hypot(pl.vel.x, pl.vel.z) / 30) * 0.6;   // faster = fatter pickup
    if (now > this.chainT) this.chain = 0;
    let got = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i];
      if (r.vel) {   // spilled: bounce around, blink out
        r.life -= dt; if (r.life <= 0) { this.list.splice(i, 1); continue; }
        r.vel.y -= 22 * dt; r.pos.addScaledVector(r.vel, dt);
        if (P.overlapSphere(r.pos, 0.3, solid)) { r.pos.addScaledVector(r.vel, -dt); r.vel.y = Math.abs(r.vel.y) * 0.6; r.vel.x *= 0.7; r.vel.z *= 0.7; }
        if (r.pos.y < -40) { this.list.splice(i, 1); continue; }
      }
      if (r.vel && SPILL_LIFE - r.life < 0.35) continue;   // can't instantly re-grab what you just dropped
      const rr = reach * (pl.char?.special === 'treasure' ? 2.6 : 1);   // SABLE: ring magnet
      if (r.pos.distanceToSquared(pc) < rr * rr * 1.4) {
        if (r.vault && !this.vaultOk(pl, r.vault, now)) continue;
        if (r.vault) { r.vault.count--; if (r.vault.count <= 0) { r.vault.next = now + 30; impact(r.vault.pos.clone().setY(r.vault.pos.y + 2), 0xffd21f, 'VAULT CLEANED OUT!', 1); } }
        this.list.splice(i, 1); got++;
      }
    }
    if (this.vaults) for (const v of this.vaults) if (v.count <= 0 && v.next && now > v.next) { v.next = 0; this.fillVault(v); }
    this.cpuPickup(now);
    if (got) {
      pl.rings = (pl.rings || 0) + got; pl.boost = Math.min(100, pl.boost + 6 * got);
      for (let k = 0; k < got; k++) pl.health = Math.min(pl.maxHealth || 100, (pl.health ?? 100) + ringHeal(pl.health ?? 100, pl.maxHealth || 100));
      this.chain += got; this.chainT = now + 0.9;
      play('ring', null, 0.7);
      if (this.chain % 10 === 0 || (this.chain >= 10 && got > 1 && this.chain % 10 < got))
        impact(pc.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xffd21f, `${pl.rings} RINGS`, 0.8);
    }
    // draw
    const n = Math.min(this.list.length, MAX);
    for (let i = 0; i < n; i++) {
      const r = this.list[i];
      const blink = r.vel && r.life < 1.5 && Math.sin(now * 30) < 0;
      if (blink) { this.im.setMatrixAt(i, _hidden); continue; }
      _q.setFromEuler(_e.set(0, this.spin + i * 0.3, 0));
      this.im.setMatrixAt(i, _m.compose(r.pos, _q, _s.set(1, 1, 1)));
    }
    for (let i = n; i < this.drawn; i++) this.im.setMatrixAt(i, _hidden);
    this.drawn = n; this.im.count = n;
    this.im.instanceMatrix.needsUpdate = true;
  }
}
