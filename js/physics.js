// RICOCHET web: tiny custom collision world.
// Shapes: axis-aligned boxes, vertical cylinders, spheres. Static or moving (with .vel).
// Everything is sphere-vs-shape, which is all a capsule player, projectiles and props need.
import * as THREE from '../vendor/three.module.min.js?v=12270555';

export const colliders = [];
let nextId = 1;
let building = null; // map id while a map is being built: those colliders get cleared on map change

function base(kind, props) {
  const c = Object.assign({ id: nextId++, kind, active: true, vel: new THREE.Vector3(), tags: {}, map: building }, props || {});
  if (gridReady) dynamic.push(c); // added after the grid was built (projectile decks, etc.)
  return c;
}

// ---------------------------------------------------------------- broadphase
// Static colliders are bucketed into a 16 m XZ grid once per map; anything that moves (or is added later)
// lives in a small 'dynamic' list that's always checked. Queries only touch nearby cells.
const CELL = 16;
let grid = new Map(), gridReady = false;
const dynamic = [];
const cellKey = (ix, iz) => (ix & 1023) << 10 | iz & 1023;   // small whole numbers: big ones make garbage on every lookup
function boundsXZ(c) {
  if (c.min) return [c.min.x, c.min.z, c.max.x, c.max.z];
  return [c.c.x - c.r, c.c.z - c.r, c.c.x + c.r, c.c.z + c.r];
}
export function beginMap(id) { building = id; }
export function endMap() { building = null; rebuildGrid(); }
export function clearMap() {
  for (let i = colliders.length - 1; i >= 0; i--) if (colliders[i].map) { colliders[i].removed = true; colliders.splice(i, 1); }
  for (let i = dynamic.length - 1; i >= 0; i--) if (dynamic[i].removed) dynamic.splice(i, 1);
  grid = new Map(); gridReady = false;
}
export function rebuildGrid() {
  grid = new Map(); dynamic.length = 0;
  for (const c of colliders) {
    if (c.dynamic || c.tags.projectile || c.tags.body) { c.dynamic = true; dynamic.push(c); continue; }
    const [x0, z0, x1, z1] = boundsXZ(c);
    for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++)
      for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) {
        const k = cellKey(ix, iz); let b = grid.get(k); if (!b) { b = []; grid.set(k, b); } b.push(c);
      }
  }
  gridReady = true;
}
function markDynamic(c) { if (!c.dynamic) { c.dynamic = true; if (gridReady) dynamic.push(c); } }
const bufs = [[]]; let qStamp = 1, depth = 0, buf = bufs[0];   // lists are kept at full length and reused: emptying them made 100 KB of garbage a frame
/** Fills `buf` with colliders that might touch a sphere at p with radius r and returns how many. */
function query(p, r) {
  const out = buf = bufs[depth] || (bufs[depth] = []); let n = 0; qStamp++;
  if (!gridReady) { for (let i = 0; i < colliders.length; i++) out[n++] = colliders[i]; return n; }
  for (let i = 0; i < dynamic.length; i++) { const c = dynamic[i]; if (!c.removed) { c._q = qStamp; out[n++] = c; } }
  const x0 = Math.floor((p.x - r) / CELL), x1 = Math.floor((p.x + r) / CELL), z0 = Math.floor((p.z - r) / CELL), z1 = Math.floor((p.z + r) / CELL);
  for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
    const b = grid.get(cellKey(ix, iz)); if (!b) continue;
    for (let i = 0; i < b.length; i++) { const c = b[i]; if (c._q !== qStamp && !c.dynamic && !c.removed) { c._q = qStamp; out[n++] = c; } }
  }
  return n;
}

