// Maps. Each builder fills its own root group + colliders; loadMap() wipes the old one first.
//   PARK        - the original arena (~60 m)
//   SKY ISLANDS - ~620 m: a rising spiral of 48 floating islands chained by launch pads, wall-run walls,
//                 bumper chains, climb towers, ferries and two 80 m+ spires to glide off
//   TOWER CITY  - ~550 m: a 13x13 grid of skyscrapers over the sea. Every wall is wall-runnable, rooftops are
//                 linked by bridges, trampolines and launch pads; the streets are the ocean (ring-out)
import * as THREE from '../vendor/three.module.min.js?v=12150519';
import * as P from './physics.js?v=12150519';
import { GEO, mesh, textSprite, bakeStatic } from './gfx.js?v=12150519';
import { buildPark, makeTrampoline, makeBody, ballistic, bumperChain, seaAndClouds, resetWorldLists, COLORS as C, movers, homingTargets, bodies, trampolines } from './world.js?v=12150519';

export const MAPS = [
  { id: 'park', name: 'BOUNCE PARK', blurb: 'the original arena · small', spawn: [0, 0.1, 8], dummy: [0, 0.1, -5], fog: null },
  { id: 'sky', name: 'SKY ISLANDS', blurb: '48 floating islands · massive', spawn: [0, 0.1, 8], dummy: [0, 0.1, -6], fog: [170, 600] },
  { id: 'city', name: 'TOWER CITY', blurb: '168 wall-runnable towers · massive', spawn: [0, 12.1, 8], dummy: [0, 12.1, -6], fog: [170, 600] },
];

let root = null;
export let currentMap = MAPS[0];

export function loadMap(id, scene) {
  const map = MAPS.find((m) => m.id === id) || MAPS[0];
  if (root) scene.remove(root);
  P.clearMap(); resetWorldLists();
  root = new THREE.Group(); root.name = 'map:' + map.id; scene.add(root);
  P.beginMap(map.id);
  ({ park: buildPark, sky: buildSky, city: buildCity })[map.id](root);
  P.endMap();
  // merge everything that never moves; props, movers, trampolines (they squash) and bumpers stay separate
  const dyn = new Set();
  for (const b of bodies) dyn.add(b.mesh);
  for (const m of movers) dyn.add(m.obj);
  for (const t of trampolines) dyn.add(t.vis);
  for (const h of homingTargets) if (h.kind === 'bounce' && h.ref) dyn.add(h.ref);
  bakeStatic(root, (o) => dyn.has(o));
  scene.fog = map.fog ? new THREE.Fog(scene.background, map.fog[0], map.fog[1]) : null;
  currentMap = map;
  return map;
}

// ------------------------------------------------------------ shared bits
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function island(scene, x, y, z, r, color = C.grass) {
  const top = mesh(GEO.cyl, color, { parent: scene }); top.scale.set(r * 2, 1.2, r * 2); top.position.set(x, y - 0.6, z);
  const skirt = mesh(GEO.cyl, C.rock, { parent: scene, outline: false });
  skirt.geometry = SKIRT; skirt.scale.set(r * 1.8, r * 1.1, r * 1.8); skirt.position.set(x, y - 1.2 - r * 0.55, z);
  P.addCyl(x, z, r, y - 2, y);
  return { x, y, z, r, top: new THREE.Vector3(x, y, z) };
}
const SKIRT = new THREE.CylinderGeometry(0.5, 0.12, 1, 10);

function wallrunWall(scene, min, max, color = C.wall) {
  const size = max.clone().sub(min), c = min.clone().add(max).multiplyScalar(0.5);
  const m = mesh(GEO.box, color, { parent: scene }); m.scale.copy(size); m.position.copy(c);
  const col = P.addBox(min, max); col.tags.wallrun = true;
  return col;
}

function launchPad(scene, from, to, apexExtra = 8) {
  const apex = Math.max(from.y, to.y) + apexExtra;
  const v = ballistic(from.clone().setY(from.y + 0.3), to.clone().setY(to.y + 0.2), apex);
  return makeTrampoline(scene, scene, from, C.trampDir, { launchSpeed: v.length(), dir: v.clone().normalize(), blend: 0.92 });
}

