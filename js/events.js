// MATCH EVENTS: every 30-45 s of FREE PLAY / STOCK BRAWL / SPIRE SIEGE, something random happens to the whole map
// for 15 s (menu toggle: EVENTS). Banner + a little timer under it while it lasts.
//   MOON BOUNCE     gravity drops to 45%            HYPERSPEED   everyone moves 35% faster
//   GREASE FIRE     every floor turns to ice         BOUNCE HOUSE the floor bounces you back up
//   INFINITE NITRO  boost never runs out             RECOIL x3    every gun kicks three times as hard
//   METEOR SHOWER   rockets rain from the sky near every fighter. Keep moving.
import * as THREE from '../vendor/three.module.min.js?v=12252308';
import { ENV } from './world.js?v=12252308';
import { fighters } from './combat.js?v=12252308';
import { spawn, ROCKET } from './projectiles.js?v=12252308';
import { play } from './sfx.js?v=12252308';
import { getCpuLevel } from './dummy.js?v=12252308';

const METEOR = { ...ROCKET, name: 'Meteor', speed: 30, radius: 0.35, explode: 4.2, color: 0xff7a1a, homable: false, canCatch: true, lifetime: 5 };
export const EVENTS = [
  { id: 'moon', name: 'MOON BOUNCE', sub: 'gravity at 45%', color: '#b8a8ff', on: () => { ENV.grav = ENV.baseGrav * 0.45; }, off: () => { ENV.grav = ENV.baseGrav; } },
  { id: 'hyper', name: 'HYPERSPEED', sub: 'everybody 35% faster', color: '#3ff2ff', on: () => { ENV.speedMul = 1.35; }, off: () => { ENV.speedMul = 1; } },
  { id: 'grease', name: 'GREASE FIRE', sub: 'every floor is ice', color: '#9ae8ff', on: () => { ENV.slick = true; }, off: () => { ENV.slick = false; } },
  { id: 'bounce', name: 'BOUNCE HOUSE', sub: 'the floor throws you back up', color: '#ff5fc8', on: () => { ENV.bouncy = true; }, off: () => { ENV.bouncy = false; } },
  { id: 'nitro', name: 'INFINITE NITRO', sub: 'boost never runs out', color: '#4dff66', on: () => { ENV.turbo = true; }, off: () => { ENV.turbo = false; } },
  { id: 'recoil', name: 'RECOIL x3', sub: 'every gun kicks 3x harder', color: '#ff8a1a', on: () => { ENV.recoilMul = 3; }, off: () => { ENV.recoilMul = 1; } },
  { id: 'boss', name: 'BOSS RAID', sub: 'kill it for 40 rings', color: '#ff2a3a', on: () => {}, off: () => {}, boss: true },
  { id: 'meteor', name: 'METEOR SHOWER', sub: 'look up. keep moving.', color: '#ff5a2a', on: () => {}, off: () => {}, meteors: true },
];
const LEN = 15;
// BOSS RAID: a war-core crashes the match for up to 60 s and hunts whoever it likes (CPUs included). Everybody can
// hit it. Kill it = it bursts into 40 rings (= health) and whoever lands the last hit gets a full heal + overdrive.
// If nobody kills it in time it flies off.
const RAIDERS = [
  // OVERCLOCK: the all-rounder. HAILCORE: never lands, rains ice from the sky + snipes (no stun window, low HP).
  // DOOMSPHERE: tanky slam machine, huge shockwaves, but every slam leaves its core exposed.
  { name: 'OVERCLOCK', core: 0x2a2f4a, hp: 0.5, rate: 1, seq: ['ring', 'swarm', 'snipe', 'slam'], tip: 'jump the rings, punish the slam' },
  { name: 'HAILCORE', core: 0x1f5a7a, hp: 0.35, rate: 0.8, seq: ['hail', 'snipe', 'hail', 'ring'], tip: 'look up! never lands, shoot it' },
  { name: 'DOOMSPHERE', core: 0x4a1f5a, hp: 0.7, rate: 1.15, seq: ['slam', 'ring', 'slam', 'swarm'], slamR: 11, tip: 'dodge the slam, then wail on it' },
];
const RAID_LEN = 60;

