// SPRAY PAINT. Hold the trigger to draw on anything, tap it to slap a sticker down. Big faded pictures on walls are graffiti spots:
// spray them in to claim them.
import * as THREE from '../vendor/three.module.min.js?v=12252308';
import * as P from './physics.js?v=12252308';
import { sprayAtlas, artTexture, ART, NEON, STICKERS } from './murals.js?v=12252308';
import { fighters, stun } from './combat.js?v=12252308';
import { impact } from './fx.js?v=12252308';
import { play } from './sfx.js?v=12252308';

const V = (x, y, z) => new THREE.Vector3(x, y, z), MAX = 900, REACH = 11, GX = 16, GY = 12, UP = V(0, 1, 0);
export const tags = [];
export const resetTags = () => { for (const t of tags) { t.mesh.material.uniforms.mask.value.dispose(); t.mesh.material.dispose(); } tags.length = 0; };
const time = { value: 0 };
/** A graffiti spot flat on a wall. n = the way the wall faces. */
export function tagSpot(scene, pos, n, w, art) {
  const h = w * 0.75, data = new Uint8Array(GX * GY), mask = new THREE.DataTexture(data, GX, GY, THREE.RedFormat); mask.magFilter = mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { art: { value: artTexture(art) }, mask: { value: mask }, t: time, done: { value: 0 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D art, mask; uniform float t, done; varying vec2 u;
      float h(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9, 78.2))) * 43758.5); }
      void main() { vec4 c = texture2D(art, u); float m = max(done, smoothstep(0.34, 0.52, texture2D(mask, u).r + (h(u * vec2(200.0, 150.0)) - 0.5) * 0.22)); vec2 e = min(u, 1.0 - u); float edge = step(min(e.x * 1.333, e.y), 0.022) * step(0.5, fract((u.x + u.y) * 14.0 - t * 0.6)); float g = dot(c.rgb, vec3(0.3, 0.6, 0.1)); vec4 ghost = vec4(mix(vec3(0.35, 0.9, 1.0) * g * 1.4, vec3(1.0, 0.75, 0.15), edge), max(0.3, edge) * (0.8 + 0.2 * sin(t * 4.0)));
        gl_FragColor = mix(ghost, vec4(c.rgb, 1.0), m); #include <colorspace_fragment>
      }`.replace('m); #include', 'm);\n#include') });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.copy(pos).addScaledVector(n, 0.03); m.lookAt(m.position.clone().add(n)); m.userData.keep = true; m.renderOrder = 1; scene.add(m); tags.push({ pos: pos.clone(), n: n.clone(), right: V(1, 0, 0).applyQuaternion(m.quaternion), w, h, art, data, mask, mesh: m, got: 0, done: false }); return m;
}
const _p = V(0, 0, 0), _n = V(0, 0, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = V(1, 1, 1), _c = new THREE.Color(), Z = V(0, 0, 1);
export class Paint {
  constructor(game) { this.game = game; this.i = 0; this.color = 0; this.sticker = 0; this.im = null; this.last = V(0, 0, 0); this.lastT = -9; this.t0 = -9; this.hitN = V(0, 1, 0); this.live = false; }
  build() {
    const g = new THREE.PlaneGeometry(1, 1); this.cell = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); g.setAttribute('cell', this.cell);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { map: { value: sprayAtlas() } }, vertexShader: 'attribute float cell; varying vec2 u; varying vec3 c; void main() { u = (uv + vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0))) / 4.0; c = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform sampler2D map; varying vec2 u; varying vec3 c; void main() { vec4 t = texture2D(map, u); if (t.a < 0.03) discard; gl_FragColor = vec4(t.rgb * c, t.a);\n#include <colorspace_fragment>\n}' });
    this.im = new THREE.InstancedMesh(g, mat, MAX); this.im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); this.im.count = 0; this.im.frustumCulled = false; this.im.renderOrder = 2; this.im.userData.keep = true; this.game.scene.add(this.im);
  }
  reset() { if (this.im) this.im.count = 0; this.i = 0; this.live = false; this.claimed = 0; }
  put(p, n, size, cell, color, spin, tall = 1) {
    if (!this.im) this.build(); const i = this.i++ % MAX; this.im.count = Math.min(MAX, Math.max(this.im.count, i + 1)); const up = Math.abs(n.y) > 0.9 ? this.game.player.headFlat(V(0, 0, 0)) : UP.clone(); up.addScaledVector(n, -up.dot(n)).normalize(); const r = V(0, 0, 0).crossVectors(up, n); _q.setFromRotationMatrix(_m.makeBasis(r, up, n)); if (spin) _q.multiply(_q2.setFromAxisAngle(Z, spin));
    _m.compose(_p.copy(p).addScaledVector(n, 0.012 + (i % 40) * 0.0004), _q, _s.set(size, size * tall, 1)); this.im.setMatrixAt(i, _m); this.im.setColorAt(i, _c.set(color)); this.cell.setX(i, cell); this.im.instanceMatrix.needsUpdate = this.im.instanceColor.needsUpdate = this.cell.needsUpdate = true;
  }
  /** One puff out of the can. */
  spray(from, dir, now) {
    const g = this.game, pl = g.player; if (!this.live) { this.live = true; this.t0 = now; this.color = (this.color + 1) % NEON.length; this.joined = false; this.tagged = false; this.hit = false; } this.lastT = now; const col = NEON[this.color];
    if (Math.random() < 0.6) g.juice.burst(from.clone().addScaledVector(dir, 0.25), new THREE.Color(col).getHex(), 2, 3, { size: 0.05, life: 0.25 }); if (now > (this.hissT || 0)) { this.hissT = now + 0.16; play('swish', from, 0.18); }
    const wall = P.raycast(from, dir, REACH, (c) => c.active !== false && !c.tags.projectile && !c.tags.body, 0.12), far = wall ? wall.dist : REACH;
    for (const f of fighters) { if (f === pl || f.team === pl.team || !f.feet || f.isBoss || f.health <= 0) continue; const to = _n.copy(f.feet()).setY(f.feet().y + (f.height || 1.7) * 0.6).sub(from), d = to.dot(dir); if (d < 0 || d > Math.min(far, 8) || to.addScaledVector(dir, -d).length() > 0.7) continue;
      f.hit({ damage: 0.8, base: 0.2, growth: 0, dir: dir.clone(), point: f.feet().clone().setY(f.feet().y + 1.3), source: pl, team: pl.team, time: now }); if (now > (f.paintT || 0)) { f.paintT = now + 1.6; stun(f, 0.6, now); impact(f.feet().clone().setY(f.feet().y + 2), new THREE.Color(col).getHex(), 'PAINTED!', 1.2); g.juice.burst(f.feet().clone().setY(f.feet().y + 1.5), new THREE.Color(col).getHex(), 18, 5, { size: 0.18, life: 0.6 }); } return; }
    if (!wall || !wall.col.map || wall.col.dynamic || wall.col.tags.trampoline || wall.col.tags.lava) { this.joined = false; return; }
    const h = P.overlapSphere(wall.point, 0.14, (c) => c === wall.col); if (!h) return; const n = this.hitN.copy(h.n), at = wall.point.clone().addScaledVector(n, h.depth - 0.14); this.hit = true;
    for (const t of tags) { const q = _p.copy(at).sub(t.pos); if (t.n.dot(n) < 0.8 || Math.abs(q.dot(t.n)) > 0.5) continue; const x = q.dot(t.right), y = q.y; if (Math.abs(x) > t.w / 2 + 0.3 || Math.abs(y) > t.h / 2 + 0.3) continue; this.tagged = true; if (!t.done) this.fill(t, x, y, now); return; }
    g.party.splash(at, n, this.color);
    const size = 0.34 + far * 0.055, gap = this.joined ? at.distanceTo(this.last) : 0, steps = this.joined && gap < 2.2 && this.lastN.dot(n) > 0.9 ? Math.min(8, Math.floor(gap / (size * 0.3))) : 1; if (this.joined && gap < size * 0.22) return;
    for (let i = 1; i <= Math.max(1, steps); i++) this.put(steps > 1 ? V(0, 0, 0).lerpVectors(this.last, at, i / steps) : at, n, size * (0.9 + Math.random() * 0.2), Math.floor(Math.random() * 3), col, Math.random() * 6); if (Math.abs(n.y) < 0.4 && Math.random() < 0.1) this.put(at.clone().setY(at.y - size * 0.7), n, size * 0.8, 3, col, 0, 1 + Math.random() * 1.2);
    this.last.copy(at); this.lastN = n.clone(); this.joined = true;
  }
  fill(t, x, y, now) {
    const cx = (x / t.w + 0.5) * GX, cy = (y / t.h + 0.5) * GY, r = Math.max(2.2, 1.25 / t.w * GX); let n = 0; for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy), k = j * GX + i; if (d < r) t.data[k] = Math.max(t.data[k], 255 * Math.min(1, (r - d) / 0.8)); if (t.data[k] > 120) n++; } t.mask.needsUpdate = true; t.got = n / (GX * GY);
    if (t.got > 0.8) this.claim(t, now);
  }
  claim(t, now) {
    const g = this.game, pl = g.player; t.done = true; t.mesh.material.uniforms.done.value = 1; const n = tags.filter((q) => q.done).length; g.juice.burst(t.pos.clone().addScaledVector(t.n, 0.5), 0xffc524, 46, 10, { size: 0.24, life: 1, colors: [0xee1068, 0xffc524, 0x39e6ff, 0x5bff7a] }); play('overdrive', null, 0.8); pl.health = Math.min(pl.maxHealth, pl.health + 20); pl.addBoost(50); g.outfits.style(20); g.modes.say(ART[t.art].name, '#ffc524', 1.8, `TAGGED ${n} OF ${tags.length} · +20 HP`);
    if (n === tags.length) { g.screens.play('win', { pri: 4, text: 'ALL CITY!' }); g.loot.drop(pl.pos.clone().addScaledVector(pl.headFlat(V(0, 0, 0)), 3).setY(pl.pos.y + 1.2), 3); const o = g.overdrive; o.meter = 100; o.until = o.now + 8; g.modes.say('ALL CITY!', '#5bff7a', 2.5, 'THE WHOLE PLACE IS YOURS. OPEN THE BOX'); }
  }
  tick(now) {
    time.value = now; if (!this.live || now - this.lastT < 0.12) return; this.live = false;
    if (this.hit && !this.tagged && this.lastT - this.t0 < 0.13 && this.lastN) { this.put(this.last, this.lastN, 1.9, 4 + this.sticker++ % STICKERS.length, '#ffffff', (Math.random() - 0.5) * 0.5); play('pop', this.last, 0.6); this.game.outfits.style(1); }   // quick tap = sticker
  }
}
