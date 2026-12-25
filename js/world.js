// Arena "Sky Lab" + world objects: trampolines, movers, wall-run surfaces, homing targets, physics props.
import * as THREE from '../vendor/three.module.min.js?v=12252342';
import * as P from './physics.js?v=12252342';
import { GEO, mesh, toon, water, pretty } from './gfx.js?v=12252342';
import { impact } from './fx.js?v=12252342';
import { play } from './sfx.js?v=12252342';

export const GRAVITY = 22, FALL_MUL = 1.25, KILL_Y = -30;
// Per-map environment, set by loadMap BEFORE the map is built (launch pads solve their arcs with it).
//   grav  gravity multiplier for everyone (ZERO-G JUNKYARD = 0.35)     killY  fall below this = ring out
//   slick/bouncy/turbo/recoilMul/speedMul  toggled by random match EVENTS (events.js)
export const ENV = { grav: 1, baseGrav: 1, killY: KILL_Y, slick: false, bouncy: false, turbo: false, recoilMul: 1, speedMul: 1 };
export const LIGHTS = { hemi: null, sun: null };
export const homingTargets = [];   // { kind, point(out), range, bounceUp, arriveRadius, ref, owner }
export const bodies = [];          // physics props
export const movers = [];
export const trampolines = [];
export const rails = [];           // grind rails: { pts, cum, len, min, max }
export const loops = [];            // high-speed vertical loop routes
export const gates = [];
export const ringVaults = [];   // BANK vaults: { pos, n } — rings.js stacks rings there and restocks them
export const pads = [];             // boost pads: { pos, dir } (ring trails follow them)           // speed gates: { pos, n, r, ring, readyAt }
export const PLAYER_SPAWN = new THREE.Vector3(0, 0.1, 8);
export const DUMMY_SPAWN = new THREE.Vector3(0, 0.1, -5);

const C = {
  grass: 0x8ddc6c, rock: 0x7a5c4f, plat: 0x66bfff, tramp: 0xff4da6, trampDir: 0xff8c1a,
  wall: 0x9966ff, stripe: 0xffffff, stone: 0xa69bb3, bumper: 0x4dff73, crate: 0xffb340, ball: 0x3399ff, sea: 0x3380e6,
};