export class Events {
  constructor(game, modes) { this.game = game; this.modes = modes; this.cur = null; this.next = 25; this.until = 0; this.meteorT = 0; this.last = null; }
  get active() { return !!this.cur; }
  reset() { if (this.cur && this.cur.boss) this.modes.boss.stop(); if (this.cur) this.cur.off(); this.cur = null; this.next = 25 + Math.random() * 10; }
  start(id) {
    if (this.cur) this.cur.off();
    const pool = EVENTS.filter((e) => e !== this.last);
    const e = EVENTS.find((x) => x.id === id) || pool[Math.floor(Math.random() * pool.length)];
    this.cur = e; this.last = e; this.until = this.game.now + LEN; e.on();
    if (e.boss) { const ok = this.startRaid(); if (!ok) { this.cur = null; this.next = 5; return; } return; }
    this.modes.say(e.name, e.color, 2.4, e.sub);
    play('overdrive', null, 0.7);
  }
  startRaid() {
    const g = this.game, b = this.modes.boss;
    if (!b || b.active || this.modes.mode === 'boss') return false;
    const v = RAIDERS[Math.floor(Math.random() * RAIDERS.length)];
    this.raider = v; this.until = g.now + RAID_LEN; this.raidRetarget = 0;
    const center = g.player.pos.clone(); center.y = Math.max(center.y, 0);
    b.start(center, g.player, getCpuLevel(), g.now, v);
    this.modes.say('BOSS RAID: ' + v.name, '#ff2a3a', 3, v.tip + ' · loot split by damage');
    return true;
  }
  endRaid(killed) {
    const g = this.game, b = this.modes.boss;
    if (killed) {
      const at = b.pos.clone(), last = b.f && b.f.lastHitBy;
      for (let i = 0; i < 40; i++) { const a = i * 2.39996; g.rings.add(at, new THREE.Vector3(Math.cos(a) * (4 + i % 5), 8 + (i % 4) * 2, Math.sin(a) * (4 + i % 5))); }
      // REWARDS BY CONTRIBUTION: anyone who did 10%+ of the damage heals up to 60 HP by their share,
      // the last hitter gets +20 on top. Kill-stealing the final tap alone barely pays.
      let total = 0; for (const v of b.dmgBy.values()) total += v;
      let mine = 0;
      for (const [f, d] of b.dmgBy) {
        const share = total > 0 ? d / total : 0; if (share < 0.1 || !(f.health > 0)) continue;
        const heal = Math.round(15 + 45 * share); f.health = Math.min(f.maxHealth || 100, f.health + heal);
        if (f === g.player) mine = share;
      }
      if (last && last.health > 0) last.health = Math.min(last.maxHealth || 100, last.health + 20);
      if (last === g.player) g.overdrive?.register && g.overdrive.register('ko');
      this.modes.say(this.raider.name + ' DOWN!', '#4dff66', 3,
        mine ? `you did ${Math.round(mine * 100)}% · healed${last === g.player ? ' + kill bonus' : ''}` : last === g.player ? 'last hit · +20 HP' : 'grab the rings!');
    } else { b.stop(); this.modes.say(this.raider.name + ' FLEW OFF', '#ffffff', 1.6); }
    this.cur = null; this.next = 35 + Math.random() * 15;
  }
  tickRaid(dt, now) {
    const b = this.modes.boss;
    if (now > this.raidRetarget) {   // hunt somebody new every 10 s: closest-to-random live fighter
      this.raidRetarget = now + 10;
      const live = fighters.filter((f) => !f.isBoss && !f.isCore && f.active !== false && !f.arenaOut && f.pos && f.vel && f.team !== 2);
      if (live.length) b.player = live[Math.floor(Math.random() * live.length)];
    }
    if (b.player && (b.player.arenaOut || b.player.active === false)) this.raidRetarget = 0;
    const res = b.tick(dt, now);
    if (res === 'dead') return this.endRaid(true);
    if (now >= this.until) return this.endRaid(false);
  }
  tick(dt, now) {
    const g = this.game, m = this.modes;
    if (this.cur && this.cur.boss) { if (g.inLobby || m.phase !== 'live') { this.modes.boss.stop(); this.cur = null; return; } return this.tickRaid(dt, now); }
    const allowed = !g.inLobby && g.settings.events !== false && m.phase === 'live' && (m.mode === 'free' || m.isBrawl || m.isSiege || m.isArena);
    if (!allowed) { if (this.cur || this.next < 20) this.reset(); return; }
    if (this.cur) {
      if (now >= this.until) { this.cur.off(); this.cur = null; this.next = 30 + Math.random() * 15; m.say('EVENT OVER', '#ffffff', 1.0); return; }
      if (this.cur.meteors) {
        this.meteorT -= dt;
        if (this.meteorT <= 0) {
          this.meteorT = 0.45;
          const live = fighters.filter((f) => !f.isCore && f.team !== 2 && f.feet().y > ENV.killY + 5 && (!f.root || f.root.visible !== false));
          const f = live[Math.floor(Math.random() * live.length)];
          if (f) {
            const at = f.feet().clone().add(new THREE.Vector3((Math.random() - 0.5) * 16, 0, (Math.random() - 0.5) * 16));
            const from = at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 20, 45, (Math.random() - 0.5) * 20));
            spawn(METEOR, from, at.sub(from).normalize().multiplyScalar(METEOR.speed), 98, null, now);
          }
        }
      }
    } else {
      this.next -= dt;
      if (this.next <= 0) this.start();
    }
  }
  label(now) { return this.cur ? `${this.cur.boss ? this.raider.name + ' ' + Math.ceil(this.modes.boss.health / this.modes.boss.maxHealth * 100) + '%' : this.cur.name} ${Math.ceil(this.until - now)}s` : ''; }
}
