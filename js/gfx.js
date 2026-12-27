// Cel-shaded look: 3-band toon gradient + inverted-hull outlines + cached comic text sprites.
import * as THREE from '../vendor/three.module.min.js?v=12270545';

// three bands with SOFT edges
const ramp = new Uint8Array(96 * 4), sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
for (let i = 0; i < 96; i++) { const x = (i + 0.5) / 96, v = 70 + 95 * sm(0.42, 0.5, x) + 90 * sm(0.65, 0.73, x); ramp.set([v, v, v, 255], i * 4); }
const grad = new THREE.DataTexture(ramp, 96, 1, THREE.RGBAFormat);
grad.minFilter = grad.magFilter = THREE.LinearFilter; grad.needsUpdate = true;

// ---- the pretty layer: rim of sky light, glossy highlight, cool shadows; plus wear and panel seams on things that never move.
// hi = 1 is everything, 0.6 is what a headset gets (no fake reflections or grime noise), 0 turns all of it off at once (GRAPHICS: FAST, or automatically when a headset can't hold its frame rate).
export const GFX = { hi: { value: 1 }, time: { value: 0 } };
export const NOISE = `
float rcHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float rcNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rcHash(i), rcHash(i + vec2(1.0, 0.0)), f.x), mix(rcHash(i + vec2(0.0, 1.0)), rcHash(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
const LIGHT = `if (rcHi > 0.3) {
  vec3 rcV = normalize(vViewPosition); float rcDull = 1.0 - min(1.0, max(emissive.r, max(emissive.g, emissive.b)));
  #if NUM_DIR_LIGHTS > 0
    vec3 rcL = directionalLights[0].direction; float rcD = dot(normal, rcL);
    outgoingLight *= mix(vec3(0.84, 0.88, 1.08), vec3(1.0), smoothstep(-0.1, 0.45, rcD));
    outgoingLight += min(directionalLights[0].color, vec3(1.6)) * smoothstep(0.92, 0.97, dot(normal, normalize(rcV + rcL))) * smoothstep(0.0, 0.3, rcD) * RC_GLOSS * 0.24;
  #endif
  #if NUM_HEMI_LIGHTS > 0
    float rcR = 1.0 - clamp(dot(normal, rcV), 0.0, 1.0);
    outgoingLight += hemisphereLights[0].skyColor * (rcR * rcR * rcR * RC_GLOSS * rcDull * 0.2);
    if (rcHi > 0.8) {   // fake raytracing, 1996 edition: the whole world reflects a bright sky, a hard horizon and a dark checkered floor
    vec3 rcQ = reflect(-rcV, normal) * mat3(viewMatrix); float rcS = smoothstep(-0.02, 0.05, rcQ.y) * (1.0 - 0.75 * smoothstep(0.02, 0.85, rcQ.y));
    vec2 rcF = rcQ.xz / max(0.08, -rcQ.y) * 1.6; float rcK = step(0.0, sin(rcF.x * 3.1416) * sin(rcF.y * 3.1416)) * step(rcQ.y, -0.22) * smoothstep(0.7, 0.2, fwidth(rcF.x) + fwidth(rcF.y));
    outgoingLight = mix(outgoingLight, outgoingLight * 0.55 + hemisphereLights[0].skyColor * (0.62 * rcS + 0.12 * rcK), RC_GLOSS * rcDull * (0.1 + 0.42 * rcR)); }
  #endif
}
#include <opaque_fragment>`;
const WEAR = `#include <color_fragment>
if (rcHi > 0.3) {
  float rcDist = length(vViewPosition); vec3 rcW = cameraPosition - vViewPosition * mat3(viewMatrix), rcA = abs(normalize(vNormal) * mat3(viewMatrix));
  vec2 rcU = rcA.y > 0.6 ? rcW.xz : rcA.x > rcA.z ? rcW.zy : rcW.xy;
  if (rcA.y > 0.9) { vec2 rcC = floor(rcU / 4.0); diffuseColor.rgb *= 1.0 + (mod(rcC.x + rcC.y, 2.0) - 0.5) * 0.2 * clamp(1.0 - rcDist / 110.0, 0.0, 1.0); }   // checkerboard floors, obviously
  if (rcHi > 0.8) diffuseColor.rgb *= 0.88 + 0.22 * (rcNoise(rcU * 0.23) * 0.6 + (rcDist < 45.0 ? mix(rcNoise(rcU * 1.3), 0.5, rcDist / 45.0) : 0.5) * 0.4);
  vec2 rcG = (0.5 - abs(fract(rcU / 4.0) - 0.5)) * 4.0; float rcE = 0.012 + rcDist * 0.0016;
  diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(rcE, rcE * 2.2, min(rcG.x, rcG.y))) * 0.34 * clamp(1.0 - rcDist / 70.0, 0.0, 1.0) * step(0.985, max(rcA.x, max(rcA.y, rcA.z)));
}`;
/** Switch the pretty layer on for a toon material. world = it never moves, so it can wear world-space detail. */
export function pretty(m, { gloss = 0.6, world = false } = {}) {
  m.onBeforeCompile = (s) => {
    s.uniforms.rcHi = GFX.hi;
    s.fragmentShader = `uniform float rcHi;\n#define RC_GLOSS ${gloss.toFixed(2)}\n` + (world ? NOISE : '') + s.fragmentShader.replace('#include <opaque_fragment>', LIGHT);
    if (world) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', WEAR);
  };
  m.customProgramCacheKey = () => 'rc' + gloss + world; return m;
}
export const toonMap = (o) => pretty(new THREE.MeshToonMaterial({ ...o, gradientMap: grad }));
let vc = null;   // the one shared vertex-coloured toon material
export const toonVC = () => vc || (vc = toonMap({ color: 0xffffff, vertexColors: true }));

