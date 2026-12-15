// Bullet control ("Command"):
//   1. TAG:     touch any flying bullet/orb with an OPEN hand, gently (no grip, no trigger, slow hand).
//               It freezes and hovers where you touched it, glowing, and stays there until you send it.
//               Tag as many as you like; each hand keeps its own queue.
//   2. AIM:     while a hand has tagged bullets, a laser comes out of it showing where they'll go.
//   3. SEND:    squeeze GRIP (away from anything grabbable). The oldest tagged bullet flies to the laser
//               point; if you point at an enemy it homes in on them. Squeeze again for the next one.
//   Desktop: Z = tag the bullet under your crosshair / send the next tagged bullet to the crosshair.
import * as THREE from '../vendor/three.module.min.js?v=12150314';
import * as P from './physics.js?v=12150314';
import { active as projectiles } from './projectiles.js?v=12150314';
import { fighters } from './combat.js?v=12150314';
import { GEO, mesh, basic } from './gfx.js?v=12150314';
import { impact } from './fx.js?v=12150314';
import { play } from './sfx.js?v=12150314';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();
const SEND_SPEED = 22;

export class Commander {
  constructor(game, scene) {
    this.game = game;
    this.queues = new Map(); // hand -> [projectile]
    this.lasers = new Map();
    this.scene = scene;
  }

  queue(hand) { let q = this.queues.get(hand); if (!q) { q = []; this.queues.set(hand, q); } return q; }
  laser(hand) {
    let l = this.lasers.get(hand);
    if (!l) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xff66ff, transparent: true, opacity: 0.85 }));
      line.frustumCulled = false;
      const dot = mesh(GEO.sphere, 0xff66ff, { emissive: 1, outline: false }); dot.scale.setScalar(0.25);
      this.scene.add(line); this.scene.add(dot);
      l = { line, dot }; this.lasers.set(hand, l);
    }
    return l;
  }
  hasTagged(hand) { this.prune(hand); return this.queue(hand).length > 0; }
  prune(hand) {
    const q = this.queue(hand);
    for (let i = q.length - 1; i >= 0; i--) if (q[i].state !== 'flying' || q[i].tagHand !== hand) q.splice(i, 1);
  }

  // ---- tagging
  tryTag(hand) {
    if (hand.in.grip.held || hand.in.trigger.held || hand.vel.length() > 2.2) return false;
    const hp = hand.worldPos(_a);
    for (const p of projectiles) {
      if (p.state !== 'flying' || p.tagHand || p.ridden || p.holder) continue;
      if (p.owner === this.game.player && p.age < 0.3) continue; // don't instantly tag your own fresh shot
      if (hp.distanceTo(p.pos) > p.radius + 0.12) continue;
      this.tag(p, hand);
      return true;
    }
    return false;
  }
  tag(p, hand) {
    p.tag(hand, this.game.player, this.game.now);
    this.queue(hand).push(p);
    impact(p.pos, p.cfg.color, 'TAGGED', 0.5);
    play('catch', p.pos, 0.5);
    hand.pulse(0.5, 40);
    this.game.overdrive.register('tag');
  }

  // ---- aiming / sending
  aim(origin, dir, out) {
    // enemy within ~7 degrees -> lock on
    let best = null, bestAng = THREE.MathUtils.degToRad(7);
    for (const f of fighters) {
      if (f.team === this.game.player.team) continue;
      const c = _c.copy(f.feet()).setY(f.feet().y + f.height * 0.55);
      const to = c.clone().sub(origin);
      if (to.length() > 80) continue;
      const a = dir.angleTo(to);
      if (a < bestAng) { bestAng = a; best = f; }
    }
    if (best) { out.copy(best.feet()).setY(best.feet().y + best.height * 0.55); return best; }
    const hit = P.raycast(origin, dir, 60, (c) => !c.tags.projectile, 0.5);
    if (hit) out.copy(hit.point); else out.copy(origin).addScaledVector(dir, 60);
    return null;
  }

  send(hand, origin, dir) {
    this.prune(hand);
    const p = this.queue(hand).shift();
    if (!p) return false;
    const target = new THREE.Vector3();
    const fighter = this.aim(origin, dir, target);
    p.command(target, fighter, SEND_SPEED, this.game.player, this.game.now);
    impact(p.pos, p.cfg.color, fighter ? 'LOCKED!' : 'GO!', 0.55);
    play('whoosh', p.pos, 0.8);
    hand.pulse(0.8, 60);
    this.game.overdrive.register('command');
    return true;
  }

  // per-frame: lasers for hands holding tags; desktop Z handling
  tick(frame, hands, camera, vr) {
    for (const hand of hands) {
      const l = this.laser(hand);
      const on = this.hasTagged(hand);
      l.line.visible = l.dot.visible = on;
      if (!on) continue;
      const o = hand.worldPos(_a), d = hand.forward(_b);
      if (!vr) { camera.getWorldPosition(o); camera.getWorldDirection(d); o.addScaledVector(d, 0.3); }
      const t = new THREE.Vector3();
      const f = this.aim(o, d, t);
      const pos = l.line.geometry.attributes.position;
      pos.setXYZ(0, o.x, o.y - (vr ? 0 : 0.15), o.z); pos.setXYZ(1, t.x, t.y, t.z); pos.needsUpdate = true;
      l.dot.position.copy(t);
      l.line.material.color.set(f ? 0xff3333 : 0xff66ff);
    }
    if (!vr && frame.command && frame.command.pressed) this.desktop(hands[0], camera);
  }

  desktop(hand, camera) {
    const o = camera.getWorldPosition(new THREE.Vector3()), d = camera.getWorldDirection(new THREE.Vector3());
    // tag the bullet nearest the crosshair (within 10 deg, 20 m) if there is one
    let best = null, bestAng = THREE.MathUtils.degToRad(10);
    for (const p of projectiles) {
      if (p.state !== 'flying' || p.tagHand || p.ridden || p.holder) continue;
      const to = _c.copy(p.pos).sub(o); if (to.length() > 20) continue;
      const a = d.angleTo(to); if (a < bestAng) { bestAng = a; best = p; }
    }
    if (best) { this.tag(best, hand); return; }
    this.send(hand, o, d);
  }
}
