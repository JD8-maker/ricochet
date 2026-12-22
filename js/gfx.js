// Cel-shaded look: 3-band toon gradient + inverted-hull outlines + cached comic text sprites.
import * as THREE from '../vendor/three.module.min.js?v=12220200';

const grad = new THREE.DataTexture(new Uint8Array([70, 70, 70, 255, 165, 165, 165, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;

const toonCache = new Map();
export function toon(color, emissive = 0) {
  const key = color + ':' + emissive;
  let m = toonCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: grad });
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
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vec3 wn = normalize(mat3(modelMatrix) * normal);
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
const textCache = new Map();
export function textTexture(text, color = '#fff', fontPx = 96, stroke = true) {
  const key = text + color + fontPx;
  let t = textCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = `italic 900 ${fontPx}px Impact, "Arial Black", sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + fontPx * 0.6;
  c.width = w; c.height = Math.ceil(fontPx * 1.4);
  ctx.font = `italic 900 ${fontPx}px Impact, "Arial Black", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (stroke) { const d = fontPx * 0.07; ctx.lineJoin = 'round'; ctx.lineWidth = fontPx * 0.18; ctx.strokeStyle = '#050814'; ctx.fillStyle = '#050814';
    ctx.strokeText(text, w / 2 + d, c.height / 2 + d); ctx.fillText(text, w / 2 + d, c.height / 2 + d); ctx.strokeText(text, w / 2, c.height / 2); }
  ctx.fillStyle = color; ctx.fillText(text, w / 2, c.height / 2);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.aspect = w / c.height;
  textCache.set(key, t);
  return t;
}

export function textSprite(text, color, height = 0.3) {
  const tex = textTexture(text, color);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true }));
  s.scale.set(height * tex.userData.aspect, height, 1);
  return s;
}
export function setSpriteText(s, text, color, height) {
  const tex = textTexture(text, color);
  s.material.map = tex; s.material.needsUpdate = true;
  s.scale.set(height * tex.userData.aspect, height, 1);
}

export const hex = (c) => '#' + new THREE.Color(c).getHexString();

// ---- static batching: merge every non-moving mesh under `root` into one mesh per material
// (+ one merged outline). Cuts a big map from hundreds of draw calls to a few dozen — matters on Quest.
export function bakeStatic(root, isDynamic) {
  root.updateMatrixWorld(true);
  const groups = new Map(); // material -> [geometry in world space]
  const outlines = [];
  const kill = [];
  const visit = (o, dyn) => {
    dyn = dyn || isDynamic(o);
    if (!dyn && o.isMesh && o.material !== outlineMat && !o.isSprite) {
      const g = toWorld(o);
      if (g) {
        const mt = o.material;
        const key = mt.type + ':' + mt.color.getHex() + ':' + (mt.emissive ? mt.emissive.getHex() + '/' + mt.emissiveIntensity : '') + ':' + mt.opacity;
        if (!groups.has(key)) groups.set(key, { mat: mt, list: [] });
        groups.get(key).list.push(g);
        for (const c of o.children) if (c.isMesh && c.material === outlineMat) outlines.push(toWorld(c));
        kill.push(o);
      }
    }
    for (const c of [...o.children]) if (!(c.isMesh && c.material === outlineMat)) visit(c, dyn);
  };
  visit(root, false);
  for (const o of kill) { o.parent && o.parent.remove(o); }
  const out = new THREE.Group(); out.name = 'baked';
  for (const { mat, list } of groups.values()) { const m = new THREE.Mesh(merge(list), mat); m.frustumCulled = false; out.add(m); }
  if (outlines.length) { const m = new THREE.Mesh(merge(outlines), outlineMat); m.frustumCulled = false; out.add(m); }
  root.add(out);
  return out;
}
function toWorld(o) {
  let g = o.geometry; if (!g || !g.attributes.position || !g.attributes.normal) return null;
  g = g.index ? g.toNonIndexed() : g.clone();
  g.applyMatrix4(o.matrixWorld);
  return g;
}
function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let k = 0;
  for (const g of list) { pos.set(g.attributes.position.array, k * 3); nor.set(g.attributes.normal.array, k * 3); k += g.attributes.position.count; g.dispose(); }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.computeBoundingSphere();
  return m;
}