// ------------------------------------------------------------ trampolines
export function trampolineLaunch(t, vIn, jumpHeld, out = new THREE.Vector3()) {
  const n = t.normal;
  const surf = t.mover ? t.mover.vel : _zero;
  const rel = _a.copy(vIn).sub(surf);
  const dn = rel.dot(n);
  const into = Math.max(0, -dn);
  const tangent = _b.copy(rel).addScaledVector(n, -dn);
  const outSpeed = Math.min(Math.max(t.launchSpeed, into * 1.0) * (jumpHeld ? 1.35 : 1.05), 60);
  const momentum = _c.copy(tangent).multiplyScalar(1.15).addScaledVector(n, outSpeed);
  if (t.dir) {
    const mag = Math.max(outSpeed, momentum.length());
    momentum.normalize().lerp(t.dir, t.blend).normalize().multiplyScalar(mag);
  }
  t.lastLaunch = performance.now();
  t.squash = 0;
  return out.copy(momentum).add(surf);
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _zero = new THREE.Vector3();

export function makeTrampoline(scene, parent, pos, color, opts = {}) {
  const vis = mesh(GEO.cyl, color, { parent });
  vis.scale.set(2.4, 0.3, 2.4); vis.position.copy(pos).add(new THREE.Vector3(0, 0.15, 0));
  const rim = mesh(GEO.ring, 0xffffff, { parent, outline: false });
  rim.rotation.x = Math.PI / 2; rim.scale.setScalar(2.4); rim.position.copy(pos).add(new THREE.Vector3(0, 0.31, 0));
  const worldPos = pos.clone(); if (parent !== scene) worldPos.add(parent.position);
  const col = P.addCyl(worldPos.x, worldPos.z, 1.2, worldPos.y, worldPos.y + 0.3);
  const t = { col, vis, rim, normal: new THREE.Vector3(0, 1, 0), launchSpeed: opts.launchSpeed || 18, dir: opts.dir || null,
    blend: opts.blend || 0, mover: opts.mover || null, lastLaunch: 0, squash: 1, baseScaleY: 0.3 };
  col.tags.trampoline = t;
  trampolines.push(t);
  homingTargets.push({ kind: 'trampoline', ref: t, range: 30, bounceUp: 13, arriveRadius: 1.0,
    point: (o) => P.colliderCenter(col, o).setY(col.y1 + 0.4) });
  return t;
}

/** Velocity that hits `to` with apex at apexY given the asymmetric gravity used by the player. */
export function ballistic(from, to, apexY) {
  const G = GRAVITY * ENV.grav;
  const up = Math.max(0.1, apexY - from.y), vy = Math.sqrt(2 * G * up);
  const tUp = vy / G, tDown = Math.sqrt((2 * Math.max(0.1, apexY - to.y)) / (G * FALL_MUL));
  const flat = new THREE.Vector3(to.x - from.x, 0, to.z - from.z).divideScalar(tUp + tDown);
  return flat.setY(vy);
}

// ------------------------------------------------------------ bodies (props)
export function makeBody(scene, kind, pos, size, color, opts = {}) {
  const sz = typeof size === 'number' ? new THREE.Vector3(size, size, size) : size;
  let m;
  if (kind === 'sword') {
    m = new THREE.Group(); scene.add(m);
    const blade = mesh(GEO.box, color, { parent: m, emissive: 0.35 });
    blade.scale.set(0.12, 0.075, 1.18); blade.position.z = -0.38;
    const guard = mesh(GEO.box, 0xffd86b, { parent: m, emissive: 0.2 });
    guard.scale.set(0.38, 0.1, 0.13); guard.position.z = 0.25;
    const grip = mesh(GEO.cyl, 0x503b38, { parent: m });
    grip.scale.set(0.09, 0.09, 0.42); grip.rotation.x = Math.PI / 2; grip.position.z = 0.5;
    const pommel = mesh(GEO.sphere, 0xffd86b, { parent: m, outline: false });
    pommel.scale.setScalar(0.11); pommel.position.z = 0.72;
  } else {
    const geo = kind === 'ball' ? GEO.sphere : kind === 'debris' ? GEO.hex : GEO.box;
    m = mesh(geo, color, { parent: scene });
    m.scale.copy(sz);
  }
  m.position.copy(pos);
  if (opts.rot) m.rotation.set(opts.rot.x, opts.rot.y, opts.rot.z);
  const half = sz.clone().multiplyScalar(0.5);
  const col = kind === 'ball' ? P.addSphere(pos, sz.x / 2) : P.addBox(pos.clone().sub(half), pos.clone().add(half));
  const b = {
    kind, debris: kind === 'debris' || !!opts.debris, mesh: m, col, half, pos: pos.clone(), vel: new THREE.Vector3(), spin: new THREE.Vector3(),
    radius: kind === 'sword' ? 0.24 : Math.min(sz.x, sz.y, sz.z) * 0.5, mass: opts.mass || 5, floating: !!opts.floating, home: pos.clone(),
    bounce: opts.bounce ?? 0.2, anchor: !!opts.anchor, pullable: opts.pullable ?? true,
    heldBy: null, target: null, targetQuat: null, lastRelease: -99, thrownTime: -99, throwerTeam: -1, seed: Math.random() * 10,
  };
  col.tags.body = b;
  bodies.push(b);
  if (opts.homing) homingTargets.push({ kind: 'anchor', ref: b, range: 30, bounceUp: 12, arriveRadius: b.radius + 0.5,
    point: (o) => o.copy(b.pos).setY(b.pos.y + half.y + 0.3) });
  return b;
}

/** A Sonic-style momentum loop with a ground-level approach and a separate ground-level exit. */
export function makeLoop(scene, start, radius, direction, color = 0x48f0d4, { width = 4.8, minSpeed = 18 } = {}) {
  const forward = direction.clone().setY(0).normalize();
  const lateral = new THREE.Vector3(-forward.z, 0, forward.x);
  const point = (x, y) => start.clone().addScaledVector(forward, x).add(new THREE.Vector3(0, y, 0));
  const path = [point(-1.75 * radius, 0), point(-1.15 * radius, 0), point(-0.55 * radius, 0)];
  // Travel across the low entry, follow one complete circular lap, then leave along a
  // distinct low exit. The floor line naturally reads as the open mouth of the loop.
  const loopSegments = 64;
  for (let i = 0; i <= loopSegments; i++) {
    const a = i / loopSegments * Math.PI * 2;
    path.push(point(radius * Math.sin(a), radius * (1 - Math.cos(a))));
  }
  path.push(point(0.55 * radius, 0), point(1.15 * radius, 0), point(1.75 * radius, 0));
  const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal', 0.22);
  curve.arcLengthDivisions = 512; curve.updateArcLengths();
  const segments = 192, samples = curve.getSpacedPoints(segments), positions = [], indices = [];
  for (let i = 0; i <= segments; i++) {
    for (const side of [-width / 2, width / 2]) {
      const p = samples[i].clone().addScaledVector(lateral, side);
      positions.push(p.x, p.y, p.z);
    }
    if (i < segments) { const v = i * 2; indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); surface.setIndex(indices); surface.computeVertexNormals();
  mesh(surface, 0x343246, { parent: scene, outline: false });
  for (const side of [-width / 2, width / 2]) {
    const railPoints = samples.map((p) => p.clone().addScaledVector(lateral, side));
    const rail = new THREE.CatmullRomCurve3(railPoints, false, 'centripetal');
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(rail, segments, 0.12, 7, false), new THREE.MeshBasicMaterial({ color, toneMapped: false })));
  }
  const loop = { start: path[0].clone(), entry: path[0].clone(), exit: path[path.length - 1].clone(), curve, length: curve.getLength(), radius, forward, lateral, width, minSpeed, color };
  loops.push(loop);
  return loop;
}

