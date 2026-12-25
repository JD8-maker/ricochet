// Real sword shapes, shared by the one in your hand and the ones floating around the map.
// Built along +Y with the hand at the origin: bevelled blade, cutting edge, guard, wrapped grip, pommel.
import * as THREE from '../vendor/three.module.min.js?v=12252307';
import { GEO, toonVC, outlineMat } from './gfx.js?v=12252307';

const cache = new Map(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const litMat = new THREE.MeshBasicMaterial({ vertexColors: true });

class Bag {
  constructor() { this.p = []; this.n = []; this.c = []; }
  geo(g, color, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) {
    const f = g.index ? g.toNonIndexed() : g.clone(); f.applyMatrix4(_m.compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    const c = new THREE.Color(color), N = f.attributes.position.count;
    for (const v of f.attributes.position.array) this.p.push(v); for (const v of f.attributes.normal.array) this.n.push(v);
    for (let i = 0; i < N; i++) this.c.push(c.r, c.g, c.b); f.dispose(); return this;
  }
  quad(a, b, c, d, n, color) {   // wound so the front faces n
    const u = b.clone().sub(a), w = d.clone().sub(a), flip = u.cross(w).dot(n) < 0, k = new THREE.Color(color);
    for (const v of flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b); }
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeBoundingSphere(); return g;
  }
}

function shape(B) {
  let r = cache.get(B); if (r) return r;
  const s = new Bag(), lit = new Bag(), id = B.name, slab = id === 'LANE BREAKER', big = id === 'GREATSWORD' || slab, katana = id === 'KATANA', flame = id === 'FLAMEBRAND', zap = id === 'ZAP SABER' || id === 'GLOWSTICK';
  const wrap = 0x34283e, steel = 0xeef4fc, grip = big ? 0.22 : 0.15, top = 0.08 + B.len, y0 = 0.09, L = top - y0;
  s.geo(GEO.limb, wrap, 0.036, grip + 0.06, 0.036, 0, 0.06 - (grip + 0.06) / 2, 0);
  for (let i = 0; i < 5; i++) s.geo(GEO.limb, B.guard, 0.042, 0.012, 0.042, 0, 0.04 - i * (grip + 0.02) / 5, 0);
  s.geo(GEO.lowSphere, B.guard, 0.055, 0.055, 0.055, 0, -grip - 0.01, 0);
  if (B.head) {
    s.geo(GEO.limb, wrap, 0.038, B.len, 0.038, 0, 0.06 + B.len / 2, 0).geo(GEO.box, B.color, 0.26, 0.15, 0.14, 0, top, 0);
    for (const k of [-1, 1]) s.geo(GEO.limb, B.guard, 0.2, 0.05, 0.2, k * 0.15, top, 0, 0, 0, Math.PI / 2).geo(GEO.limb, steel, 0.19, 0.035, 0.19, k * 0.19, top, 0, 0, 0, Math.PI / 2);
    lit.geo(GEO.box, 0xffaa3c, 0.05, 0.16, 0.15, 0, top, 0);
  } else {
    if (katana) s.geo(GEO.limb, B.guard, 0.11, 0.016, 0.11, 0, 0.075, 0);
    else { s.geo(GEO.box, B.guard, 0.09 + B.w, 0.024, 0.03, 0, 0.078, 0); for (const k of [-1, 1]) s.geo(GEO.lowSphere, B.guard, 0.034, 0.034, 0.034, k * (0.045 + B.w / 2), 0.082, 0); }
    if (zap) {
      lit.geo(GEO.limb, new THREE.Color(B.color).lerp(new THREE.Color(0xffffff), 0.35), 0.034, L, 0.034, 0, y0 + L / 2, 0).geo(GEO.cone, 0xffffff, 0.034, 0.06, 0.034, 0, top + 0.03, 0);
      for (const y of [0.115, 0.15]) s.geo(GEO.limb, B.guard, 0.052, 0.014, 0.052, 0, y, 0);
    } else {
      const N = 18, bag = flame ? lit : s, face = B.color, edge = flame ? 0xffe278 : steel, T = Math.max(0.009, B.w * 0.15), bend = katana ? 0.075 : 0;
      const wid = (t) => t >= 1 ? 0 : B.w * 0.5 * (slab ? (t > 0.84 ? (1 - t) / 0.16 : 1) : katana ? (t > 0.86 ? (1 - t) / 0.14 : 1) : flame ? (1 + 0.28 * Math.sin(t * 19)) * Math.min(1, (1 - t) * 5) : (1 - 0.28 * t) * Math.min(1, (1 - t) * 7));
      const at = (t, u, z) => new THREE.Vector3(u + bend * t * t, y0 + L * t, z);
      for (let i = 0; i < N; i++) {
        const t0 = i / N, t1 = (i + 1) / N, w0 = wid(t0), w1 = wid(t1), z0 = T * Math.min(1, w0 / (B.w * 0.25)), z1 = T * Math.min(1, w1 / (B.w * 0.25));
        for (const z of [-1, 1]) for (const u of [-1, 1]) for (const [a, b, fa, fb, col] of [[0, 0.55, 1, 0.8, face], [0.55, 1, 0.8, 0, edge]]) {   // spine, then the ground edge
          const n = new THREE.Vector3(u * (fa - fb) * T / (B.w * 0.5 * (b - a)), 0, z).normalize();
          bag.quad(at(t0, u * w0 * a, z * z0 * fa), at(t0, u * w0 * b, z * z0 * fb), at(t1, u * w1 * b, z * z1 * fb), at(t1, u * w1 * a, z * z1 * fa), n, col);
        }
      }
      if (slab) { for (const [u, y] of [[-0.035, 0.3], [0.035, 0.3], [0, 0.22]]) s.geo(GEO.limb, 0x120a26, 0.045, T * 2.3, 0.045, u, y0 + y, 0, Math.PI / 2); for (const t of [0.72, 0.78]) s.geo(GEO.box, 0xee1068, B.w * 0.98, 0.03, T * 1.7, 0, y0 + L * t, 0); }   // finger holes and a pin's stripes
      else if (big) s.geo(GEO.box, B.guard, B.w * 0.18, L * 0.55, T * 2.3, 0, y0 + L * 0.3, 0);
    }
  }
  r = { solid: s.build(), lit: lit.p.length ? lit.build() : null }; cache.set(B, r); return r;
}

/** Fill a group with this sword's meshes (clears whatever sword was in it). */
export function dressSword(group, B) {
  group.clear(); const g = shape(B);
  group.add(new THREE.Mesh(g.solid, toonVC()), new THREE.Mesh(g.solid, outlineMat));
  if (g.lit) group.add(new THREE.Mesh(g.lit, litMat), new THREE.Mesh(g.lit, outlineMat));
  for (const m of group.children) m.raycast = () => {};
  return group;
}
