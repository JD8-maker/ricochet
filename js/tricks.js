// Tricks + arm gestures.
//  - Glide: hold both arms out wide (like wings) while falling. Desktop: hold V.
//  - Flip: whip both hands up over your head while airborne. Desktop: X.
//  - Spins: turn 360 (snap or smooth turn, or your actual body) before you land.
// Every trick done in one airtime is banked; land it clean and you get a speed boost + Overdrive.
// Get hit mid-air and the combo is BAILED.
import * as THREE from '../vendor/three.module.min.js?v=12252259';
import { TRICK_NAMES } from './skate.js?v=12252259';
import { impact } from './fx.js?v=12252259';
import { play } from './sfx.js?v=12252259';

const NAMES = { flip: 'FLIP', spin: 'SPIN', glide: 'GLIDE', walljump: 'WALL KICK', hominghit: 'STOMP', surf: 'SURF', wallrun: 'WALL RUN' };
const _f = new THREE.Vector3(), _q = new THREE.Quaternion();

export class Tricks {
  constructor(game) {
    this.game = game;
    this.bank = []; this.wasGrounded = true; this.yaw = null; this.spinAcc = 0; this.spins = 0;
    this.prevL = new THREE.Vector3(); this.prevR = new THREE.Vector3(); this.flipCool = 0; this.havePrev = false;
    this.armsOut = false;
  }

  // Before the motor runs: turn arm poses into glide / flip inputs.
  gestures(frame, dt, vr) {
    if (!vr) return;
    const L = frame.left, R = frame.right, h = frame.headPos;
    if (!L.tracked || !R.tracked) { this.havePrev = false; this.armsOut = false; return; }
    const span = Math.hypot(L.pos.x - R.pos.x, L.pos.z - R.pos.z);
    const inBand = (p) => p.y > h.y - 0.75 && p.y < h.y + 0.25;
    // hysteresis so wobbly wings don't flicker
    this.armsOut = this.armsOut ? span > 1.0 && inBand(L.pos) && inBand(R.pos) : span > 1.2 && inBand(L.pos) && inBand(R.pos);
    if (this.armsOut && !L.grip.held && !R.grip.held) frame.glide = true;

    this.flipCool -= dt; this.clock = (this.clock || 0) + dt;
    this.hist = this.hist || [];
    this.hist.push({ t: this.clock, l: L.pos.y, r: R.pos.y });
    while (this.hist.length && this.clock - this.hist[0].t > 0.3) this.hist.shift();
    let minL = Infinity, minR = Infinity;
    for (const s of this.hist) { minL = Math.min(minL, s.l); minR = Math.min(minR, s.r); }
    const flip = this.flipCool <= 0 && L.pos.y - minL > 0.4 && R.pos.y - minR > 0.4 && L.pos.y > h.y - 0.3 && R.pos.y > h.y - 0.3;
    if (flip) { this.flipCool = 0.6; this.hist.length = 0; }
    frame.flip.set(flip);
    this.prevL.copy(L.pos); this.prevR.copy(R.pos); this.havePrev = true;
  }

  /** Board tricks go in the same bank as flips and spins. */
  push(name, loud) { if (this.bank.length > 40) return; this.bank.push(name); if (loud) this.say(TRICK_NAMES[name] + '!', 0xffc524, 0.75); }
  onPlayerEvent(e) {
    const pl = this.game.player;
    if (pl.grounded || !NAMES[e]) return;
    if (e === 'glide' && this.bank.includes('glide')) return;
    this.bank.push(e);
    if (e === 'flip') { this.say('FLIP!', 0xffe14d, 0.9); play('whoosh', pl.pos, 0.7); }
  }

  tick(dt, camera) {
    const pl = this.game.player;
    const grounded = pl.grounded || pl.state === 'anchor';
    // yaw of where you face, world space (includes snap turns and real-body turns)
    camera.getWorldDirection(_f); const yaw = Math.atan2(_f.x, _f.z);
    if (!grounded) {
      if (this.yaw !== null) {
        let d = yaw - this.yaw; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
        this.spinAcc += d;
        if (Math.abs(this.spinAcc) >= Math.PI * 2 * 0.95) {
          this.spinAcc = 0; this.spins++; this.bank.push('spin');
          this.say(`${this.spins * 360}!`, 0x66e6ff, 0.9); play('whoosh', pl.pos, 0.6);
        }
      }
      if (pl.inHitstun && this.bank.length) { this.say('BAILED', 0xff4d4d, 0.8); this.bank.length = 0; }
    }
    this.yaw = yaw;

    if (grounded && !this.wasGrounded) this.land(pl);
    if (grounded) { this.spinAcc = 0; this.spins = 0; }
    this.wasGrounded = grounded;
  }

  land(pl) {
    const n = this.bank.length;
    if (n === 0) return;
    const real = this.bank.filter((t) => t === 'flip' || t === 'spin' || (TRICK_NAMES[t] && t !== 'ollie')).length;
    if (real === 0 && n < 3) { this.bank.length = 0; return; } // just moving around isn't a trick combo
    const boost = 1 + Math.min(0.45, 0.08 * n + 0.07 * real);
    if (!pl.skate) { pl.vel.x *= boost; pl.vel.z *= boost; } else { const s = pl.vel.length(); if (s > 1 && s < 26) pl.vel.setLength(Math.min(26, s + Math.min(5, n))); this.game.outfits.style(Math.min(25, real * 2)); if (real >= 6) this.game.screens.play('win', { pri: 2, text: `COMBO x${n}` }); }
    const unique = [...new Set(this.bank.map((t) => NAMES[t] || TRICK_NAMES[t]))];
    this.say(`LANDED x${n}`, 0x4dff66, 1.0, unique.slice(0, 3).join(' + '));
    for (let i = 0; i < Math.min(n, 5); i++) this.game.overdrive.register('trick');
    pl.addBoost(12 * n); // landing tricks refills the boost meter
    play('boing', pl.pos, 0.5);
    this.bank.length = 0;
  }

  say(word, color, size, sub) {
    const cam = this.game.camera;
    const p = cam.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.25, -1.6).applyQuaternion(cam.getWorldQuaternion(_q)));
    impact(p, color, word, size);
    if (sub) impact(p.add(new THREE.Vector3(0, -0.35, 0)), color, sub, size * 0.5);
  }
}