const _d = new THREE.Vector3();
export function updateBodies(dt, now, damageables) {
  for (const b of bodies) {
    if (b.heldBy && b.target) {
      b.vel.copy(b.target).sub(b.pos).divideScalar(Math.max(dt, 0.005)).clampLength(0, 30);
      if (b.targetQuat) b.mesh.quaternion.slerp(b.targetQuat, 0.6);
    } else {
      if (b.floating) {
        if (now - b.lastRelease > 4) {
          _d.copy(b.home).setY(b.home.y + Math.sin(now * 1.2 + b.seed) * 0.15).sub(b.pos);
          b.vel.addScaledVector(_d, 0.4 * dt);
        }
        b.vel.multiplyScalar(Math.max(0, 1 - 1.2 * dt));
      } else {
        b.vel.y -= GRAVITY * ENV.grav * dt;
        b.vel.multiplyScalar(Math.max(0, 1 - 0.1 * dt));
      }
      b.mesh.rotation.x += b.spin.x * dt; b.mesh.rotation.y += b.spin.y * dt; b.mesh.rotation.z += b.spin.z * dt;
      b.spin.multiplyScalar(Math.max(0, 1 - 1.5 * dt));
    }
    const prev = _d.copy(b.pos);
    b.pos.addScaledVector(b.vel, dt);
    // collide (sphere approximation) with everything except itself
    let landedTramp = null;
    P.resolveSphere(b.pos, b.radius, (c) => c !== b.col && !c.tags.projectile, (c, n, depth) => {
      if (c.tags.trampoline) { landedTramp = c.tags.trampoline; return; }
      const vn = b.vel.dot(n);
      if (vn < 0) {
        b.vel.addScaledVector(n, -vn * (1 + b.bounce));
        if (n.y > 0.6) b.vel.x *= 0.96, b.vel.z *= 0.96; // ground friction
        if (now - b.thrownTime < 2 && -vn > 6) bodyImpact(b, n);
      }
      if (c.tags.body && !c.tags.body.heldBy && !c.tags.body.anchor) c.tags.body.vel.addScaledVector(n, -Math.min(-vn, 6) * 0.5);
    });
    if (landedTramp && b.vel.y <= 0.5) { trampolineLaunch(landedTramp, b.vel, false, b.vel); play('boing', b.pos, 0.5); }
    // thrown props hit fighters
    if (now - b.thrownTime < 2 && b.vel.length() > 6) {
      for (const d of damageables) {
        if (d.team === b.throwerTeam) continue;
        if (P.capsulePointDist(d.feet(), d.radius, d.height, b.pos) < b.radius) {
          const spd = b.vel.length();
          d.hit({ damage: b.debris ? Math.min(20, 8 + spd * 0.52) : 6 * spd / 10, base: b.debris ? 5 : 4, growth: b.debris ? 8 : 7, dir: b.vel.clone().normalize(), point: b.pos.clone() });
          b.vel.multiplyScalar(-0.3); b.thrownTime = -99;
          impact(b.pos, 0xffd933, 'BONK!', 1);
          break;
        }
      }
    }
    if (b.pos.y < ENV.killY) { b.pos.copy(b.home); b.vel.set(0, 0, 0); }
    // sync collider + mesh
    _d.copy(b.pos).sub(prev);
    P.translateCollider(b.col, _d, dt);
    b.mesh.position.copy(b.pos);
  }
}
function bodyImpact(b, n) { play('punch', b.pos, 0.3); }

