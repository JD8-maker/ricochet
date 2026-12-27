// Practice dummy: takes real hits and knockback, can be rung out, can shoot at you (with a flash telegraph).
import * as THREE from '../vendor/three.module.min.js?v=12270555';
import * as P from './physics.js?v=12270555';
import { GEO, mesh, setColor, textSprite, setSpriteText } from './gfx.js?v=12270555';
import { GRAVITY, ENV, homingTargets, trampolineLaunch } from './world.js?v=12270555';
import { makeHittable, ringOut } from './combat.js?v=12270555';
import { spawn, BOLT, ORB, PELLET, SNIPE, ROCKET, BOUNCE, SPINDRIVE, BOOMER, BOMB, CLASHER_BOLT, STING, SWARM, FLAME, SLUG, MAG, SAW, MOLOTOV, BOWL, FROST, DISCO, TINY, HIVE, RIFLE, SHELL, active as projectiles } from './projectiles.js?v=12270555';
import { GUN_VORTEX } from './weapons.js?v=12270555';
import { impact } from './fx.js?v=12270555';
import { play } from './sfx.js?v=12270555';
import { CAST } from './story-data.js?v=12270555';
import { nearestRail, railPoint, pads } from './world.js?v=12270555';
import { CHARS, buildFigure, animateFigure } from './characters.js?v=12270555';

export const MODES = ['Idle', 'Bolts', 'Orbs', 'Mixed', 'CPU'];
const CPU = 4;
// CPU brain levels (lobby option CPU LEVEL). EASY is the old sparring partner.
export const CPU_LEVELS = {
  easy:   { name: 'EASY',   spd: 6.5, air: 5,  fire: 2.4, wind: 0.28, cool: 0.9,  dmg: 1,    reach: 1.9, lead: 0,    dodge: 0,    swat: 0,    lunge: 0,   strafe: 0,   stun: 1,    rockets: false },
  hard:   { name: 'HARD',   spd: 8.6, air: 8,  fire: 1.25, wind: 0.17, cool: 0.55, dmg: 1.25, reach: 2.2, lead: 0.85, dodge: 0.55, swat: 0.3,  lunge: 0.9, strafe: 0.8, stun: 0.75, rockets: false },
  brutal: { name: 'BRUTAL', spd: 10,  air: 11, fire: 0.75, wind: 0.11, cool: 0.38, dmg: 1.5,  reach: 2.5, lead: 1,    dodge: 0.9,  swat: 0.65, lunge: 1.6, strafe: 1,   stun: 0.55, rockets: true },
};
export const CPU_ORDER = ['easy', 'hard', 'brutal'];
export const CPU_GUN_PROJECTILES = Object.freeze({
  blaster: BOLT, shotgun: PELLET, sniper: SNIPE, rocket: ROCKET,
  grapple: BOLT, bouncer: BOUNCE, spindrive: SPINDRIVE, boomerang: BOOMER, vortex: GUN_VORTEX, bomb: BOMB,
  clasher: CLASHER_BOLT, stinger: STING, swarm: SWARM, railmaker: SNIPE, portal: BOLT, flamer: FLAME, slugger: SLUG, magnum: MAG, sawblade: SAW, waveboard: SPINDRIVE, yanker: BOLT, bricklayer: BOLT,
  molotov: MOLOTOV, bowler: BOWL, stormer: 'zap', freezer: FROST, disco: DISCO, shrinker: TINY, beehive: HIVE, airhorn: 'honk', spray: BOLT, grower: BOLT, web: BOLT, rifle: RIFLE, bazooka: SHELL, rodeo: ROCKET, yoyo: BOOMER, vendor: BOWL, plunger: BOLT, ballreturn: BOWL, blower: 'honk',
});
export function chooseCpuProjectilePlan(p, level, roll = Math.random()) {
  const cfg = p.cfg;
  const threat = cfg.mass === 'heavy' || cfg.explode > 0 || cfg.vortex || cfg.fuse || (p.vel && p.vel.length() > 30);
  const reflectChance = cfg.canReflect === false ? 0 : level.swat * (threat ? 0.65 : 1);
  const dodgeChance = Math.min(1 - reflectChance, level.dodge * (1 - reflectChance) * (threat ? 1.15 : 1));
  if (roll < reflectChance) return 'reflect';
  if (roll < reflectChance + dodgeChance) return 'dodge';
  return 'none';
}
let cpuLevel = 'hard';
try { cpuLevel = localStorage.getItem('ricochet.cpuLevel') || 'hard'; } catch (e) {}
if (!CPU_LEVELS[cpuLevel]) cpuLevel = 'hard';
export function getCpuLevel() { return cpuLevel; }
export function setCpuLevel(l) { if (CPU_LEVELS[l]) cpuLevel = l; try { localStorage.setItem('ricochet.cpuLevel', cpuLevel); } catch (e) {} }
const _v = new THREE.Vector3(), _down = new THREE.Vector3(0, -1, 0);
const solid = (col) => !col.tags.projectile;