export function addBox(min, max, props) {
  const c = base('box', props); c.min = min.clone(); c.max = max.clone(); colliders.push(c); return c;
}
export function addCyl(cx, cz, r, y0, y1, props) {
  const c = base('cyl', props); c.c = new THREE.Vector3(cx, 0, cz); c.r = r; c.y0 = y0; c.y1 = y1; colliders.push(c); return c;
}
export function addSphere(center, r, props) {
  const c = base('sphere', props); c.c = center.clone(); c.r = r; colliders.push(c); return c;
}
/** Anything else (ramps, bowls): sdf(p, n) returns the distance to the surface and fills n. Only asked inside min..max. */
export function addShape(min, max, sdf, props) {
  const c = base('shape', props); c.min = min.clone(); c.max = max.clone(); c.sdf = sdf; c.c = min.clone().add(max).multiplyScalar(0.5); c.r = 0; c.y0 = min.y; c.y1 = max.y; colliders.push(c); return c;
}
export function removeCollider(c) {
  c.removed = true;
  const i = colliders.indexOf(c); if (i >= 0) colliders.splice(i, 1);
  const j = dynamic.indexOf(c); if (j >= 0) dynamic.splice(j, 1);
}

/** Move any collider by a world delta (keeps .vel up to date if dt given). */
export function translateCollider(c, d, dt) {
  markDynamic(c);
  if (c.kind === 'box') { c.min.add(d); c.max.add(d); }
  else if (c.kind === 'cyl') { c.c.x += d.x; c.c.z += d.z; c.y0 += d.y; c.y1 += d.y; }
  else c.c.add(d);
  if (dt) c.vel.copy(d).divideScalar(dt);
}
export function colliderCenter(c, out) {
  if (c.kind === 'box') return out.copy(c.min).add(c.max).multiplyScalar(0.5);
  if (c.kind === 'cyl') return out.set(c.c.x, (c.y0 + c.y1) * 0.5, c.c.z);
  return out.copy(c.c);
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Sphere (p, r) vs collider. On contact fills out.n (push direction out of shape) and out.depth. */
export function sphereContact(col, p, r, out) {
  if (!col.active) return false;
  if (col.kind === 'sphere') {
    const dx = p.x - col.c.x, dy = p.y - col.c.y, dz = p.z - col.c.z;
    const d2 = dx * dx + dy * dy + dz * dz, R = r + col.r;
    if (d2 >= R * R) return false;
    const d = Math.sqrt(d2);
    if (d < 1e-6) out.n.set(0, 1, 0); else out.n.set(dx / d, dy / d, dz / d);
    out.depth = R - d; return true;
  }
  if (col.kind === 'box') {
    const cx = clamp(p.x, col.min.x, col.max.x), cy = clamp(p.y, col.min.y, col.max.y), cz = clamp(p.z, col.min.z, col.max.z);
    const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r * r) return false;
    if (d2 > 1e-10) { const d = Math.sqrt(d2); out.n.set(dx / d, dy / d, dz / d); out.depth = r - d; return true; }
    // center inside: exit through nearest face
    const f = [p.x - col.min.x, col.max.x - p.x, p.y - col.min.y, col.max.y - p.y, p.z - col.min.z, col.max.z - p.z];
    let k = 0; for (let i = 1; i < 6; i++) if (f[i] < f[k]) k = i;
    out.n.set(k === 0 ? -1 : k === 1 ? 1 : 0, k === 2 ? -1 : k === 3 ? 1 : 0, k === 4 ? -1 : k === 5 ? 1 : 0);
    out.depth = f[k] + r; return true;
  }
  if (col.kind === 'shape') {
    if (p.x < col.min.x - r || p.x > col.max.x + r || p.y < col.min.y - r || p.y > col.max.y + r || p.z < col.min.z - r || p.z > col.max.z + r) return false;
    const d = col.sdf(p, out.n); if (d >= r) return false; out.depth = r - d; return true;
  }
  // vertical cylinder
  const dx = p.x - col.c.x, dz = p.z - col.c.z, rd = Math.sqrt(dx * dx + dz * dz);
  const insideR = rd < col.r, insideY = p.y > col.y0 && p.y < col.y1;
  if (insideR && insideY) {
    const top = col.y1 - p.y, bot = p.y - col.y0, side = col.r - rd;
    if (top <= bot && top <= side) { out.n.set(0, 1, 0); out.depth = top + r; }
    else if (bot <= side) { out.n.set(0, -1, 0); out.depth = bot + r; }
    else { out.n.set(rd > 1e-6 ? dx / rd : 1, 0, rd > 1e-6 ? dz / rd : 0); out.depth = side + r; }
    return true;
  }
  const s = insideR ? 1 : col.r / rd;
  const cpx = col.c.x + dx * s, cpz = col.c.z + dz * s, cpy = clamp(p.y, col.y0, col.y1);
  const ex = p.x - cpx, ey = p.y - cpy, ez = p.z - cpz, d2 = ex * ex + ey * ey + ez * ez;
  if (d2 >= r * r) return false;
  const d = Math.sqrt(d2);
  if (d < 1e-6) out.n.set(0, 1, 0); else out.n.set(ex / d, ey / d, ez / d);
  out.depth = r - d; return true;
}

