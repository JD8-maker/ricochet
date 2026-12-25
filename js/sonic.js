// Sonic-style movement tech: a clean high-speed circle around one rival completes a CYLOOP.
import * as THREE from '../vendor/three.module.min.js?v=12252342';
import { fighters } from './combat.js?v=12252342';
import { impact } from './fx.js?v=12252342';
import { play } from './sfx.js?v=12252342';

const tracks = new Map();
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function startTrack(angle, radius, now) {
  return { angle, radius, progress: 0, direction: 0, started: now, at: now };
}

export function tickCyloop(player, now) {
  const speed = Math.hypot(player.vel.x, player.vel.z);
  const seen = new Set();
  for (const target of fighters) {
    if (target === player || target.team === player.team || target.active === false || target.dead ||
        target.arenaOut || target.health <= 0 || target.isCore || !target.feet || !target.hit ||
        (target.root && !target.root.visible) || now < (target.cyloopReady || 0)) {
      tracks.delete(target);
      continue;
    }
    const feet = target.feet();
    const dx = player.pos.x - feet.x, dz = player.pos.z - feet.z;
    const radius = Math.hypot(dx, dz);
    if (speed < 11.5 || radius < 2.2 || radius > 6.2) {
      tracks.delete(target);
      continue;
    }
    seen.add(target);
    const angle = Math.atan2(dz, dx);
    let track = tracks.get(target);
    if (!track || now - track.at > 0.45 || now - track.started > 3.6 || Math.abs(radius - track.radius) > 1.8) {
      tracks.set(target, startTrack(angle, radius, now));
      continue;
    }
    const delta = wrapAngle(angle - track.angle);
    track.angle = angle; track.at = now; track.radius = track.radius * 0.82 + radius * 0.18;
    if (Math.abs(delta) > 0.65) {
      tracks.set(target, startTrack(angle, radius, now));
      continue;
    }
    if (!track.direction && Math.abs(delta) > 0.02) track.direction = Math.sign(delta);
    if (track.direction) track.progress = Math.max(0, track.progress + delta * track.direction);
    if (track.progress < Math.PI * 2 - 0.5 || now - track.started < 0.7) continue;

    const point = target.center ? target.center(new THREE.Vector3()) : feet.clone().add(new THREE.Vector3(0, 0.9, 0));
    const launch = feet.clone().sub(player.pos).setY(0.8).normalize();
    target.hit({ melee: true, damage: 4.5, base: 5.5, growth: 4, dir: launch, point, source: player, time: now });
    target.cyloopReady = now + 4;
    impact(point, 0x42f5d1, 'CYLOOP!', 1.2);
    play('cyloop', point, 0.85);
    tracks.delete(target);
  }
  for (const target of tracks.keys()) if (!seen.has(target)) tracks.delete(target);
}

export function tickPerfectDodge(player, shots, now, game) {
  const dashAt = Number.isFinite(player.t.lastDashAt) ? player.t.lastDashAt : -99;
  if (now < dashAt || now - dashAt > 0.18 || player.t.perfectDashUsedAt === dashAt ||
      Math.hypot(player.vel.x, player.vel.z) < 10) return false;

  const center = player.center(new THREE.Vector3());
  let best = null, bestMiss = Infinity;
  for (const shot of shots) {
    if (shot.state !== 'flying' || shot.team === player.team || shot.rider || shot.holder ||
        shot.tagHand || shot.orbit || shot.mine || shot.vortex) continue;
    const rel = shot.pos.clone().sub(center);
    const relativeVel = shot.vel.clone().sub(player.vel);
    const speedSq = relativeVel.lengthSq();
    if (speedSq < 1e-4) continue;
    const t = -rel.dot(relativeVel) / speedSq;
    if (t < 0.02 || t > 0.2) continue;
    const miss = rel.addScaledVector(relativeVel, t).length();
    const contact = player.radius + shot.radius;
    if (miss <= contact + 0.06 || miss > contact + 0.72 || miss >= bestMiss) continue;
    best = shot; bestMiss = miss;
  }
  if (!best) return false;

  const validTarget = (f) => f && f !== player && f.team !== player.team &&
    f.active !== false && !f.dead && !f.arenaOut && f.health !== 0 &&
    !(f.root && !f.root.visible) && f.feet;
  let target = validTarget(best.shooter) ? best.shooter : null;
  if (!target) {
    let nearest = Infinity;
    for (const f of fighters) {
      if (!validTarget(f)) continue;
      const d = f.feet().distanceToSquared(best.pos);
      if (d < nearest) { nearest = d; target = f; }
    }
  }
  const aim = target
    ? (target.center ? target.center(new THREE.Vector3()) : target.feet().clone().setY(target.feet().y + 1))
    : best.pos.clone().addScaledVector(best.vel, -1);
  aim.sub(best.pos);
  if (aim.lengthSq() < 1e-4) aim.copy(best.vel).negate();
  const speed = Math.max(24, best.vel.length());
  best.redirect(aim.normalize().multiplyScalar(speed), player.team, player, now);
  best.trajectoryAction = 'return';

  player.t.perfectDashUsedAt = dashAt;
  player.boost = Math.min(100, player.boost + 12);
  player.boostIdle = 0;
  if (game.overdrive) game.overdrive.register('perfectDodge');
  if (game.bulletTime) game.bulletTime(0.24);
  impact(best.pos, 0x62efff, 'PERFECT DODGE!', 1.15);
  play('perfect', best.pos, 0.9);
  if (game.input && game.input.pulse) {
    game.input.pulse('left', 0.9, 85);
    game.input.pulse('right', 0.9, 85);
  }
  return true;
}