// ------------------------------------------------------------ build
export { C as COLORS };
export function buildLights(scene) {
  scene.background = new THREE.Color(0x73c7ff);
  LIGHTS.hemi = new THREE.HemisphereLight(0xdfefff, 0x6a6080, 1.2); scene.add(LIGHTS.hemi);
  LIGHTS.sun = new THREE.DirectionalLight(0xfff4e0, 2.2); LIGHTS.sun.position.set(-20, 40, 15); scene.add(LIGHTS.sun);
}

/** Wipe map-owned gameplay lists (colliders are cleared by physics.clearMap). */
export function resetWorldLists() {
  bodies.length = 0; movers.length = 0; trampolines.length = 0; rails.length = 0; loops.length = 0; gates.length = 0; pads.length = 0; ringVaults.length = 0;
  for (let i = homingTargets.length - 1; i >= 0; i--) if (homingTargets[i].kind !== 'projectile' && !homingTargets[i].persist) homingTargets.splice(i, 1);
}

export function bumperChain(scene, pts) {
  pts.forEach(([x, y, z]) => {
    const m = mesh(GEO.sphere, C.bumper, { parent: scene, emissive: 0.25 }); m.position.set(x, y, z);
    const col = P.addSphere(m.position, 0.5);
    homingTargets.push({ kind: 'bounce', ref: m, range: 30, bounceUp: 13, arriveRadius: 0.7, point: (o) => o.copy(m.position), col });
  });
}

export function seaAndClouds(scene, size = 800, cloudR = 70, { sea: seaColor = C.sea, cloud = 0xffffff, clouds = true, seaY = -60 } = {}) {
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(size, size), water(seaColor));
  sea.rotation.x = -Math.PI / 2; sea.position.y = seaY; scene.add(sea);
  const n = clouds ? Math.round(14 * cloudR / 70) : 0, puff = pretty(toon(cloud, 0.4).clone(), { gloss: 0 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = cloudR + (i % 3) * cloudR * 0.35;
    const cl = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const s = new THREE.Mesh(GEO.sphere, puff);
      s.scale.setScalar((8 + k * 2) * cloudR / 70); s.position.set((k * 6 - 9) * cloudR / 70, Math.sin(k) * 2, 0); cl.add(s);
    }
    cl.position.set(Math.cos(a) * r, -10 + (i % 4) * 12 * cloudR / 70, Math.sin(a) * r); cl.lookAt(0, cl.position.y, 0);
    scene.add(cl);
  }
}

