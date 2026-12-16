// BULLET MENU. Stop any bullet (any gun, yours or the enemy's) and a dropdown panel pops out next to it:
//   - tap it with an OPEN hand (gently), or
//   - hit it with your ARM SHOT (punch hard with a full fist: your fist rockets off and freezes what it touches)
//   Desktop: Z tags the bullet nearest your crosshair; H fires the arm shot.
// The frozen bullet hovers and waits. Pick an option:
//   VR: A/B/X/Y are quick actions; point + trigger or right stick + trigger uses the full list
//   Desktop: keys 1-9, or mouse wheel to highlight + left click / Z
//   1 AIM     park it in your hand's queue: a laser shows where it'll go, squeeze GRIP to send (desktop: Z)
//   2 RETURN  straight back at whoever shot it (homes in)
//   3 BOOST   blast it where you're looking at double speed, +30% damage, charged up
//   4 SPLIT   turns into 3 that fan out toward where you're looking
//   5 SEEKER  locks onto the nearest enemy anywhere and chases them
//   6 ORBIT   circles you as a shield for 8 s (hits anyone who touches it), then fires where you look
//   7 MINE    parks right here; launches itself at the first enemy who comes within 5 m
//   8 RIDE    slips under your feet as a surfboard (any bullet: small ones get blown up to board size)
//   9 BOOM    detonates on the spot: splash damage + knockback (stand close for a free rocket jump)
// Tapping another bullet while a menu is open parks the first one in AIM.
import * as THREE from '../vendor/three.module.min.js?v=12151645';
import * as P from './physics.js?v=12151645';
import { active as projectiles, spawn } from './projectiles.js?v=12151650';
import { fighters } from './combat.js?v=12151650';
import { GEO, mesh, hex } from './gfx.js?v=12151645';
import { impact } from './fx.js?v=12151645';
import { play } from './sfx.js?v=12151645';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();
const SEND_SPEED = 22;
const _s1 = new THREE.Vector3(), _s2 = new THREE.Vector3();
function segPointDist(a, b, p) {
  const ab = _s1.copy(b).sub(a), l2 = ab.lengthSq();
  const t = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, _s2.copy(p).sub(a).dot(ab) / l2));
  return _s2.copy(a).addScaledVector(ab, t).distanceTo(p);
}

export const OPTIONS = [
  { id: 'aim', name: 'AIM', desc: 'laser + grip to send', color: 0xff66ff },
  { id: 'return', name: 'REFLECT', desc: 'tracks an opponent', color: 0x33ccff },
  { id: 'boost', name: 'BOOST', desc: '2x speed, +30% dmg', color: 0xffaa22 },
  { id: 'split', name: 'SPLIT', desc: '3-way fan', color: 0x66ff66 },
  { id: 'seeker', name: 'SEEKER', desc: 'hunts nearest enemy', color: 0xff4d4d },
  { id: 'orbit', name: 'ORBIT', desc: 'shield ring for 8s', color: 0x9f7bff },
  { id: 'mine', name: 'MINE', desc: 'waits, then pounces', color: 0xffe14d },
  { id: 'ride', name: 'RIDE', desc: 'surf on it', color: 0x4dffd2 },
  { id: 'boom', name: 'BOOM', desc: 'detonate now', color: 0xff7a1a },
];
// panel geometry (metres at arm's length; scaled up when the bullet is far away)
const PW = 0.34, ROW = 0.052, HEAD = 0.07, PH = HEAD + ROW * OPTIONS.length + 0.02;
const CW = 512, CH = Math.round(CW * PH / PW);

export class Commander {
  constructor(game, scene) {
    this.game = game;
    this.queues = new Map(); // hand -> [projectile]
    this.lasers = new Map();
    this.scene = scene;
    this.menu = null;
    this.keyPrev = new Array(9).fill(false);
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
    // Extra rings make a volley selection readable in the world.
    this.groupMarkers = [];
    for (let i = 0; i < 11; i++) {
      const ring = new THREE.Mesh(this.marker.geometry, this.marker.material.clone());
      ring.renderOrder = 998; ring.visible = false; scene.add(ring); this.groupMarkers.push(ring);
    }
  }

