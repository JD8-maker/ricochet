// Guns are earned from map pickups by default. Switch owned guns with the RIGHT stick up/down.
//   1 BLASTER - tap = 3-bolt burst, hold = heavy orb (the original)
//   2 SHOTGUN - 9-pellet blast, recoil shoves you back (aim at the floor = shotgun jump)
//   3 SNIPER  - fast round that ricochets off walls 3 times, big damage
//   4 ROCKET  - splash knockback; shoot your feet to ROCKET JUMP (no self damage)
//   5 GRAPPLE - hold trigger: hook a wall and get reeled in; hook an enemy and yank them. Unlimited.
//   6 BOUNCER - bouncy balls that get FASTER and hit HARDER every ricochet (8 bounces)
//   7 BOOMERANG - spinning disc that curves out, slices through everything, and flies back to you
//   8 VORTEX  - a black hole grenade: drags enemies/props/bullets in for 2.6 s, then bursts
//   9 BOMB    - lobbed, bouncy, 2.2 s fuse, giant blast: wrecks tower blocks. Drop one at your feet = BOMB JUMP
//  10 CLASHER- non-damaging lock-on burst that closes distance for a melee follow-up
//  11 SPINDRIVE - a speed-fed, rideable ricochet shot; use RIDE to surf its route
//  12 STINGER - full-auto needle gun: HOLD the trigger. Weak per hit, great for building combos
//  13 SWARM   - fires 4 mini-missiles that curve onto whoever is nearest your aim
//  14 RAILMAKER - shoot a spot (up to 45 m): a grind rail is laid from your feet to it. Instant highway. 7 s each
//  20 WAVEBOARD - fires a hoverboard and puts you on it. Look up/down to fly. Ploughs through people
//  21 YANKER    - hook a rival and rip THEM to YOU. If you're both in the air it starts a SKY DUEL
//  22 BRICKLAYER- builds stuff: aim level = wall, aim up = floating platform, aim at your feet = springboard
//                 (or a panic platform if you're falling). 8 pieces at a time, 14 s each
//  15 PORTAL  - shots alternate BLUE / ORANGE portals on any surface. Run, fly or shoot into one and you come out
//               the other at full speed. Bullets go through too
// RECOIL = MOMENTUM: every big gun shoves you opposite to where you aim, ADDED to your current speed (never
// replacing it). Point down + fire = launch up. Fire backwards = rocket forwards. Stronger in the air.
// Ammo refills by itself over time; an empty gun just clicks.
import * as THREE from '../vendor/three.module.min.js?v=12291906';
import * as P from './physics.js?v=12291906';
import { GEO, mesh, textSprite, setSpriteText, hex } from './gfx.js?v=12291906';
import { spawn, PELLET, SNIPE, ROCKET, BOUNCE, SPINDRIVE, BOOMER, VORTEX, BOMB, CLASHER_BOLT, STING, SWARM, FLAME, SLUG, MAG, SAW, WAVE, MOLOTOV, BOWL, FROST, DISCO, TINY, HIVE, RIFLE, SHELL, RODEO, SHAPES, hooks } from './projectiles.js?v=12291906';
import { fighters } from './combat.js?v=12291906';
import { ENV, railTangent, makeRail, rails, makeTrampoline, trampolines, homingTargets } from './world.js?v=12291906';
import { stun } from './combat.js?v=12291906';
import { impact } from './fx.js?v=12291906';
import { play } from './sfx.js?v=12291906';

// recoil: [m/s on the ground, m/s in the air]
export const WEAPONS = {
  blaster:   { name: 'BLASTER',   ammo: Infinity, cooldown: 0, color: 0x26ccdf },
  shotgun:   { name: 'SHOTGUN',   ammo: 6, regen: 1.1, cooldown: 0.65, color: 0xff8a1a, recoil: [9, 15] },
  sniper:    { name: 'SNIPER',    ammo: 5, regen: 1.6, cooldown: 0.9,  color: 0x7dff4d, recoil: [6, 10] },
  rocket:    { name: 'ROCKET',    ammo: 4, regen: 2.0, cooldown: 0.85, color: 0xff3b2e, recoil: [8, 13] },
  grapple:   { name: 'GRAPPLE',   ammo: Infinity, cooldown: 0.15, color: 0x33e6ff },
  bouncer:   { name: 'BOUNCER',   ammo: 10, regen: 0.6, cooldown: 0.22, color: 0x4dff9a, recoil: [1.2, 2.5] },
  boomerang: { name: 'BOOMERANG', ammo: 2, regen: 3.0, cooldown: 0.35, color: 0xffd23a, recoil: [3, 5] },
  vortex:    { name: 'VORTEX',    ammo: 2, regen: 4.5, cooldown: 1.0,  color: 0xa04dff, recoil: [7, 12] },
  bomb:      { name: 'BOMB',      ammo: 3, regen: 1.8, cooldown: 0.45, color: 0xff2e63, recoil: [1.5, 3] },
  clasher:   { name: 'CLASHER',   ammo: 3, regen: 3.0, cooldown: 0.9, color: 0x55dcff },
  spindrive: { name: 'SPINDRIVE', ammo: 4, regen: 2.2, cooldown: 0.5, color: 0x42f5d1 },
  stinger:   { name: 'STINGER',   ammo: 40, regen: 0.12, cooldown: 0.075, color: 0xffe94d, recoil: [0.25, 0.6], auto: true },
  railmaker: { name: 'RAILMAKER', ammo: 3, regen: 2.4, cooldown: 0.5, color: 0xffd84d },
  portal:    { name: 'PORTAL',    ammo: Infinity, cooldown: 0.35, color: 0x4dc3ff },
  flamer:    { name: 'FLAMER',    ammo: 60, regen: 0.09, cooldown: 0.05, color: 0xff6a1a, recoil: [0.1, 0.25], auto: true },
  slugger:   { name: 'SLUGGER',   ammo: 3, regen: 1.5, cooldown: 0.7, color: 0xd9d9ff, recoil: [10, 16] },
  magnum:    { name: 'MAGNUM',    ammo: 6, regen: 1.0, cooldown: 0.32, color: 0xff4dd2, recoil: [2, 4] },
  sawblade:  { name: 'SAWBLADE',  ammo: 3, regen: 2.2, cooldown: 0.45, color: 0xc8d2dc, recoil: [1.5, 3] },
  waveboard: { name: 'WAVEBOARD', ammo: 3, regen: 3.0, cooldown: 0.6, color: 0x3fd0ff },
  yanker:    { name: 'YANKER',    ammo: 3, regen: 2.0, cooldown: 0.7, color: 0xff7a3d },
  bricklayer:{ name: 'BRICKLAYER', ammo: 6, regen: 1.1, cooldown: 0.28, color: 0xffb84d },
  swarm:     { name: 'SWARM',     ammo: 3, regen: 2.6, cooldown: 0.8, color: 0xff6bd5, recoil: [3, 5] },
  molotov:   { name: 'MOLOTOV',   ammo: 3, regen: 3.0, cooldown: 0.6, color: 0xff7a1a },
  bowler:    { name: 'BOWLER',    ammo: 3, regen: 2.4, cooldown: 0.7, color: 0x8f5bff, recoil: [7, 12] },
  stormer:   { name: 'STORMER',   ammo: 5, regen: 1.3, cooldown: 0.5, color: 0x8fe3ff, recoil: [1, 2] },
  freezer:   { name: 'FREEZER',   ammo: 45, regen: 0.11, cooldown: 0.07, color: 0xa8efff, recoil: [0.1, 0.25], auto: true },
  disco:     { name: 'DISCO',     ammo: 2, regen: 5.0, cooldown: 0.8, color: 0xff5fe0 },
  web:       { name: 'WEB GUN',   ammo: Infinity, cooldown: 0.25, color: 0xf4f4ff },
  grower:    { name: 'GROW RAY',  ammo: 1, regen: 24, cooldown: 1, color: 0x5bff7a, recoil: [0, 0] },
  shrinker:  { name: 'SHRINKER',  ammo: 4, regen: 2.0, cooldown: 0.5, color: 0xc58bff, recoil: [1, 2] },
  beehive:   { name: 'BEEHIVE',   ammo: 2, regen: 4.5, cooldown: 0.8, color: 0xffc21f },
  airhorn:   { name: 'AIRHORN',   ammo: 3, regen: 2.6, cooldown: 0.9, color: 0xff4d4d, recoil: [9, 16] },
  spray:     { name: 'SPRAY CAN', ammo: 160, regen: 0.035, cooldown: 0.03, color: 0xee1068, auto: true },
  rifle:     { name: 'AR-10PIN',  ammo: 30, regen: 0.16, cooldown: 0.095, color: 0xffd86b, recoil: [0.35, 0.8], auto: true },
  bazooka:   { name: 'BAZOOKA',   ammo: 2, regen: 4.0, cooldown: 1.2, color: 0x8fae3f, recoil: [13, 21] },
  rodeo:     { name: 'ROCKET RODEO', ammo: 2, regen: 4.5, cooldown: 0.9, color: 0xee1068 },
  yoyo:      { name: 'YO-YO',     ammo: Infinity, cooldown: 0, color: 0xffc524 },
  vendor:    { name: 'VENDING LAUNCHER', ammo: 2, regen: 5.0, cooldown: 1.0, color: 0xee1068, recoil: [10, 16] },
  plunger:   { name: 'PLUNGER',   ammo: Infinity, cooldown: 0, color: 0xee1068 },
  ballreturn:{ name: 'BALL RETURN', ammo: Infinity, cooldown: 0.7, color: 0x39e6ff, recoil: [2, 4] },
  blower:    { name: 'LEAF BLOWER', ammo: 120, regen: 0.07, cooldown: 0.05, color: 0x5bff7a, auto: true },
};
export const SLOTS = ['blaster', 'shotgun', 'sniper', 'rocket', 'grapple', 'bouncer', 'boomerang', 'vortex', 'bomb', 'clasher', 'spindrive', 'stinger', 'swarm', 'railmaker', 'portal', 'flamer', 'slugger', 'magnum', 'sawblade', 'waveboard', 'yanker', 'bricklayer',
  'molotov', 'bowler', 'stormer', 'freezer', 'disco', 'shrinker', 'grower', 'web', 'beehive', 'airhorn', 'spray', 'rifle', 'bazooka', 'rodeo', 'yoyo', 'vendor', 'plunger', 'ballreturn', 'blower'];
