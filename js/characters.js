// Playable characters: same core moveset, different bodies, stats and one special each.
// Picked on the selection screen (the lobby). Stats:
//   jumps      total jumps before landing (1..6)        speed   run/air speed multiplier
//   grav       gravity multiplier (lower = floatier)    weight  knockback resistance
//   punch      punch damage multiplier                  boost   boost (fast dash) top speed, m/s
//   boostRegen boost meter refill per second            dash    dash speed multiplier
//   airDashes  dashes per airtime
//   special    'allround'   ACE:   +1 air dash, Overdrive fills 30% faster
//              'afterimage' ZIP:   boosting bulldozes props and shoves enemies it passes
//              'stomp'      BRICK: slide button in the air = GROUND POUND shockwave
//              'float'      PUFF:  hold jump while falling = drift down like a cloud
//              'hover'      NOVA:  hold jump while falling = jetpack hover (burns boost meter)
//              'wallmaster' KAI:   wall-runs never run out, unlimited wall jumps
import * as THREE from '../vendor/three.module.min.js?v=12150410';
import { GEO, mesh } from './gfx.js?v=12150410';

export const CHARS = [
  { id: 'ace', name: 'ACE', role: 'ALL-ROUNDER', blurb: 'Good at everything. Extra air dash, Overdrive fills faster.',
    jumps: 2, speed: 1.0, grav: 1.0, weight: 1.0, punch: 1.0, boost: 30, boostRegen: 20, dash: 1.0, airDashes: 3, special: 'allround',
    colors: { body: 0x2f9bff, accent: 0xffd91a, shoe: 0xf2404d, glove: 0xffffff, extra: 0x9ff3ff }, style: 'hero' },
  { id: 'zip', name: 'ZIP', role: 'SPEEDSTER', blurb: 'Fastest thing alive. 40 m/s boost that bulldozes stuff.',
    jumps: 3, speed: 1.3, grav: 1.05, weight: 0.8, punch: 0.8, boost: 40, boostRegen: 28, dash: 1.25, airDashes: 2, special: 'afterimage',
    colors: { body: 0xffe033, accent: 0x1d1d26, shoe: 0x33ff88, glove: 0x1d1d26, extra: 0xff3355 }, style: 'speed' },
  { id: 'brick', name: 'BRICK', role: 'HEAVYWEIGHT', blurb: 'Giant fists, 1 jump, barely launchable. Air-slide = GROUND POUND.',
    jumps: 1, speed: 0.85, grav: 1.15, weight: 1.6, punch: 1.6, boost: 26, boostRegen: 16, dash: 0.9, airDashes: 1, special: 'stomp',
    colors: { body: 0xe8452e, accent: 0x5a3a2a, shoe: 0x2a2a2a, glove: 0xff9b2e, extra: 0xffd16b }, style: 'brick' },
  { id: 'puff', name: 'PUFF', role: 'FLOATER', blurb: '6 jumps, featherweight. Hold jump while falling to drift.',
    jumps: 6, speed: 0.95, grav: 0.6, weight: 0.7, punch: 0.9, boost: 28, boostRegen: 22, dash: 1.0, airDashes: 2, special: 'float',
    colors: { body: 0xff8ad8, accent: 0xffffff, shoe: 0xa45bff, glove: 0xffffff, extra: 0xffffff }, style: 'puff' },
  { id: 'nova', name: 'NOVA', role: 'JETPACK BOT', blurb: 'Hold jump while falling to HOVER on the jetpack (burns boost).',
    jumps: 2, speed: 1.05, grav: 1.0, weight: 1.15, punch: 1.1, boost: 34, boostRegen: 24, dash: 1.05, airDashes: 2, special: 'hover',
    colors: { body: 0x8a5cff, accent: 0x2ee6c8, shoe: 0x3a3a4a, glove: 0x2ee6c8, extra: 0xff8a1a }, style: 'robot' },
  { id: 'kai', name: 'KAI', role: 'NINJA', blurb: 'Wall-runs never end, unlimited wall jumps, 3 jumps.',
    jumps: 3, speed: 1.15, grav: 1.0, weight: 0.9, punch: 1.05, boost: 32, boostRegen: 22, dash: 1.15, airDashes: 2, special: 'wallmaster',
    colors: { body: 0x23202e, accent: 0x3b3650, shoe: 0x111111, glove: 0x23202e, extra: 0xff2e3b }, style: 'ninja' },
];

