// Maps. Each builder fills its own root group + colliders; loadMap() wipes the old one first.
//   THE KIDDIE POOL - the original arena (~60 m)
//   MAGMA MOSH PIT  - ~440 m caldera, lava launches you  · BRAINFREEZE BAY - ~520 m ice field, no grip
//   ZERO-G JUNKYARD - ~500 m asteroid field at 35% gravity
//   CORKSCREW HEAVEN - ~520 m: a rising spiral of 48 floating islands chained by launch pads, wall-run walls,
//                 bumper chains, climb towers, ferries and two 80 m+ spires to glide off
//   INSOMNIA HEIGHTS - ~550 m: a 13x13 grid of skyscrapers over the sea, at midnight. Every wall is wall-runnable, rooftops are
//                 linked by bridges, trampolines and launch pads; the streets are the ocean (ring-out)
import * as THREE from '../vendor/three.module.min.js?v=12291906';
import * as P from './physics.js?v=12291906';
import { RampKit } from './skate.js?v=12291906';
import { resetMall, pane, escalator, mannequin, shops } from './mall.js?v=12291906';
import { tagSpot, resetTags } from './paint.js?v=12291906';
import { GEO, mesh, textSprite, bakeStatic, water } from './gfx.js?v=12291906';
import { applySky } from './sky.js?v=12291906';
import { tvMaterial } from './screens.js?v=12291906';
import { carpet } from './uistyle.js?v=12291906';
import { rackPins, pinSpots } from './lanes.js?v=12291906';
import { resetVenues, rouletteWheel, slotMachine, hoop, foamPit, card, dieSkin, resetWet, waterPool, bubbleField, goldfish, beacon, spinners, resetCouch, cloth, sew, crack, lostThing, layers, crawlSpaces } from './venues.js?v=12291906';
import { buildTower, buildBridge, resetBlocks, blockMeshes, blockTop, TEAM_COLORS } from './blocks.js?v=12291906';
import { ENV, KILL_Y, buildPark, makeTrampoline, makeBody, ballistic, bumperChain, seaAndClouds, resetWorldLists, COLORS as C, movers, homingTargets, bodies, trampolines,
  makeRail, boostPad, speedGate, gates, floater, makeLoop, dashRing, ringVaults } from './world.js?v=12291906';

export const MAPS = [
  { id: 'park', name: 'THE KIDDIE POOL', blurb: 'starter arena · tiny · noon', sky: 'noon', spawn: [0, 0.1, 8], dummy: [0, 0.1, -5], fog: null },
  { id: 'lanes', name: 'COSMIC LANES', blurb: 'giant bowling alley · 30 real pins · black light', sky: 'lanes', spawn: [0, 0.1, 16], dummy: [0, 0.1, -8], fog: [140, 520], killY: -36 },
  { id: 'skatepark', name: 'GUTTERBALL PLAZA', blurb: 'skatepark · ramps, bowl, rails · 6 walls to tag', sky: 'rollerdusk', spawn: [0, 0.1, 32], dummy: [0, 0.1, -14], fog: [170, 620], killY: -40, starter: ['blaster', 'spray'] },
  { id: 'deadmall', name: 'CLEARANCE SALE', blurb: 'dead 90s mall · smash the windows · do not look away from the mannequins', sky: 'rollerdusk', spawn: [0, 0.1, 40], dummy: [0, 0.1, 24], fog: [170, 620], killY: -36 },
  { id: 'couch', name: 'LOST IN THE COUCH', blurb: 'fall between the cushions · there is another couch in there', sky: 'lamplight', spawn: [0, 0.1, 7], dummy: [18, 0.1, 0], fog: [55, 175], killY: -40 },
  { id: 'laser', name: 'TAG, YOU\'RE TOAST', blurb: 'laser tag maze · mirror walls · hack the beacons', sky: 'blacklight', spawn: [0, 0.1, 33], dummy: [0, 0.1, -33], fog: [50, 190], killY: -36, starter: 'blaster' },
  { id: 'aero', name: 'BUBBLE BATH BEACH', blurb: 'pool party · swim · waterslides · ride the bubbles', sky: 'aero', spawn: [0, 0.1, 24], dummy: [0, 0.1, -32], fog: [220, 700], killY: -40 },
  { id: 'casino', name: 'HIGH ROLLER HEAVEN', blurb: 'pull the giant slots · ride the roulette wheel · rob the vault', sky: 'vegas', spawn: [0, 0.1, 30], dummy: [0, 0.1, 12], fog: [140, 520], killY: -36 },
  { id: 'airhead', name: 'AIRHEAD ARENA', blurb: 'trampoline park · dunk yourself · foam pit', sky: 'bubblegum', spawn: [0, 1.1, 30], dummy: [0, 1.1, -30], fog: [170, 560], killY: -36 },
  { id: 'sky', name: 'CORKSCREW HEAVEN', blurb: '48 spiralling islands · sunset', sky: 'sunset', spawn: [0, 0.1, 8], dummy: [0, 0.1, -6], fog: [170, 600] },
  { id: 'city', name: 'INSOMNIA HEIGHTS', blurb: '168 wall-run towers · midnight', sky: 'night', spawn: [0, 12.1, 8], dummy: [0, 12.1, -6], fog: [170, 600] },
  { id: 'volcano', name: 'MAGMA MOSH PIT', blurb: 'lava yeets you · basalt forest', sky: 'inferno', spawn: [0, 6.1, 122], dummy: [0, 6.1, 136], fog: [120, 560] },
  { id: 'ice', name: 'BRAINFREEZE BAY', blurb: 'no brakes on ice · aurora', sky: 'aurora', spawn: [0, 0.25, 14], dummy: [0, 0.25, 3], fog: [150, 600], killY: -11 },
  { id: 'rail', name: 'SPAGHETTI JUNCTION', blurb: 'grind-rail highway · race loop', sky: 'synth', spawn: [0, 0.1, 12], dummy: [0, 0.1, 2], fog: [180, 620], killY: -40 },
  { id: 'spires', name: 'TOPPLE TOWERS', blurb: '8 breakable towers · siege', sky: 'sunset', spawn: [-4.5, 2.5, 5], dummy: [4.5, 2.5, -5], fog: [160, 600] },
  { id: 'space', name: 'ZERO-G JUNKYARD', blurb: '35% gravity · asteroid field', sky: 'cosmos', spawn: [0, 0.1, 8], dummy: [0, 0.1, -6], fog: null, grav: 0.35, killY: -140 },
  { id: 'tidal', name: 'TIDAL TEMPLE', blurb: 'low-gravity reef · island rail loop', sky: 'aurora', spawn: [0, 0.1, 8], dummy: [0, 0.1, -6], fog: [170, 620], grav: 0.82, killY: -52 },
  { id: 'pinball', name: 'PINBALL PIT', blurb: 'neon bumpers · launch-pad arena', sky: 'synth', spawn: [0, 0.1, 30], dummy: [0, 0.1, -30], fog: [100, 420], grav: 0.92, killY: -34 },
  { id: 'cloudline', name: 'CLOUDLINE CROSSING', blurb: 'high-altitude island circuit · sunset', sky: 'sunset', spawn: [0, 0.1, 8], dummy: [0, 0.1, -6], fog: [130, 460], killY: -75 },
  { id: 'close', name: 'CLOSE QUARTERS', blurb: 'compact brawl arena · wall-run pillars · night', sky: 'night', spawn: [0, 0.1, 11], dummy: [0, 0.1, -11], fog: [75, 260], killY: -32 },
  { id: 'causeway', name: "TITAN'S CAUSEWAY", blurb: 'huge mesa network · sunset', sky: 'sunset', spawn: [0, 0.1, 8], dummy: [0, 0.1, -6], fog: [220, 700], killY: -95 },
  { id: 'mall', name: 'MEGAMALL MAYHEM', blurb: 'three floors · open atrium · moving lifts', sky: 'night', spawn: [0, 0.1, 8], dummy: [0, 0.1, -8], fog: [240, 760], killY: -72 },
  { id: 'shipyard', name: 'SKYHOOK SHIPYARD', blurb: 'giant cargo docks · moving freight · long lanes', sky: 'synth', spawn: [0, 0.1, 8], dummy: [0, 0.1, -8], fog: [250, 820], killY: -82 },
  { id: 'overpass', name: 'NEON OVERPASS', blurb: 'loop routes · wall runs · split-level freeway', sky: 'synth', spawn: [0, 0.1, 36], dummy: [0, 0.1, -36], fog: [190, 640], killY: -78 },
  { id: 'lagoon', name: 'LOOPHOLE LAGOON', blurb: 'four loops · boost circuit · checkerboard hills · noon', sky: 'noon', spawn: [0, 0.1, 34], dummy: [0, 0.1, -34], fog: [200, 700], killY: -40 },
  { id: 'minigolf', name: "HELL'S PUTTING RANGE", blurb: 'mini golf from hell · three routes · throwable golf balls', sky: 'inferno', spawn: [0, 0.1, 72], dummy: [0, 0.1, -72], fog: [180, 620], killY: -56 },
  { id: 'rapids', name: 'RAINBOW RAPIDS', blurb: 'spiral sky-highway · dash-ring chains · downhill', sky: 'sunset', spawn: [0, 70.1, 5], dummy: [0, 70.1, -5], fog: [220, 760], killY: -40 },
  { id: 'reactor', name: 'REACTOR CORE', blurb: 'boss-ready ring arena · catwalks · dash rings · night', sky: 'night', spawn: [0, 0.1, 24], dummy: [0, 0.1, -10], fog: [140, 520], killY: -36 },
  { id: 'megamix', name: 'MEGAMIX', blurb: 'every stage stitched into one abomination · 16 districts · royale', sky: 'sunset', spawn: [0, 0.1, 30], dummy: [0, 0.1, -30], fog: [300, 1100], killY: -45 },
  { id: 'downtown', name: 'DOWNTOWN DASH', blurb: 'huge city · 12 enterable buildings · rooftop rails · tunnel', sky: 'noon', spawn: [0, 0.1, 20], dummy: [0, 0.1, -20], fog: [260, 900], killY: -30 },
  { id: 'glasshouse', name: 'SUNSPARK CONSERVATORY', blurb: 'tiered garden arena · glass walls · canopy rails', sky: 'aurora', spawn: [0, 0.1, 10], dummy: [0, 0.1, -10], fog: [150, 520], killY: -64 },
];

let root = null;
export let currentMap = MAPS[0];
// Maps with a hand-built race loop set this (array of Vector3 checkpoints, in order). Others get one generated.
export let raceCourse = null;
// TOPPLE TOWERS: per team { tower, color, spawn (Vector3 on the spawn floor), door (Vector3 outside the doorway) }
export let spires = [];

export const mapHooks = [];   // (map) after every load
export function loadMap(id, scene) {
  const map = MAPS.find((m) => m.id === id) || MAPS[0];
  if (root) {
    // free per-map GPU geometry (baked merges, one-off shapes); the shared GEO primitives stay
    const shared = new Set([...Object.values(GEO), SKIRT]);
    root.traverse((o) => { if (o.isSprite) { o.material.map?.dispose(); o.material.dispose(); return; } if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose(); });
    scene.remove(root);
  }
  P.clearMap(); resetWorldLists(); pinSpots.length = 0; resetVenues(); resetWet(); resetCouch(); resetMall(); resetTags(); resetBlocks(); raceCourse = null; spires = [];
  root = new THREE.Group(); root.name = 'map:' + map.id; scene.add(root);
  ENV.grav = ENV.baseGrav = map.grav || 1; ENV.killY = map.killY ?? KILL_Y;   // before building: launch pads solve arcs with it
  const sky = applySky(scene, map.sky);
  P.beginMap(map.id);
  ({ park: buildPark, sky: buildSky, city: buildCity, volcano: buildVolcano, ice: buildIce, space: buildSpace, rail: buildRail, spires: buildSpires, tidal: buildTidal, pinball: buildPinball, cloudline: buildCloudline, close: buildClose, lanes: buildLanes, casino: buildCasino, laser: buildLaser, couch: buildCouch, skatepark: buildSkatepark, deadmall: buildDeadmall, aero: buildAero, airhead: buildAirhead, causeway: buildCauseway, mall: buildMall, shipyard: buildShipyard, overpass: buildOverpass, glasshouse: buildGlasshouse, lagoon: buildLagoon, minigolf: buildMiniGolf, rapids: buildRapids, reactor: buildReactor, megamix: buildMegamix, downtown: buildDowntown })[map.id](root);
  const playerSpawn = new THREE.Vector3(...map.spawn), dummySpawn = new THREE.Vector3(...map.dummy);
  if (!['lanes', 'park', 'casino', 'airhead', 'laser', 'aero', 'couch', 'skatepark', 'deadmall'].includes(map.id)) tv(root, V3(map.spawn[0] - 26, map.spawn[1] + 21, map.spawn[2] - 34), 20, 0.5);   // there's an alley TV in every sky
  if (ANNEX[map.id]) buildAnnex(root, playerSpawn, ANNEX[map.id]);
  P.endMap();
  // merge everything that never moves; props, movers, trampolines (they squash) and bumpers stay separate
  const dyn = new Set();
  for (const b of bodies) dyn.add(b.mesh);
  for (const m of movers) dyn.add(m.obj);
  root.traverse((o) => { if (o.userData.keep) dyn.add(o); });   // textured things (TVs, carpet)
  for (const t of trampolines) dyn.add(t.vis);
  for (const g of gates) { dyn.add(g.ring); dyn.add(g.inner); }
  for (const m of blockMeshes) dyn.add(m);
  for (const h of homingTargets) if (h.kind === 'bounce' && h.ref) dyn.add(h.ref);
  bakeStatic(root, (o) => dyn.has(o));
  scene.fog = map.fog ? new THREE.Fog(sky.horizon, map.fog[0], map.fog[1]) : new THREE.Fog(sky.horizon, 1e6, 2e6);   // never null: fog on/off makes every shader compile again
  currentMap = map;
  for (const fn of mapHooks) fn(map);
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

    if (i % 4 === 3) { // grind rail alongside the pad: drops under, swoops up
      const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(3);
      const ra = new THREE.Vector3(A.x + dir.x * (A.r - 0.6), A.y + 0.7, A.z + dir.z * (A.r - 0.6)).add(side);
      const rb = new THREE.Vector3(B.x - dir.x * (B.r - 0.6), B.y + 0.7, B.z - dir.z * (B.r - 0.6)).add(side);
      const rm = ra.clone().lerp(rb, 0.5).setY(Math.min(ra.y, rb.y) - 7);
      makeRail(scene, [ra, ra.clone().lerp(rm, 0.5).setY(ra.y - 3), rm, rb.clone().lerp(rm, 0.5).setY(rb.y - 2), rb]);
    }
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
  seaAndClouds(scene, 2400, 420, { sea: 0x5b3f96, cloud: 0xffa9c6 });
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
    // lit window bands (it's 3am and nobody in this city sleeps)
    const WIN = [0xffe9a0, 0x8ff7ff, 0xff8ad8];
    for (let y = 2 + (ix + iz) % 3; y < h - 1.5; y += 4 + ((ix * 7 + iz) % 3)) {
      const b = mesh(GEO.box, WIN[(ix * 5 + iz * 3 + y) % 3], { parent: scene, outline: false, emissive: 0.85 });
      b.scale.set(w + 0.08, 0.7, d + 0.08); b.position.set(cx, y, cz);
    }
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
  // grind rails strung between the tallest towers: sag in the middle, so you drop in fast and climb out
  { const tt = [...tops].sort((a, b) => b.y - a.y).slice(0, 26);
    let made = 0;
    for (let i = 0; i < tt.length && made < 14; i++) for (let j = i + 1; j < tt.length && made < 14; j++) {
      const A = tt[i], B = tt[j], d = Math.hypot(A.x - B.x, A.z - B.z);
      if (d < 40 || d > 95 || R() < 0.6) continue;
      const a = new THREE.Vector3(A.x, A.y + 0.7, A.z), b = new THREE.Vector3(B.x, B.y + 0.7, B.z);
      const m = a.clone().lerp(b, 0.5); m.y = Math.min(a.y, b.y) - d * 0.12;
      makeRail(scene, [a, a.clone().lerp(m, 0.5).setY((a.y + m.y) / 2 - 1), m, b.clone().lerp(m, 0.5).setY((b.y + m.y) / 2 - 1), b]); made++;
      if (made % 3 === 0) speedGate(scene, m.clone().setY(m.y + 1.2), b.clone().sub(a));
    } }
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
  seaAndClouds(scene, 2400, 400, { sea: 0x0e1b46, cloud: 0x4a4f86 });
}

// ------------------------------------------------------------ shared bits for the new maps
function slab(scene, center, size, color, props) {        // static box with collider
  const m = mesh(GEO.box, color, { parent: scene }); m.scale.copy(size); m.position.copy(center);
  const h = size.clone().multiplyScalar(0.5);
  return P.addBox(center.clone().sub(h), center.clone().add(h), props);
}
function column(scene, x, z, r, y0, y1, color, { geo = GEO.hex, wallrun = true, cap = null, emissive = 0, tags = null } = {}) {
  const m = mesh(geo, color, { parent: scene, emissive }); m.scale.set(r * 2, y1 - y0, r * 2); m.position.set(x, (y0 + y1) / 2, z);
  if (cap !== null) { const c = mesh(geo, cap, { parent: scene, outline: false }); c.scale.set(r * 2 + 0.1, 0.25, r * 2 + 0.1); c.position.set(x, y1 - 0.1, z); }
  const col = P.addCyl(x, z, r, y0, y1);
  if (wallrun) col.tags.wallrun = true;
  if (tags) Object.assign(col.tags, tags);
  return { x, z, r, y: y1, col, top: new THREE.Vector3(x, y1, z) };
}
function drifter(scene, center, size, travel, period, color) { // a moving platform (generalised ferry)
  const m = mesh(GEO.box, color, { parent: scene }); m.scale.copy(size); m.position.copy(center);
  const h = size.clone().multiplyScalar(0.5);
  const col = P.addBox(center.clone().sub(h), center.clone().add(h));
  movers.push({ obj: m, cols: [col], origin: center.clone(), travel, period, t: Math.random() * period, vel: col.vel });
  return col;
}
function scatter(R, n, rMin, rMax, minGap, avoid = []) {       // rejection-sampled points in an annulus
  const pts = [];
  for (let tries = 0; pts.length < n && tries < n * 40; tries++) {
    const a = R() * Math.PI * 2, r = Math.sqrt(rMin * rMin + R() * (rMax * rMax - rMin * rMin));
    const p = { x: Math.cos(a) * r, z: Math.sin(a) * r };
    if (pts.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < minGap)) continue;
    if (avoid.some(([x, z, d]) => Math.hypot(x - p.x, z - p.z) < d)) continue;
    pts.push(p);
  }
  return pts;
}
function nearest(list, p, filter) {
  let best = null, bd = 1e9;
  for (const q of list) { if (q === p || (filter && !filter(q))) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = q; } }
  return best;
}
function anchorRock(scene, pos) {
  makeBody(scene, 'rock', pos, new THREE.Vector3(2.4, 1.4, 2.4), C.stone, { mass: 400, floating: true, anchor: true, pullable: false, homing: true });
}

// ------------------------------------------------------------ MAGMA MOSH PIT
// A ~420 m caldera. The floor is lava: touching it scorches you (+9%) and launches you skyward, so it's a trampoline
// that hurts. Basalt columns everywhere, geysers, platforms that sink into the lava, a tiered volcano with a
// launch tramp in its throat, and a wall of rim columns. Fall OUT past the rim and you're gone.
function buildVolcano(scene) {
  const R = rng(666);
  const LAVA = -4;
  const lava = new THREE.Mesh(new THREE.CircleGeometry(206, 72), water(0xff5a14));
  lava.rotation.x = -Math.PI / 2; lava.position.y = LAVA; scene.add(lava);
  for (let i = 0; i < 70; i++) { // cooling crust blotches (still lava underneath)
    const a = R() * Math.PI * 2, r = 20 + R() * 180, s = 4 + R() * 14;
    const c = mesh(GEO.lowSphere, R() < 0.5 ? 0x7a1e08 : 0xffb21a, { parent: scene, outline: false });
    c.scale.set(s, 0.08, s * (0.5 + R())); c.position.set(Math.cos(a) * r, LAVA + 0.03, Math.sin(a) * r); c.rotation.y = R() * 3;
  }
  P.addCyl(0, 0, 206, LAVA - 40, LAVA).tags.lava = true;

  // spawn mesa
  const mesa = column(scene, 0, 130, 16, -40, 6, 0x4a3a3e, { cap: 0x7a6a5a, wallrun: false });
  for (let i = 0; i < 3; i++) makeBody(scene, 'crate', new THREE.Vector3(-5 + i * 1.2, 6.36, 125), 0.7, C.crate, { mass: 6 });
  boostPad(scene, new THREE.Vector3(0, 6.08, 121), new THREE.Vector3(0, 0, -1), { speed: 34, w: 4, l: 7 });
  speedGate(scene, new THREE.Vector3(0, 12, 104), new THREE.Vector3(0, 0.2, -1), 3.4);
  sign(scene, 'THE FLOOR IS LAVA (IT YEETS YOU)', new THREE.Vector3(0, 13, 118), '#ffb21a', 1.3);

  // the volcano: stacked wall-runnable tiers, lava streaks, a launch tramp in the throat
  const tiers = [[50, 8], [39, 20], [30, 32], [22, 44], [15, 56]];
  for (const [r, top] of tiers) column(scene, 0, 0, r, LAVA - 30, top, 0x3a2c30, { geo: GEO.cyl, cap: 0x5a4440 });
  for (let i = 0; i < 10; i++) {
    const a = i * 0.63 + 0.3, [r, top] = tiers[i % 4], s = mesh(GEO.box, 0xff7a1a, { parent: scene, outline: false, emissive: 0.9 });
    s.scale.set(1.6, top - LAVA, 0.4); s.position.set(Math.cos(a) * (r + 0.1), (top + LAVA) / 2, Math.sin(a) * (r + 0.1)); s.rotation.y = -a + Math.PI / 2;
  }
  const throat = mesh(GEO.cyl, 0xffa020, { parent: scene, outline: false, emissive: 1 }); throat.scale.set(9, 0.1, 9); throat.position.set(0, 56.05, 0);
  makeTrampoline(scene, scene, new THREE.Vector3(0, 56, 0), C.tramp, { launchSpeed: 44 });
  sign(scene, 'THE THROAT ↑ GLIDE OFF', new THREE.Vector3(0, 63, 0), '#ffe14d', 1.6);

  // basalt forest
  const avoid = [[0, 130, 24], [0, 0, 56]];
  const spots = scatter(R, 150, 58, 196, 10, avoid);
  const cols = spots.map((p, i) => {
    const r = 2.6 + R() * 4.8, top = Math.round(LAVA + 3 + R() * 22 + (R() < 0.08 ? 18 : 0));
    const c = column(scene, p.x, p.z, r, LAVA - 30, top, i % 3 ? 0x2e2a33 : 0x45363a, { cap: i % 7 === 0 ? 0xffb21a : 0x6a544c });
    if (r > 4 && R() < 0.22) makeTrampoline(scene, scene, c.top, C.tramp, { launchSpeed: 20 + R() * 6 });
    return c;
  });
  // pads hop inward toward the volcano, plus from the mesa
  for (let i = 0; i < cols.length; i += 3) {
    const c = cols[i]; if (c.r < 3.5) continue;
    const d0 = Math.hypot(c.x, c.z);
    const n = nearest(cols, c, (q) => Math.hypot(q.x, q.z) < d0 - 8 && q.r > 3);
    if (!n) continue;
    const dir = new THREE.Vector3(n.x - c.x, 0, n.z - c.z).normalize();
    launchPad(scene, c.top.clone().addScaledVector(dir, c.r - 1.6), n.top, 6);
  }
  launchPad(scene, new THREE.Vector3(0, 6, 118), new THREE.Vector3(0, tiers[0][1], 44), 10);
  // geysers: vents in the lava that fire you way up
  for (let i = 0; i < 16; i++) {
    const a = i * 0.39 + R() * 0.2, r = 70 + (i % 4) * 32;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (cols.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 4)) continue;
    column(scene, x, z, 3.2, LAVA - 20, LAVA + 0.6, 0x241c20, { wallrun: false, geo: GEO.cyl });
    const ring = mesh(GEO.torus, 0x5a3a30, { parent: scene }); ring.scale.set(7, 7, 4); ring.rotation.x = Math.PI / 2; ring.position.set(x, LAVA + 0.6, z);
    makeTrampoline(scene, scene, new THREE.Vector3(x, LAVA + 0.6, z), 0xff8a2a, { launchSpeed: 36 });
    const steam = mesh(GEO.cyl, 0xffd0a0, { parent: scene, outline: false }); steam.material = steam.material.clone();
    steam.material.transparent = true; steam.material.opacity = 0.22; steam.material.depthWrite = false;
    steam.scale.set(3.4, 26, 3.4); steam.position.set(x, LAVA + 14, z);
  }
  // sinking platforms: ride them down into the lava (and get launched) or jump off in time
  for (let i = 0; i < 14; i++) {
    const a = i * 0.45 + 0.2, r = 64 + R() * 120;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (cols.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 5)) continue;
    drifter(scene, new THREE.Vector3(x, LAVA + 5, z), new THREE.Vector3(7, 0.8, 7), new THREE.Vector3(0, 6, 0), 7 + R() * 4, 0x8a6a5a);
  }
  // bumper arcs and anchors over the lava
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785, r0 = 150, r1 = 70;
    bumperChain(scene, [0.25, 0.5, 0.75].map((t) => [Math.cos(a) * (r0 + (r1 - r0) * t), 16 + Math.sin(t * Math.PI) * 10, Math.sin(a) * (r0 + (r1 - r0) * t)]));
  }
  for (let i = 0; i < 14; i++) { const a = i * 0.45, r = 90 + (i % 3) * 35; anchorRock(scene, new THREE.Vector3(Math.cos(a) * r, 22 + (i % 4) * 7, Math.sin(a) * r)); }
  // the rim: a wall of giant columns. Beyond it: nothing.
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2, r = 214 + (i % 3) * 3;
    column(scene, Math.cos(a) * r, Math.sin(a) * r, 8 + R() * 3, -70, 14 + R() * 40, i % 2 ? 0x33282c : 0x3f3034, { cap: 0x5a4440 });
  }
  seaAndClouds(scene, 2400, 380, { sea: 0xff4a10, cloud: 0x3a2a2c, seaY: -70 });
}