export function buildPark(scene) {
  // center island
  const top = mesh(GEO.cyl, C.grass, { parent: scene }); top.scale.set(24, 0.5, 24); top.position.set(0, -0.25, 0);
  const skirt = mesh(GEO.cyl, C.rock, { parent: scene, outline: false }); skirt.scale.set(20, 4, 20); skirt.position.set(0, -2.5, 0);
  P.addCyl(0, 0, 12, -0.5, 0);

  const platform = (x, y, z, r) => {
    const m = mesh(GEO.cyl, C.plat, { parent: scene }); m.scale.set(r * 2, 0.6, r * 2); m.position.set(x, y - 0.3, z);
    P.addCyl(x, z, r, y - 0.6, y);
  };
  platform(22, 0.5, 0, 4);            // east (end of wall-run)
  platform(-22, 4, 0, 4);             // west
  const highTop = new THREE.Vector3(0, 9, -24);
  platform(highTop.x, highTop.y, highTop.z, 5); // south high

  // moving platform (north)
  {
    const m = mesh(GEO.box, C.plat, { parent: scene }); m.scale.set(7, 0.6, 7); m.position.set(0, 4.7, 22);
    const col = P.addBox(new THREE.Vector3(-3.5, 4.4, 18.5), new THREE.Vector3(3.5, 5, 25.5));
    movers.push({ obj: m, cols: [col], origin: m.position.clone(), travel: new THREE.Vector3(7, 0, 0), period: 8, t: 0, vel: col.vel });
  }

  // trampolines
  makeTrampoline(scene, scene, new THREE.Vector3(6, 0, 6), C.tramp, { launchSpeed: 18 });
  const padPos = new THREE.Vector3(-4, 0, -8);
  const v = ballistic(padPos.clone().setY(0.3), highTop.clone().setY(9.2), 14);
  makeTrampoline(scene, scene, padPos, C.trampDir, { launchSpeed: v.length(), dir: v.clone().normalize(), blend: 0.9 });

  // moving trampoline rig
  {
    const rig = new THREE.Group(); rig.position.set(13, -0.4, 12); scene.add(rig);
    const carrier = mesh(GEO.box, C.plat, { parent: rig }); carrier.scale.set(3.2, 0.4, 3.2); carrier.position.set(0, -0.2, 0);
    const ccol = P.addBox(new THREE.Vector3(11.4, -0.8, 10.4), new THREE.Vector3(14.6, -0.4, 13.6));
    const mv = { obj: rig, cols: [ccol], origin: rig.position.clone(), travel: new THREE.Vector3(0, 0, 5), period: 6, t: 0, vel: ccol.vel };
    movers.push(mv);
    const t = makeTrampoline(scene, rig, new THREE.Vector3(0, 0, 0), C.tramp, { launchSpeed: 16, mover: mv });
    mv.cols.push(t.col);
    t.col.vel = mv.vel;
  }

  // wall-run wall over the gap to the east platform; run along its +z face
  {
    const m = mesh(GEO.box, C.wall, { parent: scene }); m.scale.set(14, 8, 0.5); m.position.set(16, 2.5, -3);
    const col = P.addBox(new THREE.Vector3(9, -1.5, -3.25), new THREE.Vector3(23, 6.5, -2.75));
    col.tags.wallrun = true;
    for (let i = 0; i < 6; i++) {
      const s = mesh(GEO.box, C.stripe, { parent: scene, outline: false });
      s.scale.set(0.5, 7.2, 0.05); s.position.set(10 + i * 2.4, 2.5, -2.72);
    }
  }

  // floating rocks: small = carry / stand on; big = anchor
  for (let i = 0; i < 3; i++)
    makeBody(scene, 'rock', new THREE.Vector3(-13 - i * 2.2, 1.2 + i * 0.9, 3), new THREE.Vector3(1.1, 0.66, 1.1), C.stone,
      { mass: 8, floating: true, rot: new THREE.Vector3(0, i, 0) });
  makeBody(scene, 'rock', new THREE.Vector3(-16, 4.5, -4), new THREE.Vector3(2.2, 1.3, 2.2), C.stone,
    { mass: 400, floating: true, anchor: true, pullable: false, homing: true });

  // props
  for (let i = 0; i < 4; i++) makeBody(scene, 'crate', new THREE.Vector3(-6 + i * 1.2, 0.36, 2), 0.7, C.crate, { mass: 6 });
  for (let i = 0; i < 2; i++) makeBody(scene, 'ball', new THREE.Vector3(4 + i * 1.5, 0.31, -1), 0.6, C.ball, { mass: 2, bounce: 0.85 });

  // homing bumper chains
  const chain = (pts) => pts.forEach(([x, y, z]) => {
    const m = mesh(GEO.sphere, C.bumper, { parent: scene, emissive: 0.25 }); m.position.set(x, y, z);
    const col = P.addSphere(m.position, 0.5);
    homingTargets.push({ kind: 'bounce', ref: m, range: 30, bounceUp: 13, arriveRadius: 0.7, point: (o) => o.copy(m.position), col });
  });
  chain([[0, 5, -11], [0, 9, -16]]);
  chain([[-11, 5, 0], [-15, 8, 3]]);
  chain([[6, 11, 6], [3, 13, 15]]);
  // grind rail: from the high platform, swooping round and down to the east platform (free speed)
  makeRail(scene, [[3.5, 9.7, -21], [12, 8, -20], [20, 5, -14], [25, 3, -8], [24.6, 1.5, -4.5], [23.6, 1.2, -1.2]], 0xff3fa4);
  // and a rail ring around the island rim, a lap for practising
  { const ring = []; for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2 * 0.8 + 2.2; ring.push([Math.cos(a) * 13.5, 1.1 + Math.sin(i * 0.45) * 0.9, Math.sin(a) * 13.5]); }
    makeRail(scene, ring, 0x3ff2ff, { posts: false }); }
  boostPad(scene, new THREE.Vector3(2, 0, 4), new THREE.Vector3(1, 0, -0.6), { speed: 24 });
  // loose floating slabs: stand on them, or blast them across the arena
  floater(scene, new THREE.Vector3(-8, 6, -14), new THREE.Vector3(3, 0.5, 3), 0xffb340, { mass: 20 });
  floater(scene, new THREE.Vector3(10, 7.5, 14), new THREE.Vector3(3, 0.5, 3), 0xffb340, { mass: 20 });
  floater(scene, new THREE.Vector3(-18, 9, 12), new THREE.Vector3(4, 0.5, 4), 0xffb340, { mass: 30 });
  speedGate(scene, new THREE.Vector3(16, 4.2, -12), new THREE.Vector3(0.4, -0.3, 1));

  seaAndClouds(scene);
}

