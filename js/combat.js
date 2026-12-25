import * as THREE from '../vendor/three.module.min.js?v=12252307';
import { impact } from './fx.js?v=12252307';
import { play } from './sfx.js?v=12252307';

export const fighters = [];
export const RULES = { dmg: 1, kb: 1 };   // the mutator wheel turns these
export const clashHooks = [];  // (target, attacker, info) when two melee hits cancel
export const hitHooks = []; // (fighter, info, knockback) after every landed hit // { team, damage, ringOuts, feet(), radius, height, knockback(dv,stun), guard?(info), hit(info) }

export function makeHittable(f) {
  f.maxHealth = Number.isFinite(f.maxHealth) ? f.maxHealth : 100;
  f.health = Number.isFinite(f.health) ? f.health : f.maxHealth;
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
  if (h.dot) {   // standing in something nasty: steady HP loss, no launch, no combo, no guard
    if (f.health <= 0) return;
    f.health = Math.max(0, f.health - h.damage * 2 * (h.source?.dealMul ?? 1)); f.lastDamage = h.damage * 2; if (f.onHit) f.onHit(h, 0);
    if (hitTime > (f.dotWordT || 0) || hitTime < (f.dotWordT || 0) - 5) { f.dotWordT = hitTime + 1.2; impact(h.point, h.kind === 'fire' ? 0xff7a1a : 0xb6ff4d, h.kind === 'fire' ? 'BURNING!' : 'GROSS!', 0.7); }
    return;
  }
  const guard = f.guard ? f.guard(h) : 1;
  if (f.health <= 0) return;
  // MELEE CLASH: two fighters land melee on each other within 0.18 s = blades clang, both get shoved apart, no damage.
  const src = h.source;
  if (h.melee && src && !f.isBoss && !src.isBoss && f.lastMeleeOn === src && hitTime - (f.lastMeleeAt || -9) < 0.18) {
    f.lastMeleeOn = null; src.lastMeleeOn = null;
    const a = f.feet(), b = src.feet ? src.feet() : a, push = _dir.copy(a).sub(b).setY(0);
    if (push.lengthSq() < 1e-4) push.set(1, 0, 0);
    push.normalize().multiplyScalar(9); push.y = 3;
    f.knockback(push.clone(), 0.2); if (src.knockback) src.knockback(push.clone().multiplyScalar(-1).setY(3), 0.2);
    impact(h.point, 0xffffff, 'CLASH!', 1.2); play('block', h.point);
    for (const fn of clashHooks) fn(f, src, h);
    return;
  }
  if (h.melee && src) { src.lastMeleeOn = f; src.lastMeleeAt = hitTime; }
  // CLOSE-UP BONUS: melee hits 15% harder than bullets (was 25% + a heal: rushing was a free win)
  const closeUp = h.melee ? 1.15 : 1, who = h.source?.char?.special;
  const luck = who === 'gamble' ? (Math.random() < 1 / 7 ? 2.4 : 0.92) : 1;   // LUCKY: one hit in seven is a jackpot
  const dmg = Math.max(0, h.damage * RULES.dmg * guard * closeUp * luck * (h.source?.lootMul ?? 1) * (h.source?.duelMul ?? 1) * (h.source?.dealMul ?? 1)), base = h.base * guard, growth = h.growth * guard;
  // Health is the combat clock. Two HP per legacy damage point keeps existing weapon tuning readable.
  f.health = Math.max(0, f.health - dmg * 2);
  if (luck > 1) { impact(h.point.clone().setY(h.point.y + 0.9), 0xffc524, 'JACKPOT!', 1.7); play('catch', h.point, 0.9); }
  if (who === 'leech' && h.melee && dmg > 0) { src.health = Math.min(src.maxHealth || 100, src.health + dmg * 0.7); impact(h.point.clone().setY(h.point.y + 0.9), 0xb6ff4d, 'SLURP', 0.8); }   // MOREL: punches feed you
  if (f.health <= 0 && f.char?.special === 'getup' && (f.gotUp !== f.ringOuts || hitTime - (f.gotUpT ?? -99) > 60)) { f.gotUp = f.ringOuts; f.gotUpT = hitTime; f.health = 30; impact(h.point.clone().setY(h.point.y + 1), 0xffffff, 'STOOD BACK UP!', 2); play('pins', h.point, 0.9); }   // TENPIN: once per life
  f.lastDamage = dmg * 2;
  f.damage = 0;
  const kbScale = Number.isFinite(h.knockbackScale) ? Math.max(0, h.knockbackScale) : 1;
  // Launch strength comes from this hit's weapon/trajectory only, never from damage accumulated earlier.
  const kb = (base + KB_BONUS * guard + growth * 0.025) / (f.weight || 1) * kbScale * RULES.kb;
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

/** STUN: freeze a fighter in place (no launch) so close-up follow-ups land. Bosses shrug it off. */
export function stun(f, secs = 1, now = globalThis.RICOCHET?.now ?? 0) {   // game clock (CPUs compare stunT to it)
  if (!f || f.isBoss) return;
  f.stunT = Math.max(f.stunT || 0, now + secs); f.windup = 0;
  if (f.vel) { f.vel.x = 0; f.vel.z = 0; f.vel.y = Math.min(Math.max(f.vel.y, 1.5), 3); }
  const p = f.feet ? f.feet().clone() : null;
  if (p) impact(p.setY(p.y + (f.height || 1.6) + 0.3), 0xfff06b, 'STUNNED!', 0.8);
}

export function ringOut(f) { f.ringOuts++; f.damage = 0; f.health = f.maxHealth || 100; }
