// SPIRE SIEGE (on TOPPLE TOWERS): 2, 4 or 8 teams, each with a tower and a SPAWN CORE inside it (first floor).
//   - KO'd (void or health depleted) = respawn at your core... if it's still standing.
//   - Cores take damage from anything (bombs hurt them most). They also die if you blast the floor out from under them.
//   - Destroy every enemy core to win. Lose your core and then get KO'd = you're out.
// CPU teams: 1-2 bots each. They brawl whoever's near, and lob bombs at enemy towers the rest of the time.
import * as THREE from '../vendor/three.module.min.js?v=20261218';
import { GEO, mesh, setColor, hex } from './gfx.js?v=20261218';
import { fighters, ringOut } from './combat.js?v=20261218';
import { homingTargets, ENV } from './world.js?v=20261218';
import { spires } from './maps.js?v=20261218';
import { blockAt, TEAM_NAMES, TEAM_COLORS } from './blocks.js?v=20261218';
import { Dummy } from './dummy.js?v=20261218';
import { spawn, BOMB } from './projectiles.js?v=20261218';
import { impact } from './fx.js?v=20261218';
import { play } from './sfx.js?v=20261218';

const CORE_HP = 200;
const BOT_BOMB = { ...BOMB, lifetime: 2.8, damage: 10 };

export class Siege {
  constructor(game, scene, modes) { this.game = game; this.scene = scene; this.modes = modes; this.teams = []; this.bots = []; this.objs = []; }

  start(nTeams) {
    const g = this.game, pl = g.player;
    const pick = nTeams >= 8 ? [0, 1, 2, 3, 4, 5, 6, 7] : nTeams >= 4 ? [0, 2, 4, 6] : [0, 4];
    this.teams = pick.map((ti, k) => {
      const S = spires[ti], id = k === 0 ? 0 : 10 + k;
      const team = { k, id, ti, S, color: S.color, name: k === 0 ? 'YOU' : TEAM_NAMES[ti], coreAlive: true, out: false, members: [] };
      team.core = this.makeCore(team);
      return team;
    });
    // you: spawn on your first floor, next to your core
    pl.team = 0;
    pl.spawn.copy(this.teams[0].S.spawn).add(new THREE.Vector3(-2.4, 0.1, 0));
    pl.maxHealth = 100; pl.health = pl.maxHealth;
    this.koSeen = pl.ringOuts; this.playerOut = false;
    // bots
    const per = nTeams >= 8 ? 1 : 2;
    for (const t of this.teams.slice(1)) for (let i = 0; i < per; i++) {
      const sp = t.S.door.clone().add(new THREE.Vector3(i * 1.5 - 0.75, 0.2, 0));
      const b = new Dummy(this.scene, sp, pl);
      b.setMode(4); b.setGunMode(['map', 'all', 'off'].includes(g.settings.guns) ? g.settings.guns : 'map'); b.team = t.id; b.teamName = t.name; b.siegeTeam = t; b.koSeen = b.ringOuts;
      const halo = mesh(GEO.ring, t.color, { parent: b.root, emissive: 0.9, outline: false }); halo.rotation.x = Math.PI / 2; halo.scale.setScalar(0.7); halo.position.y = 2.25;
      b.nextBomb = 3 + Math.random() * 4; b.retarget = 0;
      t.members.push(b); this.bots.push(b);
    }
  }