const _g = new THREE.Vector3(), _rp = new THREE.Vector3();
/** Damage multiplier for the two TURTLE VS BEAN specials. fwd = the way they face. */
export function specialGuard(special, h, fwd, dashing) {
  if (special === 'bean' && dashing && !h.melee) return 0;
  if (special === 'shell' && h.dir && h.dir.x * fwd.x + h.dir.z * fwd.z > 0.35 * Math.hypot(h.dir.x, h.dir.z)) return 0.35;
  return 1;
}

const _uc = new THREE.Vector3(), _ub = new THREE.Vector3(), HEALTH_MODES = new Set(['shootout', 'free', 'brawl', 'team', 'royale', 'sudden', 'sword', 'storm', 'laststand', 'hill', 'zombies', 'ladder', 'lava', 'onebullet']);
export class Dummy {
  constructor(scene, spawnPos, target) {
    this.spawn = spawnPos.clone(); this.target = target;
    this.root = new THREE.Group(); this.root.position.copy(spawnPos); scene.add(this.root);
    this.vis = new THREE.Group(); this.root.add(this.vis);
    this.body = mesh(GEO.capsule, 0xff7333, { parent: this.vis }); this.body.scale.set(0.7, 0.6, 0.7); this.body.position.y = 0.9;
    for (const x of [-0.12, 0.12]) {
      const e = mesh(GEO.lowSphere, 0xffffff, { parent: this.vis }); e.scale.setScalar(0.14); e.position.set(x, 1.5, -0.3);
      const pu = mesh(GEO.lowSphere, 0x111111, { parent: e, outline: false }); pu.scale.setScalar(0.5); pu.position.set(0, 0, -0.4);
    }
    this.label = textSprite('0%', '#ffffff', 0.25); this.label.position.y = 2.3; this.root.add(this.label);
    this.vel = new THREE.Vector3(); this.mode = 0; this.nextFire = 0; this.shot = 0; this.lastLabel = ''; this.gunMode = 'off'; this.mapGun = null; this.gunTarget = null;
    this.team = 1; this.damage = 0; this.maxHealth = 100; this.health = this.maxHealth; this.ringOuts = 0; this.radius = 0.35; this.height = 1.8; this.weight = 1;
    makeHittable(this);
    const self = this;
    homingTargets.push({ kind: 'opponent', ref: this, range: 30, bounceUp: 10, arriveRadius: 0.6, owner: this, persist: true, get dead() { return self.active === false; },
      point: (o) => o.copy(this.root.position).setY(this.root.position.y + 1) });
  }
  feet() { return this.root.position; }
  get pos() { return this.root.position; }
  center(o) { return o.copy(this.root.position).setY(this.root.position.y + 0.9); }
  knockback(dv, stun = 0) { if (this.mode === CPU && this.char) stun *= CPU_LEVELS[cpuLevel].stun; this.vel.add(dv); this.stunT = Math.max(this.stunT || 0, (this.clock || 0) + stun); }
  setGunMode(mode) { this.gunMode = ['map', 'all', 'off'].includes(mode) ? mode : 'off'; this.mapGun = mode === 'map' && this.char?.special === 'shell' ? 'magnum' : null; this.gunTarget = null; this.nextFire = 0; }
  /** TURTLE's shell and BEAN's bullet-dash work for CPUs too. */
  guard(h) { return this.char ? specialGuard(this.char.special, h, _g.set(-Math.sin(this.root.rotation.y), 0, -Math.cos(this.root.rotation.y)), (this.clock || 0) < (this.lungeT || -9) - 1) : 1; }
  canShoot() { return this.gunMode === 'all' || (this.gunMode === 'map' && !!this.mapGun); }
  cycleMode(character = null) {
    this.mode = (this.mode + 1) % MODES.length; this.nextFire = 0;
    if (this.mode === CPU) this.becomeCPU(character); else this.becomeDummy();
  }
  setMode(m, character = null) { this.mode = (m + MODES.length - 1) % MODES.length; this.cycleMode(character); }

