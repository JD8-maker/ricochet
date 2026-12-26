// BULLET MENU. Stop any bullet (any gun, yours or the enemy's) and a dropdown panel pops out next to it:
//   - tap it with an OPEN hand (gently), or
//   - hit it with your ARM SHOT (punch hard with a full fist: your fist rockets off and freezes what it touches)
//   Desktop: Z tags the bullet nearest your crosshair; H fires the arm shot.
// The selected bullet hovers and waits while you stay still; the rest of the arena keeps moving.
// Pick one of four fast actions:
//   A reflect: auto-aim at the shooter, or the nearest rival
//   B orbit: circle you, then fire where you're looking
//   X ride: turn the bullet into a surfboard
//   Y explode early: detonate where it is
//   VR uses A/B/X/Y; desktop uses 1-4.
// Moving the right stick left/right still selects which bullet to control.
import { UI, panel, bar, headline, chevrons } from './uistyle.js?v=12260031';
import * as THREE from '../vendor/three.module.min.js?v=12260031';
import * as P from './physics.js?v=12260031';
import { active as projectiles, spawn } from './projectiles.js?v=12260031';
import { fighters } from './combat.js?v=12260031';
import { GEO, mesh, hex } from './gfx.js?v=12260031';
import { impact } from './fx.js?v=12260031';
import { play } from './sfx.js?v=12260031';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();
const SEND_SPEED = 22;
const _s1 = new THREE.Vector3(), _s2 = new THREE.Vector3();
function segPointDist(a, b, p) {
  const ab = _s1.copy(b).sub(a), l2 = ab.lengthSq();
  const t = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, _s2.copy(p).sub(a).dot(ab) / l2));
  return _s2.copy(a).addScaledVector(ab, t).distanceTo(p);
}

export const OPTIONS = [
  { id: 'return', key: 'A', name: 'REFLECT', desc: 'auto-aim at target', color: 0x33ccff },
  { id: 'orbit', key: 'B', name: 'ORBIT', desc: 'circle, then fire', color: 0x9f7bff },
  { id: 'ride', key: 'X', name: 'RIDE', desc: 'surf the shot', color: 0x4dffd2 },
  { id: 'boom', key: 'Y', name: 'EXPLODE EARLY', desc: 'detonate now', color: 0xff7a1a },
];
// panel geometry (metres at arm's length; scaled up when the bullet is far away)
const PW = 0.34, ROW = 0.052, HEAD = 0.07, PH = HEAD + ROW * OPTIONS.length + 0.02;
const CW = 512, CH = Math.round(CW * PH / PW);

/** TRAJECTORY budget: heavy rounds (orbs, rockets, bombs, vortexes) 1 use, medium 2, light 3. */
export function trajLimit(p) { const m = p.cfg.mass; return p.cfg.explode || p.cfg.vortex || p.cfg.fuse || m === 'heavy' ? 1 : m === 'medium' ? 2 : 3; }

