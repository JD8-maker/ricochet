// Smash-style damage %: more damage => more knockback. You lose by ring-out, not by HP.
import * as THREE from '../vendor/three.module.min.js?v=12150610';
import { impact } from './fx.js?v=12150610';
import { play } from './sfx.js?v=12150610';

export const fighters = [];
export const hitHooks = []; // (fighter, info, knockback) after every landed hit // { team, damage, ringOuts, feet(), radius, height, knockback(dv,stun), guard?(info), hit(info) }

export function makeHittable(f) {
  f.hit = (info) => applyHit(f, info);
  fighters.push(f);
  return f;
}

export const KB_BONUS = 8;   // flat extra launch on every hit (m/s): hits SEND people
const _dir = new THREE.Vector3();
export function applyHit(f, h) {
  const guard = f.guard ? f.guard(h) : 1;
  let dmg = h.damage * guard, base = h.base * guard, growth = h.growth * guard;
  f.damage = Math.min(999, f.damage + dmg);
  const kb = (base + KB_BONUS * guard + growth * f.damage * 0.025) / (f.weight || 1);
  _dir.copy(h.dir || _dir.set(0, 1, 0));
  if (_dir.lengthSq() < 1e-6) _dir.set(0, 1, 0);
  _dir.normalize(); _dir.y = Math.max(_dir.y, 0.25); _dir.normalize();
  f.knockback(_dir.clone().multiplyScalar(kb), 0.1 + kb * 0.012);
  play('punch', h.point, Math.min(1, Math.max(0.4, kb / 15)));
  if (guard < 1) { impact(h.point, 0x80e6ff, 'BLOCK', 0.7); play('block', h.point); return; }
  impact(h.point, 0xffe633, kb > 18 ? 'KA-POW!' : kb > 9 ? 'WHAM!' : 'POW', Math.min(1.6, Math.max(0.6, kb / 12)));
  if (f.onHit) f.onHit(h, kb);
  for (const fn of hitHooks) fn(f, h, kb);
}

export function ringOut(f) { f.ringOuts++; f.damage = 0; }
