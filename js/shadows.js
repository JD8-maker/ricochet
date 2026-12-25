// Soft blob shadows under fighters, props and pickups. One draw call. The floor under each thing is remembered for a
// moment, so this costs a few floor checks a frame instead of fifty.
import * as THREE from '../vendor/three.module.min.js?v=12252322';
import * as P from './physics.js?v=12252322';
import { bodies } from './world.js?v=12252322';
import { fighters } from './combat.js?v=12252322';

const N = 96, FAR = 55, UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const _p = new THREE.Vector3(), _c = new THREE.Vector3(), _eye = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _col = new THREE.Color();
const solid = (c) => !c.tags || (!c.tags.trigger && !c.tags.boostpad && !c.tags.body && !c.tags.projectile);

export class Shadows {
  constructor(scene) {
    const geo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vP; varying float vA; void main() { vP = position.xz; vA = instanceColor.r; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vP; varying float vA; void main() { gl_FragColor = vec4(0.012, 0.006, 0.035, vA * (1.0 - smoothstep(0.25, 1.0, length(vP)))); }',
    });
    this.im = new THREE.InstancedMesh(geo, mat, N); this.im.frustumCulled = false; this.im.renderOrder = -1; this.im.setColorAt(0, _col);
    this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.im.instanceColor.setUsage(THREE.DynamicDrawUsage); this.im.count = 0; scene.add(this.im);
    this.floor = new WeakMap(); this.n = 0;
  }
  blob(who, p, r, reach, now) {
    const d2 = p.distanceToSquared(_eye); if (this.n >= N || d2 > FAR * FAR) return;
    let f = this.floor.get(who); if (!f) this.floor.set(who, f = { t: -1, hit: false, y: 0, at: new THREE.Vector3(1e9, 0, 0), n: new THREE.Vector3() });
    if (now > f.t || now < f.t - 1 || f.at.distanceToSquared(p) > 0.25) {
      f.t = now + (d2 < 400 ? 0.05 : 0.3); f.at.copy(p);
      const h = P.raycast(p, DOWN, reach, solid, 0.4); f.hit = !!h;
      if (h) {   // the ray walks in 40 cm steps: home in on the real surface
        let lo = h.dist - 0.4, hi = h.dist; f.n.copy(UP);
        for (let i = 0; i < 5; i++) { const mid = (lo + hi) / 2, o = P.overlapSphere(_c.copy(p).setY(p.y - mid), 0.03, solid); if (o) { hi = mid; if (o.n.y > 0.4) f.n.copy(o.n); } else lo = mid; }
        f.y = p.y - lo;
      }
    }
    const up = p.y - f.y; if (!f.hit || up > reach) return;
    const k = Math.max(0, 1 - up / reach), fade = 1 - Math.max(0, Math.sqrt(d2) - 40) / 15; r *= 1.25 - 0.45 * k;
    this.im.setMatrixAt(this.n, _m.compose(_c.set(p.x, f.y, p.z).addScaledVector(f.n, 0.025), _q.setFromUnitVectors(UP, f.n), _s.set(r, r, r))); this.im.setColorAt(this.n++, _col.setRGB(0.62 * k * fade, 0, 0));
  }
  tick(game, now) {
    this.n = 0;
    if (!game.inLobby) {
      game.camera.getWorldPosition(_eye);
      for (const f of fighters) if (f === game.player || (f.root && f.root.visible !== false && !f.dead)) this.blob(f, _p.copy(f.feet()).setY(f.feet().y + 0.4), Math.max(0.3, f.radius || 0.3) * 1.75, 14, now);
      for (const list of [game.modes.swordPickups, game.modes.gunPickups, game.modes.healingPickups]) for (const k of list || []) if (k.obj && k.obj.visible) this.blob(k, k.obj.position, 0.55, 4, now);
      for (const b of bodies) if (!b.anchor && b.mesh.visible) this.blob(b, b.pos, b.radius * 1.5, 8, now);
    }
    this.im.count = this.n; this.im.instanceMatrix.needsUpdate = true; this.im.instanceColor.needsUpdate = true;
  }
}
