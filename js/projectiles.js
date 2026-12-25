// Projectiles are interactable objects: catch, hold, charge, redirect, reflect, ride.
// Custom kinematic sim (no physics engine): sphere sweeps in small substeps.
import * as THREE from '../vendor/three.module.min.js?v=12252342';
import * as P from './physics.js?v=12252342';
import { GEO, mesh, setColor } from './gfx.js?v=12252342';
import { homingTargets, bodies } from './world.js?v=12252342';
import { fighters } from './combat.js?v=12252342';
import { impact } from './fx.js?v=12252342';
import { play } from './sfx.js?v=12252342';

export const BOLT = {
  name: 'Burst Bolt', speed: 32, gravity: 0, radius: 0.07, lifetime: 2, maxBounces: 1, restitution: 0.9, mass: 'light',
  damage: 3, base: 2.5, growth: 5, knockbackScale: 0, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.2, catchBonus: 0, maxHold: 4, color: 0xffbf1a, trail: 0.12,
};
export const ORB = {
  name: 'Heavy Orb', speed: 10, gravity: 0, radius: 0.6, lifetime: Infinity, maxBounces: Infinity, restitution: 0.9, mass: 'heavy',
  damage: 9, base: 6, growth: 11, canCatch: true, canReflect: true, canCharge: true, canRide: true, homable: true,
  cooldown: 0.3, catchBonus: 0.6, maxHold: 4, chargeRate: 0.6, maxCharge: 1, rideSpeed: 11, rideMax: Infinity, steer: 1.6,
  color: 0xff33bf, trail: 0.35,
};
// pickup-gun ammo
export const PELLET = {
  name: 'Pellet', speed: 48, gravity: 0, radius: 0.06, lifetime: 0.45, maxBounces: 0, restitution: 0.5, mass: 'light',
  damage: 2.2, base: 2.2, growth: 2.2, knockbackScale: 0, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.2, catchBonus: 0, maxHold: 4, color: 0xff8a1a, trail: 0.06,
};
export const CLASHER_BOLT = {
  name: 'Clasher Bolt', speed: 30, gravity: 0, radius: 0.1, lifetime: 2.1, maxBounces: 1, restitution: 0.72, mass: 'light',
  damage: 4, base: 3, growth: 5, knockbackScale: 0, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.2, catchBonus: 0.05, maxHold: 4, color: 0x55dcff, trail: 0.25,
};
export const SNIPE = {
  name: 'Sniper Round', speed: 110, gravity: 0, radius: 0.05, lifetime: 1.6, maxBounces: 3, restitution: 1, mass: 'light',
  damage: 16, base: 7, growth: 11, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.2, catchBonus: 0.1, maxHold: 4, color: 0x7dff4d, trail: 0.2,
};
export const ROCKET = {
  name: 'Rocket', speed: 24, gravity: 0, radius: 0.16, lifetime: 4, maxBounces: 0, restitution: 0, mass: 'medium',
  damage: 11, base: 9, growth: 12, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: true,
  cooldown: 0.3, catchBonus: 0.2, maxHold: 4, color: 0xff3b2e, trail: 0.3, explode: 3.6,
};

// STINGER: full-auto needle. Tiny damage each, but it shreds and stacks combo hits fast.
export const STING = {
  name: 'Stinger Needle', speed: 75, gravity: 0, radius: 0.05, lifetime: 0.7, maxBounces: 0, restitution: 0, mass: 'light',
  damage: 1.6, base: 1.2, growth: 1.6, knockbackScale: 0, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.1, catchBonus: 0, maxHold: 4, color: 0xffe94d, trail: 0.08,
};
// SWARM: a mini-missile that loosely homes on whoever you aimed nearest to. Small pop, small push.
export const SWARM = {
  name: 'Swarm Missile', speed: 26, gravity: 0, radius: 0.1, lifetime: 2.6, maxBounces: 0, restitution: 0, mass: 'medium',
  damage: 4, base: 4, growth: 5, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.3, catchBonus: 0.1, maxHold: 4, color: 0xff6bd5, trail: 0.22, explode: 1.6,
};

// AR-10PIN: straight, fast, honest bullets.
export const RIFLE = {
  name: 'Rifle Round', speed: 95, gravity: 0, radius: 0.05, lifetime: 1.1, maxBounces: 2, restitution: 0.95, mass: 'light',
  damage: 2.7, base: 1.6, growth: 2, knockbackScale: 0, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.1, catchBonus: 0, maxHold: 4, color: 0xffd86b, trail: 0.12,
};
// BAZOOKA: slow, fat, drops a little, removes a room.
export const SHELL = {
  name: 'Bazooka Shell', speed: 23, gravity: 5, radius: 0.27, lifetime: 5, maxBounces: 0, restitution: 0, mass: 'heavy', nose: true, shape: 'rocket',
  damage: 18, base: 14, growth: 14, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: true,
  cooldown: 0.3, catchBonus: 0.3, maxHold: 4, color: 0x8fae3f, trail: 0.4, explode: 7, selfKick: 25,
};
// RODEO: a rocket with you sat on it. Steer it, then jump off before it finds something.
export const RODEO = {
  name: 'Rodeo Rocket', speed: 30, gravity: 0, radius: 0.36, lifetime: 3, maxBounces: 0, restitution: 0, mass: 'heavy', fly: true, nose: true, shape: 'rocket', rodeo: true,
  damage: 16, base: 13, growth: 12, canCatch: true, canReflect: true, canCharge: false, canRide: true, homable: false,
  cooldown: 0.2, catchBonus: 0.12, maxHold: 4, rideSpeed: 29, rideMax: 7, steer: 3.2, color: 0xee1068, trail: 0.5, explode: 6, selfKick: 17,
};

