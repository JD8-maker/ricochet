// Playable characters: same moveset, different bodies. Pick one by grabbing its statue behind the spawn
// (or press K on desktop, or the buttons on the start screen).
//   jumps   - total jumps before landing (1 = no double jump, up to 6)
//   speed   - walk/sprint/air speed multiplier
//   grav    - gravity multiplier (lower = floatier)
//   weight  - knockback resistance (higher = harder to launch)
//   punch   - punch damage multiplier
//   boost   - boost (fast dash) top speed m/s;  boostRegen - meter refill per second
import * as THREE from '../vendor/three.module.min.js?v=12150346';
import { GEO, mesh, textSprite } from './gfx.js?v=12150346';

export const CHARS = [
  { id: 'ace',   name: 'ACE',   blurb: 'all-rounder · 2 jumps',          jumps: 2, speed: 1.0,  grav: 1.0,  weight: 1.0,  punch: 1.0, boost: 30, boostRegen: 20, dash: 1.0,
    colors: { body: 0x33ccff, accent: 0xffd91a, shoe: 0xf2404d } },
  { id: 'zip',   name: 'ZIP',   blurb: 'speed demon · 3 jumps · light',  jumps: 3, speed: 1.3,  grav: 1.05, weight: 0.8,  punch: 0.8, boost: 40, boostRegen: 28, dash: 1.25,
    colors: { body: 0xffe033, accent: 0x222222, shoe: 0x33ff88 } },
  { id: 'brick', name: 'BRICK', blurb: 'heavy hitter · 1 jump · tanky',  jumps: 1, speed: 0.85, grav: 1.15, weight: 1.55, punch: 1.5, boost: 26, boostRegen: 16, dash: 0.9,
    colors: { body: 0xe8452e, accent: 0x5a3a2a, shoe: 0x222222 } },
  { id: 'puff',  name: 'PUFF',  blurb: 'floaty · 6 jumps · featherweight', jumps: 6, speed: 0.95, grav: 0.6, weight: 0.7, punch: 0.9, boost: 28, boostRegen: 22, dash: 1.0,
    colors: { body: 0xff8ad8, accent: 0xffffff, shoe: 0xa45bff } },
];

export function buildStatues(scene) {
  const statues = [];
  CHARS.forEach((c, i) => {
    const x = -3 + i * 2, z = 10.6;
    const root = new THREE.Group(); root.position.set(x, 0, z); scene.add(root);
    const ped = mesh(GEO.cyl, 0x444a66, { parent: root }); ped.scale.set(0.9, 0.5, 0.9); ped.position.y = 0.25;
    const fig = new THREE.Group(); fig.position.y = 0.5; root.add(fig);
    const torso = mesh(GEO.capsule, c.colors.body, { parent: fig }); torso.scale.set(0.3, 0.45, 0.3); torso.position.y = 0.75;
    const head = mesh(GEO.sphere, c.colors.body, { parent: fig }); head.scale.setScalar(0.26); head.position.y = 1.3;
    for (const s of [-1, 1]) {
      const leg = mesh(GEO.limb, c.colors.accent, { parent: fig }); leg.scale.set(0.09, 0.4, 0.09); leg.position.set(s * 0.09, 0.25, 0);
      const shoe = mesh(GEO.box, c.colors.shoe, { parent: fig }); shoe.scale.set(0.12, 0.08, 0.22); shoe.position.set(s * 0.09, 0.04, -0.04);
      const glove = mesh(GEO.sphere, 0xffffff, { parent: fig }); glove.scale.setScalar(0.12); glove.position.set(s * 0.3, 0.75, 0);
    }
    const label = textSprite(c.name, '#ffffff', 0.22); label.position.y = 2.25; root.add(label);
    const sub = textSprite(c.blurb, '#ffe14d', 0.09); sub.position.y = 2.05; root.add(sub);
    const ring = mesh(GEO.ring, 0x4dff66, { parent: root, emissive: 1, outline: false }); ring.scale.setScalar(1.9); ring.rotation.x = Math.PI / 2; ring.position.y = 0.53; ring.visible = false;
    statues.push({ char: c, root, fig, ring, grabPoint: new THREE.Vector3(x, 1.3, z) });
  });
  return statues;
}
