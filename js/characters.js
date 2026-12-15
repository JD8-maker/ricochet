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
import * as THREE from '../vendor/three.module.min.js?v=12150532';
import { GEO, mesh } from './gfx.js?v=12150532';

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
  const add = (geo, color, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0, emissive = 0, outline = true) => {
    const m = mesh(geo, color, { parent: g, emissive, outline }); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m;
  };
  // cartoon eyes: white + pupil + shine, looking forward (-Z)
  const eyes = (y, z, gap, size, color = 0xffffff, pupil = 0x16121f, squint = 1) => {
    for (const s of [-1, 1]) {
      add(GEO.sphere, color, size, size * squint, size * 0.5, s * gap, y, z, 0, 0, 0, 0, false);
      add(GEO.sphere, pupil, size * 0.5, size * 0.6 * squint, size * 0.3, s * gap, y, z - size * 0.2, 0, 0, 0, 0, false);
      add(GEO.sphere, 0xffffff, size * 0.18, size * 0.18, size * 0.1, s * gap + size * 0.12, y + size * 0.15, z - size * 0.3, 0, 0, 0, 0.6, false);
    }
  };
  const legs = (len, thick, gap, color, shoe, shoeSize = 1, y0 = 0.08) => {
    for (const s of [-1, 1]) {
      add(GEO.limb, color, thick, len, thick, s * gap, y0 + len / 2, 0);
      add(GEO.capsule, shoe, 0.14 * shoeSize, 0.08 * shoeSize, 0.14 * shoeSize, s * gap, 0.06 * shoeSize, -0.05, Math.PI / 2);
    }
  };
  const arms = (y, span, len, thick, color, glove, gloveSize, angle = 0.25, cuff = null) => {
    for (const s of [-1, 1]) {
      const ex = s * (span + Math.sin(angle) * len), ey = y - Math.cos(angle) * len;
      add(GEO.limb, color, thick, len, thick, s * (span + Math.sin(angle) * len / 2), y - Math.cos(angle) * len / 2, 0, 0, 0, s * angle);
      if (cuff !== null) add(GEO.cyl, cuff, gloveSize * 0.9, gloveSize * 0.35, gloveSize * 0.9, ex, ey + gloveSize * 0.45, 0, 0, 0, s * angle);
      add(GEO.sphere, glove, gloveSize, gloveSize, gloveSize, ex, ey, 0);
    }
  };
  switch (c.style) {
    case 'hero': { // ACE: space-hero. Round helmet + big visor with eyes behind it, crest fin, jacket collar, belt, boots, chunky gloves
      legs(0.38, 0.11, 0.11, k.accent, k.shoe, 1.25);
      for (const s of [-1, 1]) add(GEO.sphere, k.body, 0.13, 0.11, 0.13, s * 0.11, 0.34, -0.02);          // knee pads
      add(GEO.capsule, k.body, 0.38, 0.3, 0.32, 0, 0.84, 0);
      add(GEO.box, k.accent, 0.4, 0.07, 0.34, 0, 0.62, 0);                                                    // belt
      add(GEO.box, 0xffffff, 0.09, 0.07, 0.03, 0, 0.62, -0.18, 0, 0, 0, 0.3);                                // buckle
      add(GEO.torus, k.accent, 0.34, 0.34, 0.3, 0, 1.06, 0, Math.PI / 2);                                    // collar
      add(GEO.box, k.accent, 0.11, 0.11, 0.03, 0, 0.9, -0.17, 0, 0, Math.PI / 4, 0.5);                       // chest star
      add(GEO.sphere, k.body, 0.44, 0.42, 0.42, 0, 1.38, 0);                                                 // helmet
      add(GEO.sphere, k.extra, 0.34, 0.22, 0.2, 0, 1.38, -0.14, 0, 0, 0, 0.5);                               // visor
      eyes(1.4, -0.24, 0.07, 0.07, 0xffffff, 0x16121f);
      add(GEO.box, k.accent, 0.05, 0.16, 0.32, 0, 1.6, 0.04, 0.2);                                           // crest
      add(GEO.cyl, 0xffffff, 0.08, 0.06, 0.08, -0.22, 1.38, 0, 0, 0, Math.PI / 2);                           // ear pucks
      add(GEO.cyl, 0xffffff, 0.08, 0.06, 0.08, 0.22, 1.38, 0, 0, 0, Math.PI / 2);
      for (const s of [-1, 1]) add(GEO.cyl, 0x9999aa, 0.09, 0.22, 0.09, s * 0.09, 0.92, 0.2);               // little thrusters
      arms(1.02, 0.21, 0.4, 0.085, k.body, k.glove, 0.17, 0.25, k.accent);
      break;
    }
    case 'speed': { // ZIP: lightning hedgehog-ish speedster: spiky hair cones, goggles on forehead, leaning body, long scarf, winged shoes
      legs(0.5, 0.075, 0.085, k.accent, k.shoe, 1.15);
      for (const s of [-1, 1]) add(GEO.cone, 0xffffff, 0.04, 0.12, 0.08, s * 0.16, 0.08, 0.03, -1.2, 0, s * 0.3);   // shoe wings
      add(GEO.capsule, k.body, 0.25, 0.34, 0.22, 0, 0.9, 0.02, 0.22);
      for (const s of [-1, 1]) add(GEO.box, k.extra, 0.035, 0.2, 0.04, s * 0.1, 0.95, -0.12, 0, 0, s * 0.6, 0.6); // bolts
      add(GEO.sphere, k.body, 0.32, 0.32, 0.32, 0, 1.38, 0.02);
      for (let i = 0; i < 5; i++) {                                                                          // swept-back spikes
        const a = (i - 2) * 0.32;
        add(GEO.cone, k.body, 0.12, 0.36, 0.12, Math.sin(a) * 0.12, 1.46 + Math.cos(a) * 0.06, 0.18, 1.9, 0, a);
      }
      add(GEO.torus, k.accent, 0.3, 0.3, 0.2, 0, 1.5, 0, Math.PI / 2 + 0.25);                                 // goggle strap
      for (const s of [-1, 1]) add(GEO.cyl, k.extra, 0.1, 0.05, 0.1, s * 0.07, 1.52, -0.14, Math.PI / 2 + 0.3, 0, 0, 0.7);
      eyes(1.37, -0.15, 0.065, 0.075, 0xffffff, 0x16121f, 0.75);
      add(GEO.box, k.extra, 0.28, 0.07, 0.28, 0, 1.17, 0);                                                    // scarf
      add(GEO.box, k.extra, 0.07, 0.05, 0.7, 0.06, 1.15, 0.42, -0.2, 0.15);
      add(GEO.box, k.extra, 0.06, 0.04, 0.5, -0.05, 1.12, 0.36, -0.35, -0.2);
      arms(1.06, 0.15, 0.44, 0.06, k.body, k.glove, 0.12, 0.55, 0xffffff);
      break;
    }
    case 'brick': { // BRICK: walking fridge. Cube head with angry brow + underbite teeth, rivets, belt, giant knuckled fists
      legs(0.26, 0.17, 0.17, k.accent, k.shoe, 1.45);
      add(GEO.box, k.body, 0.78, 0.66, 0.54, 0, 0.74, 0);
      add(GEO.box, k.accent, 0.82, 0.09, 0.58, 0, 0.46, 0);                                                   // belt
      add(GEO.box, k.extra, 0.16, 0.12, 0.04, 0, 0.46, -0.3, 0, 0, 0, 0.4);                                  // buckle
      for (const x of [-0.3, 0.3]) for (const y of [0.6, 0.92]) add(GEO.sphere, 0xcccccc, 0.05, 0.05, 0.03, x, y, -0.28, 0, 0, 0, 0, false); // rivets
      add(GEO.box, k.body, 0.46, 0.38, 0.42, 0, 1.25, 0);                                                     // head
      add(GEO.box, 0x2a1a14, 0.42, 0.07, 0.06, 0, 1.36, -0.22, 0, 0, 0);                                      // brow
      eyes(1.29, -0.21, 0.1, 0.07, 0xffffff, 0x16121f, 0.6);
      add(GEO.box, 0xffffff, 0.24, 0.06, 0.04, 0, 1.13, -0.22);                                               // teeth
      for (const s of [-1, 1]) add(GEO.cone, 0xffffff, 0.05, 0.08, 0.05, s * 0.09, 1.18, -0.22, Math.PI);   // tusks
      for (const s of [-1, 1]) add(GEO.box, k.accent, 0.3, 0.16, 0.44, s * 0.46, 1.08, 0, 0, 0, s * -0.15); // shoulder pads
      for (const s of [-1, 1]) {
        add(GEO.limb, k.body, 0.16, 0.34, 0.16, s * 0.54, 0.84, 0);
        add(GEO.box, k.glove, 0.36, 0.34, 0.36, s * 0.56, 0.55, -0.02);
        for (let i = 0; i < 3; i++) add(GEO.box, 0xffd16b, 0.07, 0.06, 0.06, s * 0.56 + (i - 1) * 0.1, 0.66, -0.2);   // knuckles
      }
      break;
    }
    case 'puff': { // PUFF: cloud creature. Body built from puffs, huge sparkly eyes, blush, feathery wings, star wand antenna
      legs(0.14, 0.07, 0.13, k.body, k.shoe, 0.9);
      add(GEO.sphere, k.body, 0.8, 0.74, 0.76, 0, 0.62, 0);
      for (const [x, y, z, r] of [[-0.32, 0.8, 0.05, 0.36], [0.32, 0.8, 0.05, 0.36], [0, 0.95, 0.12, 0.42], [-0.3, 0.45, 0.1, 0.3], [0.3, 0.45, 0.1, 0.3]])
        add(GEO.sphere, k.body, r, r, r, x, y, z);                                                             // puffs
      eyes(0.7, -0.36, 0.14, 0.17, 0xffffff, 0x3a1d5c);
      for (const s of [-1, 1]) add(GEO.sphere, 0xff5fa8, 0.12, 0.07, 0.04, s * 0.26, 0.56, -0.36, 0, 0, 0, 0.2, false); // blush
      add(GEO.torus, 0x7a2d55, 0.06, 0.04, 0.04, 0, 0.55, -0.38, 0, 0, Math.PI);                            // smile
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
        add(GEO.sphere, k.extra, 0.34 - i * 0.07, 0.07, 0.18, s * (0.5 + i * 0.13), 0.85 + i * 0.08, 0.22, 0.3, 0, s * (0.5 + i * 0.25)); // feathers
      add(GEO.limb, 0xffe14d, 0.025, 0.25, 0.025, 0, 1.22, 0.05);                                            // antenna
      add(GEO.sphere, 0xffe14d, 0.1, 0.1, 0.1, 0, 1.36, 0.05, 0, 0, 0, 0.9);
      arms(0.66, 0.38, 0.13, 0.05, k.body, k.glove, 0.12, 1.0);
      break;
    }
    case 'robot': { // NOVA: retro robot. Glass dome head with screen face, shoulder plates, chest dial, finned jetpack, hover glow
      legs(0.38, 0.1, 0.12, 0x9999aa, k.shoe, 1.2);
      for (const s of [-1, 1]) add(GEO.cyl, k.accent, 0.12, 0.06, 0.12, s * 0.12, 0.3, 0, 0, 0, 0, 0.6);   // knee lights
      add(GEO.box, k.body, 0.5, 0.52, 0.34, 0, 0.86, 0);
      add(GEO.cyl, 0x3a3a4a, 0.18, 0.04, 0.18, 0, 0.9, -0.18, Math.PI / 2);                                  // chest dial
      add(GEO.box, k.accent, 0.03, 0.08, 0.02, 0.02, 0.92, -0.2, 0, 0, -0.6, 0.8);
      for (const s of [-1, 1]) add(GEO.sphere, 0x9999aa, 0.24, 0.16, 0.26, s * 0.3, 1.1, 0);               // shoulder plates
      add(GEO.cyl, 0x9999aa, 0.12, 0.08, 0.12, 0, 1.15, 0);                                                  // neck
      add(GEO.box, 0x3a3a4a, 0.42, 0.32, 0.34, 0, 1.36, 0);                                                  // head box
      add(GEO.box, 0x0d1f26, 0.34, 0.22, 0.03, 0, 1.36, -0.18);                                              // screen
      for (const s of [-1, 1]) add(GEO.box, k.accent, 0.07, 0.09, 0.02, s * 0.08, 1.38, -0.2, 0, 0, 0, 1);  // pixel eyes
      add(GEO.box, k.accent, 0.12, 0.025, 0.02, 0, 1.3, -0.2, 0, 0, 0, 1);                                   // pixel mouth
      add(GEO.sphere, k.extra, 0.5, 0.4, 0.5, 0, 1.52, 0, 0, 0, 0, 0.15);                                    // glass dome top
      add(GEO.limb, 0x9999aa, 0.02, 0.18, 0.02, 0.14, 1.66, 0);
      add(GEO.sphere, k.extra, 0.07, 0.07, 0.07, 0.14, 1.76, 0, 0, 0, 0, 0.9);
      for (const s of [-1, 1]) {
        add(GEO.cyl, 0xd0d0dc, 0.15, 0.46, 0.15, s * 0.13, 0.9, 0.27);                                       // tanks
        add(GEO.cone, 0xd0d0dc, 0.15, 0.12, 0.15, s * 0.13, 1.19, 0.27);
        add(GEO.cone, k.extra, 0.13, 0.28, 0.13, s * 0.13, 0.54, 0.27, Math.PI, 0, 0, 1);                   // flames
        add(GEO.box, k.body, 0.02, 0.18, 0.14, s * 0.24, 0.8, 0.3);                                          // fins
      }
      add(GEO.cyl, k.accent, 0.5, 0.02, 0.5, 0, 0.02, 0, 0, 0, 0, 1, false);                                 // hover glow
      arms(1.06, 0.3, 0.4, 0.075, 0x9999aa, k.glove, 0.16, 0.2, k.body);
      break;
    }
    case 'ninja': { // KAI: hooded ninja. Mask with glaring eyes, red scarf + headband tails, crossed twin katanas, wrapped forearms, shuriken
      legs(0.46, 0.085, 0.095, k.accent, k.shoe, 1.0);
      for (const s of [-1, 1]) add(GEO.cyl, 0xd8d0c0, 0.1, 0.12, 0.1, s * 0.095, 0.2, 0);                    // leg wraps
      add(GEO.capsule, k.body, 0.29, 0.32, 0.26, 0, 0.87, 0);
      add(GEO.box, k.extra, 0.32, 0.07, 0.28, 0, 0.7, 0);                                                     // sash
      add(GEO.box, k.extra, 0.06, 0.24, 0.04, 0.12, 0.58, -0.13, 0, 0, 0.2);                                 // sash tail
      add(GEO.cone, 0xbfc4d6, 0.1, 0.02, 0.1, -0.12, 0.7, -0.15, Math.PI / 2, 0, 0, 0.3);                    // shuriken
      add(GEO.sphere, k.body, 0.34, 0.36, 0.34, 0, 1.35, 0.02);                                               // hood
      add(GEO.cone, k.body, 0.22, 0.2, 0.22, 0, 1.55, 0.12, -0.6);                                            // hood point
      add(GEO.box, 0xf2d0a9, 0.22, 0.07, 0.04, 0, 1.37, -0.15);                                               // skin slit
      eyes(1.37, -0.17, 0.055, 0.05, 0xffffff, 0x16121f, 0.55);
      add(GEO.box, k.extra, 0.36, 0.06, 0.36, 0, 1.46, 0.01);                                                 // headband
      add(GEO.box, k.extra, 0.05, 0.04, 0.5, 0.07, 1.45, 0.38, -0.25, 0.25);
      add(GEO.box, k.extra, 0.05, 0.04, 0.42, -0.05, 1.41, 0.34, -0.45, -0.2);
      add(GEO.box, k.extra, 0.3, 0.07, 0.28, 0, 1.14, 0);                                                     // scarf
      for (const s of [-1, 1]) {                                                                             // crossed katanas
        add(GEO.box, 0xbfc4d6, 0.03, 0.8, 0.04, s * 0.06, 1.0, 0.2, 0.15, 0, s * 0.55, 0.15);
        add(GEO.box, 0x2a1a14, 0.04, 0.18, 0.05, s * 0.26, 1.33, 0.22, 0.15, 0, s * 0.55);
      }
      arms(1.06, 0.18, 0.44, 0.07, k.body, k.glove, 0.12, 0.35, 0xd8d0c0);
      break;
    }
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