// Rockets: splash knockback on everyone in range, INCLUDING the shooter (rocket jump), who takes no damage.
// BOUNCER: super-bouncy ball that SPEEDS UP and hits harder every time it ricochets (8 bounces)
export const BOUNCE = {
  name: 'Bouncer Ball', speed: 24, gravity: 7, radius: 0.12, lifetime: 6, maxBounces: 8, restitution: 1.12, maxSpeed: 64, bounceGain: 0.35, mass: 'light',
  damage: 3, base: 3, growth: 6, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.2, catchBonus: 0.05, maxHold: 4, color: 0x4dff9a, trail: 0.2,
};
// SPINDRIVE: a fast, rideable spin-shot. Its short life and modest hit keep the reward in routing, not raw damage.
export const SPINDRIVE = {
  name: 'Spin Drive', speed: 27, gravity: 2, radius: 0.19, lifetime: 2.8, maxBounces: 2, restitution: 0.92, mass: 'medium',
  damage: 4.5, base: 5, growth: 6, canCatch: true, canReflect: true, canCharge: false, canRide: true, homable: false,
  cooldown: 0.2, catchBonus: 0.12, maxHold: 4, rideSpeed: 21, rideMax: 2.8, steer: 2.3,
  color: 0x42f5d1, trail: 0.42,
};
// WAVEBOARD: a hoverboard shaped like a bullet (or the other way round). You fire it and you're already on it.
// Look up to climb, down to dive, stick to steer; it ploughs through people. 6 s a board.
export const WAVE = {
  name: 'Waveboard', speed: 26, gravity: 0, radius: 0.42, lifetime: 4, maxBounces: 6, restitution: 0.95, mass: 'medium', fly: true, squash: 0.28, pierce: true,
  damage: 7, base: 9, growth: 8, canCatch: true, canReflect: true, canCharge: false, canRide: true, homable: false,
  cooldown: 0.2, catchBonus: 0.12, maxHold: 4, rideSpeed: 24, rideMax: 6, steer: 3, color: 0x3fd0ff, trail: 0.5,
};
// BOOMERANG: spinning disc that curves out, flies back to you (refunding itself) and slices everything both ways
export const BOOMER = {
  name: 'Boomerang', speed: 30, gravity: 0, radius: 0.24, lifetime: 4, maxBounces: 2, restitution: 0.8, mass: 'medium', boomerang: true, pierce: true, squash: 0.25,
  damage: 7, base: 6, growth: 9, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.3, catchBonus: 0.2, maxHold: 4, color: 0xffd23a, trail: 0.25,
};
// VORTEX: a slow dark orb that collapses into a black hole for 2.6 s, dragging fighters, props and bullets in,
// then bursts outward
export const VORTEX = {
  name: 'Vortex', speed: 15, gravity: 0, radius: 0.32, lifetime: 1.1, maxBounces: 0, restitution: 0, mass: 'heavy', vortex: true,
  damage: 10, base: 12, growth: 12, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: true,
  cooldown: 0.3, catchBonus: 0.3, maxHold: 4, color: 0xa04dff, trail: 0.4,
};

