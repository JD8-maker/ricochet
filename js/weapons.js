// Gun pickups. Floating guns on pedestals around the arena: reach out with your RIGHT hand and squeeze grip
// to take one (desktop: stand next to it, press R). It replaces your blaster until its ammo runs out.
//   SHOTGUN - 9-pellet blast, huge knockback up close, recoil shoves YOU backwards (shotgun-jump off the ground)
//   SNIPER  - instant-feeling round that ricochets off walls 3 times, big damage
//   ROCKET  - slow rocket, splash knockback; shoot your feet to ROCKET JUMP (no self damage)
//   GRAPPLE - hold trigger: hook a wall and get reeled in; hook an enemy and yank them to you. Unlimited.
// Stands respawn their gun 8 s after it's taken.
import * as THREE from '../vendor/three.module.min.js?v=12150346';
import * as P from './physics.js?v=12150346';
import { GEO, mesh, textSprite, setSpriteText } from './gfx.js?v=12150346';
import { spawn, PELLET, SNIPE, ROCKET } from './projectiles.js?v=12150346';
import { fighters } from './combat.js?v=12150346';
import { impact } from './fx.js?v=12150346';
import { play } from './sfx.js?v=12150346';

export const WEAPONS = {
  shotgun: { name: 'SHOTGUN', ammo: 6, cooldown: 0.65, color: 0xff8a1a },
  sniper:  { name: 'SNIPER',  ammo: 5, cooldown: 0.9,  color: 0x7dff4d },
  rocket:  { name: 'ROCKET',  ammo: 4, cooldown: 0.85, color: 0xff3b2e },
  grapple: { name: 'GRAPPLE', ammo: Infinity, cooldown: 0.15, color: 0x33e6ff },
};

// Spots: near spawn, east platform, west platform, high south platform, plus the wall-run side.
const SPOTS = [
  ['shotgun', -4, 0, 4], ['grapple', 4, 0, 4], ['rocket', 22, 0.5, 2.5], ['sniper', -22, 4, 2.5], ['rocket', 0, 9, -21], ['grapple', -7, 0, -3],
];

function gunModel(id, parent) {
  const g = new THREE.Group(); parent.add(g);
  const W = WEAPONS[id];
  const add = (geo, c, sx, sy, sz, x, y, z, rx = 0) => { const m = mesh(geo, c, { parent: g }); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.x = rx; return m; };
  if (id === 'shotgun') {
    add(GEO.box, 0x6a3b1f, 0.06, 0.08, 0.2, 0, 0.01, 0.02);
    add(GEO.cyl, 0x333344, 0.04, 0.32, 0.04, -0.02, 0.05, -0.2, Math.PI / 2);
    add(GEO.cyl, 0x333344, 0.04, 0.32, 0.04, 0.02, 0.05, -0.2, Math.PI / 2);
    add(GEO.box, W.color, 0.07, 0.04, 0.1, 0, 0.0, -0.12);
  } else if (id === 'sniper') {
    add(GEO.box, 0x2d4a2d, 0.05, 0.08, 0.32, 0, 0.02, -0.04);
    add(GEO.cyl, 0x222222, 0.025, 0.42, 0.025, 0, 0.05, -0.38, Math.PI / 2);
    add(GEO.cyl, W.color, 0.045, 0.14, 0.045, 0, 0.11, -0.06, Math.PI / 2);
  } else if (id === 'rocket') {
    add(GEO.cyl, 0x6b6b7a, 0.11, 0.5, 0.11, 0, 0.07, -0.12, Math.PI / 2);
    add(GEO.cyl, W.color, 0.12, 0.06, 0.12, 0, 0.07, -0.37, Math.PI / 2);
    add(GEO.box, 0x333344, 0.04, 0.1, 0.06, 0, -0.03, 0.0);
  } else {
    add(GEO.box, 0x333344, 0.06, 0.08, 0.16, 0, 0.01, -0.02);
    add(GEO.cyl, W.color, 0.06, 0.12, 0.06, 0, 0.04, -0.15, Math.PI / 2);
    const hook = add(GEO.sphere, 0xdddddd, 0.07, 0.07, 0.07, 0, 0.04, -0.23);
    g.userData.hook = hook;
  }
  return g;
}