  // CPU opponent: a real fighter with a random character's body, jumps, speed and weight
  becomeCPU(character = null) {
    const pool = CHARS.filter((c) => c.id !== (this.target.char && this.target.char.id));
    const cached = this.figCache && Object.keys(this.figCache).filter((id) => pool.some((c) => c.id === id));
    this.char = character || (cached && cached.length && Math.random() < 0.75 ? CHARS.find((c) => c.id === cached[Math.floor(Math.random() * cached.length)]) : pool[Math.floor(Math.random() * pool.length)]);
    const rv = !character && CAST[this.target.char?.id]?.rival;      // your rival turns up a lot. funny, that
    if (rv && Math.random() < 0.4 && pool.some((c) => c.id === rv)) this.char = CHARS.find((c) => c.id === rv);
    if (!this.char || !this.char.id) this.char = pool[Math.floor(Math.random() * pool.length)] || CHARS[0];
    if (this.fig) this.root.remove(this.fig);
    this.figCache = this.figCache || {};                    // reuse built figures: rebuilding 30 of them at match start hitched
    this.fig = this.figCache[this.char.id] || (this.figCache[this.char.id] = buildFigure(this.char));
    this.fig.scale.setScalar(1.05); this.root.add(this.fig);
    this.vis.visible = false;
    this.gotUp = null; this.weight = this.char.weight; this.jumpsLeft = this.char.jumps; this.nextPunch = 0; this.windup = 0;
    this.lastGround = this.spawn.clone(); this.edgeT = 0; this.edgeAhead = false; this.voidBelow = false;
    if (!globalThis.RICOCHET?.modes?.isArena) impact(this.root.position.clone().setY(this.root.position.y + 2), 0xff5fa8, 'CPU: ' + this.char.name, 1.2);
  }
  /** Lobby pre-warm: build one random fighter figure ahead of time (off-screen, nothing shown). */
  prewarm() { const c = CHARS[Math.floor(Math.random() * CHARS.length)]; this.figCache = this.figCache || {}; if (!this.figCache[c.id]) this.figCache[c.id] = buildFigure(c); }
  becomeDummy() {
    if (this.fig) { this.root.remove(this.fig); this.fig = null; }
    this.vis.visible = true; this.weight = 1; this.char = null;
  }

  floorAt(pos, dir, d) { return !!P.raycast(pos.clone().addScaledVector(dir, d).setY(pos.y + 1), _down, 4, solid, 0.4); }
  jump(dir) {
    this.vel.y = 9.5 * Math.sqrt(this.char.grav * ENV.grav);
    if (dir) { this.vel.x = dir.x * 7 * this.char.speed; this.vel.z = dir.z * 7 * this.char.speed; }
    this.jumpsLeft--; play('jump', this.root.position, 0.5);
  }