// BOMB: lobbed, bounces around on a 2.2 s fuse (or blows on contact with an enemy). Huge blast that tears
// tower blocks apart. Throw it at your own feet to BOMB JUMP.
export const BOMB = {
  name: 'Bomb', speed: 18, gravity: 18, radius: 0.22, lifetime: 2.2, maxBounces: Infinity, restitution: 0.45, mass: 'heavy', fuse: true,
  damage: 13, base: 11, growth: 12, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: true,
  cooldown: 0.4, catchBonus: 0.2, maxHold: 4, color: 0x2a2236, trail: 0.15, explode: 4.8, selfKick: 27,
};
// FLAMER: full-auto short-range fire cone. Fat, slow-ish blobs that pierce and fade fast: a close-up shredder.
export const FLAME = {
  name: 'Flame', speed: 20, gravity: -3, radius: 0.2, lifetime: 0.38, maxBounces: 0, restitution: 0, mass: 'light', pierce: true,
  damage: 1.3, base: 0.8, growth: 1.2, knockbackScale: 0, canCatch: false, canReflect: false, canCharge: false, canRide: false, homable: false,
  cooldown: 0.1, catchBonus: 0, maxHold: 4, color: 0xff6a1a, trail: 0.1,
};
// SLUGGER: one fat point-blank slug. Dies after ~12 m but hits like a truck: the reward for getting in their face.
export const SLUG = {
  name: 'Slug', speed: 55, gravity: 0, radius: 0.13, lifetime: 0.22, maxBounces: 0, restitution: 0, mass: 'heavy',
  damage: 18, base: 13, growth: 14, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.2, catchBonus: 0.1, maxHold: 4, color: 0xd9d9ff, trail: 0.15,
};
// MAGNUM: six-shooter. Hefty, accurate, one ricochet.
export const MAG = {
  name: 'Magnum Round', speed: 80, gravity: 0, radius: 0.06, lifetime: 1.2, maxBounces: 1, restitution: 1, mass: 'light',
  damage: 9, base: 5, growth: 8, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.2, catchBonus: 0.05, maxHold: 4, color: 0xff4dd2, trail: 0.15,
};
// SAWBLADE: a flat spinning saw that pings off walls 6 times and slices through everyone it passes.
export const SAW = {
  name: 'Sawblade', speed: 26, gravity: 0, radius: 0.22, lifetime: 3.5, maxBounces: 6, restitution: 1, mass: 'medium', pierce: true, squash: 0.2,
  damage: 5, base: 4, growth: 6, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.3, catchBonus: 0.15, maxHold: 4, color: 0xc8d2dc, trail: 0.2,
};
// ---- BANANAS UPDATE
// MOLOTOV: a bottle. It breaks on whatever it touches and sets the floor on fire. Catch it before it lands.
export const MOLOTOV = {
  name: 'Molotov', speed: 17, gravity: 17, radius: 0.15, lifetime: 5, maxBounces: 0, restitution: 0, mass: 'medium', burst: 'fire', shape: 'bottle', tumble: 11,
  damage: 4, base: 3, growth: 3, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: true,
  cooldown: 0.3, catchBonus: 0.1, maxHold: 6, color: 0x7dd35a, trail: 0.2,
};
// BOWLER: a 16-pound ball. Hugs the floor, ploughs through everyone, flattens pins. Yes, you can stand on it.
export const BOWL = {
  name: 'Bowling Ball', speed: 25, gravity: 24, radius: 0.34, lifetime: 5, maxBounces: Infinity, restitution: 0.82, mass: 'heavy', pierce: true, plow: true, shape: 'ball', tumble: 14,
  damage: 9, base: 14, growth: 10, canCatch: true, canReflect: true, canCharge: false, canRide: true, homable: false,
  cooldown: 0.3, catchBonus: 0.2, maxHold: 6, rideSpeed: 19, rideMax: 5, steer: 2.4, color: 0x5b2bd6, trail: 0.4,
};
// FREEZER: snow spray. Four quick hits and they're an ice block; punch the block.
export const FROST = {
  name: 'Frost', speed: 34, gravity: 2, radius: 0.12, lifetime: 0.6, maxBounces: 0, restitution: 0, mass: 'light', status: 'chill',
  damage: 0.8, base: 0.4, growth: 0.4, knockbackScale: 0, canCatch: false, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.1, catchBonus: 0, maxHold: 4, color: 0xa8efff, trail: 0.1,
};
// DISCO: throw it, it hangs in the air and lasers anyone who isn't on your team for 6 seconds.
export const DISCO = {
  name: 'Disco Ball', speed: 20, gravity: 12, radius: 0.24, lifetime: 1.1, maxBounces: 0, restitution: 0, mass: 'medium', burst: 'disco', shape: 'disco', tumble: 6,
  damage: 3, base: 3, growth: 2, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: true,
  cooldown: 0.3, catchBonus: 0.1, maxHold: 6, color: 0xdfe6ff, trail: 0.3,
};
// SHRINKER: they get small. Half the weight (they fly), half the damage.
export const TINY = {
  name: 'Shrink Ray', speed: 42, gravity: 0, radius: 0.14, lifetime: 1.6, maxBounces: 3, restitution: 1, mass: 'light', status: 'shrink',
  damage: 2, base: 1, growth: 1, knockbackScale: 0.2, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.2, catchBonus: 0, maxHold: 4, color: 0xc58bff, trail: 0.3,
};
// BEEHIVE: exactly what it says. The hive pops, six bees pick six people.
export const HIVE = {
  name: 'Beehive', speed: 19, gravity: 13, radius: 0.24, lifetime: 1.6, maxBounces: 0, restitution: 0, mass: 'medium', burst: 'bees', shape: 'hive', tumble: 5,
  damage: 3, base: 3, growth: 2, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: true,
  cooldown: 0.3, catchBonus: 0.1, maxHold: 6, color: 0xf0a020, trail: 0.2,
};
export const BEE = {
  name: 'Bee', speed: 15, gravity: 0, radius: 0.09, lifetime: 5, maxBounces: 4, restitution: 0.9, mass: 'light',
  damage: 2.6, base: 1, growth: 1, knockbackScale: 0.15, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: false,
  cooldown: 0.1, catchBonus: 0, maxHold: 4, color: 0xffd21f, trail: 0.12,
};
// SPORE BALL: what the PUFFBALL zombies lob at you. Throw it back.
export const SPORE = {
  name: 'Spore Ball', speed: 14, gravity: 13, radius: 0.24, lifetime: 5, maxBounces: 0, restitution: 0, mass: 'medium', burst: 'spore',
  damage: 6, base: 5, growth: 4, canCatch: true, canReflect: true, canCharge: false, canRide: false, homable: true,
  cooldown: 0.3, catchBonus: 0.1, maxHold: 6, color: 0xb6ff4d, trail: 0.3,
};
const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
export const SHAPES = {   // projectiles that aren't just a ball. All about 1 unit across, like the ball
  bottle: lathe([[0, -0.75], [0.4, -0.75], [0.42, -0.1], [0.36, 0.1], [0.14, 0.4], [0.13, 0.85], [0.19, 0.87], [0.19, 0.98], [0, 1]], 12),
  ball: new THREE.SphereGeometry(0.5, 22, 16), disco: new THREE.IcosahedronGeometry(0.5, 2),
  hive: lathe([[0, -0.55], [0.26, -0.5], [0.3, -0.34], [0.44, -0.3], [0.46, -0.06], [0.52, 0], [0.48, 0.22], [0.36, 0.26], [0.32, 0.42], [0.12, 0.5], [0, 0.55]], 14),
  rocket: lathe([[0, -0.9], [0.22, -0.9], [0.3, -0.7], [0.5, -0.95], [0.5, -0.6], [0.32, -0.4], [0.36, 0], [0.34, 0.4], [0.2, 0.75], [0, 0.95]], 12),
  pin: lathe([[0, -0.5], [0.09, -0.5], [0.15, -0.3], [0.155, -0.16], [0.12, 0.06], [0.065, 0.2], [0.062, 0.27], [0.085, 0.37], [0.075, 0.45], [0.04, 0.49], [0, 0.5]], 16),
};
// world hooks (destructible blocks listen here): explode(center, radius, projectile), hitBlock(block, damage, projectile)
export const hooks = { explode: [], hitBlock: null, hitFighter: null, bounce: null, burst: null, noise: null, plow: null, shield: null };

/** Explode Early keeps native blast sizes; other rounds scale by heft, damage, charge, and ricochets. */
export function earlyDetonationRadius(p) {
  const cfg = p.cfg;
  if (Number.isFinite(cfg.explode) && cfg.explode > 0) return cfg.explode;
  const mass = cfg.mass === 'heavy' ? 1.35 : cfg.mass === 'medium' ? 1.15 : 1;
  const damage = Math.max(0, Number(cfg.damage) || 0);
  const bounce = Math.min(6, Math.max(0, p.bounces || 0));
  const charge = Math.max(0, p.charge || 0);
  return Math.min(3.6, Math.max(1.6, (1.65 + damage * 0.08 + bounce * 0.12 + charge * 0.3) * mass));
}