// ------------------------------------------------------------ BRAINFREEZE BAY
// A ~480 m arctic bay under an aurora. Blue ice has almost no grip: bring speed and you keep it, try to stop and
// you can't. White snow = grip. Floes (some bobbing), slick ice-rail bridges, crystal spires, huge icebergs at the
// edge. Fall in the water and you're out.
function buildIce(scene) {
  const R = rng(9001);
  const ICE = 0xbfeeff, SNOW = 0xffffff, DEEP = 0x7fcbea;
  // the glacier
  slab(scene, new THREE.Vector3(0, -15, 0), new THREE.Vector3(90, 30, 90), ICE).tags.ice = true;
  const patch = (x, z, r) => column(scene, x, z, r, -0.1, 0.15, SNOW, { geo: GEO.cyl, wallrun: false });
  patch(0, 8, 10); patch(-28, -26, 7); patch(30, -20, 6); patch(-30, 28, 6);
  for (let i = 0; i < 8; i++) makeBody(scene, 'ball', new THREE.Vector3(-8 + i * 2, 0.6, -6), 0.8, 0xffffff, { mass: 2, bounce: 0.7 });
  // snowmen (solid; climb them, punch them, whatever)
  for (const [x, z] of [[22, 22], [-22, -6], [10, -32]]) {
    [[1.6, 0.8], [1.2, 2.2], [0.85, 3.3]].forEach(([r, y]) => { const s = mesh(GEO.sphere, SNOW, { parent: scene }); s.scale.setScalar(r * 2); s.position.set(x, y, z); P.addSphere(new THREE.Vector3(x, y, z), r); });
    const n = mesh(GEO.cone, 0xff8a1a, { parent: scene }); n.scale.set(0.25, 0.7, 0.25); n.rotation.x = -Math.PI / 2; n.position.set(x, 3.35, z - 0.95);
    for (const s of [-1, 1]) { const e = mesh(GEO.sphere, 0x16121f, { parent: scene, outline: false }); e.scale.setScalar(0.18); e.position.set(x + s * 0.3, 3.6, z - 0.75); }
    const hat = mesh(GEO.cyl, 0x2a2a3a, { parent: scene }); hat.scale.set(1.1, 0.8, 1.1); hat.position.set(x, 4.3, z);
  }
  // speed kit: a loop on the north lip, an icy rail lap around the rim, gates on the corners
  makeLoop(scene, new THREE.Vector3(0, 0.1, 37), 6, new THREE.Vector3(1, 0, 0), 0x7ff0ff, { width: 5.2, minSpeed: 20 });
  boostPad(scene, new THREE.Vector3(-26, 0.08, 37), new THREE.Vector3(1, 0, 0), { speed: 32, w: 4, l: 7 });
  boostPad(scene, new THREE.Vector3(26, 0.08, -37), new THREE.Vector3(-1, 0, 0), { speed: 32, w: 4, l: 7 });
  makeRail(scene, [[-40, 2.5, -40], [0, 5, -43], [40, 2.5, -40], [43, 5, 0], [40, 2.5, 40]], 0xbff4ff, { posts: false });
  for (const [x, z] of [[-38, -38], [38, 38]]) speedGate(scene, new THREE.Vector3(x, 4, z), new THREE.Vector3(-x, 0, z).normalize(), 3);
  sign(scene, 'BLUE = ICE (NO BRAKES)  ·  WHITE = SNOW', new THREE.Vector3(0, 6, -4), '#bff4ff', 1.1);

  // floes
  const spots = scatter(R, 80, 62, 236, 22, [[0, 0, 70]]);
  const floes = spots.map((p, i) => {
    const r = 6 + R() * 10, top = Math.round(R() * 10), snowy = R() < 0.3, bob = R() < 0.15;
    if (bob) {
      drifter(scene, new THREE.Vector3(p.x, top - 0.6, p.z), new THREE.Vector3(r * 1.6, 1.2, r * 1.6), new THREE.Vector3(0, 1.4, 0), 4 + R() * 3, snowy ? SNOW : ICE);
      return { x: p.x, z: p.z, r: r * 0.8, y: top, top: new THREE.Vector3(p.x, top, p.z), bob: true };
    }
    const f = column(scene, p.x, p.z, r, -12, top, snowy ? SNOW : ICE, { geo: GEO.hex, wallrun: false, tags: snowy ? null : { ice: true }, cap: snowy ? SNOW : 0xe6fbff });
    const skirt = mesh(GEO.hex, DEEP, { parent: scene, outline: false }); skirt.scale.set(r * 2.1, 3, r * 2.1); skirt.position.set(p.x, -11, p.z);
    return f;
  });
  // slick ice rails between floes at similar heights (axis-aligned lanes, they're speed strips)
  for (const f of floes) {
    if (f.bob || R() < 0.45) continue;
    const n = nearest(floes, f, (q) => !q.bob && Math.abs(q.y - f.y) <= 1);
    if (!n) continue;
    const y = Math.min(f.y, n.y) - 0.3;
    const alongX = Math.abs(n.x - f.x) > Math.abs(n.z - f.z);
    const a = alongX ? new THREE.Vector3(Math.min(f.x, n.x), y, f.z - 1.5) : new THREE.Vector3(f.x - 1.5, y, Math.min(f.z, n.z));
    const b = alongX ? new THREE.Vector3(Math.max(f.x, n.x), y + 0.3, f.z + 1.5) : new THREE.Vector3(f.x + 1.5, y + 0.3, Math.max(f.z, n.z));
    const m = mesh(GEO.box, 0x9ff0ff, { parent: scene, emissive: 0.25 }); m.scale.copy(b.clone().sub(a)); m.position.copy(a.clone().add(b).multiplyScalar(0.5));
    P.addBox(a, b).tags.ice = true;
  }
  // pads: glacier edge out to the ring, and floe-to-floe outward
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, from = new THREE.Vector3(Math.cos(a) * 40, 0, Math.sin(a) * 40);
    const n = nearest(floes, { x: from.x * 2.1, z: from.z * 2.1 }, (q) => !q.bob);
    if (n) launchPad(scene, from, n.top, 7);
  }
  for (let i = 0; i < floes.length; i += 3) {
    const f = floes[i]; if (f.bob) continue;
    const d0 = Math.hypot(f.x, f.z);
    const n = nearest(floes, f, (q) => !q.bob && Math.hypot(q.x, q.z) > d0 + 10);
    if (!n) continue;
    const dir = new THREE.Vector3(n.x - f.x, 0, n.z - f.z).normalize();
    launchPad(scene, f.top.clone().addScaledVector(dir, f.r - 1.6), n.top, 6);
  }
  // crystal spires
  for (let i = 0; i < 16; i++) {
    const a = i * 0.39 + 0.2, r = 75 + (i % 4) * 40;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (floes.some((f) => Math.hypot(f.x - x, f.z - z) < f.r + 4)) continue;
    const h = 24 + R() * 34;
    const s = column(scene, x, z, 2.6, -12, h, 0x7ff0ff, { emissive: 0.35 });
    const tip = mesh(GEO.cone, 0xbff8ff, { parent: scene, emissive: 0.5 }); tip.scale.set(3, 5, 3); tip.position.set(x, h + 2.6, z);
    column(scene, x, z, 3.6, h - 0.3, h, SNOW, { geo: GEO.cyl, wallrun: false });
    makeTrampoline(scene, scene, new THREE.Vector3(x + 0, h, z), C.tramp, { launchSpeed: 22 });
    void s;
  }
  // icebergs at the edge
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13, r = 262;
    const w = 18 + R() * 14, h = 18 + R() * 30, c = new THREE.Vector3(Math.cos(a) * r, h / 2 - 12, Math.sin(a) * r);
    const col = slab(scene, c, new THREE.Vector3(w, h + 12, w * 0.8), ICE); col.tags.wallrun = true;
    slab(scene, new THREE.Vector3(c.x, h / 2 - 12 + (h + 12) / 2 + 0.2, c.z), new THREE.Vector3(w, 0.4, w * 0.8), SNOW);
  }
  for (let i = 0; i < 6; i++) { const a = i * 1.05; bumperChain(scene, [0.3, 0.55, 0.8].map((t) => [Math.cos(a) * (45 + t * 110), 9 + Math.sin(t * Math.PI) * 8, Math.sin(a) * (45 + t * 110)])); }
  for (let i = 0; i < 12; i++) { const a = i * 0.52, r = 100 + (i % 3) * 45; anchorRock(scene, new THREE.Vector3(Math.cos(a) * r, 18 + (i % 4) * 6, Math.sin(a) * r)); }
  seaAndClouds(scene, 2400, 380, { sea: 0x0d3b52, cloud: 0x7f98aa, seaY: -12 });
}

// ------------------------------------------------------------ ZERO-G JUNKYARD
// Space. Gravity is 35%: everything floats, jumps are enormous, and falling takes forever (the void is 140 m down).
// A hub station, ~110 asteroids you can land on, satellites, girders, drifting junk, and a broken orbital ring.
function buildSpace(scene) {
  const R = rng(4040);
  const HULL = 0xc8d0e0, DARK = 0x4a5068, HAZ = 0xffd23a;
  // hub
  column(scene, 0, 0, 18, -4, 0, HULL, { geo: GEO.cyl, wallrun: false, cap: 0xdfe6f2 });
  const haz = mesh(GEO.torus, HAZ, { parent: scene, emissive: 0.4 }); haz.scale.set(36.5, 36.5, 3); haz.rotation.x = Math.PI / 2; haz.position.y = -0.05;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 11, z = Math.sin(a) * 11;
    slab(scene, new THREE.Vector3(x, 3, z), new THREE.Vector3(6, 6, 6), i % 2 ? HULL : 0x9ab0d8).tags.wallrun = true;
    const win = mesh(GEO.box, 0x7ff0ff, { parent: scene, outline: false, emissive: 0.9 }); win.scale.set(6.05, 1, 6.05); win.position.set(x, 4, z);
  }
  // solar wings = long platforms
  for (const s of [-1, 1]) {
    slab(scene, new THREE.Vector3(s * 34, -0.5, 0), new THREE.Vector3(30, 0.5, 10), 0x2b4aa8);
    slab(scene, new THREE.Vector3(s * 20, -0.5, 0), new THREE.Vector3(2, 0.5, 2), DARK);
    boostPad(scene, new THREE.Vector3(s * 30, -0.17, 0), new THREE.Vector3(s, 0, 0), { speed: 34, w: 4, l: 8 });
    speedGate(scene, new THREE.Vector3(s * 55, 6, 0), new THREE.Vector3(s, 0.3, 0), 3.4);
  }
  const mast = column(scene, 0, 0, 0.6, 0, 26, DARK, { geo: GEO.cyl });
  const beacon = mesh(GEO.sphere, 0xff3a5a, { parent: scene, emissive: 1 }); beacon.scale.setScalar(1.4); beacon.position.set(0, 26.6, 0);
  makeTrampoline(scene, scene, new THREE.Vector3(-9, 0, 9), C.tramp, { launchSpeed: 16 });
  for (let i = 0; i < 4; i++) makeBody(scene, 'crate', new THREE.Vector3(-6 + i * 1.2, 0.36, -5), 0.7, C.crate, { mass: 6 });
  sign(scene, 'GRAVITY: 35%  ·  JUMP AND PRAY', new THREE.Vector3(0, 9, -12), '#c8b8ff', 1.3);
  void mast;

  // asteroid field (true spheres: land on top, run around them, bounce off their sides)
  const ROCK = [0x8a8098, 0x6e6478, 0xa08070, 0x7a8aa0, 0x9a7aa8];
  const roids = [];
  for (let tries = 0; roids.length < 110 && tries < 4000; tries++) {
    const a = R() * Math.PI * 2, rr = 34 + Math.sqrt(R()) * 230, y = -50 + R() * 170, r = 2.5 + R() * R() * 14;
    const p = new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr);
    if (roids.some((q) => q.p.distanceTo(p) < q.r + r + 7)) continue;
    if (Math.abs(p.y) < r + 6 && Math.hypot(p.x, p.z) < 60 + r) continue;   // keep the hub + wings clear
    // small rocks are loose: shoot them hard enough and they drift off (zero-G, so they take ages to come back)
    const loose = r < 5.5, grp = new THREE.Group(); grp.position.copy(p); scene.add(grp);
    const m = mesh(GEO.lowSphere, ROCK[roids.length % ROCK.length], { parent: grp }); m.scale.setScalar(r * 2); m.rotation.set(R() * 3, R() * 3, R() * 3);
    for (let k = 0; k < 3; k++) { // craters
      const d = new THREE.Vector3(R() - 0.5, R() * 0.6, R() - 0.5).normalize();
      const c = mesh(GEO.lowSphere, 0x4a4256, { parent: grp, outline: false }); c.scale.set(r * 0.5, r * 0.12, r * 0.5);
      c.position.copy(d).multiplyScalar(r * 0.97); c.lookAt(0, 0, 0); c.rotateX(Math.PI / 2);
    }
    const rc = P.addSphere(p, r);
    if (loose) movers.push({ obj: grp, cols: [rc], origin: p.clone(), travel: new THREE.Vector3(), period: 1, t: 0, vel: rc.vel, mass: r * r * r * 0.6, spring: 0.08, damp: 0.15 });
    roids.push({ p, r, x: p.x, z: p.z, y: p.y + r, top: p.clone().setY(p.y + r) });
  }
  // pads from the hub edge to the nearest big low rocks, and rock-to-rock outward hops
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5, from = new THREE.Vector3(Math.cos(a) * 15, 0, Math.sin(a) * 15);
    const n = nearest(roids, { x: from.x * 5, z: from.z * 5 }, (q) => q.r > 5 && q.y < 40 && q.y > -10);
    if (n) launchPad(scene, from, n.top, 8);
  }
  for (let i = 0; i < roids.length; i += 4) {
    const q = roids[i]; if (q.r < 6) continue;
    const n = nearest(roids, q, (o) => o.r > 5 && Math.abs(o.y - q.y) < 30 && Math.hypot(o.x, o.z) > Math.hypot(q.x, q.z));
    if (!n) continue;
    makeTrampoline(scene, scene, q.top.clone(), C.trampDir, { launchSpeed: ballistic(q.top.clone().setY(q.y + 0.3), n.top, Math.max(q.y, n.y) + 10).length(),
      dir: ballistic(q.top.clone().setY(q.y + 0.3), n.top, Math.max(q.y, n.y) + 10).normalize(), blend: 0.92 });
  }
  // satellites + girders
  for (let i = 0; i < 10; i++) {
    const a = i * 0.63 + 0.4, r = 60 + (i % 5) * 38, c = new THREE.Vector3(Math.cos(a) * r, 8 + (i % 4) * 18, Math.sin(a) * r);
    if (roids.some((q) => q.p.distanceTo(c) < q.r + 14)) continue;
    slab(scene, c, new THREE.Vector3(4, 4, 4), i % 2 ? 0xe0e0e0 : 0xd8b04a).tags.wallrun = true;
    slab(scene, c.clone().add(new THREE.Vector3(7, 0, 0)), new THREE.Vector3(8, 0.3, 4), 0x2b4aa8);
    slab(scene, c.clone().add(new THREE.Vector3(-7, 0, 0)), new THREE.Vector3(8, 0.3, 4), 0x2b4aa8);
    const dish = mesh(GEO.cone, 0xffffff, { parent: scene }); dish.scale.set(3, 1, 3); dish.position.copy(c).setY(c.y + 2.6); dish.rotation.x = Math.PI;
  }
  for (let i = 0; i < 26; i++) {
    const a = R() * Math.PI * 2, r = 50 + R() * 190, c = new THREE.Vector3(Math.cos(a) * r, -20 + R() * 120, Math.sin(a) * r);
    if (roids.some((q) => q.p.distanceTo(c) < q.r + 12)) continue;
    const along = R() < 0.5, len = 12 + R() * 16;
    slab(scene, c, along ? new THREE.Vector3(len, 1.2, 1.6) : new THREE.Vector3(1.6, 1.2, len), i % 3 ? 0xd06a3a : DARK);
  }
  // drifting junk (moving platforms with long slow travel)
  for (let i = 0; i < 12; i++) {
    const a = i * 0.52, r = 45 + (i % 4) * 45, c = new THREE.Vector3(Math.cos(a) * r, 5 + (i % 3) * 22, Math.sin(a) * r);
    const t = new THREE.Vector3(-Math.sin(a), (i % 2 ? 0.3 : -0.3), Math.cos(a)).multiplyScalar(16);
    drifter(scene, c, new THREE.Vector3(6, 1, 6), t, 16 + R() * 8, i % 2 ? 0x9a8ac0 : 0x6a7a9a);
  }
  // the broken orbital ring: chunks of track at r=165 with gaps; fins on every other chunk to wall-run between
  for (let i = 0; i < 40; i++) {
    if (i % 10 !== 0 && (i % 7 === 3 || i % 11 === 6)) continue; // broken bits (the 4 express landings stay)
    const a = (i / 40) * Math.PI * 2, c = new THREE.Vector3(Math.cos(a) * 165, 46, Math.sin(a) * 165);
    slab(scene, c, new THREE.Vector3(14, 2, 14), i % 2 ? HULL : 0xa8b0c8);
    const light = mesh(GEO.box, 0x7ff0ff, { parent: scene, outline: false, emissive: 1 }); light.scale.set(14.1, 0.4, 14.1); light.position.copy(c);
    if (i % 2 === 0) {
      const outward = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a));
      const fc = c.clone().add(new THREE.Vector3(outward ? Math.sign(Math.cos(a)) * 6.5 : 0, 6, outward ? 0 : Math.sign(Math.sin(a)) * 6.5));
      slab(scene, fc, outward ? new THREE.Vector3(1, 10, 14) : new THREE.Vector3(14, 10, 1), HAZ).tags.wallrun = true;
    }
  }
  // ring express: pads at the wing tips (x) and the hub edge (z) straight up to the ring
  for (const [fx, fy, fz, tx, tz] of [[46, -0.25, 0, 165, 0], [-46, -0.25, 0, -165, 0], [0, 0, 15, 0, 165], [0, 0, -15, 0, -165]])
    launchPad(scene, new THREE.Vector3(fx, fy, fz), new THREE.Vector3(tx, 47, tz), 14);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; bumperChain(scene, [0.25, 0.5, 0.75].map((t) => [Math.cos(a) * (30 + t * 130), 10 + t * 30 + Math.sin(t * Math.PI) * 10, Math.sin(a) * (30 + t * 130)])); }
  for (let i = 0; i < 22; i++) { const a = i * 0.29, r = 70 + (i % 5) * 35; anchorRock(scene, new THREE.Vector3(Math.cos(a) * r, -10 + (i % 6) * 18, Math.sin(a) * r)); }
}

// ------------------------------------------------------------ SPAGHETTI JUNCTION
// A ~300 m highway interchange at synthwave dusk, built for speed. Ten stations on stilts ring a central hub; the
// "roads" between them are GRIND RAILS that dip and climb (downhill = free speed). Every station has a boost pad
// aimed at the next one, speed gates hang over the rails, launch pads give you a shortcut over the odd gaps, and a
// 60 m corkscrew rail spirals down the hub tower. The stations are the GRAND PRIX checkpoints.
function buildRail(scene) {
  const R = rng(4242);
  const CONC = 0x463a66, TOP = 0x8a5cff, HUB = 0x2ee6c8;
  // hub + tower
  island(scene, 0, 0, 0, 18, HUB);
  column(scene, 0, -6, 3.2, 0, 52, 0xff3fa4, { cap: 0xffe14d, wallrun: true });
  P.addCyl(0, -6, 5, 51.4, 52); { const m = mesh(GEO.cyl, 0xffe14d, { parent: scene }); m.scale.set(10, 0.6, 10); m.position.set(0, 51.7, -6); }
  launchPad(scene, new THREE.Vector3(6, 0, 4), new THREE.Vector3(0, 52, -6), 6);
  // corkscrew: from the tower top, 3.2 turns down to the hub edge
  const helix = [];
  for (let i = 0; i <= 40; i++) { const u = i / 40, a = u * Math.PI * 2 * 3.2, rr = 7 + u * 6; helix.push([Math.cos(a) * rr, 52.6 - u * 51.6, -6 + Math.sin(a) * rr]); }
  makeRail(scene, helix, 0xffe14d, { posts: false });
  for (let i = 0; i < 6; i++) makeBody(scene, 'crate', new THREE.Vector3(-8 + i * 1.2, 0.36, 8), 0.7, C.crate, { mass: 6 });

  // stations around the loop
  const N = 10, st = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + Math.PI / 2;
    const rad = 125 + Math.sin(i * 1.9) * 22, y = Math.round(14 + Math.sin(i * 2.1 + 0.6) * 13);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const isl = island(scene, x, y, z, 7.5, TOP);
    column(scene, x, z, 2, -45, y - 1.2, CONC, { wallrun: true });
    st.push(isl);
  }
  // reverse so the loop runs counter-clockwise when you look down from the hub (purely aesthetic)
  for (let i = 0; i < N; i++) {
    const A = st[i], B = st[(i + 1) % N];
    const dir = new THREE.Vector3(B.x - A.x, 0, B.z - A.z); const gap = dir.length(); dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const from = new THREE.Vector3(A.x + dir.x * (A.r - 0.4), A.y + 0.7, A.z + dir.z * (A.r - 0.4));
    const to = new THREE.Vector3(B.x - dir.x * (B.r - 0.4), B.y + 0.7, B.z - dir.z * (B.r - 0.4));
    // main rail: dips (or humps) between stations, with a lazy S-bend
    const dip = i % 3 === 0 ? 10 : -14, wig = (R() - 0.5) * 18;
    const p1 = from.clone().lerp(to, 0.3).addScaledVector(side, wig).setY(from.y * 0.7 + to.y * 0.3 + dip * 0.8);
    const p2 = from.clone().lerp(to, 0.7).addScaledVector(side, -wig).setY(from.y * 0.3 + to.y * 0.7 + dip * 0.8);
    makeRail(scene, [from, p1, p2, to]);
    // a second, twistier parallel rail on every other gap (overtake lane)
    if (i % 2 === 1) {
      const f2 = from.clone().addScaledVector(side, 3.2), t2 = to.clone().addScaledVector(side, 3.2);
      makeRail(scene, [f2, f2.clone().lerp(t2, 0.25).addScaledVector(side, 9).setY(f2.y + 8), f2.clone().lerp(t2, 0.5).setY(Math.min(f2.y, t2.y) - 6),
        f2.clone().lerp(t2, 0.75).addScaledVector(side, -6).setY(t2.y + 7), t2]);
    }
    // speed gate hanging over the rail's middle
    if (i % 2 === 0) speedGate(scene, p1.clone().lerp(p2, 0.5).setY((p1.y + p2.y) / 2 + 1.2), p2.clone().sub(p1));
    // boost pad on the station, aimed down the rail
    boostPad(scene, new THREE.Vector3(A.x - dir.x * 2.5, A.y, A.z - dir.z * 2.5), dir, { speed: 26 });
    // launch-pad shortcut on some gaps
    if (i % 3 === 2) launchPad(scene, new THREE.Vector3(A.x - side.x * 4, A.y, A.z - side.z * 4), B.top.clone().addScaledVector(dir, -2), 10 + gap * 0.06);
  }
  // spokes: rails from the hub out to every other station (and a pad back from the rest)
  for (let i = 0; i < N; i++) {
    const S = st[i], d = new THREE.Vector3(S.x, 0, S.z).normalize();
    if (i % 2 === 0) {
      const a = d.clone().multiplyScalar(16.5).setY(0.7), b = new THREE.Vector3(S.x - d.x * 7, S.y + 0.7, S.z - d.z * 7);
      const mid = a.clone().lerp(b, 0.5).setY(Math.max(a.y, b.y) + 12);
      makeRail(scene, [a, a.clone().lerp(mid, 0.5).setY(a.y + 5), mid, b]);
    } else launchPad(scene, new THREE.Vector3(S.x - d.x * 4, S.y, S.z - d.z * 4), new THREE.Vector3(d.x * 9, 0, d.z * 9), 14);
  }
  // hub boost ring: pads pointing out to the spokes
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; boostPad(scene, new THREE.Vector3(Math.cos(a) * 11, 0, Math.sin(a) * 11), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), { speed: 24 }); }
  // floating anchors + bumpers between stations, for homing tech
  for (let i = 0; i < N; i += 2) { const A = st[i], B = st[(i + 1) % N];
    bumperChain(scene, [[(A.x + B.x) / 2, Math.max(A.y, B.y) + 16, (A.z + B.z) / 2]]); }
  sign(scene, 'GRIND = LAND ON A RAIL · JUMP OFF FOR A BOOST', new THREE.Vector3(0, 4.5, -2), '#ffe14d', 1.0);
  raceCourse = st.map((s) => s.top.clone().setY(s.y + 2.2));
  seaAndClouds(scene, 2000, 300, { sea: 0x2a0a4e, cloud: 0x7a3aa8 });
}

// ------------------------------------------------------------ TIDAL TEMPLE
// A low-gravity reef course: a safe central shrine, an island ring, rail shortcuts, and launch pads
// that let players choose between a quick low route and a higher, riskier line.
function buildTidal(scene) {
  const R = rng(7071), DEEP = 0x123a58, CORAL = [0xff6b8a, 0xffb347, 0x49e1d0, 0x9c83ff];
  island(scene, 0, 0, 0, 17, 0xc9b99d);
  column(scene, 0, -3, 4.5, 0, 32, 0x385c72, { geo: GEO.cyl, cap: 0x49e1d0 });
  const crown = mesh(GEO.torus, 0xffd166, { parent: scene, emissive: 0.8, outline: false });
  crown.scale.set(9, 9, 1); crown.rotation.x = Math.PI / 2; crown.position.set(0, 25, -3);
  makeTrampoline(scene, scene, new THREE.Vector3(0, 0, 0), C.tramp, { launchSpeed: 28 });
  sign(scene, 'SHRINE → REEF LOOP → SHRINE', new THREE.Vector3(0, 7, -9), '#ffe6a8', 1.2);
  for (let i = 0; i < 5; i++) makeBody(scene, 'crate', new THREE.Vector3(-5 + i * 2.2, 0.36, 7), 0.7, C.crate, { mass: 6 });

  const N = 10, reef = [];
  for (let i = 0; i < N; i++) {
    const a = i * Math.PI * 2 / N + 0.15, r = 72 + (i % 3) * 11;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = 10 + Math.sin(i * 1.7) * 11;
    const pad = island(scene, x, y, z, 6 + R() * 2.5, CORAL[i % CORAL.length]);
    column(scene, x, z, 2.2, -34, y - 1.2, DEEP, { wallrun: true });
    reef.push(pad);
    if (i % 2 === 0) makeTrampoline(scene, scene, pad.top, C.tramp, { launchSpeed: 21 + R() * 5 });
    if (i % 3 === 1) makeBody(scene, 'rock', pad.top.clone().add(new THREE.Vector3(0, 2, 0)), 1.4, CORAL[(i + 1) % CORAL.length], { mass: 10, floating: true });
    boostPad(scene, pad.top.clone().add(new THREE.Vector3(0, 0.05, 0)), new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), { speed: 27, w: 2.6, l: 4.5 });
  }
  for (let i = 0; i < N; i++) {
    const A = reef[i], B = reef[(i + 1) % N], dir = new THREE.Vector3(B.x - A.x, 0, B.z - A.z).normalize();
    const from = A.top.clone().addScaledVector(dir, A.r - 0.8).setY(A.y + 1.2);
    const to = B.top.clone().addScaledVector(dir, -(B.r - 0.8)).setY(B.y + 1.2);
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const mid = from.clone().lerp(to, 0.5).addScaledVector(side, (i % 2 ? -1 : 1) * (8 + R() * 7));
    mid.y = Math.max(from.y, to.y) + (i % 3 === 0 ? 9 : -3);
    makeRail(scene, [from, mid.clone().lerp(from, 0.25), mid, mid.clone().lerp(to, 0.75), to], CORAL[i % CORAL.length], { posts: false });
    if (i % 2 === 0) speedGate(scene, mid.clone().setY(mid.y + 1.2), to.clone().sub(from));
    if (i % 3 === 0) launchPad(scene, from, to, 10);
    if (i % 2 === 1) {
      const center = from.clone().lerp(to, 0.5).addScaledVector(side, -7).setY(Math.min(from.y, to.y) - 5);
      drifter(scene, center, new THREE.Vector3(6, 0.8, 6), new THREE.Vector3(0, 2, 0), 8 + R() * 4, CORAL[(i + 2) % CORAL.length]);
    }
  }
  // The inner stepping stones create a safer route back to the shrine.
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, x = Math.cos(a) * 38, z = Math.sin(a) * 38, y = 5 + (i % 2) * 4;
    island(scene, x, y, z, 4.5, CORAL[(i + 2) % CORAL.length]);
    if (i % 2 === 0) launchPad(scene, new THREE.Vector3(x, y, z), new THREE.Vector3(Math.cos(a + 0.25) * 72, 12, Math.sin(a + 0.25) * 72), 8);
  }
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, r = 48 + (i % 3) * 16;
    bumperChain(scene, [[Math.cos(a) * r, 5 + (i % 4) * 4, Math.sin(a) * r]]);
  }
  seaAndClouds(scene, 1800, 300, { sea: 0x0d7188, cloud: 0x73d9d0, seaY: -42 });
}

// ------------------------------------------------------------ PINBALL PIT
// A compact neon arena with a clean floor, raised corner stations, bumpers, moving platforms, and two grind lanes.
function buildPinball(scene) {
  const COLORS = [0xff3fa4, 0x3ff2ff, 0xffe14d, 0x7dff5a], RAD = 42;
  column(scene, 0, 0, RAD, -3, 0, 0x33264a, { geo: GEO.cyl, wallrun: false, cap: 0x4a3b68 });
  // Low perimeter rails keep the combat readable while leaving open escape routes above them.
  for (const [x, z, sx, sz] of [[0, -41, 78, 1.2], [0, 41, 78, 1.2], [-41, 0, 1.2, 78], [41, 0, 1.2, 78]]) {
    const wall = slab(scene, new THREE.Vector3(x, 2.5, z), new THREE.Vector3(sx, 5, sz), 0x21172f);
    wall.tags.wallrun = true;
    const stripe = mesh(GEO.box, 0xff3fa4, { parent: scene, emissive: 0.9, outline: false });
    stripe.scale.set(sx, 0.3, sz); stripe.position.set(x, 4.9, z);
  }
  const stations = [];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 25, z = Math.sin(a) * 25, y = 5 + (i % 2) * 3;
    const p = column(scene, x, z, 7, 0, y, COLORS[i], { geo: GEO.hex, cap: 0x181126 });
    stations.push(p);
    boostPad(scene, new THREE.Vector3(x, y + 0.1, z), new THREE.Vector3(-x, 0, -z), { speed: 30, w: 3, l: 5 });
    makeTrampoline(scene, scene, p.top, COLORS[(i + 1) % COLORS.length], { launchSpeed: 25 });
    column(scene, x, z, 1.4, y, y + 8, COLORS[(i + 1) % COLORS.length], { wallrun: true, emissive: 0.2 });
  }
  // Crossed rails let players cut through the middle or ride the outer edge.
  makeRail(scene, [[-32, 2, -17], [-16, 8, -5], [0, 3, 0], [17, 8, 5], [32, 2, 17]], 0x3ff2ff, { posts: false });
  makeRail(scene, [[32, 2, -17], [15, 7, -6], [0, 3, 0], [-16, 7, 6], [-32, 2, 17]], 0xffe14d, { posts: false });
  makeRail(scene, [[-31, 10, 0], [-14, 15, 0], [0, 12, 0], [15, 15, 0], [31, 10, 0]], 0xff3fa4, { posts: false });
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 18, z = Math.sin(a) * 18;
    bumperChain(scene, [[x, 2 + (i % 2) * 2, z], [x * 0.5, 4 + (i % 2) * 2, z * 0.5]]);
    speedGate(scene, new THREE.Vector3(Math.cos(a) * 30, 7, Math.sin(a) * 30), new THREE.Vector3(-Math.cos(a), 0.2, -Math.sin(a)), 2.8);
  }
  // Shoveable platforms make heavy shots matter even when nobody is directly hit.
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, center = new THREE.Vector3(Math.cos(a) * 12, 8 + (i % 2) * 3, Math.sin(a) * 12);
    floater(scene, center, new THREE.Vector3(7, 0.9, 5), COLORS[i], { mass: 24, spring: 0.7, damp: 0.7 });
  }
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, from = new THREE.Vector3(Math.cos(a) * 7, 0, Math.sin(a) * 7);
    const to = new THREE.Vector3(Math.cos(a) * 30, 5 + (i % 2) * 3, Math.sin(a) * 30);
    launchPad(scene, from, to, 9);
  }
  for (let i = 0; i < 6; i++) makeBody(scene, 'crate', new THREE.Vector3(-5 + i * 2, 0.36, 25), 0.7, C.crate, { mass: 6 });
  bumperChain(scene, [[0, 2.2, 0], [-8, 2.2, 5], [8, 2.2, -5]]);
  sign(scene, 'BANK · BOOST · BOUNCE · REPEAT', new THREE.Vector3(0, 13, -30), '#ffe14d', 1.1);
  seaAndClouds(scene, 1000, 180, { sea: 0x100a20, cloud: 0x6f328f, seaY: -40 });
}

