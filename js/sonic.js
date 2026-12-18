// Sonic-style movement tech: a clean high-speed circle around one rival completes a CYLOOP.
import * as THREE from '../vendor/three.module.min.js?v=20261218';
import { fighters } from './combat.js?v=20261218';
import { impact } from './fx.js?v=20261218';
import { play } from './sfx.js?v=20261218';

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
    target.hit({ damage: 4.5, base: 5.5, growth: 4, dir: launch, point, source: player, time: now });
    target.cyloopReady = now + 4;
    impact(point, 0x42f5d1, 'CYLOOP!', 1.2);
    play('cyloop', point, 0.85);
    tracks.delete(target);
  }
  for (const target of tracks.keys()) if (!seen.has(target)) tracks.delete(target);
}
