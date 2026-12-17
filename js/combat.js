// Smash-style damage %: more damage => more knockback. You lose by ring-out, not by HP.
import * as THREE from '../vendor/three.module.min.js?v=12161645';
import { impact } from './fx.js?v=12161645';
import { play } from './sfx.js?v=12161645';

export const fighters = [];
export const hitHooks = []; // (fighter, info, knockback) after every landed hit // { team, damage, ringOuts, feet(), radius, height, knockback(dv,stun), guard?(info), hit(info) }

export function makeHittable(f) {
  f.hit = (info) => applyHit(f, info);
  fighters.push(f);
  return f;
}

export const KB_BONUS = 8;   // flat extra launch on hits that carry knockback; damage-only tags skip it
const _dir = new THREE.Vector3();
export function applyHit(f, h) {
  if (h.source && h.source.team !== undefined && h.source.team === f.team) return;
  const hitTime = Number.isFinite(h.time) ? h.time : performance.now() / 1000;
  f.lastHitBy = h.source || null; f.lastHitAt = hitTime; f.lastHitAction = h.trajectoryAction || null;
  const guard = f.guard ? f.guard(h) : 1;
  let dmg = h.damage * guard, base = h.base * guard, growth = h.growth * guard;
  f.damage = Math.min(999, f.damage + dmg);
  const kbScale = Number.isFinite(h.knockbackScale) ? Math.max(0, h.knockbackScale) : 1;
  const kb = (base + KB_BONUS * guard + growth * f.damage * 0.025) / (f.weight || 1) * kbScale;
  _dir.copy(h.dir || _dir.set(0, 1, 0));
  if (_dir.lengthSq() < 1e-6) _dir.set(0, 1, 0);
  _dir.normalize(); _dir.y = Math.max(_dir.y, 0.25); _dir.normalize();
  // COMBOS: whoever you just tagged is "comboable" for a moment: more hitstun, less launch, so follow-ups connect
  const now = performance.now() / 1000, combo = f.comboUntil && now < f.comboUntil && h.source && h.source.team !== f.team;
  const kbFinal = combo ? kb * 0.72 : kb;
  if (kbFinal > 0) f.knockback(_dir.clone().multiplyScalar(kbFinal), 0.28 + kb * 0.02 + (combo ? 0.15 : 0));
  if (h.source && h.source.team !== f.team) { f.comboUntil = now + 1.4; f.comboCount = combo ? (f.comboCount || 1) + 1 : 1; f.comboBy = h.source; }
  if (kbScale > 0) play('punch', h.point, Math.min(1, Math.max(0.4, kb / 15)));
  if (guard < 1) { impact(h.point, 0x80e6ff, 'BLOCK', 0.7); play('block', h.point); return; }
  if (f.comboCount >= 2) impact(h.point.clone().setY(h.point.y + 0.6), 0xff3df2, `${f.comboCount} HIT COMBO!`, Math.min(1.8, 0.8 + f.comboCount * 0.15));
  impact(h.point, kbScale > 0 ? 0xffe633 : 0xffbf1a,
    kbScale > 0 ? (kb > 18 ? 'KA-POW!' : kb > 9 ? 'WHAM!' : 'POW') : 'TAG',
    kbScale > 0 ? Math.min(1.6, Math.max(0.6, kb / 12)) : 0.55);
  if (f.onHit) f.onHit(h, kb);
  for (const fn of hitHooks) fn(f, h, kb);
}

export function ringOut(f) { f.ringOuts++; f.damage = 0; }
