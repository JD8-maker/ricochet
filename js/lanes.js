// COSMIC LANES' working bowling alley: three racks of ten giant pins you can bowl, shoot, sword or bodyslam. Knock the lot
// down within a few seconds of the first one and it's a strike. All thirty pins are two draw calls.
import * as THREE from '../vendor/three.module.min.js?v=12250353';
import * as P from './physics.js?v=12250353';
import { makeBody } from './world.js?v=12250353';
import { toonMap, outlineMat } from './gfx.js?v=12250353';
import { SHAPES, hooks } from './projectiles.js?v=12250353';
import { impact } from './fx.js?v=12250353';
import { play } from './sfx.js?v=12250353';

const PR = 0.36, PH = 2.6;   // pin height: taller than you
export const pinSpots = [];   // [{x, z}] head pins, filled in by the map builder, emptied when the map goes
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(PH, PH, PH), _m = new THREE.Matrix4(), _ax = new THREE.Vector3(), _c = new THREE.Color();

export function rackPins(scene, x, z) {
  const pins = [];
  for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) {
    const b = makeBody(scene, 'crate', new THREE.Vector3(x + (i - r / 2) * 1.6, PR, z - r * 1.4), new THREE.Vector3(PR * 2, PR * 2, PR * 2), 0xffffff, { mass: 3, bounce: 0.35 });
    b.col.max.y += PH - PR * 2;   // it slides around on a small ball, but you can hit it anywhere up to the crown
    b.mesh.visible = false; b.mesh.clear(); b.isPin = true; pins.push(b);   // drawn instanced below
  }
  pinSpots.push({ x, z, pins, first: 0, down: 0, resetAt: 0, scored: true });
}

export class Lanes {
  constructor(game, scene) {
    this.game = game; const mat = toonMap({ color: 0xffffff }), n = 30, stripe = new THREE.CylinderGeometry(0.077, 0.085, 0.035, 14);
    const out = outlineMat.clone(); out.vertexShader = out.vertexShader.replace('modelMatrix * vec4(position, 1.0)', 'modelMatrix * instanceMatrix * vec4(position, 1.0)').replace('mat3(modelMatrix)', 'mat3(modelMatrix * instanceMatrix)'); out.side = THREE.BackSide;
    this.ims = [new THREE.InstancedMesh(SHAPES.pin, mat, n), new THREE.InstancedMesh(SHAPES.pin, out, n), new THREE.InstancedMesh(stripe, toonMap({ color: 0xee1068 }), n)];
    for (const m of this.ims) { m.frustumCulled = false; m.visible = false; scene.add(m); } this.frames = 0; this.pre = hooks.plow;
  }
  reset() { for (const L of pinSpots) this.rack(L); }
  rack(L) { for (const b of L.pins) { b.pos.copy(b.home); b.vel.set(0, 0, 0); b.fell = 0; b.fallAxis = null; P.translateCollider(b.col, _p.set(b.home.x - b.col.min.x - PR, b.home.y - b.col.min.y - PR, b.home.z - b.col.min.z - PR), 1); b.col.vel?.set(0, 0, 0); } L.down = 0; L.first = 0; L.resetAt = 0; L.scored = true; }
  tick(dt, now) {
    const live = pinSpots.length > 0; for (const m of this.ims) m.visible = live; if (!live) return;
    let k = 0;
    for (const L of pinSpots) {
      let down = 0;
      for (const b of L.pins) {
        if (!b.fell && (Math.hypot(b.pos.x - b.home.x, b.pos.z - b.home.z) > 0.45 || b.vel.lengthSq() > 9)) {
          b.fell = now; b.fallAxis = new THREE.Vector3(b.vel.z, 0, -b.vel.x + 0.01).normalize(); if (!L.first) { L.first = now; L.scored = false; } play('thunk', b.pos, 0.35);
          const v = b.vel.length(); if (v > 5) for (const o of L.pins) if (o !== b && !o.fell && o.pos.distanceTo(b.pos) < 2.6) { const d = _p.copy(o.pos).sub(b.pos).setY(0).normalize(); if (d.dot(b.vel) > v * 0.1) o.vel.addScaledVector(d, v * 0.62).setY(3 + Math.random() * 3); }
        }
        if (b.fell) down++;
        const t = b.fell ? now - b.fell : 0, a = b.fell ? Math.min(Math.PI / 2, t * 4.2) + (b.vel.lengthSq() > 4 ? t * 7 : 0) : 0;
        if (b.fell) { _q.setFromAxisAngle(b.fallAxis, a); if (b.vel.lengthSq() < 4) { b.lie = b.lie || 0; } } else _q.identity();
        const y = b.fell && b.vel.lengthSq() < 4 ? b.pos.y + 0.06 : b.pos.y + PH / 2 - PR;
        _m.compose(_p.set(b.pos.x, y, b.pos.z), _q, _s); this.ims[0].setMatrixAt(k, _m); this.ims[1].setMatrixAt(k, _m);
        _p.set(0, 0.235 * PH, 0).applyQuaternion(_q); _m.compose(_p.add(_ax.set(b.pos.x, y, b.pos.z)), _q2.copy(_q), _s); this.ims[2].setMatrixAt(k++, _m);
      }
      L.down = down;
      if (!L.scored && now > L.first + (down === 10 ? 0.5 : 3)) {   // the frame is over: score it
        L.scored = true; L.resetAt = now + 7; const at = new THREE.Vector3(L.x, 4.5, L.z), g = this.game, near = g.player.pos.distanceTo(at) < 75;
        if (down === 10) { impact(at, 0xffc524, 'STRIKE!', 3); play('pins', at, 1); if (near) { g.screens.play('strike', { pri: 3 }); g.overdrive.register('trick'); g.outfits.style(40); g.player.addBoost(40); g.player.health = Math.min(g.player.maxHealth || 100, g.player.health + 15); } }
        else { impact(at, 0xffffff, down === 9 ? 'NINE. NINE!' : `${down} DOWN`, 1.8); }
      }
      if (L.resetAt && now > L.resetAt) { this.rack(L); play('catch', L.pins[0].pos, 0.6); }
    }
    for (const m of this.ims) { m.count = k; m.instanceMatrix.needsUpdate = true; }
    void _c;
  }
}