const _m = new THREE.Vector3(), _prev = new THREE.Vector3();
export function updateWorld(dt, now) {
  for (const mv of movers) {
    if (!mv.off && mv.travel.lengthSq() === 0) continue;  // still-sitting floaters cost nothing until something hits them
    mv.t += dt;
    _prev.copy(mv.obj.position);
    if (mv.off) { // knocked around by big hits: drifts, then a soft spring eases it home
      mv.offVel.addScaledVector(mv.off, -(mv.spring ?? 1.2) * dt).multiplyScalar(Math.max(0, 1 - (mv.damp ?? 0.9) * dt));
      mv.off.addScaledVector(mv.offVel, dt);
      if (mv.spin) { mv.obj.rotation.x += mv.spin.x * dt; mv.obj.rotation.z += mv.spin.z * dt; mv.spin.multiplyScalar(Math.max(0, 1 - 1.5 * dt)); mv.obj.rotation.x *= 1 - 0.8 * dt; mv.obj.rotation.z *= 1 - 0.8 * dt; }
    }
    mv.obj.position.copy(mv.origin).addScaledVector(mv.travel, Math.sin((mv.t * Math.PI * 2) / mv.period));
    if (mv.off) mv.obj.position.add(mv.off);
    _m.copy(mv.obj.position).sub(_prev);
    for (const c of mv.cols) P.translateCollider(c, _m, dt);
  }
  for (const g of gates) { g.ring.rotation.z += dt * 2; g.inner.rotation.z -= dt * 3; }
  for (const t of trampolines) {
    if (t.squash >= 1) continue;
    t.squash = Math.min(1, t.squash + dt / 0.35);
    const s = Math.sin(t.squash * Math.PI * 3) * (1 - t.squash) * 0.5;
    if (t.bed) { t.vis.position.y = t.bed + Math.min(0, -s * 0.7); continue; }
    t.vis.scale.set(2.4 * (1 + s * 0.4), 0.3 * (1 - s), 2.4 * (1 + s * 0.4));
  }
}