/** Sea, lava, void: a flat colour with drifting swells and bright crests. */
export function water(color) {
  const m = new THREE.MeshBasicMaterial({ color });
  m.onBeforeCompile = (s) => {
    s.uniforms.rcHi = GFX.hi; s.uniforms.rcT = GFX.time;
    s.vertexShader = 'varying vec3 vRcW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvRcW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = 'uniform float rcHi, rcT; varying vec3 vRcW;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    if (rcHi > 0.5) { vec2 u = vRcW.xz * 0.035; float n = rcNoise(u + rcT * 0.05) * 0.55 + rcNoise(u * 2.7 - rcT * 0.09) * 0.45, far = clamp(1.0 - distance(vRcW, cameraPosition) / 420.0, 0.0, 1.0);
      diffuseColor.rgb *= 1.0 + (n - 0.5) * 0.6 * far; diffuseColor.rgb += (diffuseColor.rgb * 0.8 + 0.06) * smoothstep(0.03, 0.0, abs(n - 0.56)) * far; }`);
  };
  m.customProgramCacheKey = () => 'rcwater'; return m;
}

const toonCache = new Map();
export function toon(color, emissive = 0) {
  const key = color + ':' + emissive;
  let m = toonCache.get(key);
  if (!m) {
    m = toonMap({ color });
    if (emissive) { m.emissive = new THREE.Color(color); m.emissiveIntensity = emissive; }
    toonCache.set(key, m);
  }
  return m;
}

const basicCache = new Map();
export function basic(color, opacity = 1) {
  const key = color + ':' + opacity;
  let m = basicCache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    basicCache.set(key, m);
  }
  return m;
}

// Outline: push vertices out along world normals, width grows with distance => ~constant on screen.
export const outlineMat = new THREE.ShaderMaterial({
  uniforms: { width: { value: 0.0035 }, color: { value: new THREE.Color(0x120d1c) } },
  vertexShader: `
    uniform float width;
    void main() {
      mat4 mm = modelMatrix;
      #ifdef USE_INSTANCING
        mm = modelMatrix * instanceMatrix;
      #endif
      vec4 wp = mm * vec4(position, 1.0);
      vec3 wn = normalize(mat3(mm) * normal);
      float fd = distance(wp.xyz, cameraPosition);
      float d = clamp(fd, 0.5, 40.0) * (1.0 - smoothstep(120.0, 170.0, fd)); // fade outlines out in the fog
      wp.xyz += wn * width * d;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: `uniform vec3 color; void main(){ gl_FragColor = vec4(color, 1.0); }`,
  side: THREE.BackSide,
});

export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(0.5, 18, 12),
  lowSphere: new THREE.SphereGeometry(0.5, 10, 8),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 24),
  limb: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  capsule: new THREE.CapsuleGeometry(0.5, 1, 4, 10),
  ring: new THREE.TorusGeometry(0.5, 0.06, 6, 24),
  cone: new THREE.ConeGeometry(0.5, 1, 12),
  torus: new THREE.TorusGeometry(0.5, 0.18, 8, 20),
  hex: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
};

