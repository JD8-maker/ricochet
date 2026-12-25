// Everything the BANANAS guns leave behind: burning floors, spore clouds, floating disco balls, ice blocks, tiny people
// and lightning. All drawn with a handful of instanced meshes, so a room full of it costs six draw calls.
import * as THREE from '../vendor/three.module.min.js?v=12250358';
import * as P from './physics.js?v=12250358';
import { fighters, hitHooks, stun } from './combat.js?v=12250358';
import { hooks, spawn, active as projectiles, BEE } from './projectiles.js?v=12250358';
import { impact } from './fx.js?v=12250358';
import { play } from './sfx.js?v=12250358';

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const _e = new THREE.Euler(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _d = new THREE.Vector3();
const FLAMES = 24, ZONES = 12, BEAMS = 64, DISCOS = 5;
const solid = (c) => !c.tags.projectile && !c.tags.body && !c.tags.trigger;
const live = (f) => f && !f.dead && f.active !== false && !f.arenaOut && f.feet && !(f.root && f.root.visible === false);
const mid = (f, o) => o.copy(f.feet()).setY(f.feet().y + (f.height || 1.6) * 0.55);
/** Things that can be frozen or shrunk: real fighters, not bosses, cores or targets. */
const soft = (f) => live(f) && !f.isBoss && !f.isCore && !f.tough && f.vel;

function inst(scene, geo, n, opts) {
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ toneMapped: false, ...opts }), n);
  m.frustumCulled = false; m.count = 0; m.setColorAt(0, _c.set(0xffffff)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m;
}

export class Gadgets {
  constructor(game, scene) {
    this.game = game; this.zones = []; this.discos = []; this.beams = []; this.iced = new Set(); this.tiny = new Set(); this.noise = [];
    this.flames = inst(scene, new THREE.LatheGeometry([[0.3, 0], [0.5, 0.16], [0.42, 0.42], [0.2, 0.72], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 6), FLAMES * ZONES, {});
    this.puffs = inst(scene, new THREE.IcosahedronGeometry(0.5, 1), 9 * ZONES, { transparent: true, opacity: 0.34, depthWrite: false });
    this.scorch = inst(scene, new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), ZONES, { transparent: true, opacity: 0.5, depthWrite: false });
    this.balls = inst(scene, new THREE.IcosahedronGeometry(0.5, 2), DISCOS, {});
    { // mirror tiles: every facet its own shade
      const g = this.balls.geometry, n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i += 3) { const v = 0.35 + ((i * 0.618034 / 3) % 1) * 0.65; for (let k = 0; k < 3; k++) a.set([v, v, Math.min(1, v * 1.12)], (i + k) * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.balls.material.vertexColors = true;
    }
    this.lines = inst(scene, new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), BEAMS, {});
    this.ice = inst(scene, new THREE.BoxGeometry(1, 1, 1), 16, { transparent: true, opacity: 0.5, depthWrite: false });
    hooks.burst = (p, f) => this.burst(p, f);
    const prev = hooks.hitFighter;
    hooks.hitFighter = (p, f) => { if (prev) prev(p, f); this.onShot(p, f); strike(p, f); };
    hooks.plow = (p, b) => { if (b.isPin) play('thunk', b.pos, 0.6); };
    const strike = (p, f) => { if (p.cfg.plow && f && ++p.pins >= 2 && p.owner === game.player) { impact(p.pos.clone().addScaledVector(UP, 1.5), 0xffc524, p.pins === 2 ? 'SPLIT!' : 'STRIKE!', 1.6); if (p.pins === 3) game.screens.play('strike', { pri: 3 }); } };
    hitHooks.push((f, h) => {   // hit an ice block with a fist or a sword and it goes everywhere
      if (!h.melee || !this.iced.has(f)) return;
      this.thaw(f); f.stunT = 0; f.health = Math.max(0, f.health - 16);
      impact(mid(f, _p).clone(), 0xbff4ff, 'SHATTERED!', 1.4); play('pop', f.feet(), 1); if (game.juice) game.juice.burst(mid(f, _p), 0xbff4ff, 22, 9, { size: 0.12, life: 0.6, colors: [0xbff4ff, 0xffffff, 0x6fd6ff] });
    });
  }