export function explode(p, R = p.cfg.explode || 3.2) {
  const c = p.pos;
  for (const fn of hooks.explode) fn(c, R, p);
  for (const f of fighters) {
    if (f.isCore && f.team === p.team) continue;   // can't blow up your own spawn
    const fc = _v.copy(f.feet()).setY(f.feet().y + f.height * 0.5);
    const d = fc.distanceTo(c); if (d > R) continue;
    const k = 1 - d / R, dir = fc.clone().sub(c); if (dir.lengthSq() < 1e-4) dir.set(0, 1, 0); dir.normalize();
    if (f === p.owner) { const kick = p.cfg.selfKick || 18, kk = p.cfg.selfKick ? Math.max(k, 0.55) : k; f.knockback(dir.multiplyScalar(kick * kk).add(_v2.set(0, 6 * kk, 0)), 0); continue; }
    f.hit({ damage: p.cfg.damage * (0.4 + 0.6 * k) * p.damageMul, base: p.cfg.base * (0.5 + 0.5 * k) + 4, growth: p.cfg.growth * k, dir, point: c.clone(), source: p.owner, trajectoryAction: p.trajectoryAction, time: p.now });
  }
  for (const b of bodies) {
    if (b.anchor || b.heldBy) continue;
    const d = b.pos.distanceTo(c); if (d > R) continue;
    b.vel.addScaledVector(b.pos.clone().sub(c).normalize(), 14 * (1 - d / R) / Math.max(1, b.mass / 5));
  }
  impact(c, 0xff6a1a, 'BOOM!', 1.4);
  play('pop', c, 1);
}

export const pushback = (cfg) => (cfg.mass === 'heavy' ? 5 : cfg.mass === 'medium' ? 2 : 0);
const impactMass = (cfg) => (cfg.mass === 'heavy' ? 1.5 : 0.05);

export const active = [];
const pool = [];
let scene;