export const GUN_VORTEX = { ...VORTEX, speed: 18, lifetime: 1.3 };

/** Recoil as momentum: shove the player opposite to `dir`, on top of whatever speed they already have. */
export function recoil(pl, dir, [ground, air]) {
  const grounded = pl.state === 'ground' || pl.state === 'slide';
  const k = (grounded ? ground : air) * ENV.recoilMul;
  if (pl.state === 'grind' && pl.rail) {   // on a rail, recoil pushes you along it (shoot behind you = rail rocket)
    const t = railTangent(pl.rail, pl.railS, new THREE.Vector3()).multiplyScalar(pl.railDir);
    pl.grindSpeed = Math.max(12, pl.grindSpeed - dir.dot(t) * k);
    return;
  }
  pl.vel.addScaledVector(dir, -k);
  // aiming down kicks you off the floor (gun jump); in the air it simply adds lift
  if (dir.y < -0.45) {
    pl.vel.y = Math.max(pl.vel.y, -dir.y * k * (grounded ? 1.15 : 1));
    pl.state = 'air'; pl.t.grounded = -99; pl.jumped = true;
  } else if (grounded && k > 5) { pl.vel.y = Math.max(pl.vel.y, 2.5); pl.state = 'air'; pl.t.grounded = -99; pl.jumped = true; } // big kick lifts you a hair so friction can't eat it
}

/** Nearest enemy inside a cone around `aim` (cosine >= minDot), or null. */
export function aimTarget(pl, origin, aim, range = 60, minDot = 0.6) {
  let best = null, bestS = -Infinity;
  for (const f of fighters) {
    if (!f || f === pl || f.team === pl.team || f.dead || f.active === false || f.arenaOut || !f.feet) continue;
    const to = f.feet().clone().setY(f.feet().y + 1).sub(origin), d = to.length();
    if (d > range || d < 0.5) continue;
    const dot = to.divideScalar(d).dot(aim); if (dot < minDot) continue;
    const s = dot - d / range * 0.3; if (s > bestS) { bestS = s; best = f; }
  }
  return best;
}

