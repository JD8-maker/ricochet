// MATCH EVENTS: every 30-45 s of FREE PLAY / STOCK BRAWL / SPIRE SIEGE, something random happens to the whole map
// for 15 s (menu toggle: EVENTS). Banner + a little timer under it while it lasts.
//   MOON BOUNCE     gravity drops to 45%            HYPERSPEED   everyone moves 35% faster
//   GREASE FIRE     every floor turns to ice         BOUNCE HOUSE the floor bounces you back up
//   INFINITE NITRO  boost never runs out             RECOIL x3    every gun kicks three times as hard
//   METEOR SHOWER   rockets rain from the sky near every fighter. Keep moving.
import * as THREE from '../vendor/three.module.min.js?v=12172112';
import { ENV } from './world.js?v=12172112';
import { fighters } from './combat.js?v=12172112';
import { spawn, ROCKET } from './projectiles.js?v=12172112';
import { play } from './sfx.js?v=12172112';

const METEOR = { ...ROCKET, name: 'Meteor', speed: 30, radius: 0.35, explode: 4.2, color: 0xff7a1a, homable: false, canCatch: true, lifetime: 5 };
export const EVENTS = [
  { id: 'moon', name: 'MOON BOUNCE', sub: 'gravity at 45%', color: '#b8a8ff', on: () => { ENV.grav = ENV.baseGrav * 0.45; }, off: () => { ENV.grav = ENV.baseGrav; } },
  { id: 'hyper', name: 'HYPERSPEED', sub: 'everybody 35% faster', color: '#3ff2ff', on: () => { ENV.speedMul = 1.35; }, off: () => { ENV.speedMul = 1; } },
  { id: 'grease', name: 'GREASE FIRE', sub: 'every floor is ice', color: '#9ae8ff', on: () => { ENV.slick = true; }, off: () => { ENV.slick = false; } },
  { id: 'bounce', name: 'BOUNCE HOUSE', sub: 'the floor throws you back up', color: '#ff5fc8', on: () => { ENV.bouncy = true; }, off: () => { ENV.bouncy = false; } },
  { id: 'nitro', name: 'INFINITE NITRO', sub: 'boost never runs out', color: '#4dff66', on: () => { ENV.turbo = true; }, off: () => { ENV.turbo = false; } },
  { id: 'recoil', name: 'RECOIL x3', sub: 'every gun kicks 3x harder', color: '#ff8a1a', on: () => { ENV.recoilMul = 3; }, off: () => { ENV.recoilMul = 1; } },
  { id: 'meteor', name: 'METEOR SHOWER', sub: 'look up. keep moving.', color: '#ff5a2a', on: () => {}, off: () => {}, meteors: true },
];
const LEN = 15;

export class Events {
  constructor(game, modes) { this.game = game; this.modes = modes; this.cur = null; this.next = 25; this.until = 0; this.meteorT = 0; this.last = null; }
  get active() { return !!this.cur; }
  reset() { if (this.cur) this.cur.off(); this.cur = null; this.next = 25 + Math.random() * 10; }
  start(id) {
    if (this.cur) this.cur.off();
    const pool = EVENTS.filter((e) => e !== this.last);
    const e = EVENTS.find((x) => x.id === id) || pool[Math.floor(Math.random() * pool.length)];
    this.cur = e; this.last = e; this.until = this.game.now + LEN; e.on();
    this.modes.say(e.name, e.color, 2.4, e.sub);
    play('overdrive', null, 0.7);
  }
  tick(dt, now) {
    const g = this.game, m = this.modes;
    const allowed = !g.inLobby && g.settings.events !== false && m.phase === 'live' && (m.mode === 'free' || m.isBrawl || m.isSiege);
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
  label(now) { return this.cur ? `${this.cur.name} ${Math.ceil(this.until - now)}s` : ''; }
}