/** Toon mesh with optional outline child. */
export function mesh(geo, color, { outline = true, emissive = 0, parent = null } = {}) {
  const m = new THREE.Mesh(geo, toon(color, emissive));
  if (outline) {
    const o = new THREE.Mesh(geo, outlineMat);
    o.raycast = () => {};
    m.add(o);
  }
  if (parent) parent.add(m);
  return m;
}

export function setColor(m, color, emissive = 0) { m.material = toon(color, emissive); }

/** Place a limb cylinder spanning a -> b. */
const up = new THREE.Vector3(0, 1, 0), tmpD = new THREE.Vector3();
export function span(limb, a, b, radius) {
  tmpD.subVectors(b, a);
  const len = tmpD.length();
  limb.position.addVectors(a, b).multiplyScalar(0.5);
  if (len > 1e-4) limb.quaternion.setFromUnitVectors(up, tmpD.divideScalar(len));
  limb.scale.set(radius * 2, Math.max(len, 0.001), radius * 2);
}

// ---- text
// Pictures sent to the graphics chip are the slowest thing a headset does: only one HUD/TV repaint per frame gets through.
const paint = { frame: 0, used: -1 };
export const nextFrame = () => { paint.frame++; };
export const mayPaint = () => paint.used !== paint.frame && ((paint.used = paint.frame), true);
// Every letter lives on ONE sheet, sent to the graphics chip once. Words are just little quads pointing at it, so "POW!", damage numbers
// and the whole HUD cost nothing to change. Sheet colours are a recipe: red = the word's own colour, green = white shine, blue = pink edge, black = navy.
const AW = 2048, AH = 1024, FP = 72, CH = Math.ceil(FP * 1.4), PAD = 14, FONT = `italic 900 ${FP}px Impact, "Arial Black", sans-serif`;
const glyphs = new Map(); let atlas = null, actx = null, ax = 0, ay = 0;
function glyph(ch) {
  let q = glyphs.get(ch); if (q) return q;
  if (!atlas) {
    const c = document.createElement('canvas'); c.width = AW; c.height = AH; actx = c.getContext('2d'); actx.textBaseline = 'middle'; actx.lineJoin = 'round';
    atlas = new THREE.CanvasTexture(c); atlas.dispose = () => {};   // shared by every word in the game: nobody gets to bin it
    for (let i = 32; i < 127; i++) glyph(String.fromCharCode(i)); for (const k of '·●○—×°★♥→←…’') glyph(k);
  }
  const x = actx; x.font = FONT; const adv = x.measureText(ch).width, w = Math.ceil(adv + PAD * 2), cells = [];
  for (let layer = 0; layer < 2; layer++) {
    if (ax + w > AW) { ax = 0; ay += CH + 1; }
    if (ay + CH > AH) { q = glyphs.get('?') || { adv, w, cells: [[0, 0], [0, 0]] }; glyphs.set(ch, q); return q; }
    x.save(); x.beginPath(); x.rect(ax, ay, w, CH); x.clip(); const px = ax + PAD, cy = ay + CH / 2, d = FP * 0.07;
    if (!layer) { x.lineWidth = FP * 0.18; x.strokeStyle = x.fillStyle = '#000'; x.strokeText(ch, px + d, cy + d); x.fillText(ch, px + d, cy + d); x.strokeText(ch, px, cy); }
    else {
      x.fillStyle = '#00f'; for (let i = Math.round(FP * 0.06); i > 0; i--) x.fillText(ch, px + i * 0.8, cy + i * 0.8);
      x.fillStyle = '#f00'; x.fillText(ch, px, cy);
      const g = x.createLinearGradient(0, cy - FP * 0.42, 0, cy + FP * 0.42); for (const [k, v] of [[0, 'rgba(0,255,0,0.95)'], [0.3, 'rgba(0,255,0,0.1)'], [0.5, 'rgba(0,255,0,0)'], [0.53, 'rgba(0,0,0,0.5)'], [0.57, 'rgba(0,255,0,0.8)'], [0.8, 'rgba(0,255,0,0)']]) g.addColorStop(k, v);
      x.fillStyle = g; x.fillText(ch, px, cy);
    }
    x.restore(); cells.push([ax, ay]); ax += w + 1;
  }
  atlas.needsUpdate = true; q = { adv, w, cells }; glyphs.set(ch, q); return q;
}
/** Fills pos/uv (x,y pairs, 8 numbers a quad) for a word. Outlines first so they never cover a neighbour. Returns [quads, aspect]. */
function layout(text, pos, uv) {
  const q = [...text].map(glyph), w = q.reduce((n, g) => n + g.adv, 0) + FP * 0.6; let k = 0;
  for (let layer = 0; layer < 2; layer++) { let x = FP * 0.3 - PAD;
    for (const g of q) {
      if (k * 8 + 8 > pos.length) break;
      const x0 = x / w - 0.5, x1 = (x + g.w) / w - 0.5, [cx, cy] = g.cells[layer], u0 = cx / AW, u1 = (cx + g.w) / AW, v0 = 1 - (cy + CH) / AH, v1 = 1 - cy / AH;
      pos.set([x0, -0.5, x1, -0.5, x1, 0.5, x0, 0.5], k * 8); uv.set([u0, v0, u1, v0, u1, v1, u0, v1], k * 8); k++; x += g.adv;
    } }
  return [k, w / CH];
}
const quadIndex = (n) => { const a = new Uint16Array(n * 6); for (let i = 0; i < n; i++) a.set([0, 1, 2, 0, 2, 3].map((v) => v + i * 4), i * 6); return new THREE.BufferAttribute(a, 1); };
function wordGeo(n) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 8), 2)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 8), 2)); g.setIndex(quadIndex(n)); return g; }
const words = new Map(), WORDS_MAX = 220;
function word(text) {
  let g = words.get(text); if (g) { words.delete(text); words.set(text, g); return g; }   // newest last
  if (words.size >= WORDS_MAX) { const [k, old] = words.entries().next().value; words.delete(k); old.dispose(); }
  g = wordGeo(Math.max(1, [...text].length * 2)); g.userData.aspect = layout(text, g.attributes.position.array, g.attributes.uv.array)[1]; words.set(text, g); return g;
}
function wordMat(color, o) {
  glyph('A'); const m = new THREE.SpriteMaterial({ map: atlas, depthTest: true, transparent: true, depthWrite: false, color, ...o });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 rcT = texture2D(map, vMapUv); diffuseColor = vec4(diffuse * rcT.r + vec3(1.0) * rcT.g + vec3(0.552, 0.004, 0.107) * rcT.b + vec3(0.0015, 0.0024, 0.007), opacity * rcT.a);'); };
  m.customProgramCacheKey = () => 'rcword'; return m;
}
export function textSprite(text, color, height = 0.3) {
  const s = new THREE.Sprite(wordMat(color)); s.geometry = word(text); s.scale.set(height * s.geometry.userData.aspect, height, 1); return s;
}
export function setSpriteText(s, text, color, height) {
  s.geometry = word(text); s.material.color.set(color); s.scale.set(height * s.geometry.userData.aspect, height, 1);
}
/** Text that changes all the time (HUD): keeps its own quads and rewrites them in place. align: 0 left, 0.5 middle, 1 right. */
export class LiveText {
  constructor(parent, max, height, { order = 1002, align = 0.5, maxW = Infinity } = {}) {
    const s = this.s = new THREE.Sprite(wordMat('#ffffff', { depthTest: false, fog: false, toneMapped: false })); this.h = height; this.maxW = maxW; this.text = null;
    s.geometry = wordGeo(max * 2); s.geometry.attributes.position.usage = s.geometry.attributes.uv.usage = THREE.DynamicDrawUsage; s.center.set(align, 0.5); s.renderOrder = order; s.frustumCulled = false; parent.add(s);
  }
  set(text, color) {
    if (color) this.s.material.color.set(color); if (text === this.text) return; this.text = text; this.s.visible = !!text; if (!text) return;
    const g = this.s.geometry, p = g.attributes.position, u = g.attributes.uv, [n, asp] = layout(text, p.array, u.array), k = Math.min(1, this.maxW / (this.h * asp));
    g.setDrawRange(0, n * 6); p.needsUpdate = u.needsUpdate = true; this.s.scale.set(this.h * asp * k, this.h * k, 1);
  }
}