// ------------------------------------------------------------ TOPPLE TOWERS
// Eight team-coloured towers hanging over the void in a ring round a central island, each joined to it by a
// block bridge. EVERYTHING you can see that's made of blocks can be blown apart: blast out a level's walls and the
// top of the tower comes crashing down. Each tower has its team's spawn core on the first floor (SPIRE SIEGE).
function buildSpires(scene) {
  const SIZE = 2.4, CELLS = 4, W = SIZE * CELLS, RAD = 62;
  island(scene, 0, 2.4, 0, 14, 0xd8c8a8);
  makeTrampoline(scene, scene, new THREE.Vector3(0, 2.4, 0), C.tramp, { launchSpeed: 26 });
  for (let i = 0; i < 4; i++) makeBody(scene, 'crate', new THREE.Vector3(-4 + i * 1.2, 2.8, 6), 0.7, C.crate, { mass: 6 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8, cx = Math.cos(a) * RAD, cz = Math.sin(a) * RAD;
    const face = Math.abs(cx) > Math.abs(cz) ? (cx > 0 ? 'x-' : 'x+') : (cz > 0 ? 'z-' : 'z+');
    const nrm = new THREE.Vector3(face === 'x+' ? 1 : face === 'x-' ? -1 : 0, 0, face === 'z+' ? 1 : face === 'z-' ? -1 : 0);
    const origin = new THREE.Vector3(cx - W / 2, 0, cz - W / 2);
    const t = buildTower(scene, i, origin, TEAM_COLORS[i], { cells: CELLS, levels: 12, size: SIZE, doorFace: face, floors: [4, 8] });
    const door = new THREE.Vector3(cx, SIZE, cz).addScaledVector(nrm, W / 2 + 1);
    const hubEdge = new THREE.Vector3(-cx, 0, -cz).normalize().multiplyScalar(-12.5).setY(2.4);
    buildBridge(scene, 100 + i, 0xcfc4b0, door.clone().addScaledVector(nrm, -1.2).setY(2.4), hubEdge, { width: 2, size: 2 });
    // jump pad on the hub up onto each roof (the roof is a great place to bomb from... and to get bombed)
    const roof = new THREE.Vector3(cx, (12 + 1) * SIZE, cz);
    launchPad(scene, new THREE.Vector3(-cx, 0, -cz).normalize().multiplyScalar(-9).setY(2.4), roof, 8);
    spires.push({ tower: t, color: TEAM_COLORS[i], spawn: blockTop(t, 2, 4, 2), door, hubEnd: hubEdge.clone(), center: new THREE.Vector3(cx, 2.4, cz), angle: a });
  }
  // stepping stones between neighbouring towers
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2 + Math.PI / 8;
    island(scene, Math.cos(a) * 52, 9 + (i % 2) * 6, Math.sin(a) * 52, 3, 0xb9a888);
    speedGate(scene, new THREE.Vector3(Math.cos(a) * 52, 15 + (i % 2) * 6, Math.sin(a) * 52), new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), 2.8);
  }
  // orbit rail: a full lap above the bridges, ride it to circle the siege and pick a roof
  makeRail(scene, Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI * 2; return [Math.cos(a) * 34, 11 + Math.sin(a * 2) * 2.5, Math.sin(a) * 34]; }), 0xffd84d, { posts: false });
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) boostPad(scene, new THREE.Vector3(Math.cos(a) * 7, 2.48, Math.sin(a) * 7), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), { speed: 30, w: 2.6, l: 4 });
  bumperChain(scene, [[0, 14, 0], [0, 22, 0]]);
  seaAndClouds(scene, 2000, 260, { sea: 0x1b0f2e, cloud: 0xffa9c6, seaY: -70 });
}


// ------------------------------------------------------------ CLOUDLINE CROSSING
// A readable ring of floating islands with deliberate launch routes, grind shortcuts and mid-air gates.
function buildCloudline(scene) {
  const colors = [0x79d8ed, 0xffc47a, 0xd49bff, 0x90f2d0];
  const nodes = [island(scene, 0, 0, 0, 15, 0x7788bd)];
  makeTrampoline(scene, scene, new THREE.Vector3(0, 0, 0), 0x48f0d4, { launchSpeed: 25 });
  sign(scene, 'CLOUDLINE · KEEP YOUR MOMENTUM', new THREE.Vector3(0, 8, -9), '#fff0c2', 1.05);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const r = 38 + (i % 2) * 4, y = 5 + Math.sin(i * 1.4) * 8;
    const n = island(scene, Math.cos(a) * r, y, Math.sin(a) * r, 8 + (i % 3) * 0.8, colors[i % colors.length]);
    nodes.push(n);
    if (i % 2 === 0) makeTrampoline(scene, scene, n.top, colors[(i + 1) % colors.length], { launchSpeed: 22 });
  }
  for (let i = 0; i < nodes.length; i++) {
    const A = nodes[i], B = nodes[(i + 1) % nodes.length];
    const dir = new THREE.Vector3(B.x - A.x, 0, B.z - A.z).normalize();
    const from = new THREE.Vector3(A.x + dir.x * (A.r - 1.4), A.y, A.z + dir.z * (A.r - 1.4));
    const to = new THREE.Vector3(B.x - dir.x * (B.r * 0.45), B.y, B.z - dir.z * (B.r * 0.45));
    launchPad(scene, from, to, 8 + Math.abs(B.y - A.y) * 0.3);
    if (i % 2 === 1) launchPad(scene, to, from, 8 + Math.abs(B.y - A.y) * 0.3);
    const mid = from.clone().lerp(to, 0.5);
    mid.y = Math.max(from.y, to.y) + 9;
    speedGate(scene, mid.clone().add(new THREE.Vector3(0, 2.5, 0)), dir, 2.8);
    if (i % 2 === 0) makeRail(scene, [from.clone().add(new THREE.Vector3(0, 2, 0)), mid, to.clone().add(new THREE.Vector3(0, 2, 0))], colors[i % colors.length], { posts: false });
    if (i < 4) bumperChain(scene, [from.clone().lerp(to, 0.25).add(new THREE.Vector3(0, 4, 0)), from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 7, 0)), from.clone().lerp(to, 0.75).add(new THREE.Vector3(0, 4, 0))]);
  }
  for (let i = 0; i < 5; i++) makeBody(scene, 'crate', new THREE.Vector3(-5 + i * 2.1, 0.38, 6), 0.7, C.crate, { mass: 6 });
  seaAndClouds(scene, 900, 150, { sea: 0x536aa6, cloud: 0xf7ddff, seaY: -75 });
}