  think(dt, now) {
    const pos = this.root.position, ch = this.char, L = CPU_LEVELS[cpuLevel];
    const shooterMode = globalThis.RICOCHET?.modes?.mode === 'shootout';
    const itemOk = now > (this.itemBanT || 0);
    const huntingHeal = itemOk && this.health < 58 && this.healTarget && this.healTarget.obj.visible;
    const huntingGun = itemOk && this.gunMode === 'map' && !this.mapGun && this.gunTarget && this.gunTarget.obj.visible;
    // RING SCAVENGING: hurt and there's loose rings (spills, bank vaults) nearby? go hoover them up
    if (now > (this.ringLookT || 0)) {
      this.ringLookT = now + 0.5;
      const R = globalThis.RICOCHET?.rings;
      this.ringGoal = itemOk && !huntingHeal && this.health < 62 && R && R.nearestLoose ? R.nearestLoose(pos, 14) : null;
    }
    const huntingRings = !!this.ringGoal && !huntingGun;
    const huntingItem = huntingHeal || huntingGun || huntingRings;
    const tp = huntingHeal ? this.healTarget.obj.position : huntingGun ? this.gunTarget.obj.position : huntingRings ? this.ringGoal : this.target.pos;
    if (now < (this.stunT || 0)) return;                      // tumbling from a hit: no control
    const to = _v.set(tp.x - pos.x, 0, tp.z - pos.z); const flat = to.length();
    // ANTI-AFK: barely moved for 2.5 s while not in punch range -> give up on this goal for a while
    // (drop the item, ignore this target, wander along the edge) instead of standing there like a lamp
    if (!this.progAt || now > this.progAt + 2.5) {               // real progress check: where were we 2.5 s ago?
      const moved = this.progPos ? pos.distanceTo(this.progPos) : 99, near = pos.distanceTo(tp) < 3.5;
      this.progPos = (this.progPos || new THREE.Vector3()).copy(pos); this.progAt = now;
      if (moved < 2 && !near) {
        this.stuckCount = now - (this.lastStuckAt || -99) < 12 ? (this.stuckCount || 0) + 1 : 1; this.lastStuckAt = now;
        this.wanderUntil = now + 2.5 + this.stuckCount; this.wanderDir = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
        if (huntingItem) this.itemBanT = now + 10; else { this.ignoreTarget = this.target; this.ignoreT = now + 8 + this.stuckCount * 4; }
        if (this.grounded) this.jump(this.wanderDir);
      }
    }
    if (now < (this.wanderUntil || 0) && this.grounded) {
      const ahead = pos.clone().addScaledVector(this.wanderDir, 1.6).setY(pos.y + 0.6);
      // after a couple of failed tries, walking off a ledge is ALLOWED (that's how you leave a roof / upper floor)
      if ((this.stuckCount || 0) < 2 && !P.raycast(ahead, _down, 5, solid, 0.4)) this.wanderDir.set(-this.wanderDir.z, 0, this.wanderDir.x);
      if (Math.hypot(this.vel.x, this.vel.z) < 1 && Math.random() < dt * 2) this.wanderDir.set(-this.wanderDir.z, 0, this.wanderDir.x);   // bumped a wall
      const sp = CPU_LEVELS[cpuLevel].spd * ch.speed;
      this.vel.x += (this.wanderDir.x * sp - this.vel.x) * Math.min(1, 10 * dt); this.vel.z += (this.wanderDir.z * sp - this.vel.z) * Math.min(1, 10 * dt);
      return;
    }
    const dir = flat > 1e-3 ? to.clone().divideScalar(flat) : new THREE.Vector3(0, 0, -1);
    // where we actually want to go: straight at you up close, circle-strafing at range (harder to hit, harder to run from)
    const mdir = dir.clone();
    if (L.strafe && !this.siegeTeam && flat > 5 && flat < 20) {
      if (now > (this.strafeFlip || 0)) { this.strafeSide = Math.random() < 0.5 ? -1 : 1; this.strafeFlip = now + 1.2 + Math.random() * 1.8; }
      mdir.multiplyScalar(0.55).addScaledVector(new THREE.Vector3(-dir.z, 0, dir.x), (this.strafeSide || 1) * L.strafe).normalize();
    }
    // probes (throttled): floor ahead? anything below us? is the player hanging over the void (edge-guard time)?
    if (now > this.edgeT) {
      this.edgeT = now + 0.12;
      const ahead = pos.clone().addScaledVector(mdir, 1.6).setY(pos.y + 0.6);
      this.edgeAhead = !P.raycast(ahead, _down, 5, solid, 0.4);
      if (this.edgeAhead && mdir !== dir) { mdir.copy(dir); this.strafeSide = -(this.strafeSide || 1); }
      this.voidBelow = !this.grounded && !P.raycast(pos.clone().setY(pos.y + 0.2), _down, 40, solid, 0.8);
      this.targetOff = L.lead > 0 && !P.raycast(this.target.pos.clone().setY(this.target.pos.y + 0.3), _down, 30, solid, 0.6);
    }
    if (L.dodge || L.swat) this.react(now, L);
    // JUGGLE: we just launched them -> chase up after them for an air follow-up (keeps combos going both ways)
    if (this.juggleUntil && now < this.juggleUntil && !huntingItem && tp.y > pos.y + 1 && flat < 7 && (this.grounded || this.jumpsLeft > 0) && this.vel.y < 4) {
      this.juggleUntil = 0; this.jump(dir); this.vel.y = Math.max(this.vel.y, 9 + Math.min(6, tp.y - pos.y)); this.nextPunch = Math.min(this.nextPunch, now + 0.15);
    }
    if (this.grounded) {
      this.jumpsLeft = ch.jumps; this.lastGround.copy(pos);
      const usingClasher = shooterMode && this.mapGun === 'clasher';
      let want = shooterMode && !huntingItem ? (flat > (usingClasher ? 2.8 : 4.2) ? 1 : 0) : flat > 1.3 ? 1 : 0;
      if (this.targetOff && flat < 9) want = 0;                // you're off the edge: hold the ledge and shoot you down
      if (want && this.edgeAhead) {
        // gap ahead: jump it if the player is across and reachable, else hold the edge
        if (flat < 14 && tp.y > pos.y - 3 && !this.targetOff) this.jump(dir); else want = 0;
      } else if (tp.y > pos.y + 2.5 && flat < 6 && Math.random() < dt * (2 + L.lunge * 2)) this.jump(dir);  // chase upward
      // LUNGE: a burst dash straight into punch range
      if (L.lunge && want && !this.edgeAhead && flat > 2.6 && flat < 7.5 && now > (this.lungeT || 0) && Math.random() < dt * L.lunge * 1.5) {
        this.lungeT = now + 1.4;
        this.vel.x = dir.x * 17 * ch.speed; this.vel.z = dir.z * 17 * ch.speed; this.vel.y = 3.5;
        play('whoosh', pos, 0.5);
        if (!this.windup) { this.windup = now + L.wind + 0.12; this.attackKick = !this.attackKick; }
        return;
      }
      // UNSTICK: trying to move but going nowhere (wall, lip, prop) for a second -> hop and swap strafe side
      if (want && Math.hypot(this.vel.x, this.vel.z) < 1.2) { this.stuckT = (this.stuckT || 0) + dt; } else this.stuckT = 0;
      if (this.stuckT > 0.9) { this.stuckT = 0; this.strafeSide = -(this.strafeSide || 1); this.jump(new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(this.strafeSide).add(dir).normalize()); return; }
      // GRIND: far away and there's a rail going your way? take the rail, it's twice as fast as legs
      if (L.lunge && want && !huntingItem && flat > 20 && now > (this.railLook || 0)) {
        this.railLook = now + 0.7;
        const nr = nearestRail(pos, 5);
        if (nr) {
          const d0 = railPoint(nr.rail, 0, _rp).distanceToSquared(tp), d1 = railPoint(nr.rail, nr.rail.len, _rp).distanceToSquared(tp), sgn = d1 < d0 ? 1 : -1;
          const togo = sgn > 0 ? nr.rail.len - nr.s : nr.s;
          if (togo > 12 && Math.min(d0, d1) < flat * flat * 0.7) { this.ride = { rail: nr.rail, s: nr.s, dir: sgn, v: Math.max(16, Math.hypot(this.vel.x, this.vel.z)) }; play('grab', pos, 0.6); return; }
        }
        // or a boost pad pointing at you
        for (const p of pads) if (p.pos.distanceToSquared(pos) < 100 && p.dir.dot(dir) > 0.6) { const q = _rp.copy(p.pos).sub(pos).setY(0); if (q.lengthSq() > 1) { q.normalize(); this.vel.x = q.x * 12; this.vel.z = q.z * 12; } break; }
      }
      // GAP CLOSER: far away on a big map -> a long boost dash so CPUs keep up with a fast player
      if (L.lunge && want && !huntingItem && !this.edgeAhead && flat > 22 && now > (this.boostT || 0) && this.floorAt(pos, dir, 7) && this.floorAt(pos, dir, 14)) {
        this.boostT = now + 3.2 - L.lunge;
        this.vel.x = dir.x * (20 + L.lunge * 6); this.vel.z = dir.z * (20 + L.lunge * 6); this.vel.y = Math.max(this.vel.y, 4);
        play('whoosh', pos, 0.6);
        return;
      }
      const sp = L.spd * ch.speed;
      this.vel.x += (mdir.x * sp * want - this.vel.x) * Math.min(1, 10 * dt);
      this.vel.z += (mdir.z * sp * want - this.vel.z) * Math.min(1, 10 * dt);
    } else {
      // recovery: falling over nothing -> burn jumps heading back to the last floor we stood on
      if (this.voidBelow && this.vel.y < 0) {
        const back = this.lastGround.clone().sub(pos).setY(0);
        if (back.lengthSq() > 0.01) back.normalize();
        if (this.jumpsLeft > 0) this.jump(back);
        else { this.vel.x += back.x * (8 + L.air * 0.5) * dt; this.vel.z += back.z * (8 + L.air * 0.5) * dt; }
      } else if (!this.lungeT || now > this.lungeT - 1.1) {
        this.vel.x += dir.x * L.air * ch.speed * dt; this.vel.z += dir.z * L.air * ch.speed * dt;
        if (tp.y > pos.y + 1.5 && this.vel.y < 1 && this.jumpsLeft > 0 && flat < 8) this.jump(null);
      }
      if (['float', 'hover', 'fly', 'treasure', 'climb'].includes(ch.special)) this.vel.y = Math.max(this.vel.y, -3);
    }
    // Melee is skipped while routing to a pickup so the CPU does not punch the gun marker.
    if (!huntingItem && (!shooterMode || this.mapGun === 'clasher' || !this.canShoot() || flat < Math.max(3.2, L.reach + 0.8))) {
      const d3 = pos.distanceTo(tp), sword = ch.special === 'sword', reach = L.reach + (sword ? 0.65 : 0);
      if (!this.windup && d3 < reach && now > this.nextPunch) { this.windup = now + L.wind; this.attackStarted = now; this.attackKick = !this.attackKick; }
      if (this.windup && now >= this.windup) {
        this.windup = 0; this.nextPunch = now + L.cool * (sword ? 1.05 : 1);
        this.attackAnimUntil = now + 0.28;
        if (pos.distanceTo(tp) < reach + 0.4) {
          const k = dir.clone().setY(0.45);
          if (L.lunge) this.juggleUntil = now + 1;           // combo follow-up window
          this.target.hit({ damage: 7 * ch.punch * L.dmg * (sword ? 1.1 : 1), base: 7 * (0.85 + L.dmg * 0.15) * (sword ? 1.2 : 1), growth: 9 * L.dmg, dir: k, point: tp.clone().setY(tp.y + 1.1), source: this, melee: true });
        }
      }
    }
    if (this.fig) this.fig.scale.setScalar(1.05);
    // CPU ranged attacks follow the same lobby weapon rule as the player.
    if (!huntingItem && this.canShoot() && flat > (shooterMode ? 2.5 : L.lead ? 4 : 6)) {
      if (!this.nextFire) this.nextFire = now + Math.min(1.5, L.fire);
      if (now >= this.nextFire) {
        const n = this.shot;
        const picked = this.mapGun;
        if (picked === 'yanker' && flat < 24 && this.target.vel && !this.target.isBoss) {      // CPUs can yank too
          const pull = _rp.copy(pos).sub(tp).setLength(15); this.target.vel.add(pull.setY(Math.max(5, pull.y)));
          if (this.target.t) { this.target.state = 'air'; this.target.t.grounded = -99; this.target.jumped = true; }
          impact(tp.clone().setY(tp.y + 1.4), 0xff7a3d, 'YOINK!', 0.9); play('grab', tp, 0.8); this.nextFire = now + 3.2; this.nextPunch = Math.min(this.nextPunch, now + 0.3); return;
        }
        if (picked === 'clasher') {
          const desired = Math.min(18, 8 + flat * 0.35), toward = this.vel.dot(dir);
          if (toward < desired) this.vel.addScaledVector(dir, desired - toward);
          this.attackAnimUntil = now + 0.22; this.attackKick = false;
          this.fire(now, false, L.lead, CLASHER_BOLT);
          this.nextFire = now + 2.2;
        } else {
          const cfg = this.gunMode === 'map' ? (CPU_GUN_PROJECTILES[picked] || BOLT) :
            L.rockets && n % 4 === 3 ? ROCKET : n % 3 === 2 ? ORB : BOLT;
          this.attackAnimUntil = now + 0.22; this.attackKick = false;
          this.fire(now, cfg === ORB, L.lead, cfg);
          this.nextFire = now + L.fire * (this.targetOff ? 0.5 : 1) * (0.8 + Math.random() * 0.4);
        }
      }
    }
  }

