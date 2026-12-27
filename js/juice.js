// JUICE: the OOMPH layer. Pooled particles (sparks, debris, dust, speed lines), shockwave rings, flashes, hit-stop,
// slow-mo for big shots, haptics, and the stuff that makes stage pieces move when you hit them hard enough.
//   - every landed hit: sparks + ring; heavy hits add hit-stop (world freezes for a few frames) + OOMPH sound
//   - EPIC projectiles (thrown/swatted back, flying 1.3 s+, 2+ ricochets, or charged) glow with an ember trail, and
//     when one is about to hit an enemy the world drops into slow motion; the hit is a full OOMPH
//   - ricochets spark; hard ricochets / blasts SHOVE moving platforms, floaters, loose asteroids
//   - explosions: flash + double shockwave + debris; hard landings: dust ring; going fast: speed lines
import * as THREE from '../vendor/three.module.min.js?v=12270555';
import { GEO } from './gfx.js?v=12270555';
import { hooks, active as projectiles } from './projectiles.js?v=12270555';
import { fighters, hitHooks } from './combat.js?v=12270555';
import { movers, moverOf, pushMover } from './world.js?v=12270555';
import * as P from './physics.js?v=12270555';
import { play } from './sfx.js?v=12270555';
import { impact } from './fx.js?v=12270555';

const N = 420;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0);