// ------------------------------------------------------------ CLOSE QUARTERS
// Low cover and short wall-run routes keep fights in reach while preserving plenty of room to dodge.
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/** A big alley TV with a chunky bezel. Shows whatever screens.js is showing. */
export function tv(scene, pos, w, ry = 0) {
  const g = new THREE.Group(); g.position.copy(pos); g.rotation.y = ry; scene.add(g); const h = w * 0.75, box = (sx, sy, sz, x, y, z, c, e = 0) => { const m = mesh(GEO.box, c, { parent: g, emissive: e }); m.scale.set(sx, sy, sz); m.position.set(x, y, z); };
  box(w * 1.12, h * 1.14, w * 0.1, 0, 0, -w * 0.06, 0x1a1038); box(w * 1.17, h * 0.03, w * 0.12, 0, h * 0.585, -w * 0.05, 0xee1068, 0.8); box(w * 1.17, h * 0.03, w * 0.12, 0, -h * 0.585, -w * 0.05, 0xffc524, 0.8);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), tvMaterial); s.position.z = 0.02; s.userData.keep = true; g.add(s); return g;
}
let carpetMat = null;
function carpetFloor(scene, x, y, z, w, d) {
  if (!carpetMat) { const c = document.createElement('canvas'); c.width = c.height = 512; const q = c.getContext('2d'); q.fillStyle = '#160a44'; q.fillRect(0, 0, 512, 512); for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) { q.save(); q.translate(ox, oy); carpet(q, 512, 512, { n: 46, size: 40, alpha: 1, seed: 4 }); q.restore(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; carpetMat = new THREE.MeshBasicMaterial({ map: t }); }
  const g = new THREE.PlaneGeometry(w, d), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 9, uv.getY(i) * d / 9);
  const m = new THREE.Mesh(g, carpetMat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.userData.keep = true; scene.add(m);
}
// ------------------------------------------------------------ COSMIC LANES
// A bowling alley for giants, adrift in black light. Three 60 m lanes with real pins, balconies down both sides, ball-return
// rails, an arcade, a snack bar, and a TV the size of a house.
function buildLanes(scene) {
  const PINK = 0xee1068, YEL = 0xffc524, IND = 0x5b50ff, CY = 0x39e6ff, INK = 0x1a1038;
  slab(scene, V3(0, -1, 0), V3(84, 2, 120), INK); carpetFloor(scene, 0, 0.02, 32, 83, 55); for (const s of [-1, 1]) carpetFloor(scene, s * 33.5, 0.02, -27, 16, 63);
  for (let l = -1; l <= 1; l++) {   // lanes: glossy boards, arrows, neon gutters
    const x = l * 16; for (let k = 0; k < 7; k++) { const b = mesh(GEO.box, k % 2 ? 0xe39a45 : 0xf2bb68, { parent: scene, outline: false }); b.scale.set(1.5, 0.06, 62); b.position.set(x + (k - 3) * 1.5, 0.03, -27); }
    for (const s of [-1, 1]) { const g = mesh(GEO.box, 0x0a0428, { parent: scene, outline: false }); g.scale.set(2, 0.05, 62); g.position.set(x + s * 6.3, 0.025, -27); const n = mesh(GEO.box, [CY, PINK, YEL][l + 1], { parent: scene, emissive: 1, outline: false }); n.scale.set(0.22, 0.12, 62); n.position.set(x + s * 7.4, 0.06, -27); }
    for (let k = -2; k <= 2; k++) { const a = mesh(GEO.cone, PINK, { parent: scene, outline: false, emissive: 0.4 }); a.scale.set(0.7, 1.6, 0.05); a.rotation.x = -Math.PI / 2; a.position.set(x + k * 1.6, 0.075, -6 - (2 - Math.abs(k)) * 1.8); }
    rackPins(scene, x, -47); boostPad(scene, V3(x, 0.12, 0), V3(0, 0, -1), { speed: 34, w: 4, l: 5 });
    tv(scene, V3(x, 9.2, -57.2), 12);
  }
  // pin deck back wall and the sign above it
  wallrunWall(scene, V3(-42, 0, -60), V3(42, 17, -58), IND); for (let i = 0; i < 9; i++) { const s = mesh(GEO.sphere, [PINK, YEL, CY][i % 3], { parent: scene, emissive: 0.7 }); s.scale.setScalar(2); s.position.set(-36 + i * 9, 18, -59); }
  tv(scene, V3(0, 31, -64), 30); sign(scene, 'COSMIC LANES', V3(0, 47, -64), '#ffc524', 7);
  // balconies down both sides, with a ball-return rail along each edge
  for (const s of [-1, 1]) {
    slab(scene, V3(s * 37, 6.4, -20), V3(9, 0.8, 62), 0x3a2a9a); slab(scene, V3(s * 41.2, 8.6, -20), V3(0.6, 4, 62), PINK); for (let i = 0; i < 4; i++) column(scene, s * 34.5, -46 + i * 17, 0.8, 0, 6, [YEL, CY, PINK, YEL][i], { geo: GEO.cyl, emissive: 0.3 });
    launchPad(scene, V3(s * 28, 0, 16), V3(s * 37, 6.8, 6), 3); makeRail(scene, [[s * 32, 8, 14], [s * 31.6, 8.6, -10], [s * 31.6, 8.6, -34], [s * 24, 5, -52], [s * 12, 6.4, -40], [s * 8, 3, -12], [s * 9, 1.4, 14]], s > 0 ? CY : PINK, { posts: false });
    wallrunWall(scene, V3(s > 0 ? 40 : -42, 0, 12), V3(s > 0 ? 42 : -40, 8, 58), s > 0 ? 0x8a3bd6 : 0x19b8a6);
    for (let i = 0; i < 5; i++) { const z = 22 + i * 5, c = [PINK, IND, YEL, CY, 0x5bff7a][i]; slab(scene, V3(s * 38.4, 1.3, z), V3(1.8, 2.6, 1.7), INK); const f = mesh(GEO.box, c, { parent: scene, emissive: 0.9, outline: false }); f.scale.set(0.08, 0.9, 1.3); f.position.set(s * 37.46, 1.7, z); const m = mesh(GEO.box, c, { parent: scene, emissive: 0.6 }); m.scale.set(1.9, 0.4, 1.75); m.position.set(s * 38.4, 2.8, z); }
  }
  // ball returns: hop-up blocks between the lanes with a rack of balls on top
  for (const x of [-8, 8]) { slab(scene, V3(x, 0.7, 12), V3(3, 1.4, 6), 0xf8f4e6); for (let i = 0; i < 4; i++) { const b = mesh(GEO.sphere, [PINK, IND, CY, YEL][i], { parent: scene }); b.scale.setScalar(1.25); b.position.set(x, 1.95, 10 + i * 1.35); } }
  // seats, score desks, the snack bar
  for (const x of [-24, -16, 0, 16, 24]) { slab(scene, V3(x, 0.5, 26), V3(5, 1, 1.4), PINK); slab(scene, V3(x, 1.3, 27), V3(5, 1.6, 0.5), YEL); }
  slab(scene, V3(0, 1.1, 48), V3(26, 2.2, 1.4), IND); slab(scene, V3(0, 2.35, 48), V3(27, 0.3, 2.2), 0xf8f4e6); slab(scene, V3(0, 7, 52), V3(30, 0.6, 12), PINK); for (const s of [-1, 1]) column(scene, s * 13.5, 47.5, 0.6, 0, 6.7, YEL, { geo: GEO.cyl, emissive: 0.3 });
  tagSpot(scene, V3(-40, 4, 50), V3(1, 0, 0), 9, 0); tagSpot(scene, V3(40, 4, 51), V3(-1, 0, 0), 9, 5); tagSpot(scene, V3(0, 5, 58), V3(0, 0, -1), 10, 4);
  sign(scene, 'SNACKS · SHOES · BAD DECISIONS', V3(0, 8.8, 46), '#39e6ff', 1.6); makeTrampoline(scene, scene, V3(0, 0, 40), YEL, { launchSpeed: 21 }); wallrunWall(scene, V3(-42, 0, 58), V3(42, 9, 60), IND);
  // a lounge you can actually go inside, and a giant ball to run around
  building(scene, 27, 46, 14, 14, 2, 0x5b2bd6, { trim: YEL }); const gb = mesh(GEO.sphere, 0x3b1fd0, { parent: scene }); gb.scale.setScalar(13); gb.position.set(-27, 6.2, 45); P.addSphere(V3(-27, 6.2, 45), 6.5); for (const [a, b] of [[-0.12, 0.2], [0.12, 0.2], [0, 0.0]]) { const h = mesh(GEO.sphere, 0x05031a, { parent: scene, outline: false }); h.scale.setScalar(1.8); h.position.set(-27 + a * 12, 10.6 + b * 6, 45 - 4.4 + b * 4 - 0.4); }
  drifter(scene, V3(0, 7.5, -22), V3(8, 0.7, 5), V3(17, 0, 0), 11, YEL); dashRing(scene, V3(0, 12, 8), V3(0, -0.05, -1), 34); speedGate(scene, V3(-16, 3, -18), V3(0, 0, 1), 3); speedGate(scene, V3(16, 3, -18), V3(0, 0, 1), 3); bumperChain(scene, [[-12, 6, 30], [-6, 9, 34], [6, 9, 34], [12, 6, 30]]);
  for (let i = 0; i < 5; i++) makeBody(scene, 'ball', V3(-6 + i * 3, 0.6, 20), 1.1, [PINK, IND, CY, YEL, 0x5bff7a][i], { mass: 12, bounce: 0.3 });
  seaAndClouds(scene, 900, 130, { sea: 0x2a0a6e, cloud: 0x5b2bd6, seaY: -36 });
}
// ------------------------------------------------------------ HIGH ROLLER HEAVEN
// A casino built for giants: a roulette wheel you ride, two slot machines you can punch, a bridge of playing cards, chip-stack
// stairs, dice the size of cars, and a vault that is very much not locked.
function buildCasino(scene) {
  const RED = 0xc0143c, GOLD = 0xffc524, PINK = 0xee1068, IND = 0x5b50ff, FELT = 0x0f7a4a, CREAM = 0xf8f4e6, INK = 0x1a1038;
  slab(scene, V3(0, -1, 0), V3(92, 2, 92), INK); carpetFloor(scene, 0, 0.02, 0, 90, 90); for (const [x, z, w, d] of [[0, 45.6, 92, 0.8], [0, -45.6, 92, 0.8], [45.6, 0, 0.8, 92], [-45.6, 0, 0.8, 92]]) slab(scene, V3(x, 0.35, z), V3(w, 0.7, d), GOLD);
  // the wheel, dead centre, with a stepped rim
  column(scene, 0, 0, 13.4, 0, 0.7, 0x6b3d20, { geo: GEO.cyl, wallrun: false }); rouletteWheel(scene, 0, 1.3, 0, 12);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.39; column(scene, Math.cos(a) * 14.6, Math.sin(a) * 14.6, 0.45, 0, 3, GOLD, { geo: GEO.cyl, emissive: 0.4 }); }
  slotMachine(scene, -13, 0, -40, 1.25); slotMachine(scene, 13, 0, -40, 1.25); tv(scene, V3(0, 24, -46), 22); sign(scene, 'HIGH ROLLER HEAVEN', V3(0, 36, -46), '#ffc524', 5); sign(scene, 'HIT THE LEVER', V3(-13, 19.5, -38), '#39e6ff', 1.3); sign(scene, 'HIT THE LEVER', V3(13, 19.5, -38), '#39e6ff', 1.3);
  // chip stacks: stairs up both sides
  const chips = (x, z, h, c, r = 2) => { column(scene, x, z, r, 0, h, c, { geo: GEO.cyl }); for (let y = 0.4; y < h; y += 0.8) { const b = mesh(GEO.cyl, y % 1.6 < 0.8 ? CREAM : c, { parent: scene, outline: false }); b.scale.set(r * 2.06, 0.26, r * 2.06); b.position.set(x, y, z); } const t = mesh(GEO.cyl, CREAM, { parent: scene, outline: false }); t.scale.set(r * 1.2, 0.06, r * 1.2); t.position.set(x, h + 0.02, z); };
  for (const s of [-1, 1]) [[24, 24, 1.6, RED], [28, 20, 3.2, IND], [32, 15, 4.8, 0x19a86a], [33, 9, 6.4, PINK], [33, 3, 8, INK]].forEach(([x, z, h, c]) => chips(s * x, z, h, c));
  // the card bridges at the top of the stairs: over the wheel and back
  const deck = (x, y, z, w, d, rank, k, ry = 0) => { slab(scene, V3(x, y, z), V3(w, 0.4, d), CREAM); card(scene, rank, k, V3(x, y + 0.23, z), ry ? d : w, ry ? w : d, -Math.PI / 2, ry); };
  [['A', 0], ['K', 1], ['Q', 2], ['J', 3], ['10', 0]].forEach(([r, k], i) => deck(-24 + i * 12, 9.2 + (i === 2 ? 1 : i % 4 ? 0.6 : 0), -3, 8, 11, r, k));
  for (const s of [-1, 1]) { deck(s * 36, 9.6, -14, 8, 11, '7', s > 0 ? 1 : 3); wallrunWall(scene, V3(s * 40 - 0.3, 0, -34), V3(s * 40 + 0.3, 14, -20), CREAM); card(scene, s > 0 ? 'Q' : 'K', 1, V3(s * 39.6, 7, -27), 9, 13, 0, -s * Math.PI / 2); launchPad(scene, V3(s * 30, 0, -22), V3(s * 36, 9.8, -14), 4); makeRail(scene, [[s * 33, 9.6, 1], [s * 30, 13, -18], [s * 14, 18.5, -37], [0, 15, -30], [s * -10, 12, -14], [s * -4, 11.4, -3]], s > 0 ? GOLD : PINK, { posts: false }); }
  // craps tables, felt on top, with dice you can throw
  for (const s of [-1, 1]) { slab(scene, V3(s * 20, 0.8, 34), V3(12, 1.6, 6), 0x6b3d20); slab(scene, V3(s * 20, 1.65, 34), V3(11, 0.12, 5), FELT); sign(scene, s > 0 ? 'CRAPS' : 'BLACKJACK', V3(s * 20, 5.6, 34), '#ffc524', 1.2); for (let i = 0; i < 2; i++) dieSkin(makeBody(scene, 'crate', V3(s * 20 + i * 3 - 1.5, 2.7, 34), 1.8, 0xffffff, { mass: 6, bounce: 0.45 })); }
  for (const [x, z] of [[-8, 20], [8, 20]]) dieSkin(makeBody(scene, 'crate', V3(x, 1.3, z), 2.4, 0xffffff, { mass: 9, bounce: 0.4 }));
  bank(scene, -34, 36, 18, 16, 2, { vault: 45 }); building(scene, 35, 37, 14, 14, 3, RED, { trim: GOLD }); sign(scene, 'HOTEL', V3(35, 17, 44), '#ff5a9a', 2);
  // chandelier lift, neon pillars, rings to fly through
  drifter(scene, V3(0, 6, 22), V3(5, 0.6, 5), V3(0, 5, 0), 9, GOLD); for (const [x, z, c] of [[-42, -42, PINK], [42, -42, GOLD], [-42, 12, IND], [42, 12, PINK]]) column(scene, x, z, 1.2, 0, 20, c, { geo: GEO.cyl, emissive: 0.35 });
  dashRing(scene, V3(0, 14, 16), V3(0, 0, -1), 32); boostPad(scene, V3(0, 0.12, 24), V3(0, 0, -1), { speed: 26, w: 4, l: 4 }); makeTrampoline(scene, scene, V3(-20, 0, 6), GOLD, { launchSpeed: 22 }); makeTrampoline(scene, scene, V3(20, 0, 6), PINK, { launchSpeed: 22 }); makeTrampoline(scene, scene, V3(0, 0, -30), IND, { launchSpeed: 26 }); bumperChain(scene, [[-20, 13, -30], [-10, 16, -26], [10, 16, -26], [20, 13, -30]]);
  seaAndClouds(scene, 900, 130, { sea: 0x3a0a2a, cloud: 0x8a2a4a, seaY: -36 });
}
// ------------------------------------------------------------ AIRHEAD ARENA
// A trampoline park. Six rows of beds with padded walkways, sloped wall beds down the sides, hoops you jump through yourself,
// a foam pit and an inflatable castle. Bounce without touching the pads and every bounce goes higher.
function bed(scene, x, y, z, w, d, color, speed = 19) {
  const v = mesh(GEO.box, 0x1a1038, { parent: scene, outline: false }); v.scale.set(w - 0.5, 0.12, d - 0.5); v.position.set(x, y, z); v.userData.keep = true; for (const s of [-1, 1]) { const a = mesh(GEO.box, color, { parent: v, outline: false, emissive: 0.5 }); a.scale.set(0.5, 1.2, 0.05); a.position.set(0, 0, s * 0.18); const b = mesh(GEO.box, color, { parent: v, outline: false, emissive: 0.5 }); b.scale.set(0.05, 1.2, 0.4); b.position.set(s * 0.225, 0, 0); }
  const col = P.addBox(V3(x - w / 2, y - 0.5, z - d / 2), V3(x + w / 2, y + 0.05, z + d / 2)), t = { col, vis: v, bed: y, normal: V3(0, 1, 0), launchSpeed: speed, dir: null, blend: 0, mover: null, lastLaunch: 0, squash: 1, baseScaleY: 1 }; col.tags.trampoline = t; trampolines.push(t); return t;
}
function buildAirhead(scene) {
  const PINK = 0xee1068, GOLD = 0xffc524, CY = 0x39e6ff, IND = 0x5b50ff, LIME = 0x5bff7a, CREAM = 0xf8f4e6, cols = [PINK, GOLD, CY, IND, LIME], Y = 1;
  slab(scene, V3(0, -1.2, 0), V3(86, 1.6, 86), IND);
  // the grid: 5 x 5 beds of 8 m on a 10.4 m pitch, pads between them
  const g = 10.4, half = g * 2.5; for (let i = 0; i <= 5; i++) { slab(scene, V3(-half + i * g, 0.3, 0), V3(2.4, 1.4, half * 2 + 2.4), i % 2 ? PINK : CREAM); } for (let i = 0; i < 5; i++) for (let j = 0; j <= 5; j++) slab(scene, V3(-half + (i + 0.5) * g, 0.28, -half + j * g), V3(g - 2.4, 1.4, 2.4), (i + j) % 2 ? GOLD : CREAM);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (!(i === 2 && j === 2)) bed(scene, -half + (i + 0.5) * g, 0.8, -half + (j + 0.5) * g, g - 2.4, g - 2.4, cols[(i * 2 + j) % 5], (i + j) % 4 === 0 ? 24 : 19);
  bed(scene, 0, 0.8, 0, g - 2.4, g - 2.4, 0xffffff, 32);   // the big one in the middle
  // spawn decks front and back
  for (const s of [-1, 1]) { slab(scene, V3(0, 0.3, s * 34), V3(86, 1.4, 14), s > 0 ? CREAM : 0xffd6ec); }
  // wall beds: run at them and they fire you back across the park
  for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) {
    const x = s * 31, z = k * 15, c = cols[(k + 3 + (s > 0)) % 5], v = mesh(GEO.box, 0x1a1038, { parent: scene }); v.scale.set(0.5, 8, 12); v.position.set(x, 6, z); const e = mesh(GEO.box, c, { parent: scene, emissive: 0.5, outline: false }); e.scale.set(0.56, 4, 6); e.position.set(x, 6, z); const f = mesh(GEO.box, 0x1a1038, { parent: scene, outline: false }); f.scale.set(0.62, 3, 5); f.position.set(x, 6, z);
    const col = P.addBox(V3(x - 0.3, 2, z - 6), V3(x + 0.3, 10, z + 6)); col.tags.trampoline = { col, vis: v, bed: 6, normal: V3(-s, 0, 0), launchSpeed: 24, dir: V3(-s * 0.78, 0.62, 0).normalize(), blend: 0.75, mover: null, lastLaunch: 0, squash: 1 }; trampolines.push(col.tags.trampoline); slab(scene, V3(x, 1.3, z), V3(1.2, 1.4, 12.4), CREAM);
    slab(scene, V3(s * 37, 0.3, z), V3(10.5, 1.4, 15), k ? GOLD : PINK);
  }
  // hoops: over the corner beds and one stupidly high one in the middle
  for (const [x, z, y, r] of [[-20.8, -20.8, 11, 0], [20.8, -20.8, 11, 0], [-20.8, 20.8, 11, Math.PI], [20.8, 20.8, 11, Math.PI]]) hoop(scene, x, y, z, r); hoop(scene, 0, 21, 0, 0, 2.6); sign(scene, 'DUNK YOURSELF', V3(0, 28, -4), '#ff7a1a', 2.4);
  for (let i = 0; i < 7; i++) makeBody(scene, 'ball', V3(-9 + i * 3, 2, 32), 1.2, [0xff7a1a, PINK, CY, LIME][i % 4], { mass: 2.5, bounce: 0.85 });
  // foam pit behind spawn, sunk into its own box, with a climb out
  slab(scene, V3(0, -1.4, 53), V3(30, 1, 24), IND); for (const [x, z, w, d] of [[-15, 53, 1.4, 24], [15, 53, 1.4, 24], [0, 65, 31.4, 1.4]]) slab(scene, V3(x, 0.4, z), V3(w, 3, d), PINK); foamPit(scene, 0, 53, 28, 23, 1.2, 2.1, [PINK, GOLD, CY, IND, LIME, 0xff7a1a]); slab(scene, V3(0, 12, 60), V3(8, 0.8, 6), GOLD); launchPad(scene, V3(-20, 1, 38), V3(0, 12.6, 60), 5); sign(scene, 'FOAM PIT', V3(0, 6, 65), '#39e6ff', 2);
  // the inflatable castle at the far end
  const cz = -54; slab(scene, V3(0, 0, cz), V3(34, 2, 26), PINK); for (let i = -1; i <= 1; i++) bed(scene, i * 9, 1.4, cz, 8.4, 14, cols[i + 2], 21); for (const [x, z] of [[-16, cz - 12], [16, cz - 12], [-16, cz + 12], [16, cz + 12]]) { column(scene, x, z, 2.6, 0, 13, x < 0 ? GOLD : CY, { geo: GEO.cyl }); const c = mesh(GEO.cone, PINK, { parent: scene }); c.scale.set(6.4, 6, 6.4); c.position.set(x, 16, z); }
  wallrunWall(scene, V3(-14, 1, cz - 13), V3(14, 10, cz - 11), CY); for (const s of [-1, 1]) wallrunWall(scene, V3(s * 16 - 0.8, 1, cz - 10), V3(s * 16 + 0.8, 8, cz + 10), GOLD); slab(scene, V3(0, 9.4, cz + 12), V3(28, 1.4, 1.6), LIME); tv(scene, V3(0, 22, cz - 14), 20); sign(scene, 'AIRHEAD ARENA', V3(0, 33, cz - 14), '#ee1068', 5);
  for (const s of [-1, 1]) makeRail(scene, [[s * 38, 3, 36], [s * 40, 12, 14], [s * 38, 15, -14], [s * 24, 14, -36], [s * 8, 11.4, cz + 12]], s > 0 ? CY : PINK, { posts: false });
  dashRing(scene, V3(0, 14, 22), V3(0, 0, -1), 32); dashRing(scene, V3(0, 14, -22), V3(0, 0, 1), 32); bumperChain(scene, [[-14, 15, 0], [-7, 18, 5], [7, 18, 5], [14, 15, 0]]); building(scene, 37, 53, 14, 12, 2, 0xff8ad8, { trim: CREAM, y0: -0.4 }); slab(scene, V3(37, -0.9, 52), V3(18, 1, 23), IND); sign(scene, 'SOCKS €4', V3(37, 11, 60), '#ffc524', 1.4);
  seaAndClouds(scene, 900, 130, { sea: 0x5ad0ff, cloud: 0xffe0f4, seaY: -36 });
}
// ------------------------------------------------------------ TAG, YOU'RE TOAST
// Laser tag. A dark maze of mirror walls: bullets bounce off them forever and get faster doing it. Catwalks over the top, a tower
// in the middle, and six beacons. Light them all and everyone else's vest shorts out.
function buildLaser(scene) {
  const PINK = 0xee1068, CY = 0x39e6ff, LIME = 0x5bff7a, GOLD = 0xffc524, VIO = 0x8a5bff, INK = 0x120a30, neon = [PINK, CY, LIME, GOLD, VIO], N = 7, C10 = 10, H = 4.4, half = N * C10 / 2;
  slab(scene, V3(0, -1, 0), V3(78, 2, 78), 0x140a38); carpetFloor(scene, 0, 0.02, 0, 76, 76);
  const strip = (x, y, z, sx, sy, sz, c) => { const m = mesh(GEO.box, c, { parent: scene, emissive: 1, outline: false }); m.scale.set(sx, sy, sz); m.position.set(x, y, z); };
  const mirror = (x, z, w, d, h, c) => { const col = slab(scene, V3(x, h / 2, z), V3(w, h, d), 0x4a4ab8); col.tags.mirror = true; col.tags.wallrun = true; strip(x, h + 0.04, z, w + 0.12, 0.12, d + 0.12, c); strip(x, 0.12, z, w + 0.12, 0.1, d + 0.12, c); if (w > d) for (const s of [-1, 1]) strip(x + s * w * 0.18, h * 0.55, z, 0.1, h * 0.5, d + 0.06, 0xcfd8ff); else for (const s of [-1, 1]) strip(x, h * 0.55, z + s * d * 0.18, w + 0.06, h * 0.5, 0.1, 0xcfd8ff); };
  for (const [x, z, w, d] of [[0, -38.5, 78, 1], [0, 38.5, 78, 1], [-38.5, 0, 1, 78], [38.5, 0, 1, 78]]) mirror(x, z, w, d, 9, VIO);
  // the maze: walk every cell so nothing is ever sealed off, then knock out half of what's left so it flows
  const R = rng(1997), seen = new Set(['3,6']), open = new Set(), path = [[3, 6]], key = (a, b, c, d) => a < c || b < d ? `${a},${b}|${c},${d}` : `${c},${d}|${a},${b}`;
  while (path.length) { const [i, j] = path[path.length - 1], nx = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !seen.has(a + ',' + b)); if (!nx.length) { path.pop(); continue; } const [a, b] = nx[Math.floor(R() * nx.length)]; seen.add(a + ',' + b); open.add(key(i, j, a, b)); path.push([a, b]); }
  let k = 0; const mid = (i, j) => i === 3 && j === 3; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (const [a, b] of [[i + 1, j], [i, j + 1]]) { if (a >= N || b >= N || open.has(key(i, j, a, b)) || mid(i, j) || mid(a, b) || R() < 0.2) continue; const x = -half + (i + 0.5) * C10, z = -half + (j + 0.5) * C10, c = neon[k++ % 5]; if (a > i) mirror(x + 5, z, 0.6, 7.4, H, c); else mirror(x, z + 5, 7.4, 0.6, H, c); }
  // tower in the middle, catwalks out to four corner decks, pads up from the floor
  column(scene, 0, 0, 3, 0, 8, 0x2a2466, { geo: GEO.cyl, tags: { mirror: true } }); column(scene, 0, 0, 4.4, 8, 8.6, VIO, { geo: GEO.cyl, wallrun: false, emissive: 0.3 }); for (const s of [-1, 1]) { slab(scene, V3(s * 13.4, 8.3, 0), V3(18.4, 0.5, 3), 0x3a2f8a); slab(scene, V3(0, 8.3, s * 13.4), V3(3, 0.5, 18.4), 0x3a2f8a); for (const q of [-1, 1]) { strip(s * 13.4, 8.6, q * 1.45, 18.4, 0.1, 0.12, CY); strip(q * 1.45, 8.6, s * 13.4, 0.12, 0.1, 18.4, PINK); } slab(scene, V3(s * 25, 8.3, 0), V3(6, 0.5, 6), VIO); slab(scene, V3(0, 8.3, s * 25), V3(6, 0.5, 6), VIO); launchPad(scene, V3(s * 30, 0, s * 10), V3(s * 25, 8.7, 0), 3); launchPad(scene, V3(s * -10, 0, s * 30), V3(0, 8.7, s * 25), 3); }
  for (const [x, z] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) makeRail(scene, [[x * 25, 9.8, z * 3], [x * 31, 9.4, z * 22], [x * 22, 8.8, z * 32], [x * 6, 9.6, z * 27]], x * z > 0 ? LIME : GOLD, { posts: false });
  // beacons on the outer walls and one at the top
  for (const [p, n] of [[V3(-37.4, 3, -20), V3(1, 0, 0)], [V3(37.4, 3, 20), V3(-1, 0, 0)], [V3(20, 3, -37.4), V3(0, 0, 1)], [V3(-20, 3, 37.4), V3(0, 0, -1)], [V3(0, 11, 0), V3(0, 0, 1)]]) beacon(scene, p, n);
  tv(scene, V3(0, 21, -42), 20); sign(scene, 'TAG, YOU\'RE TOAST', V3(0, 32, -42), '#5bff7a', 4.5); sign(scene, 'SHOOT THE WALLS', V3(0, 6.6, 26), '#39e6ff', 1.2); dashRing(scene, V3(0, 12, 20), V3(0, 0, -1), 30); makeTrampoline(scene, scene, V3(-30, 0, -30), PINK, { launchSpeed: 20 }); makeTrampoline(scene, scene, V3(30, 0, 30), CY, { launchSpeed: 20 });
  seaAndClouds(scene, 900, 130, { sea: 0x080020, cloud: 0x1a0a4a, seaY: -36 });
}
// ------------------------------------------------------------ BUBBLE BATH BEACH
// The future as promised by a 2007 desktop: glass, grass, goldfish and very clean water. You can swim in it. Two waterslides,
// diving boards, a giant duck you can shove, and bubbles that carry you up when you pop them.
function buildAero(scene) {
  const WHITE = 0xf6fdff, AQUA = 0x2ad0f0, LIME = 0x8ae02a, SKYB = 0x2a9af8, ORANGE = 0xff9a1a, GRASS = 0x62c83a, D = 5.2;
  const glass = new THREE.MeshPhongMaterial({ color: 0x8aeeff, transparent: true, opacity: 0.42, shininess: 120, specular: 0xffffff, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }), wm = water(0x18b8ee); wm.transparent = true; wm.opacity = 0.62; wm.depthWrite = false; wm.side = THREE.DoubleSide;
  // deck around the pool, tiled basin inside
  slab(scene, V3(0, -1, 27), V3(84, 2, 30), WHITE); slab(scene, V3(0, -1, -31), V3(84, 2, 26), WHITE); for (const s of [-1, 1]) slab(scene, V3(s * 33, -1, -3), V3(18, 2, 30), WHITE);
  slab(scene, V3(0, -D - 0.5, -3), V3(50, 1, 32), 0x9ae8ff); for (const s of [-1, 1]) { slab(scene, V3(s * 24.5, -D / 2 - 1, -3), V3(1, D, 30), 0x5ad0f8); slab(scene, V3(0, -D / 2 - 1, -3 + s * 15.5), V3(50, D, 1), 0x5ad0f8); } for (let i = -3; i <= 3; i++) { const m = mesh(GEO.box, 0x2a8ae8, { parent: scene, outline: false }); m.scale.set(0.5, 0.04, 28); m.position.set(i * 6.5, -D + 0.03, -3); }
  waterPool(scene, 0, -3, 48, 30, -0.35, D, wm); goldfish(scene, 26, [0xff7a1a, 0xffa21a, 0xffffff, 0xff5a2a, 0xffd23a]);
  for (const [x, z, w, d] of [[0, 12.3, 49, 0.6], [0, -18.3, 49, 0.6], [-24.3, -3, 0.6, 31], [24.3, -3, 0.6, 31]]) slab(scene, V3(x, 0.06, z), V3(w, 0.14, d), AQUA);
  // grass hills at the corners: glossy, round, perfect
  for (const [x, z, r] of [[-37, 37, 9], [38, 36, 10], [-39, -38, 11], [40, -39, 8]]) { const m = mesh(GEO.sphere, GRASS, { parent: scene }); m.scale.set(r * 2, r * 0.9, r * 2); m.position.set(x, 0, z); P.addCyl(x, z, r * 0.72, -1, r * 0.3); P.addCyl(x, z, r * 0.4, 0, r * 0.43); for (let i = 0; i < 4; i++) { const a = i * 1.8 + x, f = mesh(GEO.sphere, i % 2 ? 0xffffff : 0xffd23a, { parent: scene, emissive: 0.2 }); f.scale.setScalar(0.5); f.position.set(x + Math.cos(a) * r * 0.62, r * 0.36, z + Math.sin(a) * r * 0.62); } }
  // glass towers + wind turbines on the horizon side, all walkable tops
  for (const [x, z, r, h, c] of [[-30, -30, 4.5, 22, AQUA], [30, -30, 4.5, 28, LIME], [0, -42, 3.4, 16, SKYB]]) { column(scene, x, z, r, 0, h, WHITE, { geo: GEO.cyl }); for (let y = 2; y < h - 1; y += 2.6) { const b = mesh(GEO.cyl, c, { parent: scene, outline: false, emissive: 0.25 }); b.scale.set(r * 2.04, 1.5, r * 2.04); b.position.set(x, y, z); } column(scene, x, z, r + 1.6, h, h + 0.7, c, { geo: GEO.cyl, wallrun: false }); launchPad(scene, V3(x * 0.75 + (x ? 0 : 7), 0, z + 9), V3(x, h + 0.8, z), 4); }
  for (const [x, z, h] of [[-54, -48, 30], [-62, -14, 36], [58, -50, 34]]) { column(scene, x, z, 0.9, -20, h, WHITE, { geo: GEO.cyl }); const hub = new THREE.Group(); hub.position.set(x, h, z + 1.4); hub.userData.keep = true; scene.add(hub); for (let i = 0; i < 3; i++) { const a = i * 2.094, m = mesh(GEO.box, WHITE, { parent: hub }); m.scale.set(1.1, 12, 0.25); m.position.set(Math.sin(a) * 6.4, Math.cos(a) * 6.4, 0); m.rotation.z = -a; } const n = mesh(GEO.sphere, AQUA, { parent: hub }); n.scale.setScalar(2); spinners.push({ obj: hub, axis: 'z', speed: 0.9 }); }
  // waterslides: a grind rail inside a clear tube, top of the towers down into the pool
  for (const [pts, c] of [[[[-30, 24, -26], [-39, 20, -12], [-37, 15.5, 6], [-27, 11, 9], [-22, 8, -2], [-28, 5.4, -11], [-24, 3, -14], [-13, 1.1, -8]], ORANGE], [[[30, 30, -26], [40, 25, -10], [37, 20, 9], [24, 16, 12], [18, 12.5, 0], [27, 9, -11], [26, 5, -3], [13, 1.1, -2]], 0xff5ac8]]) { makeRail(scene, pts, c, { posts: false }); const curve = new THREE.CatmullRomCurve3(pts.map((p) => V3(p[0], p[1] + 0.95, p[2]))), t = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 1.75, 12, false), glass); t.userData.keep = true; t.renderOrder = 2; scene.add(t); }
  // diving boards, the duck, rafts, beach balls
  for (const s of [-1, 1]) { slab(scene, V3(s * 9, 1.6, 15.5), V3(1.6, 3.2, 1.6), AQUA); slab(scene, V3(s * 9, 3.4, 12.6), V3(1.8, 0.3, 7), WHITE); makeTrampoline(scene, scene, V3(s * 9, 3.55, 9.9), ORANGE, { launchSpeed: 22 }); }
  { const mv = floater(scene, V3(-3, 0.1, -9), V3(7, 1.6, 7), 0xffd21f, { mass: 24, spring: 0.35 }); scene.remove(mv.obj); const g = new THREE.Group(); g.position.set(-3, 0.1, -9); scene.add(g); mv.obj = g; const a = (geo, c, sx, sy, sz, x, y, z, rx = 0) => { const m = mesh(geo, c, { parent: g }); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.x = rx; }; a(GEO.torus, 0xffd21f, 7.4, 7.4, 7, 0, 0, 0, Math.PI / 2); a(GEO.sphere, 0xffd21f, 4.4, 3.4, 4.6, 0, 1, -2.9); a(GEO.sphere, 0xffd21f, 3.6, 3.4, 3.6, 0, 3.1, -3); a(GEO.sphere, 0xff7a1a, 1.8, 0.7, 1.6, 0, 2.7, -4.9); for (const s of [-1, 1]) { a(GEO.sphere, 0x101018, 0.5, 0.6, 0.35, s * 0.85, 3.6, -4.4); a(GEO.sphere, 0xffffff, 0.18, 0.18, 0.1, s * 0.8, 3.75, -4.6); } a(GEO.cone, 0xffd21f, 2, 2, 1.2, 0, 1.1, 3.6, 0.7); }
  for (const [x, z, c] of [[12, 4, 0xff5ac8], [-15, 5, LIME], [15, -13, ORANGE]]) drifter(scene, V3(x, -0.15, z), V3(4.4, 0.6, 3), V3(z * 0.25, 0, x * -0.2), 12, c); for (let i = 0; i < 6; i++) makeBody(scene, 'ball', V3(-10 + i * 4, 1, 18), 1.3, [0xff4a5a, 0xffffff, SKYB, 0xffd21f, LIME, 0xff5ac8][i], { mass: 1.5, bounce: 0.8 });
  // loungers, parasols, the bar
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * 32, z = 14 + i * 5.5; slab(scene, V3(x, 0.4, z), V3(4, 0.4, 1.5), i % 2 ? AQUA : LIME); const b = mesh(GEO.box, WHITE, { parent: scene }); b.scale.set(0.3, 1.5, 1.5); b.position.set(x + s * 2, 1.1, z); b.rotation.z = -s * 0.5; if (i % 2) { const p = mesh(GEO.cyl, WHITE, { parent: scene }); p.scale.set(0.15, 5, 0.15); p.position.set(x, 2.5, z + 2.7); const u = mesh(GEO.cone, s > 0 ? ORANGE : 0xff5ac8, { parent: scene }); u.scale.set(5, 1.3, 5); u.position.set(x, 5.3, z + 2.7); P.addCyl(x, z + 2.7, 2.2, 4.8, 5.3); } }
  building(scene, 0, 37, 20, 9, 2, WHITE, { trim: AQUA }); sign(scene, 'POOL PARTY', V3(0, 13, 36), '#ff5ac8', 3); tv(scene, V3(0, 25, -46), 20); sign(scene, 'BUBBLE BATH BEACH', V3(0, 36, -46), '#39e6ff', 4.5);
  // bubbles: a staircase of them up each side and a cloud over the pool
  const R = rng(2007), list = []; for (let i = 0; i < 26; i++) { const a = i * 0.7, r = 8 + (i % 5) * 3.4; list.push([Math.cos(a) * r, 5 + i * 0.75, -3 + Math.sin(a) * r, 1.1 + R() * 0.9]); } for (const s of [-1, 1]) for (let i = 0; i < 5; i++) list.push([s * (20 + i * 2.6), 3 + i * 3.6, 20 - i * 9, 1.5]); bubbleField(scene, list);
  dashRing(scene, V3(0, 9, 16), V3(0, -0.25, -1), 30); boostPad(scene, V3(0, 0.12, 19), V3(0, 0, -1), { speed: 28, w: 4, l: 4 }); seaAndClouds(scene, 900, 140, { sea: 0x18b4e0, cloud: 0xffffff, seaY: -20 });
}
// ------------------------------------------------------------ LOST IN THE COUCH
// You are two inches tall and you have dropped something. Three places, 130 m apart, that you only ever reach through a couch:
//   1 THE LIVING ROOM   a couch the size of a building, a coffee table, a telly, a cat you should not wake
//   2 THE CREASES       endless buttoned corridors under the cushions, full of what everybody lost. There is a couch in the middle
//   3 COUCHLAND         couches all the way up. Crawl into the top one and you fall out of the living room ceiling. Go again
function aCouch(scene, x, y, z, s, color, { deco = false, hollow = false, rx = 0, ry = 0, trim = 0xffc524 } = {}) {   // seat top at y, faces +z
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, 0); scene.add(g); const box = (cx, cy, cz, sx, sy, sz, c) => { const m = mesh(GEO.box, c, { parent: g }); m.scale.set(sx * s, sy * s, sz * s); m.position.set(cx * s, cy * s, cz * s); if (!deco) P.addBox(V3(x + (cx - sx / 2) * s, y + (cy - sy / 2) * s, z + (cz - sz / 2) * s), V3(x + (cx + sx / 2) * s, y + (cy + sy / 2) * s, z + (cz + sz / 2) * s)); };
  if (hollow) {   // ripped open at the front: get on your belly and crawl in. There is a smaller couch in there, obviously
    box(0, -1.13, 0.5, 6, 0.06, 3.6, 0x3a2030); box(0, -0.75, -1.2, 6, 0.7, 0.2, color); for (const q of [-1, 1]) { box(q * 2.9, -0.75, 0, 0.2, 0.7, 2.6, color); box(q * 1.85, -0.75, 1.2, 2.3, 0.7, 0.2, color); const f = mesh(GEO.cone, color, { parent: g }); f.scale.set(0.4 * s, 0.35 * s, 0.1 * s); f.rotation.z = Math.PI; f.position.set(q * 0.4 * s, -0.5 * s, 1.3 * s); }
    const glow = mesh(GEO.sphere, 0xffe8a0, { parent: g, emissive: 1, outline: false }); glow.scale.set(1.3 * s, 0.5 * s, 0.06 * s); glow.position.set(0, -0.78 * s, -1.09 * s); aCouch(scene, x, y - 0.83 * s, z - 0.72 * s, s * 0.14, trim, { deco: true, trim: color }); crawlSpaces.push([x - 3 * s, y - 1.3 * s, z - 1.3 * s, x + 3 * s, y - 0.6 * s, z + 1.3 * s + 0.9]);
  } else box(0, -0.75, 0, 6, 0.7, 2.6, color); for (const q of [-1, 1]) { box(q * 1.32, -0.2, 0.05, 2.36, 0.4, 2.5, color); box(q * 3, 0.1, 0, 0.7, 1.9, 2.7, color); box(q * 1.32, 0.85, -1.15, 2.4, 1.6, 0.6, color); const p = mesh(GEO.box, trim, { parent: g }); p.scale.set(0.85 * s, 0.85 * s, 0.3 * s); p.position.set(q * 2 * s, 0.45 * s, -0.65 * s); p.rotation.set(-0.3, 0, q * 0.3); for (const k of [-1, 1]) { const f = mesh(GEO.cyl, 0x6b3d20, { parent: g }); f.scale.set(0.25 * s, 0.35 * s, 0.25 * s); f.position.set(q * 2.7 * s, -1.25 * s, k * s); } } return g;
}
function buildCouch(scene) {
  const X1 = 130, X2 = -130, PLUM = 0x8a2a5a, GOLD = 0xffc524, PINK = 0xee1068, CREAM = 0xf8f4e6, WOOD = 0x8a5228, F = -14;
  const seat = cloth('tuft', '#c2407a', '#7a1f4a', 5), base = cloth('tuft', '#a83468', '#6a1a40', 6), paper = cloth('stripe', '#e8c88a', '#d8a85a', 14), rug = cloth('rug', '#3a7a8a', '#f0d8a0', 9), wood = cloth('stripe', '#a5683a', '#935a30', 9);
  // --- 1: the living room
  sew(scene, wood, [[-60, F - 2, -44, 60, F, 62]]); sew(scene, rug, [[-34, F, 14.5, 34, F + 0.3, 50]]); sew(scene, paper, [[-61, F, -46, 61, 46, -44], [-62, F, -46, -60, 46, 64], [60, F, -46, 62, 46, 64], [-61, F, 62, 61, 46, 64]]); sew(scene, cloth('check', '#fff6e0', '#f4e4c0', 20), [[-62, 46, -46, 62, 47, 64]]);
  sew(scene, seat, [[-31, -5, -12, -11.2, 0, 13], [-9.4, -5, -12, 9.4, 0, 13], [11.2, -5, -12, 31, 0, 13]]);   // three cushions, two cracks
  sew(scene, base, [[-31, F + 1.5, -20, -2, -9, 13], [2, F + 1.5, -20, 31, -9, 13], [-2, F + 1.5, -20, 2, -9, -3.4], [-2, F + 1.5, 4.5, 2, -9, 13], [-31, -9, -20, 31, 13, -12], [-39, F + 1.4, -20, -31, 6, 14], [31, F + 1.4, -20, 39, 6, 14], [-31, -9, 11.6, 31, -5, 13]]);
  // INSIDE the couch: foam tunnels you crawl through, a hollow in the middle with the rip that goes deeper. Two ways in: fall between
  // the cushions, or crawl underneath and let a broken spring throw you up through the lining
  { const foam = cloth('tuft', '#e0a850', '#9a6424', 3), f0 = -9, top = -7.5, up = -5, b = [[-6, f0, 5, 6, up, 11.6]], coil = (x, z, n, r) => { for (let i = 0; i < n; i++) { const m = mesh(GEO.torus, 0xcfd6e4, { parent: scene }); m.scale.set(r, r, r); m.rotation.x = Math.PI / 2 + 0.12; m.position.set(x, f0 + 0.2 + i * 0.42, z); } P.addCyl(x, z, r * 0.5, f0, f0 + n * 0.42); };
    for (const s of [-1, 1]) { const m = (x0, y0, z0, x1, y1, z1) => b.push([Math.min(s * x0, s * x1), y0, z0, Math.max(s * x0, s * x1), y1, z1]); m(6, f0, -12, 9.4, up, -3.2); m(6, f0, -0.8, 9.4, up, 11.6); m(6, top, -3.2, 9.4, up, -0.8); m(11.2, top, -12, 31, up, 11.6); m(14, f0, -9, 28, top, -1.5); m(14, f0, 1.5, 28, top, 9);
      const z = (x0, z0, x1, z1) => crawlSpaces.push([Math.min(s * x0, s * x1), f0 - 0.4, z0, Math.max(s * x0, s * x1), top - 0.1, z1]); z(5, -3.4, 10, -0.6); z(10.5, -12, 31, 11.6); makeTrampoline(scene, scene, V3(s * 10.3, f0, 9.6), 0xcfd6e4, { launchSpeed: 27 }); for (const [x, q] of [[4.6, -10], [4.8, 3.6]]) coil(s * x, q, 9, 1.5);
      lostThing(scene, V3(s * 29.5, -8.2, s * 10), 'gift'); lostThing(scene, V3(s * 29.5, -8.2, -10.4 * s), 'coin'); lostThing(scene, V3(s * 21, -8.2, 0), 'coin'); for (const [x, q] of [[21, -10.6], [21, 10.3], [29.6, 0], [12.6, 0]]) { const l = mesh(GEO.sphere, 0xfff0a8, { parent: scene, emissive: 1, outline: false }); l.scale.set(0.5, 0.16, 0.5); l.position.set(s * x, top - 0.05, q); } }
    sew(scene, foam, b); launchPad(scene, V3(0, F - 0.22, 2.6), V3(0, -8.9, -6), 1.2); crawlSpaces.push([-31, F - 0.5, -20, 31, F + 1, 13.9]);
    const rip = mesh(GEO.sphere, 0xffe8a0, { parent: scene, emissive: 1, outline: false }); rip.scale.set(1.5, 3.4, 0.2); rip.position.set(0, -7.1, -11.9); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const t = mesh(GEO.cone, GOLD, { parent: scene }); t.scale.set(0.3, 0.6, 0.2); t.rotation.z = s * 1.57; t.position.set(s * (0.95 - Math.abs(i - 2.5) * 0.17), -8.5 + i * 0.55, -11.75); }
    sign(scene, 'DEEPER', V3(0, -5.7, -11), '#ffffff', 0.6); layers.push({ x: 0, box: [-31, -9.6, -12, 31, -5, 11.7], exits: [V3(-3, -8.9, -4), V3(3, -8.9, -4), V3(-3, -8.9, 0)] }); }
  for (const [x, c, r] of [[-22, GOLD, 0.2], [21, 0x39c8b8, -0.2]]) { const p = mesh(GEO.box, c, { parent: scene }); p.scale.set(9, 9, 3); p.position.set(x, 4.2, -9.6); p.rotation.set(-0.35, 0, r); makeTrampoline(scene, scene, V3(x, 0, -4), c, { launchSpeed: 25 }); }
  sign(scene, '↓ DO NOT ↓', V3(-10.3, 5, 3), '#ff5a5a', 1.4); sign(scene, '↓ REACH IN ↓', V3(10.3, 5, 3), '#39e6ff', 1.4);
  // coffee table: mugs, a magazine, a remote the size of a bus
  slab(scene, V3(0, -5, 34), V3(44, 1.4, 16), WOOD); for (const [x, z] of [[-20, 28], [20, 28], [-20, 40], [20, 40]]) slab(scene, V3(x, -9.8, z), V3(1.8, 8.4, 1.8), WOOD);
  for (const [x, c] of [[-15, PINK], [-9, 0x39a8e6]]) { column(scene, x, 36, 2.1, -4.3, 0.6, c, { geo: GEO.cyl }); const t = mesh(GEO.torus, c, { parent: scene }); t.scale.set(3, 3, 3); t.position.set(x + 2.4, -1.9, 36); const b = mesh(GEO.cyl, 0x3a1a0c, { parent: scene, outline: false }); b.scale.set(3.7, 0.1, 3.7); b.position.set(x, 0.62, 36); }
  slab(scene, V3(10, -3.8, 33), V3(4.4, 1, 12), 0x23202c); for (let i = 0; i < 12; i++) { const m = mesh(GEO.cyl, i ? [0xd8dde6, 0xd8dde6, GOLD, 0x39c8b8][i % 4] : 0xff2a2a, { parent: scene }); m.scale.set(0.9, 0.35, 0.9); m.position.set(8.8 + (i % 3) * 1.2, -3.2, 28.8 + Math.floor(i / 3) * 2); } slab(scene, V3(-1, -4.1, 33), V3(8, 0.4, 11), CREAM);
  tv(scene, V3(0, 15, 60.5), 40, Math.PI); slab(scene, V3(0, -8, 57), V3(50, 12, 6), 0x5a3420);
  // the lamp, the bricks you will step on, and the cat
  column(scene, -48, -30, 1, F, 26, GOLD, { geo: GEO.cyl }); { const m = mesh(GEO.cone, 0xffe8b0, { parent: scene, emissive: 0.7 }); m.scale.set(22, 15, 22); m.position.set(-48, 29, -30); P.addCyl(-48, -30, 6, 26, 33); }
  for (const [x, z, c, h] of [[-42, 18, 0xe8343b, 2.6], [-38, 25, 0x2f7fe0, 2.6], [-41, 21.5, GOLD, 5.2], [40, 20, 0x35b04a, 2.6], [44, 28, 0xe8343b, 5.2]]) { slab(scene, V3(x, F + h / 2, z), V3(6, h, 4), c); for (const a of [-1.8, 0, 1.8]) for (const b of [-1, 1]) { const m = mesh(GEO.cyl, c, { parent: scene }); m.scale.set(1.2, 0.5, 1.2); m.position.set(x + a, F + h + 0.2, z + b); } }
  { const c = 0xf0963a, d = 0xc86a1a, a = (geo, col, sx, sy, sz, x, y, z, rz = 0) => { const m = mesh(geo, col, { parent: scene }); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.z = rz; }; a(GEO.sphere, c, 20, 11, 10, 16, 17, -16); a(GEO.sphere, c, 9, 8, 8, 26, 17.5, -13.6); for (const s of [-1, 1]) { a(GEO.cone, d, 2.8, 3.4, 2, 26 + s * 2.6, 22, -13.6, -s * 0.25); a(GEO.box, 0x3a1a0c, 1.6, 0.22, 0.2, 26 + s * 1.7, 18, -9.7, s * 0.2); } a(GEO.sphere, 0xff8aa0, 0.9, 0.6, 0.6, 26, 16.8, -9.5); for (let i = 0; i < 4; i++) a(GEO.torus, d, 11 - Math.abs(i - 1.5) * 1.2, 11 - Math.abs(i - 1.5) * 1.2, 2, 10 + i * 3.6, 17, -16); for (let i = 0; i < 8; i++) a(GEO.sphere, i % 2 ? d : c, 2.2, 2.2, 2.2, 6.4 - i * 1.3, 14.6 + Math.sin(i * 0.8) * 0.5, -11.8 + Math.sin(i * 0.5)); P.addSphere(V3(14, 16, -16), 5.4); P.addSphere(V3(20, 16, -16), 5.2); P.addSphere(V3(26, 17.5, -13.6), 4.1); sign(scene, 'z z z', V3(30, 24, -12), '#ffffff', 2); }
  for (const s of [-1, 1]) { launchPad(scene, V3(s * 26, F + 0.3, 24), V3(s * 22, 0.1, 6), 5); launchPad(scene, V3(s * 27, 0, 9), V3(s * 14, -4.2, 31), 7); launchPad(scene, V3(s * 28, 0, -6), V3(s * 8, 13.1, -16), 5); } launchPad(scene, V3(0, F + 0.3, 22), V3(0, 0.1, 6), 5); launchPad(scene, V3(18, -4.3, 38), V3(6, 0.1, 6), 7);
  makeRail(scene, [[-35, 7.4, 10], [-44, 16, -6], [-28, 21, -14], [0, 17, -16], [10, 26, 10], [35, 20, 26], [35, 7.4, 8]], GOLD, { posts: false }); dashRing(scene, V3(0, 5, 18), V3(0, -0.05, 1), 28);
  // --- 2: the creases. Mustard, buttoned, humming
  const W = 64, H = 8, m0 = cloth('tuft', '#c89a2e', '#7a5a14', 4), m1 = cloth('tuft', '#a87c22', '#64480e', 6), R = rng(404), walls = [], h2 = W / 2;
  sew(scene, m1, [[X1 - h2, -1, -h2, X1 + h2, 0, h2], [X1 - h2, H, -h2, X1 + h2, H + 1, h2]]); walls.push([X1 - h2 - 1, 0, -h2, X1 - h2, H, h2], [X1 + h2, 0, -h2, X1 + h2 + 1, H, h2], [X1 - h2, 0, -h2 - 1, X1 + h2, H, -h2], [X1 - h2, 0, h2, X1 + h2, H, h2 + 1]);
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { if (Math.abs(i) < 2 && Math.abs(j) < 2) continue; const x = X1 + i * 8, z = j * 8, r = R(); if (i === 0 && j === 3) continue; if (r < 0.3) walls.push([x - 4, 0, z - 0.6, x + 2.6, H, z + 0.6]); else if (r < 0.6) walls.push([x - 0.6, 0, z - 4, x + 0.6, H, z + 2.6]); else if (r < 0.78) walls.push([x - 1.2, 0, z - 1.2, x + 1.2, H, z + 1.2]); }
  sew(scene, m0, walls); for (let i = 0; i < 9; i++) { const m = mesh(GEO.box, 0xfff2b8, { parent: scene, emissive: 1, outline: false }); m.scale.set(5, 0.12, 1.4); m.position.set(X1 + ((i % 3) - 1) * 20, H - 0.05, (Math.floor(i / 3) - 1) * 20); }
  aCouch(scene, X1, 2.5, 0, 2.15, PLUM, { hollow: true }); sign(scene, 'CRAWL IN', V3(X1, 6.9, 1), '#ffffff', 1.1);
  { const prop = (geo, c, sx, sy, sz, x, y, z, rx = 0, rz = 0) => { const m = mesh(geo, c, { parent: scene }); m.scale.set(sx, sy, sz); m.position.set(X1 + x, y, z); m.rotation.set(rx, 0, rz); }; for (let i = 0; i < 16; i++) { const a = R() * 6.28, r = 11 + R() * 18, x = Math.cos(a) * r, z = Math.sin(a) * r; if (i % 4 === 0) prop(GEO.cyl, i % 8 ? 0xc87a3a : 0xd8dde6, 3, 0.3, 3, x, 0.16, z); else if (i % 4 === 1) for (let k = 0; k < 4; k++) prop(GEO.sphere, 0xfff4c8, 0.8, 0.7, 0.8, x + (k % 2) * 0.55, 0.4 + (k > 1) * 0.35, z + (k % 3) * 0.4); else if (i % 4 === 2) { prop(GEO.cyl, [PINK, 0x39a8e6, 0x35b04a][i % 3], 0.6, 4.4, 0.6, x, 0.32, z, Math.PI / 2, a); } else prop(GEO.sphere, 0x9a9088, 1.6, 1, 1.5, x, 0.35, z); } }
  for (const [x, z] of [[-22, -22], [22, 22]]) { makeTrampoline(scene, scene, V3(X1 + x, 0, z), 0xd8dde6, { launchSpeed: 13 }); }
  for (let i = 0; i < 5; i++) makeBody(scene, 'ball', V3(X1 - 16 + i * 8, 1.5, 12 * (i % 2 ? 1 : -1)), 1.6, 0x8a8078, { mass: 1, bounce: 0.6 });   // lint
  [['coin', -26, 26], ['gift', 26, -26], ['coin', 26, 8], ['gift', -26, -8], ['coin', -10, -26], ['gift', 10, 26]].forEach(([k, x, z]) => lostThing(scene, V3(X1 + x, 1.3, z), k));
  // --- 3: couchland
  sew(scene, cloth('check', '#f8f4e6', '#ee1068', 8), [[X2 - 14, -1.5, -14, X2 + 14, 0, 14]]); const cols = [0x39c8b8, GOLD, 0x8a5bff, 0xff7a1a, PINK, 0x35b04a, 0x2f7fe0];
  for (let i = 0; i < 13; i++) { const a = i * 0.72 + 0.6, r = 19 + (i % 3) * 2, s = 1.15 + (i % 4) * 0.4; aCouch(scene, X2 + Math.cos(a) * r, 2.4 + i * 2.5, Math.sin(a) * r, s, cols[i % 7], { trim: cols[(i + 3) % 7] }); }
  aCouch(scene, X2, 36, 0, 2.2, PLUM, { trim: GOLD, hollow: true }); sign(scene, 'ONE MORE COUCH', V3(X2, 42.5, 0), '#ffc524', 2);
  for (let i = 0; i < 12; i++) { const a = i * 2.1, r = 30 + (i % 4) * 7; aCouch(scene, X2 + Math.cos(a) * r, 4 + (i * 7.7) % 46, Math.sin(a) * r, 0.7 + (i % 5) * 0.7, cols[(i * 3) % 7], { deco: true, rx: (i % 3) * 2.1 + 0.6, ry: i * 1.3 }); }
  column(scene, X2 - 8, 8, 2.6, 0, 3.6, CREAM, { geo: GEO.cyl }); { const m = mesh(GEO.torus, CREAM, { parent: scene }); m.scale.setScalar(3); m.position.set(X2 - 11, 1.8, 8); const t = mesh(GEO.cyl, 0xb05a1a, { parent: scene, outline: false }); t.scale.set(4.6, 0.1, 4.6); t.position.set(X2 - 8, 3.62, 8); }
  makeTrampoline(scene, scene, V3(X2 + 8, 0, -8), GOLD, { launchSpeed: 27 }); launchPad(scene, V3(X2 + 9, 0, 8), V3(X2 + 17, 5.4, 11), 5); makeTrampoline(scene, scene, V3(X2 - 6, 0, -6), PINK, { launchSpeed: 34 }); bumperChain(scene, [[X2 - 6, 17, -6], [X2 - 3, 22, -4], [X2 + 3, 27, -3], [X2 + 4, 32, 2]]); makeRail(scene, [[X2 + 12, 1.4, 0], [X2 + 13, 9, 12], [X2 - 9, 17, 12], [X2 - 13, 25, -7], [X2 + 5, 33, -10], [X2 + 5, 37.4, 1]], 0x39e6ff, { posts: false });
  [['coin', 0, 9], ['gift', -11, -2], ['coin', 11, -3], ['gift', 3, -11]].forEach(([k, x, z]) => lostThing(scene, V3(X2 + x, 1.3, z), k));
  // --- the way through
  crack(V3(0, -7.9, -11.6), 1.5, V3(X1 + 3, 5.5, 26), V3(0, -2, -4), 'THE CREASES', 'YOU ARE INSIDE THE COUCH. THERE IS A COUCH IN HERE');
  crack(V3(X1, 0.7, -1.7), 1.3, V3(X2, 9, 6), V3(0, 4, 0), 'A COUCH IN A COUCH', 'DEPTH #. IT KEEPS GOING. CLIMB'); crack(V3(X2, 34.2, -1.7), 1.3, V3(0, 34, 4), V3(0, -6, 0), 'BACK ON THE COUCH', 'DEPTH #. +30 HP. NOBODY WILL BELIEVE YOU', true);
  layers.push({ x: 0, exits: [V3(-10.3, 1, 4), V3(10.3, 1, 4), V3(0, 0.3, 0)] }, { x: X1, exits: [V3(X1 + 5, 0.4, 25), V3(X1 - 7, 0.4, 7), V3(X1 + 7, 0.4, -8)] }, { x: X2, exits: [V3(X2 + 6, 0.4, 3), V3(X2 - 4, 0.4, 4), V3(X2, 0.4, -10)] });
}
// ------------------------------------------------------------ GUTTERBALL PLAZA
// A skatepark made out of a dead bowling alley: ramps in lane boards, a bowl cut from a giant ball, a lane down the middle with
// real pins to plough through, and six walls waiting for paint. You start on a board.
const PIN_GEO = new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.16, 0.2], [0.165, 0.34], [0.12, 0.56], [0.065, 0.7], [0.062, 0.77], [0.09, 0.87], [0.08, 0.95], [0.04, 0.99], [0, 1]].map(([a, b]) => new THREE.Vector2(a, b)), 20);
function bigPin(scene, x, y, z, h, solid = true) { const m = mesh(PIN_GEO, 0xfff8ec, { parent: scene }); m.scale.setScalar(h); m.position.set(x, y, z); for (const k of [0.72, 0.775]) { const r = mesh(GEO.cyl, 0xee1068, { parent: scene, outline: false }); r.scale.set(h * 0.142, h * 0.03, h * 0.142); r.position.set(x, y + h * k, z); } if (solid) { P.addCyl(x, z, h * 0.155, y, y + h * 0.6).tags.wallrun = true; P.addCyl(x, z, h * 0.09, y + h * 0.6, y + h); } }
function buildSkatepark(scene) {
  const PINK = 0xee1068, GOLD = 0xffc524, CY = 0x39e6ff, LIME = 0x5bff7a, VIO = 0x8a5bff, OR = 0xff7a1a, INK = 0x1a1048, K = new RampKit(scene), PI = Math.PI;
  slab(scene, V3(0, -1, 0), V3(116, 2, 116), INK); carpetFloor(scene, 0, 0.02, 45, 115, 25); carpetFloor(scene, 21, 0.021, -36, 34, 13); carpetFloor(scene, 51.5, 0.02, -8, 12, 80);
  const flat = (x, z, w, d, c, e = 0, y = 0.03) => { const m = mesh(GEO.box, c, { parent: scene, outline: false, emissive: e }); m.scale.set(w, 0.05, d); m.position.set(x, y - 0.02, z); };
  flat(0, 12, 36, 40, 0x35208a); for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) flat(-14.4 + i * 7.2, -4 + j * 8, 7.2, 8, 0x4a30b0, 0, 0.035);   // giant checkers
  // one long lane, arrows, gutters, ten pins: skate it
  for (let k = 0; k < 7; k++) flat((k - 3) * 1.4, -26, 1.4, 30, k % 2 ? 0xe39a45 : 0xf2bb68, 0, 0.04); for (const s of [-1, 1]) flat(s * 5.3, -26, 0.25, 30, s > 0 ? CY : PINK, 1, 0.07); for (let k = -2; k <= 2; k++) { const a = mesh(GEO.cone, PINK, { parent: scene, outline: false, emissive: 0.4 }); a.scale.set(0.6, 1.5, 0.05); a.rotation.x = -PI / 2; a.position.set(k * 1.5, 0.075, -18 - (2 - Math.abs(k)) * 1.6); } rackPins(scene, 0, -32); boostPad(scene, V3(0, 0.12, -12.5), V3(0, 0, -1), { speed: 28, w: 4, l: 3 });
  // big quarter pipes at both ends
  K.ramp({ x: 0, z: -42, ry: PI, w: 84, R: 4.5, deck: 7, cope: PINK }); for (const s of [-1, 1]) K.ramp({ x: s * 27, z: 42, ry: 0, w: 38, R: 4, deck: 7, cope: s > 0 ? CY : GOLD });
  // the half-pipe down the left side
  K.ramp({ x: -41, z: -6, ry: -PI / 2, w: 40, R: 6, deck: 6, cope: CY, side: '#5b1aa0' }); K.ramp({ x: -33, z: -6, ry: PI / 2, w: 40, R: 6, deck: 3, cope: GOLD, side: '#5b1aa0' }); flat(-37, -6, 8, 40, 0xf2bb68); launchPad(scene, V3(-20, 0, 10), V3(-25.5, 6.1, 6), 3);
  // the bowl: a slice of giant bowling ball. Banks up to it from two sides
  K.round({ x: 33, z: -8, flat: 6, R: 5, deck: 3, side: '#3b1fd0' }); K.ramp({ x: 33, z: 17, ry: PI, w: 9, H: 5, L: 10, deck: 2 }); K.ramp({ x: 8.5, z: -8, ry: PI / 2, w: 7, H: 5, L: 9.5, deck: 2 }); for (const [a, q] of [[-1.1, 2.2], [1.1, 2.2], [0, 4]]) { const h = mesh(GEO.cyl, 0x05031a, { parent: scene, outline: false }); h.scale.set(1.7, 0.03, 1.7); h.position.set(33 + a, 0.03, -8 - q + 2.4); }
  { const m = new THREE.Mesh(new THREE.CircleGeometry(6.05, 40), K.floorMat()); m.rotation.x = -PI / 2; m.position.set(33, 0.024, -8); m.userData.keep = true; scene.add(m); }
  // funbox, hubba ledges and a rail over the top
  K.ramp({ x: 0, z: 9, ry: PI, w: 9, H: 1.9, L: 5.5, deck: 6 }); K.ramp({ x: 0, z: -8, ry: 0, w: 9, H: 1.9, L: 5.5, deck: 0.01 }); makeRail(scene, [[0, 0.9, 9.4], [0, 2.75, 3], [0, 2.75, -2.5], [0, 0.9, -8.6]], LIME, { posts: false }); for (const s of [-1, 1]) { slab(scene, V3(s * 5.1, 1.2, 0.5), V3(1, 2.4, 7), PINK); makeRail(scene, [[s * 5.1, 2.5, 4], [s * 5.1, 2.5, -3]], GOLD, { posts: false }); }
  // volcano, spine, flat rails
  K.round({ x: -11, z: 25, flat: 7.5, out: true, R: 4.5, H: 3.2, deck: 3.28, cope: OR }); bigPin(scene, -11, 3.2, 25, 7); K.ramp({ x: 9, z: 26, ry: PI / 2, w: 13, R: 3.6, H: 3, deck: 0.35, cope: VIO }); K.ramp({ x: 16.4, z: 26, ry: -PI / 2, w: 13, R: 3.6, H: 3, deck: 0.02, cope: null });
  makeRail(scene, [[-15.5, 0.8, 12], [-15.5, 0.8, -12]], CY, { posts: false }); makeRail(scene, [[-19, 0.8, -18], [-14, 1.9, -24], [-9, 1.9, -32], [-13, 0.9, -39]], PINK, { posts: false }); makeRail(scene, [[14, 0.8, 16], [21, 0.8, 11], [21, 0.8, 4]], LIME, { posts: false });
  // the ball return: one giant rail around the whole park, and a high line across it
  makeRail(scene, [[-50, 7.2, 13], [-44, 10, 26], [-24, 8, 36], [0, 6.4, 39], [24, 8, 33], [46, 9, 22], [50, 8, 0], [47, 7, -24], [36, 6, -44]], CY, { posts: false }); makeRail(scene, [[-46, 7.4, -22], [-30, 11, -34], [-8, 13, -30], [6, 11, -14], [20, 8, -2], [31, 6.4, 2]], PINK, { posts: false });
  // walls to tag
  wallrunWall(scene, V3(-58, 0, -58), V3(58, 18, -53.6), 0x3a22a8); wallrunWall(scene, V3(55, 0, -53.6), V3(58, 15, 44), 0x19a8a0); wallrunWall(scene, V3(-8, 0, 50), V3(8, 15, 53), 0x3a22a8); wallrunWall(scene, V3(-58, 0, -30), V3(-53.2, 13, 18), 0xc21a7a);
  tagSpot(scene, V3(-27, 11, -53.6), V3(0, 0, 1), 15, 0); tagSpot(scene, V3(27, 11, -53.6), V3(0, 0, 1), 15, 1); tagSpot(scene, V3(-23.98, 3, -10), V3(1, 0, 0), 7.4, 2); tagSpot(scene, V3(55, 6.6, 18), V3(-1, 0, 0), 14, 3); tagSpot(scene, V3(55, 6.6, -32), V3(-1, 0, 0), 14, 4); tagSpot(scene, V3(0, 7.2, 50), V3(0, 0, -1), 14, 5);
  // the skyline: TV, a ball on fire, pins the size of houses
  tv(scene, V3(0, 14, -53), 17); sign(scene, 'GUTTERBALL PLAZA', V3(0, 25.5, -54), '#ffc524', 5); { const b = new THREE.Mesh(new THREE.SphereGeometry(8, 32, 20), K.ballMat()); b.position.set(-40, 26, -58); b.userData.keep = true; scene.add(b); for (let i = 0; i < 9; i++) { const f = mesh(GEO.cone, [PINK, OR, GOLD][i % 3], { parent: scene, emissive: 0.8, outline: false }); f.scale.set(6 - i * 0.2, 17 + (i % 3) * 6, 5); f.position.set(-49 - i * 0.6, 27 + ((i * 5) % 9 - 4) * 1.3, -60 - (i % 3)); f.rotation.z = 1.25 + ((i * 5) % 9 - 4) * 0.05; } }
  for (const [x, z, h] of [[34, -62, 30], [46, -64, 38], [58, -60, 28], [-66, 30, 34], [66, 40, 32], [-64, 50, 26]]) bigPin(scene, x, -4, z, h, false); for (const s of [-1, 1]) bigPin(scene, s * 11.5, 0, 47, 9);
  for (let i = 0; i < 4; i++) makeBody(scene, 'ball', V3(-6 + i * 4, 0.6, 17), 1.1, [PINK, CY, GOLD, LIME][i], { mass: 9, bounce: 0.35 }); speedGate(scene, V3(0, 3, -22), V3(0, 0, 1), 3); dashRing(scene, V3(-37, 10, -6), V3(0, 0.1, -1), 24); makeTrampoline(scene, scene, V3(18, 0, 38), GOLD, { launchSpeed: 20 });
  K.finish(); seaAndClouds(scene, 900, 140, { sea: 0x3a0f9a, cloud: 0xff8a5a, seaY: -36 });
}
// ------------------------------------------------------------ CLEARANCE SALE
// A 90s mall that shut and never got the memo. Six shops with windows you can jump through, two floors, escalators, a food
// court of giant junk food, a fountain full of rings and mannequins that move when you look away.
function buildDeadmall(scene) {
  const PINK = 0xee1068, GOLD = 0xffc524, CY = 0x39e6ff, LIME = 0x5bff7a, VIO = 0x8a5bff, OR = 0xff7a1a, CREAM = 0xf8f0dc, TEAL = 0x159a96, INK = 0x1a1048, FUR = 0x9a5a2a, PI = Math.PI, K = new RampKit(scene), U = 7;
  const deco = (g, c, sx, sy, sz, x, y, z, e = 0, o = false) => { const m = mesh(g, c, { parent: scene, emissive: e ? 1 : 0, outline: o }); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m; }, box = (c, sx, sy, sz, x, y, z, e, o) => deco(GEO.box, c, sx, sy, sz, x, y, z, e, o);
  // floor, in tiles so there's something to find in every corner. Pastel zigzag down the middle, shop carpet at the sides
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) slab(scene, V3(i * 18.4, -1, j * 19.2), V3(18.4, 2, 19.2), (i + j) % 2 ? 0xe9dcc4 : 0xd9c8b4);
  for (let k = 0; k < 22; k++) for (const s of [-1, 1]) { const m = box([PINK, TEAL][k % 2], 3.2, 0.04, 0.8, s * 16.5, 0.03, -32 + k * 3.1); m.rotation.y = (k % 2 ? 1 : -1) * 0.7; } carpetFloor(scene, 0, 0.03, 40.5, 91, 14.6); carpetFloor(scene, 0, 0.03, -40.5, 91, 14.6);
  // outside walls, with a neon stripe, and a skylight with most of the glass gone
  for (const [a, b] of [[[-47, 0, -49], [47, 17, -48]], [[-47, 0, 48], [47, 17, 49]], [[-47, 0, -48], [-46, 17, 48]], [[46, 0, -48], [47, 17, 48]]]) wallrunWall(scene, V3(...a), V3(...b), 0x3b2a8a);
  for (const s of [-1, 1]) { box(PINK, 0.15, 0.5, 96, s * 45.95, 14.5, 0, 1); box(CY, 0.15, 0.2, 96, s * 45.95, 13.8, 0, 1); box(PINK, 92, 0.5, 0.15, 0, 14.5, s * 47.95, 1); } for (let i = 0; i < 7; i++) slab(scene, V3(0, 19, -42 + i * 14), V3(94, 0.8, 1.2), 0x5a4ac0); for (const x of [-46, -16, 16, 46]) slab(scene, V3(x, 18.6, 0), V3(1.2, 0.8, 96), 0x5a4ac0);
  // ------------------------------------------------ shops, ground floor
  const NAMES = { '-1': ['TOY PROBLEM', 'DUMMIES & SONS', 'QUARTER EATERS'], 1: ['SOLE SURVIVOR', 'BROKEN RECORDS', 'MATTRESS MASSACRE'] }, COL = { '-1': [GOLD, PINK, VIO], 1: [LIME, CY, OR] };
  for (const s of [-1, 1]) {
    for (const z of [-32, -11, 10, 31]) slab(scene, V3(s * 36.4, 3.2, z), V3(19.2, 6.4, 0.5), CREAM);
    for (let j = -1; j <= 1; j++) for (const x of [18.6, 27.8, 40]) slab(scene, V3(s * (x === 18.6 ? 18.6 : x === 27.8 ? 28.6 : 40), U - 0.3, j * 21.33), V3(x === 18.6 ? 9.2 : x === 27.8 ? 10.8 : 12, 0.6, 21.33), (j + (x > 20 ? 1 : 0)) % 2 ? 0xd9c8b4 : 0xe9dcc4);   // upstairs floor
    [-21.5, -0.5, 20.5].forEach((zc, i) => {
      const c = COL[s][i], n = NAMES[s][i], x = s * 27; slab(scene, V3(x, 5.45, zc), V3(0.7, 1.9, 21), c); for (const d of [-1, 1]) { pane(scene, x, 0.5, zc + d * 6.5, 7.6, 4, 'x'); slab(scene, V3(x, 0.25, zc + d * 6.5), V3(0.5, 0.5, 7.8), INK); column(scene, x, zc + d * 2.6, 0.22, 0, 4.5, GOLD, { geo: GEO.cyl, wallrun: false }); }
      box(c, 0.1, 0.14, 20.6, x - s * 0.42, 4.55, zc, 1); sign(scene, n, V3(x - s * 1.1, 5.5, zc), '#' + new THREE.Color(c).getHexString(), 1.35); box(c, 18, 0.06, 20, s * 36.6, 0.03, zc, 0, false); box(CREAM, 8, 0.1, 1, s * 36, 6.3, zc, 1); shops.push({ name: n, p: V3(s * 33, 0, zc) });
      // upstairs: shuttered units you can climb on
      const u = [VIO, OR, TEAL, PINK, GOLD, 0x5b50ff][(i + (s > 0 ? 3 : 0)) % 6]; slab(scene, V3(s * 43, U + 2.6, zc), V3(6, 5.2, 17), u); for (let k = 0; k < 8; k++) box(0x9a9eb8, 0.12, k % 2 ? 0.42 : 0.3, 14, s * 39.95, U + 0.5 + k * 0.45, zc); sign(scene, ['CLOSED', 'GONE BOWLING', 'BACK IN 5 MIN'][(i + (s > 0 ? 1 : 0)) % 3], V3(s * 39.2, U + 4.6, zc), '#ffffff', 0.8);
    });
  }
  // TOY PROBLEM: blocks, a bear, a drum, a train that goes round
  [[-40, -28, 2.4, PINK], [-37.4, -28.4, 1.5, CY], [-40.4, -25.4, 1.6, GOLD], [-31, -14.4, 2, LIME]].forEach(([x, z, h, c]) => { slab(scene, V3(x, h / 2, z), V3(2.5, h, 2.5), c); box(CREAM, 1.5, 0.05, 1.5, x, h + 0.03, z); });
  for (const [x, y, z, r, c, solid] of [[-42, 1.5, -17, 1.6, FUR, 1], [-42, 3.7, -17, 1.15, FUR, 1], [-42.4, 4.7, -16.1, 0.42, FUR], [-42.4, 4.7, -17.9, 0.42, FUR], [-41, 3.5, -17, 0.5, CREAM], [-40.55, 3.65, -17, 0.18, INK], [-41.05, 4.1, -16.55, 0.14, INK], [-41.05, 4.1, -17.45, 0.14, INK], [-40.9, 0.6, -15.7, 0.65, FUR], [-40.9, 0.6, -18.3, 0.65, FUR]]) { deco(GEO.sphere, c, r * 2, r * 2, r * 2, x, y, z, 0, !!solid); if (solid) P.addSphere(V3(x, y, z), r); }
  makeTrampoline(scene, scene, V3(-34, 0, -26), PINK, { launchSpeed: 14 }); drifter(scene, V3(-35, 0.5, -20), V3(4, 1, 1.8), V3(5, 0, 0), 8, PINK); for (let i = 0; i < 4; i++) makeBody(scene, 'ball', V3(-31 - i * 1.6, 0.7, -22), 1.1, [PINK, CY, GOLD, LIME][i], { mass: 5, bounce: 0.7 });
  // DUMMIES & SONS: little stages, big mirrors, too many of them
  for (const [x, z] of [[-31, -6], [-31, 5], [-37, -7], [-37, 6], [-42, -4], [-42, 3]]) { column(scene, x, z, 1.1, 0, 0.35, VIO, { geo: GEO.cyl, wallrun: false }); mannequin(x, 0.35, z, -PI / 2); } mannequin(-20, U, -14, 0); mannequin(20, U, 14, PI); for (const z of [-8, 7]) box(0x9fe8ff, 0.1, 4, 3, -45.8, 2.4, z, 0.5); slab(scene, V3(-39, 0.6, -0.5), V3(5, 1.2, 1.4), GOLD);
  // QUARTER EATERS: rows of cabinets and a telly
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const x = -33 - r * 6.5, z = 14 + i * 4.2, c = [PINK, CY, GOLD, LIME, OR, VIO, TEAL, PINK][r * 4 + i]; slab(scene, V3(x, 1.2, z), V3(1.6, 2.4, 1.5), INK); box(c, 0.08, 0.8, 1.1, x + 0.84, 1.6, z, 0.9); box(c, 1.7, 0.35, 1.55, x, 2.55, z, 0.6); } tv(scene, V3(-45.6, 3.6, 20.5), 5, PI / 2);
  // SOLE SURVIVOR: one shoe. you'll see. plus a wall of boxes
  slab(scene, V3(37, 0.35, -21), V3(4.2, 0.7, 11), 0xffffff); box(PINK, 4.26, 0.2, 11.06, 37, 0.35, -21); slab(scene, V3(37, 1.45, -20.1), V3(3.5, 1.5, 5), PINK); slab(scene, V3(37, 2.4, -17), V3(3.5, 3.4, 2.6), CY); deco(GEO.sphere, 0xffffff, 3.7, 2.9, 5.4, 37, 0.75, -23.7, 0, true); P.addSphere(V3(37, 0.6, -24), 1.6); for (const q of [-1, 1]) for (let k = 0; k < 2; k++) { const m = box(GOLD, 0.08, 1.2, 0.4, 37 + q * 1.79, 1.45, -20.8 + k * 1); m.rotation.x = 0.5; }
  for (let k = 0; k < 4; k++) { const m = box(0xffffff, 2.6, 0.14, 0.26, 37, 2.28, -22 + k * 0.95); m.rotation.y = k % 2 ? 0.3 : -0.3; } box(INK, 2.6, 0.1, 1.7, 37, 4.1, -17); for (let i = 0; i < 6; i++) makeBody(scene, 'crate', V3(43.5 - (i % 2) * 1.6, 0.6 + Math.floor(i / 2) * 1.05, -28), 1, [OR, CREAM, TEAL][i % 3], { mass: 2, bounce: 0.2 });
  // BROKEN RECORDS: a staircase of vinyl and a jukebox
  const vinyl = (x, y, z, r, c, solid = 1) => { if (solid) column(scene, x, z, r, 0, y, 0x120a24, { geo: GEO.cyl, wallrun: false }); deco(GEO.cyl, 0x120a24, r * 2.05, 0.16, r * 2.05, x, y, z); deco(GEO.cyl, c, r * 0.8, 0.18, r * 0.8, x, y + 0.02, z); deco(GEO.cyl, 0xffffff, r * 0.12, 0.2, r * 0.12, x, y + 0.03, z); };
  vinyl(32, 0.8, -7, 1.9, PINK); vinyl(35.4, 1.7, -7.6, 1.9, GOLD); vinyl(38.8, 2.6, -7.2, 1.9, CY); vinyl(42, 3.5, -5.6, 1.9, LIME); column(scene, 43, 5.5, 1.7, 0, 4, OR, { geo: GEO.cyl, emissive: 1 }); for (const y of [0.8, 1.8, 2.8, 3.8]) deco(GEO.cyl, [CY, PINK][Math.round(y) % 2], 3.55, 0.16, 3.55, 43, y, 5.5, 1); slab(scene, V3(33, 0.55, 4), V3(1.6, 1.1, 6), VIO);
  // MATTRESS MASSACRE: exactly what it sounds like
  bed(scene, 33, 0.9, 15, 4.5, 6, CREAM, 13); bed(scene, 40.5, 0.9, 15, 5, 6, CY, 13); bed(scene, 37, 0.9, 25.5, 9, 5, PINK, 13);
  // ------------------------------------------------ the middle: bridge, escalators, fountain
  slab(scene, V3(0, U - 0.3, -7), V3(28, 0.6, 10), CREAM); for (const s of [-1, 1]) for (const [zb, ry, d] of [[12, PI, 1], [-26, 0, -1]]) {
    const col = K.ramp({ x: s * 9.5, z: zb, ry, w: 3.6, L: 14, H: U, deck: 0.05, mat: '#5a5f86', side: '#2a1a7a', cope: 0 }), dz = Math.cos(ry), top = V3(s * 9.5, U, zb + dz * 14); escalator(V3(s * 9.5, 0, zb), top, 3.3, d, col); for (const e of [-s]) { box(d > 0 ? CY : PINK, 0.12, 0.12, 0.12, s * 9.5 + e * 1.95, 1.1, zb); makeRail(scene, [[s * 9.5 + e * 1.95, 1.1, zb], [s * 9.5 + e * 1.95, 1.1 + U / 2, zb + dz * 7], [s * 9.5 + e * 1.95, 1.1 + U, zb + dz * 14]], d > 0 ? CY : PINK, { posts: false }); } sign(scene, d > 0 ? 'UP' : 'DOWN', V3(s * 9.5, 3.2, zb - dz * 1.2), d > 0 ? '#5bff7a' : '#ff5a5a', 0.9);
  }
  column(scene, 0, 5, 5, 0, 0.9, CREAM, { geo: GEO.cyl, wallrun: false }); deco(GEO.cyl, CY, 9, 0.1, 9, 0, 0.95, 5, 0.6); column(scene, 0, 5, 1.6, 0.9, 2.6, TEAL, { geo: GEO.cyl }); deco(GEO.cyl, CY, 2.8, 0.1, 2.8, 0, 2.65, 5, 0.6); deco(PIN_GEO, CREAM, 3, 3, 3, 0, 4.1, 5, 0, true); ringVaults.push({ pos: V3(0, 1.3, 8), n: 24 }); sign(scene, 'WISHES 25¢ · NO REFUNDS', V3(0, 6.6, 5), '#39e6ff', 0.7);
  // carts, palms, benches
  [[0, -17, OR, 'PHONE CASES FOR NO PHONES'], [0, 15, VIO, 'AIRBRUSH SHIRTS'], [-19.5, 24, TEAL, null], [19.5, -24, PINK, null]].forEach(([x, z, c, t]) => { slab(scene, V3(x, 0.7, z), V3(3.6, 1.4, 2.4), c); slab(scene, V3(x, 3.1, z), V3(4.4, 0.25, 3.2), GOLD); for (const [a, b] of [[-1.6, -1], [1.6, -1], [-1.6, 1], [1.6, 1]]) deco(GEO.cyl, 0xffffff, 0.14, 1.7, 0.14, x + a, 2.2, z + b); if (t) sign(scene, t, V3(x, 3.9, z), '#ffffff', 0.55); });
  const palm = (x, y, z) => { column(scene, x, z, 1.1, y, y + 0.8, TEAL, { geo: GEO.cyl, wallrun: false }); deco(GEO.cyl, FUR, 0.36, 3.6, 0.36, x, y + 2.4, z); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283, l = deco(GEO.cone, 0x2fae5a, 0.7, 2.4, 0.14, x + Math.cos(a) * 0.95, y + 4.1, z + Math.sin(a) * 0.95); l.rotation.set(0, -a, 0); l.rotateZ(-1.9); } };
  for (const [x, y, z] of [[-19, 0, -8], [19, 0, 8], [-12, 0, 34], [12, 0, 34], [-20, U, 4], [20, U, -4], [-30, U, 28], [30, U, -28]]) palm(x, y, z); for (const s of [-1, 1]) for (const z of [-17, 14]) { slab(scene, V3(s * 22, 0.45, z), V3(1.2, 0.9, 5), PINK); slab(scene, V3(s * 30, U + 0.45, z), V3(1.2, 0.9, 5), CY); }
  // ------------------------------------------------ the food court
  [[-30, 'HOT DOG?', PINK], [0, 'PIZZA, PROBABLY', GOLD], [30, 'SOUP TO GO', LIME]].forEach(([x, t, c]) => { slab(scene, V3(x, 0.7, -44), V3(14, 1.4, 1.4), c); slab(scene, V3(x, 4.6, -45.6), V3(15, 0.5, 4.6), c); box(CREAM, 13, 1, 0.1, x, 3.7, -47.8, 1); sign(scene, t, V3(x, 5.8, -44), '#ffffff', 1.2); });
  for (const [x, z] of [[-34, -37], [-24, -38.5], [24, -38.5], [34, -37], [-8, -39], [8, -39]]) { column(scene, x, z, 1.5, 0.95, 1.15, CREAM, { geo: GEO.cyl, wallrun: false }); deco(GEO.cyl, 0x9a9eb8, 0.3, 1, 0.3, x, 0.5, z); for (let k = 0; k < 3; k++) { const a = k * 2.09; deco(GEO.cyl, PINK, 0.8, 0.6, 0.8, x + Math.cos(a) * 2.2, 0.3, z + Math.sin(a) * 2.2); } }
  column(scene, -16, -38, 2.6, 0, 6.6, 0xffffff, { geo: GEO.cyl }); for (const [y, c] of [[2, PINK], [3.4, CY], [4.8, PINK]]) deco(GEO.cyl, c, 5.3, 0.7, 5.3, -16, y, -38); deco(GEO.cyl, 0x120a24, 4.8, 0.1, 4.8, -16, 6.66, -38); makeRail(scene, [[-16, 7.4, -38], [-14, 11, -36], [-6, 13, -30], [0, 11, -20], [0, 8.4, -10]], PINK, { posts: false });   // the straw
  for (const [y, h, r, c] of [[0.6, 1.2, 3.2, 0xe8a548], [1.5, 0.6, 3.3, FUR], [2, 0.4, 3.5, GOLD], [2.35, 0.3, 3.4, 0x2fae5a]]) deco(GEO.cyl, c, r * 2, h, r * 2, 16, y, -38, 0, true); P.addCyl(16, -38, 3.2, 0, 2.5); deco(GEO.sphere, 0xe8a548, 6.6, 3.6, 6.6, 16, 2.6, -38, 0, true); P.addSphere(V3(16, 1.2, -38), 3.2); launchPad(scene, V3(-26, 0, -34.5), V3(-20, U + 0.2, -26), 4); launchPad(scene, V3(26, 0, -34.5), V3(20, U + 0.2, -26), 4); tv(scene, V3(0, 11.5, -47.4), 11);
  // ------------------------------------------------ front doors
  slab(scene, V3(0, 5.4, 46), V3(18, 0.6, 4), GOLD); for (const x of [-6, 0, 6]) box(0x9fe8ff, 4.6, 4.6, 0.12, x, 2.4, 47.85, 0.5); sign(scene, 'CLEARANCE SALE', V3(0, 9.5, 46.5), '#ff3f8a', 3); sign(scene, 'EVERYTHING MUST GO. INCLUDING YOU', V3(0, 7, 46.5), '#ffc524', 0.9); launchPad(scene, V3(-26, 0, 36), V3(-20, U + 0.2, 28), 4); launchPad(scene, V3(26, 0, 36), V3(20, U + 0.2, 28), 4);
  for (const [x, z] of [[-34, 41], [34, 41]]) { slab(scene, V3(x, 0.6, z), V3(6, 1.2, 3), VIO); box(CREAM, 5.4, 2.6, 0.2, x, 2.4, z, 0.3); sign(scene, x < 0 ? 'YOU ARE HERE. SORRY' : 'LOST KIDS · 12 LEFT', V3(x, 4.4, z), '#ffffff', 0.7); }
  // rails to grind: both balconies, and one big loop round the skylight
  for (const s of [-1, 1]) for (const [a, b] of [[-31, -13], [-1, 31]]) makeRail(scene, [[s * 14.1, U + 1.1, a], [s * 14.1, U + 1.1, (a + b) / 2], [s * 14.1, U + 1.1, b]], s > 0 ? GOLD : CY); makeRail(scene, [[-24, U + 2, 26], [-30, 12, 36], [-10, 15, 42], [12, 15, 42], [30, 13, 34], [37, 13.6, 10], [37, 13.6, -14], [28, 13, -34], [6, 15, -42], [-14, 13, -40], [-30, 12.6, -32], [-37, 13.4, -10], [-36, 13, 12], [-24, U + 2, 26]], LIME, { posts: false });
  dashRing(scene, V3(0, 12, 26), V3(0, 0, -1), 32); drifter(scene, V3(0, 4, 28), V3(5, 0.5, 5), V3(0, 3.6, 0), 9, GOLD); makeTrampoline(scene, scene, V3(0, 0, -30), VIO, { launchSpeed: 24 }); bumperChain(scene, [[-12, 14, 18], [-4, 16, 14], [4, 16, 14], [12, 14, 18]]); boostPad(scene, V3(0, 0.12, 36), V3(0, 0, -1), { speed: 26, w: 4, l: 4 });
  tagSpot(scene, V3(-45.9, 11, 40), V3(1, 0, 0), 9, 0); tagSpot(scene, V3(45.9, 11, 40), V3(-1, 0, 0), 9, 3); tagSpot(scene, V3(-22, 10.5, -47.9), V3(0, 0, 1), 9, 5); tagSpot(scene, V3(22, 10.5, -47.9), V3(0, 0, 1), 9, 4);
  for (const [i, x, y, z] of [[0, 0, 17, 0], [1, -10, 16.5, 26], [2, 10, 16.5, -26]]) sign(scene, ['90% OFF', '95% OFF', 'JUST TAKE IT'][i], V3(x, y, z), ['#ff3f8a', '#39e6ff', '#ffc524'][i], 2.4);
  K.finish(); seaAndClouds(scene, 900, 130, { sea: 0x3a0f7a, cloud: 0xff5a9a, seaY: -36 });
}
function buildClose(scene) {
  const neon = [0xff4d9a, 0x48f0d4, 0xffd84d, 0x9b7bff];
  island(scene, 0, 0, 0, 34, 0x39465f);
  column(scene, 0, 0, 5, 0, 2.4, 0x57506c, { geo: GEO.cyl, cap: 0x9b7bff, wallrun: true });
  makeTrampoline(scene, scene, new THREE.Vector3(0, 2.4, 0), 0xffd84d, { launchSpeed: 20 });
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 22, z = Math.sin(a) * 22;
    column(scene, x, z, 1.6, 0, 9, neon[i], { geo: GEO.cyl, cap: 0x252338, emissive: 0.25 });
    boostPad(scene, new THREE.Vector3(x * 0.78, 0.08, z * 0.78), new THREE.Vector3(-x, 0.3, -z), { speed: 27, w: 2.8, l: 4.2 });
  }
  wallrunWall(scene, new THREE.Vector3(-13, 0, -3.4), new THREE.Vector3(-11.8, 4.5, 3.4), 0x514c69);
  wallrunWall(scene, new THREE.Vector3(11.8, 0, -3.4), new THREE.Vector3(13, 4.5, 3.4), 0x514c69);
  wallrunWall(scene, new THREE.Vector3(-3.4, 0, -13), new THREE.Vector3(3.4, 4.5, -11.8), 0x514c69);
  wallrunWall(scene, new THREE.Vector3(-3.4, 0, 11.8), new THREE.Vector3(3.4, 4.5, 13), 0x514c69);
  // A short moving bridge creates changing approach angles without splitting the arena.
  drifter(scene, new THREE.Vector3(0, 5.5, 0), new THREE.Vector3(7, 0.8, 3.2), new THREE.Vector3(9, 0, 0), 7, 0x48f0d4);
  makeRail(scene, [[-22, 3, -8], [-11, 6, -4], [0, 4, 0], [11, 6, 4], [22, 3, 8]], 0xffd84d, { posts: false });
  makeRail(scene, [[22, 3, -8], [11, 6, -4], [0, 4, 0], [-11, 6, 4], [-22, 3, 8]], 0x48f0d4, { posts: false });
  speedGate(scene, new THREE.Vector3(0, 8, -19), new THREE.Vector3(0, 0, 1), 2.8);
  speedGate(scene, new THREE.Vector3(0, 8, 19), new THREE.Vector3(0, 0, -1), 2.8);
  launchPad(scene, new THREE.Vector3(-23, 0, 0), new THREE.Vector3(23, 0, 0), 7);
  launchPad(scene, new THREE.Vector3(23, 0, 0), new THREE.Vector3(-23, 0, 0), 7);
  for (let i = 0; i < 4; i++) makeBody(scene, 'crate', new THREE.Vector3(-3 + i * 2, 0.38, 27), 0.7, C.crate, { mass: 6 });
  sign(scene, 'CLOSE IN · SWING BIG · STAY MOVING', new THREE.Vector3(0, 9, -27), '#ffdbf1', 1);
  seaAndClouds(scene, 560, 90, { sea: 0x151328, cloud: 0x684273, seaY: -32 });
}