export class Commander {
  constructor(game, scene) {
    this.game = game;
    this.queues = new Map(); // hand -> [projectile]
    this.lasers = new Map();
    this.scene = scene;
    this.menu = null;
    this.keyPrev = new Array(4).fill(false);
    // the dropdown panel
    this.canvas = document.createElement('canvas'); this.canvas.width = CW; this.canvas.height = CH;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, toneMapped: false, fog: false }));
    this.panel.renderOrder = 999; this.panel.visible = false; scene.add(this.panel);
    this.tether = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthTest: false }));
    this.tether.renderOrder = 998; this.tether.frustumCulled = false; this.tether.visible = false; scene.add(this.tether);
    this.inv = new THREE.Matrix4();
    this.marker = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, fog: false, toneMapped: false }));
    this.marker.renderOrder = 998; this.marker.visible = false; scene.add(this.marker);
  }

  // ---------------------------------------------------------------- dropdown panel
  /** TRAJECTORY MODE (Y tap in VR, Z on desktop). You hold position while the arena keeps moving.
   *  Right stick LEFT/RIGHT picks bullets. Press A/B/X/Y to instantly Reflect/Orbit/Ride/Explode Early. */
  openTrajectory(hand) {
    const cam = this.game.camera, o = cam.getWorldPosition(new THREE.Vector3()), d = cam.getWorldDirection(new THREE.Vector3());
    const list = projectiles.filter((p) => this.canTag(p) && p.pos.distanceTo(o) < 45)
      .sort((a, b) => d.angleTo(_c.copy(a.pos).sub(o)) - d.angleTo(_c.copy(b.pos).sub(o)));
    if (!list.length) { impact(o.clone().addScaledVector(d, 1.5), 0xff66ff, 'NO BULLETS', 0.5); play('block', null, 0.4); return false; }
    this.menu = { list, idx: 0, p: list[0], hand, drawn: '', openedMs: performance.now(), stickArmed: false,
      trajectory: true };
    this.keyPrev.fill(false);
    this.panel.visible = this.tether.visible = this.marker.visible = true;
    play('slowin', null, 0.6); hand.pulse && hand.pulse(0.5, 40);
    this.game.overdrive.register('tag');
    return true;
  }
  openMenu(p, hand) { this.menu = { list: [p], idx: 0, p, hand, drawn: '', openedMs: performance.now() }; this.keyPrev.fill(false); this.panel.visible = this.tether.visible = this.marker.visible = true; }
  closeMenu() {
    if (this.menu) this.game.menuEatT = this.game.now;
    this.menu = null; this.panel.visible = this.tether.visible = this.marker.visible = false;
  }

  drawPanel() {
    const m = this.menu, key = m.idx + ':' + m.list.length;
    if (m.drawn === key) return;
    m.drawn = key;
    const x = this.canvas.getContext('2d'), s = CW / PW;
    x.clearRect(0, 0, CW, CH);
    panel(x, CW, CH, hex(m.p.cfg.color));
    // header: which bullet you stopped
    x.fillStyle = hex(m.p.cfg.color); x.beginPath(); x.arc(44, HEAD * s / 2 + 6, 16, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ffffff'; x.font = 'italic 900 34px \"Arial Black\", Impact, sans-serif'; x.textBaseline = 'middle';
    const left = trajLimit(m.p) - (m.p.trajUses || 0);
    x.fillText(m.p.cfg.name.toUpperCase() + '  ·  ' + left + ' USE' + (left === 1 ? '' : 'S') + ' LEFT', 74, HEAD * s / 2 - 7, CW - 170);
    x.textAlign = 'right'; x.font = 'italic 900 22px \"Arial Black\", Impact, sans-serif'; x.fillStyle = '#ffffff';
    x.fillText(m.list.length > 1 ? `◀ ${m.idx + 1}/${m.list.length} ▶` : '1/1', CW - 28, HEAD * s / 2 - 7);
    x.textAlign = 'left'; x.font = '700 13px system-ui, sans-serif'; x.fillStyle = 'rgba(255,255,255,0.72)';
    x.fillText('PRESS A / B / X / Y  ·  PC: 1 / 2 / 3 / 4', 28, HEAD * s - 13, CW - 56);
    OPTIONS.forEach((o, i) => {
      const y = (HEAD + i * ROW) * s + 6, h = ROW * s - 6;
      bar(x, 14, y, CW - 28, h, '#000', false);
      x.fillStyle = hex(o.color); x.beginPath(); x.roundRect(24, y + 8, 46, h - 16, 10); x.fill();
      x.fillStyle = '#1a0b2e'; x.font = '900 30px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText(o.key, 47, y + h / 2 + 1);
      x.textAlign = 'left';
      x.fillStyle = '#ffffff'; x.font = 'italic 900 32px \"Arial Black\", Impact, sans-serif'; x.fillText(o.name, 86, y + h / 2 + 1);
      x.fillStyle = '#b8a8e8'; x.font = '600 22px system-ui, sans-serif'; x.textAlign = 'right'; x.fillText(o.desc, CW - 30, y + h / 2 + 2);
      x.textAlign = 'left';
    });
    this.tex.needsUpdate = true;
  }

  layoutMenu(camera) {
    const m = this.menu, p = m.p;
    // locked to your face like a pause screen: always dead ahead, never moves relative to you
    const head = camera.getWorldPosition(_a), q = camera.getWorldQuaternion(_q);
    this.panel.quaternion.copy(q); this.panel.scale.setScalar(1);
    this.panel.position.copy(head).add(_b.set(0.06, -0.06, -0.6).applyQuaternion(q));
    this.panel.updateMatrixWorld(true); this.inv.copy(this.panel.matrixWorld).invert();
    const right = _b.set(1, 0, 0).applyQuaternion(q);
    const pos = this.tether.geometry.attributes.position;
    pos.setXYZ(0, p.pos.x, p.pos.y, p.pos.z);
    const edge = this.panel.position.clone().addScaledVector(right, -PW / 2);
    pos.setXYZ(1, edge.x, edge.y, edge.z); pos.needsUpdate = true;
    this.tether.material.color.set(p.cfg.color);
    const dist = head.distanceTo(p.pos);
    this.marker.visible = true; this.marker.position.copy(p.pos); this.marker.quaternion.copy(q);
    this.marker.scale.setScalar(Math.max(p.radius + 0.15, dist * 0.035) * (1 + 0.12 * Math.sin(performance.now() / 90)));
    this.marker.material.color.set(p.cfg.color);
  }

  updateMenu(frame, hands, camera, vr) {
    const m = this.menu;
    if (!m) return;
    m.list = m.list.filter((q) => q.state === 'flying' && (!m.trajectory || !q.tagHand));
    if (!m.list.length) { this.closeMenu(); return; }
    if (!m.list.includes(m.p)) m.idx = Math.min(m.idx, m.list.length - 1);
    m.idx = Math.min(m.idx, m.list.length - 1);
    m.p = m.list[m.idx];
    // which bullet: right stick left/right (VR), A/D or arrows (desktop)
    let side = 0;
    const ax = vr ? frame.turnAxis : 0;
    if (Math.abs(ax) < 0.35) m.stickArmed = true;
    if (m.stickArmed && Math.abs(ax) > 0.7) { side = Math.sign(ax); m.stickArmed = false; }
    if (!vr && this.game.deskInput) {
      const dk0 = this.game.deskInput, l = dk0.k('KeyA') || dk0.k('ArrowLeft'), r = dk0.k('KeyD') || dk0.k('ArrowRight');
      if (l && !m.lHeld) side = -1; if (r && !m.rHeld) side = 1; m.lHeld = l; m.rHeld = r;
    }
    if (side) {
      m.idx = (m.idx + side + m.list.length) % m.list.length;
      m.p = m.list[m.idx]; m.drawn = '';
      play('ui', null, 0.4); for (const h of hands) h && h.pulse && h.pulse(0.25, 15);
    }
    this.layoutMenu(camera);
    // Four actions, four direct inputs. No cursor, scroll, or second confirm step.
    const g = this.game, dk = g.deskInput;
    for (let i = 0; i < OPTIONS.length; i++) {
      const down = !vr && !!(dk && dk.k('Digit' + (i + 1)));
      if (down && !this.keyPrev[i]) { this.keyPrev[i] = true; this.choose(OPTIONS[i].id); return; }
      this.keyPrev[i] = down;
    }
    if (vr) {
      const quick = [
        ['return', frame.aButton],
        ['orbit', frame.homing],
        ['ride', frame.xButton],
        ['boom', frame.yButton],
      ];
      for (const [id, button] of quick) {
        if (button && button.pressed) {
          for (const h of hands) h && h.pulse && h.pulse(0.7, 50);
          this.choose(id); return;
        }
      }
    }
    this.drawPanel();
  }

  choose(id) {
    const m = this.menu; if (!m) return;
    this.closeMenu(); this.act(m.p, id, m.hand);
  }

  /** ONE-PRESS BULLET MOVES, no menu: finds the obvious bullet and does the thing. Returns false if there wasn't one. */
  quick(id, hand) {
    const g = this.game, pl = g.player, now = g.now;
    if (this.menu || g.inLobby || pl.arenaOut || now < (this.quickReady || 0)) return false;
    const me = pl.center(_a).clone(), d = g.camera.getWorldDirection(new THREE.Vector3());
    let best = null, bestS = Infinity;
    for (const p of projectiles) {
      if (!this.canTag(p)) continue;
      const to = _b.copy(p.pos).sub(me), dist = to.length();
      let score;
      if (id === 'return') {   // something hostile and on its way to your face
        if (p.team === pl.team || dist > 14) continue;
        const v = p.vel.length();
        if (dist > 4 && (v < 1 || -p.vel.dot(to) < 0.55 * v * dist)) continue;
        score = dist;
      } else {
        if (dist > 30) continue;
        const a = d.angleTo(to); if (a > 0.75 && dist > 4) continue;
        score = a * 12 + dist * 0.4;
      }
      if (score < bestS) { bestS = score; best = p; }
    }
    if (!best) return false;
    this.quickReady = now + (id === 'return' ? 0.6 : 0.25);
    this.act(best, id, hand);
    return true;
  }
  /** The buttons for quick(). X doubles as dash, so a used-up X press is taken away from the dash. */
  quickInput(frame, hand) {
    for (const [b, id] of [[frame.reflect, 'return'], [frame.explode, 'boom'], [frame.ride, 'ride'], [frame.orbit, 'orbit']]) {
      if (!b.pressed) continue;
      if (this.quick(id, hand)) {
        if (frame.xButton.held) { frame.xEaten = true; if (!frame.sprint) { frame.dash.held = false; frame.dash.pressed = false; } }
      } else if (!this.menu && !frame.xButton.held && !this.game.inLobby) {
        const c = this.game.camera; impact(c.getWorldPosition(new THREE.Vector3()).addScaledVector(c.getWorldDirection(new THREE.Vector3()), 1.5), 0xff66ff, 'NO BULLETS', 0.5); play('block', null, 0.4);
      }
      return;
    }
  }

  act(p, id, hand) {
    const g = this.game, cam = g.camera;
    if (p.state !== 'flying') return;
    if (p.tagHand !== hand) p.tag(hand, g.player, g.now);   // take control of it
    const o = cam.getWorldPosition(new THREE.Vector3()), d = cam.getWorldDirection(new THREE.Vector3());
    const opt = OPTIONS.find((x) => x.id === id) || OPTIONS[0];
    p.trajectoryAction = opt.id; p.trajUses = (p.trajUses || 0) + 1;   // each bullet can only be redirected 1-3 times
    const say = (txt, s = 0.6) => impact(p.pos, opt.color, txt, s);
    if (id === 'return') {
      // Prefer the original opponent, then fall back to the nearest live enemy.
      let target = p.shooter && p.shooter !== g.player && p.shooter.team !== g.player.team && p.shooter.active !== false && !p.shooter.arenaOut ? p.shooter : null;
      if (!target) {
        let best = Infinity;
        for (const f of fighters) {
          if (f === g.player || f.team === g.player.team || f.active === false || f.arenaOut || !f.feet) continue;
          const dist = f.feet().distanceToSquared(p.pos);
          if (dist < best) { best = dist; target = f; }
        }
      }
      if (target) {
        const t = target.feet().clone().setY(target.feet().y + (target.height || 1.2) * 0.55);
        p.command(t, target, 26, g.player, g.now);
      } else { const t = new THREE.Vector3(); p.command(t, this.aim(o, d, t), 26, g.player, g.now); }
      say('REFLECT!'); play('swat', p.pos, 0.8);
    } else if (id === 'orbit') {
      p.startOrbit(g.player, g.now, 8, (q) => {
        const oo = cam.getWorldPosition(new THREE.Vector3()), dd = cam.getWorldDirection(new THREE.Vector3()), t = new THREE.Vector3();
        q.command(t, this.aim(oo, dd, t), Math.max(30, q.cfg.speed), g.player, g.now); impact(q.pos, opt.color, 'GO!', 0.5);
      });
      say('ORBIT!'); play('homing', p.pos, 0.7);
    } else if (id === 'ride') {
      p.tagHand = null; p.makeRideable(); p.deployAsBoard(g.player, g.now);
      say('RIDE!'); g.overdrive.register('surf');
    } else if (id === 'boom') {
      p.detonate(g.now);
    }
    g.overdrive.register('command');
    hand.pulse(0.8, 60);
  }

  // ---------------------------------------------------------------- queue / laser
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

  // ---------------------------------------------------------------- tagging
  canTag(p) { return p.state === 'flying' && !p.tagHand && !p.ridden && !p.holder && (p.trajUses || 0) < trajLimit(p); }
  tryTag(hand) {
    if (hand.in.grip.held || hand.in.trigger.held || hand.vel.length() > 2.2) return false;
    const hp = hand.worldPos(_a);
    for (const p of projectiles) {
      if (!this.canTag(p)) continue;
      // your own fresh shot can't tag the hand that fired it, but shoot it INTO your other hand and you catch it
      if (p.owner === this.game.player && p.age < 0.3 && hp.distanceTo(p.origin) < 0.4) continue;
      if (segPointDist(p.prev, p.pos, hp) > p.radius + 0.14) continue;   // swept: fast bullets can't skip past the hand
      this.tag(p, hand);
      return true;
    }
    return false;
  }
  tag(p, hand, label = 'TAGGED') {
    p.tag(hand, this.game.player, this.game.now);
    this.openMenu(p, hand);
    impact(p.pos, p.cfg.color, label, 0.5);
    play('catch', p.pos, 0.5);
    hand.pulse(0.5, 40);
    this.game.overdrive.register('tag');
  }

  // ---------------------------------------------------------------- aiming / sending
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

  // per-frame: lasers for hands holding tags; the menu; desktop Z handling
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
    const hadMenu = !!this.menu;
    this.updateMenu(frame, hands, camera, vr);
    if (!hadMenu && frame.traj && frame.traj.pressed && !this.game.inLobby) {
      if (!vr && this.hasTagged(hands[0])) this.desktop(hands[0], camera);   // desktop: Z also fires a parked AIM bullet
      else this.openTrajectory(hands[0]);
    }
  }

  /** B (homing) while reaching your LEFT hand out: grab the bullet you're looking at into the menu instead of homing. */
  grabLook(hand, camera) {
    const o = camera.getWorldPosition(new THREE.Vector3()), d = camera.getWorldDirection(new THREE.Vector3());
    let best = null, bestAng = THREE.MathUtils.degToRad(16);
    for (const p of projectiles) {
      if (!this.canTag(p)) continue;
      const to = _c.copy(p.pos).sub(o); if (to.length() > 30) continue;
      const a = d.angleTo(to); if (a < bestAng) { bestAng = a; best = p; }
    }
    if (!best) return false;
    this.tag(best, hand, 'GRABBED!');
    return true;
  }

  desktop(hand, camera) {
    const o = camera.getWorldPosition(new THREE.Vector3()), d = camera.getWorldDirection(new THREE.Vector3());
    // tag the bullet nearest the crosshair (within 10 deg, 20 m) if there is one
    let best = null, bestAng = THREE.MathUtils.degToRad(10);
    for (const p of projectiles) {
      if (!this.canTag(p)) continue;
      const to = _c.copy(p.pos).sub(o); if (to.length() > 20) continue;
      const a = d.angleTo(to); if (a < bestAng) { bestAng = a; best = p; }
    }
    this.send(hand, o, d);
  }
}