export class Juice {
  constructor(game, scene) {
    this.game = game; this.scene = scene;
    // particles: one instanced mesh, unlit, coloured per instance
    this.im = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: `varying vec2 vP; varying vec3 vC;
        void main() { vP = position.xy; vC = instanceColor; vec4 c = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
          vec3 y = (modelViewMatrix * vec4(instanceMatrix[1].xyz, 0.0)).xyz; float w = length(instanceMatrix[0].xyz), l = length(y);
          vec3 up = l > w * 1.02 ? y / l : vec3(0.0, 1.0, 0.0), side = cross(up, normalize(c.xyz)); float k = length(side); side = k > 0.05 ? side / k : vec3(1.0, 0.0, 0.0);
          c.xyz += side * position.x * w + up * position.y * l * 0.9; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `varying vec2 vP; varying vec3 vC; void main() { float r = length(vP); if (r > 1.0) discard; float hot = max(vC.r, max(vC.g, vC.b));
          gl_FragColor = vec4(mix(vC, vec3(1.0), smoothstep(0.5, 0.0, r) * 0.8 * step(0.35, hot)), 1.0 - smoothstep(0.35, 1.0, r));
          #include <colorspace_fragment>
        }` }), N);
    this.im.frustumCulled = false; this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ps = [];
    for (let i = 0; i < N; i++) { this.ps.push({ life: 0, max: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 0.1, grav: 0, drag: 0, q: new THREE.Quaternion(), stretch: 0 }); this.im.setMatrixAt(i, _m.makeScale(0, 0, 0)); this.im.setColorAt(i, _c.set(0xffffff)); }
    scene.add(this.im); this.next = 0;
    // shockwave rings + flashes
    this.rings = []; this.flashes = [];
    for (let i = 0; i < 16; i++) {
      const r = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
      r.visible = false; scene.add(r); this.rings.push({ m: r, t: 1, dur: 0.4, size: 3 });
    }
    for (let i = 0; i < 8; i++) {
      const f = new THREE.Mesh(GEO.lowSphere, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: THREE.AdditiveBlending }));
      f.visible = false; scene.add(f); this.flashes.push({ m: f, t: 1, dur: 0.18, size: 2 });
    }
    this.ri = 0; this.fi = 0; this.slowReady = 0; this.trailT = 0; this.lineT = 0; this.shakeAmt = 0;
    this.hook();
  }

  // ---------------------------------------------------------------- primitives
  spawn(pos, vel, color, size, life, { grav = 0, drag = 1.5, stretch = 0 } = {}) {
    const p = this.ps[this.next], i = this.next; this.next = (this.next + 1) % N;
    p.pos.copy(pos); p.vel.copy(vel); p.size = size; p.life = life; p.max = life; p.grav = grav; p.drag = drag; p.stretch = stretch;
    if (stretch) p.q.setFromUnitVectors(_up, _v.copy(vel.lengthSq() > 1e-6 ? vel : _up).normalize()); else p.q.setFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, 0));
    this.im.setColorAt(i, _c.set(color)); this.im.instanceColor.needsUpdate = true;
  }
  burst(pos, color, n, speed, { size = 0.07, life = 0.45, grav = 9, up = 0, dir = null, spread = 1, stretch = 0.6, colors = null } = {}) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.35 + Math.random() * 0.8));
      if (dir) v.lerp(dir.clone().multiplyScalar(speed), 1 - spread);
      v.y += up;
      this.spawn(pos, v, colors ? colors[i % colors.length] : color, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.7), { grav, stretch });
    }
  }
  ring(pos, normal, color, size, dur = 0.4) {
    const r = this.rings[this.ri]; this.ri = (this.ri + 1) % this.rings.length;
    r.m.position.copy(pos); r.m.lookAt(_v.copy(pos).add(normal)); r.m.material.color.set(color); r.m.visible = true; r.t = 0; r.dur = dur; r.size = size;
  }
  flash(pos, color, size, dur = 0.18) {
    const f = this.flashes[this.fi]; this.fi = (this.fi + 1) % this.flashes.length;
    f.m.position.copy(pos); f.m.material.color.set(color); f.m.visible = true; f.t = 0; f.dur = dur; f.size = size;
  }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  rumble(a, ms) { const h = this.game.hands; if (h) { h.left.pulse(a, ms); h.right.pulse(a, ms); } }

  /** The full OOMPH: flash, double shockwave, debris, hit-stop, sub-bass, both hands rumble. power ~ 0..1+ */
  oomph(pos, color, power = 1) {
    const k = Math.min(1.6, power);
    this.flash(pos, 0xffffff, 1.2 + k * 1.5, 0.12);
    this.flash(pos, color, 2 + k * 2.5, 0.3);
    const cam = this.game.camera.getWorldPosition(new THREE.Vector3());
    this.ring(pos, cam.clone().sub(pos).normalize(), color, 3 + k * 4, 0.35);
    this.ring(pos, _up, 0xffffff, 4 + k * 5, 0.5);
    this.burst(pos, color, Math.round(18 + 22 * k), 9 + 10 * k, { size: 0.09, life: 0.6, grav: 12, colors: [color, 0xffffff, 0xffd23a] });
    this.game.hitStop(0.05 + 0.05 * k);
    play('oomph', pos, 0.6 + 0.4 * k);
    this.rumble(0.6 + 0.4 * Math.min(1, k), 140);
    this.shake(0.06 + 0.06 * k);
  }

  // ---------------------------------------------------------------- wiring into the game's events
  hook() {
    const g = this.game;
    hitHooks.push((f, h, kb) => {
      if (!h.point) return;
      const col = kb > 18 ? 0xff5a2a : kb > 9 ? 0xffd23a : 0xffffff;
      this.burst(h.point, col, kb > 9 ? 14 : 7, 5 + kb * 0.3, { size: 0.06, dir: h.dir || null, spread: 0.6, colors: [col, 0xffffff] });
      this.ring(h.point, h.dir || _up, col, 0.8 + kb * 0.06, 0.25);
      if (kb > 16 && !this.bigHitLock) this.oomph(h.point, col, (kb - 10) / 20);
      else if (kb > 9) g.hitStop(0.035);
    });
    hooks.hitFighter = (p, f) => {
      if (!p.epic) return;
      this.bigHitLock = true; setTimeout(() => { this.bigHitLock = false; }, 0);
      this.oomph(p.pos.clone(), p.cfg.color, 0.7 + p.power / 60);
      impact(p.pos.clone(), p.cfg.color, p.bounces >= 2 ? 'RICOCHET!!' : p.thrown ? 'RETURN TO SENDER!' : 'BULLSEYE!', 1.5);
      g.bulletTime(0.5);
    };
    hooks.bounce = (p, col, n) => {
      const pw = p.power;
      this.burst(p.pos, p.cfg.color, 5 + Math.min(10, pw / 6), 4 + pw * 0.08, { size: 0.045, dir: n, spread: 0.5, life: 0.3, colors: [p.cfg.color, 0xffffff] });
      if (p.bounces >= 1) this.ring(p.pos, n, p.cfg.color, 0.5 + Math.min(2, pw / 30), 0.2);
      const mv = moverOf(col);
      if (mv && pw > 14) {
        // big ricochet into a moving/floating piece: SHOVE it
        pushMover(mv, _v.copy(p.vel).projectOnVector(n).multiplyScalar(-1).add(p.vel.clone().multiplyScalar(0.2)).setLength(pw * 4.5));
        if (pw > 30) { impact(p.pos.clone(), p.cfg.color, 'THUNK!', 1); play('thunk', p.pos, 0.9); this.ring(p.pos, n, 0xffffff, 2.5, 0.35); }
      }
    };
    hooks.explode.push((c, R, p) => {
      const color = p && p.cfg ? p.cfg.color : 0xff6a1a;
      this.flash(c, 0xffffff, R * 0.9, 0.1); this.flash(c, 0xff8a2a, R * 1.6, 0.32);
      this.ring(c, _up, 0xffd23a, R * 2.2, 0.45);
      this.ring(c, g.camera.getWorldPosition(new THREE.Vector3()).sub(c).normalize(), 0xff5a2a, R * 1.6, 0.3);
      this.burst(c, color, 30, 12, { size: 0.12, life: 0.7, grav: 14, up: 3, colors: [0xff5a2a, 0xffd23a, 0x2a2236, 0xffffff] });
      this.burst(c, 0x55505a, 10, 4, { size: 0.3, life: 1.0, grav: -1, stretch: 0 });            // smoke puffs
      const d = g.player.pos.distanceTo(c);
      if (d < R * 4) { this.rumble(Math.min(1, 1.4 - d / (R * 4)), 120); this.shake(0.08 * (1 - d / (R * 4))); }
      if (d < R * 2.2) g.hitStop(0.04);
      // blasts shove every movable piece in range
      for (const mv of movers) {
        const cc = P.colliderCenter(mv.cols[0], _v); const dd = cc.distanceTo(c);
        if (dd > R + 3) continue;
        pushMover(mv, cc.clone().sub(c).setLength((1 - dd / (R + 3)) * 260));
      }
    });
  }

  onPlayerEvent(e) {
    const pl = this.game.player;
    if (e === 'slam') {
      const k = Math.min(1, (-pl.preVy - 13) / 25);
      this.ring(pl.pos.clone().setY(pl.pos.y + 0.05), _up, 0xffffff, 2 + k * 4, 0.35);
      this.burst(pl.pos.clone().setY(pl.pos.y + 0.1), 0xd8c8a8, 14 + k * 16, 5 + k * 6, { size: 0.12, life: 0.5, grav: 6, up: 1, colors: [0xd8c8a8, 0xffffff] });
      play('slam', pl.pos, 0.5 + 0.5 * k); this.rumble(0.4 + 0.5 * k, 90); this.shake(0.03 + 0.05 * k);
    } else if (e === 'stomp') this.oomph(pl.pos.clone().setY(pl.pos.y + 0.2), 0xffd16b, 1.1);
    else if (e === 'gate' || e === 'railjump' || e === 'boostpad' || e === 'surfstrike') {
      const c = pl.center(new THREE.Vector3());
      this.burst(c, 0x3ff2ff, 18, 10, { size: 0.05, dir: pl.vel.clone().normalize().negate(), spread: 0.4, life: 0.35, grav: 0, colors: [0x3ff2ff, 0xffffff, 0xff3fa4] });
      if (e === 'gate') { this.ring(c, pl.vel.clone().normalize(), 0x3ff2ff, 5, 0.3); this.rumble(0.5, 60); }
    } else if (e === 'trampoline') this.ring(pl.pos.clone().setY(pl.pos.y + 0.1), _up, 0xff4da6, 3, 0.3);
    else if (e === 'dash' || e === 'boost') this.burst(pl.center(new THREE.Vector3()), 0xffffff, 8, 6, { size: 0.04, dir: pl.vel.clone().normalize().negate(), spread: 0.3, life: 0.25, grav: 0 });
  }

  // ---------------------------------------------------------------- per frame
  tick(dt, wdt, now) {
    const g = this.game, pl = g.player, cam = g.camera;
    // EPIC projectiles: ember trail, and slow-mo when one is about to connect
    this.trailT -= dt;
    const trail = this.trailT <= 0; if (trail) this.trailT = 0.025;
    for (const p of projectiles) {
      if (p.state !== 'flying' || !p.epic) continue;
      if (trail) this.spawn(p.pos, _v.set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2), Math.random() < 0.5 ? p.cfg.color : 0xffd23a, 0.06 + p.radius * 0.5, 0.35, { drag: 2 });
      if (p.slowDone || now < this.slowReady || p.owner !== pl) continue;
      for (const f of fighters) {
        if (f === pl || f.team === p.team || (f.root && f.root.visible === false)) continue;
        const to = _v.copy(f.feet()).setY(f.feet().y + (f.height || 1.6) * 0.5).sub(p.pos); const d = to.length();
        const sp = p.vel.length(); if (d > 6 || d / sp > 0.35) continue;
        if (p.vel.dot(to) < 0.85 * sp * d) continue;
        p.slowDone = true; this.slowReady = now + 1.2;
        g.bulletTime(0.55); play('slowin', p.pos, 0.8); this.rumble(0.3, 200);
        this.ring(p.pos, p.vel.clone().normalize(), p.cfg.color, 1.5, 0.5);
        break;
      }
    }
    // speed lines: streaks parked in the air ahead of you, so you blast through them
    const v = pl.vel, spd = v.length();
    if (spd > 17 && !g.inLobby && !(g.commander && g.commander.menu)) {
      this.lineT -= dt;
      const rate = 0.05 * 17 / spd;
      while (this.lineT <= 0) {
        this.lineT += rate;
        const dir = _v.copy(v).normalize();
        const side = new THREE.Vector3().crossVectors(dir, _up); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
        const up = new THREE.Vector3().crossVectors(side, dir).normalize();
        const a = Math.random() * Math.PI * 2, r = 1.4 + Math.random() * 2.6;
        const at = pl.center(new THREE.Vector3()).addScaledVector(dir, 6 + spd * 0.25).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
        this.spawn(at, dir.clone().multiplyScalar(-0.001), spd > 32 ? 0x3ff2ff : 0xffffff, 0.022, 0.4, { drag: 0, stretch: 1 + spd * 0.05 });
      }
    }
    // particles
    for (let i = 0; i < N; i++) {
      const p = this.ps[i];
      if (p.life <= 0) continue;
      p.life -= wdt;
      if (p.life <= 0) { this.im.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; }
      p.vel.y -= p.grav * wdt; p.vel.multiplyScalar(Math.max(0, 1 - p.drag * wdt)); p.pos.addScaledVector(p.vel, wdt);
      const k = p.life / p.max, s = p.size * (0.3 + 0.7 * k);
      if (p.stretch) _s.set(s, s * (p.stretch > 1 ? p.stretch * 10 * k : 1 + p.vel.length() * 0.05) , s); else _s.setScalar(s);
      this.im.setMatrixAt(i, _m.compose(p.pos, p.q, _s));
    }
    this.im.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) {
      if (r.t >= 1) continue;
      r.t += wdt / r.dur; if (r.t >= 1) { r.m.visible = false; continue; }
      const e = 1 - (1 - r.t) * (1 - r.t);
      r.m.scale.set(r.size * e, r.size * e, r.size * e * (1 - r.t) * 3 + 0.2); r.m.material.opacity = 1 - r.t;
    }
    for (const f of this.flashes) {
      if (f.t >= 1) continue;
      f.t += dt / f.dur; if (f.t >= 1) { f.m.visible = false; continue; }
      f.m.scale.setScalar(f.size * (0.4 + 0.6 * f.t)); f.m.material.opacity = (1 - f.t) * 0.9;
    }
    // camera shake: desktop only (in VR it's haptics instead: shaking your head for you = instant barf)
    if (!g.vr && this.shakeAmt > 0.001) {
      cam.position.x += (Math.random() - 0.5) * this.shakeAmt; cam.position.y += (Math.random() - 0.5) * this.shakeAmt;
    }
    this.shakeAmt *= Math.max(0, 1 - 9 * dt);
  }
}