  makeCore(team) {
    const p = team.S.spawn.clone();
    const g = new THREE.Group(); g.position.copy(p); this.scene.add(g); this.objs.push(g);
    const gem = mesh(GEO.sphere, team.color, { parent: g, emissive: 0.7 }); gem.scale.set(0.9, 1.5, 0.9); gem.position.y = 1;
    const ring = mesh(GEO.ring, 0xffffff, { parent: g, emissive: 0.9, outline: false }); ring.scale.setScalar(1.8); ring.position.y = 1; ring.rotation.x = Math.PI / 2;
    const beam = mesh(GEO.cyl, team.color, { parent: g, outline: false }); beam.material = beam.material.clone(); beam.material.transparent = true; beam.material.opacity = 0.22; beam.material.depthWrite = false;
    beam.scale.set(0.5, 60, 0.5); beam.position.y = 31;
    const base = p.clone();
    const core = { isCore: true, team: team.id, damage: 0, ringOuts: 0, radius: 0.7, height: 2, weight: 99, hp: CORE_HP, g, gem, ring, siegeTeam: team, flash: 0,
      feet: () => base, knockback: () => {}, center: (o) => o.copy(base).setY(base.y + 1) };
    core.hit = (h) => {
      if (!team.coreAlive || this.modes.phase !== 'live') return;
      core.hp -= h.damage * 1.3; core.flash = 0.15;
      impact(base.clone().setY(base.y + 1.2), team.color, `${Math.max(0, Math.round(core.hp))}`, 0.7);
      if (core.hp <= 0) this.killCore(team, 'SHATTERED');
    };
    core.homing = { kind: 'opponent', ref: core, range: 30, bounceUp: 10, arriveRadius: 1, owner: core, point: (o) => o.copy(base).setY(base.y + 1) };
    fighters.push(core); homingTargets.push(core.homing);
    return core;
  }

  killCore(team, how) {
    if (!team.coreAlive) return;
    team.coreAlive = false; team.core.g.visible = false;
    const i = fighters.indexOf(team.core); if (i >= 0) fighters.splice(i, 1);
    const h = homingTargets.indexOf(team.core.homing); if (h >= 0) homingTargets.splice(h, 1);
    impact(team.core.feet().clone().setY(team.core.feet().y + 1.5), team.color, 'CORE DOWN!', 2.4);
    play('ringout', team.core.feet(), 1);
    this.modes.say(team.k === 0 ? 'YOUR CORE IS GONE' : `${team.name} CORE ${how}`, hex(team.color), 2.2, team.k === 0 ? "don't get KO'd now" : '');
    this.game.bulletTime(0.6);
  }

  stop() {
    for (const o of this.objs) this.scene.remove(o);
    for (const t of this.teams) { const i = fighters.indexOf(t.core); if (i >= 0) fighters.splice(i, 1); const h = homingTargets.indexOf(t.core.homing); if (h >= 0) homingTargets.splice(h, 1); }
    for (const b of this.bots) this.removeBot(b);
    this.objs = []; this.teams = []; this.bots = [];
  }
  removeBot(b) {
    const i = fighters.indexOf(b); if (i >= 0) fighters.splice(i, 1);
    for (let k = homingTargets.length - 1; k >= 0; k--) if (homingTargets[k].owner === b) homingTargets.splice(k, 1);
    b.root.parent && b.root.parent.remove(b.root); b.dead = true;
  }

  // ---------------------------------------------------------------- per frame
  tick(dt, now) {
    const g = this.game, pl = g.player, live = this.modes.phase === 'live';
    for (const t of this.teams) {
      const c = t.core;
      if (!t.coreAlive) continue;
      c.gem.rotation.y += dt * 1.5; c.ring.rotation.z += dt * 2;
      if (c.flash > 0) { c.flash -= dt; setColor(c.gem, c.flash > 0 ? 0xffffff : t.color, 0.7); }
      // knock the floor out from under it and it falls into the void
      if (!blockAt(t.S.tower, 2, 4, 2)) this.killCore(t, 'FELL');
    }
    // bots
    for (const b of this.bots) {
      if (b.dead) continue;
      if (live) { this.think(b, dt, now); b.update(dt, now); }
      if (b.health <= 0) { ringOut(b); b.root.position.copy(b.spawn); b.vel.set(0, 0, 0); impact(b.spawn.clone().setY(b.spawn.y + 1), 0xffffff, 'K.O.', 1.2); }
      if (b.ringOuts !== b.koSeen) {
        b.koSeen = b.ringOuts;
        if (!b.siegeTeam.coreAlive) { impact(b.root.position.clone(), b.siegeTeam.color, `${b.siegeTeam.name} BOT OUT`, 1.4); this.removeBot(b); }
      }
    }
    // you
    if (pl.health <= 0 && live) pl.respawn();
    if (pl.ringOuts !== this.koSeen) { this.koSeen = pl.ringOuts; if (!this.teams[0].coreAlive && live) this.playerOut = true; }
    // team elimination
    for (const t of this.teams) if (!t.out && !t.coreAlive && (t.k === 0 ? this.playerOut : t.members.every((m) => m.dead))) {
      t.out = true; if (t.k) this.modes.say(`${t.name} ELIMINATED`, hex(t.color), 1.8);
    }
    if (!live) return;
    const enemiesLeft = this.teams.slice(1).filter((t) => t.coreAlive).length;
    if (enemiesLeft === 0) this.modes.endSiege(true);
    else if (this.teams[0].out) this.modes.endSiege(false);
  }

