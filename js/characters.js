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
//              'float'      SPROING:hold jump while falling = drift down like a cloud
//              'hover'      NOVA:  hold jump while falling = jetpack hover (burns boost meter)
//              'wallmaster' KAI:   wall-runs never run out, unlimited wall jumps
//              'sword'      RONIN: twin blades extend melee reach; committed swings hit harder
import * as THREE from '../vendor/three.module.min.js?v=12250417';
import { GEO, mesh, toon, toonVC, toonMap } from './gfx.js?v=12250417';
const SMILE = new THREE.TorusGeometry(0.5, 0.16, 6, 14, Math.PI); // half ring: rotate z by PI for a smile

export const CHARS = [
  { id: 'ace', plus: 'Extra air dash, Overdrive fills 30% faster', minus: 'Best at nothing, no gimmick to lean on', name: 'ACE', role: 'ALL-ROUNDER', blurb: 'Good at everything. Extra air dash, Overdrive fills faster.',
    jumps: 2, speed: 1.0, grav: 1.0, weight: 1.0, punch: 1.0, boost: 30, boostRegen: 20, dash: 1.0, airDashes: 3, special: 'allround',
    colors: { body: 0x2f7fe0, accent: 0xffc928, shoe: 0xe8343b, glove: 0xd8dde6, extra: 0x5ff2ff }, style: 'hero' },
  { id: 'zip', plus: 'Top speed; boost bulldozes people', minus: 'Light and frail: launches far, weak punches', name: 'ZIP', role: 'SPEEDSTER', blurb: 'Fastest thing alive. 40 m/s boost that bulldozes stuff.',
    jumps: 3, speed: 1.3, grav: 1.05, weight: 0.8, punch: 0.8, boost: 40, boostRegen: 28, dash: 1.25, airDashes: 2, special: 'afterimage',
    colors: { body: 0xffd21f, accent: 0x1a1a22, shoe: 0x35e07a, glove: 0xffffff, extra: 0xff3355 }, style: 'speed' },
  { id: 'brick', plus: 'Barely launchable, giant punches, ground pound', minus: '1 jump, slow: easy to kite and outrun', name: 'BRICK', role: 'HEAVYWEIGHT', blurb: 'Giant fists, 1 jump, barely launchable. Air-slide = GROUND POUND.',
    jumps: 1, speed: 0.85, grav: 1.15, weight: 1.6, punch: 1.6, boost: 26, boostRegen: 16, dash: 0.9, airDashes: 1, special: 'stomp',
    colors: { body: 0xd8362a, accent: 0x6b4428, shoe: 0x26262b, glove: 0xe8912e, extra: 0x5ff2ff }, style: 'brick' },
  { id: 'puff', plus: '6 jumps + drift: near-impossible to spike', minus: 'Featherweight: flies off at the slightest hit', name: 'SPROING', role: 'CLOUD BOT', blurb: '6 jumps, featherweight. Hold jump while falling to drift.',
    jumps: 6, speed: 0.95, grav: 0.6, weight: 0.7, punch: 0.9, boost: 28, boostRegen: 22, dash: 1.0, airDashes: 2, special: 'float',
    colors: { body: 0x4fd6cc, accent: 0xe0b84a, shoe: 0x3fc8c0, glove: 0xffffff, extra: 0xffffff }, style: 'puff' },
  { id: 'nova', plus: 'Jetpack hover holds the high ground', minus: 'Hover burns boost; bigger, easier target', name: 'NOVA', role: 'JET TROOPER', blurb: 'Hold jump while falling to HOVER on the jetpack (burns boost).',
    jumps: 2, speed: 1.05, grav: 1.0, weight: 1.15, punch: 1.1, boost: 34, boostRegen: 24, dash: 1.05, airDashes: 2, special: 'hover',
    colors: { body: 0x7a3fd6, accent: 0x2ee6c8, shoe: 0x4a4f5a, glove: 0x5a5f6a, extra: 0xff8a1a }, style: 'robot' },
  { id: 'kai', plus: 'Endless wall-runs and wall jumps', minus: 'Average hitter; open ground is a weak spot', name: 'KAI', role: 'LIZARD NINJA', blurb: 'Wall-runs never end, unlimited wall jumps, 3 jumps.',
    jumps: 3, speed: 1.15, grav: 1.0, weight: 0.9, punch: 1.05, boost: 32, boostRegen: 22, dash: 1.15, airDashes: 2, special: 'wallmaster',
    colors: { body: 0x2a2630, accent: 0x1e1c22, shoe: 0x2a2420, glove: 0x2a2630, extra: 0xb02a2a, extra2: 0x3fae9a, ui: 0x3fd6b4 }, style: 'ninja' },
  { id: 'marcus', plus: 'Hard punches, shockwave ground pound', minus: 'Round and floaty-ish: no mobility tricks', name: 'MARCUS', role: 'BEAN BRAWLER', blurb: 'Round, rowdy, unstoppable. Air-slide to unleash a ground-pound shockwave.',
    jumps: 2, speed: 1.0, grav: 1.0, weight: 1.1, punch: 1.25, boost: 30, boostRegen: 20, dash: 1.0, airDashes: 2, special: 'stomp',
    colors: { body: 0x542b43, accent: 0x9b6140, shoe: 0xe9e9f2, glove: 0xb87850, extra: 0xc75f70, extra2: 0x16110f }, style: 'marcus' },
  { id: 'mako', plus: 'Air-slide surge closes gaps fast', minus: "Surge is committal: miss and you're exposed", name: 'MAKO', role: 'WAVE RIDER', blurb: 'Air-slide to surge forward on a tidal burst.',
    jumps: 2, speed: 1.05, grav: 0.95, weight: 0.95, punch: 0.95, boost: 32, boostRegen: 23, dash: 1.1, airDashes: 2, special: 'surge',
    colors: { body: 0x1f8f9a, accent: 0x174e67, shoe: 0xff785f, glove: 0xe8fbff, extra: 0x48f0d4, extra2: 0x173847 }, style: 'mako' },
  { id: 'ronin', plus: 'Longest blade reach, charged follow-through', minus: 'No punch magnet: whiffs are punished', name: 'RONIN', role: 'TWIN-BLADE', blurb: 'Long-reach slashes reward committed swings. No punch magnet.',
    jumps: 2, speed: 1.0, grav: 1.0, weight: 1.0, punch: 1.1, boost: 30, boostRegen: 21, dash: 1.05, airDashes: 2, special: 'sword',
    colors: { body: 0x27304a, accent: 0xd3aa55, shoe: 0x171a27, glove: 0x202438, extra: 0xd7e7f0, extra2: 0x9d304c }, style: 'sword' },
  { id: 'whirl', plus: 'Real flight, 3 s per airtime', minus: 'Very light, weak punches, flight is loud', name: 'WHIRL', role: 'ROTOR FLYER', blurb: 'Hold jump in the air to FLY on the rotor pack (3 s per airtime). Light, quick, tinkerer.',
    jumps: 2, speed: 1.1, grav: 0.9, weight: 0.75, punch: 0.85, boost: 32, boostRegen: 24, dash: 1.1, airDashes: 2, special: 'fly',
    colors: { body: 0xf08a24, accent: 0xfff1d6, shoe: 0x3a6ad8, glove: 0xffffff, extra: 0x8ad8ff, extra2: 0x5a4030 }, style: 'whirl' },
  { id: 'sable', plus: 'Ring magnet 3x range + glide', minus: 'Average fighter: wins by economy, not brawls', name: 'SABLE', role: 'TREASURE THIEF', blurb: 'Hold jump while falling to GLIDE on wing-cape. Rings fly to her from 3x farther.',
    jumps: 2, speed: 1.05, grav: 0.9, weight: 0.85, punch: 1.0, boost: 31, boostRegen: 22, dash: 1.1, airDashes: 2, special: 'treasure',
    colors: { body: 0x3b2752, accent: 0xf3eaf7, shoe: 0xe94d8a, glove: 0xf3eaf7, extra: 0x7a4fd6, extra2: 0x2ee6c8 }, style: 'sable' },
  { id: 'umbra', plus: '7 m warp dashes, fast as hell', minus: 'Glass jaw: low weight, launches easily', name: 'UMBRA', role: 'WARP STRIKER', blurb: 'Air dashes WARP you 7 m instantly. Hover-skates, mean speed, glass-ish jaw.',
    jumps: 2, speed: 1.2, grav: 1.0, weight: 0.9, punch: 1.15, boost: 38, boostRegen: 24, dash: 1.2, airDashes: 2, special: 'warp',
    colors: { body: 0x1c1c24, accent: 0xd8263a, shoe: 0xe8e8ee, glove: 0xe8e8ee, extra: 0xff4050, extra2: 0xffd21f }, style: 'umbra' },
  { id: 'bastion', plus: '2x reload, barely launchable', minus: "Slowest fighter, 1 air dash: can't escape", name: 'BASTION', role: 'WAR MACHINE', blurb: 'Walking arsenal: guns reload 2x faster, barely launchable. Slow, 1 jump + jets.',
    jumps: 2, speed: 0.85, grav: 1.1, weight: 1.75, punch: 1.35, boost: 27, boostRegen: 18, dash: 0.9, airDashes: 1, special: 'arsenal',
    colors: { body: 0x4d5a3a, accent: 0x2a2e33, shoe: 0x1c1e22, glove: 0x8a8f9a, extra: 0xff8a1a, extra2: 0xc8ccd4 }, style: 'bastion' },
  { id: 'grit', plus: 'Climbs any wall, glides, spiked fists', minus: '1 air dash, slowish in the air', name: 'GRIT', role: 'BRAWLER CLIMBER', blurb: 'Hold jump on a wall to CLIMB it, hold jump falling to glide. Spiked fists hit hard.',
    jumps: 2, speed: 1.0, grav: 1.05, weight: 1.25, punch: 1.45, boost: 29, boostRegen: 20, dash: 1.0, airDashes: 1, special: 'climb',
    colors: { body: 0x9a5a2a, accent: 0x2c5a3a, shoe: 0x3a2a20, glove: 0xf2ece0, extra: 0xd8a51e, extra2: 0xc8303a }, style: 'grit' },
  { id: 'turtle', plus: 'Shell: hits from behind do a third. Starts with a MAGNUM', minus: 'Slow, 1 air dash: turning to run is the only fast plan', name: 'TURTLE', role: 'COWBOY SHERIFF', blurb: 'From TURTLE VS BEAN. Six-shooter and dynamite on the hip, armour on the back. Hates one bean.',
    jumps: 2, speed: 0.88, grav: 1.05, weight: 1.45, punch: 1.2, boost: 27, boostRegen: 19, dash: 0.95, airDashes: 1, special: 'shell',
    colors: { body: 0x5fbf5a, accent: 0x3f7a34, shoe: 0x7a4a22, glove: 0x74cc6c, extra: 0xffd34d, extra2: 0xa46a34 }, style: 'turtle' },
  { id: 'bean', plus: 'Bullets pass through you mid-dash. Cupcakes find you', minus: 'Tiny and light: one good punch and you are gone', name: 'BEAN', role: 'CUPCAKE BANDIT', blurb: 'From TURTLE VS BEAN. Dash THROUGH bullets. A cupcake drops nearby every 18 s: eat it for HP + full boost.',
    jumps: 3, speed: 1.22, grav: 0.95, weight: 0.68, punch: 0.88, boost: 37, boostRegen: 28, dash: 1.25, airDashes: 3, special: 'bean',
    colors: { body: 0x9a5f38, accent: 0x6b3d20, shoe: 0x4a2814, glove: 0x6b3d20, extra: 0xff7aa8, extra2: 0xffe6be }, style: 'bean' },
  { id: 'lucky', plus: 'One hit in seven is a JACKPOT for 2.4x damage', minus: 'The other six are slightly soft: long fights are a coin flip', name: 'LUCKY', role: 'CARD SHARP', blurb: 'Every hit rolls the dice. One in seven lands for 2.4x. The other six pretend that was the plan.',
    jumps: 2, speed: 1.1, grav: 0.98, weight: 0.92, punch: 1.05, boost: 33, boostRegen: 23, dash: 1.12, airDashes: 2, special: 'gamble',
    colors: { body: 0x7a1238, accent: 0x1a1422, shoe: 0xf8f4e6, glove: 0xf8f4e6, extra: 0xffc524, extra2: 0x19a86a, ui: 0xff5a8a }, style: 'lucky' },
  { id: 'trixie', plus: 'Hold jump when you land: bounce back up as hard as you fell', minus: 'Weak punches, and very predictable from below', name: 'TRIXIE', role: 'TRAMPOLINIST', blurb: 'Hold jump as you land and the floor becomes a trampoline. The further you fall, the higher you go.',
    jumps: 3, speed: 1.08, grav: 0.88, weight: 0.8, punch: 0.9, boost: 32, boostRegen: 24, dash: 1.1, airDashes: 3, special: 'rebound',
    colors: { body: 0x39c8e8, accent: 0xffffff, shoe: 0xee1068, glove: 0xffffff, extra: 0xee1068, extra2: 0xffa21a }, style: 'trixie' },
  { id: 'tenpin', plus: 'Knocked out? Stands back up with 30 HP. Once per life', minus: 'Big wobbly target with a slow dash', name: 'TENPIN', role: 'MASCOT', blurb: 'A person in a bowling pin suit. Beat them and they stand back up, once per life. Everyone hates it.',
    jumps: 2, speed: 0.95, grav: 1.04, weight: 1.3, punch: 1.2, boost: 29, boostRegen: 20, dash: 0.95, airDashes: 2, special: 'getup',
    colors: { body: 0xf8f4e6, accent: 0xee1068, shoe: 0x5b50ff, glove: 0xffc524, extra: 0xee1068, extra2: 0x05031a }, style: 'tenpin' },
  { id: 'morel', plus: 'Every punch heals you for a third of what it did', minus: 'Slow, and guns heal nothing: you have to get close', name: 'MOREL', role: 'FUNGUS AMONG US', blurb: 'Polite, damp and hungry. Melee hits heal you for a third of the damage. Related to the zombies. Awkward.',
    jumps: 2, speed: 0.93, grav: 0.92, weight: 1.15, punch: 1.2, boost: 29, boostRegen: 21, dash: 1.0, airDashes: 2, special: 'leech',
    colors: { body: 0xe8d8b8, accent: 0xa8845a, shoe: 0x6b4a34, glove: 0xe8d8b8, extra: 0xb6ff4d, extra2: 0x9b3bd6, ui: 0xb6ff4d }, style: 'morel' },
];

