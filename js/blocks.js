// Destructible block towers (for THE SPIRES map + SPIRE SIEGE mode).
// Every block is a real box collider. Explosions within ~3/4 of the blast radius delete blocks outright, the rim
// cracks them; bullets chip them. After every hit the tower re-checks support (flood fill from its base layer):
// anything no longer connected to the base breaks loose and FALLS (it hurts to be under it). Blow out a level's
// walls and everything above it comes down.
// Drawing: one InstancedMesh per tower (cheap on Quest); a dead block is just scaled to zero.
import * as THREE from '../vendor/three.module.min.js?v=12172112';
import * as P from './physics.js?v=12172112';
import { toon } from './gfx.js?v=12172112';
import { GRAVITY, ENV, makeBody } from './world.js?v=12172112';
import { hooks } from './projectiles.js?v=12172112';
import { fighters } from './combat.js?v=12172112';
import { impact } from './fx.js?v=12172112';
import { play } from './sfx.js?v=12172112';

export const TEAM_COLORS = [0xff3b3b, 0x3b7bff, 0x3bdc5a, 0xffd23a, 0xa45cff, 0xff8a1a, 0x2ee6e6, 0xff5fc8];
export const TEAM_NAMES = ['RED', 'BLUE', 'GREEN', 'YELLOW', 'PURPLE', 'ORANGE', 'CYAN', 'PINK'];
export const towers = [];     // { id, color, blocks: Map(key -> block), im, origin, size, cells, levels, door, alive }
export const blockMeshes = []; // for the static baker to skip
const falling = [];
const MAX_LOOSE_DEBRIS = 24;
let looseDebris = 0;
const HP = 22;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
const key = (x, y, z) => x + ',' + y + ',' + z;

export function resetBlocks() { towers.length = 0; blockMeshes.length = 0; falling.length = 0; looseDebris = 0; }

/**
 * A hollow tower: base slab (level 0), perimeter walls, floors at `floors`, roof on top, door gaps on `doorFace`
 * (one of 'x+','x-','z+','z-') at levels 1-2, a few windows. origin = world position of the base's min corner (top of
 * base = origin.y + size).
 */
export function buildTower(scene, id, origin, color, { cells = 4, levels = 12, size = 2.4, floors = [4, 8], doorFace = 'z-', hole = [1, 1] } = {}) {
  const t = { id, color, blocks: new Map(), origin: origin.clone(), size, cells, levels, alive: 0 };
  const list = [];
  const n = cells - 1;
  const onFace = (x, z, f) => (f === 'x+' ? x === n : f === 'x-' ? x === 0 : f === 'z+' ? z === n : z === 0);
  const mid = (x, z, f) => (f[0] === 'x' ? z : x) >= 1 && (f[0] === 'x' ? z : x) <= n - 1;
  for (let y = 0; y <= levels; y++) for (let x = 0; x < cells; x++) for (let z = 0; z < cells; z++) {
    const edge = x === 0 || z === 0 || x === n || z === n;
    const slab = y === 0 || y === levels || floors.includes(y);
    if (!edge && !slab) continue;
    if (slab && !edge && floors.includes(y) && x === hole[0] && z === hole[1]) continue; // climb hole
    if (!slab && (y === 1 || y === 2) && onFace(x, z, doorFace) && mid(x, z, doorFace)) continue; // doorway
    if (!slab && (y === 6 || y === 10) && edge && (x + z + y) % 3 === 0 && !(x === 0 && z === 0)) continue; // windows
    list.push([x, y, z]);
  }
  return makeSet(scene, t, list.map(([x, y, z]) => ({ x, y, z, c: new THREE.Vector3(origin.x + (x + 0.5) * size, origin.y + (y + 0.5) * size, origin.z + (z + 0.5) * size) })));
}

/** A walkway of blocks from a to b (all on layer 0: they never fall, but they can be blown away). */
export function buildBridge(scene, id, color, a, b, { width = 2, size = 2 } = {}) {
  const t = { id, color, blocks: new Map(), origin: a.clone(), size, cells: 1, levels: 0, alive: 0, bridge: true };
  const d = b.clone().sub(a), L = d.length(); d.normalize();
  const side = new THREE.Vector3(-d.z, 0, d.x), n = Math.ceil(L / (size * 0.9)), list = [];
  for (let i = 0; i <= n; i++) for (let w = 0; w < width; w++)
    list.push({ x: i, y: 0, z: w, c: a.clone().lerp(b, i / n).addScaledVector(side, (w - (width - 1) / 2) * size).setY(a.y + (b.y - a.y) * (i / n) - size / 2) });
  return makeSet(scene, t, list);
}

function makeSet(scene, t, list) {
  const size = t.size;
  t.scene = scene;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), toon(0xffffff), list.length);
  im.frustumCulled = false; scene.add(im); blockMeshes.push(im);
  t.im = im;
  const base = new THREE.Color(t.color);
  list.forEach(({ x, y, z, c }, i) => {
    const col = P.addBox(c.clone().subScalar(size / 2), c.clone().addScalar(size / 2));
    const b = { t, i, x, y, z, c, col, hp: HP, alive: true };
    col.tags.block = b; if (!t.bridge) col.tags.wallrun = true;
    t.blocks.set(key(x, y, z), b);
    _m.compose(c, _q.identity(), _s.setScalar(size * 0.985)); im.setMatrixAt(i, _m);
    // checker shading + darker base so the structure reads
    const k = ((x + y + z) & 1 ? 0.86 : 1) * (y === 0 && !t.bridge ? 0.7 : 1);
    im.setColorAt(i, _c.copy(base).multiplyScalar(k));
  });
  t.alive = list.length; t.total = list.length;
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  towers.push(t);
  return t;
}