  // ---------------------------------------------------------------- what a special round does when it lands
  burst(p, f) {
    const at = p.pos.clone(), kind = p.cfg.burst, now = p.now;
    if (kind === 'fire') {
      if (f) f.hit({ damage: p.cfg.damage * p.damageMul, base: 2, growth: 2, dir: p.vel.clone().normalize(), point: at, source: p.owner, trajectoryAction: p.trajectoryAction, time: now });
      this.zone('fire', at, 3.3, 6.5, p.team, p.owner, now); impact(at, 0xff7a1a, 'FWOOSH!', 1.3); play('fire', at, 1);
    } else if (kind === 'spore') {
      if (f) f.hit({ damage: p.cfg.damage * p.damageMul, base: 5, growth: 3, dir: p.vel.clone().normalize(), point: at, source: p.owner, time: now });
      this.zone('spore', at, 2.4, 4, p.team, p.owner, now); impact(at, 0xb6ff4d, 'PLOP!', 0.9); play('pop', at, 0.8);
    } else if (kind === 'bees') {
      if (f) f.hit({ damage: p.cfg.damage * p.damageMul, base: 3, growth: 2, dir: p.vel.clone().normalize(), point: at, source: p.owner, time: now });
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2, b = spawn(BEE, at.clone().addScaledVector(UP, 0.4), _d.set(Math.cos(a) * 7, 7 + i % 2 * 3, Math.sin(a) * 7), p.team, p.owner, now);
        b.bee = true; const t = this.near(at, p.team, 26, i); if (t) { const v = b.vel.clone(); b.command(mid(t, _p).clone(), t, BEE.speed, p.owner, now); b.team = p.team; b.guide.turn = 2.2 + i * 0.25; b.vel.copy(v); }
      }
      impact(at, 0xffd21f, 'BEES!!', 1.5); play('bees', at, 1);
    } else if (kind === 'disco') {
      if (this.discos.length >= DISCOS) this.discos.shift();
      const y = P.raycast(at, UP, 2.6, solid, 0.3); at.y += y ? Math.max(0, y.dist - 0.7) : 2.2;
      this.discos.push({ at, team: p.team, owner: p.owner, until: now + 6, born: now, next: now + 0.4, hue: Math.random() }); impact(at, 0xff5fe0, 'DISCO!', 1.3); play('disco', at, 1);
    }
    if (hooks.noise) hooks.noise(at, 22);
  }

  onShot(p, f) {
    const s = p.cfg.status; if (!s || !soft(f)) return;
    const now = p.now;
    if (s === 'chill') {
      f.chill = now < (f.chillT || 0) ? (f.chill || 0) + 1 : 1; f.chillT = now + 2.4; f.vel.multiplyScalar(0.55);
      if (f.chill >= 4 && !this.iced.has(f)) this.freeze(f, f === this.game.player ? 0.7 : 1.9, now);
    } else if (s === 'shrink') this.shrink(f, now);
  }
  freeze(f, secs, now) {
    f.chill = 0; f.iceT = now + secs; this.iced.add(f); if (f === this.game.player) { f.t.hitstunUntil = now + secs; f.vel.multiplyScalar(0.1); } else { stun(f, secs, now); f.vel.set(0, Math.min(0, f.vel.y), 0); }
    impact(mid(f, _p).clone().setY(f.feet().y + 2.1), 0xbff4ff, f === this.game.player ? 'FROZEN!' : 'FROZEN! PUNCH IT!', 1.2); play('ice', f.feet(), 1);
  }
  thaw(f) { this.iced.delete(f); f.iceT = 0; }
  shrink(f, now) {
    const fresh = !this.tiny.has(f); f.tinyT = now + (f === this.game.player ? 4 : 7); if (!fresh) return;
    this.tiny.add(f); f.fullWeight = f.weight; f.weight *= 0.5; f.dealMul = 0.5;
    if (f !== this.game.player) { f.fullHeight = f.height; f.height *= 0.5; if (f.root.scale) f.root.scale.setScalar(0.5); }   // the player's view never shrinks: that way lies puking
    impact(mid(f, _p).clone(), 0xc58bff, f === this.game.player ? 'YOU\'RE TINY!' : 'SHRUNK!', 1.2); play('shrink', f.feet(), 1);
  }
  grow(f) {
    this.tiny.delete(f); f.weight = f.char?.weight ?? f.fullWeight; f.dealMul = 1;
    if (f !== this.game.player) { f.height = f.fullHeight; if (f.root.scale) f.root.scale.setScalar(1); }
  }

  // ---------------------------------------------------------------- lightning + horn (instant weapons)
  zap(origin, dir, team, owner, now, range = 24) {
    let from = origin.clone(), first = this.cone(origin, dir, team, range, 0.9), done = new Set(), n = 0;
    if (!first) {
      const h = P.raycast(origin, dir, range, solid, 0.5), end = h ? h.point : origin.clone().addScaledVector(dir, range * 0.6); this.arc(from, end, 0x8fe3ff, now); return 0;
    }
    for (let f = first; f && n < 5; n++) {
      done.add(f); const c = mid(f, new THREE.Vector3()); this.arc(from, c, n % 2 ? 0xfff27a : 0x8fe3ff, now);
      f.hit({ damage: 7 - n, base: 2, growth: 2, knockbackScale: 0.5, dir: c.clone().sub(from).normalize(), point: c.clone(), source: owner, time: now });
      from = c; let best = 81; f = null;
      for (const g of fighters) { if (done.has(g) || g.team === team || !live(g)) continue; const d = mid(g, _p).distanceToSquared(c); if (d < best) { best = d; f = g; } }
    }
    if (n >= 3) impact(from.clone().addScaledVector(UP, 1), 0x8fe3ff, `CHAIN x${n}!`, 1.2);
    return n;
  }
  /** AIRHORN: everyone in front gets blown back, and every bullet in front becomes yours. */
  honk(origin, dir, team, owner, now) {
    let turned = 0, hit = 0;
    for (const p of projectiles) {
      if (p.state !== 'flying' || p.team === team || p.vortex || p.mine || p.orbit || p.rider) continue;
      _d.copy(p.pos).sub(origin); const d = _d.length(); if (d > 17 || _d.dot(dir) < d * 0.55) continue;
      p.guide = null; p.redirect(dir.clone().multiplyScalar(Math.max(26, p.vel.length() * 1.25)), team, owner, now); turned++;
    }
    for (const f of [...fighters]) {
      if (f.team === team || !live(f)) continue; const c = mid(f, _p), d = _d.copy(c).sub(origin).length(); if (d > 13 || _d.dot(dir) < d * 0.7) continue;
      const k = 1 - d / 15; f.hit({ damage: 5 * k + 1, base: 15 * k + 4, growth: 4, dir: dir.clone().setY(Math.max(0.3, dir.y)), point: c.clone(), source: owner, time: now }); if (f.deafen) f.deafen(now); hit++;
    }
    impact(origin.clone().addScaledVector(dir, 2.4), 0xff4d4d, turned ? `HOOONK! ${turned} RETURNED` : 'HOOONK!', 1.5); play('honk', origin, 1); if (hooks.noise) hooks.noise(origin, 60);
    return { turned, hit };
  }

  // ---------------------------------------------------------------- helpers
  near(at, team, range, skip = 0) {
    const list = fighters.filter((f) => f.team !== team && live(f) && !f.isCore && f.feet().distanceTo(at) < range).sort((a, b) => a.feet().distanceToSquared(at) - b.feet().distanceToSquared(at));
    return list.length ? list[skip % list.length] : null;
  }
  cone(o, dir, team, range, dot) {
    let best = null, bs = 0;
    for (const f of fighters) {
      if (f.team === team || !live(f)) continue; const c = mid(f, _p), d = _d.copy(c).sub(o).length(); if (d > range || d < 0.2) continue;
      const k = _d.dot(dir) / d; if (k < dot || P.raycast(o, _d.divideScalar(d).clone(), d - 0.8, solid, 0.4)) continue; const s = k - d / range * 0.12; if (s > bs) { bs = s; best = f; }
    }
    return best;
  }
  beam(a, b, color, now, secs = 0.12, w = 0.05) { if (this.beams.length >= BEAMS) this.beams.shift(); this.beams.push({ a: a.clone(), b: b.clone(), color, t0: now, until: now + secs, w }); }
  arc(a, b, color, now) {
    const n = Math.min(7, Math.max(2, Math.round(a.distanceTo(b) / 2))); let from = a.clone();
    for (let i = 1; i <= n; i++) { const to = a.clone().lerp(b, i / n); if (i < n) to.add(_d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.3)); this.beam(from, to, color, now, 0.18, 0.07); from = to; }
  }
  /** Set the floor on fire (or cover it in spores). Finds the ground under `at`. */
  zone(kind, at, r, secs, team, owner, now) {
    const hit = P.raycast(at.clone().addScaledVector(UP, 0.6), DOWN, 9, solid, 0.25); if (!hit) return null;
    if (this.zones.length >= ZONES) this.zones.shift();
    const z = { kind, pos: hit.point.clone(), r, born: now, until: now + secs, team, owner, next: now + 0.15, seed: Math.random() * 50 }; this.zones.push(z); return z;
  }

  // ---------------------------------------------------------------- per frame
  tick(dt, now) {
    let nf = 0, np = 0, ns = 0;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i], fire = z.kind === 'fire'; if (now > z.until) { this.zones.splice(i, 1); continue; }
      const k = Math.min(1, (now - z.born) / 0.25, (z.until - now) / 0.7);
      if (now >= z.next) {
        z.next = now + 0.4;
        for (const f of [...fighters]) {
          if (f.team === z.team || !live(f)) continue; const p = f.feet(), dy = p.y - z.pos.y; if (dy < -1.2 || dy > (fire ? 1.7 : 2.4) || Math.hypot(p.x - z.pos.x, p.z - z.pos.z) > z.r) continue;
          f.hit({ dot: true, kind: z.kind, damage: fire ? 2.4 : 1.5, base: 0, growth: 0, knockbackScale: 0, dir: UP, point: mid(f, _p).clone(), source: z.owner && z.owner.team !== f.team ? z.owner : null, time: now });
        }
        if (fire && Math.random() < 0.35) play('crackle', z.pos, 0.5);
      }
      this.scorch.setMatrixAt(ns, _m.compose(_p.copy(z.pos).setY(z.pos.y + 0.03), _q.identity(), _s.setScalar(z.r * k))); this.scorch.setColorAt(ns++, _c.set(fire ? 0x3a0f05 : 0x3d5a16));
      for (let j = 0; j < (fire ? FLAMES : 9); j++) {
        const a = j * 2.399963 + z.seed, rr = Math.sqrt((j + 0.5) / (fire ? FLAMES : 9)) * z.r * 0.9, w = Math.sin(now * (9 + j % 4) + j * 1.7 + z.seed);
        _p.set(z.pos.x + Math.cos(a) * rr, z.pos.y, z.pos.z + Math.sin(a) * rr);
        if (fire) { const core = j % 3 === 0, h = (0.55 + 0.75 * ((j * 7) % 5) / 5 + w * 0.3) * k * (core ? 0.6 : 1), fw = (core ? 0.34 : 0.5 + 0.1 * w) * k; this.flames.setMatrixAt(nf, _m.compose(_p, _q.setFromEuler(_e.set(w * 0.16, now * 3 + j, Math.sin(now * 6 + j) * 0.2)), _s.set(fw, h * 1.35, fw))); this.flames.setColorAt(nf++, _c.setHSL(core ? 0.14 : 0.015 + 0.065 * ((j % 4) / 4) + w * 0.01, 1, core ? 0.72 : 0.52)); }
        else { _p.y += 0.6 + ((now * 0.35 + j * 0.23) % 1) * 1.3; this.puffs.setMatrixAt(np, _m.compose(_p, _q.identity(), _s.setScalar((1.1 + w * 0.15) * k))); this.puffs.setColorAt(np++, _c.setHSL(0.24 + (j % 3) * 0.02, 0.85, 0.6)); }
      }
    }
    // disco balls: spin, and laser whoever is dancing nearby
    let nb = 0;
    for (let i = this.discos.length - 1; i >= 0; i--) {
      const b = this.discos[i]; if (now > b.until) { impact(b.at, 0xff5fe0, 'LAST SONG', 0.8); play('pop', b.at, 0.5); this.discos.splice(i, 1); continue; }
      const k = Math.min(1, (now - b.born) / 0.2);
      this.balls.setMatrixAt(nb, _m.compose(b.at, _q.setFromAxisAngle(UP, now * 2.6), _s.setScalar(1.05 * k))); this.balls.setColorAt(nb++, _c.setHSL((now * 0.4 + b.hue) % 1, 0.55, 0.8));
      if (now < b.next) continue; b.next = now + 0.35;
      for (let j = 0; j < 3; j++) { const a = now * 5 + j * 2.1; this.beam(b.at, _p.set(b.at.x + Math.cos(a) * 5, b.at.y - 2.6, b.at.z + Math.sin(a) * 5), _c.setHSL((now * 0.7 + j / 3) % 1, 1, 0.6).getHex(), now, 0.25, 0.03); }
      const f = this.near(b.at, b.team, 15, Math.floor(now * 3)); if (!f) continue; const c = mid(f, new THREE.Vector3()), to = c.clone().sub(b.at), d = to.length();
      if (P.raycast(b.at, to.divideScalar(d), d - 0.8, solid, 0.4)) continue;
      this.beam(b.at, c, 0xffffff, now, 0.16, 0.09); play('pew', b.at, 0.35); f.hit({ damage: 1.7, base: 1, growth: 1, knockbackScale: 0.12, dir: to, point: c, source: b.owner, time: now });
    }
    let nl = 0;
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i]; if (now > b.until || now < b.t0 - 1) { this.beams.splice(i, 1); continue; }
      const k = (b.until - now) / (b.until - b.t0), len = _d.copy(b.b).sub(b.a).length(); if (len < 0.01) continue;
      this.lines.setMatrixAt(nl, _m.compose(b.a, _q.setFromUnitVectors(_p.set(0, 0, 1), _d.divideScalar(len)), _s.set(b.w * k, b.w * k, len))); this.lines.setColorAt(nl++, _c.set(b.color));
    }
    let ni = 0;
    for (const f of this.iced) {
      if (now > f.iceT || !live(f) || f.health <= 0) { this.thaw(f); continue; }
      if (f === this.game.player || ni >= 16) continue; const h = f.height || 1.8;
      f.vel.x *= 0.8; f.vel.z *= 0.8; this.ice.setMatrixAt(ni, _m.compose(_p.copy(f.feet()).setY(f.feet().y + h * 0.55), _q.setFromAxisAngle(UP, 0.4), _s.set(h * 0.75, h * 1.2, h * 0.75))); this.ice.setColorAt(ni++, _c.set(0x9feaff));
    }
    for (const f of this.tiny) if (now > f.tinyT || f.health <= 0) this.grow(f);
    for (const [m, n] of [[this.flames, nf], [this.puffs, np], [this.scorch, ns], [this.balls, nb], [this.lines, nl], [this.ice, ni]]) {
      m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    }
  }
  clear() {
    this.zones.length = this.discos.length = this.beams.length = 0; for (const f of [...this.tiny]) this.grow(f); for (const f of [...this.iced]) this.thaw(f);
    for (const m of [this.flames, this.puffs, this.scorch, this.balls, this.lines, this.ice]) { m.count = 0; m.visible = false; }
  }
}