const tmpC = { n: new THREE.Vector3(), depth: 0 };

/**
 * Push a sphere out of the world. Modifies p. Calls onContact(col, n, depth) for each contact.
 * filter(col) -> false to ignore a collider.
 */
export function resolveSphere(p, r, filter, onContact) {
  const n = query(p, r + 0.5), list = buf; depth++;   // callbacks may ask their own questions: those use the next list down
  try {
    for (let i = 0; i < n; i++) {
      const col = list[i];
      if (filter && !filter(col)) continue;
      if (sphereContact(col, p, r, tmpC)) {
        p.addScaledVector(tmpC.n, tmpC.depth);
        if (onContact) onContact(col, tmpC.n, tmpC.depth);
      }
    }
  } finally { depth--; }
}

/** First collider overlapping the sphere (no push). Returns {col, n, depth} or null (shared object!). */
const probeOut = { col: null, n: new THREE.Vector3(), depth: 0 };
export function overlapSphere(p, r, filter) {
  let best = null, bestDepth = -1;
  const n = query(p, r + 0.5), list = buf; depth++;
  try {
    for (let i = 0; i < n; i++) {
      const col = list[i];
      if (filter && !filter(col)) continue;
      if (sphereContact(col, p, r, tmpC) && tmpC.depth > bestDepth) {
        bestDepth = tmpC.depth; best = col; probeOut.n.copy(tmpC.n);
      }
    }
  } finally { depth--; }
  if (!best) return null;
  probeOut.col = best; probeOut.depth = bestDepth; return probeOut;
}

/**
 * Marching ray test (line-of-sight / pointing). Returns the first {col, dist, point} or null.
 * One sweep picks out the few things the ray's path could touch at all, with the stretch where it could; only those stretches get walked.
 */
