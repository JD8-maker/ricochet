// Pooled comic-book impact bursts: a popping toon ball + a "POW!" word that floats up.
import * as THREE from '../vendor/three.module.min.js?v=12182148';
import { GEO, mesh, setColor, textSprite, setSpriteText, hex } from './gfx.js?v=12182148';

const POOL = 14;
const items = [];
let next = 0, scene = null;

export function initFx(sc) {
  scene = sc;
  for (let i = 0; i < POOL; i++) {
    const root = new THREE.Group();
    const ball = mesh(GEO.lowSphere, 0xffdd33, { parent: root, emissive: 0.6 });
    const word = textSprite('POW', '#fff', 0.3);
    root.add(word);
    root.visible = false;
    scene.add(root);
    items.push({ root, ball, word, t: 1, size: 1 });
  }
}

export function impact(pos, color, word = null, size = 1) {
  if (!scene) return;
  const it = items[next]; next = (next + 1) % POOL;
  it.root.position.copy(pos);
  it.root.visible = true;
  setColor(it.ball, color, 0.6);
  it.word.visible = !!word;
  if (word) setSpriteText(it.word, word, hex(color), 0.3 * size);
  it.t = 0; it.size = size;
  it.word.material.rotation = (Math.random() - 0.5) * 0.4;
}

export function updateFx(dt) {
  for (const it of items) {
    if (it.t >= 1) continue;
    it.t += dt / 0.45;
    if (it.t >= 1) { it.root.visible = false; continue; }
    const k = it.t;
    const s = it.size * (k < 0.25 ? (k / 0.25) * 0.55 : 0.55 * (1 - (k - 0.25) / 0.75));
    it.ball.scale.setScalar(Math.max(0.001, s));
    it.word.position.y = (0.3 + k * 0.5) * it.size;
    it.word.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
  }
}
