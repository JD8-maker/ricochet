// Backgrounds. Every map gets a sky: a gradient dome that follows the camera (so it never clips, even in the lobby
// 600 m up), plus optional sun/moon, stars, an aurora or nebula drawn in the dome shader, a ringed planet, and a
// particle layer (rising embers / falling snow / space dust) that wraps around the player. applySky() also recolours
// the lights and the fog so the whole map sits in the same mood.
import * as THREE from '../vendor/three.module.min.js?v=12270555';
import { LIGHTS } from './world.js?v=12270555';
import { GFX } from './gfx.js?v=12270555';

export const SKIES = {
  // bright cartoon afternoon
  noon: {
    top: 0x2a7dff, horizon: 0xc4ecff, bottom: 0x4a8ee8, sun: { dir: [-0.45, 0.7, 0.35], color: 0xfff6c8, size: 0.035, glow: 0.35 },
    stars: 0, fx: 0, hemi: [0xdfefff, 0x6a6080, 1.2], light: [0xfff4e0, 2.2], cloud: 0xffffff, sea: 0x3380e6,
  },
  // candy sunset: purple overhead, burning orange horizon, pink clouds, first stars coming out
  sunset: {
    top: 0x2c1f6e, horizon: 0xff8a4a, bottom: 0x6b2d6a, sun: { dir: [0.75, 0.06, -0.62], color: 0xffd88a, size: 0.07, glow: 0.9 },
    stars: 260, fx: 0, hemi: [0xffcfb0, 0x6a3a78, 1.15], light: [0xffa868, 2.1], cloud: 0xffa9c6, sea: 0x5b3f96,
  },
  // city night: deep navy, big moon, lots of stars, violet haze at the horizon
  night: {
    top: 0x03041a, horizon: 0x33307a, bottom: 0x0b0c2a, sun: { dir: [-0.5, 0.42, -0.6], color: 0xeef2ff, size: 0.045, glow: 0.25, moon: true },
    stars: 1600, fx: 0, hemi: [0x8a96ff, 0x2a1d48, 1.0], light: [0xb4c4ff, 1.25], cloud: 0x4a4f86, sea: 0x0e1b46,
  },
  // volcano: smoke-black sky, blood-orange horizon, swollen red sun, embers rising everywhere
  inferno: {
    top: 0x120404, horizon: 0xff4d1a, bottom: 0x3a0800, sun: { dir: [0.2, 0.25, -0.95], color: 0xff5a2a, size: 0.11, glow: 0.7 },
    stars: 0, fx: 1, hemi: [0xffb08a, 0x4a1008, 1.05], light: [0xff8a50, 2.0], cloud: 0x3a2a2c, sea: 0xff5a14,
  },
  // arctic night: aurora curtains, cold stars, snow drifting down
  aurora: {
    top: 0x020616, horizon: 0x1b5a74, bottom: 0x06202c, sun: { dir: [0.6, 0.18, 0.75], color: 0xdff6ff, size: 0.03, glow: 0.3, moon: true },
    stars: 1200, fx: 2, aurora: true, hemi: [0xcdf3ff, 0x3a4a6a, 1.25], light: [0xd2ecff, 1.7], cloud: 0x9fb8c8, sea: 0x0d3b52,
  },
  // synthwave dusk: magenta horizon, violet dome, a huge low sun, stars over a purple sea
  synth: {
    top: 0x12002e, horizon: 0xff3fa4, bottom: 0x2a0640, sun: { dir: [0, 0.12, -1], color: 0xffcf4d, size: 0.13, glow: 1.0 },
    stars: 900, fx: 0, hemi: [0xffb8f0, 0x3a1060, 1.15], light: [0xffb0d8, 2.0], cloud: 0x7a3aa8, sea: 0x2a0a4e,
  },
  // the bowling alley: black light, hot pink horizon, a ridiculous number of stars
  lanes: {
    top: 0x0a0428, horizon: 0xb0128f, bottom: 0x1a0850, sun: { dir: [0.35, 0.3, -0.9], color: 0xffc524, size: 0.06, glow: 0.5 },
    stars: 1500, fx: 3, hemi: [0xd8c8ff, 0x5a1a8a, 1.35], light: [0xfff0ff, 2.0], cloud: 0x5b2bd6, sea: 0x2a0a6e,
  },
  // rooftop skatepark at the exact minute the neon comes on
  rollerdusk: {
    top: 0x14066a, horizon: 0xff4a8a, bottom: 0x3a0f7a, sun: { dir: [-0.3, 0.2, -0.93], color: 0xffd23a, size: 0.13, glow: 1.0 },
    stars: 900, fx: 3, hemi: [0xffe4f4, 0x7a3ab0, 1.5], light: [0xffe9c0, 2.2], cloud: 0xff8a5a, sea: 0x3a0f9a,
  },
  // the casino: gold haze over a wine-red night
  vegas: {
    top: 0x12041e, horizon: 0xd8641a, bottom: 0x2a0618, sun: { dir: [-0.4, 0.25, -0.85], color: 0xffd86b, size: 0.05, glow: 0.7 },
    stars: 1300, fx: 0, hemi: [0xffe6c8, 0x5a1a3a, 1.3], light: [0xfff0d8, 2.1], cloud: 0x8a2a4a, sea: 0x3a0a2a,
  },
  // the trampoline park: bubblegum morning
  bubblegum: {
    top: 0x3a7dff, horizon: 0xffb8e6, bottom: 0x8ad8ff, sun: { dir: [0.4, 0.5, -0.7], color: 0xfff4c0, size: 0.04, glow: 0.5 },
    stars: 0, fx: 0, puffs: 0.8, hemi: [0xffffff, 0xc8a0e8, 1.4], light: [0xfffaf0, 2.2], cloud: 0xffe0f4, sea: 0x5ad0ff,
  },
  // inside the couch: lamplight that goes on too long
  lamplight: {
    top: 0x3a1450, horizon: 0xffb46a, bottom: 0x5a2a3a, sun: { dir: [-0.5, 0.35, -0.7], color: 0xffe0a0, size: 0.07, glow: 0.9 },
    stars: 400, fx: 0, hemi: [0xffeccc, 0x8a5a4a, 1.45], light: [0xfff0d0, 1.9], cloud: 0xff9ab0, sea: 0x5a2a4a,
  },
  // laser tag: pitch dark with a violet floor glow
  blacklight: {
    top: 0x030010, horizon: 0x24086a, bottom: 0x080020, sun: { dir: [0, 0.9, -0.3], color: 0x5b50ff, size: 0.01, glow: 0.1 },
    stars: 300, fx: 0, hemi: [0x8a7aff, 0x3a0a6a, 0.85], light: [0xb0a0ff, 0.9], cloud: 0x1a0a4a, sea: 0x080020,
  },
  // Frutiger Aero: the sky from every 2007 desktop
  aero: {
    top: 0x0a6ee0, horizon: 0xc4f6ff, bottom: 0x3ad0e8, sun: { dir: [0.45, 0.55, -0.6], color: 0xfffbe0, size: 0.05, glow: 1.0 },
    stars: 0, fx: 0, puffs: 1.0, hemi: [0xffffff, 0x8adf9a, 1.45], light: [0xfffdf0, 2.4], cloud: 0xffffff, sea: 0x18b4e0,
  },
  // deep space: black, purple nebula, a giant ringed planet, dust floating past
  cosmos: {
    top: 0x000004, horizon: 0x12062a, bottom: 0x000004, sun: { dir: [-0.7, 0.35, 0.6], color: 0xffffff, size: 0.02, glow: 0.5 },
    stars: 3200, fx: 3, nebula: true, planet: true, hemi: [0xc8c8ff, 0x2a1a50, 1.0], light: [0xffffff, 2.5], cloud: 0, sea: 0,
  },
};

