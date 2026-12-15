// Tap menu: tapping a bullet with an open hand freezes it and pops a mini menu of 4 floating buttons
// around it. Poke a button with either hand (desktop: keys 1-4):
//   AIM    - park it in your hand's queue: laser + grip to send (below)
//   RETURN - fire it straight back at whoever shot it (homes in)
//   BOOST  - blast it where you're looking at double speed, charged up
//   SPLIT  - (bolts) turns into 3 that fan out toward where you're looking
//   RIDE   - (orbs)  slips under your feet as a surfboard
// Tapping another bullet while a menu is open parks the first one in AIM.
//
// Bullet control ("Command"):
//   1. TAG:     touch any flying bullet/orb with an OPEN hand, gently (no grip, no trigger, slow hand).
//               It freezes and hovers where you touched it, glowing, and stays there until you send it.
//               Tag as many as you like; each hand keeps its own queue.
//   2. AIM:     while a hand has tagged bullets, a laser comes out of it showing where they'll go.
//   3. SEND:    squeeze GRIP (away from anything grabbable). The oldest tagged bullet flies to the laser
//               point; if you point at an enemy it homes in on them. Squeeze again for the next one.
//   Desktop: Z = tag the bullet under your crosshair / send the next tagged bullet to the crosshair.
import * as THREE from '../vendor/three.module.min.js?v=12150410';
import * as P from './physics.js?v=12150410';
import { active as projectiles, spawn } from './projectiles.js?v=12150410';
import { fighters } from './combat.js?v=12150410';
import { GEO, mesh, basic, textSprite, setSpriteText, setColor, hex } from './gfx.js?v=12150410';
import { impact } from './fx.js?v=12150410';
import { play } from './sfx.js?v=12150410';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();
const SEND_SPEED = 22;