// ---------------------------------------------------------------- full-body figure (selection screen)
// ---- MARCUS GLB: the user's model. Loaded once and cloned per figure. The lips are scaled down to a
// normal mouth (we don't ship the giant-lips caricature); everything else is their model as-is.
let marcusPromise = null;
function loadMarcus() {
  if (!marcusPromise) marcusPromise = import('../vendor/addons/GLTFLoader.js?v=12250417').then(({ GLTFLoader }) => new Promise((res, rej) =>
    new GLTFLoader().load('assets/marcus.glb', (gltf) => {
      const m = gltf.scene;
      m.updateMatrixWorld(true);
      // a normal-sized mouth on the lower front of the head (all maths in the Face node's local space)
      const head = m.getObjectByName('Head');
      if (head) {
        const toLocal = (obj) => { const b = new THREE.Box3().setFromObject(obj); return new THREE.Box3(head.parent.worldToLocal(b.min.clone()), head.parent.worldToLocal(b.max.clone())); };
        const hb = toLocal(head), hc = hb.getCenter(new THREE.Vector3()), hs = hb.getSize(new THREE.Vector3());
        const front = Math.max(hb.min.z, hb.max.z);
        [['UpperLip', 0.03], ['LowerLip', -0.05]].forEach(([name, dy]) => {
          const lip = m.getObjectByName(name); if (!lip) return;
          const k = 0.22, lc = toLocal(lip).getCenter(new THREE.Vector3());
          lip.scale.multiplyScalar(k);
          const want = new THREE.Vector3(hc.x, hc.y - hs.y * (0.22 - dy), front - hs.z * 0.08);
          lip.position.add(want.sub(lc.multiplyScalar(k)));   // lip centre after scaling lands on the mouth point
        });
      }
      const peace = m.getObjectByName('PeaceHand'); if (peace) peace.visible = false;   // the animated mitts are his hands in-game
      // normalise: 1.5 m tall, feet at y=0, facing -Z like every other figure
      const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
      const holder = new THREE.Group(), s = 1.5 / size.y; m.scale.multiplyScalar(s);
      const b2 = new THREE.Box3().setFromObject(m), ctr = b2.getCenter(new THREE.Vector3());
      m.position.x -= ctr.x; m.position.z -= ctr.z; m.position.y -= b2.min.y;
      m.rotation.y = Math.PI; holder.add(m);
      holder.traverse((o) => { o.raycast = () => {};   // same cartoon light as everybody else
        if (o.isMesh && o.material.isMeshStandardMaterial) { const k = o.material; o.material = toonMap({ color: k.color, map: k.map, vertexColors: k.vertexColors }); o.material.name = k.name; } });
      res(holder);
    }, undefined, rej))).catch((e) => { console.warn('Marcus model failed, using procedural', e); return null; });
  return marcusPromise;
}
function attachMarcusModel(g) {
  loadMarcus().then((model) => {
    if (!model) return;
    for (const part of g.userData.marcusProcedural || []) part.visible = false;
    for (const j of g.userData.animRig?.legs || []) j.visible = true;
    const clone = model.clone(true); clone.position.y = 0.12; g.add(clone);
    g.userData.marcusModel = clone;
  });
}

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
      add(GEO.limb, color, thick, len + 0.14, thick, s * gap, y0 + len / 2 + 0.07, 0);   // tucked up into the body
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
  // extra helpers for the redesigns
  const glowEyes = (y, z, gap, w, h, color, tilt = 0.25) => { for (const s of [-1, 1]) add(GEO.sphere, color, w, h, w * 0.5, s * gap, y, z, 0, 0, s * -tilt, 1, false); };
  const coil = (x, y0, y1, r, color, n = 5) => { for (let i = 0; i < n; i++) add(GEO.torus, color, r, r, r * 0.9, x, y0 + (y1 - y0) * (i + 0.5) / n, 0, Math.PI / 2 + 0.12, 0, 0, 0, false); };
  const limbTo = (geo, color, thick, ax, ay, az, bx, by, bz, em = 0) => { // a cylinder from A to B
    const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz), m = mesh(geo, color, { parent: g, emissive: em });
    m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(thick, a.distanceTo(b), thick);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); return m;
  };
  switch (c.style) {
    case 'hero': { // ACE: chunky blue mech-hero. Faceplate + glowing eyes, yellow crest fin, star core, silver pauldrons, arm cannon, red boots
      const silver = 0xd8dde6, grey = 0x6c7380;
      for (const s of [-1, 1]) {
        add(GEO.box, k.shoe, 0.2, 0.15, 0.32, s * 0.13, 0.08, -0.03);                                         // boots
        add(GEO.box, k.shoe, 0.18, 0.06, 0.12, s * 0.13, 0.18, -0.12);
        add(GEO.box, 0x2a2a30, 0.21, 0.03, 0.33, s * 0.13, 0.005, -0.03, 0, 0, 0, 0, false);                  // tread
        add(GEO.box, k.accent, 0.15, 0.22, 0.17, s * 0.13, 0.3, 0);                                            // shins
        add(GEO.box, k.body, 0.12, 0.16, 0.06, s * 0.13, 0.3, -0.1);                                           // shin plate
        add(GEO.sphere, grey, 0.11, 0.11, 0.11, s * 0.13, 0.44, 0);                                            // knee joint
        add(GEO.box, k.body, 0.13, 0.1, 0.08, s * 0.13, 0.46, -0.08);                                          // knee pad
        add(GEO.box, k.accent, 0.16, 0.22, 0.17, s * 0.13, 0.58, 0);                                           // thighs
      }
      add(GEO.box, k.accent, 0.44, 0.13, 0.3, 0, 0.74, 0);                                                     // hip plate
      add(GEO.box, k.body, 0.14, 0.12, 0.06, 0, 0.71, -0.15);                                                  // codpiece
      add(GEO.box, grey, 0.3, 0.16, 0.24, 0, 0.86, 0);                                                         // ribbed waist
      for (let i = 0; i < 3; i++) add(GEO.box, 0xa0a6b0, 0.26, 0.025, 0.03, 0, 0.81 + i * 0.045, -0.12, 0, 0, 0, 0, false);
      add(GEO.box, k.body, 0.58, 0.34, 0.38, 0, 1.06, 0);                                                      // big chest
      add(GEO.box, k.body, 0.48, 0.1, 0.34, 0, 0.9, 0);
      add(GEO.box, k.accent, 0.42, 0.07, 0.36, 0, 1.25, 0);                                                    // collar
      for (const s of [-1, 1]) add(GEO.box, k.extra, 0.05, 0.04, 0.02, s * 0.14, 1.22, -0.19, 0, 0, 0, 1, false); // vents
      add(GEO.box, k.accent, 0.13, 0.13, 0.04, 0, 1.06, -0.2, 0, 0, Math.PI / 4, 0.7);                         // star core
      add(GEO.box, k.accent, 0.05, 0.24, 0.035, 0, 1.06, -0.205, 0, 0, 0, 0.7);
      add(GEO.box, k.accent, 0.24, 0.05, 0.035, 0, 1.06, -0.205, 0, 0, 0, 0.7);
      for (const s of [-1, 1]) add(GEO.box, k.extra, 0.1, 0.02, 0.02, s * 0.1, 1.06, -0.21, 0, 0, s * 0.5, 1, false);
      add(GEO.cyl, 0xa0a6b0, 0.12, 0.2, 0.12, 0, 1.0, 0.22, Math.PI / 2);                                      // back thruster
      for (const s of [-1, 1]) {
        add(GEO.sphere, silver, 0.32, 0.24, 0.32, s * 0.38, 1.17, 0);                                          // pauldrons
        add(GEO.box, k.body, 0.24, 0.12, 0.28, s * 0.4, 1.26, 0, 0, 0, s * -0.3);
        add(GEO.box, k.accent, 0.08, 0.03, 0.02, s * 0.42, 1.22, -0.16, 0, 0, s * -0.3, 0, false);
        add(GEO.cyl, grey, 0.1, 0.06, 0.1, s * 0.33, 1.05, 0, 0, 0, Math.PI / 2);                              // shoulder bolt
        limbTo(GEO.limb, silver, 0.1, s * 0.4, 1.06, 0, s * 0.46, 0.84, 0);                                    // upper arm
        add(GEO.box, k.body, 0.16, 0.22, 0.17, s * 0.48, 0.72, 0);                                             // forearm
        add(GEO.cyl, k.accent, 0.17, 0.05, 0.17, s * 0.48, 0.62, 0);                                           // wrist band
        add(GEO.box, silver, 0.14, 0.13, 0.15, s * 0.48, 0.53, -0.01);                                         // fist
        for (let i = 0; i < 3; i++) add(GEO.box, 0xffffff, 0.035, 0.04, 0.04, s * 0.48 + (i - 1) * 0.04, 0.56, -0.09, 0, 0, 0, 0, false);
      }
      add(GEO.cyl, grey, 0.06, 0.24, 0.06, 0.58, 0.72, -0.02);                                                 // arm cannon
      add(GEO.cyl, 0x33363d, 0.07, 0.05, 0.07, 0.58, 0.59, -0.02);
      add(GEO.cyl, grey, 0.12, 0.06, 0.12, 0, 1.31, 0);                                                        // neck
      add(GEO.sphere, k.body, 0.4, 0.38, 0.38, 0, 1.5, 0);                                                     // helmet
      add(GEO.sphere, 0x8fd9f2, 0.3, 0.26, 0.22, 0, 1.47, -0.1);                                               // faceplate
      add(GEO.box, k.body, 0.34, 0.07, 0.12, 0, 1.57, -0.15, 0.3);                                             // brow
      for (const s of [-1, 1]) add(GEO.box, k.body, 0.12, 0.05, 0.08, s * 0.07, 1.55, -0.18, 0.3, 0, s * -0.35);
      glowEyes(1.49, -0.2, 0.065, 0.09, 0.07, k.extra, 0.15);
      add(GEO.box, k.body, 0.14, 0.08, 0.08, 0, 1.36, -0.15);                                                  // mouth guard
      for (const s of [-1, 1]) { add(GEO.cyl, silver, 0.13, 0.06, 0.13, s * 0.2, 1.48, 0, 0, 0, Math.PI / 2); add(GEO.cyl, k.extra, 0.06, 0.065, 0.06, s * 0.2, 1.48, 0, 0, 0, Math.PI / 2, 0.8, false); }
      add(GEO.box, k.accent, 0.06, 0.2, 0.14, 0, 1.72, -0.04, -0.4);                                          // crest fin
      add(GEO.box, k.accent, 0.06, 0.16, 0.12, 0, 1.78, 0.06, -0.9);
      add(GEO.box, k.extra, 0.065, 0.06, 0.04, 0, 1.73, -0.1, -0.4, 0, 0, 1, false);
      break;
    }
    case 'speed': { // ZIP: yellow pill dude. Smug grin, black headband + bun, red shades pushed up, red scarf, red chest stripes,
      //             black stick legs, white gloves with black fingerless cuffs, green sneakers
      for (const s of [-1, 1]) {
        limbTo(GEO.limb, k.accent, 0.075, s * 0.085, 0.72, 0, s * (0.1 + (s > 0 ? 0.04 : 0)), 0.09, s > 0 ? -0.04 : 0.06);
        const fx = s * (0.1 + (s > 0 ? 0.04 : 0)), fz = s > 0 ? -0.08 : 0.02;
        add(GEO.capsule, k.shoe, 0.15, 0.07, 0.15, fx, 0.07, fz, Math.PI / 2);                                // sneakers
        add(GEO.box, 0xffffff, 0.15, 0.04, 0.3, fx, 0.02, fz, 0, 0, 0, 0, false);                             // soles
        add(GEO.box, 0xffffff, 0.08, 0.02, 0.05, fx, 0.12, fz - 0.06, 0, 0, 0, 0, false);                     // laces
      }
      add(GEO.capsule, k.body, 0.4, 0.5, 0.36, 0, 1.17, 0);                                                    // the pill (head+body in one)
      add(GEO.sphere, k.body, 0.44, 0.44, 0.4, 0, 1.5, -0.01);                                                 // slightly wider head
      for (const s of [-1, 1]) add(GEO.box, k.extra, 0.05, 0.22, 0.03, s * 0.09, 0.97, -0.19, 0.05, 0, s * -0.35, 0.2); // chest stripes
      add(GEO.torus, k.extra, 0.44, 0.44, 0.3, 0, 1.2, 0, Math.PI / 2);                                        // scarf
      add(GEO.box, k.extra, 0.06, 0.06, 0.5, -0.24, 1.2, 0.2, 0.1, -0.7, 0.2);                                 // scarf tails, flapping
      add(GEO.box, k.extra, 0.05, 0.05, 0.36, -0.2, 1.16, 0.18, 0.4, -0.9);
      add(GEO.cyl, k.accent, 0.45, 0.08, 0.42, 0, 1.66, 0.0, 0.18);                                           // headband
      add(GEO.sphere, k.accent, 0.4, 0.14, 0.38, 0, 1.7, 0.02);                                               // black hair cap
      for (const [x, y, z, r] of [[0, 1.82, 0.05, 0.16], [-0.07, 1.78, 0.11, 0.11], [0.08, 1.77, 0.1, 0.11]]) add(GEO.sphere, k.body, r, r, r, x, y, z); // bun
      for (const s of [-1, 1]) add(GEO.box, k.extra, 0.13, 0.05, 0.03, s * 0.075, 1.72, -0.19, -0.5, 0, s * 0.08, 0.3); // shades up top
      add(GEO.box, k.extra, 0.05, 0.02, 0.03, 0, 1.73, -0.2, -0.5);
      // smug face: half-lidded eyes (lids = yellow caps), one eyebrow cocked, lopsided grin
      for (const s of [-1, 1]) {
        add(GEO.sphere, 0xffffff, 0.085, 0.1, 0.05, s * 0.07, 1.53, -0.2, 0, 0, 0, 0, false);
        add(GEO.sphere, 0x16121f, 0.045, 0.05, 0.03, s * 0.07 + 0.012, 1.515, -0.22, 0, 0, 0, 0, false);
        add(GEO.box, k.body, 0.1, 0.045, 0.06, s * 0.07, 1.565, -0.205, 0, 0, 0, 0, false);                  // heavy lids
        add(GEO.box, 0x16121f, 0.09, 0.015, 0.02, s * 0.07, 1.61 + (s > 0 ? 0.025 : 0), -0.21, 0, 0, s * (s > 0 ? -0.35 : 0.15), 0, false);
      }
      add(SMILE, 0x16121f, 0.14, 0.09, 0.06, 0.03, 1.44, -0.205, 0, 0, Math.PI + 0.25, 0, false);             // smug grin
      add(GEO.box, 0xffffff, 0.09, 0.025, 0.02, 0.035, 1.41, -0.215, 0, 0, 0.25, 0, false);                    // teeth
      // arms: left hand on hip, right doing finger guns
      limbTo(GEO.limb, k.body, 0.055, -0.19, 1.08, 0, -0.32, 0.88, 0.04);
      limbTo(GEO.limb, k.body, 0.055, -0.32, 0.88, 0.04, -0.2, 0.75, 0.0);
      limbTo(GEO.limb, k.body, 0.055, 0.19, 1.08, 0, 0.3, 1.02, -0.05);
      limbTo(GEO.limb, k.body, 0.055, 0.3, 1.02, -0.05, 0.36, 1.2, -0.12);
      for (const [x, y, z] of [[-0.2, 0.74, 0], [0.36, 1.22, -0.13]]) {
        add(GEO.sphere, k.accent, 0.1, 0.09, 0.1, x, y - 0.02, z);                                             // black fingerless cuff
        add(GEO.sphere, k.glove, 0.1, 0.09, 0.1, x, y + 0.03, z);
      }
      add(GEO.limb, k.glove, 0.03, 0.12, 0.03, 0.36, 1.28, -0.2, -1.2);                                        // finger gun
      break;
    }
    case 'brick': { // BRICK: walking furnace. Cube head, angry brow, glowing eyes, grey jaw with teeth, brown pauldrons,
      //             orange hazard gauntlets, red plate torso with bolts, brown belt + gold buckle, black boots
      const grey = 0x5e6166, steel = 0x9a9ea6;
      for (const s of [-1, 1]) {
        add(GEO.box, k.shoe, 0.26, 0.17, 0.36, s * 0.19, 0.09, -0.03);                                         // boots
        add(GEO.box, 0x15151a, 0.27, 0.04, 0.37, s * 0.19, 0.01, -0.03, 0, 0, 0, 0, false);
        add(GEO.box, k.accent, 0.22, 0.22, 0.24, s * 0.19, 0.3, 0);                                            // shins
        add(GEO.sphere, grey, 0.15, 0.13, 0.15, s * 0.19, 0.44, 0);                                            // knees
        add(GEO.box, k.accent, 0.16, 0.12, 0.08, s * 0.19, 0.46, -0.12);
        add(GEO.box, k.accent, 0.22, 0.18, 0.24, s * 0.19, 0.58, 0);                                           // thighs
      }
      add(GEO.box, k.accent, 0.66, 0.13, 0.44, 0, 0.71, 0);                                                    // belt
      add(GEO.box, k.extra === 0x5ff2ff ? 0xe0b030 : k.extra, 0.16, 0.11, 0.04, 0, 0.71, -0.23, 0, 0, 0, 0.3); // gold buckle
      add(GEO.box, grey, 0.58, 0.1, 0.4, 0, 0.81, 0);
      add(GEO.box, k.body, 0.86, 0.56, 0.58, 0, 1.1, 0);                                                       // torso
      add(GEO.box, 0xa0281f, 0.7, 0.02, 0.02, 0, 1.12, -0.3, 0, 0, 0, 0, false);                               // plate seams
      add(GEO.box, 0xa0281f, 0.02, 0.5, 0.02, 0, 1.1, -0.3, 0, 0, 0, 0, false);
      for (const x of [-0.32, 0.32]) for (const y of [0.9, 1.3]) add(GEO.cyl, steel, 0.06, 0.03, 0.06, x, y, -0.3, Math.PI / 2, 0, 0, 0, false); // bolts
      for (let i = 0; i < 3; i++) add(GEO.box, 0x6e1a14, 0.1, 0.02, 0.02, -0.33, 1.05 + i * 0.04, -0.3, 0, 0, 0, 0, false); // vent
      for (const s of [-1, 1]) {
        add(GEO.box, k.accent, 0.38, 0.32, 0.5, s * 0.55, 1.32, 0, 0, 0, s * -0.2);                            // pauldrons
        add(GEO.cyl, steel, 0.08, 0.03, 0.08, s * 0.6, 1.42, -0.25, Math.PI / 2, 0, 0, 0, false);
        add(GEO.sphere, grey, 0.2, 0.2, 0.2, s * 0.5, 1.12, 0);                                                // shoulder joint
        add(GEO.box, k.body, 0.18, 0.22, 0.2, s * 0.56, 0.98, 0);                                              // upper arm
        add(GEO.box, k.glove, 0.36, 0.34, 0.38, s * 0.6, 0.72, -0.02);                                         // gauntlet
        for (let i = 0; i < 4; i++) add(GEO.box, i % 2 ? 0x1a1a1a : 0xffd23a, 0.06, 0.04, 0.02, s * 0.6 + (i - 1.5) * 0.065, 0.84, -0.22, 0, 0, 0.6, 0, false); // hazard stripes
        add(GEO.box, k.glove, 0.32, 0.2, 0.34, s * 0.6, 0.46, -0.04);                                          // fist
        for (let i = 0; i < 4; i++) add(GEO.box, 0xc27420, 0.06, 0.07, 0.06, s * 0.6 + (i - 1.5) * 0.075, 0.5, -0.22, 0, 0, 0, 0, false); // knuckles
      }
      for (const s of [-1, 1]) limbTo(GEO.limb, steel, 0.035, s * 0.16, 1.52, 0.08, s * 0.38, 1.4, 0.05);       // hoses
      add(GEO.box, k.body, 0.46, 0.42, 0.44, 0, 1.6, 0);                                                       // cube head
      add(GEO.box, grey, 0.4, 0.14, 0.2, 0, 1.43, -0.14);                                                      // jaw
      add(GEO.box, 0xf0ead8, 0.3, 0.06, 0.02, 0, 1.46, -0.24, 0, 0, 0, 0, false);                              // teeth
      for (let i = 0; i < 6; i++) add(GEO.box, 0x6a6458, 0.005, 0.06, 0.025, -0.125 + i * 0.05, 1.46, -0.245, 0, 0, 0, 0, false);
      for (const s of [-1, 1]) add(GEO.box, 0x3a2418, 0.18, 0.07, 0.06, s * 0.1, 1.71, -0.22, 0, 0, s * 0.35); // angry brow
      glowEyes(1.64, -0.22, 0.1, 0.09, 0.05, k.extra, 0.2);
      add(GEO.cyl, steel, 0.14, 0.05, 0.14, -0.24, 1.62, 0, 0, 0, Math.PI / 2);                               // side bolt
      break;
    }
    case 'puff': { // SPROING: teal cloud-bot. Gold seams, huge cyan eyes, blush, gold-trimmed angel wings, spring antenna + legs,
      //             springy boots, green tube arms with white gloves
      for (const s of [-1, 1]) {
        coil(s * 0.14, 0.2, 0.52, 0.09, s > 0 ? k.accent : 0xa0a6b0, 6);                                       // spring legs
        add(GEO.capsule, k.shoe, 0.17, 0.08, 0.17, s * 0.15, 0.17, -0.03, Math.PI / 2);                       // boots
        add(GEO.box, 0x9ef06a, 0.12, 0.05, 0.1, s * 0.15, 0.2, -0.12, 0, 0, 0, 0, false);
        add(GEO.cyl, k.accent, 0.18, 0.03, 0.18, s * 0.15, 0.25, -0.02);
        coil(s * 0.15, 0.0, 0.11, 0.1, k.accent, 2);                                                           // spring soles
      }
      add(GEO.sphere, k.body, 0.82, 0.74, 0.74, 0, 0.92, 0);                                                   // cloud body
      for (const [x, y, z, r] of [[-0.34, 1.08, 0.04, 0.38], [0.34, 1.08, 0.04, 0.38], [0, 1.26, 0.08, 0.44], [-0.36, 0.72, 0.06, 0.32], [0.36, 0.72, 0.06, 0.32], [0, 0.6, 0.02, 0.36]])
        add(GEO.sphere, k.body, r, r, r, x, y, z);
      add(GEO.torus, k.accent, 0.62, 0.62, 0.12, 0, 1.16, 0.0, Math.PI / 2 - 0.15, 0, 0, 0.2, false);          // gold seam band
      eyes(0.98, -0.36, 0.13, 0.18, 0xffffff, 0x1fb8d8);
      for (const s of [-1, 1]) add(GEO.sphere, 0xff9a9a, 0.11, 0.06, 0.04, s * 0.24, 0.84, -0.37, 0, 0, 0, 0.1, false); // blush
      add(SMILE, 0x1d5a5a, 0.12, 0.08, 0.05, 0, 0.86, -0.39, 0, 0, Math.PI, 0, false);                      // smile
      for (const s of [-1, 1]) {                                                                               // wings
        add(GEO.box, k.accent, 0.08, 0.16, 0.06, s * 0.4, 1.28, 0.16, 0, 0, s * -0.5);
        for (let i = 0; i < 4; i++) add(GEO.sphere, k.extra, 0.3 - i * 0.05, 0.08, 0.14, s * (0.52 + i * 0.07), 1.4 - i * 0.06, 0.2, 0.2, 0, s * (0.9 - i * 0.25));
      }
      coil(0, 1.47, 1.68, 0.07, k.accent, 4);                                                                  // spring antenna
      add(GEO.cyl, k.accent, 0.1, 0.03, 0.1, 0, 1.46, 0.02);
      add(GEO.sphere, 0xffd23a, 0.1, 0.1, 0.1, 0, 1.74, 0, 0, 0, 0, 0.6);
      for (const s of [-1, 1]) {                                                                               // arms
        add(GEO.cyl, k.accent, 0.1, 0.05, 0.1, s * 0.42, 0.98, -0.02, 0, 0, Math.PI / 2);
        limbTo(GEO.limb, 0x8fdc7a, 0.06, s * 0.44, 0.98, -0.02, s * 0.56, 0.82, -0.08);
        add(GEO.sphere, k.glove, 0.13, 0.13, 0.13, s * 0.57, 0.8, -0.09);
        add(GEO.cyl, k.accent, 0.12, 0.04, 0.12, s * 0.56, 0.87, -0.08);
      }
      break;
    }
    case 'robot': { // NOVA: purple-and-gunmetal jet trooper. Black helmet, glowing teal eyes, orange flame hair, star emblem,
      //             teal gauntlets + shins, gold twin thrusters
      const gun = 0x5a5f6a, light = 0x8a8f9a, dark = 0x24262c;
      for (const s of [-1, 1]) {
        add(GEO.box, gun, 0.18, 0.13, 0.3, s * 0.13, 0.07, -0.03);                                            // boots
        add(GEO.box, k.accent, 0.19, 0.025, 0.31, s * 0.13, 0.01, -0.03, 0, 0, 0, 0.9, false);               // glow soles
        add(GEO.box, light, 0.14, 0.26, 0.15, s * 0.13, 0.3, 0);                                               // shins
        add(GEO.box, k.accent, 0.12, 0.2, 0.06, s * 0.13, 0.3, -0.09);
        add(GEO.sphere, dark, 0.11, 0.11, 0.11, s * 0.13, 0.46, 0);
        add(GEO.box, gun, 0.16, 0.22, 0.17, s * 0.13, 0.6, 0);                                                 // thighs
      }
      add(GEO.box, k.body, 0.36, 0.16, 0.26, 0, 0.74, 0);                                                      // pelvis
      add(GEO.box, k.body, 0.14, 0.12, 0.06, 0, 0.7, -0.14);
      add(GEO.box, dark, 0.26, 0.16, 0.22, 0, 0.87, 0);                                                        // ribs
      for (let i = 0; i < 3; i++) add(GEO.box, k.body, 0.24, 0.025, 0.03, 0, 0.82 + i * 0.045, -0.11, 0, 0, 0, 0, false);
      add(GEO.box, k.body, 0.5, 0.3, 0.32, 0, 1.08, 0);                                                        // chest
      add(GEO.cyl, dark, 0.17, 0.03, 0.17, 0, 1.08, -0.17, Math.PI / 2);                                       // emblem
      add(GEO.box, k.accent, 0.03, 0.14, 0.02, 0, 1.08, -0.19, 0, 0, 0, 1, false);
      add(GEO.box, k.accent, 0.14, 0.03, 0.02, 0, 1.08, -0.19, 0, 0, 0, 1, false);
      add(GEO.box, 0xffffff, 0.05, 0.05, 0.02, 0, 1.08, -0.195, 0, 0, Math.PI / 4, 1, false);
      for (const s of [-1, 1]) add(GEO.box, k.accent, 0.06, 0.02, 0.02, s * 0.15, 1.18, -0.17, 0, 0, 0, 0.9, false);
      for (const s of [-1, 1]) {
        add(GEO.cyl, 0xd9a43a, 0.1, 0.22, 0.1, s * 0.12, 1.02, 0.22);                                          // gold thrusters
        add(GEO.cone, k.extra, 0.08, 0.16, 0.08, s * 0.12, 0.84, 0.22, Math.PI, 0, 0, 1, false);              // flames
        add(GEO.sphere, light, 0.28, 0.2, 0.3, s * 0.34, 1.18, 0);                                             // shoulder pads
        add(GEO.box, gun, 0.2, 0.1, 0.26, s * 0.36, 1.26, 0, 0, 0, s * -0.25);
        add(GEO.sphere, dark, 0.12, 0.12, 0.12, s * 0.33, 1.06, 0);
        limbTo(GEO.limb, light, 0.09, s * 0.36, 1.04, 0, s * 0.42, 0.84, 0);                                   // upper arm
        add(GEO.box, k.accent, 0.15, 0.22, 0.16, s * 0.43, 0.72, 0);                                           // teal gauntlet
        add(GEO.box, 0xbffff4, 0.02, 0.14, 0.02, s * 0.43 - s * 0.075, 0.72, -0.05, 0, 0, 0, 1, false);       // glow strip
        add(GEO.box, gun, 0.12, 0.12, 0.13, s * 0.43, 0.56, -0.01);                                            // fists
      }
      add(GEO.cyl, dark, 0.11, 0.08, 0.11, 0, 1.27, 0);                                                        // neck
      add(GEO.sphere, dark, 0.34, 0.36, 0.34, 0, 1.46, 0);                                                     // helmet
      add(GEO.box, dark, 0.3, 0.12, 0.2, 0, 1.36, -0.08);                                                      // jaw guard
      add(GEO.box, 0x08090c, 0.26, 0.12, 0.04, 0, 1.47, -0.16);                                                // visor
      glowEyes(1.48, -0.18, 0.07, 0.08, 0.045, k.accent, 0.3);
      for (const s of [-1, 1]) { add(GEO.cyl, gun, 0.12, 0.06, 0.12, s * 0.17, 1.46, 0, 0, 0, Math.PI / 2); add(GEO.cyl, k.accent, 0.05, 0.065, 0.05, s * 0.17, 1.46, 0, 0, 0, Math.PI / 2, 1, false); }
      for (const [x, z, rx, rz, h] of [[0, -0.06, -0.3, 0, 0.3], [-0.08, 0.02, 0.4, 0.5, 0.26], [0.08, 0.02, 0.4, -0.5, 0.24], [0, 0.08, 0.9, 0, 0.28], [-0.12, -0.02, -0.1, 0.9, 0.18]])
        add(GEO.cone, k.extra, 0.13, h, 0.13, x, 1.66, z, rx, 0, rz, 0.2);                                     // flame hair
      add(GEO.limb, light, 0.015, 0.14, 0.015, 0.09, 1.68, 0.03);                                              // antenna
      add(GEO.sphere, k.extra, 0.04, 0.04, 0.04, 0.09, 1.76, 0.03, 0, 0, 0, 1, false);
      add(GEO.cyl, k.accent, 0.4, 0.02, 0.4, 0, 0.02, 0, 0, 0, 0, 1, false);                                   // hover glow
      break;
    }
    case 'ninja': { // KAI: lizard ninja. Teal scales, dark hood + horns, red mask, yellow slit eyes, red scarf tails, dark armour,
      //             crossed straps, green tabard, red leg wraps, tail, kunai in hand
      const skin = k.extra2 || 0x3fae9a, red = k.extra, leather = 0x5a3a22, green = 0x2f5a3a;
      for (const s of [-1, 1]) {
        add(GEO.box, k.shoe, 0.15, 0.1, 0.26, s * 0.14, 0.05, -0.03);                                         // tabi boots
        add(GEO.capsule, k.shoe, 0.13, 0.1, 0.13, s * 0.14, 0.18, 0);
        for (let i = 0; i < 2; i++) add(GEO.cyl, red, 0.145, 0.035, 0.145, s * 0.14, 0.17 + i * 0.07, 0);    // red wraps
        add(GEO.capsule, k.accent, 0.17, 0.16, 0.17, s * 0.13, 0.43, 0);                                       // baggy pants
        add(GEO.box, 0x1a1a1e, 0.1, 0.1, 0.05, s * 0.13, 0.42, -0.09, 0, 0, 0, 0, false);                     // knee guards
      }
      // tail: tapering segments curling behind
      { let px = -0.05, py = 0.62, pz = 0.12;
        for (let i = 0; i < 6; i++) { const nx = px - 0.06, ny = py - 0.08 - i * 0.01, nz = pz + 0.12 - i * 0.012; limbTo(GEO.limb, skin, 0.13 - i * 0.018, px, py, pz, nx, ny, nz); add(GEO.sphere, skin, 0.13 - i * 0.018, 0.13 - i * 0.018, 0.13 - i * 0.018, nx, ny, nz); px = nx; py = ny; pz = nz; }
        add(GEO.cyl, red, 0.12, 0.04, 0.12, -0.1, 0.56, 0.2, 0.9); }
      add(GEO.capsule, k.body, 0.32, 0.22, 0.26, 0, 0.92, 0);                                                  // torso
      add(GEO.box, green, 0.18, 0.32, 0.03, 0, 0.6, -0.13);                                                    // tabard
      add(GEO.box, red, 0.36, 0.07, 0.29, 0, 0.74, 0);                                                         // sash
      add(GEO.box, red, 0.06, 0.2, 0.03, 0.16, 0.64, -0.12, 0, 0, 0.25);
      add(GEO.box, 0xc8a040, 0.06, 0.05, 0.02, 0, 0.74, -0.15, 0, 0, Math.PI / 4, 0.3, false);               // buckle
      for (const s of [-1, 1]) add(GEO.box, leather, 0.04, 0.42, 0.02, 0, 0.98, -0.14, 0, 0, s * 0.62, 0, false); // crossed straps
      add(GEO.box, leather, 0.07, 0.07, 0.06, -0.13, 0.72, -0.13, 0, 0, 0, 0, false);                         // pouch
      for (const s of [-1, 1]) add(GEO.cone, 0xbfc4d6, 0.04, 0.1, 0.02, -0.06 + s * 0.03, 0.66, -0.15, Math.PI, 0, s * 0.2, 0.2, false); // kunai on belt
      add(GEO.box, 0x6a4a2a, 0.04, 0.4, 0.04, 0.12, 0.98, 0.15, 0, 0, -0.5);                                  // sword hilt on back
      for (const s of [-1, 1]) {                                                                              // shoulder armour
        add(GEO.box, k.body, 0.18, 0.08, 0.2, s * 0.22, 1.12, 0, 0, 0, s * -0.4);
        add(GEO.box, red, 0.18, 0.02, 0.2, s * 0.24, 1.08, 0, 0, 0, s * -0.4, 0, false);
      }
      // arms: right hand forward with the kunai, left claw up
      limbTo(GEO.limb, skin, 0.08, -0.22, 1.06, 0, -0.34, 0.86, -0.05); limbTo(GEO.limb, k.body, 0.1, -0.34, 0.86, -0.05, -0.3, 0.7, -0.18);
      add(GEO.cyl, red, 0.11, 0.04, 0.11, -0.32, 0.77, -0.11, 0.6);
      add(GEO.sphere, k.glove, 0.1, 0.1, 0.1, -0.3, 0.67, -0.2);
      add(GEO.box, 0xc8ccd8, 0.03, 0.03, 0.34, -0.3, 0.64, -0.38, 0.3, 0, 0, 0.2);                            // kunai blade
      add(GEO.torus, 0x9a9ea6, 0.06, 0.06, 0.06, -0.3, 0.7, -0.14);
      limbTo(GEO.limb, skin, 0.08, 0.22, 1.06, 0, 0.36, 0.92, -0.02); limbTo(GEO.limb, k.body, 0.1, 0.36, 0.92, -0.02, 0.32, 1.12, -0.1);
      add(GEO.sphere, skin, 0.09, 0.09, 0.09, 0.31, 1.18, -0.12);
      for (let i = 0; i < 3; i++) add(GEO.cone, 0xe8e2c8, 0.02, 0.06, 0.02, 0.28 + i * 0.03, 1.24, -0.14, 0, 0, 0.2 - i * 0.2, 0, false); // claws
      // head
      add(GEO.sphere, k.body, 0.38, 0.38, 0.38, 0, 1.36, 0.03);                                               // hood
      add(GEO.sphere, skin, 0.27, 0.27, 0.3, 0, 1.34, -0.06);                                                 // lizard face
      add(GEO.box, red, 0.26, 0.12, 0.16, 0, 1.27, -0.15, 0.2);                                               // mask
      for (const s of [-1, 1]) {
        add(GEO.sphere, 0xffc21a, 0.07, 0.05, 0.03, s * 0.065, 1.39, -0.19, 0, 0, s * -0.25, 0.4, false);    // yellow eyes
        add(GEO.box, 0x16121f, 0.01, 0.045, 0.02, s * 0.065, 1.39, -0.205, 0, 0, 0, 0, false);              // slit pupils
        add(GEO.box, k.body, 0.1, 0.03, 0.04, s * 0.07, 1.43, -0.19, 0, 0, s * -0.3, 0, false);             // brow shadow
        add(GEO.cone, skin, 0.05, 0.12, 0.05, s * 0.15, 1.5, -0.04, 0, 0, s * -0.7);                          // horns through the hood
      }
      add(GEO.torus, red, 0.32, 0.32, 0.4, 0, 1.17, 0, Math.PI / 2);                                          // scarf
      add(GEO.box, red, 0.06, 0.05, 0.55, -0.16, 1.24, 0.34, 0.2, -0.6, 0.3);                                 // scarf tails
      add(GEO.box, red, 0.05, 0.04, 0.4, -0.08, 1.2, 0.3, 0.5, -0.3, -0.2);
      break;
    }
    case 'mako': { // MAKO: a bright reef-runner suit, oversized wave goggles, and finned sneakers.
      legs(0.42, 0.065, 0.14, k.body, k.shoe, 0.95);
      for (const side of [-1, 1]) {
        add(GEO.cone, k.extra, 0.09, 0.34, 0.09, side * 0.14, 0.2, 0.12, -Math.PI / 2, 0, side * 0.08);
        add(GEO.box, k.accent, 0.13, 0.12, 0.04, side * 0.23, 0.82, -0.2, 0, 0, side * -0.18);
      }
      add(GEO.capsule, k.body, 0.34, 0.34, 0.29, 0, 0.94, 0);
      add(GEO.box, k.extra, 0.28, 0.11, 0.08, 0, 0.92, -0.27, 0, 0, Math.PI / 4, 0.2);
      add(GEO.box, k.accent, 0.34, 0.05, 0.31, 0, 0.7, 0.02);
      add(GEO.box, k.extra, 0.12, 0.44, 0.04, -0.27, 0.96, 0.05, 0, 0, 0.5);
      add(GEO.box, k.extra, 0.12, 0.44, 0.04, 0.27, 0.96, 0.05, 0, 0, -0.5);
      arms(1.08, 0.22, 0.38, 0.06, k.body, k.glove, 0.1, 0.2, k.accent);
      add(GEO.sphere, k.accent, 0.33, 0.34, 0.3, 0, 1.48, 0);
      add(GEO.sphere, k.body, 0.3, 0.2, 0.29, 0, 1.68, 0.01);
      add(GEO.torus, k.extra, 0.255, 0.12, 0.06, 0, 1.51, -0.25, 0, 0, 0, 0.25);
      for (const side of [-1, 1]) {
        add(GEO.box, 0x153640, 0.12, 0.1, 0.07, side * 0.12, 1.5, -0.28, 0, 0, side * 0.08);
        add(GEO.sphere, 0xa9ffff, 0.035, 0.035, 0.02, side * 0.12, 1.5, -0.32, 0, 0, 0, 0.7, false);
      }
      add(GEO.box, k.extra2, 0.24, 0.07, 0.12, 0, 1.3, 0.06, 0, 0, 0, 0.2);
      add(SMILE, 0x173847, 0.09, 0.04, 0.03, 0, 1.38, -0.28, 0, 0, Math.PI, 0, false);
      break;
    }
    case 'whirl': { // WHIRL: small tinkerer with flight goggles and a twin-rotor pack on the back
      legs(0.36, 0.055, 0.12, k.body, k.shoe, 1.05);
      add(GEO.capsule, k.body, 0.3, 0.3, 0.26, 0, 0.82, 0);
      add(GEO.sphere, k.accent, 0.22, 0.24, 0.1, 0, 0.82, -0.1);                              // cream belly
      add(GEO.box, k.extra2, 0.34, 0.05, 0.28, 0, 0.66, 0);                                    // tool belt
      for (const s of [-1, 1]) add(GEO.box, 0x9aa3b0, 0.05, 0.08, 0.04, s * 0.12, 0.64, -0.14);
      arms(1.02, 0.15, 0.3, 0.04, k.body, k.glove, 0.1, 0.3);
      add(GEO.sphere, k.body, 0.4, 0.38, 0.36, 0, 1.3, 0);                                     // big head
      add(GEO.sphere, k.accent, 0.28, 0.2, 0.12, 0, 1.24, -0.14);                              // muzzle
      for (const s of [-1, 1]) add(GEO.cone, k.body, 0.12, 0.2, 0.08, s * 0.15, 1.54, 0, 0, 0, s * -0.3);   // pointy ears
      eyes(1.33, -0.16, 0.08, 0.09);
      add(GEO.box, 0x3a3020, 0.4, 0.05, 0.05, 0, 1.43, -0.12);                                 // goggle strap
      for (const s of [-1, 1]) add(GEO.cyl, k.extra, 0.09, 0.05, 0.09, s * 0.08, 1.45, -0.17, Math.PI / 2, 0, 0, 0.5);
      add(SMILE, 0x4a2010, 0.06, 0.03, 0.02, 0, 1.2, -0.2, 0, 0, Math.PI, 0, false);
      add(GEO.box, 0x6a7380, 0.24, 0.3, 0.12, 0, 0.9, 0.2);                                    // rotor pack
      for (const s of [-1, 1]) {
        add(GEO.cyl, 0x444a55, 0.03, 0.3, 0.03, s * 0.12, 1.15, 0.24);
        const r = add(GEO.box, k.extra, 0.5, 0.015, 0.06, s * 0.12, 1.3, 0.24, 0, s * 0.6, 0, 0.3); r.userData.spin = s;
      }
      break;
    }
    case 'sable': { // SABLE: masked treasure thief, wing-cape panels, gem belt, tall heeled boots
      legs(0.46, 0.05, 0.11, k.body, k.shoe, 0.95);
      for (const s of [-1, 1]) add(GEO.box, k.shoe, 0.1, 0.24, 0.12, s * 0.11, 0.2, 0);          // tall boots
      add(GEO.capsule, k.body, 0.27, 0.32, 0.24, 0, 0.92, 0);
      add(GEO.box, k.accent, 0.24, 0.16, 0.06, 0, 1.0, -0.12, 0, 0, 0, 0.1);                   // chest panel
      add(GEO.box, k.extra2, 0.3, 0.04, 0.26, 0, 0.72, 0, 0, 0, 0, 0.3);
      add(GEO.sphere, k.extra2, 0.06, 0.06, 0.04, 0, 0.72, -0.14, 0, 0, 0, 0.8, false);         // belt gem
      arms(1.06, 0.14, 0.32, 0.036, k.body, k.glove, 0.09, 0.28);
      for (const s of [-1, 1]) add(GEO.box, k.extra, 0.5, 0.5, 0.02, s * 0.32, 1.0, 0.18, 0.2, s * 0.5, s * -0.25, 0.15);   // wing-cape
      add(GEO.sphere, k.accent, 0.34, 0.34, 0.32, 0, 1.36, 0);                                 // head
      add(GEO.sphere, k.body, 0.36, 0.2, 0.33, 0, 1.47, 0.02);                                 // hood/hair
      for (const s of [-1, 1]) add(GEO.cone, k.body, 0.14, 0.26, 0.06, s * 0.14, 1.6, 0.02, 0, 0, s * -0.4);   // big ears
      add(GEO.box, 0x16121f, 0.34, 0.08, 0.04, 0, 1.39, -0.15);                                // thief mask
      glowEyes(1.39, -0.18, 0.075, 0.05, 0.035, k.extra2, 0.2);
      add(SMILE, 0x4a1d29, 0.05, 0.025, 0.02, 0, 1.27, -0.16, 0, 0, Math.PI, 0, false);
      break;
    }
    case 'umbra': { // UMBRA: angular charcoal striker: visor, crimson stripes, swept shoulder fins, hover skates
      legs(0.44, 0.055, 0.12, k.body, k.shoe, 1);
      for (const s of [-1, 1]) {
        add(GEO.box, k.shoe, 0.15, 0.1, 0.32, s * 0.12, 0.06, -0.03);                          // skates
        add(GEO.cyl, k.extra, 0.1, 0.03, 0.1, s * 0.12, 0.0, 0.08, 0, 0, 0, 1, false);          // hover glow
        add(GEO.box, k.accent, 0.06, 0.3, 0.02, s * 0.12, 0.42, -0.06, 0, 0, 0, 0.4);          // leg stripes
      }
      add(GEO.capsule, k.body, 0.28, 0.32, 0.25, 0, 0.94, 0);
      add(GEO.box, k.accent, 0.06, 0.32, 0.03, 0, 0.96, -0.13, 0, 0, 0, 0.5);
      add(GEO.box, k.extra2, 0.08, 0.08, 0.03, 0, 1.08, -0.14, 0, 0, Math.PI / 4, 0.6);         // chest gem
      arms(1.08, 0.15, 0.32, 0.04, k.body, k.glove, 0.1, 0.25, k.accent);
      for (const s of [-1, 1]) add(GEO.cone, k.accent, 0.08, 0.34, 0.06, s * 0.24, 1.22, 0.06, -0.6, 0, s * -1.1);   // shoulder fins
      add(GEO.sphere, k.body, 0.34, 0.34, 0.33, 0, 1.4, 0);
      for (let i = 0; i < 4; i++) add(GEO.cone, k.body, 0.1, 0.3, 0.08, (i - 1.5) * 0.08, 1.48 + (i % 2) * 0.04, 0.2, -1.1 - i * 0.05, 0, 0);   // swept-back head fins
      add(GEO.box, k.extra, 0.3, 0.07, 0.04, 0, 1.42, -0.16, 0, 0, 0, 1, false);                // visor
      break;
    }
    case 'bastion': { // BASTION: hulking olive war machine, cannon forearms, one big visor, back stacks
      for (const s of [-1, 1]) {
        add(GEO.box, k.shoe, 0.26, 0.18, 0.4, s * 0.2, 0.09, -0.04);
        add(GEO.box, k.body, 0.16, 0.44, 0.18, s * 0.2, 0.42, 0);
        add(GEO.box, k.accent, 0.2, 0.14, 0.22, s * 0.2, 0.66, 0);
      }
      add(GEO.box, k.body, 0.7, 0.56, 0.48, 0, 1.0, 0);
      add(GEO.box, k.accent, 0.5, 0.2, 0.05, 0, 1.06, -0.25);
      add(GEO.box, k.extra, 0.12, 0.08, 0.03, 0, 1.06, -0.28, 0, 0, 0, 1, false);               // core light
      for (const s of [-1, 1]) {
        add(GEO.box, k.extra2, 0.26, 0.2, 0.32, s * 0.48, 1.24, 0);                            // pauldrons
        add(GEO.box, k.body, 0.14, 0.32, 0.14, s * 0.48, 0.94, 0);
        add(GEO.cyl, k.glove, 0.16, 0.36, 0.16, s * 0.5, 0.7, -0.08, Math.PI / 2);             // cannon forearm
        add(GEO.cyl, 0x111111, 0.1, 0.02, 0.1, s * 0.5, 0.7, -0.27, Math.PI / 2, 0, 0, 0, false);
        add(GEO.cyl, k.accent, 0.12, 0.4, 0.12, s * 0.16, 1.3, 0.3);                           // exhaust stacks
      }
      add(GEO.box, k.accent, 0.34, 0.26, 0.3, 0, 1.42, -0.02);                                 // head
      add(GEO.box, k.extra, 0.26, 0.07, 0.03, 0, 1.45, -0.18, 0, 0, 0, 1, false);               // visor slit
      add(GEO.cyl, k.extra2, 0.02, 0.22, 0.02, 0.12, 1.64, 0.04);                              // antenna
      break;
    }
    case 'grit': { // GRIT: stocky brawler, bandana, bracers, oversized spiked gauntlets, climbing boots
      legs(0.4, 0.075, 0.14, k.accent, k.shoe, 1.15);
      add(GEO.capsule, k.body, 0.42, 0.36, 0.34, 0, 0.92, 0);
      add(GEO.sphere, 0xe8c9a0, 0.3, 0.24, 0.12, 0, 0.94, -0.14);                              // chest
      add(GEO.box, k.extra, 0.44, 0.06, 0.36, 0, 0.7, 0, 0, 0, 0, 0.2);                        // belt
      for (const s of [-1, 1]) {
        add(GEO.limb, k.body, 0.07, 0.34, 0.07, s * 0.3, 0.92, 0, 0, 0, s * 0.35);
        add(GEO.cyl, k.extra2, 0.13, 0.1, 0.13, s * 0.4, 0.74, 0);                             // bracers
        add(GEO.sphere, k.glove, 0.2, 0.2, 0.2, s * 0.43, 0.6, -0.02);                         // big fists
        for (let i = 0; i < 2; i++) add(GEO.cone, 0xdddddd, 0.04, 0.12, 0.04, s * 0.43 + (i - 0.5) * 0.08, 0.6, -0.14, -Math.PI / 2);   // knuckle spikes
      }
      add(GEO.sphere, k.body, 0.38, 0.36, 0.36, 0, 1.36, 0);
      add(GEO.sphere, 0xe8c9a0, 0.24, 0.18, 0.1, 0, 1.28, -0.15);
      add(GEO.box, k.extra2, 0.4, 0.07, 0.38, 0, 1.46, 0);                                     // bandana
      add(GEO.box, k.extra2, 0.06, 0.04, 0.22, 0.1, 1.44, 0.24, 0.4);
      eyes(1.36, -0.16, 0.08, 0.075, 0xffffff, 0x2a5a2a, 0.8);
      for (const s of [-1, 1]) add(GEO.box, 0x3a2010, 0.1, 0.025, 0.02, s * 0.08, 1.42, -0.17, 0, 0, s * 0.3);
      add(SMILE, 0x3a1a10, 0.06, 0.03, 0.02, 0, 1.24, -0.2, 0, 0, Math.PI, 0, false);
      break;
    }
    case 'sword': { // RONIN: twin blades, layered indigo armor, and a red scarf.
      legs(0.42, 0.065, 0.14, k.body, k.shoe, 1);
      add(GEO.box, k.accent, 0.39, 0.16, 0.34, 0, 0.71, 0.02);
      add(GEO.capsule, k.body, 0.34, 0.34, 0.28, 0, 0.96, 0);
      add(GEO.box, k.accent, 0.4, 0.06, 0.31, 0, 0.82, -0.04);
      for (const side of [-1, 1]) {
        add(GEO.box, k.extra2, 0.12, 0.42, 0.24, side * 0.22, 0.92, 0.12, 0, 0, side * 0.08);
        add(GEO.box, k.accent, 0.14, 0.28, 0.17, side * 0.43, 1.12, 0, 0, 0, side * -0.25);
        add(GEO.box, k.glove, 0.12, 0.12, 0.12, side * 0.48, 0.67, -0.13);
        add(GEO.box, k.glove, 0.055, 0.64, 0.035, side * 0.51, 1.04, -0.22, 0, 0, side * -0.2);
        add(GEO.box, k.accent, 0.19, 0.035, 0.085, side * 0.48, 0.76, -0.2, 0, 0, side * 0.08);
        add(GEO.box, 0x4a3028, 0.05, 0.22, 0.05, side * 0.48, 0.62, -0.2, 0, 0, side * -0.12);
      }
      add(GEO.capsule, k.accent, 0.29, 0.29, 0.27, 0, 1.48, 0);
      add(GEO.box, k.extra2, 0.64, 0.07, 0.18, 0, 1.7, 0.03, 0, 0, 0.04);
      add(GEO.box, k.extra2, 0.58, 0.05, 0.2, 0, 1.66, -0.14, 0, 0, -0.03);
      for (const side of [-1, 1]) add(GEO.sphere, k.extra, 0.04, 0.045, 0.02, side * 0.11, 1.51, -0.26, 0, 0, 0, 0.25, false);
      add(GEO.box, k.extra2, 0.12, 0.07, 0.48, -0.18, 1.22, 0.22, 0.32, 0, -0.35);
      break;
    }
    case 'turtle': { // TURTLE (from the user's TURTLE VS BEAN): cowboy hat, sheriff star, revolver, hex shell on the back
      const skin = k.body, dark = 0x3f8a3c, belly = 0xe8d99a, hat = k.extra2;
      for (const s of [-1, 1]) {
        add(GEO.capsule, k.shoe, 0.17, 0.1, 0.17, s * 0.15, 0.08, -0.04, Math.PI / 2);                          // cowboy boots
        add(GEO.cyl, k.shoe, 0.17, 0.16, 0.17, s * 0.15, 0.2, 0);
        add(GEO.box, k.extra, 0.05, 0.05, 0.05, s * 0.15, 0.12, 0.13, 0, 0, Math.PI / 4, 0.3, false);           // spurs
        add(GEO.limb, skin, 0.15, 0.3, 0.15, s * 0.15, 0.42, 0);                                                // legs
      }
      add(GEO.sphere, dark, 0.92, 0.98, 0.56, 0, 0.9, 0.12);                                                    // shell
      add(GEO.torus, 0xc9b060, 0.84, 0.92, 0.5, 0, 0.9, 0.04, 0, 0, 0);                                         // shell rim
      for (const [x, y] of [[0, 0.92], [-0.22, 1.08], [0.22, 1.08], [-0.22, 0.76], [0.22, 0.76], [0, 1.24], [0, 0.6]])
        add(GEO.hex, 0x2f6a2c, 0.23, 0.06, 0.23, x, y, 0.13 + 0.28 * Math.sqrt(Math.max(0, 1 - (x / 0.46) ** 2 - ((y - 0.9) / 0.49) ** 2)), Math.PI / 2 - (y - 0.92) * 1.1, 0, x * -1.4, 0, false);
      add(GEO.sphere, belly, 0.64, 0.8, 0.3, 0, 0.88, -0.1);                                                    // belly plate
      for (let i = 0; i < 3; i++) add(GEO.box, 0xc9b873, 0.42, 0.014, 0.02, 0, 0.72 + i * 0.15, -0.245, 0, 0, 0, 0, false);
      add(GEO.torus, 0x4a2a12, 0.6, 0.38, 0.22, 0, 0.62, -0.02, Math.PI / 2);                                   // gun belt
      add(GEO.box, k.extra, 0.1, 0.08, 0.03, 0, 0.62, -0.24, 0, 0, 0, 0.3);                                     // buckle
      add(GEO.box, 0x5a3416, 0.08, 0.2, 0.12, 0.33, 0.55, -0.03, 0.15);                                         // holster
      add(GEO.cyl, 0xc93a2b, 0.055, 0.2, 0.055, -0.3, 0.6, -0.12, 0.1, 0, 0.2); add(GEO.cyl, 0xc93a2b, 0.055, 0.2, 0.055, -0.36, 0.6, -0.08, 0.1, 0, 0.2); // dynamite
      for (let i = 0; i < 5; i++) add(GEO.cone, k.extra, 0.05, 0.075, 0.02, -0.16 + Math.sin(i * 1.2566) * 0.045, 1.06 + Math.cos(i * 1.2566) * 0.045, -0.255, 0, 0, -i * 1.2566, 0.4, false); // sheriff star
      add(GEO.sphere, k.extra, 0.07, 0.07, 0.02, -0.16, 1.06, -0.255, 0, 0, 0, 0.4, false);
      arms(1.06, 0.36, 0.4, 0.11, skin, k.glove, 0.15, 0.35);
      add(GEO.cyl, 0x4a4a52, 0.045, 0.26, 0.045, 0.5, 0.68, -0.16, Math.PI / 2); add(GEO.cyl, 0x2b2b31, 0.075, 0.09, 0.075, 0.5, 0.68, -0.05, Math.PI / 2); // revolver
      add(GEO.cyl, skin, 0.17, 0.24, 0.17, 0, 1.3, -0.05, -0.2);                                                // neck
      add(GEO.torus, 0xc33a34, 0.27, 0.27, 0.24, 0, 1.24, -0.03, Math.PI / 2);                                  // bandana
      add(GEO.cone, 0xc33a34, 0.2, 0.18, 0.05, 0, 1.15, -0.2, Math.PI);
      add(GEO.sphere, skin, 0.42, 0.4, 0.42, 0, 1.5, -0.07);                                                    // head
      add(GEO.sphere, 0x8ad884, 0.3, 0.2, 0.2, 0, 1.42, -0.2);                                                  // snout
      for (const s of [-1, 1]) add(GEO.sphere, 0x2c5a2a, 0.022, 0.022, 0.02, s * 0.045, 1.46, -0.295, 0, 0, 0, 0, false);
      eyes(1.55, -0.24, 0.095, 0.12, 0xffffff, 0x1c2410, 0.8);
      for (const s of [-1, 1]) add(GEO.box, 0x2f6a2c, 0.12, 0.03, 0.03, s * 0.095, 1.61, -0.26, 0, 0, s * 0.28);  // squinting brow
      add(GEO.box, 0x2c5a2a, 0.15, 0.014, 0.02, 0.015, 1.38, -0.295, 0, 0, 0.12, 0, false);
      add(GEO.cyl, 0xd9c36a, 0.012, 0.2, 0.012, 0.13, 1.38, -0.34, 1.1, 0, -0.5, 0, false);                     // hay stalk
      add(GEO.cyl, hat, 0.72, 0.035, 0.6, 0, 1.68, -0.05);                                                      // hat brim, curled sides
      for (const s of [-1, 1]) add(GEO.box, hat, 0.04, 0.09, 0.42, s * 0.34, 1.72, -0.05, 0, 0, s * -0.35);
      add(GEO.cyl, hat, 0.36, 0.22, 0.36, 0, 1.8, -0.05); add(GEO.sphere, hat, 0.36, 0.12, 0.36, 0, 1.91, -0.05);
      add(GEO.box, 0x7a4a22, 0.05, 0.05, 0.3, 0, 1.96, -0.05, 0, 0, 0, 0, false);                               // crease
      add(GEO.cyl, 0x8d2f2f, 0.375, 0.05, 0.375, 0, 1.73, -0.05);                                               // hat band
      break;
    }
    case 'lucky': { // LUCKY: riverboat card sharp. Waistcoat, bow tie, slicked hair, visor, fan of cards, chip on the belt
      const skin = 0xd89a6a; legs(0.44, 0.075, 0.11, k.accent, k.shoe, 1);
      add(GEO.capsule, k.shoe, 0.33, 0.29, 0.26, 0, 0.92, 0.01); add(GEO.capsule, k.body, 0.35, 0.27, 0.27, 0, 0.88, 0.02);            // shirt + waistcoat
      add(GEO.cone, k.shoe, 0.17, 0.32, 0.05, 0, 1.0, -0.14, Math.PI, 0, 0, 0, false); for (let i = 0; i < 3; i++) add(GEO.sphere, k.extra, 0.028, 0.028, 0.02, 0, 0.88 - i * 0.075, -0.16, 0, 0, 0, 0.4, false);
      for (const s of [-1, 1]) add(GEO.cone, k.extra2, 0.1, 0.13, 0.06, s * 0.055, 1.13, -0.14, 0, 0, s * Math.PI / 2); add(GEO.box, k.extra, 0.36, 0.05, 0.28, 0, 0.68, 0, 0, 0, 0, 0.2);
      add(GEO.cyl, 0xee1030, 0.12, 0.03, 0.12, -0.12, 0.68, -0.16, Math.PI / 2); add(GEO.cyl, 0xffffff, 0.06, 0.035, 0.06, -0.12, 0.68, -0.16, Math.PI / 2, 0, 0, 0, false);     // chip
      arms(1.08, 0.18, 0.33, 0.07, k.shoe, k.glove, 0.11, 0.3, k.extra);
      for (let i = 0; i < 4; i++) { const a = -0.55 + i * 0.36; add(GEO.box, 0xffffff, 0.12, 0.18, 0.008, 0.33 + Math.sin(a) * 0.1, 0.86 + Math.cos(a) * 0.07, -0.13 - i * 0.012, 0, 0, -a); add(GEO.box, i % 2 ? 0xee1030 : 0x160a44, 0.045, 0.045, 0.01, 0.33 + Math.sin(a) * 0.1, 0.86 + Math.cos(a) * 0.07, -0.135 - i * 0.012, 0, 0, Math.PI / 4 - a, 0, false); }
      add(GEO.sphere, skin, 0.33, 0.36, 0.32, 0, 1.4, 0); add(GEO.sphere, 0x2a1a14, 0.36, 0.24, 0.35, 0, 1.51, 0.035); add(GEO.sphere, 0x2a1a14, 0.16, 0.1, 0.16, 0.07, 1.6, -0.09, 0.3, 0, -0.3);   // slick hair + quiff
      eyes(1.42, -0.145, 0.07, 0.085, 0xffffff, 0x14301e, 0.75); add(GEO.box, 0x2a1a14, 0.09, 0.02, 0.02, -0.07, 1.48, -0.16, 0, 0, 0.1); add(GEO.box, 0x2a1a14, 0.09, 0.02, 0.02, 0.075, 1.5, -0.16, 0, 0, 0.35);
      add(GEO.sphere, skin, 0.05, 0.06, 0.06, 0, 1.365, -0.165, 0, 0, 0, 0, false); for (const s of [-1, 1]) add(GEO.cone, 0x2a1a14, 0.025, 0.1, 0.02, s * 0.05, 1.325, -0.165, 0, 0, s * (Math.PI / 2 - 0.25), 0, false); add(SMILE, 0x4a1d29, 0.09, 0.05, 0.02, 0.02, 1.295, -0.15, 0, 0, Math.PI + 0.15, 0, false);
      add(GEO.torus, k.extra2, 0.36, 0.34, 0.12, 0, 1.52, 0, Math.PI / 2, 0, 0, 0.2); add(GEO.cyl, k.extra2, 0.4, 0.015, 0.34, 0, 1.52, -0.13, 0.12, 0, 0, 0.5);                 // dealer's visor
      break;
    }
    case 'trixie': { // TRIXIE: trampolinist. Leotard with a star, huge ponytail on a coil spring, springs for shins, chalky hands
      const skin = 0x8a5a3a; for (const s of [-1, 1]) { add(GEO.limb, skin, 0.075, 0.24, 0.075, s * 0.1, 0.56, 0); add(GEO.sphere, k.extra, 0.1, 0.1, 0.1, s * 0.1, 0.44, 0); coil(s * 0.1, 0.13, 0.4, 0.12, 0xd8dde6, 5); add(GEO.capsule, k.shoe, 0.13, 0.07, 0.13, s * 0.1, 0.06, -0.05, Math.PI / 2); }
      add(GEO.capsule, k.body, 0.27, 0.27, 0.22, 0, 0.9, 0); add(GEO.box, k.accent, 0.08, 0.38, 0.015, 0.085, 0.92, -0.115, 0, 0, -0.25, 0, false); add(GEO.box, k.accent, 0.08, 0.38, 0.015, -0.085, 0.92, -0.115, 0, 0, 0.25, 0, false);
      for (let i = 0; i < 5; i++) add(GEO.cone, k.extra2, 0.065, 0.11, 0.02, Math.sin(i * 1.2566) * 0.055, 1.0 + Math.cos(i * 1.2566) * 0.055, -0.135, 0, 0, -i * 1.2566, 0.5, false);
      add(GEO.torus, k.extra, 0.3, 0.26, 0.2, 0, 0.72, 0, Math.PI / 2); for (const s of [-1, 1]) { limbTo(GEO.limb, skin, 0.055, s * 0.15, 1.08, 0, s * 0.36, 1.0, -0.04); limbTo(GEO.limb, skin, 0.05, s * 0.36, 1.0, -0.04, s * 0.42, 1.26, -0.1); add(GEO.cyl, k.extra, 0.08, 0.05, 0.08, s * 0.41, 1.2, -0.09, -0.2); add(GEO.sphere, k.glove, 0.11, 0.11, 0.11, s * 0.425, 1.31, -0.11); }   // arms up: she's landed it
      add(GEO.sphere, skin, 0.32, 0.33, 0.31, 0, 1.37, 0); add(GEO.sphere, 0x2a1410, 0.35, 0.26, 0.35, 0, 1.46, 0.03); add(GEO.torus, k.extra, 0.35, 0.34, 0.16, 0, 1.45, 0, Math.PI / 2 - 0.12, 0, 0, 0.2);
      add(GEO.torus, k.extra2, 0.12, 0.12, 0.16, 0, 1.56, 0.16, 0.9); for (let i = 0; i < 4; i++) add(GEO.sphere, 0x2a1410, 0.17 - i * 0.015, 0.17 - i * 0.015, 0.17 - i * 0.015, 0, 1.62 - i * i * 0.028 + i * 0.03, 0.22 + i * 0.1); add(GEO.cone, 0x2a1410, 0.1, 0.18, 0.1, 0, 1.36, 0.58, 2.6);
      eyes(1.375, -0.14, 0.075, 0.105, 0xffffff, 0x1a2a4a); for (const s of [-1, 1]) add(GEO.sphere, 0xe07a6a, 0.055, 0.035, 0.02, s * 0.115, 1.31, -0.12, 0, 0, 0, 0, false); add(GEO.sphere, skin, 0.04, 0.035, 0.04, 0, 1.33, -0.16, 0, 0, 0, 0, false); add(SMILE, 0x4a1420, 0.12, 0.09, 0.02, 0, 1.28, -0.135, 0, 0, Math.PI, 0, false);
      break;
    }
    case 'tenpin': { // TENPIN: somebody in a foam pin suit. Face poking out of a hole in the neck, red stripes, one crack with a plaster on it
      legs(0.24, 0.1, 0.13, k.extra2, k.shoe, 1.25); const b = k.body;
      add(GEO.sphere, b, 0.66, 0.86, 0.62, 0, 0.72, 0); add(GEO.sphere, b, 0.56, 0.6, 0.53, 0, 0.98, 0); add(GEO.cyl, b, 0.36, 0.4, 0.35, 0, 1.26, 0); add(GEO.sphere, b, 0.43, 0.5, 0.42, 0, 1.6, 0);   // belly, waist, neck, crown
      for (const y of [1.27, 1.36]) add(GEO.cyl, k.accent, 0.375, 0.045, 0.365, 0, y, 0);
      add(GEO.sphere, 0x05031a, 0.32, 0.28, 0.1, 0, 1.58, -0.17); add(GEO.sphere, 0xe8b088, 0.27, 0.235, 0.12, 0, 1.58, -0.175, 0, 0, 0, 0, false);                  // face hole + face
      eyes(1.6, -0.235, 0.06, 0.075, 0xffffff, 0x1c120c); for (const s of [-1, 1]) add(GEO.box, 0x5a3416, 0.075, 0.02, 0.02, s * 0.06, 1.655, -0.245, 0, 0, s * -0.3); add(GEO.box, 0x4a1420, 0.09, 0.018, 0.015, 0, 1.52, -0.24, 0, 0, 0.1, 0, false);   // the face of someone paid by the hour
      add(GEO.cyl, k.accent, 0.3, 0.02, 0.3, 0, 0.8, -0.3, Math.PI / 2); add(GEO.cyl, 0xffffff, 0.23, 0.025, 0.23, 0, 0.8, -0.303, Math.PI / 2, 0, 0, 0, false); add(GEO.box, k.accent, 0.035, 0.13, 0.03, 0.06, 0.8, -0.31, 0, 0, 0, 0, false); add(GEO.torus, k.accent, 0.075, 0.125, 0.05, -0.035, 0.8, -0.31, 0, 0, 0, 0, false);   // number 10
      add(GEO.box, 0xffc8a0, 0.15, 0.045, 0.02, 0.16, 1.06, -0.235, 0.2, -0.35, 0.6); add(GEO.box, 0xffc8a0, 0.15, 0.045, 0.021, 0.16, 1.06, -0.236, 0.2, -0.35, -0.6);
      arms(1.0, 0.3, 0.3, 0.09, k.extra2, k.glove, 0.17, 0.5); break;
    }
    case 'morel': { // MOREL: a gentleman mushroom. Honeycomb cap, waistcoat of moss, monocle, walking root
      for (const s of [-1, 1]) { add(GEO.limb, k.accent, 0.11, 0.44, 0.11, s * 0.12, 0.35, 0); add(GEO.sphere, k.shoe, 0.2, 0.13, 0.28, s * 0.13, 0.065, -0.04); for (let i = -1; i <= 1; i++) add(GEO.sphere, k.shoe, 0.07, 0.06, 0.08, s * 0.13 + i * 0.06, 0.04, -0.17); }
      add(GEO.capsule, k.body, 0.42, 0.3, 0.38, 0, 0.8, 0); add(GEO.sphere, 0x5a8a3a, 0.45, 0.42, 0.41, 0, 0.7, 0.01); add(GEO.cone, k.body, 0.22, 0.34, 0.06, 0, 0.76, -0.19, Math.PI, 0, 0, 0, false); for (let i = 0; i < 2; i++) add(GEO.sphere, k.extra2, 0.045, 0.045, 0.03, 0, 0.7 - i * 0.09, -0.22, 0, 0, 0, 0, false);
      add(GEO.torus, 0xfff4dc, 0.44, 0.42, 0.34, 0, 1.03, 0, Math.PI / 2); arms(1.0, 0.21, 0.36, 0.075, k.body, k.glove, 0.14, 0.32);
      add(GEO.sphere, k.body, 0.4, 0.38, 0.37, 0, 1.24, 0); eyes(1.27, -0.165, 0.08, 0.09, 0xffffff, 0x2a1a3a, 0.7); add(GEO.torus, k.extra2, 0.13, 0.13, 0.08, 0.08, 1.27, -0.2, 0, 0, 0, 0.3); add(SMILE, 0x5a3a2a, 0.09, 0.05, 0.02, 0, 1.16, -0.18, 0, 0, Math.PI, 0, false); for (const s of [-1, 1]) add(GEO.cone, 0xfff4dc, 0.05, 0.16, 0.04, s * 0.06, 1.19, -0.19, 0, 0, s * (Math.PI / 2 + 0.25));   // monocle + moustache
      add(GEO.sphere, k.accent, 0.62, 0.3, 0.6, 0, 1.44, 0.01); add(GEO.sphere, k.accent, 0.54, 0.52, 0.52, 0, 1.56, 0.01); add(GEO.sphere, k.accent, 0.36, 0.42, 0.35, 0, 1.74, 0.02);
      for (let i = 0; i < 26; i++) { const t = (i + 0.5) / 26, a = i * 2.4, y = 1.42 + t * 0.46, r = 0.3 * Math.sqrt(Math.max(0.04, 1 - t * t * 0.95)); add(GEO.sphere, 0x5a3a24, 0.09, 0.115, 0.07, Math.cos(a) * r, y, 0.01 + Math.sin(a) * r, 0, -a + Math.PI / 2, 0, 0, false); }
      for (const [x, y, z] of [[-0.24, 1.0, 0.12], [0.22, 0.6, 0.15]]) { add(GEO.sphere, k.extra, 0.1, 0.06, 0.1, x, y + 0.05, z, 0, 0, 0, 0.7); add(GEO.cyl, 0xfff4dc, 0.03, 0.06, 0.03, x, y, z); }
      break;
    }
    case 'bean': { // BEAN (from TURTLE VS BEAN): one curved kidney bean with furious eyebrows, stubby feet and a cupcake
      const b = k.body, d = k.accent;
      for (const s of [-1, 1]) {
        add(GEO.sphere, k.shoe, 0.19, 0.11, 0.27, s * 0.13, 0.055, -0.04);
        add(GEO.limb, k.shoe, 0.055, 0.2, 0.055, s * 0.12, 0.18, 0);
      }
      add(GEO.sphere, b, 0.6, 0.66, 0.54, 0.03, 0.54, 0.03);                                                    // lower bulge
      add(GEO.sphere, b, 0.56, 0.6, 0.52, 0.02, 0.78, 0.045);                                                   // waist (bends back)
      add(GEO.sphere, b, 0.62, 0.68, 0.56, 0, 1.04, -0.01);                                                     // head end
      add(GEO.sphere, 0xc88c5c, 0.13, 0.24, 0.05, 0.15, 1.16, -0.24, 0.2, 0, -0.4, 0, false);                   // shine
      add(GEO.sphere, d, 0.1, 0.16, 0.06, -0.24, 0.8, 0.14, 0, 0.6, 0, 0, false);                               // hilum mark
      eyes(1.09, -0.26, 0.105, 0.17, 0xffffff, 0x1c120c);
      for (const s of [-1, 1]) add(GEO.box, 0x4a2814, 0.18, 0.04, 0.04, s * 0.11, 1.225, -0.27, 0, 0, s * 0.42);  // furious brows
      add(SMILE, 0x3a1c0c, 0.15, 0.11, 0.06, 0, 0.94, -0.275, 0, 0, Math.PI, 0, false);
      add(GEO.box, 0xffffff, 0.1, 0.025, 0.015, 0, 0.93, -0.285, 0, 0, 0, 0, false);
      add(GEO.torus, k.extra, 0.6, 0.56, 0.4, 0.01, 0.76, 0.03, Math.PI / 2, 0, 0, 0.1);                         // bandit scarf in frosting pink
      add(GEO.box, k.extra, 0.07, 0.07, 0.34, -0.2, 0.8, 0.36, -0.4, -0.4);
      for (const s of [-1, 1]) { limbTo(GEO.limb, d, 0.055, s * 0.27, 0.82, 0, s * 0.42, 0.68, -0.06); add(GEO.sphere, d, 0.12, 0.12, 0.12, s * 0.44, 0.66, -0.07); }
      add(GEO.cone, 0x43b6cf, 0.15, 0.13, 0.15, 0.45, 0.76, -0.1, Math.PI);                                     // cupcake in hand
      add(GEO.sphere, k.extra, 0.17, 0.11, 0.17, 0.45, 0.85, -0.1); add(GEO.sphere, 0xffa8c8, 0.12, 0.09, 0.12, 0.45, 0.91, -0.1);
      add(GEO.sphere, 0xd32f3c, 0.05, 0.05, 0.05, 0.45, 0.97, -0.1);
      break;
    }
    case 'marcus': { // MARCUS (Bryant-style mascot): a big round plum bean body on chunky white sneakers,
      // round head with ears + swoopy hair cap, huge expressive cartoon eyes and brows, floating oversized mitts
      const skin = k.accent, hair = k.extra2 || 0x16110f;
      for (const side of [-1, 1]) {
        add(GEO.sphere, 0xe9e9f2, 0.24, 0.14, 0.34, side * 0.15, 0.07, -0.03);          // fat white sneakers
        add(GEO.box, 0x2a2a30, 0.22, 0.025, 0.3, side * 0.15, 0.005, -0.03, 0, 0, 0, 0, false);
        add(GEO.box, k.extra, 0.2, 0.03, 0.05, side * 0.15, 0.12, -0.17, 0, 0, 0, 0.3, false);
        add(GEO.capsule, k.body, 0.1, 0.16, 0.1, side * 0.13, 0.22, 0);                  // stubby legs
      }
      const firstBodyPart = g.children.length;
      add(GEO.sphere, k.body, 0.76, 0.72, 0.6, 0, 0.7, 0);                              // BIG bean body
      add(GEO.sphere, 0x6e3a58, 0.6, 0.44, 0.5, 0, 0.74, -0.06);                          // front shade
      add(GEO.box, k.extra, 0.5, 0.05, 0.02, 0, 0.8, -0.3, 0, 0, 0, 0.35, false);          // chest stripe
      add(GEO.box, k.extra, 0.36, 0.05, 0.02, 0, 0.7, -0.31, 0, 0, 0, 0.35, false);
      // floating mitts (no arms, Bryant style)
      for (const side of [-1, 1]) {
        add(GEO.sphere, k.glove, 0.2, 0.2, 0.2, side * 0.52, 0.82, -0.08);
        add(GEO.capsule, k.glove, 0.06, 0.12, 0.06, side * 0.5, 0.97, -0.08, 0, 0, side * 0.4);
        add(GEO.capsule, k.glove, 0.06, 0.12, 0.06, side * 0.56, 0.96, -0.08, 0, 0, side * -0.2);
      }
      // head
      add(GEO.sphere, skin, 0.46, 0.44, 0.42, 0, 1.24, 0);
      for (const side of [-1, 1]) add(GEO.sphere, skin, 0.08, 0.13, 0.08, side * 0.23, 1.25, 0);   // ears
      add(GEO.sphere, hair, 0.48, 0.24, 0.44, 0, 1.4, 0.02);                              // hair cap
      add(GEO.box, hair, 0.42, 0.08, 0.1, 0, 1.4, -0.18, 0.4);                             // swoop front
      for (const side of [-1, 1]) {
        add(GEO.sphere, 0xffffff, 0.15, 0.11, 0.05, side * 0.1, 1.26, -0.2, 0, 0, 0, 0, false);  // big eyes
        add(GEO.sphere, 0x2a140c, 0.065, 0.065, 0.03, side * 0.1, 1.255, -0.225, 0, 0, 0, 0, false);
        add(GEO.sphere, 0xffffff, 0.022, 0.022, 0.01, side * 0.1 + 0.015, 1.27, -0.24, 0, 0, 0, 0, false);
        add(GEO.box, hair, 0.14, 0.03, 0.03, side * 0.1, 1.34, -0.2, 0, 0, side * -0.18);  // brows
        add(GEO.sphere, 0xff7a8a, 0.07, 0.035, 0.02, side * 0.15, 1.18, -0.19, 0, 0, 0, 0, false); // blush
      }
      add(GEO.sphere, skin, 0.05, 0.05, 0.05, 0, 1.2, -0.22);                              // nose
      add(GEO.sphere, 0x4a1d29, 0.12, 0.04, 0.02, 0, 1.12, -0.2, 0, 0, 0, 0, false);       // grin
      add(GEO.box, 0xffffff, 0.09, 0.018, 0.01, 0, 1.13, -0.215, 0, 0, 0, 0, false);
      // the user's own Marcus model (assets/marcus.glb) swaps in for the procedural bean + head once it loads
      g.userData.marcusProcedural = g.children.slice(firstBodyPart).filter((m) => Math.abs(m.position.x) < 0.3);
      attachMarcusModel(g);
      break;
    }
  }
  if (c.hat) {   // outfit headgear, sat on whatever this fighter calls a head
    let top = 0, hw = 0.3; for (const m of g.children) if (m.isMesh && Math.abs(m.position.x) < 0.09) top = Math.max(top, m.position.y + m.scale.y * (m.geometry === GEO.sphere ? 0.5 : 0.45)); for (const m of g.children) if (m.isMesh && Math.abs(m.position.x) < 0.09 && m.position.y > top - 0.35) hw = Math.max(hw, Math.min(0.5, m.scale.x)); if (c.style === 'marcus') { top = 1.6; hw = 0.42; }
    const y = top - 0.03, w = hw, e1 = k.extra, e2 = k.extra2 ?? k.accent;
    ({ visor: () => { add(GEO.torus, k.accent, w * 1.05, w * 1.05, 0.2, 0, y - 0.06, 0, Math.PI / 2); add(GEO.cyl, k.accent, w * 1.1, 0.025, w * 0.9, 0, y - 0.06, -w * 0.5, 0.15); },
      tophat: () => { add(GEO.cyl, 0x16121f, w * 1.5, 0.035, w * 1.5, 0, y, 0); add(GEO.cyl, 0x16121f, w * 0.95, 0.34, w * 0.95, 0, y + 0.18, 0); add(GEO.cyl, e1, w * 0.98, 0.06, w * 0.98, 0, y + 0.06, 0, 0, 0, 0, 0.3); add(GEO.box, 0xffffff, 0.09, 0.13, 0.01, w * 0.3, y + 0.14, -w * 0.45, 0.1, 0, -0.3); },
      sweatband: () => { add(GEO.torus, 0xffffff, w * 1.08, w * 1.08, 0.32, 0, y - 0.09, 0, Math.PI / 2); add(GEO.torus, e1, w * 1.1, w * 1.1, 0.1, 0, y - 0.09, 0, Math.PI / 2); },
      beanie: () => { add(GEO.sphere, k.extra2 ?? k.accent, w * 1.12, 0.3, w * 1.12, 0, y - 0.02, 0); add(GEO.torus, k.accent, w * 1.08, w * 1.08, 0.28, 0, y - 0.07, 0, Math.PI / 2); add(GEO.sphere, 0xffffff, 0.12, 0.12, 0.12, 0, y + 0.17, 0); },
      flame: () => { for (let i = 0; i < 6; i++) { const a = i * 1.047; add(GEO.cone, i % 2 ? 0xff7a1a : 0xffc524, w * 0.45, 0.3 + (i % 3) * 0.07, w * 0.45, Math.cos(a) * w * 0.27, y + 0.09, Math.sin(a) * w * 0.27, Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2, 0.8); } add(GEO.cone, 0xffee8a, w * 0.5, 0.46, w * 0.5, 0, y + 0.16, 0, 0, 0, 0, 0.9); },
      antenna: () => { add(GEO.torus, k.accent, w * 1.05, w * 1.05, 0.2, 0, y - 0.07, 0, Math.PI / 2); for (const s of [-1, 1]) { add(GEO.cyl, 0xd8dde6, 0.018, 0.24, 0.018, s * 0.075, y + 0.08, 0, 0, 0, s * -0.3); add(GEO.sphere, e1, 0.075, 0.075, 0.075, s * 0.11, y + 0.2, 0, 0, 0, 0, 0.9); } },
      snorkel: () => { add(GEO.torus, e2, w * 0.75, 0.2, 0.3, 0, y - 0.03, -w * 0.42, 0.5); add(GEO.box, 0x9ff0ff, w * 0.6, 0.11, 0.02, 0, y - 0.03, -w * 0.44, 0.5, 0, 0, 0.3); add(GEO.torus, 0x18242e, w * 1.05, w * 1.05, 0.16, 0, y - 0.07, 0, Math.PI / 2); add(GEO.cyl, e2, 0.045, 0.34, 0.045, 0.085, y + 0.12, 0.06, 0, 0, -0.12); add(GEO.cyl, 0xff7a1a, 0.05, 0.06, 0.05, 0.105, y + 0.28, 0.06, 0, 0, -0.12); },
      flower: () => { add(GEO.cyl, 0xe8c87a, w * 1.8, 0.03, w * 1.8, 0, y - 0.02, 0); add(GEO.sphere, 0xe8c87a, w * 1.02, 0.28, w * 1.02, 0, y, 0); for (let i = 0; i < 6; i++) add(GEO.sphere, e1, 0.085, 0.085, 0.04, 0.06 + Math.cos(i * 1.047) * 0.07, y + 0.07 + Math.sin(i * 1.047) * 0.07, -w * 0.5); add(GEO.sphere, 0xffe14d, 0.07, 0.07, 0.06, 0.06, y + 0.07, -w * 0.52, 0, 0, 0, 0.4); },
      hardhat: () => { add(GEO.sphere, 0xffc524, w * 1.15, 0.34, w * 1.2, 0, y - 0.02, 0); add(GEO.cyl, 0xffc524, w * 1.3, 0.03, w * 1.45, 0, y - 0.03, -0.03); add(GEO.box, 0xffe88a, 0.06, 0.08, w * 1.0, 0, y + 0.13, 0); add(GEO.cyl, 0xffffff, 0.1, 0.05, 0.1, 0, y + 0.06, -w * 0.6, Math.PI / 2, 0, 0, 0.9); },
      party: () => { add(GEO.cone, e1, w * 0.75, 0.42, w * 0.75, 0, y + 0.17, 0, 0, 0, 0.08); add(GEO.torus, 0xffe14d, w * 0.6, w * 0.6, 0.16, 0, y + 0.08, 0, Math.PI / 2); add(GEO.torus, 0x5bffd8, w * 0.38, w * 0.38, 0.14, -0.01, y + 0.2, 0, Math.PI / 2); add(GEO.sphere, 0xffffff, 0.1, 0.1, 0.1, -0.03, y + 0.39, 0); },
      crown: () => { add(GEO.cyl, 0xffc524, w * 0.95, 0.11, w * 0.95, 0, y + 0.03, 0, 0, 0, 0, 0.35); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.52; add(GEO.cone, 0xffc524, 0.1, 0.17, 0.06, Math.cos(a) * w * 0.42, y + 0.15, Math.sin(a) * w * 0.42, 0, 0, 0, 0.35); add(GEO.sphere, i % 2 ? 0xee1068 : 0x39e6ff, 0.05, 0.05, 0.05, Math.cos(a) * w * 0.49, y + 0.04, Math.sin(a) * w * 0.49, 0, 0, 0, 0.6, false); } } })[c.hat]?.();
  }
  // Turn the existing low-poly pieces into simple procedural joints. Their zero pose is unchanged,
  // while CPUs can now run, brace, jab, and tumble without replacing any character's bespoke model.
  const sourceParts = [...g.children].filter((part) => part.isMesh);
  const makeJoint = (side, pivotY, pivotX, accepts) => {
    const joint = new THREE.Group(); joint.position.set(side * pivotX, pivotY, 0); g.add(joint);
    for (const part of sourceParts) {
      if (part.parent !== g || Math.sign(part.position.x || 0) !== side || !accepts(part.position, part)) continue;
      g.remove(part); part.position.sub(joint.position); joint.add(part);
    }
    return joint;
  };
  const armPivots = [-1, 1].map((side) => makeJoint(side, 1.04, 0.2, (p) => Math.abs(p.x) > 0.16 && p.y >= 0.56 && p.y < 1.44));
  const legPivots = [-1, 1].map((side) => makeJoint(side, 0.68, 0.14, (p) => Math.abs(p.x) > 0.06 && p.y <= 0.68));
  g.userData.animRig = { arms: armPivots, legs: legPivots, time: 0 };
  // PERF: merge each rigid part (body + each arm + each leg) into one mesh per colour. A figure drops from ~100+
  // draw calls to ~15, which is what makes a 32-fighter royale playable. Marcus keeps his parts (his GLB swaps in).
  if (c.style !== 'marcus') for (const part of [g, ...armPivots, ...legPivots]) bakeLocal(part);
  return g;
}