  // reflexes: sidestep / hop over shots coming at us, and swat close ones straight back
  react(now, L) {
    const c = this.center(new THREE.Vector3());
    for (const p of projectiles) {
      if (p.state !== 'flying' || p.team === this.team || p.rider || p.tagHand || (p.cpuSeen === this && p.cpuPlan !== 'swat' && p.cpuPlan !== 'reflect')) continue;
      const rel = c.clone().sub(p.pos), d = rel.length();
      if (d > 8) continue;
      const sp = p.vel.length(); if (sp < 3) continue;
      const closing = rel.dot(p.vel) / sp;                    // metres it travels toward us
      if (closing <= 0) continue;
      const miss = Math.sqrt(Math.max(0, d * d - closing * closing));
      if (miss > 1.4 || closing / sp > 0.6) continue;
      if (p.cpuSeen !== this) {                               // choose once per shot, weighing explosive/heavy threats
        p.cpuSeen = this; p.cpuPlan = chooseCpuProjectilePlan(p, L);
      }
      if (p.cpuPlan === 'none') continue;
      if ((p.cpuPlan === 'swat' || p.cpuPlan === 'reflect') && d > 1.8 + sp * 0.05) continue;
      if (p.cpuPlan === 'swat' || p.cpuPlan === 'reflect') {
        const original = p.shooter;
        const target = original && original.team !== this.team && original.active !== false && !original.arenaOut ? original : this.target;
        const targetPoint = target.center ? target.center(new THREE.Vector3()) : target.feet().clone().setY(target.feet().y + 1.1);
        p.command(targetPoint, target, Math.max(sp * 1.1, 26), this, now);
        impact(p.pos.clone(), 0xff5fa8, 'REFLECT!', 0.7); play('swat', p.pos, 0.8);
        this.windup = 0; this.nextPunch = now + 0.3;
        return;
      }
      if (p.cpuPlan === 'dodge') {
        const side = new THREE.Vector3(-p.vel.z, 0, p.vel.x).normalize();
        if (side.dot(rel) < 0) side.negate();                // step the way that gets us further off its line
        if (this.grounded || this.jumpsLeft > 0) {
          this.vel.x += side.x * 9; this.vel.z += side.z * 9;
          if (Math.random() < 0.5 || p.pos.y < c.y - 0.2) { this.vel.y = Math.max(this.vel.y, 7.5); if (!this.grounded) this.jumpsLeft--; }
          this.lungeT = now + 0.5;
          return;
        }
      }
    }
  }

