// SKY DUEL: homing-attack (or grapple / yank) someone who is ALSO in the air and neither of you falls.
// You both hang there, face to face, and trade hands until somebody gets blasted out of the sky.
//   - land punches / slashes / kicks: every hit adds to the exchange, the 6th one is a SMASH that launches them the way you swung
//   - they swing back: you get a "!" first. Hit them during the "!" to interrupt it, dash to slip it (that's a parry),
//     or raise both fists in front of your face to block
//   - DASH or JUMP at any other time = break off. After 4.5 s you bounce off each other
//   - blast someone into a wall = WALL SPLAT for extra damage
import * as THREE from '../vendor/three.module.min.js?v=12260031';
import { fighters, hitHooks } from './combat.js?v=12260031';
import { getCpuLevel } from './dummy.js?v=12260031';
import { impact } from './fx.js?v=12260031';
import { play } from './sfx.js?v=12260031';

const DIST = 1.15, HANG = 4.5, HITS = 6;
const TELL = { easy: 0.75, hard: 0.55, brutal: 0.42 }, GAP = { easy: 1.7, hard: 1.15, brutal: 0.8 };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

export class SkyDuel {
  constructor(game) {
    this.game = game; this.foe = null; this.flung = []; this.cpuReady = 0; this.count = 0;
    hitHooks.push((f, h) => this.onHit(f, h));
  }
  get active() { return !!this.foe; }

  /** Both of you off the floor? (CPU `grounded` is only true on frames it is touching something) */
  static airborne(f, pl) {
    if (!f || f === pl || f.isBoss || f.active === false || f.dead || f.arenaOut || !f.vel || !f.feet) return false;
    return f.grounded === false && f.feet().y > pl.pos.y - 6;
  }

  start(foe, now, byCpu = false) {
    const pl = this.game.player;
    if (this.foe || !SkyDuel.airborne(foe, pl) || pl.grounded || pl.state === 'grind') return false;
    pl.duelMul = 0.45;                                    // six clean hits should be a beating, not an execution
    this.foe = foe; this.t0 = now; this.until = now + HANG; this.hits = 0; this.taken = 0; this.count++;
    this.dir = foe.feet().clone().sub(pl.pos).setY(0);
    if (this.dir.lengthSq() < 0.01) { this.game.camera.getWorldDirection(this.dir); this.dir.setY(0); }
    this.dir.normalize();
    this.anchor = pl.pos.clone();
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.tell = 0; this.nextSwing = now + (byCpu ? 0.7 : 1.1);
    pl.homingTarget = null; pl.state = 'air'; pl.t.dashReady = Math.min(pl.t.dashReady, now); pl.refill();
    impact(this.mid(_a).setY(_a.y + 0.9), 0x7ff0ff, byCpu ? 'SKY DUEL! HANDS UP!' : 'SKY DUEL!', 1.5);
    play('overdrive', pl.pos, 0.6);
    this.game.bulletTime(0.35);
    for (const h of [this.game.hands.left, this.game.hands.right]) h.pulse && h.pulse(1, 120);
    return true;
  }
  mid(o) { return o.copy(this.game.player.pos).add(this.foe.feet()).multiplyScalar(0.5).setY(this.game.player.pos.y + 1.2); }

  onHit(f, h) {
    const pl = this.game.player, now = this.game.now || 0;
    if (!this.foe) {
      // a CPU that swats you out of the air can start one too (not on EASY, and not often)
      if (f === pl && h.melee && h.source && h.source !== pl && getCpuLevel() !== 'easy' && now > this.cpuReady && pl.state === 'air' && SkyDuel.airborne(h.source, pl)) {
        this.cpuReady = now + 16; this.start(h.source, now, true);
      }
      return;
    }
    if (f === this.foe && h.source === pl) {
      this.hits++; this.until = Math.max(this.until, now + 1.6);
      if (this.tell) { this.tell = 0; this.nextSwing = now + GAP[getCpuLevel()]; impact(this.mid(_a), 0xffe14d, 'INTERRUPTED!', 0.9); }
      if (this.hits >= HITS) this.finish(pl, f, h, now);
    } else if (f === pl && h.source === this.foe) { if (++this.taken >= 5) this.finish(this.foe, pl, h, now); }
    else if (f === pl || f === this.foe) this.end(now, 'BROKEN UP!');       // somebody else shot one of you
  }

  finish(winner, loser, h, now) {
    const pl = this.game.player, won = winner === pl;
    const d = won ? _b.copy(this.lastSwing || this.dir) : _b.copy(this.dir).negate().setY(-0.2);
    if (won) { d.lerp(this.dir, 0.45); d.y = Math.max(-0.75, Math.min(0.9, d.y)); }
    d.normalize();
    const force = (won ? 30 : 17) / Math.max(0.7, Math.sqrt(loser.weight || 1));
    this.foe = null;
    loser.vel.copy(d).multiplyScalar(force);
    if (won) {
      loser.stunT = now + 1.1; this.flung.push({ f: loser, until: now + 1.3, v: force });
      loser.health = Math.max(0, loser.health - 8);
      pl.vel.copy(d).multiplyScalar(-3).setY(7); pl.addBoost(35);
      if (this.game.overdrive) for (let i = 0; i < 3; i++) this.game.overdrive.register('trick');
      this.game.hitStop(0.12); this.game.bulletTime(0.6);
    } else pl.t.hitstunUntil = now + 0.35;
    impact(this.midOf(pl, loser === pl ? winner : loser), won ? 0xffd21f : 0xff536c, won ? (d.y < -0.4 ? 'METEOR SMASH!' : 'SKY SMASH!') : 'KNOCKED OUT OF THE SKY!', 2);
    play('ringout', pl.pos, 1);
    for (const x of [this.game.hands.left, this.game.hands.right]) x.pulse && x.pulse(1, 220);
  }
  midOf(a, b) { return _c.copy(a.pos).add(b.feet()).multiplyScalar(0.5).setY(a.pos.y + 1.2).clone(); }

