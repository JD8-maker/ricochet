// WHERE YOUR STUFF LIVES. Gun on the right hip, sword on the left hip, shield on your back.
// VR: put the hand there and squeeze GRIP to put it away or take it out. Desktop: I gun, O sword, P shield.
// RIGHT GRIP + B (desktop Y) = the GRAPPLE is in your hand right now. Same again = back to what you had.
import * as THREE from '../vendor/three.module.min.js?v=12252322';
import { GEO, mesh } from './gfx.js?v=12252322';
import { gunModel } from './weapons.js?v=12252322';
import { BLADES } from './blades.js?v=12252322';
import { dressSword } from './bladeart.js?v=12252322';
import { play } from './sfx.js?v=12252322';

const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export class Holsters {
  constructor(game, scene) {
    this.game = game; this.scene = scene; this.yaw = 0; this.guns = {}; this.at = { left: null, right: null }; this.tipped = false;
    this.hipR = new THREE.Group(); this.hipL = new THREE.Group(); scene.add(this.hipR, this.hipL);
    for (const [h, c] of [[this.hipR, 0xee1068], [this.hipL, 0x39e6ff]]) { const b = mesh(GEO.box, 0x241640, { parent: h }); b.scale.set(0.05, 0.16, 0.1); b.position.y = -0.08; const s = mesh(GEO.box, c, { parent: h, outline: false }); s.scale.set(0.054, 0.02, 0.104); s.position.y = -0.03; }
    this.gun = new THREE.Group(); this.hipR.add(this.gun); this.sword = new THREE.Group(); this.hipL.add(this.sword); this.sword.rotation.x = 2.5; this.swordB = null;
  }
  reset() { this.game.swords.holstered = false; this.game.weapons.holstered = false; this.yaw = this.headYaw(); this.t0 = this.game.now || 0; }
  headYaw() { return _e.setFromQuaternion(this.game.frame.headQuat).y; }

  /** Which holster this hand is at: 'gun', 'sword', 'back' or null. Measured from your head, in your own play space. */
  zone(hand) {
    if (!this.game.vr) return null;
    const p = _v.copy(hand.in.pos).sub(this.game.frame.headPos).applyAxisAngle(UP, -this.yaw), s = hand.isLeft ? -1 : 1;
    if (p.z > 0.02 && p.z < 0.6 && p.y > -0.42 && p.y < 0.3 && Math.abs(p.x) < 0.42) return this.game.shields.current ? 'back' : null;
    if (p.x * s > 0.06 && p.x * s < 0.5 && p.y < -0.45 && p.y > -1.05 && p.z > -0.16 && p.z < 0.4) return hand.isLeft ? 'sword' : 'gun';
    return null;
  }
  /** Called when a hand squeezes. true = it was at a holster and something happened. */
  grip(hand) {
    if (this.game.inLobby || !hand.in.grip.pressed) return false; const z = this.zone(hand); if (!z) return false;
    const ok = z === 'gun' ? this.toggleGun() : z === 'sword' ? this.toggleSword() : this.game.shields.toggle(hand); if (ok) hand.drawing = true; return ok;
  }
  click(hand, out) { play(out ? 'draw' : 'stow', hand.worldPos(new THREE.Vector3()), 0.8); hand.pulse(out ? 0.8 : 0.45, out ? 70 : 40); return true; }
  toggleGun() {
    const g = this.game, w = g.weapons, hand = g.hands.right; if (g.shields.hand === 'right') { g.shields.stow(); w.holstered = true; }
    if (!w.current) { if (!w.owned.has('grapple')) return false; w.holstered = false; w._setCurrent('grapple', g.now, true); return this.click(hand, true); }
    w.holstered = !w.holstered; w.releaseHook(); if (!w.holstered) w.tellName(g.now); return this.click(hand, !w.holstered);
  }
  toggleSword() {
    const g = this.game, s = g.swords; if (s.owned.size < 2) return false; if (g.shields.hand === 'left') { g.shields.stow(); s.holstered = true; }
    if (s.current === 'fists') { s.cycle(1); return true; }
    s.holstered = !s.holstered; s.drawT = g.now; if (!s.holstered && s.current === 'glowstick') play('ignite', null, 0.8); return this.click(g.hands.left, !s.holstered);
  }
  grapple() {
    const g = this.game, w = g.weapons, now = g.now; if (!w.owned.has('grapple')) return;
    if (w.current === 'grapple' && !w.holstered) { const b = this.back; this.back = null; w.releaseHook(); if (b && b.id && b.id !== 'grapple' && w.owned.has(b.id)) { w._setCurrent(b.id, now, true); w.holstered = b.away; } else w.holstered = true; this.click(g.hands.right, false); return; }
    if (g.shields.hand === 'right') g.shields.stow();
    this.back = { id: w.current, away: w.holstered }; w.holstered = false; if (w.current !== 'grapple') w._setCurrent('grapple', now, true); g.hands.right.drawing = true; this.click(g.hands.right, true);
  }
  tick(frame, dt, now) {
    const g = this.game; if (g.inLobby || g.player.arenaOut || g.commander.menu) return;
    let d = wrap(this.headYaw() - this.yaw); this.yaw += Math.abs(d) > 0.9 ? (d - Math.sign(d) * 0.9) * Math.min(1, dt * 12) : d * Math.min(1, dt * 0.7);   // your hips don't turn when you only look at them
    for (const h of [g.hands.left, g.hands.right]) { if (!h.in) continue; const z = this.zone(h); if (z && z !== this.at[h.side] && !h.holding) h.pulse(0.22, 18); this.at[h.side] = z; }   // a little buzz: "it's here"
    if (frame.grappleBtn.pressed && !g.hands.right.holding) this.grapple(); if (frame.holsterGun.pressed) this.toggleGun(); if (frame.holsterSword.pressed) this.toggleSword(); if (frame.shieldBtn.pressed) g.shields.toggle(g.hands.left);
    if (!this.tipped && now - this.t0 > 7 && g.weapons.current && g.settings.mode !== 'tutorial') { this.tipped = true; g.modes.say('HOLSTERS', '#39e6ff', 3, g.vr ? 'HAND ON HIP + GRIP = PUT AWAY / DRAW · RIGHT GRIP + B = GRAPPLE' : 'I = GUN · O = SWORD · Y = GRAPPLE'); }
  }
  /** After the body has moved: hang everything on it. */
  draw() {
    const g = this.game, b = g.body, w = g.weapons, s = g.swords, on = !g.inLobby && !g.player.arenaOut; this.hipL.visible = this.hipR.visible = on; if (!on) return;
    const yaw = g.player.rig.rotation.y + this.yaw, pelvis = b.v[2]; _q.setFromAxisAngle(UP, yaw);
    for (const [h, k] of [[this.hipL, -1], [this.hipR, 1]]) { h.quaternion.copy(_q); h.position.copy(pelvis).add(_v.set(k * 0.21, 0.04, 0.03).applyQuaternion(_q)); }
    const id = w.holstered || !w.current ? w.current || (w.owned.has('grapple') ? 'grapple' : null) : null;
    if (id && !this.guns[id]) { const m = gunModel(id, this.gun); if (id === 'blaster') { const q = mesh(GEO.box, 0x26ccdf, { parent: m }); q.scale.set(0.06, 0.08, 0.2); q.position.set(0, 0.02, -0.06); } m.rotation.x = -Math.PI / 2; m.position.set(0, 0.04, 0); this.guns[id] = m; }
    for (const k in this.guns) this.guns[k].visible = k === id;
    const B = s.current !== 'fists' && (s.holstered || g.shields.hand === 'left') ? BLADES[s.current] : null; this.sword.visible = !!B; if (B && B !== this.swordB) { this.swordB = B; dressSword(this.sword, B); } if (B) { this.sword.scale.setScalar(B.len > 1.3 ? 0.62 : B.len > 1.1 ? 0.8 : 1); if (B.glow === 2) this.sword.scale.y = 0.12; this.sword.position.y = 0.05; }
  }
}