export class Weapons {
  constructor(game, scene, hand) {
    this.game = game; this.scene = scene; this.hand = hand;
    this.current = null; this.ammo = 0; this.nextFire = 0;
    this.held = new THREE.Group(); hand.obj.add(this.held);
    this.models = {};
    for (const id of Object.keys(WEAPONS)) { this.models[id] = gunModel(id, this.held); this.models[id].visible = false; }
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0.05, -0.45); this.held.add(this.muzzle);
    this.ammoLabel = textSprite('', '#ffffff', 0.05); this.ammoLabel.position.set(0, 0.14, 0); this.held.add(this.ammoLabel);
    this.stands = SPOTS.map(([id, x, y, z]) => this.makeStand(id, x, y, z));
    // grapple rope
    this.rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x33e6ff }));
    this.rope.frustumCulled = false; this.rope.visible = false; scene.add(this.rope);
    this.hook = null; // { point, col, localOff, fighter }
  }

  makeStand(id, x, y, z) {
    const root = new THREE.Group(); root.position.set(x, y, z); this.scene.add(root);
    const ped = mesh(GEO.cyl, 0x2a2f45, { parent: root }); ped.scale.set(0.5, 0.9, 0.5); ped.position.y = 0.45;
    const top = mesh(GEO.cyl, WEAPONS[id].color, { parent: root, emissive: 0.8, outline: false }); top.scale.set(0.52, 0.04, 0.52); top.position.y = 0.92;
    const spin = new THREE.Group(); spin.position.y = 1.35; root.add(spin);
    const model = gunModel(id, spin); model.scale.setScalar(1.6);
    const label = textSprite(WEAPONS[id].name, '#ffffff', 0.16); label.position.y = 1.85; root.add(label);
    return { id, root, spin, label, ready: true, respawnAt: 0, point: new THREE.Vector3(x, y + 1.35, z) };
  }

  get active() { return !!this.current; }

  equip(id) {
    this.current = id; this.ammo = WEAPONS[id].ammo;
    for (const k in this.models) this.models[k].visible = k === id;
    this.updateLabel();
    play('grab', this.hand.worldPos(new THREE.Vector3()), 0.8);
    impact(this.hand.worldPos(new THREE.Vector3()), WEAPONS[id].color, WEAPONS[id].name + '!', 0.6);
    this.hand.pulse(0.8, 80);
  }
  drop(word = 'EMPTY') {
    if (!this.current) return;
    if (word) impact(this.hand.worldPos(new THREE.Vector3()), 0xaaaaaa, word, 0.5);
    this.current = null; this.releaseHook();
    for (const k in this.models) this.models[k].visible = false;
    this.ammoLabel.visible = false;
  }
  updateLabel() {
    const a = this.ammo === Infinity ? '∞' : String(this.ammo);
    setSpriteText(this.ammoLabel, a, '#ffffff', 0.05);
    this.ammoLabel.visible = true;
  }

  dir(out) { return out.set(0, 0, -1).applyQuaternion(this.held.getWorldQuaternion(new THREE.Quaternion())).normalize(); }

  // ---- per frame
  tick(frame, dt, now, vr) {
    const g = this.game, h = frame.right;
    // stands: spin, respawn, pickup
    for (const s of this.stands) {
      s.spin.rotation.y += dt * 1.5; s.spin.position.y = 1.35 + Math.sin(now * 2 + s.point.x) * 0.06;
      if (!s.ready && now >= s.respawnAt) { s.ready = true; s.spin.visible = true; }
      if (!s.ready) continue;
      const hp = this.hand.worldPos(new THREE.Vector3());
      const close = vr ? hp.distanceTo(s.point) < 0.55 : g.player.pos.distanceTo(s.root.position) < 2.2;
      if (close && h.grip.pressed && !this.hand.holding) {
        this.equip(s.id); s.ready = false; s.spin.visible = false; s.respawnAt = now + 8;
        return;
      }
    }
    if (!this.current) return;
    const W = WEAPONS[this.current];
    if (this.current === 'grapple') { this.tickGrapple(h, dt, now); return; }
    if (h.trigger.pressed && now >= this.nextFire) {
      this.nextFire = now + W.cooldown;
      this.fire(this.current, now);
      if (--this.ammo <= 0) this.drop('EMPTY'); else this.updateLabel();
    }
  }

  fire(id, now) {
    const g = this.game, pl = g.player;
    const pos = this.muzzle.getWorldPosition(new THREE.Vector3());
    const d = this.dir(new THREE.Vector3());
    const inherit = pl.vel.clone().multiplyScalar(0.5);
    const shoot = (cfg, dir) => { const p = spawn(cfg, pos.clone(), dir.clone().multiplyScalar(cfg.speed).add(inherit), pl.team, pl, now); if (g.overdrive.active) p.bonus = 1.25; return p; };
    if (id === 'shotgun') {
      for (let i = 0; i < 9; i++) {
        const s = d.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.24, (Math.random() - 0.5) * 0.24, (Math.random() - 0.5) * 0.24)).normalize();
        shoot(PELLET, s);
      }
      // recoil: shove the player opposite to the shot (point down + fire = shotgun jump)
      pl.vel.addScaledVector(d, pl.grounded ? -6 : -9);
      if (d.y < -0.5) { pl.vel.y = Math.max(pl.vel.y, 9); pl.state = 'air'; pl.t.grounded = -99; pl.jumped = true; }
      play('punch', pos, 1); impact(pos, 0xff8a1a, null, 0.6);
      this.hand.pulse(1, 120);
    } else if (id === 'sniper') {
      shoot(SNIPE, d); play('pew', pos, 1); this.hand.pulse(0.9, 90);
      pl.vel.addScaledVector(d, -1.5);
    } else if (id === 'rocket') {
      const p = shoot(ROCKET, d); p.pos.addScaledVector(d, 0.2);
      play('whoosh', pos, 1); this.hand.pulse(0.7, 100);
    }
    g.overdrive.register('gun');
  }

  // ---- grapple
  tickGrapple(h, dt, now) {
    const g = this.game, pl = g.player;
    if (h.trigger.pressed) this.shootHook();
    if (this.hook && !h.trigger.held) this.releaseHook();
    if (!this.hook) { this.rope.visible = false; return; }
    const from = this.muzzle.getWorldPosition(new THREE.Vector3());
    let to;
    if (this.hook.fighter) {
      const f = this.hook.fighter;
      to = f.feet().clone().setY(f.feet().y + f.height * 0.55);
      // yank the enemy toward you once, then let go
      const pull = from.clone().sub(to); const dist = pull.length();
      f.knockback(pull.normalize().multiplyScalar(Math.min(22, 6 + dist * 0.9)).add(new THREE.Vector3(0, 4, 0)), 0.4);
      impact(to, 0x33e6ff, 'YANK!', 0.8); play('swat', to, 1);
      this.releaseHook(); return;
    }
    to = P.colliderCenter(this.hook.col, new THREE.Vector3()).add(this.hook.localOff);
    // reel in: accelerate toward the hook point, strongest when far, with a little swing kept
    const c = pl.center(new THREE.Vector3());
    const rope = to.clone().sub(c); const dist = rope.length();
    if (dist < 1.2) { this.releaseHook(); pl.vel.y = Math.max(pl.vel.y, 5); return; }
    rope.divideScalar(dist);
    pl.state = pl.state === 'ground' || pl.state === 'slide' ? 'air' : pl.state; pl.t.grounded = -99; pl.jumped = true;
    pl.vel.addScaledVector(rope, (34 + dist * 0.6) * dt);
    const along = pl.vel.dot(rope); if (along < 0) pl.vel.addScaledVector(rope, -along * Math.min(1, 6 * dt)); // don't drift away
    pl.vel.clampLength(0, 34);
    pl.vel.y += 22 * 0.55 * dt; // partly cancel gravity while hanging on
    const pos = this.rope.geometry.attributes.position; pos.setXYZ(0, from.x, from.y, from.z); pos.setXYZ(1, to.x, to.y, to.z); pos.needsUpdate = true;
    this.rope.visible = true;
    this.hand.pulse(0.15, 20);
  }

  shootHook() {
    const g = this.game, pl = g.player;
    const o = this.muzzle.getWorldPosition(new THREE.Vector3()), d = this.dir(new THREE.Vector3());
    // enemies first (generous cone), then world
    let bestF = null, bestA = THREE.MathUtils.degToRad(6);
    for (const f of fighters) {
      if (f.team === pl.team) continue;
      const to = f.feet().clone().setY(f.feet().y + f.height * 0.55).sub(o);
      if (to.length() > 35) continue;
      const a = d.angleTo(to); if (a < bestA) { bestA = a; bestF = f; }
    }
    if (bestF) { this.hook = { fighter: bestF }; play('grab', o, 0.8); return; }
    const hit = P.raycast(o, d, 45, (c) => !c.tags.projectile && !c.tags.body, 0.4);
    if (!hit) { impact(o.clone().addScaledVector(d, 3), 0x33e6ff, 'MISS', 0.4); return; }
    this.hook = { col: hit.col, localOff: hit.point.clone().sub(P.colliderCenter(hit.col, new THREE.Vector3())) };
    impact(hit.point, 0x33e6ff, null, 0.5); play('grab', hit.point, 1);
    this.hand.pulse(0.8, 60);
    this.game.overdrive.register('grapple');
  }
  releaseHook() { this.hook = null; this.rope.visible = false; }
}
