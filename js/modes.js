// Game modes (picked on the menu screen):
//   FREE PLAY    - the sandbox: practice dummy (tap Y to cycle its behaviour, incl. the CPU fighter)
//   STOCK BRAWL  - you vs a CPU fighter (random character), 3 lives each. Ring them out 3 times.
//   TARGET SMASH - targets are scattered across the map. Break them all (shoot, punch, arm shot, homing,
//                  explosions all count). Clock's running. Best time per map is saved.
//   RING RUSH    - fly through a chain of rings as fast as you can. A beam of light marks the next ring and an
//                  arrow by your face points at it. Best time per map is saved.
// Shows a small head-locked status line, big banners (countdown / KO / results) and the guide arrow.
import * as THREE from '../vendor/three.module.min.js?v=12150601';
import * as P from './physics.js?v=12150601';
import { GEO, mesh, hex } from './gfx.js?v=12150601';
import { fighters } from './combat.js?v=12150601';
import { homingTargets, movers, ENV } from './world.js?v=12150601';
import { impact } from './fx.js?v=12150601';
import { play } from './sfx.js?v=12150601';

export const GAME_MODES = [
  { id: 'free', name: 'FREE PLAY', desc: 'sandbox + practice dummy' },
  { id: 'brawl', name: 'STOCK BRAWL', desc: '3 lives each vs a CPU' },
  { id: 'targets', name: 'TARGET SMASH', desc: 'break every target, fast' },
  { id: 'rings', name: 'RING RUSH', desc: 'fly the ring course, fast' },
];
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const bestKey = (mode, map) => `ricochet.best.${mode}.${map}`;
const getBest = (mode, map) => { try { const v = parseFloat(localStorage.getItem(bestKey(mode, map))); return isFinite(v) ? v : null; } catch (e) { return null; } };
const setBest = (mode, map, t) => { try { localStorage.setItem(bestKey(mode, map), String(t)); } catch (e) {} };
export function bestText(mode, map) { const b = getBest(mode, map); return b === null ? '' : 'best ' + fmt(b); }

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export class Modes {
  constructor(game, scene, camera) {
    this.game = game; this.scene = scene; this.camera = camera;
    this.mode = 'free'; this.map = null; this.phase = 'idle';
    this.objs = []; this.targets = []; this.rings = [];
    // head-locked status line
    this.sc = document.createElement('canvas'); this.sc.width = 1024; this.sc.height = 112;
    this.stex = new THREE.CanvasTexture(this.sc); this.stex.colorSpace = THREE.SRGBColorSpace;
    this.status = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.061), new THREE.MeshBasicMaterial({ map: this.stex, transparent: true, depthTest: false, toneMapped: false, fog: false }));
    this.status.renderOrder = 1000; this.status.position.set(0, 0.2, -0.85); this.status.visible = false; camera.add(this.status);
    // banner
    this.bc = document.createElement('canvas'); this.bc.width = 1024; this.bc.height = 320;
    this.btex = new THREE.CanvasTexture(this.bc); this.btex.colorSpace = THREE.SRGBColorSpace;
    this.banner = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.406), new THREE.MeshBasicMaterial({ map: this.btex, transparent: true, depthTest: false, toneMapped: false, fog: false }));
    this.banner.renderOrder = 1001; this.banner.position.set(0, 0.08, -1.5); this.banner.visible = false; camera.add(this.banner);
    this.bannerUntil = 0;
    // guide arrow
    this.arrow = new THREE.Group(); scene.add(this.arrow); this.arrow.visible = false;
    const cone = mesh(GEO.cone, 0xffe14d, { parent: this.arrow, emissive: 0.8 }); cone.scale.set(0.05, 0.12, 0.05); cone.rotation.x = Math.PI / 2;
    this.lastStatus = '';
  }

  get dummyActive() { return this.mode === 'free' || this.mode === 'brawl'; }
  get name() { return (GAME_MODES.find((m) => m.id === this.mode) || GAME_MODES[0]).name; }

  // ---------------------------------------------------------------- lifecycle
  start(mode, mapId) {
    this.stop();
    const g = this.game, d = g.dummy;
    this.mode = mode; this.map = mapId; this.t = 0; this.phase = mode === 'free' ? 'live' : 'countdown'; this.cd = 2.4;
    this.playerKO0 = g.player.ringOuts; this.cpuKO0 = d.ringOuts;
    if (mode === 'brawl') { d.setMode(4); d.root.visible = true; }
    else if (mode === 'free') { if (d.mode === 4 && !g.settings.cpu) d.setMode(0); d.root.visible = true; }
    else { d.setMode(0); d.root.visible = false; d.root.position.set(0, -900, 0); d.vel.set(0, 0, 0); }
    if (mode === 'targets') this.spawnTargets();
    if (mode === 'rings') this.spawnRings();
    this.status.visible = mode !== 'free';
    if (mode !== 'free') this.say('3', '#ffe14d', 0.8);
  }

  stop() {
    for (const o of this.objs) this.scene.remove(o);
    for (const t of this.targets) { const i = fighters.indexOf(t); if (i >= 0) fighters.splice(i, 1); const h = homingTargets.indexOf(t.homing); if (h >= 0) homingTargets.splice(h, 1); }
    this.objs = []; this.targets = []; this.rings = [];
    this.arrow.visible = false; this.status.visible = false; this.banner.visible = false;
    const d = this.game.dummy;
    if (d && !d.root.visible) { d.root.visible = true; d.root.position.copy(d.spawn); d.vel.set(0, 0, 0); }
    this.phase = 'idle'; this.mode = 'free';
  }

  // ---------------------------------------------------------------- spots on the map to put things
  spots(n, minGap, maxR, lift) {
    const spawn = this.game.player.spawn, R = rng(this.map.length * 977 + n);
    const moving = new Set(); for (const m of movers) for (const c of m.cols) moving.add(c);
    const cand = [];
    for (const c of P.colliders) {
      if (!c.map || c.removed || moving.has(c)) continue;
      const tg = c.tags; if (tg.trampoline || tg.lava || tg.projectile || tg.body || tg.rideable) continue;
      let p, size;
      if (c.kind === 'box') { size = Math.min(c.max.x - c.min.x, c.max.z - c.min.z); p = new THREE.Vector3((c.min.x + c.max.x) / 2, c.max.y, (c.min.z + c.max.z) / 2); }
      else if (c.kind === 'cyl') { size = c.r * 2; p = new THREE.Vector3(c.c.x, c.y1, c.c.z); if (c.r > 60) continue; }
      else { size = c.r * 1.4; p = c.c.clone().setY(c.c.y + c.r); }
      if (size < 2.2) continue;
      const dist = Math.hypot(p.x - spawn.x, p.z - spawn.z);
      if (dist < 9 || dist > maxR || p.y > spawn.y + 75 || p.y < ENV.killY + 6) continue;
      cand.push(p.setY(p.y + lift));
    }
    for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
    const out = [];
    for (const p of cand) { if (out.length >= n) break; if (out.every((q) => q.distanceTo(p) > minGap)) out.push(p); }
    // small maps run out of ledges: hang the rest in the air (that's what multi-jumps and recoil are for)
    for (let tries = 0; out.length < n && tries < 400; tries++) {
      const a = R() * Math.PI * 2, d = 10 + R() * (maxR - 10);
      const p = new THREE.Vector3(spawn.x + Math.cos(a) * d, spawn.y + lift + 1.5 + R() * 9, spawn.z + Math.sin(a) * d);
      if (out.every((q) => q.distanceTo(p) > minGap)) out.push(p);
    }
    return out;
  }
  bigMap() { return this.map !== 'park'; }

  spawnTargets() {
    const pts = this.spots(this.bigMap() ? 12 : 8, this.bigMap() ? 16 : 6, this.bigMap() ? 150 : 30, 1.6);
    for (const p of pts) {
      const g = new THREE.Group(); g.position.copy(p); this.scene.add(g); this.objs.push(g);
      const ball = mesh(GEO.sphere, 0xff3355, { parent: g, emissive: 0.3 }); ball.scale.setScalar(1.1);
      const band = mesh(GEO.ring, 0xffffff, { parent: g, emissive: 0.6, outline: false }); band.scale.setScalar(1.25); band.rotation.x = Math.PI / 2;
      const dot = mesh(GEO.sphere, 0xffffff, { parent: g, emissive: 0.8, outline: false }); dot.scale.setScalar(0.35); dot.position.y = 0.45;
      const base = p.clone().setY(p.y - 0.6);
      const t = { team: 2, damage: 0, ringOuts: 0, radius: 0.6, height: 1.2, weight: 99, g, broken: false,
        feet: () => base, knockback: () => {}, center: (o) => o.copy(p) };
      t.hit = () => this.breakTarget(t);
      t.homing = { kind: 'opponent', ref: t, range: 30, bounceUp: 10, arriveRadius: 0.9, owner: t, point: (o) => o.copy(p) };
      fighters.push(t); homingTargets.push(t.homing);
      this.targets.push(t);
    }
    this.total = this.targets.length;
  }
  breakTarget(t) {
    if (t.broken || this.phase === 'done') return;
    t.broken = true; t.g.visible = false;
    const i = fighters.indexOf(t); if (i >= 0) fighters.splice(i, 1);
    const h = homingTargets.indexOf(t.homing); if (h >= 0) homingTargets.splice(h, 1);
    const left = this.targets.filter((x) => !x.broken).length;
    impact(t.g.position, 0xff3355, left ? 'SMASH!' : 'LAST ONE!', 1.2); play('pop', t.g.position, 1);
    this.game.overdrive.register('trick');
    if (!left) this.finish();
  }

  spawnRings() {
    const pts = this.spots(this.bigMap() ? 10 : 6, this.bigMap() ? 22 : 8, this.bigMap() ? 170 : 30, 3.2);
    // chain them nearest-neighbour from the spawn so the course flows
    const order = []; let cur = this.game.player.spawn.clone();
    const left = [...pts];
    while (left.length) { left.sort((a, b) => a.distanceTo(cur) - b.distanceTo(cur)); cur = left.shift(); order.push(cur); }
    let prev = this.game.player.spawn.clone();
    for (const p of order) {
      const g = new THREE.Group(); g.position.copy(p); this.scene.add(g); this.objs.push(g);
      const r = mesh(GEO.ring, 0xffe14d, { parent: g, emissive: 0.9, outline: false }); r.scale.setScalar(4.4);
      const beam = mesh(GEO.cyl, 0xffe14d, { parent: g, outline: false }); beam.material = beam.material.clone(); beam.material.transparent = true; beam.material.opacity = 0.18; beam.material.depthWrite = false;
      beam.scale.set(0.8, 80, 0.8); beam.position.y = 40;
      const dir = p.clone().sub(prev).setY(0); if (dir.lengthSq() > 0.01) g.lookAt(p.clone().add(dir));
      this.rings.push({ g, r, beam, p }); prev = p;
    }
    this.ringIdx = 0; this.total = this.rings.length; this.styleRings();
  }
  styleRings() {
    this.rings.forEach((R, i) => {
      const cur = i === this.ringIdx, next = i === this.ringIdx + 1;
      R.g.visible = i >= this.ringIdx; R.beam.visible = cur;
      R.r.scale.setScalar(cur ? 4.4 : next ? 3.6 : 3.0);
      R.r.material.color.set(cur ? 0xffe14d : next ? 0xff9a3a : 0x8a7ad8);
    });
  }

  // ---------------------------------------------------------------- per frame
  tick(dt, now) {
    const g = this.game;
    if (this.banner.visible && now > this.bannerUntil) this.banner.visible = false;
    if (this.phase === 'idle' || this.mode === 'free') return;
    if (this.phase === 'countdown') {
      const before = Math.ceil(this.cd); this.cd -= dt; const after = Math.ceil(this.cd);
      if (after !== before && after > 0) this.say(String(after), '#ffe14d', 0.8);
      if (this.cd <= 0) { this.phase = 'live'; this.say('GO!', '#4dff66', 0.8); play('overdrive', null, 0.8); }
    } else if (this.phase === 'live') this.t += dt;
    if (this.phase === 'done' && now > this.doneAt) { this.stop(); g.enterLobby(); return; }

    if (this.mode === 'brawl') this.tickBrawl(now);
    if (this.mode === 'targets') {
      for (const t of this.targets) if (!t.broken) { t.g.rotation.y += dt * 1.5; t.g.position.y += Math.sin(now * 2 + t.g.position.x) * 0.004; }
      // touching a target also smashes it (body slam!)
      const pc = g.player.center(new THREE.Vector3());
      for (const t of this.targets) if (!t.broken && pc.distanceTo(t.g.position) < 1.3 && this.phase === 'live') this.breakTarget(t);
      const near = this.targets.filter((t) => !t.broken).sort((a, b) => a.g.position.distanceTo(pc) - b.g.position.distanceTo(pc))[0];
      this.point(near ? near.g.position : null);
    }
    if (this.mode === 'rings') {
      const R = this.rings[this.ringIdx];
      if (R) {
        R.r.rotation.z += dt * 2;
        if (this.phase === 'live' && g.player.center(new THREE.Vector3()).distanceTo(R.p) < 2.8) {
          this.ringIdx++; play('catch', R.p, 1); impact(R.p, 0xffe14d, this.ringIdx >= this.total ? 'FINISH!' : `${this.ringIdx}/${this.total}`, 1.1);
          g.overdrive.register('trick'); g.player.addBoost && g.player.addBoost(15);
          this.styleRings();
          if (this.ringIdx >= this.total) this.finish();
        }
      }
      this.point(R ? R.p : null);
    }
    this.drawStatus();
  }

  tickBrawl(now) {
    const g = this.game, pk = g.player.ringOuts - this.playerKO0, ck = g.dummy.ringOuts - this.cpuKO0;
    if (pk !== this.lastPK || ck !== this.lastCK) {
      if (this.lastPK !== undefined && this.phase === 'live') {
        if (pk > this.lastPK) this.say(pk >= 3 ? 'YOU GOT WRECKED' : `YOU'RE OUT · ${3 - pk} LEFT`, '#ff4d4d', 1.6);
        if (ck > this.lastCK) this.say(ck >= 3 ? 'K.O.!!' : `CPU OUT · ${3 - ck} LEFT`, '#4dff66', 1.6);
      }
      this.lastPK = pk; this.lastCK = ck;
      if ((pk >= 3 || ck >= 3) && this.phase === 'live') {
        const win = ck >= 3;
        this.phase = 'done'; this.doneAt = now + 4.5;
        this.say(win ? 'YOU WIN!' : 'CPU WINS', win ? '#4dff66' : '#ff4d4d', 4.4, win ? `beat ${g.dummy.char.name} in ${fmt(this.t)}` : 'run it back');
        play(win ? 'overdrive' : 'ringout', null, 1);
        g.bulletTime(1.6);
      }
    }
  }

  finish() {
    const g = this.game, best = getBest(this.mode, this.map), nb = best === null || this.t < best;
    if (nb) setBest(this.mode, this.map, this.t);
    this.phase = 'done'; this.doneAt = g.now + 5;
    this.say(fmt(this.t), '#ffe14d', 4.9, nb ? 'NEW BEST!' : 'best ' + fmt(best));
    play('overdrive', null, 1); g.bulletTime(1.2);
  }

  // ---------------------------------------------------------------- UI bits
  point(target) {
    this.arrow.visible = !!target && this.phase !== 'done';
    if (!target) return;
    const cam = this.camera, cp = cam.getWorldPosition(new THREE.Vector3()), q = cam.getWorldQuaternion(new THREE.Quaternion());
    this.arrow.position.copy(cp).add(new THREE.Vector3(0, -0.22, -0.7).applyQuaternion(q));
    this.arrow.lookAt(target);
  }

  say(text, color, secs, sub = '') {
    const x = this.bc.getContext('2d');
    x.clearRect(0, 0, 1024, 320);
    x.font = `900 ${text.length > 9 ? 110 : 170}px "Arial Black", Impact, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 22; x.strokeStyle = '#1a0b2e'; x.strokeText(text, 512, 140); x.fillStyle = color; x.fillText(text, 512, 140);
    if (sub) { x.font = '900 52px "Arial Black", Impact, sans-serif'; x.lineWidth = 12; x.strokeText(sub, 512, 268); x.fillStyle = '#ffffff'; x.fillText(sub, 512, 268); }
    this.btex.needsUpdate = true;
    this.banner.visible = true; this.bannerUntil = this.game.now + secs;
  }

  drawStatus() {
    const g = this.game;
    let txt = '';
    if (this.mode === 'brawl') {
      const pk = g.player.ringOuts - this.playerKO0, ck = g.dummy.ringOuts - this.cpuKO0;
      const lives = (n) => '●'.repeat(Math.max(0, 3 - n)) + '○'.repeat(Math.min(3, n));
      txt = `YOU ${Math.round(g.player.damage)}% ${lives(pk)}   ${fmt(this.t)}   ${lives(ck)} ${Math.round(g.dummy.damage)}% ${g.dummy.char ? g.dummy.char.name : 'CPU'}`;
    } else if (this.mode === 'targets') txt = `TARGETS ${this.targets.filter((t) => t.broken).length}/${this.total}   ${fmt(this.t)}   ${bestText('targets', this.map)}`;
    else if (this.mode === 'rings') txt = `RING ${Math.min(this.ringIdx + 1, this.total)}/${this.total}   ${fmt(this.t)}   ${bestText('rings', this.map)}`;
    if (txt === this.lastStatus) return;
    this.lastStatus = txt;
    const x = this.sc.getContext('2d');
    x.clearRect(0, 0, 1024, 112);
    x.fillStyle = 'rgba(18,10,34,0.75)'; x.beginPath(); x.roundRect(4, 4, 1016, 104, 30); x.fill();
    x.font = '900 46px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffffff';
    x.fillText(txt, 512, 58, 990);
    this.stex.needsUpdate = true;
  }
}