export class Commander {
  constructor(game, scene) {
    this.game = game;
    this.queues = new Map(); // hand -> [projectile]
    this.lasers = new Map();
    this.scene = scene;
    this.menu = null;
    this.keyPrev = [false, false, false, false];
    this.menuGroup = new THREE.Group(); this.menuGroup.visible = false; scene.add(this.menuGroup);
    this.buttons = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const ball = mesh(GEO.sphere, 0xffffff, { parent: g, emissive: 0.7 }); ball.scale.setScalar(0.09);
      const label = textSprite('X', '#ffffff', 0.09); label.position.y = 0.1; g.add(label);
      this.menuGroup.add(g);
      this.buttons.push({ g, ball, label, id: null });
    }
  }

  // ---- tap menu
  openMenu(p, hand) {
    if (this.menu && this.menu.p !== p) this.choose('aim'); // park the previous one
    const ids = ['aim', 'return', 'boost', p.cfg.canRide ? 'ride' : 'split'];
    const META = { aim: ['1 AIM', 0xff66ff], return: ['2 RETURN', 0x33ccff], boost: ['3 BOOST', 0xffaa22], split: ['4 SPLIT', 0x66ff66], ride: ['4 RIDE', 0x66ff66] };
    ids.forEach((id, i) => {
      const b = this.buttons[i]; b.id = id;
      const [txt, col] = META[id];
      setColor(b.ball, col, 0.7);
      setSpriteText(b.label, txt, hex(col), 0.09);
    });
    this.menu = { p, hand, opened: this.game.now };
    this.menuGroup.visible = true;
  }

  closeMenu() { this.menu = null; this.menuGroup.visible = false; }

  layoutMenu(camera) {
    const m = this.menu, p = m.p;
    const cam = camera.getWorldPosition(_a), q = camera.getWorldQuaternion(_q);
    const toCam = _b.copy(cam).sub(p.pos).normalize();
    const center = _c.copy(p.pos).addScaledVector(toCam, p.radius + 0.05);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const k = Math.max(1, cam.distanceTo(p.pos) / 2.2); // stays readable when tagged from far away (desktop)
    const r = Math.max(0.2, p.radius + 0.15) * k;
    const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    this.buttons.forEach((b, i) => {
      b.g.position.copy(center).addScaledVector(right, dirs[i][0] * r).addScaledVector(up, dirs[i][1] * r);
      b.g.scale.setScalar(k);
      b.ball.scale.setScalar(0.09 * (1 + Math.sin(this.game.now * 8 + i) * 0.08));
    });
  }

  updateMenu(hands, camera, vr) {
    const m = this.menu;
    if (!m) return;
    if (m.p.state !== 'flying' || m.p.tagHand !== m.hand) { this.closeMenu(); return; }
    this.layoutMenu(camera);
    const dk = this.game.deskInput;
    for (let i = 0; i < 4; i++) {
      const down = !!(dk && dk.k('Digit' + (i + 1)));
      if (down && !this.keyPrev[i]) { this.keyPrev[i] = true; this.choose(this.buttons[i].id); return; }
      this.keyPrev[i] = down;
    }
    if (!vr || this.game.now - m.opened < 0.35) return;
    for (const h of hands) {
      if (h.in.grip.held) continue;
      const hp = h.worldPos(_a);
      for (const b of this.buttons) if (hp.distanceTo(b.g.position) < 0.085) { h.pulse(0.7, 50); this.choose(b.id); return; }
    }
  }

  choose(id) {
    const m = this.menu; if (!m) return;
    this.closeMenu();
    const p = m.p, hand = m.hand, g = this.game, cam = g.camera;
    if (p.state !== 'flying') return;
    const o = cam.getWorldPosition(new THREE.Vector3()), d = cam.getWorldDirection(new THREE.Vector3());
    if (id === 'aim') { this.queue(hand).push(p); impact(p.pos, p.cfg.color, 'AIM', 0.45); return; }
    if (id === 'return') {
      const s = p.shooter;
      if (s && s !== g.player && s.feet) { const t = s.feet().clone().setY(s.feet().y + s.height * 0.55); p.command(t, s, 26, g.player, g.now); }
      else { const t = new THREE.Vector3(); p.command(t, this.aim(o, d, t), 26, g.player, g.now); }
      impact(p.pos, 0x33ccff, 'RETURN!', 0.55); play('swat', p.pos, 0.8);
    } else if (id === 'boost') {
      const t = new THREE.Vector3(); const f = this.aim(o, d, t);
      p.charge = Math.min((p.cfg.maxCharge || 0) + 0.5, p.charge + 0.5);
      p.command(t, f, Math.max(40, p.cfg.speed * 2), g.player, g.now); p.bonus = 1.3;
      impact(p.pos, 0xffaa22, 'BOOST!', 0.6); play('whoosh', p.pos, 1);
    } else if (id === 'split') {
      const t = new THREE.Vector3(); const f = this.aim(o, d, t);
      const spd = Math.max(26, p.cfg.speed);
      const side = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize();
      const dist = t.distanceTo(p.pos);
      for (const s of [-1, 1]) {
        const c = spawn(p.cfg, p.pos.clone().addScaledVector(side, s * 0.1), new THREE.Vector3(), g.player.team, g.player, g.now);
        c.lastInteract = g.now;
        c.command(t.clone().addScaledVector(side, f ? 0 : s * dist * 0.12), f, spd, g.player, g.now);
      }
      p.command(t, f, spd, g.player, g.now);
      impact(p.pos, 0x66ff66, 'SPLIT!', 0.6); play('pew', p.pos, 1);
    } else if (id === 'ride') {
      p.tagHand = null; p.deployAsBoard(g.player, g.now);
      impact(p.pos, 0x66ff66, 'RIDE!', 0.6); g.overdrive.register('surf');
    }
    g.overdrive.register('command');
    hand.pulse(0.8, 60);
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
    this.openMenu(p, hand);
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
    this.updateMenu(hands, camera, vr);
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