export const hex = (c) => '#' + new THREE.Color(c).getHexString();

// ---- static batching: merge every non-moving mesh under `root` into one mesh per material
// (+ one merged outline). Cuts a big map from hundreds of draw calls to a few dozen — matters on Quest.
export function bakeStatic(root, isDynamic) {
  root.updateMatrixWorld(true);
  const groups = new Map(), kill = [], outs = [], c = new THREE.Color();   // nearly everything lands in ONE vertex-coloured material, whatever its colour
  const put = (key, mat, g, color, glow) => { if (!groups.has(key)) groups.set(key, { mat, list: [] }); g.userData.color = color; g.userData.glow = glow; groups.get(key).list.push(g); };
  const visit = (o, dyn) => {
    dyn = dyn || isDynamic(o);
    if (!dyn && o.isMesh && o.material !== outlineMat && !o.isSprite) {
      const g = toWorld(o);
      if (g) {
        const mt = o.material, own = Object.prototype.hasOwnProperty.call(mt, 'customProgramCacheKey'), lit = mt.emissive && mt.emissive.getHex() ? mt.emissiveIntensity : 0;
        if (mt.type === 'MeshToonMaterial' && !mt.transparent && !mt.map && !mt.vertexColors && (!lit || mt.emissive.equals(mt.color))) put('toon' + mt.side, bakedToon(mt.side), g, mt.color, lit);
        else if (mt.type === 'MeshBasicMaterial' && !mt.transparent && !mt.map && !own && !mt.vertexColors) put('basic' + mt.side + mt.fog + mt.toneMapped, bakedBasic(mt), g, mt.color, 0);
        else put(mt.uuid, mt, g, null, 0);
        for (const c of o.children) if (c.isMesh && c.material === outlineMat) outs.push(toWorld(c));
        kill.push(o);
      }
    }
    for (const c of [...o.children]) if (!(c.isMesh && c.material === outlineMat)) visit(c, dyn);
  };
  visit(root, false);
  for (const o of kill) { o.parent && o.parent.remove(o); }
  const out = new THREE.Group(); out.name = 'baked';
  if (outs.length) groups.set('outline', { mat: outlineMat, list: outs });
  // four corners each, so what's behind you isn't drawn
  for (const { mat, list } of groups.values()) {
    let verts = 0, mx = 0, mz = 0; for (const g of list) { g.computeBoundingSphere(); const b = g.boundingSphere.center; verts += g.attributes.position.count; mx += b.x / list.length; mz += b.z / list.length; }
    const parts = [[], [], [], []]; for (const g of list) parts[verts < 6000 ? 0 : (g.boundingSphere.center.x > mx ? 1 : 0) + (g.boundingSphere.center.z > mz ? 2 : 0)].push(g);
    for (const p of parts) if (p.length) { const m = new THREE.Mesh(merge(p), mat); m.matrixAutoUpdate = false; if (mat === outlineMat) m.geometry.boundingSphere.radius += 0.3; out.add(m); }
  }
  root.add(out);
  return out;
}
const bakedCache = new Map();
function bakedToon(side) {
  let m = bakedCache.get(side); if (m) return m;
  m = pretty(new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: grad, side }), { gloss: 0.15, world: true }); const old = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    old(s); s.vertexShader = 'attribute float rcGlow; varying float vRcGlow;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvRcGlow = rcGlow;');
    s.fragmentShader = 'varying float vRcGlow;\n' + s.fragmentShader.replace('if (rcHi > 0.3) {\n  float rcDist', 'if (rcHi > 0.3 && vRcGlow < 0.01) {\n  float rcDist').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vRcGlow;').replace('max(emissive.r, max(emissive.g, emissive.b))', 'vRcGlow');
  };
  m.customProgramCacheKey = () => 'rcbaked'; bakedCache.set(side, m); return m;
}
function bakedBasic(o) { const k = 'b' + o.side + o.fog + o.toneMapped; let m = bakedCache.get(k); if (!m) bakedCache.set(k, m = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, side: o.side, fog: o.fog, toneMapped: o.toneMapped })); return m; }
function toWorld(o) {
  let g = o.geometry; if (!g || !g.attributes.position || !g.attributes.normal) return null;
  g = g.index ? g.toNonIndexed() : g.clone();
  g.applyMatrix4(o.matrixWorld);
  return g;
}
function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const tint = !!list[0].userData.color, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = tint ? new Float32Array(n * 3) : null, glow = tint ? new Float32Array(n) : null;
  let k = 0;
  for (const g of list) {
    const c = g.attributes.position.count, q = g.userData.color; pos.set(g.attributes.position.array, k * 3); nor.set(g.attributes.normal.array, k * 3);
    if (tint) { for (let i = k; i < k + c; i++) { col[i * 3] = q.r; col[i * 3 + 1] = q.g; col[i * 3 + 2] = q.b; } glow.fill(g.userData.glow, k, k + c); } k += c; g.dispose();
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (tint) { m.setAttribute('color', new THREE.BufferAttribute(col, 3)); m.setAttribute('rcGlow', new THREE.BufferAttribute(glow, 1)); }
  m.computeBoundingSphere();
  return m;
}