// ------------------------------------------------------------ GRIND RAILS
// A rail is a smooth curve through control points. Land on it (feet within ~0.85 m, coming from above) and you lock on
// and grind: gravity along the rail speeds you up downhill, the rail itself pushes you, and you keep ALL your speed.
// Jump to launch off with a bonus. No collider: rails are pure logic + a tube mesh.
const RAIL_COLORS = [0xff3fa4, 0x3ff2ff, 0xffe14d, 0x7dff5a, 0xb07dff];
export function makeRail(scene, ctrl, color = RAIL_COLORS[rails.length % RAIL_COLORS.length], { posts = true } = {}) {
  const curve = new THREE.CatmullRomCurve3(ctrl.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p))));
  const len0 = curve.getLength(), n = Math.max(4, Math.ceil(len0 / 1.2));
  const pts = curve.getSpacedPoints(n), cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const min = new THREE.Vector3(Infinity, Infinity, Infinity), max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const p of pts) { min.min(p); max.max(p); }
  min.subScalar(1.2); max.addScalar(1.2);
  const tube = mesh(new THREE.TubeGeometry(curve, n * 2, 0.13, 6, false), color, { parent: scene, emissive: 0.55 });
  tube.userData.rail = true;
  if (posts) for (let i = 0; i < pts.length; i += 12) { // skinny supports hanging down, purely visual
    const p = pts[i]; const post = mesh(GEO.box, 0x2a2140, { parent: scene, outline: false });
    post.scale.set(0.12, 1.4, 0.12); post.position.set(p.x, p.y - 0.75, p.z);
  }
  const r = { pts, cum, len: cum[cum.length - 1], min, max, color, mesh: tube };
  rails.push(r);
  return r;
}
/** Position on a rail at arc length s (clamped). */
export function railPoint(r, s, out) {
  s = Math.max(0, Math.min(r.len, s));
  let lo = 0, hi = r.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.cum[m] <= s) lo = m; else hi = m; }
  const seg = r.cum[hi] - r.cum[lo] || 1;
  return out.copy(r.pts[lo]).lerp(r.pts[hi], (s - r.cum[lo]) / seg);
}
export function railTangent(r, s, out) {
  s = Math.max(0, Math.min(r.len, s));
  let lo = 0, hi = r.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.cum[m] <= s) lo = m; else hi = m; }
  return out.copy(r.pts[hi]).sub(r.pts[lo]).normalize();
}
const _ra = new THREE.Vector3(), _rb = new THREE.Vector3(), _rc = new THREE.Vector3();
/** Nearest rail point to p within maxD: { rail, s, point, dist } or null. */
export function nearestRail(p, maxD, skip = null) {
  let best = null, bestD = maxD;
  for (const r of rails) {
    if (r === skip) continue;
    if (p.x < r.min.x || p.x > r.max.x || p.y < r.min.y || p.y > r.max.y || p.z < r.min.z || p.z > r.max.z) continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      _ra.copy(b).sub(a); const L2 = _ra.lengthSq();
      const t = L2 > 0 ? Math.max(0, Math.min(1, _rb.copy(p).sub(a).dot(_ra) / L2)) : 0;
      _rc.copy(a).addScaledVector(_ra, t);
      const d = _rc.distanceTo(p);
      if (d < bestD) { bestD = d; best = { rail: r, s: r.cum[i] + Math.sqrt(L2) * t, point: _rc.clone(), dist: d }; }
    }
  }
  return best;
}