/** Top surface of block (x,y,z) of tower t (for spawns). */
export function blockTop(t, x, y, z) {
  return new THREE.Vector3(t.origin.x + (x + 0.5) * t.size, t.origin.y + (y + 1) * t.size, t.origin.z + (z + 0.5) * t.size);
}
export function blockAt(t, x, y, z) { const b = t.blocks.get(key(x, y, z)); return b && b.alive ? b : null; }

function hide(b) { _m.compose(b.c, _q.identity(), _s.setScalar(0)); b.t.im.setMatrixAt(b.i, _m); b.t.im.instanceMatrix.needsUpdate = true; }

export function destroyBlock(b, fall = false, push = null) {
  if (!b.alive) return;
  b.alive = false; b.t.alive--;
  P.removeCollider(b.col);
  const scrapDrop = fall && looseDebris < MAX_LOOSE_DEBRIS && ((b.x * 3 + b.y * 5 + b.z * 7 + b.i) % 7 === 0);
  if (scrapDrop) {
    hide(b);
    const scrap = makeBody(b.t.scene, 'debris', b.c.clone(), b.t.size * 0.55, b.t.color, { mass: 8, bounce: 0.18 });
    if (push) scrap.vel.copy(push).multiplyScalar(0.75);
    else scrap.vel.set((Math.random() - 0.5) * 5, 3 + Math.random() * 3, (Math.random() - 0.5) * 5);
    scrap.spin.set(Math.random() * 7, Math.random() * 7, Math.random() * 7);
    looseDebris++;
  } else if (fall) {
    falling.push({ b, pos: b.c.clone(), vel: push ? push.clone() : new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2),
      spin: new THREE.Vector3(Math.random() * 3, Math.random() * 3, Math.random() * 3), rot: new THREE.Euler(), hitT: 0 });
  } else hide(b);
}

/** Flood fill from the base layer; everything unreachable breaks loose and falls. */
export function settle(t) {
  const seen = new Set(), stack = [];
  for (const b of t.blocks.values()) if (b.alive && b.y === 0) { seen.add(b); stack.push(b); }
  while (stack.length) {
    const b = stack.pop();
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const nb = t.blocks.get(key(b.x + dx, b.y + dy, b.z + dz));
      if (nb && nb.alive && !seen.has(nb)) { seen.add(nb); stack.push(nb); }
    }
  }
  let n = 0;
  for (const b of t.blocks.values()) if (b.alive && !seen.has(b)) { destroyBlock(b, true); n++; }
  if (n > 6) { impact(t.origin.clone().add(new THREE.Vector3(t.cells * t.size / 2, t.levels * t.size * 0.6, t.cells * t.size / 2)), 0xffffff, 'TIMBER!', 2.2); play('ringout', null, 0.7); }
  return n;
}

// explosions: delete the core of the blast, crack the rim
hooks.explode.push((c, R, p) => {
  const dirty = new Set();
  for (const t of towers) {
    if (!t.bridge) { const half = (t.cells * t.size) / 2;
      if (Math.abs(c.x - (t.origin.x + half)) > half + R || Math.abs(c.z - (t.origin.z + half)) > half + R) continue; }
    for (const b of t.blocks.values()) {
      if (!b.alive) continue;
      const d = b.c.distanceTo(c) - t.size * 0.35;
      if (d > R) continue;
      if (d < R * 0.55) destroyBlock(b, Math.random() < 0.5, b.c.clone().sub(c).setLength(6).setY(4));
      else { b.hp -= 14; crack(b); if (b.hp <= 0) destroyBlock(b); }
      dirty.add(t);
    }
  }
  for (const t of dirty) settle(t);
});
hooks.hitBlock = (b, dmg) => {
  if (!b.alive) return;
  b.hp -= dmg; crack(b);
  if (b.hp <= 0) { destroyBlock(b); impact(b.c, b.t.color, null, 0.6); settle(b.t); }
};
function crack(b) {
  const k = Math.max(0.35, b.hp / HP) * (b.y === 0 && !b.t.bridge ? 0.7 : 1);
  b.t.im.setColorAt(b.i, _c.set(b.t.color).multiplyScalar(k * ((b.x + b.y + b.z) & 1 ? 0.86 : 1)));
  if (b.t.im.instanceColor) b.t.im.instanceColor.needsUpdate = true;
}

/** Falling debris: gravity, tumble, crush whoever's underneath, gone once it drops past the kill plane. */
export function updateBlocks(dt, now) {
  for (let i = falling.length - 1; i >= 0; i--) {
    const f = falling[i];
    f.vel.y -= GRAVITY * ENV.grav * dt;
    f.pos.addScaledVector(f.vel, dt);
    f.rot.x += f.spin.x * dt; f.rot.y += f.spin.y * dt; f.rot.z += f.spin.z * dt;
    _m.compose(f.pos, _q.setFromEuler(f.rot), _s.setScalar(f.b.t.size * 0.95)); f.b.t.im.setMatrixAt(f.b.i, _m); f.b.t.im.instanceMatrix.needsUpdate = true;
    if (f.vel.y < -4 && now > f.hitT) for (const fi of fighters) {
      if (fi.isCore) continue;
      const fc = _p.copy(fi.feet()).setY(fi.feet().y + fi.height * 0.5);
      if (fc.distanceTo(f.pos) < 1.7) { f.hitT = now + 0.5; fi.hit({ damage: 8, base: 7, growth: 7, dir: new THREE.Vector3(0, -0.2, 0).add(fc.clone().sub(f.pos).setY(0).normalize()), point: fc.clone() }); }
    }
    if (f.pos.y < ENV.killY - 10) { hide(f.b); falling.splice(i, 1); }
  }
}