// ------------------------------------------------------------ TITAN'S CAUSEWAY
// A 340 m mesa network built for long routes and crowded free-for-alls, with launch pads between every island belt.
function buildCauseway(scene) {
  const colors = [0xc77b4a, 0xe6b15b, 0x8f6bba, 0x56b9ac];
  const hub = island(scene, 0, 0, 0, 24, 0xd8a76c);
  makeTrampoline(scene, scene, new THREE.Vector3(0, 0, 0), 0xffe14d, { launchSpeed: 27 });
  sign(scene, 'TITAN\'S CAUSEWAY · THE LONG WAY IS THE FAST WAY', new THREE.Vector3(0, 10, -16), '#ffe7bb', 1.1);
  const ring = (count, radius, islandRadius, baseY, amplitude, offset) => Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + offset, y = baseY + Math.sin(i * 1.31 + offset) * amplitude;
    const n = island(scene, Math.cos(a) * radius, y, Math.sin(a) * radius, islandRadius + (i % 3) * 1.5, colors[i % colors.length]);
    if (i % 3 === 0) makeTrampoline(scene, scene, n.top, colors[(i + 1) % colors.length], { launchSpeed: 23 });
    return n;
  });
  const inner = ring(8, 58, 17, 12, 5, 0.1);
  const middle = ring(12, 101, 21, 25, 9, 0.2);
  const outer = ring(16, 151, 24, 32, 12, 0.3);

  let linkIndex = 0;
  const link = (A, B) => {
    const dir = new THREE.Vector3(B.x - A.x, 0, B.z - A.z).normalize();
    const from = new THREE.Vector3(A.x + dir.x * (A.r - 1.5), A.y, A.z + dir.z * (A.r - 1.5));
    const to = new THREE.Vector3(B.x - dir.x * (B.r - 1.5), B.y, B.z - dir.z * (B.r - 1.5));
    launchPad(scene, from, to, 10 + Math.abs(B.y - A.y) * 0.25);
    if (linkIndex % 2 === 0) launchPad(scene, to, from, 10 + Math.abs(B.y - A.y) * 0.25);
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 12, 0));
    if (linkIndex % 2 === 0) speedGate(scene, mid, dir, 3.2);
    if (linkIndex % 4 === 0) makeRail(scene, [from.clone().add(new THREE.Vector3(0, 3, 0)), mid, to.clone().add(new THREE.Vector3(0, 3, 0))], colors[linkIndex % colors.length], { posts: false });
    linkIndex++;
  };
  for (const belt of [inner, middle, outer]) for (let i = 0; i < belt.length; i++) link(belt[i], belt[(i + 1) % belt.length]);
  for (let i = 0; i < inner.length; i++) link(hub, inner[i]);
  for (let i = 0; i < middle.length; i++) link(inner[Math.floor(i * inner.length / middle.length)], middle[i]);
  for (let i = 0; i < outer.length; i++) link(middle[Math.floor(i * middle.length / outer.length)], outer[i]);

  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, x = Math.cos(a) * 39, z = Math.sin(a) * 39;
    column(scene, x, z, 2.1, 0, 14 + (i % 2) * 4, colors[i % colors.length], { geo: GEO.hex, cap: 0xf0c37d, emissive: 0.2 });
  }
  for (let i = 0; i < 7; i++) makeBody(scene, 'crate', new THREE.Vector3(-8 + i * 2.6, 0.38, 12), 0.7, C.crate, { mass: 6 });
  bumperChain(scene, [[0, 4, 0], [0, 9, 0], [0, 15, 0]]);
  makeLoop(scene, new THREE.Vector3(0, 0.1, -10), 6, new THREE.Vector3(1, 0, 0), 0xffe14d, { width: 5.2, minSpeed: 20 });
  boostPad(scene, new THREE.Vector3(-16, 0.08, -10), new THREE.Vector3(1, 0, 0), { speed: 32, w: 4, l: 5 });
  seaAndClouds(scene, 1800, 280, { sea: 0x3a2851, cloud: 0xf3c58f, seaY: -95 });
}