// ---------------------------------------------------------------- full-body figure (selection screen)
export function buildFigure(c) {
  const k = c.colors, g = new THREE.Group();
  const add = (geo, color, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0, emissive = 0) => {
    const m = mesh(geo, color, { parent: g, emissive }); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m;
  };
  const legs = (len, thick, gap, color, shoe, shoeSize = 1) => {
    for (const s of [-1, 1]) {
      add(GEO.limb, color, thick, len, thick, s * gap, len / 2 + 0.08, 0);
      add(GEO.box, shoe, 0.13 * shoeSize, 0.09 * shoeSize, 0.24 * shoeSize, s * gap, 0.045 * shoeSize, -0.04);
    }
  };
  const arms = (y, span, len, thick, color, glove, gloveSize, angle = 0.25) => {
    for (const s of [-1, 1]) {
      add(GEO.limb, color, thick, len, thick, s * (span + Math.sin(angle) * len / 2), y - Math.cos(angle) * len / 2, 0, 0, 0, s * angle);
      add(GEO.sphere, glove, gloveSize, gloveSize, gloveSize, s * (span + Math.sin(angle) * len), y - Math.cos(angle) * len, 0);
    }
  };
  switch (c.style) {
    case 'hero': // capsule body, round helmet with glowing visor, chest emblem, antenna
      legs(0.42, 0.1, 0.1, k.accent, k.shoe);
      add(GEO.capsule, k.body, 0.34, 0.32, 0.3, 0, 0.82, 0);
      add(GEO.sphere, k.body, 0.34, 0.34, 0.34, 0, 1.32, 0);
      add(GEO.box, k.extra, 0.26, 0.09, 0.06, 0, 1.33, -0.16, 0, 0, 0, 0.9);
      add(GEO.box, k.accent, 0.1, 0.1, 0.03, 0, 0.92, -0.16, 0, 0, Math.PI / 4, 0.4);
      add(GEO.limb, k.accent, 0.03, 0.14, 0.03, 0.1, 1.53, 0, 0, 0, -0.3);
      arms(1.02, 0.2, 0.42, 0.08, k.body, k.glove, 0.15);
      break;
    case 'speed': // lean, stretched aero helmet with lightning fin, goggles, long scarf, bolt stripes
      legs(0.5, 0.075, 0.08, k.accent, k.shoe, 1.1);
      add(GEO.capsule, k.body, 0.24, 0.34, 0.22, 0, 0.88, 0, 0.18);
      add(GEO.sphere, k.body, 0.28, 0.26, 0.38, 0, 1.36, 0.05, 0.2);
      add(GEO.box, k.extra, 0.04, 0.22, 0.2, 0, 1.5, 0.12, 0.5);
      add(GEO.box, k.accent, 0.3, 0.07, 0.05, 0, 1.38, -0.15, 0, 0, 0, 0.2);
      add(GEO.box, k.extra, 0.26, 0.06, 0.06, 0, 1.12, 0);
      add(GEO.box, k.extra, 0.06, 0.05, 0.55, 0.05, 1.1, 0.32, -0.25, 0.1);
      for (const s of [-1, 1]) add(GEO.box, k.extra, 0.03, 0.18, 0.04, s * 0.13, 0.95, -0.12, 0, 0, s * 0.5, 0.6);
      arms(1.05, 0.15, 0.44, 0.06, k.body, k.glove, 0.12, 0.45);
      break;
    case 'brick': // cube body, square head, shoulder pads, huge square fists
      legs(0.3, 0.16, 0.16, k.accent, k.shoe, 1.3);
      add(GEO.box, k.body, 0.72, 0.62, 0.5, 0, 0.72, 0);
      add(GEO.box, k.body, 0.38, 0.32, 0.36, 0, 1.2, 0);
      add(GEO.box, k.extra, 0.4, 0.08, 0.06, 0, 1.24, -0.19, 0, 0, 0, 0.5);
      for (const s of [-1, 1]) add(GEO.box, k.accent, 0.28, 0.14, 0.4, s * 0.42, 1.05, 0);
      for (const s of [-1, 1]) {
        add(GEO.limb, k.body, 0.15, 0.36, 0.15, s * 0.5, 0.8, 0);
        add(GEO.box, k.glove, 0.32, 0.32, 0.32, s * 0.52, 0.52, -0.02);
      }
      break;
    case 'puff': // puffball body, stubby limbs, wings, cloud tuft, rosy cheeks
      legs(0.16, 0.07, 0.12, k.body, k.shoe, 0.9);
      add(GEO.sphere, k.body, 0.82, 0.78, 0.78, 0, 0.62, 0);
      for (const s of [-1, 1]) add(GEO.sphere, 0xff5fa8, 0.12, 0.08, 0.04, s * 0.2, 0.62, -0.38);
      for (const s of [-1, 1]) add(GEO.sphere, 0x1d1d26, 0.07, 0.12, 0.05, s * 0.12, 0.74, -0.37);
      for (const s of [-1, 1]) add(GEO.sphere, k.extra, 0.36, 0.08, 0.22, s * 0.44, 0.82, 0.18, 0.3, 0, s * 0.6);
      for (let i = 0; i < 3; i++) add(GEO.sphere, k.extra, 0.18, 0.15, 0.18, -0.09 + i * 0.09, 1.05 + (i === 1 ? 0.05 : 0), 0);
      arms(0.66, 0.36, 0.14, 0.05, k.body, k.glove, 0.12, 0.9);
      break;
    case 'robot': // boxy torso, CRT head with face screen, jetpack + flames, antenna ball
      legs(0.42, 0.1, 0.11, k.shoe, k.shoe);
      add(GEO.box, k.body, 0.46, 0.5, 0.32, 0, 0.84, 0);
      add(GEO.box, k.accent, 0.3, 0.12, 0.04, 0, 0.92, -0.17, 0, 0, 0, 0.6);
      add(GEO.box, 0x3a3a4a, 0.36, 0.3, 0.32, 0, 1.3, 0);
      add(GEO.box, k.accent, 0.28, 0.18, 0.03, 0, 1.3, -0.17, 0, 0, 0, 0.9);
      add(GEO.limb, 0x9999aa, 0.02, 0.16, 0.02, 0, 1.52, 0);
      add(GEO.sphere, k.extra, 0.07, 0.07, 0.07, 0, 1.61, 0, 0, 0, 0, 0.8);
      for (const s of [-1, 1]) {
        add(GEO.cyl, 0x9999aa, 0.14, 0.42, 0.14, s * 0.12, 0.9, 0.25);
        add(GEO.cyl, k.extra, 0.1, 0.18, 0.1, s * 0.12, 0.62, 0.25, 0, 0, 0, 1);
      }
      arms(1.04, 0.25, 0.42, 0.08, 0x9999aa, k.glove, 0.15, 0.2);
      break;
    case 'ninja': // dark suit, hood, red headband with tails, eye slit, belt, katana
      legs(0.46, 0.085, 0.09, k.accent, k.shoe);
      add(GEO.capsule, k.body, 0.28, 0.32, 0.25, 0, 0.86, 0);
      add(GEO.sphere, k.body, 0.3, 0.32, 0.3, 0, 1.33, 0);
      add(GEO.box, 0xf2d0a9, 0.2, 0.06, 0.04, 0, 1.36, -0.14);
      add(GEO.box, k.extra, 0.32, 0.06, 0.32, 0, 1.43, 0);
      add(GEO.box, k.extra, 0.04, 0.04, 0.4, 0.06, 1.42, 0.32, -0.3, 0.2);
      add(GEO.box, k.extra, 0.04, 0.04, 0.34, -0.04, 1.38, 0.3, -0.5, -0.2);
      add(GEO.box, k.extra, 0.3, 0.06, 0.22, 0, 0.72, 0);
      add(GEO.box, 0xbfc4d6, 0.03, 0.75, 0.05, 0.08, 0.98, 0.2, 0.2, 0, 0.6);
      arms(1.05, 0.18, 0.44, 0.07, k.body, k.glove, 0.12, 0.3);
      break;
  }
  return g;
}

