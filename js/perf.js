// Keeps the headset breathing: parked things cost nothing, far-off small things aren't drawn, all the gun orbs are three draw calls.
import * as THREE from '../vendor/three.module.min.js?v=12270555';
import { GEO, outlineMat, toonMap } from './gfx.js?v=12270555';
import { WEAPONS } from './weapons.js?v=12270555';
import { CHARS, buildFigure } from './characters.js?v=12270555';
import { boardModel } from './skate.js?v=12270555';

// a hidden thing (30 parked CPUs, holstered guns...) doesn't need its matrices worked out every frame. It catches up the moment it's shown.
const update = THREE.Object3D.prototype.updateMatrixWorld;
THREE.Object3D.prototype.updateMatrixWorld = function (force) { if (this.visible || force === true && !this.parent) update.call(this, force); };

const BALL = new THREE.SphereGeometry(0.5, 12, 8), N = 96, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
export class Perf {
  constructor(game) {
    this.game = game; const glow = (k) => { const m = toonMap({ color: 0xffffff }), old = m.onBeforeCompile; m.onBeforeCompile = (s) => { old(s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)};`); }; m.customProgramCacheKey = () => 'rcglow' + k; return m; };
    const inst = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, N); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.raycast = () => {}; game.scene.add(m); return m; };
    this.orb = inst(BALL, glow(0.7)); this.ring = inst(GEO.ring, glow(0.8)); this.line = inst(BALL, outlineMat.clone());   /* its own material: sharing one between plain and instanced things re-picks the shader twice a frame */ this.line.instanceMatrix = this.orb.instanceMatrix; this.orb.setColorAt(0, _c.set(0xffffff));
    const hid = this.hid = [], hide = (o) => { if (o && o.visible) { o.visible = false; hid.push(o); } };
    game.scene.onBeforeRender = (r, sc, cam) => {
      if (game.inLobby) return; _v.setFromMatrixPosition(cam.matrixWorld);
      const far = (o, d) => o.position.distanceToSquared(_v) > d * d, m = game.modes;
      for (const p of m.gunPickups) if (far(p.obj, 20)) hide(p.obj);
      for (const p of m.swordPickups) if (far(p.obj, 45)) hide(p.obj); else if (far(p.obj, 18)) hide(p.label);
      for (const p of m.healingPickups) if (far(p.obj, 65)) hide(p.obj);
      for (const p of game.shields.picks) if (far(p.g, 45)) hide(p.g);
      for (const b of game.skate.boards) if (far(b.g, 45)) hide(b.g);
      for (const v of game.extras.vend) if (far(v.g, 60)) hide(v.g);
      game.mall.before(hide, _v);
    };
    game.scene.onAfterRender = () => { for (const o of hid) o.visible = true; hid.length = 0; };
  }
  tick() {
    const g = this.game; if (this.again > 0 && --this.again === 0) this.warm(g.renderer);   // once more, for whatever the first frames of the match built
    let k = 0; g.camera.getWorldPosition(_v);
    if (!g.inLobby) for (const p of g.modes.gunPickups) {
      if (k >= N || !p.obj.visible || p.obj.position.distanceToSquared(_v) > 110 * 110) continue;
      this.orb.setMatrixAt(k, _m.compose(p.obj.position, _q.identity(), _s.setScalar(0.4))); this.orb.setColorAt(k, _c.set(WEAPONS[p.id].color));
      this.ring.setMatrixAt(k++, _m.compose(p.obj.position, _q.setFromEuler(_e.set(Math.PI / 2, 0, p.spin)), _s.setScalar(0.68)));
    }
    this.orb.count = this.ring.count = this.line.count = k; if (!k) return;
    this.orb.instanceMatrix.needsUpdate = this.orb.instanceColor.needsUpdate = this.ring.instanceMatrix.needsUpdate = true;
  }
  /** Draw everything once, seen or not, onto an 8 pixel picture: all art, shapes and shaders reach the graphics chip NOW, not the first time you turn around. */
  warm(renderer) {
    const g = this.game, sc = g.scene, was = [], b = sc.onBeforeRender, a = sc.onAfterRender, xr = renderer.xr.enabled, old = renderer.getRenderTarget();
    if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(8, 8); this.rt.texture.colorSpace = THREE.SRGBColorSpace; this.rt.isXRRenderTarget = true; }   // same colour settings as the real screen, so the shaders match
    if (!this.spares) { this.spares = new THREE.Group(); this.spares.visible = false; for (let i = 0; i < 6; i++) this.spares.add(boardModel(i)); for (const c of CHARS) if (c.id === 'marcus') this.spares.add(buildFigure(c)); sc.add(this.spares); }   // things that turn up halfway through a match
    sc.traverse((o) => { if (o.isLight) return; was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    sc.onBeforeRender = sc.onAfterRender = () => {}; renderer.xr.enabled = false;
    try { renderer.setRenderTarget(this.rt); renderer.render(sc, g.camera); } finally {
      renderer.setRenderTarget(old); renderer.xr.enabled = xr; sc.onBeforeRender = b; sc.onAfterRender = a; for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; }
    }
  }
}