// ------------------------------------------------------------ MEGAMALL MAYHEM
// A 340 x 280 m three-level mall. The open atrium keeps long shots readable while galleries, store walls,
// escalator rails and moving lifts give fighters several ways to change elevation and break sight lines.
function buildMall(scene) {
  const floor = 0x413955, trim = 0xff4fa3, aqua = 0x48f0d4, gold = 0xffd84d;
  slab(scene, new THREE.Vector3(0, -1, 0), new THREE.Vector3(340, 2, 280), floor);
  sign(scene, 'MEGAMALL MAYHEM · OPEN LATE, FALL FOREVER', new THREE.Vector3(0, 14, -18), '#ffe0f1', 1.4);

  // Wide upper galleries wrap the atrium without sealing off the cross-map sightlines.
  const gallery = (y, reach, width, color) => {
    slab(scene, new THREE.Vector3(0, y - 1, -reach), new THREE.Vector3(reach * 2, 2, width), color);
    slab(scene, new THREE.Vector3(0, y - 1, reach), new THREE.Vector3(reach * 2, 2, width), color);
    slab(scene, new THREE.Vector3(-reach, y - 1, 0), new THREE.Vector3(width, 2, reach * 2 - width), color);
    slab(scene, new THREE.Vector3(reach, y - 1, 0), new THREE.Vector3(width, 2, reach * 2 - width), color);
  };
  gallery(30, 112, 34, 0x504362);
  gallery(60, 82, 26, 0x59456f);

  // Atrium columns and shopfront cover create cover islands instead of a single empty shooting floor.
  for (let x = -132; x <= 132; x += 44) for (let z = -104; z <= 104; z += 52) {
    if (Math.abs(x) < 34 && Math.abs(z) < 34) continue;
    const c = column(scene, x, z, 3.2, 0, 21 + ((x / 44 + z / 52) % 2) * 4, 0x74628d,
      { geo: GEO.cyl, cap: 0x48f0d4, wallrun: true });
    if ((Math.round(x / 44) + Math.round(z / 52)) % 3 === 0) {
      const kiosk = slab(scene, new THREE.Vector3(x + 10, 5, z), new THREE.Vector3(13, 10, 10), 0x8c527c);
      kiosk.tags.wallrun = true;
    }
    void c;
  }
  // Store signs and storefront dividers are tall enough to break shots but leave routes around each wing.
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, x = Math.cos(a) * 106, z = Math.sin(a) * 82;
    const wall = slab(scene, new THREE.Vector3(x, 6, z), new THREE.Vector3(Math.abs(Math.cos(a)) > 0.7 ? 24 : 4, 12, Math.abs(Math.sin(a)) > 0.7 ? 24 : 4), i % 2 ? 0x4a6277 : 0x6a4778);
    wall.tags.wallrun = true;
    const marquee = mesh(GEO.box, i % 2 ? aqua : trim, { parent: scene, emissive: 0.8, outline: false });
    marquee.scale.set(12, 0.35, 0.5); marquee.position.set(x, 12.2, z);
  }

  // Open escalator routes cross the atrium at different heights; boost pads provide a fast ground-floor loop.
  makeRail(scene, [[-106, 1.2, -80], [-72, 12, -53], [-28, 24, -20], [28, 24, 20], [72, 12, 53], [106, 1.2, 80]], trim, { posts: false });
  makeRail(scene, [[106, 1.2, -80], [72, 14, -50], [30, 32, -18], [-30, 32, 18], [-72, 14, 50], [-106, 1.2, 80]], aqua, { posts: false });
  makeRail(scene, [[-80, 31.2, -97], [-48, 43, -48], [0, 53, 0], [48, 43, 48], [80, 31.2, 97]], gold, { posts: false });
  makeRail(scene, [[80, 31.2, -97], [48, 45, -48], [0, 55, 0], [-48, 45, 48], [-80, 31.2, 97]], trim, { posts: false });
  for (const s of [-1, 1]) {
    launchPad(scene, new THREE.Vector3(s * 126, 0, -78), new THREE.Vector3(s * 112, 30, -78), 14);
    launchPad(scene, new THREE.Vector3(s * 126, 0, 78), new THREE.Vector3(s * 112, 60, 78), 22);
    boostPad(scene, new THREE.Vector3(s * 55, 0.08, 0), new THREE.Vector3(0, 0.05, s), { speed: 30, w: 4, l: 8 });
  }

  // Four lift platforms move between the ground and first gallery. Heavy shots can shove them off course.
  for (const x of [-104, 104]) for (const z of [-104, 104])
    drifter(scene, new THREE.Vector3(x, 15, z), new THREE.Vector3(18, 2, 16), new THREE.Vector3(0, 15, 0), 12 + Math.abs(x + z) * 0.02, 0x7c6aa2);
  for (const [x, z] of [[-50, -54], [54, -50], [-54, 52], [50, 54]])
    floater(scene, new THREE.Vector3(x, 42, z), new THREE.Vector3(13, 1.4, 11), 0x775f8f, { mass: 34, spring: 0.55, damp: 0.65 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    speedGate(scene, new THREE.Vector3(Math.cos(a) * 70, 18 + (i % 3) * 10, Math.sin(a) * 58), new THREE.Vector3(-Math.sin(a), 0.15, Math.cos(a)), 3.1);
  }
  for (let i = 0; i < 7; i++) makeBody(scene, 'crate', new THREE.Vector3(-18 + i * 6, 0.5, 18), new THREE.Vector3(3.5, 1, 2.5), 0xffb340, { mass: 7 });
  // Low outer walls keep the edge readable while leaving plenty of launch-off points.
  for (const [x, z, sx, sz] of [[0, -140, 330, 1.4], [0, 140, 330, 1.4], [-170, 0, 1.4, 275], [170, 0, 1.4, 275]]) {
    const edge = slab(scene, new THREE.Vector3(x, 3.5, z), new THREE.Vector3(sx, 7, sz), 0x30283c); edge.tags.wallrun = true;
  }
  seaAndClouds(scene, 2200, 360, { sea: 0x17162d, cloud: 0x87557a, seaY: -80 });
}

// ------------------------------------------------------------ SKYHOOK SHIPYARD
// A 460 x 380 m open cargo harbor. The long center runway supports readable firefights; container rows,
// elevated cranes, cross-dock freight lifts and parallel rail routes reward flanking and projectile play.
function buildShipyard(scene) {
  const deck = 0x354658, steel = 0x66758a, cyan = 0x42e9ef, orange = 0xffa64d;
  slab(scene, new THREE.Vector3(0, -1, 0), new THREE.Vector3(70, 2, 380), deck);
  slab(scene, new THREE.Vector3(0, -1, 0), new THREE.Vector3(108, 2, 96), 0x43566b);
  sign(scene, 'SKYHOOK SHIPYARD · LOAD, LAUNCH, REPEAT', new THREE.Vector3(0, 10, -30), '#d6fbff', 1.35);

  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    const x = side * (112 + (i % 2) * 12), z = -160 + i * 80, y = [5, 13, 8, 17, 7][i];
    slab(scene, new THREE.Vector3(x, y - 1, z), new THREE.Vector3(68, 2, 60), i % 2 ? 0x3d536c : deck);
    // Containers leave a broad middle lane and two narrow cover pockets on each dock.
    for (const off of [-19, 19]) {
      const box = slab(scene, new THREE.Vector3(x + off, y + 6, z + (i % 2 ? 7 : -7)), new THREE.Vector3(12, 12, 24), i % 2 ? 0xc36b45 : 0x527d9b);
      box.tags.wallrun = true;
      const stripe = mesh(GEO.box, i % 2 ? orange : cyan, { parent: scene, emissive: 0.75, outline: false });
      stripe.scale.set(12.1, 0.35, 24.1); stripe.position.set(x + off, y + 6, z + (i % 2 ? 7 : -7));
    }
    const inner = new THREE.Vector3(side * 50, 0, z);
    launchPad(scene, inner, new THREE.Vector3(x - side * 25, y, z), 12 + y * 0.25);
    if (i % 2 === 0) launchPad(scene, new THREE.Vector3(x, y, z - 20), new THREE.Vector3(x, y, z + 20), 10);
    boostPad(scene, new THREE.Vector3(x - side * 24, y + 0.08, z), new THREE.Vector3(-side, 0, 0), { speed: 31, w: 3.4, l: 8 });
  }

  // Two long moving freight decks cross the central channel, creating timing windows between the docks.
  for (const z of [-96, 96]) {
    drifter(scene, new THREE.Vector3(0, 20, z), new THREE.Vector3(32, 2, 22), new THREE.Vector3(92, 0, 0), 18, 0x8497ad);
    drifter(scene, new THREE.Vector3(0, 43, z + 38), new THREE.Vector3(24, 1.8, 18), new THREE.Vector3(-74, 0, 0), 21, 0x667d97);
  }

  // Four gantry cranes frame the arena and provide wall-run climbs to overhead firing lanes.
  for (const x of [-188, 188]) for (const z of [-145, 145]) {
    const crane = column(scene, x, z, 4.2, 0, 82, steel, { geo: GEO.box, cap: orange, emissive: 0.08 });
    const beam = slab(scene, new THREE.Vector3(x * 0.62, 78, z), new THREE.Vector3(78, 3, 5), steel); beam.tags.wallrun = true;
    const catwalk = slab(scene, new THREE.Vector3(x * 0.62, 74, z), new THREE.Vector3(76, 1.2, 8), 0x394d63);
    catwalk.tags.wallrun = true;
    makeRail(scene, [[x, 2, z], [x, 25, z], [x * 0.62, 74, z], [x * 0.62, 79, z + 26]], cyan, { posts: false });
    void crane;
  }

  // Parallel rails give every dock a fast return lane; the center gates make the straight route a risk/reward line.
  for (const side of [-1, 1]) {
    makeRail(scene, [[side * 56, 2, -178], [side * 88, 12, -102], [side * 58, 16, -22], [side * 88, 12, 70], [side * 56, 2, 178]], side < 0 ? cyan : orange, { posts: false });
    makeRail(scene, [[side * 142, 8, -172], [side * 154, 28, -76], [side * 142, 26, 28], [side * 158, 48, 122], [side * 142, 20, 170]], steel, { posts: false });
  }
  for (let i = 0; i < 7; i++) {
    const z = -144 + i * 48;
    speedGate(scene, new THREE.Vector3(0, 6 + (i % 3) * 7, z), new THREE.Vector3(0, 0, 1), 3.2);
    if (i % 2 === 0) bumperChain(scene, [[-30, 14, z], [0, 19, z + 12], [30, 14, z + 24]]);
  }
  for (let i = 0; i < 8; i++) {
    const z = -112 + i * 32, side = i % 2 ? 1 : -1;
    floater(scene, new THREE.Vector3(side * 42, 12 + (i % 3) * 8, z), new THREE.Vector3(18, 1.4, 12), i % 2 ? 0x7a8da3 : 0x9a745b,
      { mass: 40, spring: 0.5, damp: 0.62 });
  }
  for (const x of [-30, -20, 20, 30]) for (const z of [-24, 24]) {
    const spool = makeBody(scene, 'ball', new THREE.Vector3(x, 3.2, z), 6, orange, { mass: 70, bounce: 0.45 });
    void spool;
  }
  seaAndClouds(scene, 2600, 420, { sea: 0x0b3151, cloud: 0x6384a0, seaY: -92 });
}