const _inv = new THREE.Matrix4(), _rel = new THREE.Matrix4(), _col = new THREE.Color();
let vcMat = null;   // one shared vertex-coloured toon material for every non-glowing figure part
function bakeLocal(container) {
  container.updateMatrixWorld(true);
  _inv.copy(container.matrixWorld).invert();
  const flat = [], glow = new Map(), outlines = [], kill = [];
  const geo = (g0, obj, color) => {
    const gg = g0.index ? g0.toNonIndexed() : g0.clone(); _rel.multiplyMatrices(_inv, obj.matrixWorld); gg.applyMatrix4(_rel);
    if (color) { _col.copy(color); const n = gg.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = _col.r; c[i * 3 + 1] = _col.g; c[i * 3 + 2] = _col.b; } gg.userData.col = c; }
    return gg;
  };
  for (const o of [...container.children]) {
    if (!o.isMesh) continue;
    const mt = o.material;
    if (mt.emissiveIntensity > 0 && mt.emissive && mt.emissive.getHex()) { if (!glow.has(mt)) glow.set(mt, []); glow.get(mt).push(geo(o.geometry, o)); }
    else flat.push(geo(o.geometry, o, mt.color));
    for (const ch of o.children) if (ch.isMesh) outlines.push({ mat: ch.material, g: geo(ch.geometry, ch) });
    kill.push(o);
  }
  if (kill.length < 2) return;
  for (const o of kill) container.remove(o);
  const merge = (list, withCol) => {
    let n = 0; for (const gg of list) n += gg.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = withCol ? new Float32Array(n * 3) : null; let k = 0;
    for (const gg of list) { pos.set(gg.attributes.position.array, k * 3); nor.set(gg.attributes.normal.array, k * 3); if (col) col.set(gg.userData.col, k * 3); k += gg.attributes.position.count; gg.dispose(); }
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (col) m.setAttribute('color', new THREE.BufferAttribute(col, 3));
    m.computeBoundingSphere(); return m;
  };
  if (flat.length) {
    if (!vcMat) vcMat = toonVC();
    container.add(new THREE.Mesh(merge(flat, true), vcMat));
  }
  for (const [mat, list] of glow) container.add(new THREE.Mesh(merge(list), mat));
  if (outlines.length) container.add(new THREE.Mesh(merge(outlines.map((x) => x.g)), outlines[0].mat));
}

