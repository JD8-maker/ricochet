// Gun inventory: you carry everything. Switch with the RIGHT stick up/down (desktop: mouse wheel or 1-5).
//   1 BLASTER - tap = 3-bolt burst, hold = heavy orb (the original)
//   2 SHOTGUN - 9-pellet blast, recoil shoves you back (aim at the floor = shotgun jump)
//   3 SNIPER  - fast round that ricochets off walls 3 times, big damage
//   4 ROCKET  - splash knockback; shoot your feet to ROCKET JUMP (no self damage)
//   5 GRAPPLE - hold trigger: hook a wall and get reeled in; hook an enemy and yank them. Unlimited.
// Ammo refills by itself over time; an empty gun just clicks.
import * as THREE from '../vendor/three.module.min.js?v=12150544';
import * as P from './physics.js?v=12150544';
import { GEO, mesh, textSprite, setSpriteText, hex } from './gfx.js?v=12150544';
import { spawn, PELLET, SNIPE, ROCKET } from './projectiles.js?v=12150544';
import { fighters } from './combat.js?v=12150544';
import { impact } from './fx.js?v=12150544';
import { play } from './sfx.js?v=12150544';

export const WEAPONS = {
  blaster: { name: 'BLASTER', ammo: Infinity, cooldown: 0, color: 0x26ccdf },
  shotgun: { name: 'SHOTGUN', ammo: 6, regen: 1.1, cooldown: 0.65, color: 0xff8a1a },
  sniper:  { name: 'SNIPER',  ammo: 5, regen: 1.6, cooldown: 0.9,  color: 0x7dff4d },
  rocket:  { name: 'ROCKET',  ammo: 4, regen: 2.0, cooldown: 0.85, color: 0xff3b2e },
  grapple: { name: 'GRAPPLE', ammo: Infinity, cooldown: 0.15, color: 0x33e6ff },
};
export const SLOTS = ['blaster', 'shotgun', 'sniper', 'rocket', 'grapple'];

function gunModel(id, parent) {
  const g = new THREE.Group(); parent.add(g);
  const W = WEAPONS[id];
  const add = (geo, c, sx, sy, sz, x, y, z, rx = 0) => { const m = mesh(geo, c, { parent: g }); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.x = rx; return m; };
  if (id === 'blaster') return g; // the Blaster draws itself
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
    this.slot = 0; this.current = 'blaster'; this.nextFire = 0;
    this.ammo = {}; this.regenT = {};
    for (const id of SLOTS) { this.ammo[id] = WEAPONS[id].ammo; this.regenT[id] = 0; }
    this.held = new THREE.Group(); hand.obj.add(this.held);
    this.models = {};
    for (const id of SLOTS) { this.models[id] = gunModel(id, this.held); this.models[id].visible = false; }
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0.05, -0.45); this.held.add(this.muzzle);
    this.ammoLabel = textSprite('', '#ffffff', 0.05); this.ammoLabel.position.set(0, 0.14, 0); this.held.add(this.ammoLabel);
    this.nameLabel = textSprite('', '#ffffff', 0.07); this.nameLabel.position.set(0, 0.22, -0.05); this.held.add(this.nameLabel); this.nameUntil = 0;
    this.rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x33e6ff }));
    this.rope.frustumCulled = false; this.rope.visible = false; scene.add(this.rope);
    this.hook = null;
    this.lastLabel = '';
  }

  /** true when a non-blaster gun is out (the Blaster class handles slot 0). */
  get active() { return this.current !== 'blaster'; }

  select(i, now) {
    i = ((i % SLOTS.length) + SLOTS.length) % SLOTS.length;
    if (i === this.slot) return;
    this.releaseHook();
    this.slot = i; this.current = SLOTS[i];
    for (const k in this.models) this.models[k].visible = k === this.current;
    const W = WEAPONS[this.current];
    setSpriteText(this.nameLabel, `${i + 1} ${W.name}`, hex(W.color), 0.07);
    this.nameLabel.visible = true; this.nameUntil = now + 1.2;
    play('grab', this.hand.worldPos(new THREE.Vector3()), 0.5);
    this.hand.pulse(0.4, 40);
    this.lastLabel = '';
  }

  updateLabel() {
    const id = this.current, a = WEAPONS[id].ammo === Infinity ? '' : `${this.ammo[id]}/${WEAPONS[id].ammo}`;
    if (a !== this.lastLabel) { setSpriteText(this.ammoLabel, a || ' ', this.ammo[id] === 0 ? '#ff4d4d' : '#ffffff', 0.05); this.lastLabel = a; }
    this.ammoLabel.visible = !!a;
  }

  dir(out) { return out.set(0, 0, -1).applyQuaternion(this.held.getWorldQuaternion(new THREE.Quaternion())).normalize(); }

  // ---- per frame
  tick(frame, dt, now, vr, enabled = true) {
    this.held.visible = enabled;
    // ammo refills for every gun, even holstered ones
    for (const id of SLOTS) {
      const W = WEAPONS[id]; if (!W.regen || this.ammo[id] >= W.ammo) { this.regenT[id] = 0; continue; }
      this.regenT[id] += dt; if (this.regenT[id] >= W.regen) { this.regenT[id] = 0; this.ammo[id]++; }
    }
    const menuOpen = !!(this.game.commander && this.game.commander.menu);
    if (this.follow) { if (this.follow.slot !== this.slot) this.select(this.follow.slot, now); }  // dual wield: left copies right
    else if (!menuOpen) {
      if (frame.weaponNext && frame.weaponNext.pressed) this.select(this.slot + 1, now);
      if (frame.weaponPrev && frame.weaponPrev.pressed) this.select(this.slot - 1, now);
      if (frame.weaponSlot >= 0) this.select(frame.weaponSlot, now);
    }
    if (menuOpen || this.game.menuEatT === now) enabled = false;   // the bullet menu owns the trigger while it's open
    if (now > this.nameUntil) this.nameLabel.visible = false;
    this.updateLabel();
    if (!enabled || this.current === 'blaster') { this.releaseHook(); return; }
    const W = WEAPONS[this.current], h = frame[this.hand.side];
    if (this.hand.holding || h.grip.held) { this.releaseHook(); return; }
    if (this.current === 'grapple') { this.tickGrapple(h, dt, now); return; }
    if (h.trigger.pressed && now >= this.nextFire) {
      if (this.ammo[this.current] <= 0) { play('block', this.hand.worldPos(new THREE.Vector3()), 0.3); this.nextFire = now + 0.25; return; }
      this.nextFire = now + W.cooldown;
      this.ammo[this.current]--; this.regenT[this.current] = 0;
      this.fire(this.current, now);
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