// ------------------------------------------------------------ NEON OVERPASS
// A split-level freeway exchange: broad low lanes for clean sightlines, raised crossing roads for flanks,
// traffic decks that change the timing of a route, and rails that let players keep speed through the grid.
function buildOverpass(scene) {
  const asphalt = 0x34364c, upper = 0x4b4961, cyan = 0x48f0d4, pink = 0xff4fa3, amber = 0xffd84d;
  slab(scene, new THREE.Vector3(0, -1, 0), new THREE.Vector3(330, 2, 48), asphalt);
  slab(scene, new THREE.Vector3(0, -1, 0), new THREE.Vector3(48, 2, 330), asphalt);
  slab(scene, new THREE.Vector3(0, 18, -68), new THREE.Vector3(300, 1.6, 30), upper);
  slab(scene, new THREE.Vector3(0, 18, 68), new THREE.Vector3(300, 1.6, 30), upper);
  slab(scene, new THREE.Vector3(-68, 18, 0), new THREE.Vector3(30, 1.6, 300), upper);
  slab(scene, new THREE.Vector3(68, 18, 0), new THREE.Vector3(30, 1.6, 300), upper);
  sign(scene, 'NEON OVERPASS · PICK A LANE, MAKE IT COUNT', new THREE.Vector3(0, 8, -25), '#d5fbff', 1.35);

  // Dashed emissive lane marks make direction and depth easy to read at speed.
  for (let p = -142; p <= 142; p += 32) {
    const dashX = mesh(GEO.box, p % 64 ? cyan : amber, { parent: scene, outline: false, emissive: 0.5 });
    dashX.scale.set(13, 0.07, 0.38); dashX.position.set(p, 0.06, 0);
    const dashZ = mesh(GEO.box, p % 64 ? pink : amber, { parent: scene, outline: false, emissive: 0.5 });
    dashZ.scale.set(0.38, 0.07, 13); dashZ.position.set(0, 0.06, p);
  }
  // Tall, separated supports leave clear gaps underneath each overpass and double as wall-run routes.
  for (const x of [-112, -24, 24, 112]) for (const z of [-68, 68])
    column(scene, x, z, 3.2, 0, 17, (x + z) % 2 ? cyan : pink, { geo: GEO.cyl, cap: 0x353247, emissive: 0.18 });
  for (const x of [-68, 68]) for (const z of [-112, -24, 24, 112])
    column(scene, x, z, 3.2, 0, 17, (x + z) % 2 ? pink : cyan, { geo: GEO.cyl, cap: 0x353247, emissive: 0.18 });

  // Each outside launch pad climbs onto an upper lane; the return pads keep nobody stranded above traffic.
  for (const s of [-1, 1]) {
    launchPad(scene, new THREE.Vector3(s * 142, 0, -10), new THREE.Vector3(s * 111, 18.8, -68), 13);
    launchPad(scene, new THREE.Vector3(s * 142, 0, 10), new THREE.Vector3(s * 111, 18.8, 68), 13);
    launchPad(scene, new THREE.Vector3(-10, 0, s * 142), new THREE.Vector3(-68, 18.8, s * 111), 13);
    launchPad(scene, new THREE.Vector3(10, 0, s * 142), new THREE.Vector3(68, 18.8, s * 111), 13);
    boostPad(scene, new THREE.Vector3(s * 53, 0.08, 0), new THREE.Vector3(s, 0.04, 0), { speed: 32, w: 4.2, l: 9 });
    boostPad(scene, new THREE.Vector3(0, 0.08, s * 53), new THREE.Vector3(0, 0.04, s), { speed: 32, w: 4.2, l: 9 });
  }

  // The two broad ground lanes feed compact, readable vertical loops. The raised decks leave
  // enough headroom above the loop crown, and the glowing approach pads teach the entry line.
  for (const [x, dir, color] of [[-82, 1, cyan], [82, -1, pink]]) {
    makeLoop(scene, new THREE.Vector3(x, 0.1, 0), 6.2, new THREE.Vector3(dir, 0, 0), color, { width: 5.2, minSpeed: 20 });
    boostPad(scene, new THREE.Vector3(x - dir * 24, 0.08, 0), new THREE.Vector3(dir, 0.04, 0), { speed: 32, w: 5.2, l: 9 });
  }

  // Two moving traffic decks cross beneath the raised lanes; shoot while jumping over or ride them as cover.
  for (const z of [-37, 37]) drifter(scene, new THREE.Vector3(0, 9, z), new THREE.Vector3(22, 1.8, 12), new THREE.Vector3(64, 0, 0), 14, z < 0 ? 0xff8b52 : 0x55bdd0);
  for (const x of [-37, 37]) drifter(scene, new THREE.Vector3(x, 9, 0), new THREE.Vector3(12, 1.8, 22), new THREE.Vector3(0, 0, 64), 16, x < 0 ? 0x55bdd0 : 0xff8b52);

  // Four upper express routes curve into the intersections instead of dead-ending at the arena edge.
  makeRail(scene, [[-136, 21, -68], [-96, 25, -68], [-48, 24, -68], [0, 26, -45], [48, 24, -68], [96, 25, -68], [136, 21, -68]], cyan, { posts: false });
  makeRail(scene, [[136, 21, 68], [96, 25, 68], [48, 24, 68], [0, 26, 45], [-48, 24, 68], [-96, 25, 68], [-136, 21, 68]], pink, { posts: false });
  makeRail(scene, [[-68, 21, 136], [-68, 25, 96], [-68, 24, 48], [-45, 26, 0], [-68, 24, -48], [-68, 25, -96], [-68, 21, -136]], amber, { posts: false });
  makeRail(scene, [[68, 21, -136], [68, 25, -96], [68, 24, -48], [45, 26, 0], [68, 24, 48], [68, 25, 96], [68, 21, 136]], cyan, { posts: false });
  for (const [x, z, dx, dz] of [[-110, -68, 1, 0], [110, 68, -1, 0], [-68, 110, 0, -1], [68, -110, 0, 1]])
    speedGate(scene, new THREE.Vector3(x, 22.5, z), new THREE.Vector3(dx, 0, dz), 3.2);
  bumperChain(scene, [[-18, 4, 0], [0, 9, 0], [18, 4, 0]]);
  for (let i = 0; i < 6; i++) makeBody(scene, 'crate', new THREE.Vector3(-12 + i * 4.8, 0.4, 19), 0.75, i % 2 ? 0xff9f43 : 0x5ccddd, { mass: 7 });
  seaAndClouds(scene, 1900, 330, { sea: 0x1c1936, cloud: 0x79446f, seaY: -78 });
}

// ------------------------------------------------------------ SUNSPARK CONSERVATORY
// A greenhouse arena laid out as three garden tiers around a clear central hub. The routes are short enough
// to keep opponents readable, but the height changes, wall-run spines, rails and movable sun-decks reward lines.
function buildGlasshouse(scene) {
  const greens = [0x62d69c, 0x71c9b7, 0x8bb8d9, 0xe3bd65];
  const hub = island(scene, 0, 0, 0, 26, 0x4e846e);
  makeTrampoline(scene, scene, new THREE.Vector3(0, 0, 0), 0xffd84d, { launchSpeed: 24 });
  sign(scene, 'SUNSPARK CONSERVATORY · OWN THE HIGH GROUND', new THREE.Vector3(0, 9, -14), '#e2fff1', 1.25);

  const ring = (count, radius, size, baseY, wave, offset) => Array.from({ length: count }, (_, i) => {
    const a = i / count * Math.PI * 2 + offset;
    const y = baseY + Math.sin(i * 1.73 + offset) * wave;
    const n = island(scene, Math.cos(a) * radius, y, Math.sin(a) * radius, size + (i % 3) * 1.2, greens[i % greens.length]);
    if (i % 3 === 0) makeTrampoline(scene, scene, n.top, greens[(i + 1) % greens.length], { launchSpeed: 20 + (i % 2) * 3 });
    return n;
  });
  const inner = ring(10, 62, 13, 10, 5, 0.05);
  const outer = ring(14, 110, 17, 22, 8, 0.15);

  let linkIndex = 0;
  const link = (a, b) => {
    const dir = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
    const from = new THREE.Vector3(a.x + dir.x * (a.r - 1.5), a.y, a.z + dir.z * (a.r - 1.5));
    const to = new THREE.Vector3(b.x - dir.x * (b.r - 1.5), b.y, b.z - dir.z * (b.r - 1.5));
    launchPad(scene, from, to, 9 + Math.abs(b.y - a.y) * 0.35);
    if (linkIndex % 2 === 0) launchPad(scene, to, from, 9 + Math.abs(b.y - a.y) * 0.35);
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 8, 0));
    if (linkIndex % 2 === 0) speedGate(scene, mid, dir, 2.8);
    if (linkIndex % 3 === 0) makeRail(scene, [from.clone().add(new THREE.Vector3(0, 3, 0)), mid, to.clone().add(new THREE.Vector3(0, 3, 0))], greens[linkIndex % greens.length], { posts: false });
    linkIndex++;
  };
  for (let i = 0; i < inner.length; i++) link(inner[i], inner[(i + 1) % inner.length]);
  for (let i = 0; i < outer.length; i++) link(outer[i], outer[(i + 1) % outer.length]);
  for (let i = 0; i < inner.length; i++) link(hub, inner[i]);
  for (let i = 0; i < outer.length; i++) link(inner[Math.round(i * inner.length / outer.length) % inner.length], outer[i]);

  // Tall greenhouse ribs create climb routes around the hub; the open quadrants keep long shots possible.
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, x = Math.cos(a) * 39, z = Math.sin(a) * 39;
    const color = greens[i % greens.length];
    column(scene, x, z, 2.1, 0, 24 + (i % 3) * 5, color, { geo: GEO.cyl, cap: 0xf0df9b, emissive: 0.12 });
    if (i % 2 === 0) makeBody(scene, 'rock', new THREE.Vector3(x * 1.25, 28 + (i % 3) * 4, z * 1.25), new THREE.Vector3(2.2, 1.3, 2.2), 0xc0e6d1,
      { mass: 400, floating: true, anchor: true, pullable: false, homing: true });
  }

  // Four high canopy walkways let players cross the arena overhead, with a moving platform on each diagonal.
  for (const s of [-1, 1]) {
    slab(scene, new THREE.Vector3(0, 39, s * 69), new THREE.Vector3(142, 1, 5), 0x6c997d);
    slab(scene, new THREE.Vector3(s * 69, 39, 0), new THREE.Vector3(5, 1, 142), 0x6c997d);
    makeRail(scene, [[-68, 41, s * 69], [-32, 45, s * 69], [0, 44, 0], [32, 45, s * 69], [68, 41, s * 69]], greens[s < 0 ? 1 : 2], { posts: false });
  }
  for (const [x, z] of [[-42, -42], [42, -42], [-42, 42], [42, 42]])
    drifter(scene, new THREE.Vector3(x, 29, z), new THREE.Vector3(14, 1.6, 12), new THREE.Vector3(-x * 0.8, 0, -z * 0.8), 13, 0xe0ca81);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI * 2 / 10, x = Math.cos(a) * 130, z = Math.sin(a) * 130;
    const wall = slab(scene, new THREE.Vector3(x, 16, z), new THREE.Vector3(Math.abs(Math.cos(a)) > 0.7 ? 3 : 28, 32, Math.abs(Math.sin(a)) > 0.7 ? 28 : 3), 0x76b9aa);
    wall.tags.wallrun = true;
    const glow = mesh(GEO.box, 0xb7f4dd, { parent: scene, emissive: 0.35, outline: false });
    glow.scale.set(0.25, 28, 0.25); glow.position.set(x, 16, z);
  }
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, x = Math.cos(a) * 17, z = Math.sin(a) * 17;
    const blossom = mesh(GEO.lowSphere, greens[i % greens.length], { parent: scene, emissive: 0.2, outline: false });
    blossom.scale.set(3.8, 0.22, 1.25); blossom.position.set(x, 0.18 + (i % 2) * 0.06, z); blossom.rotation.y = a;
  }
  for (const [x, z, dx, dz] of [[0, -88, 0, 1], [88, 0, -1, 0], [0, 88, 0, -1], [-88, 0, 1, 0]])
    speedGate(scene, new THREE.Vector3(x, 30, z), new THREE.Vector3(dx, 0.1, dz), 3);
  seaAndClouds(scene, 1550, 250, { sea: 0x264d58, cloud: 0xaddbc2, seaY: -64 });
}

// ------------------------------------------------------------ LOOPHOLE LAGOON
// A sunny checkerboard plateau wrapped in a one-way boost circuit with a loop on every straight. The middle is
// a stepped hill with a corkscrew rail that spits you back onto the circuit; corner springs throw you onto sky
// islands whose rails drop straight back into the next loop. Never stop, never brake.
function buildLagoon(scene) {
  const GRASS_A = 0x5fd35a, GRASS_B = 0x3fae46, DIRT = 0xb8743a, ROAD = 0x2f3550;
  const cols = [0x48f0d4, 0xffd84d, 0xff4fa3, 0x7f8cff];
  const S = 112, T = 8;                       // plateau size, checker tile
  slab(scene, new THREE.Vector3(0, -6, 0), new THREE.Vector3(S, 12, S), DIRT);
  for (let x = -S / 2; x < S / 2; x += T) for (let z = -S / 2; z < S / 2; z += T) {
    const t = mesh(GEO.box, ((x + z) / T) & 1 ? GRASS_A : GRASS_B, { parent: scene, outline: false });
    t.scale.set(T, 0.04, T); t.position.set(x + T / 2, 0.01, z + T / 2);
  }
  // dirt stripes down the cliff face (reads as layered earth from the air)
  for (const y of [-3, -7.5]) for (const [sx, sz, w, d] of [[0, S / 2, S + 0.2, 0.2], [0, -S / 2, S + 0.2, 0.2], [S / 2, 0, 0.2, S + 0.2], [-S / 2, 0, 0.2, S + 0.2]]) {
    const b = mesh(GEO.box, 0x8a4f24, { parent: scene, outline: false }); b.scale.set(w + 0.1, 1.4, d + 0.1); b.position.set(sx, y, sz);
  }

  // the circuit: clockwise road at 44 m out, a loop centred on each straight, boost pads before and after
  const R = 44;
  const sides = [[0, R, -1, 0], [-R, 0, 0, -1], [0, -R, 1, 0], [R, 0, 0, 1]];   // [cx, cz, dirx, dirz]
  sides.forEach(([cx, cz, dx, dz], i) => {
    const road = mesh(GEO.box, ROAD, { parent: scene, outline: false });
    road.scale.set(dx ? 2 * R + 8 : 8, 0.05, dz ? 2 * R + 8 : 8); road.position.set(cx, 0.03, cz);
    for (let k = -R + 6; k <= R - 6; k += 9) {          // lane dashes
      const d = mesh(GEO.box, 0xffffff, { parent: scene, outline: false, emissive: 0.3 });
      d.scale.set(dx ? 3 : 0.25, 0.06, dz ? 3 : 0.25); d.position.set(cx + (dx ? k : 0), 0.05, cz + (dz ? k : 0));
    }
    const dir = new THREE.Vector3(dx, 0, dz);
    makeLoop(scene, new THREE.Vector3(cx, 0.1, cz), 6.4, dir, cols[i], { width: 5.6, minSpeed: 20 });
    boostPad(scene, new THREE.Vector3(cx - dx * 25, 0.08, cz - dz * 25), dir, { speed: 33, w: 5, l: 8 });
    boostPad(scene, new THREE.Vector3(cx + dx * 26, 0.08, cz + dz * 26), dir, { speed: 31, w: 5, l: 6 });
  });
  // corner springs: launch onto a floating island, rail back down into the next straight
  const corners = [[-R, R], [-R, -R], [R, -R], [R, R]];
  corners.forEach(([x, z], i) => {
    const out = new THREE.Vector3(x, 0, z).normalize();
    const isle = island(scene, x * 1.45, 16, z * 1.45, 7, cols[(i + 1) % 4]);
    launchPad(scene, new THREE.Vector3(x * 0.86, 0, z * 0.86), isle.top.clone().addScaledVector(out, -2), 7);
    const [nx, nz, ndx, ndz] = sides[(i + 1) % 4];
    const landing = new THREE.Vector3(nx - ndx * 34, 1.6, nz - ndz * 34);
    makeRail(scene, [isle.top.clone().add(new THREE.Vector3(0, 1.4, 0)), isle.top.clone().lerp(landing, 0.5).add(new THREE.Vector3(0, 4, 0)), landing], cols[(i + 1) % 4], { posts: false });
    speedGate(scene, new THREE.Vector3(x * 1.2, 10, z * 1.2), out, 3);
    // palm tree on every island
    const trunk = mesh(GEO.cyl, 0x9a6a3a, { parent: scene }); trunk.scale.set(0.6, 6, 0.6); trunk.position.set(isle.x, 19, isle.z);
    for (let k = 0; k < 5; k++) {
      const leaf = mesh(GEO.box, 0x2fbf4f, { parent: scene }); leaf.scale.set(0.5, 0.15, 3.4);
      leaf.position.set(isle.x, 22, isle.z); leaf.rotation.set(0.35, k / 5 * Math.PI * 2, 0); leaf.translateZ(1.6);
    }
  });

  // centre hill: three stacked wall-runnable tiers, spring on top, corkscrew rail spiralling down and out
  [[14, 3], [9.5, 6.5], [5.5, 10]].forEach(([r, h], i) => column(scene, 0, 0, r, 0, h, i % 2 ? GRASS_B : DIRT, { geo: GEO.hex, cap: GRASS_A, emissive: 0.05 }));
  makeTrampoline(scene, scene, new THREE.Vector3(0, 10, 0), 0xffd84d, { launchSpeed: 26 });
  const spiral = [];
  for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI * 3.5, r = 8 + k * 0.75; spiral.push([Math.cos(a) * r, 12 - k * 0.42, Math.sin(a) * r]); }
  makeRail(scene, spiral, 0xff4fa3, { posts: false });
  for (let i = 0; i < 4; i++) {        // spokes: boost pads off the hill aimed at the circuit
    const a = i * Math.PI / 2 + Math.PI / 4;
    boostPad(scene, new THREE.Vector3(Math.cos(a) * 18, 0.08, Math.sin(a) * 18), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), { speed: 30, w: 3.4, l: 5 });
  }
  // wall-run fins between the hill and the road, and a few palms for scale
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, x = Math.cos(a) * 28, z = Math.sin(a) * 28;
    const tang = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const h = new THREE.Vector3(Math.abs(tang.x) * 5 + 0.5, 0, Math.abs(tang.z) * 5 + 0.5);
    wallrunWall(scene, new THREE.Vector3(x - h.x, 0, z - h.z), new THREE.Vector3(x + h.x, 5, z + h.z), cols[i]);
  }
  for (const [x, z] of [[-30, 14], [30, -14], [14, 30], [-14, -30], [52, 52], [-52, -52]]) {
    const trunk = mesh(GEO.cyl, 0x9a6a3a, { parent: scene }); trunk.scale.set(0.7, 7, 0.7); trunk.position.set(x, 3.5, z);
    P.addCyl(x, z, 0.5, 0, 7);
    for (let k = 0; k < 6; k++) {
      const leaf = mesh(GEO.box, 0x2fbf4f, { parent: scene }); leaf.scale.set(0.6, 0.15, 4);
      leaf.position.set(x, 7, z); leaf.rotation.set(0.35, k / 6 * Math.PI * 2, 0); leaf.translateZ(1.9);
    }
  }
  bumperChain(scene, [[0, 16, 0], [0, 22, 0]]);
  for (let i = 0; i < 5; i++) makeBody(scene, 'crate', new THREE.Vector3(-6 + i * 3, 0.4, 20), 0.75, C.crate, { mass: 6 });
  sign(scene, 'LOOPHOLE LAGOON · NEVER HIT THE BRAKES', new THREE.Vector3(0, 9, 36), '#fff6c2', 1.2);
  seaAndClouds(scene, 1400, 200, { sea: 0x2a9fe0, cloud: 0xffffff, seaY: -40 });
}

// ------------------------------------------------------------ HELL'S PUTTING RANGE
// Three playable routes across a lava moat: a clean ground loop, a broken high fairway, and a raised
// loop with moving crossbars. The giant golf balls are ordinary physics props, so players can grab and throw them.
function buildMiniGolf(scene) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const mint = 0x65d996, lime = 0x9ee65d, pink = 0xff5b93, gold = 0xffd84d, lava = 0xff713c;

  // Tee and green aprons are safe regrouping spaces; the gaps between routes drop into the lava below.
  slab(scene, V(0, -0.7, 63), V(156, 1.4, 26), 0x387b4a);
  slab(scene, V(0, -0.7, -63), V(156, 1.4, 26), 0x387b4a);
  sign(scene, 'HELL’S PUTTING RANGE · PICK A LINE, SEND IT', V(0, 8, 62), '#fff1b8', 1.35);
  sign(scene, 'THE CUP · LAST ONE THROUGH OWNS THE GREEN', V(0, 8, -63), '#ffd8e5', 1.15);

  // Hole one: a wide, low fairway with a real momentum loop and two boost lines.
  slab(scene, V(0, -0.7, 0), V(18, 1.4, 104), mint);
  makeLoop(scene, V(0, 0.1, 0), 6.1, V(0, 0, -1), gold, { width: 7.2, minSpeed: 19 });
  boostPad(scene, V(0, 0.08, 25), V(0, 0, -1), { speed: 31, w: 5.2, l: 8 });
  boostPad(scene, V(0, 0.08, -25), V(0, 0, -1), { speed: 32, w: 5.2, l: 8 });
  bumperChain(scene, [[-5, 3.5, -10], [0, 7, -17], [5, 3.5, -24]]);
  for (const x of [-8.4, 8.4]) {
    const rail = mesh(GEO.box, x < 0 ? pink : gold, { parent: scene, outline: false, emissive: 0.22 });
    rail.scale.set(0.34, 0.34, 103); rail.position.set(x, 0.2, 0);
  }

  // Hole two: the left fairway is split into four safe pads. Launch pads make every gap a deliberate jump.
  const leftX = -48, padZ = [39, 13, -13, -39], leftY = 8.5;
  padZ.forEach((z, i) => {
    slab(scene, V(leftX, leftY - 0.55, z), V(16, 1.1, 18), i % 2 ? lime : 0x59bd68);
    const stripe = mesh(GEO.box, i % 2 ? 0xffe99c : 0xff8eb1, { parent: scene, outline: false });
    stripe.scale.set(0.24, 0.08, 15); stripe.position.set(leftX, leftY + 0.05, z);
  });
  launchPad(scene, V(leftX, 0, 52), V(leftX, leftY, 47), 13);
  for (let i = 0; i < padZ.length - 1; i++) {
    const from = V(leftX, leftY, padZ[i] - 9), to = V(leftX, leftY, padZ[i + 1] + 9);
    launchPad(scene, from, to, 5);
    launchPad(scene, to, from, 5);
  }
  launchPad(scene, V(leftX, leftY, -48), V(leftX, 0, -52), 11);
  makeRail(scene, [[-58, 10, 47], [-58, 17, 19], [-58, 13, -9], [-58, 17, -34], [-58, 10, -47]], pink, { posts: false });

  // Hole three: a high, fast shortcut with a second loop. The moving bars reward clean timing and quick dodges.
  const rightX = 48, rightY = 12.6;
  slab(scene, V(rightX, rightY - 0.55, 0), V(16, 1.1, 108), 0x6b8bd1);
  makeLoop(scene, V(rightX, rightY + 0.1, 0), 5.8, V(0, 0, -1), 0x48f0d4, { width: 6.8, minSpeed: 20 });
  launchPad(scene, V(rightX, 0, 52), V(rightX, rightY + 0.1, 48), 15);
  launchPad(scene, V(rightX, rightY + 0.1, -48), V(rightX, 0, -52), 14);
  for (const [z, direction, color] of [[24, -1, pink], [-22, 1, gold]]) {
    drifter(scene, V(rightX, rightY + 3.1, z), V(19, 1, 2.6), V(0, 0, direction * 15), 9, color);
  }
  for (const s of [-1, 1]) {
    column(scene, s * 70, 0, 2.4, 0, 19, s < 0 ? pink : 0x48f0d4, { geo: GEO.cyl, cap: gold, emissive: 0.1 });
    makeTrampoline(scene, scene, V(s * 70, 19, 0), gold, { launchSpeed: 25 });
  }
  // A side tower is a riskier high-ground route, with a trampoline that can fling you back across the course.
  const tower = column(scene, 18, 0, 6, 0, 25, 0x7c3845, { geo: GEO.hex, cap: lava, emissive: 0.14 });
  makeTrampoline(scene, scene, tower.top, gold, { launchSpeed: 27 });
  launchPad(scene, V(9, 0, 0), tower.top.clone().add(V(-6, 0, 0)), 17);
  launchPad(scene, tower.top.clone().add(V(6, 0, 0)), V(9, 0, 0), 16);

  // Oversized golf balls can be picked up, used as moving cover, or thrown into a fight.
  for (const [x, color] of [[-52, 0xfff1cf], [0, 0xffd84d], [52, 0x48f0d4]]) {
    const ball = makeBody(scene, 'ball', V(x, 2.1, 64), V(1.7, 1.7, 1.7), color, { mass: 9, bounce: 0.48 });
    const stripe = mesh(GEO.ring, 0xffffff, { parent: ball.mesh, outline: false });
    stripe.scale.setScalar(0.88); stripe.rotation.set(Math.PI / 2, 0, 0);
  }
  makeTrampoline(scene, scene, V(-20, 0, 63), pink, { launchSpeed: 22 });
  makeTrampoline(scene, scene, V(20, 0, -63), gold, { launchSpeed: 22 });
  seaAndClouds(scene, 1600, 270, { sea: lava, cloud: 0x6b354c, seaY: -56 });
}

// ------------------------------------------------------------ RAINBOW RAPIDS
// A sky-highway that corkscrews DOWN around a giant crystal spire: start on the top deck at 60 m and ride the
// road down through boost pads and a loop. Every gap between road decks is bridged by a dash-ring chain or a rail,
// and launch pads at the bottom throw you all the way back to the top.
function buildRapids(scene) {
  const cols = [0xff4f6d, 0xff9a3c, 0xffd84d, 0x5be37a, 0x48c8f0, 0x9b7bff];
  // central spire
  column(scene, 0, 0, 9, -30, 70, 0x6a4fb0, { geo: GEO.hex, cap: 0xd9c8ff, emissive: 0.15 });
  for (let y = -20; y < 70; y += 12) { const b = mesh(GEO.hex, 0xffd84d, { parent: scene, emissive: 0.5, outline: false }); b.scale.set(18.6, 0.8, 18.6); b.position.set(0, y, 0); }
  const top = { top: new THREE.Vector3(0, 70, 0) };          // you start on the spire's crown
  sign(scene, 'RAINBOW RAPIDS · DOWNHILL ALL THE WAY', new THREE.Vector3(0, 78, -6), '#fff0c2', 1.2);
  // road decks: 12 segments, each a box spiralling down; a gap after every second one
  const R = 46, N = 12, drop = 4.6;
  let prevEnd = null;
  for (let i = 0; i < N; i++) {
    const a0 = Math.PI / 2 + i * (Math.PI * 2 / 6) * 0.5, a1 = a0 + Math.PI / 6 * 0.78;
    const y = 56 - i * drop;
    const p0 = new THREE.Vector3(Math.cos(a0) * R, y, Math.sin(a0) * R), p1 = new THREE.Vector3(Math.cos(a1) * R, y - drop * 0.4, Math.sin(a1) * R);
    const mid = p0.clone().lerp(p1, 0.5), len = p0.distanceTo(p1);
    const dir = p1.clone().sub(p0).setY(0).normalize();
    // axis-aligned colliders can't rotate: lay each deck as a run of short square tiles along the chord
    const tiles = Math.ceil(len / 4);
    for (let t = 0; t <= tiles; t++) {
      const q = p0.clone().lerp(p1, t / tiles);
      slab(scene, q.clone().setY(q.y - 0.4), new THREE.Vector3(7, 0.8, 7), cols[i % cols.length]);
    }
    if (i % 3 === 1) boostPad(scene, mid.clone().setY(mid.y + 0.08), dir, { speed: 34, w: 4, l: 6 });
    if (prevEnd) {
      if (i % 2 === 0) {           // dash-ring chain across the gap
        const gapDir = p0.clone().sub(prevEnd), d = gapDir.length(); gapDir.normalize();
        const r1 = prevEnd.clone().addScaledVector(gapDir, d * 0.15).setY(prevEnd.y + 2.2);
        const r2 = prevEnd.clone().addScaledVector(gapDir, d * 0.6).setY(Math.max(prevEnd.y, p0.y) + 3.2);
        dashRing(scene, r1, r2.clone().sub(r1).normalize(), 32);
        dashRing(scene, r2, p0.clone().setY(p0.y + 1).sub(r2).normalize(), 30);
      } else {                      // rail bridge
        makeRail(scene, [prevEnd.clone().setY(prevEnd.y + 1.2), prevEnd.clone().lerp(p0, 0.5).setY(Math.max(prevEnd.y, p0.y) + 3), p0.clone().setY(p0.y + 1.2)], cols[i % cols.length], { posts: false });
      }
    } else {
      // first deck: top island -> first road deck by dash rings
      const start = new THREE.Vector3(0, 72, 10.5);
      dashRing(scene, start, p0.clone().setY(p0.y + 2).sub(start).normalize(), 30);
    }
    if (i % 4 === 3) speedGate(scene, p1.clone().setY(p1.y + 3), dir, 3);
    prevEnd = p1;
  }
  // bottom bowl + return launchers; the last deck grinds down into the bowl
  island(scene, 0, 0, 0, 34, 0x5be37a);
  makeRail(scene, [prevEnd.clone().setY(prevEnd.y + 1.2), prevEnd.clone().multiplyScalar(0.82).setY(prevEnd.y + 2), prevEnd.clone().setLength(28).setY(1.2)], 0xffffff, { posts: false });
  makeLoop(scene, new THREE.Vector3(0, 0.1, 22), 6, new THREE.Vector3(-1, 0, 0), 0xffd84d, { width: 5.2, minSpeed: 20 });
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + 0.4;
    launchPad(scene, new THREE.Vector3(Math.cos(a) * 24, 0, Math.sin(a) * 24), top.top.clone().add(new THREE.Vector3(Math.cos(a) * 4, 0, Math.sin(a) * 4)), 8);
  }
  bumperChain(scene, [[14, 6, -14], [14, 12, -14]]);
  for (let i = 0; i < 4; i++) makeBody(scene, 'crate', new THREE.Vector3(-3 + i * 2, 70.4, -3), 0.7, C.crate, { mass: 6 });
  seaAndClouds(scene, 1400, 220, { sea: 0x5a3a8a, cloud: 0xffc6a8, seaY: -40 });
}