export function gunModel(id, parent) {
  const g = new THREE.Group(); parent.add(g);
  const W = WEAPONS[id];
  const add = (geo, c, sx, sy, sz, x, y, z, rx = 0) => { const m = mesh(geo, c, { parent: g }); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.x = rx; return m; };
  if (id === 'blaster') return g; // the Blaster draws itself
  if (id === 'shotgun') {
    add(GEO.box, 0x6a3b1f, 0.06, 0.08, 0.2, 0, 0.01, 0.02);
    add(GEO.cyl, 0x333344, 0.04, 0.32, 0.04, -0.02, 0.05, -0.2, Math.PI / 2);
    add(GEO.cyl, 0x333344, 0.04, 0.32, 0.04, 0.02, 0.05, -0.2, Math.PI / 2);
    add(GEO.box, W.color, 0.07, 0.04, 0.1, 0, 0.0, -0.12);
  } else if (id === 'sniper') {
    add(GEO.box, 0x2d4a2d, 0.05, 0.08, 0.32, 0, 0.02, -0.04);
    add(GEO.cyl, 0x222222, 0.025, 0.42, 0.025, 0, 0.05, -0.38, Math.PI / 2);
    add(GEO.cyl, W.color, 0.045, 0.14, 0.045, 0, 0.11, -0.06, Math.PI / 2);
  } else if (id === 'rocket') {
    add(GEO.cyl, 0x6b6b7a, 0.11, 0.5, 0.11, 0, 0.07, -0.12, Math.PI / 2);
    add(GEO.cyl, W.color, 0.12, 0.06, 0.12, 0, 0.07, -0.37, Math.PI / 2);
    add(GEO.box, 0x333344, 0.04, 0.1, 0.06, 0, -0.03, 0.0);
  } else if (id === 'bouncer') {
    add(GEO.box, 0x2a6a4a, 0.07, 0.09, 0.18, 0, 0.01, 0.0);
    add(GEO.sphere, W.color, 0.13, 0.13, 0.13, 0, 0.07, -0.14);
    add(GEO.cyl, 0x222222, 0.05, 0.1, 0.05, 0, 0.07, -0.24, Math.PI / 2);
  } else if (id === 'boomerang') {
    add(GEO.box, 0x6a4a1f, 0.05, 0.09, 0.14, 0, 0.0, 0.02);
    const d = add(GEO.cyl, W.color, 0.22, 0.03, 0.22, 0, 0.07, -0.1); d.userData.spin = true;
  } else if (id === 'vortex') {
    add(GEO.box, 0x2a1a3a, 0.08, 0.1, 0.22, 0, 0.01, -0.02);
    add(GEO.sphere, 0x14001f, 0.12, 0.12, 0.12, 0, 0.09, -0.16);
    const rg = add(GEO.ring, W.color, 0.22, 0.22, 0.22, 0, 0.09, -0.16, Math.PI / 2); rg.userData.spin = true;
  } else if (id === 'bomb') {
    add(GEO.sphere, 0x2a2236, 0.17, 0.17, 0.17, 0, 0.05, -0.08);
    add(GEO.cyl, 0x8a7a6a, 0.03, 0.08, 0.03, 0, 0.16, -0.08);
    const sp = add(GEO.sphere, 0xffb03a, 0.04, 0.04, 0.04, 0, 0.21, -0.08); sp.userData.spin = true;
    add(GEO.ring, W.color, 0.18, 0.18, 0.18, 0, 0.05, -0.08, Math.PI / 2);
  } else if (id === 'clasher') {
    add(GEO.box, 0x243747, 0.09, 0.11, 0.22, 0, 0.02, -0.02);
    add(GEO.cyl, 0x5b6475, 0.07, 0.17, 0.07, 0, 0.04, -0.15, Math.PI / 2);
    const ring = add(GEO.ring, W.color, 0.17, 0.17, 0.17, 0, 0.07, -0.17, Math.PI / 2);
    ring.userData.spin = true;
  } else if (id === 'railmaker') {
    add(GEO.box, 0x4a3a10, 0.08, 0.1, 0.22, 0, 0.01, -0.02);
    add(GEO.cyl, W.color, 0.03, 0.34, 0.03, 0, 0.08, -0.2, Math.PI / 2);
    const sp = add(GEO.ring, W.color, 0.12, 0.12, 0.12, 0, 0.08, -0.36, Math.PI / 2); sp.userData.spin = true;
  } else if (id === 'portal') {
    add(GEO.box, 0xdedede, 0.08, 0.1, 0.24, 0, 0.01, -0.02);
    add(GEO.sphere, 0x4dc3ff, 0.09, 0.09, 0.09, 0, 0.09, -0.12);
    add(GEO.sphere, 0xff9a3c, 0.07, 0.07, 0.07, 0, 0.09, -0.24);
  } else if (id === 'stinger') {
    add(GEO.box, 0x3a3420, 0.07, 0.09, 0.2, 0, 0.01, 0.0);
    add(GEO.box, 0x222222, 0.03, 0.12, 0.04, 0, -0.07, 0.03);
    for (const x of [-0.018, 0.018]) add(GEO.cyl, W.color, 0.02, 0.26, 0.02, x, 0.04, -0.2, Math.PI / 2);
  } else if (id === 'swarm') {
    add(GEO.box, 0x3a1f36, 0.14, 0.12, 0.24, 0, 0.04, -0.06);
    for (const [x, y] of [[-0.035, 0.07], [0.035, 0.07], [-0.035, 0.01], [0.035, 0.01]]) add(GEO.cyl, W.color, 0.05, 0.05, 0.05, x, y, -0.19, Math.PI / 2);
  } else if (id === 'flamer') {
    add(GEO.box, 0x3a2a20, 0.08, 0.1, 0.2, 0, 0.01, 0.0);
    add(GEO.cyl, 0xb04a1a, 0.08, 0.16, 0.08, 0, 0.1, 0.02);
    add(GEO.cyl, 0x444444, 0.05, 0.24, 0.05, 0, 0.03, -0.2, Math.PI / 2);
    const f = add(GEO.sphere, W.color, 0.06, 0.06, 0.06, 0, 0.03, -0.33); f.userData.spin = true;
  } else if (id === 'slugger') {
    add(GEO.box, 0x2a2a38, 0.09, 0.11, 0.2, 0, 0.01, 0.0);
    add(GEO.cyl, 0x55556a, 0.11, 0.26, 0.11, 0, 0.05, -0.18, Math.PI / 2);
    add(GEO.ring, W.color, 0.13, 0.13, 0.13, 0, 0.05, -0.31, Math.PI / 2);
  } else if (id === 'magnum') {
    add(GEO.box, 0x3a1f30, 0.05, 0.11, 0.08, 0, -0.03, 0.03);
    add(GEO.cyl, 0x8a8a96, 0.06, 0.07, 0.06, 0, 0.04, -0.04, Math.PI / 2);
    add(GEO.cyl, W.color, 0.03, 0.26, 0.03, 0, 0.05, -0.18, Math.PI / 2);
  } else if (id === 'sawblade') {
    add(GEO.box, 0x30363c, 0.07, 0.09, 0.18, 0, 0.0, 0.02);
    const d = add(GEO.cyl, W.color, 0.24, 0.02, 0.24, 0, 0.07, -0.12); d.userData.spin = true;
  } else if (id === 'waveboard') {
    add(GEO.box, 0x1d3f58, 0.08, 0.1, 0.2, 0, 0.0, 0.0);
    add(GEO.sphere, W.color, 0.2, 0.05, 0.44, 0, 0.08, -0.16); add(GEO.box, 0xffffff, 0.03, 0.055, 0.36, 0, 0.082, -0.16);
  } else if (id === 'yanker') {
    add(GEO.box, 0x4a2a1a, 0.09, 0.11, 0.2, 0, 0.01, 0.0);
    add(GEO.cyl, 0x6b6b7a, 0.09, 0.16, 0.09, 0, 0.05, -0.16, Math.PI / 2);
    for (const s of [-1, 0, 1]) add(GEO.cone, W.color, 0.035, 0.12, 0.035, s * 0.05, 0.05 + (s ? 0 : 0.05), -0.3, Math.PI / 2 + (s ? 0 : -0.5));
  } else if (id === 'bricklayer') {
    add(GEO.box, 0x5a4a30, 0.1, 0.12, 0.22, 0, 0.01, 0.0);
    add(GEO.box, W.color, 0.15, 0.08, 0.08, 0, 0.1, -0.05); add(GEO.box, W.color, 0.15, 0.08, 0.08, 0, 0.1, -0.15);
    add(GEO.box, 0xdedede, 0.17, 0.02, 0.1, 0, 0.03, -0.24);
  } else if (id === 'molotov') {
    add(SHAPES.bottle, 0x7dd35a, 0.15, 0.17, 0.15, 0, 0.05, -0.06);
    add(GEO.box, 0xf4ead2, 0.05, 0.09, 0.05, 0, 0.24, -0.06); const f = add(GEO.cone, 0xff7a1a, 0.08, 0.15, 0.08, 0, 0.34, -0.06); f.userData.spin = true;
  } else if (id === 'bowler') {
    add(GEO.box, 0x2b1d4a, 0.1, 0.12, 0.2, 0, 0.0, 0.02); add(GEO.cyl, 0xe9e4ff, 0.2, 0.3, 0.2, 0, 0.07, -0.16, Math.PI / 2);
    add(SHAPES.ball, 0x5b2bd6, 0.19, 0.19, 0.19, 0, 0.07, -0.3); add(GEO.ring, 0xff3fa4, 0.23, 0.23, 0.3, 0, 0.07, -0.28);
  } else if (id === 'stormer') {
    add(GEO.box, 0x24344f, 0.08, 0.1, 0.2, 0, 0.0, 0.0); for (let i = 0; i < 3; i++) add(GEO.ring, 0xffb03a, 0.15 - i * 0.03, 0.15 - i * 0.03, 0.2, 0, 0.06, -0.13 - i * 0.08);
    add(GEO.cyl, 0xb9c4d6, 0.035, 0.34, 0.035, 0, 0.06, -0.2, Math.PI / 2); const b = add(GEO.sphere, W.color, 0.09, 0.09, 0.09, 0, 0.06, -0.39); b.userData.spin = true;
  } else if (id === 'freezer') {
    add(GEO.box, 0xeaf6ff, 0.09, 0.12, 0.2, 0, 0.0, 0.0); add(GEO.capsule, 0x49b6e8, 0.09, 0.1, 0.09, 0, 0.12, 0.02, Math.PI / 2);
    add(GEO.cone, W.color, 0.13, 0.22, 0.13, 0, 0.04, -0.22, Math.PI / 2);
  } else if (id === 'disco') {
    add(GEO.cyl, 0x6a2a7a, 0.05, 0.16, 0.05, 0, 0.0, 0.0); const b = add(SHAPES.disco, 0xdfe6ff, 0.22, 0.22, 0.22, 0, 0.17, -0.02); b.userData.spin = true; add(GEO.ring, W.color, 0.16, 0.16, 0.2, 0, 0.07, -0.0, Math.PI / 2);
  } else if (id === 'web') {
    add(GEO.box, 0x2a1a5a, 0.08, 0.09, 0.18, 0, 0.0, 0.0); add(GEO.sphere, 0xf4f4ff, 0.15, 0.15, 0.15, 0, 0.08, -0.02); add(GEO.cyl, 0xee1068, 0.07, 0.1, 0.07, 0, 0.03, -0.14, Math.PI / 2); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(GEO.box, 0x2a1a5a, 0.1, 0.014, 0.014, s * 0.09, 0.07, 0.04 - i * 0.05, 0, 0, s * 0.5);
  } else if (id === 'grower') {
    add(GEO.box, 0xffc524, 0.09, 0.12, 0.2, 0, 0.0, 0.0); for (let i = 0; i < 3; i++) add(GEO.cyl, W.color, 0.07 + i * 0.05, 0.05, 0.07 + i * 0.05, 0, 0.05, -0.12 - i * 0.07, Math.PI / 2);
    add(GEO.sphere, 0xee1068, 0.09, 0.09, 0.09, 0, 0.15, 0.03);
  } else if (id === 'shrinker') {
    add(GEO.box, 0xe8e0f4, 0.08, 0.11, 0.2, 0, 0.0, 0.0); for (let i = 0; i < 3; i++) add(GEO.cyl, W.color, 0.15 - i * 0.045, 0.05, 0.15 - i * 0.045, 0, 0.05, -0.12 - i * 0.07, Math.PI / 2);
    add(GEO.sphere, 0x4dffd2, 0.04, 0.04, 0.04, 0, 0.05, -0.32);
  } else if (id === 'beehive') {
    add(GEO.box, 0x6a4a1f, 0.06, 0.12, 0.12, 0, -0.02, 0.02); add(SHAPES.hive, 0xf0a020, 0.24, 0.26, 0.24, 0, 0.13, -0.07); add(GEO.sphere, 0x2a1a08, 0.06, 0.06, 0.04, 0, 0.11, -0.19);
    const b = add(GEO.sphere, 0xffe14d, 0.04, 0.03, 0.05, 0.13, 0.2, -0.12); b.userData.spin = true;
  } else if (id === 'rifle') {
    add(GEO.box, 0x2a2440, 0.05, 0.075, 0.26, 0, 0.03, -0.06); add(GEO.box, 0xee1068, 0.055, 0.03, 0.2, 0, 0.055, -0.24); add(GEO.cyl, 0x15101f, 0.024, 0.26, 0.024, 0, 0.045, -0.4, Math.PI / 2); add(GEO.box, 0x2a2440, 0.04, 0.09, 0.16, 0, 0.0, 0.14); add(GEO.box, W.color, 0.034, 0.15, 0.06, 0, -0.07, -0.13, 0.25);
    add(GEO.box, 0x15101f, 0.02, 0.03, 0.16, 0, 0.09, -0.06); add(GEO.box, 0x39e6ff, 0.012, 0.035, 0.012, 0, 0.09, -0.36); add(GEO.box, 0x15101f, 0.032, 0.09, 0.04, 0, -0.05, 0.02, -0.3);
  } else if (id === 'bazooka') {
    add(GEO.cyl, 0x5c7a2a, 0.17, 0.72, 0.17, 0, 0.12, -0.1, Math.PI / 2); add(GEO.cone, 0x3f5620, 0.26, 0.16, 0.26, 0, 0.12, 0.3, Math.PI / 2 + Math.PI); add(GEO.cyl, 0xffc524, 0.19, 0.05, 0.19, 0, 0.12, -0.44, Math.PI / 2); add(GEO.cyl, 0xee1068, 0.178, 0.05, 0.178, 0, 0.12, -0.2, Math.PI / 2); add(GEO.box, 0x241a30, 0.04, 0.12, 0.05, 0, -0.01, 0.0); add(GEO.box, 0x241a30, 0.03, 0.1, 0.06, -0.09, 0.2, -0.12);
  } else if (id === 'rodeo') {
    add(GEO.box, 0x4a2a1a, 0.06, 0.1, 0.1, 0, -0.02, 0.02); const r = add(SHAPES.rocket, W.color, 0.17, 0.3, 0.17, 0, 0.12, -0.14, -Math.PI / 2); void r; add(GEO.sphere, 0x8a4a22, 0.13, 0.07, 0.18, 0, 0.2, -0.08); add(GEO.box, 0xffc524, 0.03, 0.08, 0.03, 0, 0.25, -0.15);
  } else if (id === 'yoyo') {
    for (const k of [-1, 1]) { const m = add(GEO.cyl, k > 0 ? 0xee1068 : 0xffc524, 0.16, 0.045, 0.16, k * 0.035, 0.02, -0.1); m.rotation.z = Math.PI / 2; }
  } else if (id === 'vendor') {
    add(GEO.box, 0xee1068, 0.13, 0.16, 0.34, 0, 0.07, -0.12); add(GEO.box, 0x12063e, 0.1, 0.13, 0.02, 0, 0.07, -0.295); for (let i = 0; i < 3; i++) add(GEO.cyl, [0x39e6ff, 0xffc524, 0x5bff7a][i], 0.025, 0.05, 0.025, -0.032 + i * 0.032, 0.07, -0.305); add(GEO.box, 0x2a2440, 0.05, 0.1, 0.06, 0, -0.05, 0.02);
  } else if (id === 'plunger') {
    add(GEO.box, 0x2a2440, 0.06, 0.1, 0.16, 0, 0.0, 0.02); add(GEO.cyl, 0xc98a4b, 0.035, 0.3, 0.035, 0, 0.05, -0.16, Math.PI / 2); add(GEO.cone, 0xee1068, 0.17, 0.12, 0.17, 0, 0.05, -0.36, Math.PI / 2);
  } else if (id === 'ballreturn') {
    add(GEO.box, 0x2a1a7a, 0.16, 0.1, 0.36, 0, 0.0, -0.08); add(GEO.box, 0x39e6ff, 0.1, 0.03, 0.34, 0, 0.055, -0.09); add(GEO.sphere, 0xffc524, 0.12, 0.12, 0.12, 0, 0.12, 0.02); add(GEO.ring, 0xee1068, 0.18, 0.18, 0.18, 0, 0.05, -0.28);
  } else if (id === 'blower') {
    add(GEO.box, 0x5bff7a, 0.13, 0.14, 0.2, 0, 0.04, 0.04); add(GEO.cyl, 0x2a2440, 0.09, 0.4, 0.09, 0, 0.05, -0.24, Math.PI / 2); add(GEO.cyl, 0xffc524, 0.12, 0.06, 0.12, 0, 0.05, -0.44, Math.PI / 2); add(GEO.cyl, 0x15101f, 0.1, 0.02, 0.1, 0.07, 0.04, 0.04, 0).rotation.z = Math.PI / 2;
  } else if (id === 'spray') {
    add(GEO.cyl, 0xee1068, 0.0828, 0.1728, 0.0828, 0.0, -0.0156, -0.0288); add(GEO.cyl, 0xffc524, 0.0864, 0.036, 0.0864, 0.0, -0.0084, -0.0288); add(GEO.cyl, 0x39e6ff, 0.0864, 0.0144, 0.0864, 0.0, -0.0444, -0.0288); add(GEO.sphere, 0xdfe6f4, 0.0792, 0.0504, 0.0792, 0.0, 0.0708, -0.0288); add(GEO.cyl, 0xf8f4e6, 0.036, 0.036, 0.036, 0.0, 0.1032, -0.0288); add(GEO.box, 0x0a0520, 0.013, 0.013, 0.0144, 0.0, 0.1068, -0.0504);
  } else if (id === 'airhorn') {
    add(GEO.cyl, 0xf4f4ff, 0.11, 0.2, 0.11, 0, 0.0, 0.0); add(GEO.cyl, W.color, 0.115, 0.06, 0.115, 0, 0.02, 0.0); add(GEO.cone, 0xff4d4d, 0.2, 0.26, 0.2, 0, 0.13, -0.18, Math.PI / 2);
  } else if (id === 'spindrive') {
    add(GEO.box, 0x16383b, 0.09, 0.1, 0.2, 0, 0.01, -0.02);
    add(GEO.cyl, 0x263e48, 0.07, 0.22, 0.07, 0, 0.04, -0.18, Math.PI / 2);
    const core = add(GEO.sphere, W.color, 0.12, 0.12, 0.12, 0, 0.05, -0.27); core.userData.spin = true;
    const ring = add(GEO.ring, W.color, 0.2, 0.2, 0.2, 0, 0.05, -0.27, Math.PI / 2); ring.userData.spin = true;
  } else {
    add(GEO.box, 0x333344, 0.06, 0.08, 0.16, 0, 0.01, -0.02);
    add(GEO.cyl, W.color, 0.06, 0.12, 0.06, 0, 0.04, -0.15, Math.PI / 2);
    const hook = add(GEO.sphere, 0xdddddd, 0.07, 0.07, 0.07, 0, 0.04, -0.23);
    g.userData.hook = hook;
  }
  return g;
}