// ---------------------------------------------------------------- first-person body style (what YOU see)
export const BODY_STYLE = {
  hero:  { torso: 'capsule', tScale: [0.34, 0.3, 0.32], glove: 'sphere', gloveSize: 0.13, armThick: 0.05, legThick: 0.07 },
  speed: { torso: 'capsule', tScale: [0.26, 0.32, 0.24], glove: 'sphere', gloveSize: 0.105, armThick: 0.038, legThick: 0.05 },
  brick: { torso: 'box', tScale: [0.62, 0.55, 0.46], glove: 'box', gloveSize: 0.24, armThick: 0.09, legThick: 0.11 },
  puff:  { torso: 'ball', tScale: [0.66, 0.6, 0.62], glove: 'sphere', gloveSize: 0.11, armThick: 0.035, legThick: 0.05 },
  robot: { torso: 'box', tScale: [0.44, 0.48, 0.32], glove: 'sphere', gloveSize: 0.14, armThick: 0.055, legThick: 0.07 },
  ninja: { torso: 'capsule', tScale: [0.28, 0.3, 0.26], glove: 'sphere', gloveSize: 0.11, armThick: 0.045, legThick: 0.06 },
};

/** Extras glued to your torso in first person (you see them when you look down). */
export function buildTorsoExtras(c) {
  const k = c.colors, g = new THREE.Group();
  const add = (geo, color, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0, em = 0) => { const m = mesh(geo, color, { parent: g, emissive: em }); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };
  if (c.style === 'hero') add(GEO.box, k.accent, 0.1, 0.1, 0.03, 0, 0.12, -0.17, 0, 0, Math.PI / 4, 0.4);
  if (c.style === 'speed') { add(GEO.box, k.extra, 0.26, 0.06, 0.26, 0, 0.3, 0); add(GEO.box, k.extra, 0.06, 0.05, 0.6, 0.05, 0.28, 0.4, -0.2, 0.1); }
  if (c.style === 'brick') for (const s of [-1, 1]) add(GEO.box, k.accent, 0.26, 0.13, 0.38, s * 0.38, 0.28, 0);
  if (c.style === 'puff') for (const s of [-1, 1]) add(GEO.sphere, k.extra, 0.34, 0.08, 0.2, s * 0.4, 0.15, 0.2, 0.3, 0, s * 0.6);
  if (c.style === 'robot') {
    for (const s of [-1, 1]) { add(GEO.cyl, 0x9999aa, 0.14, 0.42, 0.14, s * 0.12, 0.02, 0.24); add(GEO.cyl, k.extra, 0.1, 0.18, 0.1, s * 0.12, -0.26, 0.24, 0, 0, 0, 1); }
    add(GEO.box, k.accent, 0.28, 0.1, 0.04, 0, 0.08, -0.17, 0, 0, 0, 0.6);
  }
  if (c.style === 'ninja') { add(GEO.box, k.extra, 0.3, 0.06, 0.22, 0, -0.12, 0); add(GEO.box, 0xbfc4d6, 0.03, 0.75, 0.05, 0.08, 0.12, 0.2, 0.2, 0, 0.6); }
  return g;
}

export function statLines(c) {
  const bar = (v, max) => '#'.repeat(Math.max(1, Math.round((v / max) * 6))).padEnd(6, '-');
  return [
    `JUMPS  ${c.jumps}`,
    `SPEED  ${bar(c.speed, 1.3)}`,
    `WEIGHT ${bar(c.weight, 1.6)}`,
    `POWER  ${bar(c.punch, 1.6)}`,
    `BOOST  ${c.boost} m/s`,
  ];
}
