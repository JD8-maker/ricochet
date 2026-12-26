// SKATING. Jet-set rules: you hold your speed, ramps are fast, rails pull you in, and coming off the top of a ramp drops you back
// into it. No meshes here, only movement; skate.js draws the board.
import * as THREE from '../vendor/three.module.min.js?v=12260031';
import * as P from './physics.js?v=12260031';
import { GRAVITY, ENV } from './world.js?v=12260031';

const UP = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _n = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _g = new THREE.Vector3(), _q = new THREE.Quaternion();
export const R = { cruise: 14, accel: 11, max: 46, turn: 3.1, slideTurn: 6, catch: 2.1, slope: 0.6, ollie: 8.6, stick: 1.2 };

/** What the wheels are on: any slope, right up to vertical, as long as we aren't flying off it. */
export function wheels(pl) {
  const near = pl.grounded, hit = P.overlapSphere(_p.copy(pl.pos).setY(pl.pos.y + pl.radius), pl.radius + (near ? 0.22 : 0.06), (c) => pl.colliderFilter(c) && !c.tags.skipGround && (c.kind === 'shape' || _p.y >= topOf(c)));
  if (!hit || hit.n.y < (hit.col.kind === 'shape' ? -0.1 : 0.64)) return null;
  if (_g.copy(pl.vel).sub(hit.col.vel).dot(hit.n) > R.stick) return null;   // leaving the surface
  return hit;
}
const topOf = (c) => (c.kind === 'box' ? c.max.y : c.kind === 'cyl' ? c.y1 : c.c.y);

export function ride(pl, f, wish, dt) {
  const n = _n.copy(pl.groundNormal), v = pl.vel.sub(pl.platformVel), now = pl.now, flat = n.y > 0.6; pl.t.grounded = now; pl.refill(); pl.vert = null;
  v.addScaledVector(n, -v.dot(n)); let s = v.length(); if (pl.rideSpeed && s < pl.rideSpeed && s > pl.rideSpeed * 0.72) { v.setLength(pl.rideSpeed); s = pl.rideSpeed; }   // rolling onto a ramp costs nothing
  v.addScaledVector(_g.set(0, -GRAVITY * ENV.grav * R.slope, 0).projectOnPlane(n), dt); s = v.length();
  const w = Math.min(1, wish.length()), cruise = R.cruise * pl.statMul * ENV.speedMul * Math.sqrt(pl.char.speed);
  if (w > 0.05) {
    _w.copy(wish).divideScalar(wish.length()).applyQuaternion(_q.setFromUnitVectors(UP, n)).projectOnPlane(n); if (_w.lengthSq() > 1e-4) _w.normalize();
    if (s < 2.5 && flat) v.addScaledVector(_w, 26 * w * dt);
    else if (s > 0.01) {
      _d.copy(v).divideScalar(s); const c = _d.dot(_w), back = f.move.y < -0.4 && c < -0.3;
      if (back && flat) s = Math.max(0, s - 20 * dt);
      else { if (c > -0.75) steer(_d, _w, n, (f.slide.held ? R.slideTurn : R.turn) * w * (n.y < 0.5 ? 0.6 : 1) * dt); if (flat && s < cruise) s = Math.min(cruise, s + R.accel * w * dt); }   // rolling backwards out of a ramp? forward still means go
      v.copy(_d).multiplyScalar(s);
    }
  }
  s = v.length(); const drag = s > cruise ? 1.1 : w > 0.05 ? 0 : 0.8; if (s > 0.01 && flat) v.multiplyScalar(Math.max(0, s - drag * dt) / s);
  if (!flat && s > 17) v.multiplyScalar((s - 6 * dt) / s);   // so a half-pipe tops out instead of launching you into orbit
  pl.boosting = false;
  if (f.dash.pressed && now >= pl.t.dashReady) { if (s < 1) v.copy(pl.headFlat(_d)).projectOnPlane(n).setLength(17); else v.setLength(Math.max(17 * pl.statMul, s + 3)); pl.t.dashReady = now + 0.6; pl.onEvent('dash'); }
  else if (f.dash.held && pl.boost > 0 && s > 1) { v.setLength(Math.min(R.max * 0.75, Math.max(s, s + 26 * dt))); pl.boost = Math.max(0, pl.boost - 32 * dt); pl.boostIdle = 0; pl.boosting = true; }
  v.clampLength(0, R.max); pl.rideSpeed = v.length();
  if (f.slide.pressed && pl.rideSpeed < 3) { hopOff(pl); v.add(pl.platformVel); return; }
  if (pl.wantsJump() || now - pl.t.flipPressed <= 0.05) {   // ollie: off a ramp you go where the ramp points you
    if (n.y > 0.6) { v.y = Math.max(0, v.y) + R.ollie; } else { v.addScaledVector(n, 2); v.y += R.ollie * 0.6; }
    v.add(pl.platformVel); pl.state = 'air'; pl.t.jumpPressed = -99; pl.t.grounded = -99; pl.jumped = true; pl.rideSpeed = 0; pl.onEvent('jump'); return;
  }
  if (n.y > 0.5) v.addScaledVector(n, -0.8); v.add(pl.platformVel);
}
const _x = new THREE.Vector3();
function steer(d, to, n, max) { _x.crossVectors(d, to); const a = Math.atan2(_x.dot(n), d.dot(to)); d.applyAxisAngle(n, Math.max(-max, Math.min(max, a))).normalize(); }

/** Just left the ground: off something steep, remember it so gravity can hand you back. */
export function leftGround(pl) { const n = pl.groundNormal; pl.vert = n.y < 0.5 && pl.vel.y > 2.5 && !pl.jumped ? { n: n.clone().setY(0).normalize() } : null; pl.rideSpeed = 0; }
export function inAir(pl, dt, wish) { if (!pl.vert) return; const push = wish.dot(pl.vert.n); if (push < 0) wish.addScaledVector(pl.vert.n, -push); const c = pl.vel.dot(pl.vert.n); pl.vel.addScaledVector(pl.vert.n, (0.22 - c) * Math.min(1, 9 * dt)); }

export function hopOn(pl) { pl.skate = true; pl.hasBoard = true; pl.rideSpeed = 0; if (pl.state === 'slide') pl.state = 'ground'; pl.onEvent('board'); }
export function hopOff(pl) { pl.skate = false; pl.vert = null; pl.rideSpeed = 0; pl.onEvent('unboard'); }