export class Weapons {
  constructor(game, scene, hand) {
    this.game = game; this.scene = scene; this.hand = hand;
    this.slot = 0; this.current = 'blaster'; this.nextFire = 0; this.owned = new Set(SLOTS);
    this.ammo = {}; this.regenT = {};
    for (const id of SLOTS) { this.ammo[id] = WEAPONS[id].ammo; this.regenT[id] = 0; }
    this.held = new THREE.Group(); hand.obj.add(this.held);
    this.models = {};
    for (const id of SLOTS) { this.models[id] = gunModel(id, this.held); this.models[id].visible = false; }
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0.05, -0.45); this.held.add(this.muzzle);
    this.ammoLabel = textSprite('', '#ffffff', 0.05); this.ammoLabel.position.set(0, 0.14, 0); this.held.add(this.ammoLabel);
    this.nameLabel = textSprite('', '#ffffff', 0.07); this.nameLabel.position.set(0, 0.22, -0.05); this.held.add(this.nameLabel); this.nameUntil = 0;
    this.rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x33e6ff }));
    this.rope.frustumCulled = false; this.rope.visible = false; scene.add(this.rope);
    this.hook = null; this.yankLine = this.rope.clone(); this.yankLine.material = new THREE.LineBasicMaterial({ color: 0xff7a3d }); this.yankLine.geometry = this.rope.geometry.clone(); this.yankLine.frustumCulled = false; scene.add(this.yankLine);
    this.lastLabel = '';
  }

  /** true when a non-blaster gun is out (the Blaster class handles slot 0). */
  get active() { return !!this.current && !this.holstered && this.current !== 'blaster'; }
  has(id) { return this.owned.has(id); }

  setLoadout(mode, now = 0) {
    this.loadoutMode = mode; this.holstered = false;
    this.owned = new Set(mode === 'all' ? SLOTS : this.game.player?.char?.special === 'shell' && mode !== 'off' ? ['grapple', 'magnum', 'bomb'] : ['grapple']);   // everyone starts with the GRAPPLE
    for (const id of SLOTS) { this.ammo[id] = WEAPONS[id].ammo; this.regenT[id] = 0; }
    this._setCurrent(mode === 'all' ? 'blaster' : this.owned.has('magnum') ? 'magnum' : null, now, false);
  }

  grant(id, now) {
    if (!SLOTS.includes(id)) return false;
    const fresh = !this.owned.has(id);
    this.owned.add(id);
    this.ammo[id] = WEAPONS[id].ammo;
    this.regenT[id] = 0;
    if (this.holstered && this.current) return fresh;   // hands busy: it goes in the pile, scroll to it later
    this.select(SLOTS.indexOf(id), now);
    return fresh;
  }

  _setCurrent(id, now, announce = true) {
    if (id && !this.owned.has(id)) return false;
    if (id === this.current) return false;
    this.releaseHook();
    this.current = id;
    this.slot = id ? SLOTS.indexOf(id) : -1;
    for (const k in this.models) this.models[k].visible = k === id;
    if (!id) {
      this.nameLabel.visible = false; this.ammoLabel.visible = false; this.lastLabel = '';
      return true;
    }
    const W = WEAPONS[id], index = SLOTS.indexOf(id);
    setSpriteText(this.nameLabel, (index + 1) + ' ' + W.name, hex(W.color), 0.07);
    this.nameLabel.visible = announce; this.nameUntil = announce ? now + 1.2 : 0;
    if (announce) { play('grab', this.hand.worldPos(new THREE.Vector3()), 0.5); this.hand.pulse(0.4, 40); }
    this.lastLabel = '';
    this.updateLabel();
    return true;
  }

  slotOf(id) { return SLOTS.indexOf(id); }
  nameOf(id) { return WEAPONS[id].name; }
  tellName(now) { this.nameLabel.visible = true; this.nameUntil = now + 1.2; }
  select(i, now) {
    const index = typeof i === 'string' ? SLOTS.indexOf(i) : ((i % SLOTS.length) + SLOTS.length) % SLOTS.length;
    if (index < 0 || !this.owned.has(SLOTS[index])) return;
    this._setCurrent(SLOTS[index], now, true);
  }

  cycle(dir, now) {
    if (this.game.shields && this.game.shields.hand === this.hand.side) this.game.shields.stow();
    if (this.holstered && this.current) { this.holstered = false; this.tellName(now); play('draw', this.hand.worldPos(new THREE.Vector3()), 0.8); return; }   // first flick just pulls it out
    if (!this.current || !this.owned.size) return;
    let index = this.slot;
    for (let n = 0; n < SLOTS.length; n++) {
      index = (index + dir + SLOTS.length) % SLOTS.length;
      if (this.owned.has(SLOTS[index])) { this.select(index, now); return; }
    }
  }

  updateLabel() {
    if (!this.current) { this.ammoLabel.visible = false; this.lastLabel = ''; return; }
    const id = this.current, a = this.game.junk?.one && id === 'magnum' ? (this.ammo.magnum ? '1 BULLET' : 'EMPTY') : WEAPONS[id].ammo === Infinity ? '' : `${this.ammo[id]}/${WEAPONS[id].ammo}`;
    if (a !== this.lastLabel) { setSpriteText(this.ammoLabel, a || ' ', this.ammo[id] === 0 ? '#ff4d4d' : '#ffffff', 0.05); this.lastLabel = a; }
    this.ammoLabel.visible = !!a;
  }

  dir(out) { return out.set(0, 0, -1).applyQuaternion(this.held.getWorldQuaternion(new THREE.Quaternion())).normalize(); }

  // ---- per frame
  tick(frame, dt, now, vr, enabled = true) {
    if (this.follow) this.holstered = this.follow.holstered;
    this.held.visible = enabled && !this.holstered && !(this.game.shields && this.game.shields.hand === this.hand.side);
    // ammo refills for every gun, even holstered ones
    for (const id of SLOTS) {
      if (!this.owned.has(id)) continue;
      const W = WEAPONS[id]; if (!W.regen || this.ammo[id] >= W.ammo) { this.regenT[id] = 0; continue; }
      this.regenT[id] += dt * (this.game.player.char?.special === 'arsenal' ? 2 : 1); if (this.regenT[id] >= W.regen) { this.regenT[id] = 0; this.ammo[id]++; }
    }
    const menuOpen = !!(this.game.commander && this.game.commander.menu);
    if (this.follow) {
      this.owned = new Set(this.follow.owned);
      if (this.follow.current !== this.current) this._setCurrent(this.follow.current, now, false);
    } else if (!menuOpen) {
      if (frame.weaponNext && frame.weaponNext.pressed) this.cycle(1, now);
      if (frame.weaponPrev && frame.weaponPrev.pressed) this.cycle(-1, now);
      if (frame.weaponSlot >= 0 && this.owned.has(SLOTS[frame.weaponSlot])) { if (this.game.shields.hand === this.hand.side) this.game.shields.stow(true); this.holstered = false; }
      if (frame.weaponSlot >= 0) this.select(frame.weaponSlot, now);
    }
    if (menuOpen || this.game.menuEatT === now) enabled = false;   // the bullet menu owns the trigger while it's open
    if (now > this.nameUntil) this.nameLabel.visible = false;
    if (this.current) for (const c of this.models[this.current].children) if (c.userData.spin) c.rotation.y += dt * 12;
    this.updateLabel();
    if (!enabled || !this.current || this.holstered || !this.held.visible || this.current === 'blaster') { this.releaseHook(); return; }
    const W = WEAPONS[this.current], h = frame[this.hand.side];
    if (this.hand.holding || (h.grip.held && !this.hand.drawing)) { this.releaseHook(); return; }
    if (this.current === 'yoyo') { this.releaseHook(); if (!this.follow) this.game.arsenal.yoyo(h, this, now); return; }
    if (this.current === 'plunger') { this.releaseHook(); if (!this.follow) this.game.junk.plunger(h, this, now); return; }
    if (this.current === 'web') { this.game.extras.web(h, this, dt, now); return; }
    if (this.current === 'grapple') { this.tickGrapple(h, dt, now); return; }
    if ((W.auto ? h.trigger.held : h.trigger.pressed) && now >= this.nextFire) {
      if (this.ammo[this.current] <= 0) { play('block', this.hand.worldPos(new THREE.Vector3()), 0.3); this.nextFire = now + 0.25; return; }
      this.nextFire = now + W.cooldown;
      this.ammo[this.current]--; this.regenT[this.current] = 0;
      this.fire(this.current, now);
    }
  }

  fire(id, now) {
    const g = this.game, pl = g.player, W = WEAPONS[id];
    const pos = this.muzzle.getWorldPosition(new THREE.Vector3());
    const d = this.dir(new THREE.Vector3());
    if (id === 'magnum' && g.junk.one) { if (g.junk.shootOne(pl, pos, d, 60, now)) { this.hand.pulse(1, 140); recoil(pl, d, [3, 6]); } return; }
    if (id === 'vendor' || id === 'ballreturn' || id === 'blower') { g.junk[{ vendor: 'vendor', ballreturn: 'bowl', blower: 'blow' }[id]](pos, d, now); if (id === 'vendor') this.hand.pulse(1, 220); if (hooks.noise) hooks.noise(pos, 30); if (W.recoil) recoil(pl, d, W.recoil); g.overdrive.register('gun'); return; }
    const inherit = pl.vel.clone().multiplyScalar(0.5);
    const shoot = (cfg, dir) => { const p = spawn(cfg, pos.clone(), dir.clone().multiplyScalar(cfg.speed).add(inherit), pl.team, pl, now); if (g.overdrive.active) p.bonus = 1.25; return p; };
    if (id === 'shotgun') {
      for (let i = 0; i < 9; i++) {
        const s = d.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.24, (Math.random() - 0.5) * 0.24, (Math.random() - 0.5) * 0.24)).normalize();
        shoot(PELLET, s);
      }
      play('punch', pos, 1); impact(pos, 0xff8a1a, null, 0.6);
      this.hand.pulse(1, 120);
    } else if (id === 'sniper') {
      shoot(SNIPE, d); play('pew', pos, 1); this.hand.pulse(0.9, 90);
    } else if (id === 'rocket') {
      const p = shoot(ROCKET, d); p.pos.addScaledVector(d, 0.2);
      play('whoosh', pos, 1); this.hand.pulse(0.7, 100);
    } else if (id === 'bouncer') {
      shoot(BOUNCE, d.clone().add(new THREE.Vector3(0, 0.06, 0)).normalize()); play('boing', pos, 0.6); this.hand.pulse(0.4, 40);
    } else if (id === 'spindrive') {
      const p = shoot(SPINDRIVE, d);
      const runSpeed = Math.hypot(pl.vel.x, pl.vel.z);
      if (runSpeed > 8) p.vel.addScaledVector(d, Math.min(12, (runSpeed - 8) * 0.55));
      play('boing', pos, 0.8); impact(pos, WEAPONS.spindrive.color, 'SPIN!', 0.65); this.hand.pulse(0.65, 70);
    } else if (id === 'boomerang') {
      const side = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize();
      const p = shoot(BOOMER, d.clone().addScaledVector(side, this.hand.side === 'left' ? -0.25 : 0.25).normalize());
      p.onReturn = () => { this.ammo.boomerang = Math.min(WEAPONS.boomerang.ammo, this.ammo.boomerang + 1); this.hand.pulse(0.5, 40); };
      play('whoosh', pos, 0.9); this.hand.pulse(0.6, 60);
    } else if (id === 'vortex') {
      shoot(GUN_VORTEX, d); play('orb', pos, 0.9); this.hand.pulse(0.9, 120);
    } else if (id === 'bomb') {
      // lobbed: aims a little high so it arcs; doesn't inherit your fall so dropping one at your feet works
      const p = shoot(BOMB, d.clone().add(new THREE.Vector3(0, d.y < -0.5 ? 0 : 0.22, 0)).normalize());
      p.vel.y -= Math.min(0, inherit.y);
      play('whoosh', pos, 0.6); this.hand.pulse(0.5, 60);
    } else if (id === 'clasher') {
      this.fireClasher(pl, pos, d, now);
    } else if (id === 'railmaker') {
      this.fireRailmaker(pl, pos, d, now);
    } else if (id === 'portal') {
      this.firePortal(pos, d, now);
    } else if (id === 'waveboard') {
      this.fireWaveboard(pl, d, now);
    } else if (id === 'rodeo') {
      this.fireWaveboard(pl, d, now, RODEO, 'YEEHAW!');
    } else if (id === 'rifle') {   // first shots are dead straight, then it starts to wander
      this.heat = Math.max(0, (this.heat || 0) - (now - (this.heatT || 0)) * 4) + 0.35; this.heatT = now; const k = Math.min(0.07, this.heat * 0.02), s = d.clone().add(new THREE.Vector3((Math.random() - 0.5) * k, (Math.random() - 0.5) * k + k * 0.3, (Math.random() - 0.5) * k)).normalize(); shoot(RIFLE, s); play('rifle', pos, 0.7); if (Math.random() < 0.5) impact(pos, W.color, null, 0.25); this.hand.pulse(0.45, 30);
    } else if (id === 'bazooka') {
      const p = shoot(SHELL, d); p.pos.addScaledVector(d, 0.3); play('oomph', pos, 0.8); play('whoosh', pos, 1); this.hand.pulse(1, 220); const back = pos.clone().addScaledVector(d, -1.2); g.juice.burst(back, 0xffa53a, 30, 9, { size: 0.24, life: 0.5, colors: [0xffa53a, 0xffffff, 0x6b6070] });
      for (const f of fighters) { if (f.team === pl.team || !f.feet || f.health <= 0) continue; const to = f.feet().clone().setY(f.feet().y + 1).sub(pos), n = to.length(); if (n < 5 && to.dot(d) < -0.6 * n) f.hit({ damage: 6, base: 12, growth: 6, dir: d.clone().negate(), point: f.feet().clone().setY(f.feet().y + 1.2), source: pl, time: now }); }
    } else if (id === 'yanker') {
      this.fireYanker(pl, pos, d, now);
    } else if (id === 'bricklayer') {
      this.build(pl, d, now);
    } else if (id === 'stinger') {
      const s = d.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.04)).normalize();
      shoot(STING, s); play('pew', pos, 0.35); this.hand.pulse(0.2, 20);
    } else if (id === 'flamer') {
      const s = d.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.18)).normalize();
      shoot(FLAME, s); if (Math.random() < 0.3) play('whoosh', pos, 0.25); this.hand.pulse(0.15, 20);
    } else if (id === 'spray') {
      g.paint.spray(pos, d, now); this.hand.pulse(0.12, 20);
    } else if (id === 'slugger') {
      shoot(SLUG, d); play('punch', pos, 1.2); impact(pos, W.color, null, 0.7); this.hand.pulse(1, 140);
    } else if (id === 'magnum') {
      shoot(MAG, d); play('pew', pos, 0.9); this.hand.pulse(0.8, 80);
    } else if (id === 'sawblade') {
      shoot(SAW, d); play('whoosh', pos, 0.8); this.hand.pulse(0.5, 60);
    } else if (id === 'molotov' || id === 'disco' || id === 'beehive') {   // lobbed, like the bomb
      const p = shoot({ molotov: MOLOTOV, disco: DISCO, beehive: HIVE }[id], d.clone().add(new THREE.Vector3(0, d.y < -0.5 ? 0 : 0.2, 0)).normalize()); p.vel.y -= Math.min(0, inherit.y);
      play('whoosh', pos, 0.7); this.hand.pulse(0.5, 60);
    } else if (id === 'bowler') {
      const p = shoot(BOWL, d); p.pos.addScaledVector(d, 0.3); play('thunk', pos, 1); impact(pos, W.color, null, 0.7); this.hand.pulse(1, 150);
    } else if (id === 'stormer') {
      g.gadgets.zap(pos, d, pl.team, pl, now); play('zap', pos, 1); this.hand.pulse(0.8, 90);
    } else if (id === 'freezer') {
      shoot(FROST, d.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.09, (Math.random() - 0.5) * 0.09, (Math.random() - 0.5) * 0.09)).normalize());
      if (Math.random() < 0.3) play('whoosh', pos, 0.25); this.hand.pulse(0.15, 20);
    } else if (id === 'grower') {
      if (!g.party.grow(now)) this.ammo.grower = 1; this.hand.pulse(1, 200);
    } else if (id === 'shrinker') {
      shoot(TINY, d); play('shrink', pos, 0.6); this.hand.pulse(0.5, 60);
    } else if (id === 'airhorn') {
      g.gadgets.honk(pos, d, pl.team, pl, now); this.hand.pulse(1, 260);
    } else if (id === 'swarm') {
      const target = aimTarget(pl, pos, d, 60, 0.6);
      const side = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize();
      for (let i = 0; i < 4; i++) {
        const fan = d.clone().addScaledVector(side, (i - 1.5) * 0.35).add(new THREE.Vector3(0, 0.25, 0)).normalize();
        const p = shoot(SWARM, fan);
        if (target) { p.command(target.feet().clone().setY(target.feet().y + 1), target, SWARM.speed, pl, now); p.guide.turn = 2.2 + i * 0.4; p.vel.copy(fan).multiplyScalar(SWARM.speed); }
      }
      play('whoosh', pos, 0.8); impact(pos, WEAPONS.swarm.color, target ? 'LOCKED!' : null, 0.6); this.hand.pulse(0.8, 90);
    }
    if (hooks.noise) hooks.noise(pos, W.auto ? 26 : 38);
    if (W.recoil) recoil(pl, d, W.recoil);
    g.overdrive.register('gun');
  }

  fireRailmaker(pl, origin, aim, now) {
    const g = this.game, solid = (c) => !c.tags.projectile && !c.tags.body && !c.tags.trampoline;
    const hit = P.raycast(origin, aim, 45, solid, 0.5);
    const end = hit ? hit.point.clone().addScaledVector(aim, -1.2).setY(hit.point.y + 1) : origin.clone().addScaledVector(aim, 30);
    const start = pl.pos.clone().addScaledVector(aim.clone().setY(0).normalize(), 0.8).setY(pl.pos.y + 0.35);
    const mid = start.clone().lerp(end, 0.5); mid.y = Math.max(mid.y, Math.max(start.y, end.y) + start.distanceTo(end) * 0.08);
    const r = makeRail(g.scene, [start, mid, end], WEAPONS.railmaker.color, { posts: false });
    g.madeRails = g.madeRails || [];
    g.madeRails.push({ r, until: now + 7 });
    while (g.madeRails.length > 3) this.removeRail(g.madeRails.shift().r);
    play('grab', origin, 0.9); impact(end, WEAPONS.railmaker.color, 'RAIL!', 0.8); this.hand.pulse(0.6, 60);
  }
  removeRail(r) {
    const g = this.game, i = rails.indexOf(r); if (i >= 0) rails.splice(i, 1);
    if (r.mesh) { r.mesh.parent && r.mesh.parent.remove(r.mesh); r.mesh.geometry.dispose(); }
    if (g.player.rail === r) { g.player.rail = null; g.player.state = 'air'; }
  }
  firePortal(origin, aim, now) {
    const g = this.game, solid = (c) => !c.tags.projectile && !c.tags.body && !c.tags.trampoline && !c.tags.boostpad;
    const hit = P.raycast(origin, aim, 60, solid, 0.3);
    if (!hit) { impact(origin.clone().addScaledVector(aim, 2), 0xff5555, 'NO SURFACE', 0.5); play('block', origin, 0.4); return; }
    const tmp = { n: new THREE.Vector3(), depth: 0 };
    P.sphereContact(hit.col, hit.point, 0.4, tmp);
    const n = tmp.n.lengthSq() > 0.1 ? tmp.n.clone().normalize() : aim.clone().negate();
    g.portals = g.portals || [null, null];
    const k = g.portalNext = ((g.portalNext ?? 1) + 1) % 2, color = k === 0 ? 0x4dc3ff : 0xff9a3c;
    if (g.portals[k]) g.scene.remove(g.portals[k].mesh);
    const m = new THREE.Group();
    const ring = mesh(GEO.torus, color, { parent: m, emissive: 1, outline: false }); ring.scale.set(2.2, 3.2, 1.2);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, toneMapped: false }));
    fill.scale.set(1.05, 1.5, 1); m.add(fill);
    const pos = hit.point.clone().addScaledVector(aim, -0.3).addScaledVector(n, 0.06);
    m.position.copy(pos); m.lookAt(pos.clone().add(n)); g.scene.add(m);
    g.portals[k] = { pos, n, mesh: m };
    play('orb', pos, 0.8); impact(pos, color, k === 0 ? 'BLUE PORTAL' : 'ORANGE PORTAL', 0.6); this.hand.pulse(0.5, 50);
  }
  // ---- WAVEBOARD: launch it under your own feet
  fireWaveboard(pl, d, now, WV = WAVE, word = 'COWABUNGA!') {
    const flat = d.clone().setY(0); if (flat.lengthSq() < 0.01) this.game.camera.getWorldDirection(flat).setY(0); flat.normalize();
    if (pl.board && pl.surfing) pl.board.pop();
    const p = spawn(WV, pl.pos.clone(), flat.clone().multiplyScalar(WV.rideSpeed), pl.team, pl, now);
    const run = Math.hypot(pl.vel.x, pl.vel.z);
    pl.vel.x = flat.x * Math.max(run, WV.rideSpeed); pl.vel.z = flat.z * Math.max(run, WV.rideSpeed);
    if (pl.state === 'ground' || pl.state === 'slide') pl.pos.y += 0.5;
    pl.rail = null; pl.state = 'air'; pl.jumped = false; pl.stomping = false; pl.t.grounded = -99;
    p.deployAsBoard(pl, now); pl.state = 'ground'; pl.vel.copy(p.vel); pl.surfing = true; pl.board = p; pl.wasSurfing = false;
    impact(pl.pos.clone().addScaledVector(flat, 2), WV.color, word, 1); play('whoosh', pl.pos, 1); this.hand.pulse(0.8, 120);
    this.game.overdrive.register('surf');
  }
  // ---- YANKER: they come to you
  fireYanker(pl, origin, aim, now) {
    const f = aimTarget(pl, origin, aim, 42, 0.93), g = this.game;
    const c = f && f.feet().clone().setY(f.feet().y + (f.height || 1.6) * 0.55), to = c && c.clone().sub(origin), dist = c ? to.length() : 0;
    if (!f || f.isBoss || !f.vel || P.raycast(origin, to.divideScalar(dist), dist - 0.9, (k) => !k.tags.projectile && !k.tags.body, 0.3)) {
      impact(origin.clone().addScaledVector(aim, 4), WEAPONS.yanker.color, f && f.isBoss ? 'TOO FAT!' : 'MISS', 0.6); play('block', origin, 0.4); return;
    }
    g.yank = { f, until: now + 1.3 }; f.stunT = now + 0.5; f.windup = 0;
    f.hit({ damage: 2, base: 0, growth: 0, knockbackScale: 0, dir: aim.clone(), point: c, source: pl });
    impact(c, WEAPONS.yanker.color, 'C\'MERE!', 1.1); play('grab', c, 1); this.hand.pulse(1, 140); g.overdrive.register('grapple');
  }
  tickYank(now) {
    const g = this.game, y = g.yank, pl = g.player; this.yankLine.visible = !!y; if (!y) return;
    const f = y.f, a = pl.center(new THREE.Vector3()), b = f.feet().clone().setY(f.feet().y + 0.9), to = a.clone().sub(b), d = to.length();
    if (now > y.until || f.dead || f.active === false || f.arenaOut || f.health <= 0) { g.yank = null; return; }
    if (d < 2.3) {
      g.yank = null; f.vel.multiplyScalar(0.15); f.vel.y = 3;
      if (!(g.duel && g.duel.start(f, now))) { stun(f, 0.9, now); impact(b, 0xffe14d, 'GOTCHA!', 0.9); }
      return;
    }
    f.stunT = Math.max(f.stunT || 0, now + 0.15); f.vel.copy(to.multiplyScalar(Math.min(34, 16 + d) / d)); f.vel.y += 2.5; f.grounded = false;
    const o = this.muzzle.getWorldPosition(new THREE.Vector3()), p = this.yankLine.geometry.attributes.position; p.setXYZ(0, o.x, o.y, o.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true;
  }
  // ---- BRICKLAYER
  build(pl, d, now) {
    const g = this.game, solid = (c) => !c.tags.projectile && !c.tags.body; g.built = g.built || [];
    const color = [0xffb84d, 0xff8f6b, 0x7fd6ff, 0xb7f07a][g.built.length % 4], falling = pl.state === 'air' || pl.state === 'wall';
    const add = (cx, cy, cz, sx, sy, sz, word) => {
      const min = new THREE.Vector3(cx - sx / 2, cy - sy / 2, cz - sz / 2), max = new THREE.Vector3(cx + sx / 2, cy + sy / 2, cz + sz / 2);
      for (const f of fighters) if (f.feet && f !== pl) { const q = f.feet(); if (q.x > min.x - 0.4 && q.x < max.x + 0.4 && q.z > min.z - 0.4 && q.z < max.z + 0.4 && q.y + 1.8 > min.y && q.y < max.y) { impact(q.clone().setY(q.y + 2), 0xff5555, 'IN THE WAY', 0.6); return; } }
      const m = mesh(GEO.box, color, { parent: g.scene }); m.scale.set(sx, sy, sz); m.position.set(cx, cy, cz);
      g.built.push({ meshes: [m], col: P.addBox(min, max, { built: true }), until: now + 14, born: now });
      impact(new THREE.Vector3(cx, cy + sy / 2, cz), color, word, 0.8);
    };
    const flat = d.clone().setY(0).normalize();
    if (d.y < -0.5 && falling) { add(pl.pos.x, pl.pos.y - 0.35, pl.pos.z, 3, 0.35, 3, 'SAVED!'); pl.vel.y = Math.max(pl.vel.y, 0); }
    else if (d.y < -0.5) {
      const at = pl.pos.clone().addScaledVector(flat, 2.6), hit = P.raycast(at.clone().setY(at.y + 1.5), new THREE.Vector3(0, -1, 0), 4, solid, 0.2);
      if (!hit) { impact(at, 0xff5555, 'NO FLOOR', 0.6); return; }
      const holder = new THREE.Group(); g.scene.add(holder);
      const t = makeTrampoline(g.scene, holder, at.setY(hit.point.y - 0.2), color, { launchSpeed: 21 });
      g.built.push({ meshes: [holder], col: t.col, tramp: t, until: now + 14, born: now }); impact(at.clone().setY(at.y + 0.6), color, 'SPRING!', 0.8);
    } else if (d.y > 0.35) { const at = pl.pos.clone().addScaledVector(d, 7); add(at.x, at.y + 0.6, at.z, 3.4, 0.35, 3.4, 'STEP!'); }
    else {
      const hit = P.raycast(pl.center(new THREE.Vector3()), flat, 5, solid, 0.3), at = pl.pos.clone().addScaledVector(flat, hit ? Math.max(1.4, hit.dist - 0.5) : 4.5), alongX = Math.abs(flat.x) > Math.abs(flat.z);
      add(at.x, at.y + 1.65, at.z, alongX ? 0.4 : 4.6, 3.3, alongX ? 4.6 : 0.4, 'WALL!');
    }
    while (g.built.length > 8) this.unbuild(g.built.shift());
    play('grab', pl.pos, 0.9); this.hand.pulse(0.6, 50);
  }
  unbuild(b) {
    P.removeCollider(b.col); for (const m of b.meshes) this.game.scene.remove(m);
    if (b.tramp) { let i = trampolines.indexOf(b.tramp); if (i >= 0) trampolines.splice(i, 1); i = homingTargets.findIndex((h) => h.ref === b.tramp); if (i >= 0) homingTargets.splice(i, 1); }
  }
  /** Shared each frame (right-hand instance only): portal travel for you and for bullets, rail expiry. */
  tickWorldGadgets(now, projectiles) {
    const g = this.game; this.tickYank(now);
    if (g.built) for (let i = g.built.length - 1; i >= 0; i--) { const b = g.built[i], k = Math.min(1, (now - b.born) / 0.15), left = b.until - now;
      if (left <= 0) { this.unbuild(b); g.built.splice(i, 1); } else { const s = k * (left < 0.3 ? left / 0.3 : 1); if (b.tramp) b.meshes[0].visible = left > 2 || Math.sin(now * 25) > 0; else { b.base = b.base || b.meshes[0].scale.clone(); b.meshes[0].scale.copy(b.base).multiplyScalar(Math.max(0.05, s)); } } }
    if (g.madeRails) for (let i = g.madeRails.length - 1; i >= 0; i--) if (now > g.madeRails[i].until) this.removeRail(g.madeRails.splice(i, 1)[0].r);
    const P2 = g.portals; if (!P2 || !P2[0] || !P2[1]) return;
    const pl = g.player, c = pl.center(new THREE.Vector3());
    for (let k = 0; k < 2; k++) {
      const a = P2[k], b = P2[1 - k];
      if (now > (pl.portalT || 0) && c.distanceTo(a.pos) < 1.3) {
        const speed = Math.max(pl.vel.length(), 12);
        pl.pos.copy(b.pos).addScaledVector(b.n, 1.4); pl.pos.y -= (pl.height || 1.6) * 0.5;
        pl.vel.copy(b.n).multiplyScalar(speed); if (b.n.y > -0.5) pl.vel.y = Math.max(pl.vel.y, 3);
        pl.state = 'air'; pl.rail = null; pl.t.grounded = -99; pl.jumped = true; pl.portalT = now + 0.45;
        play('whoosh', b.pos, 1); impact(b.pos.clone().addScaledVector(b.n, 1), 0xffffff, 'PORTAL!', 0.8);
      }
      for (const p of projectiles) {
        if (p.state !== 'flying' || now < (p.portalT || 0) || p.pos.distanceTo(a.pos) > 1.1) continue;
        const sp = p.vel.length(); p.pos.copy(b.pos).addScaledVector(b.n, 0.8); p.vel.copy(b.n).multiplyScalar(sp); p.portalT = now + 0.4;
      }
    }
  }
  clearGadgets() {
    const g = this.game;
    for (const m of g.madeRails || []) this.removeRail(m.r); g.madeRails = [];
    for (const b of g.built || []) this.unbuild(b); g.built = []; g.yank = null;
    for (const q of g.portals || []) if (q) g.scene.remove(q.mesh); g.portals = [null, null]; g.portalNext = 1; if (g.gadgets) g.gadgets.clear();
  }

  fireClasher(pl, origin, aim, now) {
    const maxRange = 26, cone = THREE.MathUtils.degToRad(32);
    let target = null, targetPoint = null, best = Infinity;
    for (const f of fighters) {
      if (!f || f === pl || f.team === pl.team || f.dead || f.active === false || f.arenaOut || !f.feet) continue;
      const point = f.feet().clone().setY(f.feet().y + (f.height || 1.6) * 0.55);
      const to = point.clone().sub(origin), dist = to.length();
      if (dist < 4.5 || dist > maxRange) continue;
      const angle = aim.angleTo(to);
      if (angle > cone) continue;
      const blocked = P.raycast(origin, to.clone().divideScalar(dist), dist - 0.9,
        (c) => c.tags.body !== f && !c.tags.projectile, 0.35);
      if (blocked) continue;
      const score = angle / cone + dist / maxRange * 0.3;
      if (score < best) { best = score; target = f; targetPoint = point; }
    }
    if (!target) {
      spawn(CLASHER_BOLT, origin.clone(), aim.clone().multiplyScalar(CLASHER_BOLT.speed).addScaledVector(pl.vel, 0.35), pl.team, pl, now);
      impact(origin.clone().addScaledVector(aim, 3), WEAPONS.clasher.color, 'NO LOCK', 0.55);
      play('pew', origin, 0.6); this.hand.pulse(0.35, 45); return;
    }
    const bolt = spawn(CLASHER_BOLT, origin.clone(), aim.clone().multiplyScalar(CLASHER_BOLT.speed).addScaledVector(pl.vel, 0.25), pl.team, pl, now);
    bolt.command(targetPoint.clone(), target, 42, pl, now);
    const to = targetPoint.sub(pl.center(new THREE.Vector3()));
    const dist = to.length(); to.normalize();
    // Change only the toward-target component so the approach keeps its lateral momentum.
    const desired = Math.min(22, 9 + dist * 0.5);
    const towardSpeed = pl.vel.dot(to);
    if (towardSpeed < desired) pl.vel.addScaledVector(to, desired - towardSpeed);
    if (pl.state === 'ground' || pl.state === 'slide' || pl.state === 'wall') {
      pl.state = 'air'; pl.t.grounded = -99; pl.jumped = true;
    }
    impact(targetPoint, WEAPONS.clasher.color, 'CLOSING!', 0.8);
    play('whoosh', origin, 0.7); this.hand.pulse(0.8, 90);
  }

  // ---- grapple
  tickGrapple(h, dt, now) {
    const g = this.game, pl = g.player;
    if (h.trigger.pressed) this.shootHook();
    if (this.hook && !h.trigger.held) this.releaseHook();
    if (!this.hook) { this.rope.visible = false; return; }
    const from = this.muzzle.getWorldPosition(new THREE.Vector3());
    let to;
    if (this.hook.fighter) {
      const f = this.hook.fighter;
      if (!f || f.dead || f.active === false || f.arenaOut) { this.releaseHook(); return; }
      to = f.feet().clone().setY(f.feet().y + (f.height || 1.6) * 0.55);
      const c = pl.center(new THREE.Vector3()), rope = to.clone().sub(c), dist = rope.length();
      if (dist < 1.65) {
        if (g.duel && g.duel.start(f, now)) { this.releaseHook(); return; }   // both airborne: SKY DUEL
        rope.normalize();
        pl.vel.addScaledVector(rope, Math.max(0, 7 - pl.vel.dot(rope))).clampLength(0, 40);
        pl.vel.y = Math.max(pl.vel.y, 4.5);
        impact(to, 0x33e6ff, 'ZIP!', 0.7); play('grab', to, 0.8);
        this.releaseHook(); return;
      }
      rope.divideScalar(dist);
      pl.state = pl.state === 'ground' || pl.state === 'slide' ? 'air' : pl.state; pl.t.grounded = -99; pl.jumped = true;
      pl.vel.addScaledVector(rope, (38 + dist * 0.65) * dt);
      const along = pl.vel.dot(rope); if (along < 0) pl.vel.addScaledVector(rope, -along * Math.min(1, 7 * dt));
      pl.vel.clampLength(0, 38); pl.vel.y += 10 * dt;
      const pos = this.rope.geometry.attributes.position; pos.setXYZ(0, from.x, from.y, from.z); pos.setXYZ(1, to.x, to.y, to.z); pos.needsUpdate = true;
      this.rope.visible = true;
      return;
    }
    to = P.colliderCenter(this.hook.col, new THREE.Vector3()).add(this.hook.localOff);
    // reel in: accelerate toward the hook point, strongest when far, with a little swing kept
    const c = pl.center(new THREE.Vector3());
    const rope = to.clone().sub(c); const dist = rope.length();
    if (dist < 1.2) { this.releaseHook(); pl.vel.y = Math.max(pl.vel.y, 5); return; }
    rope.divideScalar(dist);
    pl.state = pl.state === 'ground' || pl.state === 'slide' ? 'air' : pl.state; pl.t.grounded = -99; pl.jumped = true;
    pl.vel.addScaledVector(rope, (34 + dist * 0.6) * dt);
    const along = pl.vel.dot(rope); if (along < 0) pl.vel.addScaledVector(rope, -along * Math.min(1, 6 * dt)); // don't drift away
    pl.vel.clampLength(0, 34);
    pl.vel.y += 22 * 0.55 * dt; // partly cancel gravity while hanging on
    const pos = this.rope.geometry.attributes.position; pos.setXYZ(0, from.x, from.y, from.z); pos.setXYZ(1, to.x, to.y, to.z); pos.needsUpdate = true;
    this.rope.visible = true;
    this.hand.pulse(0.15, 20);
  }

  shootHook() {
    const g = this.game, pl = g.player;
    const o = this.muzzle.getWorldPosition(new THREE.Vector3()), d = this.dir(new THREE.Vector3());
    // enemies first (generous cone), then world
    let bestF = null, bestA = THREE.MathUtils.degToRad(6);
    for (const f of fighters) {
      if (!f || f === pl || f.team === pl.team || f.dead || f.active === false || f.arenaOut) continue;
      const to = f.feet().clone().setY(f.feet().y + (f.height || 1.6) * 0.55).sub(o);
      const dist = to.length(); if (dist > 35 || dist < 0.1) continue;
      const a = d.angleTo(to); if (a < bestA) { bestA = a; bestF = f; }
    }
    if (bestF) { this.hook = { fighter: bestF }; play('grab', o, 0.8); return; }
    const hit = P.raycast(o, d, 45, (c) => !c.tags.projectile && !c.tags.body, 0.4);
    if (!hit) { impact(o.clone().addScaledVector(d, 3), 0x33e6ff, 'MISS', 0.4); return; }
    this.hook = { col: hit.col, localOff: hit.point.clone().sub(P.colliderCenter(hit.col, new THREE.Vector3())) };
    impact(hit.point, 0x33e6ff, null, 0.5); play('grab', hit.point, 1);
    this.hand.pulse(0.8, 60);
    this.game.overdrive.register('grapple');
  }
  releaseHook() { this.hook = null; this.rope.visible = false; }
}
