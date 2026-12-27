// RICOCHETS PAY. Every wall your bullet touches first makes the hit worth more, and after a bounce the bullet looks for
// somebody to ruin: the closest enemy it can actually see.
//   1 bounce   BANK SHOT       snaps to the closest target in the clear
//   2 bounces  TRICK SHOT      time slows and it goes straight through to them
//   3, 4, 5+   DOUBLE BANK, GEOMETRY CRIME, HOW???
// "In the clear" is literal: if a wall is between the bullet and the target, it bounces on and looks again next time.
import * as THREE from '../vendor/three.module.min.js?v=12270555';
import * as P from './physics.js?v=12270555';
import { fighters } from './combat.js?v=12270555';
import { hooks } from './projectiles.js?v=12270555';
import { impact } from './fx.js?v=12270555';
import { play } from './sfx.js?v=12270555';

const _a = new THREE.Vector3(), _d = new THREE.Vector3(), RANGE = 45, MIN_LEG = 2.2;
export const NAMES = ['', 'BANK SHOT!', 'TRICK SHOT!!', 'TRIPLE BANK!!', 'GEOMETRY CRIME!!!', 'HOW???'];
/** Damage multiplier for a hit that came off n walls. Pure. */
export const ricochetMul = (n, ownGain = false) => 1 + Math.min(n, 5) * (ownGain ? 0.25 : 0.6);
/** Closest enemy with nothing solid in the way, or null. */
export function clearTarget(pos, team, range = RANGE) {
  let best = null, bd = range;
  for (const f of fighters) {
    if (f.team === team || f.active === false || f.dead || f.arenaOut || f.health <= 0 || !f.feet) continue;
    _a.copy(f.feet()); _a.y += (f.height || 1.8) * 0.55; const d = _a.distanceTo(pos); if (d >= bd) continue;
    _d.copy(_a).sub(pos).divideScalar(d || 1);
    const hit = d > 0.6 && P.raycast(pos, _d, d - (f.radius || 0.4), (c) => c.active !== false && !c.tags.projectile && !c.tags.body && !c.tags.trigger && c.tags.fighter !== f, 0.25);
    if (hit) continue; best = f; bd = d;
  }
  return best;
}
export class Ricochets {
  constructor(game) {
    this.game = game; this.slowT = -9; this.count = 0; this.bestN = 0;
    const b0 = hooks.bounce, h0 = hooks.hitFighter;
    hooks.bounce = (p, col, n) => { if (b0) b0(p, col, n); if (p.owner === game.player && !p.tagHand && !p.orbit && !p.mine && !p.cfg.plow) this.bounced(p, n); };
    hooks.hitFighter = (p, f) => { if (p.owner === game.player && p.banks > 0) this.paid(p); if (h0) h0(p, f); };
  }
  bounced(p, n) {
    if (!p.banks) p.bankAt = (p.bankAt || new THREE.Vector3()).copy(p.origin);
    if (p.pos.distanceTo(p.bankAt) < MIN_LEG) return;   // rattling in a corner is not a trick
    p.bankAt.copy(p.pos); p.banks = (p.banks || 0) + 1;
    play('ring', p.pos, Math.min(1, 0.35 + p.banks * 0.15)); this.game.juice.ring(p.pos, n, 0xffc524, 1 + p.banks * 0.5, 0.25);
    if (p.cfg.fuse || p.cfg.boomerang || p.ridden || (p.cfg.one && p.banks < 2)) return;   // ONE BULLET: you have to earn the homing
    const f = clearTarget(p.pos, p.team); if (!f) return;
    p.lock = f; p.guide = null;   // steered every step in Projectile.tick: straight at them, no missing
    const now = this.game.now; if (p.banks >= 2 && now > this.slowT) { this.slowT = now + 3; this.game.bulletTime(0.7); impact(p.pos.clone(), 0x39e6ff, 'TRICK SHOT...', 1.1); play('slowin', null, 0.6); }
  }
  paid(p) {
    if (p.paid === p.banks && p.cfg.pierce) return; const n = Math.min(5, p.banks), g = this.game, pl = g.player, prev = p.trick || 1; p.trick = ricochetMul(n, !!p.cfg.bounceGain); p.bonus *= p.trick / prev; p.paid = p.banks;
    this.count++; this.bestN = Math.max(this.bestN, n); const at = p.pos.clone(); at.y += 0.9;
    impact(at, [0, 0xffc524, 0x39e6ff, 0xff3df2, 0xee1068, 0x5bff7a][n], `${NAMES[n]} x${p.trick.toFixed(1)}`, 1.1 + n * 0.3); play(n > 1 ? 'overdrive' : 'catch', null, 0.5 + n * 0.08);
    pl.health = Math.min(pl.maxHealth || 100, pl.health + 3 * n); pl.addBoost(12 * n); for (let i = 0; i < n; i++) g.overdrive.register(i % 2 ? 'trick' : 'redirect');
    const w = g.weapons, id = w.current; if (w.ammo && g.weaponTable[id] && Number.isFinite(w.ammo[id])) w.ammo[id] = Math.min(g.weaponTable[id].ammo, w.ammo[id] + n);
    if (n >= 3) g.screens.play('strike', { pri: 3, text: n >= 5 ? 'HOW???' : n === 4 ? 'CRIME!' : 'TRIPLE!' }); g.outfits.style(12 * n ** 1.3);
  }
}