const TRAIL_N = 10;
const _noseUp = new THREE.Vector3(0, 1, 0);
class Projectile {
  constructor() {
    this.pos = new THREE.Vector3(); this.prev = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.mesh = mesh(GEO.lowSphere, 0xffffff, { emissive: 0.4 });
    this.mesh.visible = false; scene.add(this.mesh);
    // trail: a fading line strip (cheap)
    const geo = new THREE.BufferGeometry();
    this.trailPts = new Float32Array(TRAIL_N * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.trailPts, 3));
    this.trail = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
    this.trail.frustumCulled = false; this.trail.visible = false; scene.add(this.trail);
    this.deck = null;
    this.homing = { kind: 'projectile', ref: this, range: 30, bounceUp: 11, arriveRadius: 1, dead: true,
      point: (o) => o.copy(this.pos).setY(this.pos.y + this.radius) };
  }

  get radius() { return this.cfg.radius * (1 + this.charge * 0.5); }
  get canInteract() { return this.now - this.lastInteract >= this.cfg.cooldown; }
  get ridden() { return !!this.rider && this.now - this.riderSeen < 0.15; }
  get damageMul() { return (1 + this.charge) * this.bonus; }
  /** How hard this thing hits stuff: speed x heft x ricochets x charge. ~10 = a pea, 60+ = moves platforms. */
  get power() { return this.vel.length() * (this.cfg.mass === 'heavy' ? 2.2 : this.cfg.mass === 'medium' ? 1.3 : 0.6) * (1 + this.bounces * 0.35) * this.damageMul * (this.thrown ? 1.4 : 1); }
  /** "Epic" shots get the slow-mo + OOMPH treatment: thrown/swatted back, or long-flying, or a ricochet chain, and fast. */
  get epic() { return this.vel.length() > 12 && (this.thrown || this.air > 1.3 || this.bounces >= 2 || this.charge > 0.3); }

  launch(cfg, pos, vel, team, owner, now) {
    this.trajUses = 0;
    this.cfg = cfg; this.now = now;
    this.pos.copy(pos); this.prev.copy(pos); this.vel.copy(vel);
    { const g = SHAPES[cfg.shape] || GEO.lowSphere; if (this.mesh.geometry !== g) { this.mesh.geometry = g; for (const c of this.mesh.children) c.geometry = g; } this.mesh.rotation.set(0, 0, 0); this.bee = false; this.pins = 0; }
    this.origin = (this.origin || new THREE.Vector3()).copy(pos);
    this.team = team; this.owner = owner; this.shooter = owner;
    this.age = 0; this.charge = 0; this.rideTime = 0; this.holdTime = 0; this.bounces = 0; this.bonus = 1; this.thrown = false; this.air = 0; this.slowDone = false; this.banks = 0; this.paid = 0; this.trick = 1; this.lock = null;
    this.rider = null; this.holder = null; this.lastInteract = -99; this.state = 'flying'; this.tagHand = null; this.guide = null; this.orbit = null; this.mine = null; this.vortex = null; this.onReturn = null; this.lastHit = null; this.lastHitT = -9; this.seek = null; this.cpuSeen = null; this.cpuPlan = null; this.trajectoryAction = null;
    if (this.ring) this.ring.visible = false;
    this.mesh.visible = true; this.trail.visible = true;
    for (let i = 0; i < TRAIL_N; i++) this.trailPts.set([pos.x, pos.y, pos.z], i * 3);
    this.trail.material.color.set(cfg.color);
    if (cfg.canRide) {
      this.deck = P.addCyl(pos.x, pos.z, this.radius, pos.y - this.radius, pos.y + this.radius, {});
      this.deck.tags.projectile = this; this.deck.tags.rideable = this;
    }
    if (cfg.homable) { this.homing.dead = false; homingTargets.push(this.homing); this.homing.col = this.deck; }
    this.visuals();
  }

  visuals() {
    const r = this.radius;
    this.mesh.scale.setScalar(r * 2);
    if (this.cfg.squash) this.mesh.scale.y = r * 2 * this.cfg.squash;
    if (this.ring) this.ring.visible = false;
    this.mesh.position.copy(this.pos);
    setColor(this.mesh, this.cfg.color, 0.35 + this.charge * 0.4);
    this.homing.arriveRadius = r + 0.3;
    if (this.deck) this.syncDeck();
  }

  syncDeck() {
    const r = this.radius, d = this.deck;
    const nx = this.pos.x, nz = this.pos.z, ny0 = this.pos.y - r, ny1 = this.pos.y + r;
    d.c.x = nx; d.c.z = nz; d.y0 = ny0; d.y1 = ny1; d.r = r;
    d.vel.copy(this.state === 'flying' ? this.vel : _zero);
    d.active = this.state === 'flying';
  }

  tick(dt, now) {
    this.now = now;
    if (this.state !== 'flying') return;
    this.age += dt; this.air += dt;
    const ridden = this.ridden;
    if (ridden) { this.rideTime += dt; if (this.cfg.rodeo) this.age = 0; }
    if ((!ridden && this.age > this.cfg.lifetime) || this.rideTime > (this.cfg.rideMax || 99)) { this.pop(); return; }
    if (this.pos.lengthSq() > 400 * 400) { this.despawn(); return; }
    if (this.vortex) { this.tickVortex(dt, now); return; }
    if (this.cfg.boomerang && !this.tagHand && !this.orbit && !this.mine && !this.guide) this.tickBoomerang(dt);
    if (this.orbit) { if (this.tickOrbit(dt, now)) return; }
    else if (this.mine) { this.tickMine(dt, now); return; }
    if (this.tagHand) { // hovering, waiting for orders: never expires, bobs gently
      this.age = 0; this.vel.set(0, (this.hoverY + Math.sin(now * 3) * 0.05 - this.pos.y) * 5, 0);
      this.pos.addScaledVector(this.vel, dt); this.mesh.position.copy(this.pos); if (this.deck) this.syncDeck();
      return;
    }
    if (this.lock) {   // came off a wall with a clear line to somebody: go and get them
      const f = this.lock; if (ridden || f.health <= 0 || f.active === false || f.arenaOut || f.dead) this.lock = null;
      else { this.age = 0; this.vel.copy(_v.copy(f.feet()).setY(f.feet().y + (f.height || 1.8) * 0.55).sub(this.pos).normalize().multiplyScalar(Math.max(55, this.vel.length()))); }
    }
    if (this.guide) this.steer(dt); // only cleaned up once it's way off in space
    else if (!ridden && !this.lock && !this.seek && !this.cfg.fuse && this.age > 0.06) this.assist(dt);
    if (this.orbit) { this.prev.copy(this.pos); this.pos.addScaledVector(this.vel, dt); this.mesh.position.copy(this.pos); if (this.checkFighters()) return; if (this.deck) this.syncDeck(); this.trailTick(); return; }
    if (this.seek) this.tickSeek(dt);
    else if (!ridden) { if (!this.lock) this.vel.y -= this.cfg.gravity * dt; }
    else if (!this.cfg.fly) this.vel.y += (0 - this.vel.y) * Math.min(1, 10 * dt);
    this.prev.copy(this.pos);
    const dist = this.vel.length() * dt;
    const steps = Math.max(1, Math.ceil(dist / Math.max(0.05, this.radius * 0.8)));
    const sdt = dt / steps;
    for (let i = 0; i < steps && this.state === 'flying'; i++) {
      this.pos.addScaledVector(this.vel, sdt);
      if (this.checkFighters()) return;
      this.checkWorld();
    }
    if (this.state !== 'flying') return;
    this.mesh.position.copy(this.pos);
    if (this.cfg.nose && this.vel.lengthSq() > 1) this.mesh.quaternion.setFromUnitVectors(_noseUp, _v.copy(this.vel).normalize());
    if (this.cfg.tumble) { const v = Math.hypot(this.vel.x, this.vel.z); this.mesh.rotation.set(this.mesh.rotation.x - this.cfg.tumble * dt * Math.min(2, v / 14 + 0.2), Math.atan2(-this.vel.x, -this.vel.z), 0, 'YXZ'); }
    if (this.deck) this.syncDeck();
    if (this.cfg.fly && ridden && !this.seek && this.rider.surfing && this.rider.board === this) {   // glue the rider on while it climbs and dives
      const r = this.rider; this.riderSeen = now;
      r.pos.set(this.pos.x, this.pos.y + this.radius + 0.02, this.pos.z); r.vel.copy(this.vel);
    }
    this.trailTick();
  }

  trailTick() {
    this.trailPts.copyWithin(3, 0, (TRAIL_N - 1) * 3);
    this.trailPts[0] = this.pos.x; this.trailPts[1] = this.pos.y; this.trailPts[2] = this.pos.z;
    this.trail.geometry.attributes.position.needsUpdate = true;
  }

  checkFighters() {
    if (hooks.shield && hooks.shield(this)) return true;
    for (const f of fighters) {
      if (f.team === this.team) continue; // never hits its own team (shooter, rider)
      if (P.capsulePointDist(f.feet(), f.radius, f.height, this.pos) < this.radius) {
        if (this.cfg.vortex) { this.startVortex(); return true; }
        if (this.cfg.burst) { hooks.burst(this, f); this.despawn(); return true; }
        if (this.cfg.explode) { explode(this); this.despawn(); return true; }
        if (this.cfg.pierce && this.lastHit === f && this.now - this.lastHitT < 0.6) continue;
        const ridden = this.ridden;
        if (hooks.hitFighter) hooks.hitFighter(this, f);
        const gain = this.cfg.bounceGain ? 1 + this.bounces * this.cfg.bounceGain : 1;
        f.hit({ damage: this.cfg.damage * this.damageMul * gain * (ridden ? 1.5 : 1), base: (this.cfg.base * (1 + this.charge * 0.5) + 4) * Math.sqrt(gain),
          growth: this.cfg.growth, knockbackScale: this.cfg.knockbackScale, dir: this.vel.clone().normalize(), point: this.pos.clone(), source: this.owner, trajectoryAction: this.trajectoryAction, time: this.now });
        if (ridden) this.rider.vel.y += 9; // surf-ram pops you up
        if (this.cfg.pierce) { this.lastHit = f; this.lastHitT = this.now; continue; }
        this.despawn();
        return true;
      }
    }
    return false;
  }

  checkWorld() {
    const hit = P.overlapSphere(this.pos, this.radius, (c) => c !== this.deck && !c.tags.projectile);
    if (!hit) return;
    if (this.cfg.vortex) { this.startVortex(); return; }
    if (this.cfg.burst) { hooks.burst(this, null); this.despawn(); return; }
    if (this.cfg.rodeo && this.ridden && hit.n.y > 0.6) { this.pos.addScaledVector(hit.n, hit.depth + 0.01); if (this.vel.y < 2) this.vel.y = 2; return; }   // skims the floor, only walls and people set it off
    if (this.cfg.explode && !this.cfg.fuse) { explode(this); this.despawn(); return; }
    const col = hit.col, n = _n.copy(hit.n);
    if (col.tags.block && hooks.hitBlock && !this.cfg.fuse) hooks.hitBlock(col.tags.block, this.cfg.damage * (this.damageMul || 1), this);
    const body = col.tags.body;
    if (body && !body.anchor && this.cfg.plow) {   // bowling ball vs anything loose: the ball wins
      if (this.now > (body.plowT || 0)) { body.plowT = this.now + 0.4; body.vel.addScaledVector(this.vel, 0.55 + Math.random() * 0.3).add(_v.set((Math.random() - 0.5) * 6, 4 + Math.random() * 5, (Math.random() - 0.5) * 6)); if (hooks.plow) hooks.plow(this, body); }
      return;
    }
    if (body && !body.anchor) body.vel.addScaledVector(this.vel, impactMass(this.cfg) / body.mass * 3);
    const tr = col.tags.trampoline;
    if (tr || (col.tags.mirror && this.bounces < 14 && !this.cfg.explode) || this.bounces < (this.owner && this.owner.isPlayer && this.cfg.maxBounces < 3 ? 3 : this.cfg.maxBounces)) {   // your bullets always get three walls
      this.pos.addScaledVector(n, hit.depth + 0.01);
      if (hooks.bounce) hooks.bounce(this, col, n);
      if (this.cfg.plow && !tr && n.y > 0.7) { const vn = this.vel.dot(n); if (vn < 0) this.vel.addScaledVector(n, vn < -5 ? -vn * 1.35 : -vn); if (vn < -5) play('thunk', this.pos, 0.5); return; }   // it rolls, it doesn't skip
      if (this.vel.dot(n) < 0) this.vel.reflect(n).multiplyScalar(tr ? 1.3 : this.owner && this.owner.isPlayer && !this.cfg.fuse ? Math.max(0.92, this.cfg.restitution) : this.cfg.restitution);
      if (col.tags.mirror) { this.vel.multiplyScalar(1.12).clampLength(0, 90); this.age = Math.max(0, this.age - 0.35); }   // mirrors: nothing lost, a bit gained
      if (this.cfg.maxSpeed) this.vel.clampLength(0, this.cfg.maxSpeed);
      if (this.cfg.bounceGain) setColor(this.mesh, this.cfg.color, Math.min(1, 0.35 + this.bounces * 0.1));
      this.bounces++;
      if (tr) tr.squash = 0;
      impact(this.pos, this.cfg.color, null, 0.4);
      return;
    }
    this.pop();
  }

  // ---- interactions
  catchBy(hand, now) {
    this.tagHand = null; this.guide = null;
    this.state = 'held'; this.holder = hand; this.holdTime = 0; this.lastInteract = now; this.rider = null;
    if (this.deck) this.deck.active = false;
    this.homing.dead = true;
  }
  heldTick(point, dt) {
    this.holdTime += dt;
    if (this.cfg.canCharge) this.charge = Math.min(this.cfg.maxCharge, this.charge + this.cfg.chargeRate * dt);
    this.prev.copy(this.pos); this.pos.copy(point);
    this.mesh.position.copy(this.pos); this.mesh.scale.setScalar(this.radius * 2);
  }
  release(vel, team, owner, now) {
    this.state = 'flying'; this.holder = null;
    this.homing.dead = !this.cfg.homable;
    this.redirect(vel, team, owner, now, false);
  }
  redirect(vel, team, owner, now, addCharge = true) {
    this.vel.copy(vel); this.team = team; this.owner = owner; this.age = 0; this.bounces = 0; this.lastInteract = now; this.thrown = true; this.slowDone = false;
    this.tagHand = null; this.guide = null;
    if (addCharge) this.charge = Math.min((this.cfg.maxCharge || 0) + 0.5, this.charge + 0.25);
    this.visuals();
  }
  deployAsBoard(player, now) {
    const vh = new THREE.Vector3(player.vel.x, 0, player.vel.z);
    let dir;
    if (vh.length() > 1) dir = vh.clone().normalize();
    else { dir = new THREE.Vector3(); player.headObj.getWorldDirection(dir); dir.y = 0; dir.normalize(); }
    const spd = Math.max(this.cfg.rideSpeed, vh.length());
    this.state = 'flying'; this.holder = null; this.homing.dead = false;
    this.redirect(dir.multiplyScalar(spd), player.team, player, now, false);
    if (player.state === 'ground' || player.state === 'slide') {
      // on the floor: pop the board out under you and lift you onto it instead of burying it in the ground
      this.pos.copy(player.pos).setY(player.pos.y + this.radius + 0.03);
      player.pos.y = this.pos.y + this.radius + 0.02;
    } else this.pos.copy(player.pos).setY(player.pos.y - this.radius - 0.02);
    this.prev.copy(this.pos);
    if (player.vel.y < 0) player.vel.y = 0;
    this.visuals();
    this.markRidden(player);
  }
  tag(hand, player, now) {
    this.orbit = null; this.mine = null;
    this.tagHand = hand; this.guide = null; this.team = player.team; this.owner = player; this.lastInteract = now; this.now = now;
    this.vel.set(0, 0, 0); this.hoverY = this.pos.y; this.age = 0;
    setColor(this.mesh, this.cfg.color, 1.0);
  }
  command(target, fighter, speed, player, now) {
    this.orbit = null; this.mine = null;
    this.tagHand = null; this.team = player.team; this.owner = player; this.age = 0; this.bounces = 0; this.lastInteract = now; this.now = now;
    this.guide = { point: target.clone(), fighter, speed: Math.max(speed, this.cfg.speed * 1.5), t: 0 };
    this.vel.copy(target).sub(this.pos).normalize().multiplyScalar(this.guide.speed);
    this.visuals();
  }
  steer(dt) {
    const g = this.guide; g.t += dt;
    if (g.fighter) g.point.copy(g.fighter.feet()).setY(g.fighter.feet().y + g.fighter.height * 0.55);
    const to = _v.copy(g.point).sub(this.pos);
    const d = to.length();
    if ((!g.fighter && d < 0.6) || g.t > 6) { this.guide = null; return; } // arrived at a spot: carry on straight
    const want = to.divideScalar(d).multiplyScalar(g.speed);
    this.vel.lerp(want, Math.min(1, (g.turn || (g.fighter ? 8 : 12)) * dt));
  }
  // ---- extra command modes (bullet menu) -------------------------------------------------
  /** ORBIT: circle the player as a shield, hitting anyone who touches it; when time's up, release(p) is called. */
  startOrbit(player, now, secs, release) {
    this.tagHand = null; this.guide = null; this.mine = null;
    this.team = player.team; this.owner = player; this.lastInteract = now;
    this.now = now; this.orbit = { player, until: now + secs, ang: Math.random() * Math.PI * 2, release };
  }
  tickOrbit(dt, now) {
    const o = this.orbit; this.age = 0;
    if (now >= o.until) { this.orbit = null; o.release(this); return false; }
    o.ang += dt * 4.2;
    const c = o.player.center(_v).add(_v2.set(Math.cos(o.ang) * 1.5, Math.sin(o.ang * 2) * 0.25, Math.sin(o.ang) * 1.5));
    this.vel.copy(c).sub(this.pos).multiplyScalar(Math.min(1 / Math.max(dt, 1e-3), 14));
    return false; // carry on into the movement/fighter checks in tick()
  }
  /** MINE: park here; when an enemy comes within range, launch at them. */
  startMine(player, now) {
    this.tagHand = null; this.guide = null; this.orbit = null;
    this.team = player.team; this.owner = player; this.lastInteract = now;
    this.mine = { y: this.pos.y, until: now + 40, armAt: now + 0.6 };
  }
  tickMine(dt, now) {
    const m = this.mine; this.age = 0;
    if (now > m.until) { this.mine = null; this.pop(); return; }
    this.vel.set(0, 0, 0); this.pos.y = m.y + Math.sin(now * 5) * 0.06; this.mesh.position.copy(this.pos);
    setColor(this.mesh, (now * 3) % 1 < 0.5 ? this.cfg.color : 0xffffff, 0.9);
    if (this.deck) this.syncDeck();
    if (now < m.armAt) return;
    for (const f of fighters) {
      if (f.team === this.team) continue;
      const fc = _v.copy(f.feet()).setY(f.feet().y + f.height * 0.55);
      if (fc.distanceTo(this.pos) < 5) {
        this.mine = null; this.visuals();
        this.guide = { point: fc.clone(), fighter: f, speed: Math.max(26, this.cfg.speed * 1.5), t: 0 };
        this.vel.copy(fc).sub(this.pos).normalize().multiplyScalar(this.guide.speed);
        impact(this.pos, this.cfg.color, 'TRIGGERED!', 0.6); play('homing', this.pos, 0.8);
        return;
      }
    }
  }
  /** RIDE for any bullet: swap in a rideable copy of its config and give it a deck. */
  makeRideable() {
    if (this.cfg.canRide) return;
    let rc = RIDE_CFG.get(this.cfg);
    if (!rc) { rc = { ...this.cfg, canRide: true, radius: Math.max(0.45, this.cfg.radius), rideSpeed: 13, rideMax: 10, steer: 1.8, lifetime: 12, gravity: 0, maxBounces: Infinity, restitution: 0.9 }; RIDE_CFG.set(this.cfg, rc); }
    this.cfg = rc;
    this.deck = P.addCyl(this.pos.x, this.pos.z, this.radius, this.pos.y - this.radius, this.pos.y + this.radius, {});
    this.deck.tags.projectile = this; this.deck.tags.rideable = this;
    this.visuals();
  }
  // ---- BOOMERANG: after a moment it turns around and flies back to whoever threw it
  tickBoomerang(dt) {
    const o = this.owner; if (!o || !o.center) return;
    this.mesh.rotation.y += dt * 25;
    if (this.age < 0.42) return;
    const home = o.center(_v), to = _v2.copy(home).sub(this.pos), d = to.length();
    if (d < 0.9) { if (this.onReturn) this.onReturn(this); impact(this.pos, this.cfg.color, 'CATCH', 0.4); play('catch', this.pos, 0.5); this.despawn(); return; }
    const spd = Math.max(this.cfg.speed, this.vel.length());
    this.vel.lerp(to.divideScalar(d).multiplyScalar(spd), Math.min(1, 3.2 * dt));
    this.age = Math.min(this.age, this.cfg.lifetime - 0.5); // never expires on the way home (unless stuck for ages)
  }
  // ---- VORTEX: black hole
  startVortex() {
    if (this.vortex) return;
    this.vortex = { until: this.now + 2.6 }; this.guide = null; this.vel.set(0, 0, 0);
    if (!this.ring) {
      this.ring = mesh(GEO.ring, 0xd08aff, { emissive: 1, outline: false }); scene.add(this.ring);
    }
    this.ring.visible = true;
    setColor(this.mesh, 0x14001f, 0);
    impact(this.pos, this.cfg.color, 'VORTEX!', 1); play('orb', this.pos, 1);
  }
  tickVortex(dt, now) {
    const R = 13, c = this.pos, k = Math.min(1, (this.vortex.until - now) / 0.3);
    this.age = 0;
    this.mesh.scale.setScalar(1.6 + Math.sin(now * 20) * 0.1);
    this.ring.position.copy(c); this.ring.scale.setScalar(3.2 + Math.sin(now * 7) * 0.3); this.ring.rotation.set(Math.PI / 2 + Math.sin(now) * 0.4, now * 3, 0);
    for (const f of fighters) {
      if (f.team === this.team) continue;
      const fc = _v.copy(f.feet()).setY(f.feet().y + f.height * 0.5), to = _v2.copy(c).sub(fc), d = to.length();
      if (d > R || d < 0.3) continue;
      f.knockback(to.normalize().multiplyScalar((30 + 30 * (1 - d / R)) * dt), 0.05);
    }
    for (const b of bodies) {
      if (b.anchor || b.heldBy) continue;
      const to = _v2.copy(c).sub(b.pos), d = to.length(); if (d > R || d < 0.5) continue;
      b.vel.addScaledVector(to.normalize(), 40 * dt); b.vel.multiplyScalar(1 - 1.5 * dt);
    }
    for (const p of active) {
      if (p === this || p.state !== 'flying' || p.tagHand || p.holder || p.vortex) continue;
      const to = _v2.copy(c).sub(p.pos), d = to.length(); if (d > R || d < 0.4) continue;
      p.vel.addScaledVector(to.normalize(), 35 * dt);
    }
    if (now >= this.vortex.until) {           // collapse -> burst
      explode(this, 5.5); this.despawn();
    }
    void k;
  }

  /** Every bullet gets a small aim assist toward an enemy it's already nearly lined up with.
   *  The narrow cone and low turn rate help close near-misses without steering shots for the player. */
  assist(dt) {
    const sp = this.vel.length(); if (sp < 4) return;
    let best = null, bestA = ASSIST_ANG;
    for (const f of fighters) {
      if (f.team === this.team || f === this.owner || f.dead) continue;
      const c = _v3.copy(f.feet()); c.y += (f.height || 1.6) * 0.55;
      const to = c.sub(this.pos), d = to.length();
      if (d > 45 || d < 0.25) continue;
      const a = this.vel.angleTo(to); if (a < bestA) { bestA = a; best = f; }
    }
    if (!best) return;
    const want = _v3.copy(best.feet()); want.y += (best.height || 1.6) * 0.55;
    want.sub(this.pos).setLength(sp);
    this.vel.lerp(want, Math.min(1, (ASSIST_RATE * dt) / Math.max(bestA, 1e-3))).setLength(sp);
  }

  /** SURF STRIKE: while you ride it, homing (B / Q) sends the board (and you) screaming at the target. */
  seekTarget(t, now) {
    this.seek = t; this.seekEnd = now + 2.6; this.seekSpeed = Math.max(28, this.vel.length() * 1.35);
    this.rideTime = Math.max(0, this.rideTime - 2);   // a free couple of seconds of board life
  }
  tickSeek(dt) {
    const s = this.seek, pt = s.point(_v3), ridden = this.ridden;
    const aimY = ridden && s.kind !== 'trampoline' ? pt.y - 0.9 : pt.y;   // put the RIDER's body into them
    const to = _v4.set(pt.x - this.pos.x, aimY - this.pos.y, pt.z - this.pos.z), d = to.length();
    if (s.dead || this.now > this.seekEnd || d < 0.9) { this.seek = null; if (this.vel.y < 0) this.vel.y *= 0.3; return; }
    to.multiplyScalar(this.seekSpeed / d);
    if (ridden) to.y = Math.max(-14, Math.min(16, to.y));   // don't dive faster than you can fall with it
    this.vel.lerp(to, Math.min(1, 7 * dt));
    // keep the rider glued on for the strike; they keep the board's speed when it ends (momentum!)
    const r = this.rider;
    if (r && r.surfing && r.board === this) {
      this.riderSeen = this.now;
      r.pos.set(this.pos.x, this.pos.y + this.radius + 0.02, this.pos.z).addScaledVector(this.vel, dt);
      r.vel.copy(this.vel);
    }
  }

  detonate(now = this.now) { this.now = now; if (this.cfg.burst) hooks.burst(this, null); explode(this, earlyDetonationRadius(this)); this.despawn(); }

  markRidden(player) { this.rider = player; this.riderSeen = this.now; this.team = player.team; this.owner = player; }
  onRidden(player, wish, dt) {
    if (this.rider !== player) this.markRidden(player);
    this.riderSeen = this.now;
    if (this.seek) return;   // surf-homing: the board flies itself
    const vh = _v.set(this.vel.x, 0, this.vel.z);
    const spd = Math.max(vh.length(), this.cfg.rideSpeed);
    let dir = vh.lengthSq() > 0.01 ? vh.normalize() : player.headObj.getWorldDirection(_v2).setY(0).normalize();
    if (wish.lengthSq() > 0.01) {
      const target = _v2.copy(wish).normalize();
      const ang = dir.angleTo(target), step = this.cfg.steer * dt;
      if (ang > 1e-4) dir.lerp(target, Math.min(1, step / ang)).normalize();
    }
    if (this.cfg.fly) {
      const look = player.headObj.getWorldDirection(_v3).y, want = Math.abs(look) < 0.12 ? 0 : Math.max(-0.8, Math.min(0.7, look)) * this.cfg.rideSpeed;
      this.vel.y += (want - this.vel.y) * Math.min(1, 3.5 * dt);
    }
    this.vel.set(dir.x * spd, this.vel.y, dir.z * spd);
  }
  pop() {
    if (this.state === 'inactive') return;
    if (this.cfg.vortex && !this.vortex) { this.startVortex(); return; }
    if (this.cfg.burst) { hooks.burst(this, null); this.despawn(); return; }
    if (this.cfg.explode) { explode(this); this.despawn(); return; }
    play('pop', this.pos, this.cfg.mass === 'heavy' ? 1 : 0.3);
    impact(this.pos, this.cfg.color, this.cfg.mass === 'heavy' ? 'POP!' : null, this.cfg.mass === 'heavy' ? 1 : 0.4);
    this.despawn();
  }
  despawn() {
    if (this.state === 'inactive') return;
    if (this.holder) this.holder.projectileGone(this);
    this.state = 'inactive'; this.holder = null; this.rider = null; this.tagHand = null; this.guide = null; this.orbit = null; this.mine = null;
    this.mesh.visible = false; this.trail.visible = false;
    if (this.deck) { P.removeCollider(this.deck); this.deck = null; }
    if (this.ring) this.ring.visible = false;
    this.vortex = null;
    this.homing.dead = true;
    const hi = homingTargets.indexOf(this.homing); if (hi >= 0) homingTargets.splice(hi, 1);
    const i = active.indexOf(this); if (i >= 0) active.splice(i, 1);
    pool.push(this);
  }
}
const RIDE_CFG = new Map();
const ASSIST_ANG = THREE.MathUtils.degToRad(10), ASSIST_RATE = 1.2;
const _n = new THREE.Vector3(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _zero = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();

export function initProjectiles(sc) { scene = sc; for (let i = 0; i < 20; i++) pool.push(new Projectile()); }

export function spawn(cfg, pos, vel, team, owner, now) {
  if (active.length >= 48) active[0].despawn();
  const p = pool.pop() || new Projectile();
  active.push(p);
  p.launch(cfg, pos, vel, team, owner, now);
  return p;
}

export function updateProjectiles(dt, now) {
  for (let i = active.length - 1; i >= 0; i--) { const p = active[i]; if (p) p.tick(dt, now); }
}