// ------------------------------------------------------------ REACTOR CORE
// A round arena wrapped around a glowing reactor: built for the OVERCLOCK boss but plays great for brawls too.
// The floor is open (nowhere for the boss to hide), the six coolant pillars are wall-runnable cover, and a
// catwalk ring at 12 m is reachable by launch pads; dash rings fling you from the catwalk back into the fight.
function buildReactor(scene) {
  const FLOOR = 0x2b3046, CYAN = 0x48f0d4, RED = 0xff2a3a, YEL = 0xffd21f;
  island(scene, 0, 0, 0, 40, FLOOR);
  // hazard rings painted on the floor
  for (const [r, c] of [[38.5, YEL], [20, CYAN], [8, RED]]) {
    const t = new THREE.Mesh(new THREE.RingGeometry(r - 0.5, r, 72), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    t.rotation.x = -Math.PI / 2; t.position.y = 0.03; scene.add(t);
  }
  // the reactor: short core you can stand on, glowing ball above it, bumpers around it
  column(scene, 0, 0, 4, 0, 1.6, 0x444a66, { geo: GEO.cyl, cap: CYAN, wallrun: false });
  const glow = mesh(GEO.sphere, CYAN, { parent: scene, emissive: 1, outline: false }); glow.scale.setScalar(3); glow.position.y = 3.4;
  makeTrampoline(scene, scene, new THREE.Vector3(0, 1.6, 0), YEL, { launchSpeed: 24 });
  // six coolant pillars
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, x = Math.cos(a) * 25, z = Math.sin(a) * 25;
    column(scene, x, z, 2.2, 0, 11.4, i % 2 ? 0x3a4060 : 0x50587a, { geo: GEO.cyl, cap: i % 2 ? CYAN : RED, emissive: 0.1 });
    const band = mesh(GEO.ring, i % 2 ? CYAN : RED, { parent: scene, emissive: 0.8, outline: false }); band.scale.set(5, 5, 5); band.rotation.x = Math.PI / 2; band.position.set(x, 5, z);
  }
  // catwalk ring at 12 m: twelve square sections hung between the pillars
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, x = Math.cos(a) * 31, z = Math.sin(a) * 31;
    slab(scene, new THREE.Vector3(x, 11.6, z), new THREE.Vector3(9, 0.6, 9), 0x5a6280);
    if (i % 3 === 0) {
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      launchPad(scene, new THREE.Vector3(Math.cos(a) * 16, 0, Math.sin(a) * 16), new THREE.Vector3(x, 12, z), 5);
      const from = new THREE.Vector3(x, 14, z).addScaledVector(out, -4.5);
      dashRing(scene, from, new THREE.Vector3(-out.x, -0.35, -out.z), 30);
    }
  }
  // catwalk rail lap
  makeRail(scene, Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI * 2 + 0.13; return [Math.cos(a) * 36.5, 13.6, Math.sin(a) * 36.5]; }), YEL, { posts: false });
  // floor boost pads in a pinwheel around the core (circle the boss at full speed)
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + Math.PI / 6, r = 15;
    boostPad(scene, new THREE.Vector3(Math.cos(a) * r, 0.08, Math.sin(a) * r), new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), { speed: 32, w: 3.4, l: 6 });
  }
  for (const a of [0.5, 2.6, 4.7]) speedGate(scene, new THREE.Vector3(Math.cos(a) * 31, 6, Math.sin(a) * 31), new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), 3);
  for (let i = 0; i < 4; i++) makeBody(scene, 'crate', new THREE.Vector3(-3 + i * 2, 0.4, 30), 0.7, C.crate, { mass: 6 });
  sign(scene, 'REACTOR CORE · DO NOT TOUCH THE GLOWY BIT', new THREE.Vector3(0, 9, -34), '#c8fff4', 1.1);
  seaAndClouds(scene, 900, 140, { sea: 0x0d1024, cloud: 0x3a3a6a, seaY: -36 });
}

// ------------------------------------------------------------ MEGAMIX
// Every stage's vibe stitched into one map: a reactor hub in the middle, 16 themed districts around a 190 m
// ring, and highways between them (rails, dash-ring chains, launch pads). Built from cheap pieces so up to 32
// real CPUs can brawl across it. District centres are exported for royale spawns.
export const MEGAMIX_DISTRICTS = [];
function buildMegamix(scene) {
  MEGAMIX_DISTRICTS.length = 0;
  const R = rng(2112), V = (x, y, z) => new THREE.Vector3(x, y, z);
  // hub: a small reactor arena
  island(scene, 0, 0, 0, 34, 0x2b3046);
  column(scene, 0, 0, 3.5, 0, 1.6, 0x444a66, { geo: GEO.cyl, cap: 0x48f0d4, wallrun: false });
  makeTrampoline(scene, scene, V(0, 1.6, 0), 0xffd21f, { launchSpeed: 26 });
  const core = mesh(GEO.sphere, 0x48f0d4, { parent: scene, emissive: 1, outline: false }); core.scale.setScalar(2.6); core.position.y = 3.2;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; column(scene, Math.cos(a) * 22, Math.sin(a) * 22, 2, 0, 9, i % 2 ? 0x3a4060 : 0x50587a, { geo: GEO.cyl, cap: i % 2 ? 0x48f0d4 : 0xff2a3a }); }
  sign(scene, 'MEGAMIX · EVERY STAGE · ONE ABOMINATION', V(0, 12, -18), '#ffe7bb', 1.4);

  const D = {
    lagoon(c) { island(scene, c.x, 0, c.z, 30, 0x5fd35a); makeLoop(scene, V(c.x, 0.1, c.z), 6, V(1, 0, 0), 0xffd84d, { width: 5.2, minSpeed: 20 }); boostPad(scene, V(c.x - 17, 0.08, c.z), V(1, 0, 0), { speed: 32, w: 4, l: 6 }); },
    city(c) { slab(scene, V(c.x, -1, c.z), V(60, 2, 60), 0x2a2a3e); bank(scene, c.x - 14, c.z - 12, 20, 18, 3); building(scene, c.x + 14, c.z + 12, 18, 18, 4, 0xc96f4a); },
    volcano(c) { island(scene, c.x, 0, c.z, 30, 0x4a3a3e); const l = mesh(GEO.cyl, 0xff5a14, { parent: scene, emissive: 0.8, outline: false }); l.scale.set(18, 0.2, 18); l.position.set(c.x, 0.05, c.z); P.addCyl(c.x, c.z, 9, -1, 0.1).tags.lava = true; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; column(scene, c.x + Math.cos(a) * 18, c.z + Math.sin(a) * 18, 2.2, 0, 4 + i * 1.5, 0x3a2a2e, { cap: 0xff8a2a }); } },
    ice(c) { slab(scene, V(c.x, -1, c.z), V(54, 2, 54), 0xbfeeff).tags.ice = true; for (const [dx, dz] of [[-12, 8], [10, -10]]) { const sm = mesh(GEO.sphere, 0xffffff, { parent: scene }); sm.scale.setScalar(3); sm.position.set(c.x + dx, 1.5, c.z + dz); P.addSphere(V(c.x + dx, 1.5, c.z + dz), 1.5); } },
    rail(c) { island(scene, c.x, 0, c.z, 22, 0x3a2a5a); for (let k = 0; k < 3; k++) makeRail(scene, Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI * 2 + k; return [c.x + Math.cos(a) * (16 + k * 4), 3 + k * 2 + Math.sin(a * 2) * 1.5, c.z + Math.sin(a) * (16 + k * 4)]; }), [0xff4fa3, 0x48f0d4, 0xffd84d][k], { posts: false }); },
    spires(c) { island(scene, c.x, 0, c.z, 26, 0xd8c8a8); for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4, x = c.x + Math.cos(a) * 14, z = c.z + Math.sin(a) * 14; column(scene, x, z, 3.5, 0, 16, [0xff4d4d, 0x4d8dff, 0x4dff88, 0xffd84d][i], { geo: GEO.box, cap: 0xffffff }); launchPad(scene, V(c.x + Math.cos(a) * 6, 0, c.z + Math.sin(a) * 6), V(x, 16, z), 5); } },
    space(c) { island(scene, c.x, 0, c.z, 18, 0xc8d0e0); for (let i = 0; i < 7; i++) { const p = V(c.x + (R() - 0.5) * 50, 6 + R() * 16, c.z + (R() - 0.5) * 50); const r = 2 + R() * 3; const m = mesh(GEO.lowSphere, 0x6a6a7a, { parent: scene }); m.scale.setScalar(r * 2); m.position.copy(p); P.addSphere(p, r); } makeTrampoline(scene, scene, V(c.x, 0, c.z), 0x7ff0ff, { launchSpeed: 30 }); },
    tidal(c) { island(scene, c.x, 0, c.z, 24, 0x48c8b0); for (let i = 0; i < 3; i++) floater(scene, V(c.x + (i - 1) * 14, -0.4, c.z + 22), V(7, 0.8, 7), 0x2a9fe0); column(scene, c.x, c.z, 4, 0, 7, 0xd8c890, { geo: GEO.hex, cap: 0x48f0d4 }); },
    pinball(c) { island(scene, c.x, 0, c.z, 28, 0x1a1030); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; bumperChain(scene, [[c.x + Math.cos(a) * 14, 1.5, c.z + Math.sin(a) * 14]]); } boostPad(scene, V(c.x, 0.08, c.z + 10), V(0, 0, -1), { speed: 36, w: 4, l: 6 }); },
    cloudline(c) { for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const n = island(scene, c.x + Math.cos(a) * 18, 4 + i * 2, c.z + Math.sin(a) * 18, 7, 0x79d8ed); if (i % 2 === 0) makeTrampoline(scene, scene, n.top, 0xffc47a, { launchSpeed: 20 }); } island(scene, c.x, 0, c.z, 10, 0x7788bd); },
    causeway(c) { for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; island(scene, c.x + Math.cos(a) * 16, 3 + i * 3, c.z + Math.sin(a) * 16, 10, [0xc77b4a, 0xe6b15b, 0x8f6bba, 0x56b9ac][i]); } island(scene, c.x, 0, c.z, 12, 0xd8a76c); },
    mall(c) { slab(scene, V(c.x, -1, c.z), V(50, 2, 50), 0xd8d0c0); slab(scene, V(c.x - 14, 7, c.z), V(20, 1, 44), 0xb8b0a0); slab(scene, V(c.x + 14, 14, c.z), V(20, 1, 44), 0xa8a090); launchPad(scene, V(c.x + 4, 0, c.z + 16), V(c.x - 14, 7.5, c.z + 14), 4); launchPad(scene, V(c.x - 14, 7.5, c.z - 14), V(c.x + 14, 14.5, c.z - 14), 4); },
    shipyard(c) { slab(scene, V(c.x, -1, c.z), V(56, 2, 40), 0x4a5568); for (let i = 0; i < 6; i++) slab(scene, V(c.x - 20 + i * 8, 1.5 + (i % 2) * 3, c.z + (i % 3 - 1) * 10), V(6, 3 + (i % 2) * 6, 3), [0xff6b3d, 0x3d9bff, 0xffd23d][i % 3]); drifter(scene, V(c.x, 9, c.z), V(10, 1, 6), V(16, 0, 0), 10, 0xff8b52); },
    overpass(c) { slab(scene, V(c.x, -1, c.z), V(60, 2, 14), 0x34364c); slab(scene, V(c.x, -1, c.z), V(14, 2, 60), 0x34364c); boostPad(scene, V(c.x - 22, 0.08, c.z), V(1, 0, 0), { speed: 34, w: 4, l: 7 }); boostPad(scene, V(c.x, 0.08, c.z + 22), V(0, 0, -1), { speed: 34, w: 4, l: 7 }); },
    glasshouse(c) { island(scene, c.x, 0, c.z, 26, 0x5ba55a); column(scene, c.x, c.z, 12, 0, 4, 0x6ab06a, { geo: GEO.hex, cap: 0x8fe08f }); column(scene, c.x, c.z, 6, 4, 8, 0x7ac07a, { geo: GEO.hex, cap: 0xaff0af }); for (const s of [-1, 1]) wallrunWall(scene, V(c.x + s * 20 - 0.5, 0, c.z - 8), V(c.x + s * 20 + 0.5, 6, c.z + 8), 0x9fe8ff); },
    rapids(c) { island(scene, c.x, 0, c.z, 22, 0x5be37a); column(scene, c.x, c.z, 5, 0, 30, 0x6a4fb0, { cap: 0xd9c8ff }); makeRail(scene, Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI * 4; return [c.x + Math.cos(a) * 9, 30 - i * 1.7, c.z + Math.sin(a) * 9]; }), 0xffd84d, { posts: false }); launchPad(scene, V(c.x + 14, 0, c.z), V(c.x, 30, c.z), 4); },
  };
  const names = Object.keys(D), RING = 190;
  const centres = names.map((n, i) => { const a = i / names.length * Math.PI * 2; return { n, c: V(Math.cos(a) * RING, 0, Math.sin(a) * RING) }; });
  for (const { n, c } of centres) {
    D[n](c);
    sign(scene, n.toUpperCase() + ' DISTRICT', V(c.x, 14, c.z), '#ffffff', 1.4);
    MEGAMIX_DISTRICTS.push(c.clone());
  }
  // highways: neighbour districts linked by rails (odd) or dash-ring chains + launch pads (even)
  centres.forEach(({ c }, i) => {
    const nx = centres[(i + 1) % centres.length].c, dir = nx.clone().sub(c).normalize();
    const a = c.clone().addScaledVector(dir, 20), b = nx.clone().addScaledVector(dir, -20);
    if (i % 2) makeRail(scene, [a.clone().setY(2), a.clone().lerp(b, 0.5).setY(10), b.clone().setY(2)], [0xff4fa3, 0x48f0d4, 0xffd84d][i % 3], { posts: false });
    else {
      launchPad(scene, a.clone().setY(0), a.clone().lerp(b, 0.35).setY(0), 1);
      const r1 = a.clone().lerp(b, 0.33).setY(8), r2 = a.clone().lerp(b, 0.66).setY(8);
      dashRing(scene, r1, r2.clone().sub(r1).normalize(), 34); dashRing(scene, r2, b.clone().setY(1).sub(r2).normalize(), 30);
      launchPad(scene, b.clone().setY(0), a.clone().setY(0), 10);
    }
  });
  // spokes from the hub to every 4th district: dash rings out, rail back
  for (let i = 0; i < centres.length; i += 4) {
    const c = centres[i].c, dir = c.clone().normalize();
    const p0 = dir.clone().multiplyScalar(30), p1 = c.clone().addScaledVector(dir, -24);
    const q = p0.clone().lerp(p1, 0.25).setY(9);
    launchPad(scene, dir.clone().multiplyScalar(26), q, 6);
    const v = ballistic(q, p1.clone().setY(1), 22);            // ring fires a solved arc onto the district edge
    dashRing(scene, q, v.clone().normalize(), v.length());
    makeRail(scene, [p1.clone().setY(2.5), p0.clone().lerp(p1, 0.5).setY(14), p0.clone().setY(2.5)], 0xffffff, { posts: false });
  }
  seaAndClouds(scene, 2400, 380, { sea: 0x35286a, cloud: 0xffc6a8, seaY: -45 });
}

// ------------------------------------------------------------ ENTERABLE BUILDINGS
// A hollow building you can walk into: 4 walls per floor with a DOOR in the middle of every side on the ground floor
// and WINDOW gaps (big enough to dive out of) above, a floor slab per level with a stairwell hole, a launch pad in
// each stairwell that throws you up to the next floor, and a flat roof with its own hatch. Outer walls wall-run.
function building(scene, x, z, w, d, floors, color, { fh = 4.5, trim = 0xffffff, y0 = 0 } = {}) {
  const T = 0.5, V = (a, b, c) => new THREE.Vector3(a, b, c);
  const box = (cx, cy, cz, sx, sy, sz, c = color) => { if (sx > 0.05 && sy > 0.05 && sz > 0.05) slab(scene, V(cx, cy, cz), V(sx, sy, sz), c); };
  const hole = { w: 3.2, d: 5 };                                  // stairwell in the -x,-z corner
  const hx = x - w / 2 + T + hole.w / 2 + 0.3, hz = z - d / 2 + T + hole.d / 2 + 0.3;
  for (let f = 0; f < floors; f++) {
    const yb = y0 + f * fh, door = f === 0;
    const gapW = door ? 3.4 : 2.6, gapB = door ? 0 : 1.1, gapT = door ? 3.3 : 3.4;
    // one wall with a centred gap: [side A] [gap: sill + lintel] [side B]
    const wall = (along, cx, cz, len) => {
      const side = (len - gapW) / 2;
      for (const s of [-1, 1]) {
        const off = s * (gapW / 2 + side / 2);
        if (along === 'x') box(cx + off, yb + fh / 2, cz, side, fh, T); else box(cx, yb + fh / 2, cz + off, T, fh, side);
      }
      const lintelH = fh - gapT, sillH = gapB;
      if (along === 'x') { box(cx, yb + gapT + lintelH / 2, cz, gapW, lintelH, T, trim); box(cx, yb + sillH / 2, cz, gapW, sillH, T, trim); }
      else { box(cx, yb + gapT + lintelH / 2, cz, T, lintelH, gapW, trim); box(cx, yb + sillH / 2, cz, T, sillH, gapW, trim); }
    };
    wall('x', x, z - d / 2 + T / 2, w); wall('x', x, z + d / 2 - T / 2, w);
    wall('z', x - w / 2 + T / 2, z, d - 2 * T); wall('z', x + w / 2 - T / 2, z, d - 2 * T);
    // ceiling / next floor (or roof) with the stairwell hole cut out as 2 slabs
    const yc = yb + fh, iw = w - 2 * T, id = d - 2 * T, ix0 = x - w / 2 + T, iz0 = z - d / 2 + T;
    const holeX1 = hx + hole.w / 2, holeZ1 = hz + hole.d / 2;
    box((holeX1 + ix0 + iw) / 2, yc + 0.2, z, ix0 + iw - holeX1, 0.4, id, f === floors - 1 ? trim : 0x8a8476);
    box((ix0 + holeX1) / 2, yc + 0.2, (holeZ1 + iz0 + id) / 2, holeX1 - ix0, 0.4, iz0 + id - holeZ1, f === floors - 1 ? trim : 0x8a8476);
    // stairwell launch pad: hop up through the hole and land beside it
    launchPad(scene, V(hx, yb, hz), V(hx + hole.w + 0.8, yc + 0.4, hz), 1.6);
  }
  // roof parapet (low, so you can run off it) and a sign
  const top = y0 + floors * fh + 0.4;
  for (const [cx, cz, sx, sz] of [[x, z - d / 2 + 0.2, w, 0.4], [x, z + d / 2 - 0.2, w, 0.4], [x - w / 2 + 0.2, z, 0.4, d], [x + w / 2 - 0.2, z, 0.4, d]]) box(cx, top + 0.4, cz, sx, 0.8, sz, trim);
  return { x, z, w, d, top, roof: V(x, top, z) };
}

// ------------------------------------------------------------ BANKS + ANNEX BLOCKS
// BANK: an enterable building with a gold vault room on the ground floor. The vault holds a stack of rings
// (rings.js restocks it 30 s after it's emptied). Rings = health, so a bank run mid-fight is a heal.
function bank(scene, x, z, w = 20, d = 18, floors = 2, opts = {}) {
  const y0 = opts.y0 || 0, V = (a, b, c) => new THREE.Vector3(a, b, c);
  const b = building(scene, x, z, w, d, floors, 0xe9dfc4, { trim: 0xd8a51e, ...opts });
  // vault room in the +x,+z quarter: three gold walls, open toward the middle of the building
  const vx = x + w / 4, vz = z + d / 4, vw = w / 2 - 1.6, vd = d / 2 - 1.6, h = 3.6;
  slab(scene, V(vx + vw / 2, y0 + h / 2, vz), V(0.4, h, vd), 0xd8a51e);
  slab(scene, V(vx, y0 + h / 2, vz + vd / 2), V(vw, h, 0.4), 0xd8a51e);
  slab(scene, V(vx - vw / 4 - 0.6, y0 + h / 2, vz - vd / 2), V(vw / 2 - 1.2, h, 0.4), 0xd8a51e);   // half wall: the vault door gap
  slab(scene, V(vx, y0 + 0.15, vz), V(vw, 0.3, vd), 0x6b5a2a);
  ringVaults.push({ pos: V(vx, y0 + 0.4, vz), n: opts.vault || 30 });
  sign(scene, 'BANK', V(x, b.top + 2.2, z + d / 2), '#ffd21f', 2.2);
  sign(scene, '$ VAULT $', V(vx, y0 + h + 0.6, vz - vd / 2), '#ffd21f', 0.8);
  return b;
}

// ANNEX: a small city block parked just off the edge of an existing stage (a bank + two enterable buildings
// on a slab), wired back to spawn by a grind rail out and a launch pad home.
const ANNEX = {
  park:       { c: [62, 0, 4] },
  close:      { c: [0, 0, 62] },
  lagoon:     { c: [98, 0, 0] },
  reactor:    { c: [80, 0, 0] },
  pinball:    { c: [90, 0, 0] },
  mall:       { c: [0, 0, 190] },
  shipyard:   { c: [205, 0, 0] },
  overpass:   { c: [208, 0, 0] },
  glasshouse: { c: [178, 0, 0] },
  volcano:    { c: [160, 6, 122] },
};
function buildAnnex(scene, spawn, { c }) {
  const V = (a, b, cc) => new THREE.Vector3(a, b, cc), [cx, cy, cz] = c, S = 64;
  slab(scene, V(cx, cy - 0.5, cz), V(S, 1, S), 0x4a4d55);
  for (const s of [-1, 1]) { slab(scene, V(cx + s * 9, cy + 0.02, cz), V(0.4, 0.05, S - 4), 0xf2f2f2); }   // road paint
  const toward = V(spawn.x - cx, 0, spawn.z - cz).normalize(), side = V(-toward.z, 0, toward.x);
  const at = (f, s) => V(cx + toward.x * f + side.x * s, cy, cz + toward.z * f + side.z * s);
  const b1 = at(-14, 0), b2 = at(10, 20), b3 = at(10, -20);
  bank(scene, b1.x, b1.z, 22, 18, 2, { y0: cy });
  building(scene, b2.x, b2.z, 14, 14, 3, 0x6a8fb5, { y0: cy, trim: 0xe0e6ee });
  building(scene, b3.x, b3.z, 14, 14, 4, 0xb56a6a, { y0: cy, trim: 0xf0e0d0 });
  // rail out from beside spawn to the annex's front edge, and a pad back home
  const start = spawn.clone().addScaledVector(side, -5).setY(spawn.y + 1.2);
  const end = at(S / 2 - 6, 0).setY(cy + 1.2), mid = start.clone().lerp(end, 0.5);
  mid.y = Math.max(start.y, end.y) + 10 + start.distanceTo(end) * 0.08;
  makeRail(scene, [start, mid, end], 0xffd21f, { posts: false });
  const home = at(S / 2 - 10, 6);
  launchPad(scene, home, spawn.clone().addScaledVector(side, 4), 10);
  sign(scene, '→ BANK', start.clone().setY(start.y + 2.4), '#ffd21f', 1);
}

// ------------------------------------------------------------ DOWNTOWN DASH
// A 360 m city you can go INSIDE: twelve enterable buildings (2-6 floors) on a street grid, rooftop grind rails
// linking the skyline, dash rings over the main avenue, a sunken boost tunnel under the middle of town, and a
// plaza park with a loop. Fights move from street to office floor to rooftop and back down through a window.
function buildDowntown(scene) {
  const V = (a, b, c) => new THREE.Vector3(a, b, c), R = rng(808);
  const ASPH = 0x3a3c4c, WALK = 0xb9b4a8;
  slab(scene, V(0, -1, 0), V(360, 2, 360), ASPH);
  // sidewalks / blocks
  const blocks = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const cx = i * 110, cz = j * 110;
    const pave = mesh(GEO.box, WALK, { parent: scene, outline: false }); pave.scale.set(84, 0.06, 84); pave.position.set(cx, 0.03, cz);
    blocks.push([cx, cz]);
  }
  // lane dashes on the avenues
  for (let k = -170; k <= 170; k += 12) for (const a of [-55, 55]) {
    const d1 = mesh(GEO.box, 0xffe14d, { parent: scene, outline: false, emissive: 0.3 }); d1.scale.set(5, 0.07, 0.3); d1.position.set(k, 0.05, a);
    const d2 = mesh(GEO.box, 0xffe14d, { parent: scene, outline: false, emissive: 0.3 }); d2.scale.set(0.3, 0.07, 5); d2.position.set(a, 0.05, k);
  }
  // buildings: two per outer block, the middle block is the plaza
  const palette = [0xc96f4a, 0x5b7fb8, 0xd9b45a, 0x7a5fae, 0x4fa38a, 0xb85b7a];
  const towers = [];
  blocks.forEach(([cx, cz], bi) => {
    if (cx === 0 && cz === 0) return;
    for (const s of [-1, 1]) {
      const w = 20 + Math.floor(R() * 10), d = 18 + Math.floor(R() * 10), floors = 2 + Math.floor(R() * 5);
      const bx = cx + s * 20, bz = cz + (R() - 0.5) * 20;
      const isBank = s < 0 && (bi === 1 || bi === 7);   // two banks: north and south avenues
      towers.push(isBank ? bank(scene, bx, bz, w, d, Math.min(floors, 3)) : building(scene, bx, bz, w, d, floors, palette[(bi + (s > 0 ? 3 : 0)) % palette.length]));
    }
  });
  // rooftop rails: each tower to its nearest taller neighbour (rails start at the lower roof)
  towers.forEach((t, i) => {
    let best = null, bd = Infinity;
    towers.forEach((u, j) => { if (j === i) return; const dd = Math.hypot(u.x - t.x, u.z - t.z); if (dd < bd && dd < 120) { bd = dd; best = u; } });
    if (!best || i % 2) return;
    const a = t.roof.clone().setY(t.top + 1.4), b = best.roof.clone().setY(best.top + 1.4), mid = a.clone().lerp(b, 0.5); mid.y = Math.max(a.y, b.y) + 4;
    makeRail(scene, [a, mid, b], palette[i % palette.length], { posts: false });
  });
  // street-level launch pads up to a few roofs (no stairs needed if you're in a hurry)
  towers.forEach((t, i) => { if (i % 3 === 0) launchPad(scene, V(t.x, 0, t.z + t.d / 2 + 6), t.roof.clone(), 5); });
  // the plaza: grass, fountain trampoline, loop, benches for cover
  const grass = mesh(GEO.box, 0x5fc35a, { parent: scene, outline: false }); grass.scale.set(80, 0.08, 80); grass.position.y = 0.05;
  column(scene, 0, 0, 4, 0, 1.2, 0xd8d0c0, { geo: GEO.cyl, cap: 0x48c8f0, wallrun: false });
  makeTrampoline(scene, scene, V(0, 1.2, 0), 0x48c8f0, { launchSpeed: 28 });
  makeLoop(scene, V(0, 0.1, -26), 6.4, V(1, 0, 0), 0xffd84d, { width: 5.4, minSpeed: 20 });
  boostPad(scene, V(-24, 0.08, -26), V(1, 0, 0), { speed: 33, w: 4, l: 7 });
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; slab(scene, V(Math.cos(a) * 16, 0.5, Math.sin(a) * 16), V(4, 1, 1.2), 0x8a6a4a); }
  // boost pads at every avenue intersection, dash rings over the main avenue
  for (const a of [-55, 55]) for (const b of [-165, -55, 55, 165]) {
    boostPad(scene, V(b, 0.08, a), V(1, 0, 0), { speed: 32, w: 4, l: 7 });
    boostPad(scene, V(a, 0.08, b), V(0, 0, 1), { speed: 32, w: 4, l: 7 });
  }
  for (const x of [-120, -40, 40, 120]) dashRing(scene, V(x, 6, 55), V(1, 0.15, 0), 34);
  // sunken boost tunnel under the middle of town (x = 0 avenue is cut into a trench with a roof)
  slab(scene, V(0, 5.5, 0), V(14, 1, 40), 0x4a4c5c);                         // tunnel roof over the plaza crossing
  for (const s of [-1, 1]) wallrunWall(scene, V(s * 7 - 0.5, 0, -20), V(s * 7 + 0.5, 5, 20), 0x6a6c7c);
  for (const z of [-14, 0, 14]) boostPad(scene, V(0, 0.08, z), V(0, 0, 1), { speed: 36, w: 5, l: 6 });
  speedGate(scene, V(0, 2.8, 26), V(0, 0, 1), 2.8);
  // street props
  for (let i = 0; i < 10; i++) makeBody(scene, 'crate', V(-60 + i * 13, 0.4, 72 + (i % 2) * 6), 0.8, C.crate, { mass: 6 });
  for (let i = 0; i < 8; i++) { const lx = -150 + i * 43; column(scene, lx, 60, 0.25, 0, 7, 0x2a2a30, { geo: GEO.cyl, wallrun: false, cap: 0xfff2a8, emissive: 0.2 }); }
  sign(scene, 'DOWNTOWN DASH · GO INSIDE', V(0, 12, 30), '#ffffff', 1.3);
  seaAndClouds(scene, 1400, 260, { sea: 0x2a6fa0, cloud: 0xffffff, seaY: -30 });
}