// ------------------------------------------------------------ BOOST PADS + SPEED GATES
// Boost pad: a glowing strip on the floor. Touch it and your ground speed jumps to at least `speed` along its arrows
// (or +8 on top of whatever you already had, whichever is more). Stacks with everything.
export function boostPad(scene, pos, dir, { speed = 30, w = 3, l = 5 } = {}) {
  const d = dir.clone().setY(0).normalize();
  const g = new THREE.Group(); g.position.copy(pos); g.rotation.y = Math.atan2(d.x, d.z); scene.add(g);
  const base = mesh(GEO.box, 0x1a1030, { parent: g, outline: false }); base.scale.set(w, 0.1, l); base.position.y = 0.05;
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
    const c = mesh(GEO.box, 0x3ff2ff, { parent: g, emissive: 0.9, outline: false });
    c.scale.set(w * 0.5, 0.04, 0.35); c.position.set(s * w * 0.22, 0.12, -l * 0.3 + i * l * 0.3); c.rotation.y = s * 0.6;
  }
  // axis-aligned collider covering the (possibly rotated) strip: slightly smaller so the edges don't trip you
  const hx = Math.abs(d.z) * w * 0.5 + Math.abs(d.x) * l * 0.5, hz = Math.abs(d.x) * w * 0.5 + Math.abs(d.z) * l * 0.5;
  const col = P.addBox(new THREE.Vector3(pos.x - hx * 0.8, pos.y - 0.2, pos.z - hz * 0.8), new THREE.Vector3(pos.x + hx * 0.8, pos.y + 0.08, pos.z + hz * 0.8));
  col.tags.boostpad = { dir: d, speed };
  pads.push({ pos: pos.clone(), dir: d });
  return col;
}
// Speed gate: a floating hoop. Fly through it and your speed gets multiplied (x1.3, capped at 80 m/s).
export function speedGate(scene, pos, dir, r = 3.2) {
  const n = dir.clone().normalize();
  const ring = mesh(GEO.ring, 0x3ff2ff, { parent: scene, emissive: 0.9, outline: false });
  ring.scale.setScalar(r * 2); ring.position.copy(pos); ring.lookAt(pos.clone().add(n));
  const inner = mesh(GEO.ring, 0xff3fa4, { parent: scene, emissive: 0.9, outline: false });
  inner.scale.setScalar(r * 1.6); inner.position.copy(pos); inner.lookAt(pos.clone().add(n));
  gates.push({ pos: pos.clone(), n, r, ring, inner, readyAt: 0 });
}

// DASH RING: a gold hoop that fires you along a FIXED line at a fixed speed, no matter how you entered.
// Chain them to cross gaps; each one refills your air jumps. One-way: the arrow side is the exit.
export function dashRing(scene, pos, dir, speed = 34, r = 2.4) {
  const n = dir.clone().normalize();
  const ring = mesh(GEO.ring, 0xffd21f, { parent: scene, emissive: 1, outline: false });
  ring.scale.setScalar(r * 2); ring.position.copy(pos); ring.lookAt(pos.clone().add(n));
  const inner = mesh(GEO.ring, 0xff2a3a, { parent: scene, emissive: 0.9, outline: false });
  inner.scale.setScalar(r * 1.5); inner.position.copy(pos); inner.lookAt(pos.clone().add(n));
  const arrow = mesh(GEO.cone, 0xffd21f, { parent: scene, emissive: 0.9, outline: false });
  arrow.scale.set(0.5, 0.9, 0.5); arrow.position.copy(pos).addScaledVector(n, 0.6);
  arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
  const g = { pos: pos.clone(), n, r, ring, inner, arrow, readyAt: 0, dash: { dir: n.clone(), speed } };
  gates.push(g);
  return g;
}

// ------------------------------------------------------------ PUSHABLE STAGE PIECES
// Every moving platform (and the floaters below) can be SHOVED by a big enough hit: a charged orb, a bouncer ball that
// has ricocheted a few times, a rocket, a thrown bomb. It drifts off, wobbles, and a soft spring brings it home.
export function moverOf(col) { for (const m of movers) if (m.cols.includes(col)) return m; return null; }
export function pushMover(mv, impulse, at = null) {
  if (!mv.off) { mv.off = new THREE.Vector3(); mv.offVel = new THREE.Vector3(); mv.spin = new THREE.Vector3(); }
  const mass = mv.mass || 40;
  mv.offVel.addScaledVector(impulse, 1 / mass);
  if (mv.offVel.length() > 30) mv.offVel.setLength(30);
  mv.spin.x += (Math.random() - 0.5) * impulse.length() / mass * 0.3; mv.spin.z += (Math.random() - 0.5) * impulse.length() / mass * 0.3;
}
/** A floating platform (box) nothing holds up: pushable, comes home slowly. */
export function floater(scene, center, size, color, { mass = 30, spring = 0.5, damp = 0.6 } = {}) {
  const m = mesh(GEO.box, color, { parent: scene }); m.scale.copy(size); m.position.copy(center);
  const h = size.clone().multiplyScalar(0.5);
  const col = P.addBox(center.clone().sub(h), center.clone().add(h));
  const mv = { obj: m, cols: [col], origin: center.clone(), travel: new THREE.Vector3(), period: 1, t: 0, vel: col.vel, mass, spring, damp };
  movers.push(mv);
  return mv;
}