  /** Riding a rail: sparks, speed, and a leap off at the end or when you're close. */
  tickRide(dt, now) {
    const r = this.ride, pos = this.root.position; r.v = Math.min(30, r.v + 9 * dt); r.s += r.dir * r.v * dt;
    railPoint(r.rail, r.s, _rp); this.vel.copy(_rp).sub(pos).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 34); pos.copy(_rp);
    if (r.s <= 0.5 || r.s >= r.rail.len - 0.5 || pos.distanceTo(this.target.pos) < 9 || now < (this.stunT || 0)) {
      this.ride = null; this.vel.y = Math.max(this.vel.y, 0) + 8; this.jumpsLeft = this.char.jumps; this.lungeT = now + 0.8;
    }
  }

  /** the facing + pose half of update(), for when a rail is doing the moving */
  think2(dt, now) {
    const pos = this.root.position; this.root.rotation.y = Math.atan2(-this.vel.x, -this.vel.z);
    if (this.fig) animateFigure(this.fig, dt, { speed: 2, vertical: -1, grounded: true, attack: 0, hit: false });
    if (now > (this.sparkT || 0)) { this.sparkT = now + 0.2; impact(pos.clone(), 0xffb03a, null, 0.2); }
  }

  update(dt, now) {
    const pos = this.root.position; this.clock = now;
    if (this.ride) { if (this.mode === CPU && this.char && dt > 0) { this.grounded = false; this.tickRide(dt, now); if (this.ride) { this.think2(dt, now); return; } } else this.ride = null; }
    const cpu = this.mode === CPU && this.char;
    this.vel.y -= GRAVITY * ENV.grav * dt * (cpu ? this.char.grav : 1);
    this.grounded = false;
    const steps = Math.max(1, Math.ceil((this.vel.length() * dt) / 0.2)), fell = this.vel.y;
    for (let s = 0; s < steps; s++) {
      pos.addScaledVector(this.vel, dt / steps);
      for (const o of [this.radius, 0.9, this.height - this.radius]) {
        const c = _uc.set(pos.x, pos.y + o, pos.z), before = _ub.copy(c);
        let tramp = null;
        P.resolveSphere(c, this.radius, (col) => !col.tags.projectile, (col, n) => {
          if (col.tags.trampoline) tramp = col.tags.trampoline;
          if (col.tags.lava && n.y > 0.5 && now > (this.burnT || 0)) { this.burnT = now + 0.45; this.hit({ damage: 9, base: 19, growth: 3, dir: new THREE.Vector3(0, 1, 0), point: pos.clone() }); }
          const vn = this.vel.dot(n); if (vn < 0) this.vel.addScaledVector(n, -vn);
          if (n.y > 0.6) this.grounded = true;
          if (n.y > 0.6 && !cpu) { this.vel.x *= 1 - Math.min(1, 6 * dt / steps); this.vel.z *= 1 - Math.min(1, 6 * dt / steps); }
        });
        pos.add(c.sub(before));
        if (cpu && this.char.special === 'rebound' && this.grounded && fell < -13 && this.vel.y <= 0.5) { this.vel.y = Math.min(20, -fell * 0.8); play('boing', pos, 0.5); }
        if (tramp && this.vel.y <= 0.5) { trampolineLaunch(tramp, this.vel, false, this.vel); play('boing', pos, 0.6); }
      }
    }
    if (pos.y < ENV.killY) {
      const hpMode = globalThis.RICOCHET?.modes?.usesHealth;
      if (hpMode) this.health = Math.max(0, this.health - 35); else ringOut(this);   // health modes: falling costs HP, not a stock
      pos.copy(this.spawn); this.vel.set(0, 0, 0); if (cpu) this.jumpsLeft = this.char.jumps;
      impact(pos.clone().setY(pos.y + 1), hpMode ? 0xffa53a : 0x33ffff, hpMode ? 'FELL! -35' : 'RING OUT!', 1.5); play('ringout', pos);
    }
    // face the player
    const tp = this.target.pos;
    const yaw = Math.atan2(-(tp.x - pos.x), -(tp.z - pos.z));
    this.root.rotation.y += (((yaw - this.root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, 3 * dt);

    const gunTag = this.mode === CPU && this.gunMode === 'map' ? (this.mapGun ? ' · ' + this.mapGun.toUpperCase() : ' · UNARMED') : '';
    const modesWithHealth = HEALTH_MODES;
    const healthMode = modesWithHealth.has(globalThis.RICOCHET?.modes?.mode) || !!globalThis.RICOCHET?.modes?.isSiege;
    const hp = Math.max(0, Math.ceil(this.health ?? 100));
    const damageLabel = healthMode ? `HP ${hp}` : `${Math.round(this.damage)}%`;
    const txt = this.teamName ? `${this.teamName} ${damageLabel}${gunTag}` : `${damageLabel}  KO ${this.ringOuts}  [${MODES[this.mode]}]${gunTag}`;
    if (txt !== this.lastLabel) {
      const teamTint = this.teamName?.startsWith('BLUE') ? '#55dcff' : this.teamName?.startsWith('RED') ? '#ff8294' : '#ffffff';
      setSpriteText(this.label, txt, this.teamName ? teamTint : healthMode && hp < 35 ? '#ff6655' : this.damage > 100 ? '#ff6655' : '#ffffff', 0.22);
      this.lastLabel = txt;
    }

    if (cpu) {
      this.think(dt, now);
      const attack = this.windup ? Math.max(0.2, Math.min(1, 1 - Math.max(0, this.windup - now) / CPU_LEVELS[cpuLevel].wind)) :
        now < (this.attackAnimUntil || 0) ? (this.attackAnimUntil - now) / 0.28 : 0;
      const pp = globalThis.RICOCHET?.player?.pos, far = pp && pos.distanceToSquared(pp) > 1600;
      this.animSkip = far ? (this.animSkip || 0) + 1 : 0;   // far away: animate every 3rd frame (3x the dt)
      if (far && this.animSkip % 3) { this.animDt = (this.animDt || 0) + dt; return; }
      dt += this.animDt || 0; this.animDt = 0;
      animateFigure(this.fig, dt, { speed: Math.hypot(this.vel.x, this.vel.z), vertical: this.vel.y, grounded: this.grounded, attack, kick: this.attackKick && attack > 0, hit: now < (this.stunT || 0) });
      return;
    }
    if (this.mode === 0) { setColor(this.body, 0xff7333); return; }
    if (!this.nextFire) this.nextFire = now + 2;
    const tele = now > this.nextFire - 0.6;
    setColor(this.body, tele && (now * 10) % 1 > 0.5 ? 0xffffff : 0xff7333, tele ? 0.8 : 0);
    if (now >= this.nextFire) this.fire(now);
  }

  fire(now, forceOrb, lead = 0, forceCfg = null) {
    if (this.mode === CPU && !this.canShoot()) return false;
    this.nextFire = now + 3.5;
    const orb = forceOrb ?? (this.mode === 2 || (this.mode === 3 && this.shot % 2 === 1));
    this.shot++;
    if (forceCfg === 'zap' || forceCfg === 'honk') {
      const from = this.root.position.clone().setY(this.root.position.y + 1.4), to = this.target.pos.clone().setY(this.target.pos.y + 1).sub(from), G = globalThis.RICOCHET?.gadgets;
      if (to.length() > (forceCfg === 'zap' ? 22 : 11) || !G) forceCfg = BOLT; else { if (forceCfg === 'zap') { G.zap(from, to.normalize(), this.team, this, now); play('zap', from, 0.8); } else G.honk(from, to.normalize(), this.team, this, now); return true; }
    }
    const cfg = forceCfg || (orb ? ORB : BOLT);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.root.quaternion);
    const muzzle = this.root.position.clone().setY(this.root.position.y + 1.4).addScaledVector(fwd, 0.5 + cfg.radius);
    const aim = this.target.pos.clone().setY(this.target.pos.y + 1.2);
    const speed = cfg === BOLT ? (lead ? 22 : 14) : cfg.speed;
    // lead the shot: aim where you'll BE, not where you are
    if (lead && this.target.vel) aim.addScaledVector(this.target.vel, lead * Math.min(1.2, aim.distanceTo(muzzle) / speed));
    const dir = aim.sub(muzzle).normalize();
    if (cfg === PELLET) {
      for (let i = 0; i < 7; i++) {
        const spread = new THREE.Vector3((Math.random() - 0.5) * 0.24, (Math.random() - 0.5) * 0.24, (Math.random() - 0.5) * 0.24);
        spawn(PELLET, muzzle.clone(), dir.clone().add(spread).normalize().multiplyScalar(speed), this.team, this, now);
      }
      play('punch', muzzle, 0.6);
      return true;
    }
    if (cfg === FROST) { for (let i = 0; i < 6; i++) spawn(FROST, muzzle.clone(), dir.clone().add(_g.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.14)).normalize().multiplyScalar(speed), this.team, this, now); play('whoosh', muzzle, 0.6); return true; }
    if (cfg.burst || cfg === BOMB) dir.y += Math.min(0.55, 0.012 * muzzle.distanceTo(this.target.pos) * cfg.gravity / 15);   // lob it, don't drop it on your own foot
    if (cfg === STING || cfg === SWARM) {     // bursts: a needle spray or a 3-missile volley that curves in
      const n = cfg === STING ? 6 : 3;
      for (let i = 0; i < n; i++) {
        const spread = new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5) * 0.5 + (cfg === SWARM ? 0.4 : 0), (Math.random() - 0.5)).multiplyScalar(cfg === STING ? 0.08 : 0.5);
        const q = spawn(cfg, muzzle.clone(), dir.clone().add(spread).normalize().multiplyScalar(speed), this.team, this, now + i * 0.001);
        if (cfg === SWARM) { const v = q.vel.clone(); q.command(aim.clone(), this.target, speed, this, now); q.guide.turn = 2 + i * 0.4; q.vel.copy(v); }
      }
      play(cfg === STING ? 'pew' : 'whoosh', muzzle, 0.7);
      return true;
    }
    const p = spawn(cfg, muzzle, dir.multiplyScalar(speed), this.team, this, now);
    if (cfg === CLASHER_BOLT) p.command(aim, this.target, 42, this, now);
    play(cfg === ROCKET || cfg === BOMB ? 'whoosh' : cfg === ORB || cfg.vortex ? 'orb' : cfg === BOUNCE ? 'boing' : 'pew', muzzle, 0.8);
    return true;
  }
}