const R = 580; // dome radius (camera far is 650)
let group = null, dome = null, fx = null, fxKind = 0, current = null;
const uniforms = {
  top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
  sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() }, sunSize: { value: 0.03 }, glow: { value: 0.3 },
  moon: { value: 0 }, aurora: { value: 0 }, nebula: { value: 0 }, time: GFX.time, puffs: { value: 0 }, rcHi: GFX.hi,
};

const domeMat = new THREE.ShaderMaterial({
  uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: /* glsl */`
    varying vec3 vDir;
    void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.999999; }   // sits on the far plane`,
  fragmentShader: /* glsl */`
    uniform vec3 top, horizon, bottom, sunDir, sunColor; uniform float sunSize, glow, moon, aurora, nebula, time, puffs, rcHi;
    varying vec3 vDir;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
    void main() {
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col = h > 0.0 ? mix(horizon, top, pow(min(1.0, h * 1.6), 0.55)) : mix(horizon, bottom, pow(min(1.0, -h * 3.0), 0.6));
      // high clouds, lit from the sun's side
      if (puffs > 0.0 && rcHi > 0.5 && h > 0.02) {
        vec2 k = d.xz / (h + 0.16) * 1.3 + time * 0.012;
        float m = noise(k) * 0.55 + noise(k * 2.3 + 7.0) * 0.3 + noise(k * 5.1 + 3.0) * 0.15, sunny = 0.5 + 0.5 * dot(d, normalize(sunDir));
        col = mix(col, mix(horizon * 1.15, mix(vec3(1.0), sunColor, 0.4), (0.45 + 0.35 * sunny) * min(1.0, puffs * 1.2 * puffs + 0.1)) * mix(0.72, 1.05, smoothstep(0.5, 0.78, m)), smoothstep(0.5, 0.7, m) * clamp((h - 0.02) * 6.0, 0.0, 1.0) * puffs);
      }
      // sun / moon disc + glow
      float sd = dot(d, normalize(sunDir));
      float disc = smoothstep(1.0 - sunSize * sunSize * 0.5 - 0.0004, 1.0 - sunSize * sunSize * 0.5, sd);
      if (moon > 0.5) { // crescent: knock a second disc out of the first
        vec3 off = normalize(sunDir + vec3(0.03, 0.015, 0.0) * (sunSize / 0.04));
        disc *= 1.0 - smoothstep(1.0 - sunSize * sunSize * 0.5 - 0.0004, 1.0 - sunSize * sunSize * 0.5, dot(d, off));
      }
      col += sunColor * glow * pow(max(sd, 0.0), 60.0) + sunColor * glow * 0.35 * pow(max(sd, 0.0), 6.0);
      col = mix(col, sunColor, disc);
      // aurora: wavy green/violet curtains in the upper sky
      if (aurora > 0.5 && h > 0.05) {
        vec2 uv = d.xz / (h + 0.25);
        float band = 0.0;
        for (int i = 0; i < 3; i++) {
          float fi = float(i);
          float wave = sin(uv.x * (1.3 + fi * 0.4) + time * (0.15 + fi * 0.05) + fi * 2.0) * 0.6 + fbm(uv * 1.5 + time * 0.05) * 0.8;
          band += smoothstep(0.35, 0.0, abs(uv.y - wave + fi * 0.9 - 0.6)) * (0.6 + 0.4 * fbm(uv * 6.0 + vec2(time * 0.3, fi)));
        }
        float fade = smoothstep(0.05, 0.35, h) * (1.0 - smoothstep(0.8, 1.0, h));
        col += mix(vec3(0.1, 1.0, 0.55), vec3(0.6, 0.25, 1.0), clamp(h * 1.4 - 0.2, 0.0, 1.0)) * band * fade * 0.55;
      }
      // nebula: soft purple/teal clouds
      if (nebula > 0.5) {
        vec2 uv = vec2(atan(d.z, d.x) * 1.6, d.y * 3.0);
        float n = fbm(uv * 1.4 + 3.0), m = fbm(uv * 2.6 - 7.0);
        col += vec3(0.55, 0.12, 0.7) * pow(n, 2.6) * 1.3 + vec3(0.05, 0.5, 0.6) * pow(m, 3.2) * 1.1;
      }
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
});

function starField(n, color = 0xffffff) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, y = Math.abs(u) * (Math.random() < 0.85 ? 1 : -0.3);
    const r = Math.sqrt(1 - y * y), k = R * 0.97;
    pos.set([Math.cos(a) * r * k, y * k, Math.sin(a) * r * k], i * 3);
    const tint = [0xffffff, 0xcfe0ff, 0xffe6c8, 0xffd0f0][i % 4], b = 0.45 + Math.random() * 0.55;
    c.set(tint).multiplyScalar(b); col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false }));
}

function planet() {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshLambertMaterial({ color: 0xe0904a, emissive: 0x3a1a20, fog: false }));
  // stripes, gas-giant style
  const bands = new THREE.Mesh(new THREE.SphereGeometry(1.004, 40, 24, 0, Math.PI * 2, Math.PI * 0.38, Math.PI * 0.1),
    new THREE.MeshLambertMaterial({ color: 0xffd09a, fog: false }));
  const bands2 = new THREE.Mesh(new THREE.SphereGeometry(1.004, 40, 24, 0, Math.PI * 2, Math.PI * 0.58, Math.PI * 0.07),
    new THREE.MeshLambertMaterial({ color: 0xa8503a, fog: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.45, 2.3, 64), new THREE.MeshBasicMaterial({ color: 0xffd8b0, transparent: true, opacity: 0.55, side: THREE.DoubleSide, forceSinglePass: true, fog: false, depthWrite: false }));
  ring.rotation.x = Math.PI / 2;
  g.add(ball, bands, bands2, ring);
  const moonlet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 12), new THREE.MeshLambertMaterial({ color: 0x9ab0d0, fog: false }));
  moonlet.position.set(2.8, 0.6, 0.4); g.add(moonlet);
  g.scale.setScalar(110); g.position.set(260, 150, -380); g.rotation.set(0.35, 0.4, 0.28);
  return g;
}

// particle layer that lives in a 120 m box around the player and wraps, so it's always "everywhere"
const FX_N = 700, BOX = 120;
function particles(kind) {
  const pos = new Float32Array(FX_N * 3);
  for (let i = 0; i < FX_N * 3; i++) pos[i] = (Math.random() - 0.5) * BOX;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const style = { 1: [0xff7a2a, 0.35], 2: [0xffffff, 0.22], 3: [0xb8b0ff, 0.18] }[kind];
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: style[0], size: style[1], transparent: true, opacity: 0.9, depthWrite: false, fog: true }));
  p.frustumCulled = false;
  return p;
}

export function applySky(scene, id) {
  const s = SKIES[id] || SKIES.noon; current = s;
  if (group) { scene.remove(group); group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  group = new THREE.Group(); group.name = 'sky';
  dome = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 20), domeMat); dome.frustumCulled = false; dome.renderOrder = 8;   // drawn after the world, so only the sky you can SEE gets shaded
  group.add(dome);
  uniforms.top.value.set(s.top); uniforms.horizon.value.set(s.horizon); uniforms.bottom.value.set(s.bottom);
  uniforms.sunDir.value.set(...s.sun.dir).normalize(); uniforms.sunColor.value.set(s.sun.color);
  uniforms.sunSize.value = s.sun.size; uniforms.glow.value = s.sun.glow; uniforms.moon.value = s.sun.moon ? 1 : 0;
  uniforms.aurora.value = s.aurora ? 1 : 0; uniforms.nebula.value = s.nebula ? 1 : 0;
  uniforms.puffs.value = s.nebula ? 0 : s.stars > 1000 ? 0.22 : s.stars ? 0.45 : s.fx === 1 ? 0.5 : 0.8;
  if (s.stars) { const st = starField(s.stars); st.renderOrder = 9; group.add(st); }
  if (s.planet) group.add(planet());
  scene.add(group);
  if (fx) { scene.remove(fx); fx.geometry.dispose(); fx = null; }
  fxKind = s.fx;
  if (fxKind) { fx = particles(fxKind); scene.add(fx); }
  // light + fog mood
  scene.background = new THREE.Color(s.horizon);
  if (LIGHTS.hemi) { LIGHTS.hemi.color.set(s.hemi[0]); LIGHTS.hemi.groundColor.set(s.hemi[1]); LIGHTS.hemi.intensity = s.hemi[2]; }
  if (LIGHTS.sun) { LIGHTS.sun.color.set(s.light[0]); LIGHTS.sun.intensity = s.light[1]; LIGHTS.sun.position.set(...s.sun.dir).normalize().multiplyScalar(50); }
  return s;
}

export function skyColors() { return current || SKIES.noon; }

const _p = new THREE.Vector3();
export function updateSky(camera, dt, now) {
  if (!group) return;
  camera.getWorldPosition(_p);
  group.position.copy(_p);
  uniforms.time.value = now;
  if (!fx) return;
  // drift the particles and wrap them into the box around the player
  const a = fx.geometry.attributes.position, arr = a.array, h = BOX / 2;
  const vy = fxKind === 1 ? 2.2 : fxKind === 2 ? -1.6 : 0.15;
  for (let i = 0; i < FX_N; i++) {
    const k = i * 3;
    arr[k] += Math.sin(now * 0.5 + i) * 0.4 * dt;
    arr[k + 1] += vy * dt * (0.6 + (i % 5) * 0.2);
    arr[k + 2] += Math.cos(now * 0.4 + i * 1.3) * 0.4 * dt;
    for (let j = 0; j < 3; j++) {
      const rel = arr[k + j] - _p.getComponent(j);
      if (rel > h) arr[k + j] -= BOX; else if (rel < -h) arr[k + j] += BOX;
    }
  }
  a.needsUpdate = true;
}