/** Procedural locomotion and attack pose for the third-person character figures. */
export function animateFigure(figure, dt, { speed = 0, vertical = 0, grounded = true, attack = 0, kick = false, hit = false } = {}) {
  const rig = figure?.userData?.animRig;
  if (!rig) return;
  const run = Math.max(0, Math.min(1, speed / 12));
  rig.time += dt * (5 + run * 8);
  const stride = Math.sin(rig.time) * run;
  const airborne = grounded ? 0 : 1;
  const jab = Math.max(0, Math.min(1, attack));
  const kickPose = kick ? jab : 0;
  const idle = 1 - run, breathe = Math.sin(rig.time * 0.8);
  rig.legs[0].rotation.x = stride * 0.82 + airborne * (vertical > 2 ? -0.38 : 0.28) + kickPose * 1.18;   // figures face -Z, so a POSITIVE x swing goes forward
  rig.legs[1].rotation.x = -stride * 0.82 + airborne * (vertical > 2 ? 0.22 : -0.34) - kickPose * 0.25;
  rig.arms[0].rotation.x = -stride * 0.48 + Math.sin(rig.time * 0.45) * 0.035 * idle - jab * (kick ? 0.15 : 0.5) + (hit ? -0.55 : 0);
  rig.arms[1].rotation.x = stride * 0.48 - Math.sin(rig.time * 0.45) * 0.035 * idle + jab * (kick ? -0.3 : 1.45) + (hit ? -0.55 : 0);
  rig.arms[0].rotation.z = (hit ? -0.22 : 0) + jab * 0.12;
  rig.arms[1].rotation.z = (hit ? 0.22 : 0) - jab * 0.12;
  figure.position.y = grounded ? Math.abs(Math.sin(rig.time * 2)) * 0.045 * run + breathe * 0.012 * idle : 0.055 + Math.sin(rig.time) * 0.025;
  figure.rotation.x = hit ? 0.22 : -Math.min(0.2, speed * 0.008) - (jab ? 0.12 * jab : 0);   // lean INTO the run, get knocked back by hits
  figure.rotation.z = Math.sin(rig.time) * 0.035 * run + breathe * 0.012 * idle;
}