  // ---------------------------------------------------------------- dropdown panel
  /** TRAJECTORY MODE (Y tap in VR, Z on desktop). Time stops; a screen locks in front of your face.
   *  Right stick LEFT/RIGHT picks which bullet (nearest your gaze first, ringed in the world), UP/DOWN picks the move, A fires it. */
  openTrajectory(hand) {
    const cam = this.game.camera, o = cam.getWorldPosition(new THREE.Vector3()), d = cam.getWorldDirection(new THREE.Vector3());
    const list = projectiles.filter((p) => this.canTag(p) && p.pos.distanceTo(o) < 45)
      .sort((a, b) => d.angleTo(_c.copy(a.pos).sub(o)) - d.angleTo(_c.copy(b.pos).sub(o)));
    if (!list.length) { impact(o.clone().addScaledVector(d, 1.5), 0xff66ff, 'NO BULLETS', 0.5); play('block', null, 0.4); return false; }
    this.menu = { list, idx: 0, p: list[0], hand, hi: 0, drawn: '', openedMs: performance.now(), stickArmed: false,
      trajectory: true, batchSlot: 0, batchCount: 1 };
    this.panel.visible = this.tether.visible = this.marker.visible = true;
    play('slowin', null, 0.6); hand.pulse && hand.pulse(0.5, 40);
    this.game.overdrive.register('tag');
    return true;
  }
  openMenu(p, hand) { this.menu = { list: [p], idx: 0, p, hand, hi: 0, drawn: '', openedMs: performance.now(), batchCount: 1 }; this.panel.visible = this.tether.visible = this.marker.visible = true; }
  closeMenu() {
    if (this.menu) this.game.menuEatT = this.game.now;
    this.menu = null; this.panel.visible = this.tether.visible = this.marker.visible = false;
    for (const ring of this.groupMarkers) ring.visible = false;
  }