function ferry(scene, a, b, period = 10) {
  const mid = a.clone().add(b).multiplyScalar(0.5), half = b.clone().sub(a).multiplyScalar(0.5);
  const m = mesh(GEO.box, C.plat, { parent: scene }); m.scale.set(5, 0.6, 5); m.position.copy(mid);
  const col = P.addBox(mid.clone().add(new THREE.Vector3(-2.5, -0.3, -2.5)), mid.clone().add(new THREE.Vector3(2.5, 0.3, 2.5)));
  movers.push({ obj: m, cols: [col], origin: mid.clone(), travel: half, period, t: Math.random() * period, vel: col.vel });
}

function sign(scene, text, pos, color = '#ffffff', h = 1.2) {
  const s = textSprite(text, color, h); s.position.copy(pos); scene.add(s);
}

// ------------------------------------------------------------ SKY ISLANDS
function buildSky(scene) {
  const R = rng(1337);
  const isl = [];
  isl.push(island(scene, 0, 0, 0, 14));
  for (let i = 0; i < 4; i++) makeBody(scene, 'crate', new THREE.Vector3(-6 + i * 1.2, 0.36, 3), 0.7, C.crate, { mass: 6 });
  makeTrampoline(scene, scene, new THREE.Vector3(7, 0, 4), C.tramp, { launchSpeed: 18 });

  // rising spiral
  // angle step shrinks as the spiral widens so neighbouring islands stay ~40 m apart
  const N = 48;
  let a = 0;
  for (let i = 1; i <= N; i++) {
    const rad = 34 + i * 6.4; a += 42 / rad;
    const y = Math.round(i * 1.7 + Math.sin(i * 0.9) * 5);
    const r = 6 + R() * 6;
    isl.push(island(scene, Math.cos(a) * rad, y, Math.sin(a) * rad, r, i % 7 === 0 ? 0xb9e86b : C.grass));
  }

  for (let i = 0; i < isl.length - 1; i++) {
    const A = isl[i], B = isl[i + 1];
    const dir = new THREE.Vector3(B.x - A.x, 0, B.z - A.z); const gap = dir.length(); dir.normalize();
    // launch pad on A's edge toward B, landing near B's middle
    const from = new THREE.Vector3(A.x + dir.x * (A.r - 2.2), A.y, A.z + dir.z * (A.r - 2.2));
    launchPad(scene, from, B.top.clone().addScaledVector(dir, -B.r * 0.3), 6 + gap * 0.08);
    // ...and a pad back the other way so nobody gets stranded
    const back = new THREE.Vector3(B.x - dir.x * (B.r - 2.2), B.y, B.z - dir.z * (B.r - 2.2));
    if (i % 2 === 1) launchPad(scene, back, A.top.clone().addScaledVector(dir, A.r * 0.3), 6 + gap * 0.08);

    const mid = new THREE.Vector3((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    if (i % 3 === 1) {
      // axis-aligned wall-run wall alongside the gap, offset to one side
      const alongX = Math.abs(dir.x) > Math.abs(dir.z);
      const len = Math.max(8, gap - A.r - B.r + 6), off = 3.2;
      const lo = mid.y - 2, hi = mid.y + 9;
      if (alongX) wallrunWall(scene, new THREE.Vector3(mid.x - len / 2, lo, mid.z + off), new THREE.Vector3(mid.x + len / 2, hi, mid.z + off + 0.6));
      else wallrunWall(scene, new THREE.Vector3(mid.x + off, lo, mid.z - len / 2), new THREE.Vector3(mid.x + off + 0.6, hi, mid.z + len / 2));
    } else if (i % 3 === 2) {
      // homing bumper arc
      bumperChain(scene, [0.3, 0.55, 0.8].map((t) => [A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t + 5 + Math.sin(t * Math.PI) * 4, A.z + (B.z - A.z) * t]));
    } else if (i > 0) {
      makeBody(scene, 'rock', mid.clone().setY(mid.y + 3), new THREE.Vector3(2.4, 1.4, 2.4), C.stone, { mass: 400, floating: true, anchor: true, pullable: false, homing: true });
    }
    if (i % 9 === 4) ferry(scene, A.top.clone().setY(A.y - 0.3).addScaledVector(dir, A.r + 3), B.top.clone().setY(B.y - 0.3).addScaledVector(dir, -(B.r + 3)), 9);
  }

  // climb towers: tall wall-run pillars with a trampoline on top, every 5th island
  for (let i = 3; i < isl.length; i += 5) {
    const I = isl[i], h = 22 + (i % 3) * 6;
    const x = I.x + I.r * 0.35, z = I.z - I.r * 0.35;
    wallrunWall(scene, new THREE.Vector3(x - 2, I.y - 0.5, z - 2), new THREE.Vector3(x + 2, I.y + h, z + 2), 0x8f7bff);
    makeTrampoline(scene, scene, new THREE.Vector3(x, I.y + h, z), C.tramp, { launchSpeed: 20 });
  }

  // THE SPIRE: an 80 m column with a spiral of ledges; glide off the top
  for (const [si, extra] of [[14, 0], [40, 30]]) {
    const S = isl[si], sx = S.x, sz = S.z, top = S.y + 80 + extra;
    wallrunWall(scene, new THREE.Vector3(sx - 3, S.y - 0.5, sz - 3), new THREE.Vector3(sx + 3, top, sz + 3), 0xff7bd5);
    for (let k = 0; k < 18 + extra / 4.2; k++) {
      const a = k * 1.1, ly = S.y + 4 + k * 4.2;
      const lx = sx + Math.cos(a) * 4.6, lz = sz + Math.sin(a) * 4.6;
      const m = mesh(GEO.box, C.plat, { parent: scene }); m.scale.set(2.6, 0.5, 2.6); m.position.set(lx, ly, lz);
      P.addBox(new THREE.Vector3(lx - 1.3, ly - 0.25, lz - 1.3), new THREE.Vector3(lx + 1.3, ly + 0.25, lz + 1.3));
    }
    const cap = mesh(GEO.cyl, 0xffe14d, { parent: scene }); cap.scale.set(14, 0.8, 14); cap.position.set(sx, top + 0.4, sz);
    P.addCyl(sx, sz, 7, top, top + 0.8);
    sign(scene, 'GLIDE OFF ME', new THREE.Vector3(sx, top + 5, sz), '#ffe14d', 2.2);
  }
  // signpost
  sign(scene, 'FOLLOW THE ORANGE PADS →', new THREE.Vector3(0, 6, -12), '#ffffff', 1.2);
  seaAndClouds(scene, 2400, 420);
}

// ------------------------------------------------------------ TOWER CITY
function buildCity(scene) {
  const R = rng(4242);
  const G = 13, S = 42, half = (G - 1) / 2;
  const PALETTE = [0x9a8cff, 0x6fd3ff, 0xff9d6f, 0x7be3a2, 0xffd35c, 0xd98cff, 0x8fb3ff];
  const tops = [];
  for (let ix = 0; ix < G; ix++) for (let iz = 0; iz < G; iz++) {
    const cx = (ix - half) * S, cz = (iz - half) * S;
    if (ix === half && iz === half) continue; // plaza
    const w = 12 + R() * 12, d = 12 + R() * 12;
    const dist = Math.hypot(ix - half, iz - half);
    const h = Math.round(8 + R() * 30 + dist * 2.5 + (R() < 0.12 ? 30 : 0));
    const col = PALETTE[(ix * 3 + iz * 5) % PALETTE.length];
    wallrunWall(scene, new THREE.Vector3(cx - w / 2, -40, cz - d / 2), new THREE.Vector3(cx + w / 2, h, cz + d / 2), col);
    const roof = mesh(GEO.box, 0x4a4560, { parent: scene, outline: false }); roof.scale.set(w - 0.6, 0.12, d - 0.6); roof.position.set(cx, h + 0.06, cz);
    tops.push({ ix, iz, x: cx, z: cz, y: h, w, d });
  }
  const at = (ix, iz) => tops.find((t) => t.ix === ix && t.iz === iz);

  // central plaza
  const plazaY = 12;
  const pl = mesh(GEO.cyl, 0x8ddc6c, { parent: scene }); pl.scale.set(30, 1.2, 30); pl.position.set(0, plazaY - 0.6, 0);
  const stem = mesh(GEO.cyl, 0x6b6880, { parent: scene, outline: false }); stem.scale.set(8, 52, 8); stem.position.set(0, plazaY - 27, 0);
  P.addCyl(0, 0, 15, plazaY - 2, plazaY);
  for (let i = 0; i < 4; i++) makeBody(scene, 'crate', new THREE.Vector3(-5 + i * 1.2, plazaY + 0.36, 4), 0.7, C.crate, { mass: 6 });
  for (let i = 0; i < 2; i++) makeBody(scene, 'ball', new THREE.Vector3(5 + i * 1.5, plazaY + 0.31, -2), 0.6, C.ball, { mass: 2, bounce: 0.85 });
  makeTrampoline(scene, scene, new THREE.Vector3(8, plazaY, 6), C.tramp, { launchSpeed: 20 });
  // pads from the plaza out to the 4 neighbours
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const t = at(half + dx, half + dz); if (!t) continue;
    launchPad(scene, new THREE.Vector3(dx * 11, plazaY, dz * 11), new THREE.Vector3(t.x, t.y, t.z), 8);
  }

  // rooftop trampolines + pads to taller neighbours, bridges between similar heights
  for (const t of tops) {
    const r = R();
    if (r < 0.35) makeTrampoline(scene, scene, new THREE.Vector3(t.x, t.y, t.z), C.tramp, { launchSpeed: 19 + R() * 4 });
    else if (r < 0.7) {
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => at(t.ix + a, t.iz + b)).filter((n) => n && n.y > t.y + 3);
      if (nb.length) { const n = nb[Math.floor(R() * nb.length)];
        const dir = new THREE.Vector3(n.x - t.x, 0, n.z - t.z).normalize();
        launchPad(scene, new THREE.Vector3(t.x + dir.x * (t.w / 2 - 1.8), t.y, t.z + dir.z * (t.d / 2 - 1.8)), new THREE.Vector3(n.x, n.y, n.z), 7); }
    }
    for (const [a, b] of [[1, 0], [0, 1]]) {
      const n = at(t.ix + a, t.iz + b);
      if (!n || Math.abs(n.y - t.y) > 4 || R() < 0.45) continue;
      const y = Math.min(t.y, n.y) - 0.4;
      const min = a ? new THREE.Vector3(t.x + t.w / 2, y, t.z - 1.2) : new THREE.Vector3(t.x - 1.2, y, t.z + t.d / 2);
      const max = a ? new THREE.Vector3(n.x - n.w / 2, y + 0.4, t.z + 1.2) : new THREE.Vector3(t.x + 1.2, y + 0.4, n.z - n.d / 2);
      if (max.x <= min.x || max.z <= min.z) continue;
      const m = mesh(GEO.box, 0xffcf5c, { parent: scene }); m.scale.copy(max.clone().sub(min)); m.position.copy(min.clone().add(max).multiplyScalar(0.5));
      P.addBox(min, max);
    }
  }
  // bumper chains up the tallest towers, and floating anchors over the streets
  const tall = [...tops].sort((a, b) => b.y - a.y).slice(0, 12);
  for (const t of tall) bumperChain(scene, [0, 1, 2].map((k) => [t.x + t.w / 2 + 3, t.y * (0.35 + k * 0.25), t.z]));
  for (let i = 0; i < 20; i++) {
    const a = (i / 10) * Math.PI * 2, rr = i < 10 ? 63 : 147;
    makeBody(scene, 'rock', new THREE.Vector3(Math.cos(a) * rr + 21, 20 + (i % 3) * 8, Math.sin(a) * rr + 21), new THREE.Vector3(2.4, 1.4, 2.4), C.stone,
      { mass: 400, floating: true, anchor: true, pullable: false, homing: true });
  }
  // ferries crossing the avenues
  ferry(scene, new THREE.Vector3(-S * 2, 18, 21), new THREE.Vector3(S * 2, 18, 21), 14);
  ferry(scene, new THREE.Vector3(-21, 26, -S * 2), new THREE.Vector3(-21, 26, S * 2), 16);
  ferry(scene, new THREE.Vector3(-S * 5, 32, S * 3.5), new THREE.Vector3(S * 5, 32, S * 3.5), 18);
  ferry(scene, new THREE.Vector3(-S * 3.5, 40, -S * 5), new THREE.Vector3(-S * 3.5, 40, S * 5), 18);
  ferry(scene, new THREE.Vector3(S * 3.5, 24, -S * 5), new THREE.Vector3(S * 3.5, 24, S * 5), 20);
  sign(scene, 'EVERY WALL IS WALL-RUNNABLE', new THREE.Vector3(0, plazaY + 7, -14), '#ffffff', 1.1);
  seaAndClouds(scene, 2400, 400);
}
