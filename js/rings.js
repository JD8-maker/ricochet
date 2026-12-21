// RINGS: gold hoops strung along boost pads, grind rails and the spawn lanes. Run through them at speed.
//   - each ring: +6 boost and a chime that climbs in pitch while you chain them
//   - carrying ANY rings cuts incoming damage by 30% (combat.js) — but a hit SPILLS up to 12 of them
//   - CPUs spill rings too when you hit them, so aggression pays you in boost
import * as THREE from '../vendor/three.module.min.js?v=12210100';
import * as P from './physics.js?v=12210100';
import { pads, rails, railPoint, gates } from './world.js?v=12210100';
import { hitHooks } from './combat.js?v=12210100';
import { play } from './sfx.js?v=12210100';
import { impact } from './fx.js?v=12210100';

const MAX = 360, SPILL_LIFE = 5;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Vector3();
const _hidden = new THREE.Matrix4().makeScale(0, 0, 0);
const solid = (c) => !c.tags || (!c.tags.boostpad && !c.tags.trigger);

export class Rings {
  constructor(scene, player) {
    this.player = player;
    const geo = new THREE.TorusGeometry(0.34, 0.07, 6, 18);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffc81e, emissive: 0xffa000, emissiveIntensity: 0.75, metalness: 0.6, roughness: 0.25 });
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
    // two spawn lanes so every map opens with a ring dash toward the action
    if (spawn && dummySpawn) {
      const d = dummySpawn.clone().sub(spawn).setY(0);
      if (d.lengthSq() > 4) {
        const side = new THREE.Vector3(-d.z, 0, d.x).normalize().multiplyScalar(2.2);
        for (const s of [-1, 1]) this.line(spawn.clone().add(up).addScaledVector(side, s).addScaledVector(d.clone().normalize(), 2), d, 8, 2);
      }
    }
  }

  onHit(f, h, kb) {
    if (h.damage <= 0) return;
    const pl = this.player, byPlayer = h.source && (h.source === pl || (h.source.team === pl.team && f.team !== pl.team));
    const n = f === pl ? Math.min(f.rings || 0, 12) : byPlayer ? 3 : 0;   // rivals cough up 3 per hit you land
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
      if (r.pos.distanceToSquared(pc) < reach * reach * 1.4) { this.list.splice(i, 1); got++; }
    }
    if (got) {
      pl.rings = (pl.rings || 0) + got; pl.boost = Math.min(100, pl.boost + 6 * got);
      pl.health = Math.min(pl.maxHealth || 100, (pl.health ?? 100) + 2 * got);   // RINGS HEAL: +2 HP each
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
    this.drawn = n;
    this.im.instanceMatrix.needsUpdate = true;
  }
}