const rayP = new THREE.Vector3(), rays = []; let rayN = 0, rayL = null, _o = new Float64Array(3), _d3 = new Float64Array(3), _lo = new Float64Array(3), _hi = new Float64Array(3);
function rayAdd(c, max) {
  if (!c.active || c.removed) return; const e = 0.051, a = c.min, b = c.max; let t0 = 0, t1 = max;
  if (a) { _lo[0] = a.x; _lo[1] = a.y; _lo[2] = a.z; _hi[0] = b.x; _hi[1] = b.y; _hi[2] = b.z; }
  else { const q = c.c, r = c.r, cyl = c.kind === 'cyl'; _lo[0] = q.x - r; _hi[0] = q.x + r; _lo[2] = q.z - r; _hi[2] = q.z + r; _lo[1] = cyl ? c.y0 : q.y - r; _hi[1] = cyl ? c.y1 : q.y + r; }
  for (let k = 0; k < 3; k++) {
    const lo = _lo[k] - e, hi = _hi[k] + e, p = _o[k], v = _d3[k];
    if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) return; continue; }
    let x = (lo - p) / v, y = (hi - p) / v; if (x > y) { const q = x; x = y; y = q; } if (x > t0) t0 = x; if (y < t1) t1 = y; if (t0 > t1) return;
  }
  if (rayN * 2 + 2 > rayL.t.length) { const t = new Float64Array(rayL.t.length * 2); t.set(rayL.t); rayL.t = t; }
  rayL.c[rayN] = c; rayL.t[rayN * 2] = t0; rayL.t[rayN * 2 + 1] = t1; rayN++;
}
export function raycast(origin, dir, maxDist, filter, step = 0.35) {
  rayN = 0; const R = rayL = rays[depth] || (rays[depth] = { c: [], t: new Float64Array(512) });
  _o[0] = origin.x; _o[1] = origin.y; _o[2] = origin.z; _d3[0] = dir.x; _d3[1] = dir.y; _d3[2] = dir.z;
  if (!gridReady) for (let i = 0; i < colliders.length; i++) rayAdd(colliders[i], maxDist);
  else {
    qStamp++; for (let i = 0; i < dynamic.length; i++) rayAdd(dynamic[i], maxDist);
    // walk the 16 m cells the line crosses
    const ex = origin.x + dir.x * maxDist, ez = origin.z + dir.z * maxDist, z0 = origin.z, dx = ex - origin.x, dz = ez - z0, i0 = Math.floor((Math.min(origin.x, ex) - 0.1) / CELL), i1 = Math.floor((Math.max(origin.x, ex) + 0.1) / CELL);
    for (let ix = i0; ix <= i1; ix++) {
      let za = Math.min(z0, ez), zb = Math.max(z0, ez);
      if (Math.abs(dx) > 1e-6) { let ta = (ix * CELL - 0.1 - origin.x) / dx, tb = ((ix + 1) * CELL + 0.1 - origin.x) / dx; if (ta > tb) { const q = ta; ta = tb; tb = q; } ta = clamp(ta, 0, 1); tb = clamp(tb, 0, 1); za = Math.min(z0 + dz * ta, z0 + dz * tb); zb = Math.max(z0 + dz * ta, z0 + dz * tb); }
      for (let iz = Math.floor((za - 0.1) / CELL), e = Math.floor((zb + 0.1) / CELL); iz <= e; iz++) {
        const b = grid.get(cellKey(ix, iz)); if (b) for (let i = 0; i < b.length; i++) { const c = b[i]; if (c._q !== qStamp && !c.dynamic) { c._q = qStamp; rayAdd(c, maxDist); } }
      }
    }
  }
  let best = Infinity, hit = null; const n = rayN; depth++;   // a filter may cast its own ray
  try {
    for (let i = 0; i < n; i++) {
      const col = R.c[i], from = R.t[i * 2], to = R.t[i * 2 + 1]; if (from >= best || filter && !filter(col)) continue;
      for (let k = Math.max(1, Math.ceil(from / step - 1e-6)), t = k * step; t <= to + 1e-6 && t <= maxDist && t < best; t = ++k * step)
        if (sphereContact(col, rayP.copy(origin).addScaledVector(dir, t), 0.05, tmpC)) { best = t; hit = col; break; }
    }
  } finally { depth--; }
  return hit ? { col: hit, dist: best, point: new THREE.Vector3().copy(origin).addScaledVector(dir, best) } : null;
}

/** Distance from point p to segment a-b. */
export function segPointDist(a, b, p) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz;
  let t = l2 > 1e-9 ? ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / l2 : 0;
  t = clamp(t, 0, 1);
  const x = a.x + abx * t - p.x, y = a.y + aby * t - p.y, z = a.z + abz * t - p.z;
  return Math.sqrt(x * x + y * y + z * z);
}

/** Distance between point p and a vertical capsule (feet position, radius, height). */
export function capsulePointDist(feet, radius, height, p) {
  const y = clamp(p.y, feet.y + radius, feet.y + height - radius);
  const dx = p.x - feet.x, dy = p.y - y, dz = p.z - feet.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - radius;
}