  end(now, word = null) {
    const pl = this.game.player, f = this.foe; if (!f) return;
    this.foe = null; this.tell = 0;
    pl.vel.copy(this.dir).multiplyScalar(-7).setY(6);
    f.vel.copy(this.dir).multiplyScalar(7).setY(5); f.stunT = now + 0.35;
    if (word) { impact(this.midOf(pl, f), 0xffffff, word, 1); play('block', pl.pos, 0.7); }
  }

  /** Runs right after the player motor: pins both fighters in place with springs, so nothing teleports. */
  tick(dt, now, frame) {
    this.tickFlung(now);
    const f = this.foe; if (!f) { this.game.player.duelMul = 1; return; }
    const g = this.game, pl = g.player, lvl = getCpuLevel();
    if (f.dead || f.active === false || f.arenaOut || f.health <= 0 || pl.health <= 0 || !fighters.includes(f) || g.inLobby || pl.grounded || pl.state === 'homing' || pl.state === 'grind' || pl.state === 'anchor') { this.foe = null; return; }
    if (now - this.t0 > 0.4 && !this.tell && (frame.dash.pressed || frame.jump.pressed)) { this.foe = null; f.stunT = now + 0.25; return; }  // your input already moved you
    if (now > this.until) { this.end(now, 'BREAK!'); return; }
    // remember the hardest recent swing: the SMASH goes that way
    for (const h of [g.hands.left, g.hands.right]) if (h.vel.length() > 2.5) this.lastSwing = (this.lastSwing || new THREE.Vector3()).copy(h.vel).normalize();
    // hang: slow drift upward, everything critically damped
    this.anchor.y += dt * 0.35;
    const k = Math.min(1, 9 * dt);
    _a.copy(this.anchor).sub(pl.pos).multiplyScalar(7).clampLength(0, 9);
    pl.vel.lerp(_a, k); pl.vel.y += 22 * dt * (pl.char.grav || 1); pl.airJumps = pl.char.jumps - 1;
    const sway = Math.sin((now - this.t0) * 2.3) * 0.22 * this.side;
    _b.copy(pl.pos).addScaledVector(this.dir, DIST + (f.radius || 0.35)).add(_c.set(-this.dir.z, 0, this.dir.x).multiplyScalar(sway));
    _b.sub(f.feet()).multiplyScalar(11).clampLength(0, 24);
    f.vel.lerp(_b, Math.min(1, 14 * dt)); f.stunT = now + 0.12; f.windup = 0;
    // their side of the conversation
    if (!this.tell && now > this.nextSwing) {
      this.tell = now + TELL[lvl]; f.attackAnimUntil = this.tell; f.attackKick = !f.attackKick;
      impact(f.feet().clone().setY(f.feet().y + 2.1), 0xff3b3b, '!', 1.1); play('whoosh', f.feet(), 0.5);
    } else if (this.tell && now >= this.tell) {
      this.tell = 0; this.nextSwing = now + GAP[lvl] * (0.8 + Math.random() * 0.5); f.attackAnimUntil = now + 0.2;
      if (this.guarding()) { impact(this.mid(_a), 0x80e6ff, 'BLOCKED!', 1); play('block', pl.pos, 0.9); this.nextSwing += 0.35; return; }
      pl.hit({ melee: true, damage: 2.6 * (f.char ? f.char.punch : 1), base: 0, growth: 0, knockbackScale: 0, dir: this.dir.clone().negate(), point: pl.center(new THREE.Vector3()), source: f });
    }
  }

  /** both fists up between your face and theirs (desktop: hold C) */
  guarding() {
    const g = this.game;
    if (!g.vr) return !!(g.deskInput && g.deskInput.k && g.deskInput.k('KeyC'));
    const head = g.camera.getWorldPosition(_a), look = g.camera.getWorldDirection(_b);
    return [g.hands.left, g.hands.right].every((h) => { h.worldPos(_c).sub(head); return _c.y > -0.38 && _c.dot(look) > 0.12 && _c.length() < 0.6 && h.vel.length() < 1.6; });
  }

  tickFlung(now) {
    for (let i = this.flung.length - 1; i >= 0; i--) {
      const q = this.flung[i], v = q.f.vel ? Math.hypot(q.f.vel.x, q.f.vel.z) + Math.abs(q.f.vel.y) * 0.5 : 0;
      if (now > q.until || q.f.health <= 0) { this.flung.splice(i, 1); continue; }
      if (q.last !== undefined && q.last - v > 9) {
        this.flung.splice(i, 1);
        const p = q.f.feet().clone().setY(q.f.feet().y + 1);
        q.f.health = Math.max(0, q.f.health - 10); q.f.stunT = now + 0.9;
        impact(p, 0xffffff, 'WALL SPLAT!', 1.8); play('punch', p, 1.2); this.game.hitStop(0.08);
      } else q.last = v;
    }
  }
  clear() { this.foe = null; this.flung.length = 0; this.tell = 0; }
}