// ---------------------------------------------------------------- first-person body style (what YOU see)
export const BODY_STYLE = {
  hero:  { torso: 'capsule', tScale: [0.34, 0.3, 0.32], glove: 'sphere', gloveSize: 0.13, armThick: 0.05, legThick: 0.07 },
  speed: { torso: 'capsule', tScale: [0.26, 0.32, 0.24], glove: 'sphere', gloveSize: 0.105, armThick: 0.038, legThick: 0.05 },
  brick: { torso: 'box', tScale: [0.62, 0.55, 0.46], glove: 'box', gloveSize: 0.24, armThick: 0.09, legThick: 0.11 },
  puff:  { torso: 'ball', tScale: [0.66, 0.6, 0.62], glove: 'sphere', gloveSize: 0.11, armThick: 0.035, legThick: 0.05 },
  robot: { torso: 'box', tScale: [0.44, 0.48, 0.32], glove: 'sphere', gloveSize: 0.14, armThick: 0.055, legThick: 0.07 },
  ninja: { torso: 'capsule', tScale: [0.28, 0.3, 0.26], glove: 'sphere', gloveSize: 0.11, armThick: 0.045, legThick: 0.06 },
  marcus: { torso: 'capsule', tScale: [0.34, 0.34, 0.3], glove: 'sphere', gloveSize: 0.12, armThick: 0.05, legThick: 0.065 },
  mako:   { torso: 'capsule', tScale: [0.35, 0.33, 0.29], glove: 'sphere', gloveSize: 0.12, armThick: 0.05, legThick: 0.065 },
  sword:  { torso: 'capsule', tScale: [0.32, 0.32, 0.28], glove: 'sphere', gloveSize: 0.12, armThick: 0.05, legThick: 0.065 },
  whirl:  { torso: 'capsule', tScale: [0.27, 0.28, 0.25], glove: 'sphere', gloveSize: 0.11, armThick: 0.04, legThick: 0.055 },
  sable:  { torso: 'capsule', tScale: [0.27, 0.31, 0.24], glove: 'sphere', gloveSize: 0.1, armThick: 0.038, legThick: 0.05 },
  umbra:  { torso: 'capsule', tScale: [0.28, 0.32, 0.25], glove: 'sphere', gloveSize: 0.11, armThick: 0.04, legThick: 0.055 },
  bastion:{ torso: 'box', tScale: [0.66, 0.58, 0.48], glove: 'box', gloveSize: 0.22, armThick: 0.1, legThick: 0.12 },
  turtle: { torso: 'ball', tScale: [0.6, 0.66, 0.5], glove: 'sphere', gloveSize: 0.15, armThick: 0.07, legThick: 0.09 },
  bean:   { torso: 'capsule', tScale: [0.32, 0.27, 0.3], glove: 'sphere', gloveSize: 0.11, armThick: 0.035, legThick: 0.05 },
  lucky:  { torso: 'capsule', tScale: [0.33, 0.31, 0.27], glove: 'sphere', gloveSize: 0.11, armThick: 0.05, legThick: 0.065 },
  trixie: { torso: 'capsule', tScale: [0.27, 0.29, 0.23], glove: 'sphere', gloveSize: 0.105, armThick: 0.042, legThick: 0.058 },
  tenpin: { torso: 'ball', tScale: [0.62, 0.74, 0.56], glove: 'sphere', gloveSize: 0.15, armThick: 0.07, legThick: 0.085 },
  morel:  { torso: 'capsule', tScale: [0.42, 0.32, 0.38], glove: 'sphere', gloveSize: 0.13, armThick: 0.055, legThick: 0.08 },
  grit:   { torso: 'capsule', tScale: [0.4, 0.34, 0.34], glove: 'sphere', gloveSize: 0.19, armThick: 0.07, legThick: 0.075 },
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
   if (c.style === 'mako') {
    add(GEO.box, k.accent, 0.28, 0.12, 0.13, 0, 0.1, -0.17, 0, 0, Math.PI / 4);
    add(GEO.box, k.extra, 0.1, 0.32, 0.05, -0.25, 0.25, 0.02, 0, 0, 0.5, 0.2);
    add(GEO.box, k.extra, 0.1, 0.32, 0.05, 0.25, 0.25, 0.02, 0, 0, -0.5, 0.2);
  }
  if (c.style === 'whirl') { add(GEO.box, 0x6a7380, 0.24, 0.3, 0.12, 0, 0.1, 0.24); }
  if (c.style === 'sable') for (const s of [-1, 1]) add(GEO.box, k.extra, 0.4, 0.4, 0.02, s * 0.3, 0.1, 0.2, 0.2, s * 0.5, s * -0.25, 0.15);
  if (c.style === 'umbra') { add(GEO.box, k.accent, 0.05, 0.3, 0.03, 0, 0.05, -0.15, 0, 0, 0, 0.5); add(GEO.box, k.extra2, 0.07, 0.07, 0.03, 0, 0.17, -0.16, 0, 0, Math.PI / 4, 0.6); }
  if (c.style === 'bastion') { for (const s of [-1, 1]) add(GEO.box, k.extra2, 0.26, 0.2, 0.32, s * 0.42, 0.3, 0); add(GEO.box, k.extra, 0.12, 0.08, 0.03, 0, 0.1, -0.25, 0, 0, 0, 1); }
  if (c.style === 'grit') add(GEO.box, k.extra, 0.44, 0.06, 0.36, 0, -0.2, 0, 0, 0, 0, 0.2);
  if (c.style === 'turtle') { add(GEO.sphere, 0x3f8a3c, 0.7, 0.72, 0.36, 0, 0, 0.2); add(GEO.sphere, 0xe8d99a, 0.46, 0.56, 0.16, 0, 0, -0.2); for (let i = 0; i < 5; i++) add(GEO.cone, k.extra, 0.05, 0.08, 0.02, -0.12 + Math.sin(i * 1.2566) * 0.045, 0.16 + Math.cos(i * 1.2566) * 0.045, -0.27, 0, 0, -i * 1.2566, 0.4); add(GEO.box, 0x5a3416, 0.08, 0.18, 0.12, 0.3, -0.25, 0); }
  if (c.style === 'lucky') { add(GEO.cone, k.shoe, 0.16, 0.3, 0.05, 0, 0.1, -0.15, Math.PI); for (const s of [-1, 1]) add(GEO.cone, k.extra2, 0.1, 0.12, 0.05, s * 0.05, 0.25, -0.15, 0, 0, s * Math.PI / 2); add(GEO.box, k.extra, 0.34, 0.05, 0.28, 0, -0.22, 0, 0, 0, 0, 0.2); }
  if (c.style === 'trixie') { for (let i = 0; i < 5; i++) add(GEO.cone, k.extra2, 0.06, 0.1, 0.02, Math.sin(i * 1.2566) * 0.05, 0.1 + Math.cos(i * 1.2566) * 0.05, -0.14, 0, 0, -i * 1.2566, 0.5); add(GEO.torus, k.extra, 0.28, 0.25, 0.2, 0, -0.18, 0, Math.PI / 2); }
  if (c.style === 'tenpin') { for (const y of [0.24, 0.31]) add(GEO.cyl, k.accent, 0.42, 0.035, 0.4, 0, y, 0); add(GEO.cyl, k.accent, 0.24, 0.02, 0.24, 0, 0, -0.28, Math.PI / 2); add(GEO.cyl, 0xffffff, 0.18, 0.025, 0.18, 0, 0, -0.283, Math.PI / 2); }
  if (c.style === 'morel') { add(GEO.torus, 0xfff4dc, 0.44, 0.42, 0.3, 0, 0.2, 0, Math.PI / 2); add(GEO.sphere, 0x5a8a3a, 0.46, 0.4, 0.42, 0, -0.08, 0.01); add(GEO.sphere, k.extra, 0.09, 0.06, 0.09, 0.2, 0.14, -0.1, 0, 0, 0, 0.7); }
  if (c.style === 'bean') add(GEO.torus, k.extra, 0.42, 0.42, 0.36, 0, 0.2, 0, Math.PI / 2, 0, 0, 0.1);
  if (c.style === 'marcus') {
     add(GEO.sphere, k.extra, 0.21, 0.085, 0.025, 0, 0.05, -0.18);
     add(GEO.box, 0x4a1d29, 0.14, 0.025, 0.012, 0, 0.055, -0.204);
     add(GEO.box, 0xffffff, 0.1, 0.02, 0.008, 0, 0.078, -0.215, 0, 0, 0, 0, false);
   }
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