  think(b, dt, now) {
    const pos = b.root.position;
    if (now > b.retarget) {
      b.retarget = now + 0.6;
      let best = null, bestD = 26;
      for (const f of fighters) {
        if (f === b || f.team === b.team || f.team === 2 || f.isCore || f.dead || (f === this.game.player && this.playerOut)) continue;
        const d = f.feet().distanceTo(pos); if (d < bestD) { bestD = d; best = f; }
      }
      if (!best) {
        // walk on the nearest standing enemy core
        let cd = Infinity;
        for (const t of this.teams) if (t.id !== b.team && t.coreAlive) { const d = t.core.feet().distanceTo(pos); if (d < cd) { cd = d; best = t.core; } }
        b.coreTarget = best;
      } else b.coreTarget = null;
      if (best) b.target = best.isCore ? { pos: best.feet(), hit: best.hit } : best;
    }
    // no fight nearby: route to the enemy core over the bridges (own bridge -> hub -> their bridge -> door -> core)
    if (b.coreTarget) {
      const T = b.coreTarget.siegeTeam.S, dest = this.route(pos, T, b.coreTarget);
      if (dest !== b.coreTarget) { b.target = { pos: dest, hit: () => {} }; b.nextFire = now + 1; } // don't shoot at waypoints
      else b.target = { pos: b.coreTarget.feet(), hit: b.coreTarget.hit };
    }
    // lob a bomb at the nearest enemy core (or whoever we're fighting) every few seconds
    b.nextBomb -= dt;
    if (b.canShoot() && b.nextBomb <= 0 && b.target && b.char) {
      b.nextBomb = 6 + Math.random() * 5;
      let aim = b.target.pos.clone();
      let cd = Infinity; for (const t of this.teams) if (t.id !== b.team && t.coreAlive) { const d = t.core.feet().distanceTo(pos); if (d < cd && d < 75) { cd = d; aim = t.core.feet().clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 1 + Math.random() * 4, (Math.random() - 0.5) * 6)); } }
      const from = pos.clone().setY(pos.y + 1.8), delta = aim.sub(from), T = Math.min(2.4, Math.max(0.7, delta.length() / 17));
      const v = delta.divideScalar(T); v.y += 0.5 * BOT_BOMB.gravity * T;
      spawn(BOT_BOMB, from, v, b.team, b, now); play('whoosh', from, 0.5);
    }
  }

  route(pos, T, core) {
    const flatTo = (p) => Math.hypot(pos.x - p.x, pos.z - p.z);
    if (flatTo(T.center) < 7 || flatTo(T.door) < 4) return core;            // at their door / inside: go for it
    const onHub = Math.hypot(pos.x, pos.z) < 13.5 && pos.y < 7;
    const onTheirBridge = segDist(pos, T.door, T.hubEnd) < 2.6;
    if (onTheirBridge || (onHub && flatTo(T.hubEnd) < 3)) return T.door;
    if (onHub) return T.hubEnd;
    // somewhere else (own bridge): head for the nearest bridge's hub end
    let best = null, bd = Infinity;
    for (const S of spires) { const d = segDist(pos, S.door, S.hubEnd); if (d < bd) { bd = d; best = S; } }
    return best && bd < 4 ? best.hubEnd : new THREE.Vector3(0, 2.4, 0);
  }

  statusText() {
    const parts = this.teams.map((t) => {
      const alive = t.k === 0 ? !this.playerOut : t.members.filter((m) => !m.dead).length;
      return `${t.name} ${t.coreAlive ? '◆' + Math.max(0, Math.round(t.core.hp)) : '✖'}${t.k ? ' ×' + alive : ''}`;
    });
    return parts.join('  ');
  }
}

function segDist(p, a, b) {
  const abx = b.x - a.x, abz = b.z - a.z, L = abx * abx + abz * abz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / L));
  return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
}