  drawPanel() {
    const m = this.menu, key = m.idx + ':' + m.list.length + ':' + m.hi + ':' + (m.batchCount || 1);
    if (m.drawn === key) return;
    m.drawn = key;
    const x = this.canvas.getContext('2d'), s = CW / PW;
    x.clearRect(0, 0, CW, CH);
    x.fillStyle = 'rgba(18,10,34,0.94)'; x.beginPath(); x.roundRect(4, 4, CW - 8, CH - 8, 26); x.fill();
    x.lineWidth = 6; x.strokeStyle = hex(m.p.cfg.color); x.stroke();
    // header: which bullet you stopped
    x.fillStyle = hex(m.p.cfg.color); x.beginPath(); x.arc(44, HEAD * s / 2 + 6, 16, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ffffff'; x.font = '900 34px "Arial Black", Impact, sans-serif'; x.textBaseline = 'middle';
    x.fillText(m.p.cfg.name.toUpperCase(), 74, HEAD * s / 2 + 6, CW - 320);
    x.textAlign = 'right'; x.font = '900 24px "Arial Black", Impact, sans-serif'; x.fillStyle = '#ffffff';
    const batch = Math.min(m.batchCount || 1, m.list.length - m.idx);
    x.fillText(batch > 1 ? `VOLLEY x${batch} · ${m.idx + 1}-${m.idx + batch}/${m.list.length}` : (m.list.length > 1 ? `◀ ${m.idx + 1}/${m.list.length} ▶` : '1/1'), CW - 28, HEAD * s / 2 - 6);
    x.font = '700 14px system-ui, sans-serif'; x.fillStyle = 'rgba(255,255,255,0.7)';
    x.fillText('LT+◀▶ volley · A reflect B orbit X boost Y split · RT pick', CW - 28, HEAD * s / 2 + 20); x.textAlign = 'left';
    OPTIONS.forEach((o, i) => {
      const y = (HEAD + i * ROW) * s + 6, h = ROW * s - 6, on = i === m.hi;
      x.fillStyle = on ? hex(o.color) : 'rgba(255,255,255,0.06)'; x.beginPath(); x.roundRect(14, y, CW - 28, h, 14); x.fill();
      x.fillStyle = on ? '#1a0b2e' : hex(o.color); x.beginPath(); x.roundRect(24, y + 8, 46, h - 16, 10); x.fill();
      x.fillStyle = on ? hex(o.color) : '#1a0b2e'; x.font = '900 30px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText(String(i + 1), 47, y + h / 2 + 1);
      x.textAlign = 'left';
      x.fillStyle = on ? '#1a0b2e' : '#ffffff'; x.font = '900 32px "Arial Black", Impact, sans-serif'; x.fillText(o.name, 86, y + h / 2 + 1);
      x.fillStyle = on ? '#1a0b2e' : '#b8a8e8'; x.font = '600 22px system-ui, sans-serif'; x.textAlign = 'right'; x.fillText(o.desc, CW - 30, y + h / 2 + 2);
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
    // Ring the selected bullets so the volley preview is clear at a glance.
    for (const ring of this.groupMarkers) ring.visible = false;
    const selected = m.trajectory ? m.list.slice(m.idx, m.idx + Math.min(m.batchCount || 1, m.list.length - m.idx)) : [p];
    selected.forEach((bullet, i) => {
      const ring = i === 0 ? this.marker : this.groupMarkers[i - 1];
      const dist = head.distanceTo(bullet.pos);
      ring.visible = true; ring.position.copy(bullet.pos); ring.quaternion.copy(q);
      ring.scale.setScalar(Math.max(bullet.radius + 0.15, dist * 0.035) * (1 + 0.12 * Math.sin(performance.now() / 90 + i * 0.3)));
      ring.material.color.set(bullet.cfg.color);
    });
  }

  /** world point -> option row under it (or -1), plus how far in front of the panel it is */
  rowAt(world) {
    const l = world.clone().applyMatrix4(this.inv);
    if (Math.abs(l.x) > PW / 2 || Math.abs(l.y) > PH / 2) return { row: -1, z: l.z };
    const fromTop = PH / 2 - l.y - HEAD;
    const row = fromTop < 0 ? -1 : Math.floor(fromTop / ROW);
    return { row: row >= 0 && row < OPTIONS.length ? row : -1, z: l.z };
  }

  updateMenu(frame, hands, camera, vr) {
    const m = this.menu;
    if (!m) return;
    m.list = m.list.filter((q) => q.state === 'flying' && (!m.trajectory || !q.tagHand));
    if (!m.list.length) { this.closeMenu(); return; }
    m.batchCount = Math.min(m.batchCount || 1, m.list.length);
    if (!m.list.includes(m.p)) m.idx = Math.min(m.idx, Math.max(0, m.list.length - m.batchCount));
    m.idx = Math.min(m.idx, Math.max(0, m.list.length - m.batchCount));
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
      if (m.trajectory && frame.left.trigger.held) {
        const sizes = [1, 3, 5, 8, 12];
        m.batchSlot = (m.batchSlot + (side > 0 ? 1 : -1) + sizes.length) % sizes.length;
        m.batchCount = Math.min(sizes[m.batchSlot], m.list.length);
        m.idx = Math.min(m.idx, Math.max(0, m.list.length - m.batchCount));
      } else if (m.batchCount > 1) {
        m.idx = Math.max(0, Math.min(m.list.length - m.batchCount, m.idx + side));
      } else {
        m.idx = (m.idx + side + m.list.length) % m.list.length;
      }
      m.p = m.list[m.idx]; m.drawn = '';
      play('ui', null, 0.4); for (const h of hands) h && h.pulse && h.pulse(0.25, 15);
    }
    this.layoutMenu(camera);
    // TIME IS STOPPED while this is open (main.js). Face buttons quick-fire; trigger confirms the highlighted move.
    const g = this.game, dk = g.deskInput, ready = performance.now() - m.openedMs > 250;
    // keys 1-9 pick directly (desktop)
    for (let i = 0; i < OPTIONS.length; i++) {
      const down = !vr && !!(dk && dk.k('Digit' + (i + 1)));
      if (down && !this.keyPrev[i]) { this.keyPrev[i] = true; this.choose(OPTIONS[i].id); return; }
      this.keyPrev[i] = down;
    }
    // Common actions fire immediately from the face buttons in trajectory mode.
    // The right trigger still confirms the highlighted move for the full nine-move list.
    if (ready && vr && m.trajectory) {
      const quick = [
        ['return', frame.jump],
        ['orbit', frame.homing],
        ['boost', frame.dash],
        ['split', frame.traj],
      ];
      for (const [id, button] of quick) {
        if (button && button.pressed) {
          for (const h of hands) h && h.pulse && h.pulse(0.7, 50);
          this.choose(id); return;
        }
      }
    }
    // scroll: right stick up/down (VR) / mouse wheel, W/S or arrows (desktop)
    let step = 0;
    // stick UP = highlight moves UP (wheel down = down on desktop)
    if (frame.weaponNext && frame.weaponNext.pressed) step = vr ? -1 : 1;
    if (frame.weaponPrev && frame.weaponPrev.pressed) step = vr ? 1 : -1;
    if (!vr && dk) {
      const up = dk.k('KeyW') || dk.k('ArrowUp'), dn = dk.k('KeyS') || dk.k('ArrowDown');
      if (up && !m.upHeld) step = -1;
      if (dn && !m.dnHeld) step = 1;
      m.upHeld = up; m.dnHeld = dn;
    }
    if (step) { m.hi = (m.hi + step + OPTIONS.length) % OPTIONS.length; for (const h of hands) h && h.pulse && h.pulse(0.2, 12); play('ui', null, 0.3); }
    // Trigger (Space / click / Z on desktop) confirms whatever's highlighted
    const go = frame.confirm || (!vr && (frame.right.trigger.pressed || (frame.command && frame.command.pressed)));
    if (ready && go) { for (const h of hands) h && h.pulse && h.pulse(0.7, 50); this.choose(OPTIONS[m.hi].id); return; }
    this.drawPanel();
  }

  rayRow(origin, dir) {
    const n = _c.set(0, 0, 1).applyQuaternion(this.panel.quaternion);
    const denom = dir.dot(n); if (denom > -1e-3) return -1;
    const t = this.panel.position.clone().sub(origin).dot(n) / denom; if (t < 0 || t > 40) return -1;
    return this.rowAt(origin.clone().addScaledVector(dir, t)).row;
  }

  choose(id) {
    const m = this.menu; if (!m) return;
    const count = m.trajectory ? Math.min(m.batchCount || 1, m.list.length - m.idx) : 1;
    if (count > 1) {
      const hand = m.hand, openedMs = m.openedMs, hi = m.hi;
      const selected = m.list.slice(m.idx, m.idx + count);
      this.closeMenu();
      // Reuse the single-bullet action path for every member of the volley.
      for (const bullet of selected) {
        if (bullet.state !== 'flying' || bullet.tagHand) continue;
        this.menu = { list: [bullet], idx: 0, p: bullet, hand, hi, drawn: '', openedMs, batchCount: 1 };
        this.choose(id);
      }
      return;
    }
    this.closeMenu();
    const p = m.p, hand = m.hand, g = this.game, cam = g.camera;
    if (p.state !== 'flying') return;
    if (p.tagHand !== hand) p.tag(hand, g.player, g.now);   // take control of it
    const o = cam.getWorldPosition(new THREE.Vector3()), d = cam.getWorldDirection(new THREE.Vector3());
    const opt = OPTIONS.find((x) => x.id === id) || OPTIONS[0];
    const say = (txt, s = 0.6) => impact(p.pos, opt.color, txt, s);
    if (id === 'aim') { this.queue(hand).push(p); say('AIM', 0.45); return; }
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
    } else if (id === 'boost') {
      const t = new THREE.Vector3(); const f = this.aim(o, d, t);
      p.charge = Math.min((p.cfg.maxCharge || 0) + 0.5, p.charge + 0.5);
      p.command(t, f, Math.max(40, p.cfg.speed * 2), g.player, g.now); p.bonus = 1.3;
      say('BOOST!'); play('whoosh', p.pos, 1);
    } else if (id === 'split') {
      const t = new THREE.Vector3(); const f = this.aim(o, d, t);
      const spd = Math.max(26, p.cfg.speed);
      const side = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize();
      const dist = t.distanceTo(p.pos);
      for (const sgn of [-1, 1]) {
        const c = spawn(p.cfg, p.pos.clone().addScaledVector(side, sgn * 0.1), new THREE.Vector3(), g.player.team, g.player, g.now);
        c.lastInteract = g.now;
        c.command(t.clone().addScaledVector(side, f ? 0 : sgn * dist * 0.12), f, spd, g.player, g.now);
      }
      p.command(t, f, spd, g.player, g.now);
      say('SPLIT!'); play('pew', p.pos, 1);
    } else if (id === 'seeker') {
      let best = null, bd = 150;
      for (const f of fighters) { if (f.team === g.player.team) continue; const dd = f.feet().distanceTo(p.pos); if (dd < bd) { bd = dd; best = f; } }
      if (best) { p.command(best.feet().clone().setY(best.feet().y + best.height * 0.55), best, Math.max(24, p.cfg.speed), g.player, g.now); p.guide.t = -6; say('SEEKING!'); }
      else { const t = new THREE.Vector3(); p.command(t, this.aim(o, d, t), 24, g.player, g.now); say('NO TARGET', 0.5); }
      play('homing', p.pos, 0.9);
    } else if (id === 'orbit') {
      p.startOrbit(g.player, g.now, 8, (q) => {
        const oo = cam.getWorldPosition(new THREE.Vector3()), dd = cam.getWorldDirection(new THREE.Vector3()), t = new THREE.Vector3();
        q.command(t, this.aim(oo, dd, t), Math.max(30, q.cfg.speed), g.player, g.now); impact(q.pos, opt.color, 'GO!', 0.5);
      });
      say('ORBIT!'); play('homing', p.pos, 0.7);
    } else if (id === 'mine') {
      p.startMine(g.player, g.now); say('MINE SET'); play('grab', p.pos, 0.8);
    } else if (id === 'ride') {
      p.tagHand = null; p.makeRideable(); p.deployAsBoard(g.player, g.now);
      say('RIDE!'); g.overdrive.register('surf');
    } else if (id === 'boom') {
      p.detonate();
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
  canTag(p) { return p.state === 'flying' && !p.tagHand && !p.ridden && !p.holder; }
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
