// LOOT BOXES. They turn up around the map and drop out of people you K.O. Touch one, punch one or shoot one and 2 to 4 things
// come flying out. Pure luck, always free: nothing here is ever sold, and the odds are printed on the site.
import * as THREE from '../vendor/three.module.min.js?v=12260031';
import * as P from './physics.js?v=12260031';
import { GEO, mesh, textSprite, setColor } from './gfx.js?v=12260031';
import { fighters, hitHooks, stun } from './combat.js?v=12260031';
import { makeBody, ENV } from './world.js?v=12260031';
import { active } from './projectiles.js?v=12260031';
import { BLADES, BLADE_ORDER } from './blades.js?v=12260031';
import { SHIELD_FINDS } from './shields.js?v=12260031';
import { impact } from './fx.js?v=12260031';
import { play } from './sfx.js?v=12260031';

export const TIERS = [
  { name: 'COMMON', color: 0x7fd8ff }, { name: 'RARE', color: 0x5bff7a }, { name: 'EPIC', color: 0xb45bff }, { name: 'LEGENDARY', color: 0xffc524 },
];
const BOX = [0.60, 0.27, 0.10, 0.03];                                      // what kind of box turns up
const ITEM = [[0.70, 0.24, 0.05, 0.01], [0.45, 0.38, 0.14, 0.03], [0.20, 0.42, 0.30, 0.08], [0, 0.35, 0.40, 0.25]];   // what each thing inside it is
export const COUNT = [0.5, 0.33, 0.17];                                    // 2, 3 or 4 things
export const PITY = 10;                                                    // this many boxes with nothing LEGENDARY and the next one has it for sure
const roll = (odds, rnd) => { let r = rnd(); for (let i = 0; i < odds.length; i++) { r -= odds[i]; if (r < 0) return i; } return odds.length - 1; };
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const heal = (pl, n) => { pl.health = Math.min(pl.maxHealth || 100, pl.health + n); };
const guns = (g) => (g.settings.guns === 'off' || g.settings.mode === 'sword' ? [] : Object.keys(g.weaponTable).filter((id) => !g.weapons.owned.has(id)));
const blades = (g) => BLADE_ORDER.filter((id) => id !== 'fists' && !g.swords.has(id));

/** ok = can it come out right now. go = what it does; it may return a better name for itself. */
export const ITEMS = [
  { id: 'snack', t: 0, name: 'SNACK +20 HP', go: (g) => heal(g.player, 20) },
  { id: 'fizz', t: 0, name: 'FIZZY DRINK: BOOST', go: (g) => g.player.addBoost(60) },
  { id: 'ammo', t: 0, name: 'FULL AMMO', ok: (g) => !!g.weapons.current, go: (g) => { for (const id of g.weapons.owned) g.weapons.ammo[id] = g.weaponTable[id].ammo; } },
  { id: 'balls', t: 0, name: 'SOME BALLS', go: (g, at) => { for (let i = 0; i < 3; i++) { const l = g.loot.balls; if (l.length >= 9) { const b = l.shift(); b.pos.copy(at).y += 1; b.vel.set((i - 1) * 4, 8, 0); l.push(b); continue; } const b = makeBody(g.scene, 'ball', at.clone().add(new THREE.Vector3(i - 1, 0.6, 0)), 0.8, pick([0xee1068, 0xffc524, 0x39e6ff]), { mass: 1.5, bounce: 0.8 }); b.vel.set((i - 1) * 4, 8, Math.random() * 6 - 3); g.loot.balls.push(b); } } },
  { id: 'lint', t: 0, name: 'POCKET LINT (+1 HP)', go: (g) => heal(g.player, 1) },
  { id: 'gun', t: 1, name: 'A GUN', ok: (g) => guns(g).length > 0, go: (g, at, now) => { const id = pick(guns(g)); if (!id) return; g.weapons.grant(id, now); return g.weaponTable[id].name; } },
  { id: 'blade', t: 1, name: 'A SWORD', ok: (g) => blades(g).length > 0, go: (g) => { const id = pick(blades(g)); if (!id) return; g.swords.grant(id); return BLADES[id].name; } },
  { id: 'shield', t: 1, name: 'A SHIELD', ok: (g) => SHIELD_FINDS.some((id) => !g.shields.owned.has(id)), go: (g) => g.shields.grant(pick(SHIELD_FINDS.filter((id) => !g.shields.owned.has(id)))) },
  { id: 'meal', t: 1, name: 'WHOLE PIZZA +50 HP', go: (g) => heal(g.player, 50) },
  { id: 'bomb', t: 1, name: 'OH NO, A BOMB', go: (g, at) => g.loot.boom(at) },
  { id: 'double', t: 2, name: 'DOUBLE DAMAGE 12s', go: (g, at, now) => { g.player.lootMul = 2; g.loot.mulT = now + 12; } },
  { id: 'over', t: 2, name: 'INSTANT OVERDRIVE', go: (g) => { const o = g.overdrive; o.meter = 100; o.until = o.now + 8; } },
  { id: 'zap', t: 2, name: 'EVERYONE FREEZE', go: (g, at, now) => { for (const f of fighters) if (f !== g.player && f.team !== g.player.team && !f.isBoss && f.feet) stun(f, 3, now); play('zap', null, 0.9); } },
  { id: 'arms', t: 3, name: 'THE WHOLE ARMOURY', ok: (g) => guns(g).length >= 3, go: (g, at, now) => { for (let i = 0; i < 4; i++) { const id = pick(guns(g)); if (id) g.weapons.grant(id, now); } } },
  { id: 'fit', t: 3, name: 'AN OUTFIT', ok: (g) => !['explore', 'free'].includes(g.settings.mode), go: (g) => g.outfits.award() },
  { id: 'god', t: 3, name: 'FULL HP + TRIPLE DAMAGE 8s', go: (g, at, now) => { heal(g.player, 999); g.player.addBoost(100); g.player.lootMul = 3; g.loot.mulT = now + 8; } },
];
/** What's in the box: 2 to 4 different things. sure = the pity box, one LEGENDARY guaranteed. */
export function fill(tier, g, sure = false, rnd = Math.random) {
  const n = 2 + roll(COUNT, rnd), out = [], can = ITEMS.filter((i) => !i.ok || i.ok(g));
  for (let k = 0; k < n; k++) { let t = k === 0 && sure ? 3 : roll(ITEM[tier], rnd), l = []; while (t >= 0 && !(l = can.filter((i) => i.t === t && !out.includes(i))).length) t--; if (!l.length) l = can.filter((i) => !out.includes(i)); out.push(l[Math.floor(rnd() * l.length)]); }
  return out.sort((a, b) => a.t - b.t);   // best thing last
}

const MODES = new Set(['shootout', 'free', 'brawl', 'team', 'royale', 'sudden', 'sword', 'storm', 'laststand', 'zombies', 'hill', 'boss', 'ladder']), MAX = 6, _v = new THREE.Vector3(), _h = new THREE.Vector3();
export class Loot {
  constructor(game) {
    this.game = game; this.boxes = []; this.flying = []; this.balls = []; this.mulT = 0; this.dry = 0; this.free = [];
    hitHooks.push((f, h) => { if (h.source !== game.player || f === game.player || f.health > 0 || f.isMimic || f.isProp || !this.on || !f.feet || Math.random() > 0.4) return; const p = f.feet(); if (p.y > ENV.killY + 8) this.drop(p.clone().setY(p.y + 1.1)); });
  }
  reset() {
    for (const b of this.boxes) this.put(b); this.boxes.length = 0; for (const q of this.flying) this.bin(q); for (const b of this.balls) this.game.scene.remove(b.mesh); this.flying.length = this.balls.length = 0; this.mulT = 0; this.game.player.lootMul = 1; this.on = false; this.spots = null; this.nextT = 0;
  }
  put(b) { b.g.visible = false; this.free.push(b); }
  bin(q) { if (!q.s) return; this.game.scene.remove(q.s); q.s.material.map.dispose(); q.s.material.dispose(); q.s = null; }
  make() {
    const g = new THREE.Group(), add = (geo, c, x, y, z, py, e = 0.35) => { const m = mesh(geo, c, { parent: g, emissive: e }); m.scale.set(x, y, z); m.position.y = py; return m; };
    const box = add(GEO.box, 0xffffff, 1, 0.7, 1, 0), lid = add(GEO.box, 0xf8f4e6, 1.12, 0.22, 1.12, 0.46), band = add(GEO.box, 0xf8f4e6, 0.24, 0.98, 1.16, 0.08), halo = add(GEO.ring, 0xffffff, 1.7, 1.7, 1.7, -0.45, 1); halo.rotation.x = Math.PI / 2;
    const q = textSprite('?', '#ffffff', 0.75); q.position.y = 1.15; g.add(q); g.userData.keep = true; this.game.scene.add(g); return { g, box, lid, halo };
  }
  drop(at, tier = roll(BOX, Math.random)) {
    if (this.boxes.length >= MAX) this.put(this.boxes.shift());
    const b = this.free.pop() || this.make(); if (b.g.parent !== this.game.scene) this.game.scene.add(b.g); b.tier = tier; b.safe = false; b.home = at.clone(); b.t0 = this.game.now; b.g.visible = true; setColor(b.box, TIERS[tier].color, 0.35); setColor(b.halo, TIERS[tier].color, 1); this.boxes.push(b); return b;
  }
  /** Somewhere on the map that isn't inside a wall or on top of another box. */
  place() {
    const m = this.game.modes; if (!this.spots) this.spots = m.spots(24, 7, m.mapRange ? m.mapRange() : 40, 1.1).filter((p) => !P.overlapSphere(p, 0.45, (c) => c.active !== false && !c.tags.projectile));
    const l = this.spots.filter((p) => this.boxes.every((b) => b.home.distanceTo(p) > 6) && p.distanceTo(this.game.player.pos) > 6); if (l.length) this.drop(pick(l).clone());
  }
  tick(dt, now) {
    const g = this.game, pl = g.player; this.on = !g.inLobby && MODES.has(g.settings.mode); if (!this.on) { if (this.boxes.length || this.flying.length || this.mulT) this.reset(); return; } if (dt <= 0) return;
    if (this.mulT && now > this.mulT) { this.mulT = 0; pl.lootMul = 1; }
    if (now > this.nextT) { if (!this.nextT) { for (let i = 0; i < 3; i++) this.place(); } else if (this.boxes.length < 4) this.place(); this.nextT = now + 14; }
    const me = pl.center(_v).clone();
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      const b = this.boxes[i], p = b.g.position; p.copy(b.home); p.y += Math.sin(now * 2.4 + b.home.x) * 0.14; b.g.rotation.y = now * 1.1; b.g.scale.setScalar(Math.min(1, 0.2 + (now - b.t0) * 3)); b.halo.rotation.z = now * 2; if (now - b.t0 < 0.5) continue;
      let mine = pl.health > 0 && !pl.arenaOut && (p.distanceTo(me) < 1.7 || p.distanceTo(g.hands.left.worldPos(_h)) < 0.9 || p.distanceTo(g.hands.right.worldPos(_h)) < 0.9);
      if (!mine) for (const q of active) if (q.owner === pl && q.pos.distanceTo(p) < 1.1) { mine = true; break; }
      if (mine) { this.boxes.splice(i, 1); const bit = !b.safe && g.chaos.bite(b); this.put(b); if (!bit) this.open(b, now); continue; }
      for (const f of fighters) if (f !== pl && f.feet && !f.isBoss && f.health > 0 && p.distanceTo(_h.copy(f.feet()).setY(f.feet().y + 0.9)) < 1.2) { this.boxes.splice(i, 1); this.put(b); if (f.maxHealth || f.health <= 100) f.health = Math.min(f.maxHealth || 100, f.health + 25); impact(p.clone(), 0xff5a5a, 'STOLEN!', 1.3); play('ringloss', p, 0.7); break; }
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {   // each thing pops up, hangs for a look, then flies into you
      const q = this.flying[i], a = now - q.t; if (a < 0) continue; if (!q.s) { q.s = textSprite(q.item.name, '#' + new THREE.Color(TIERS[q.item.t].color).getHexString(), 0.3 + q.item.t * 0.07); g.scene.add(q.s); play(q.item.t > 1 ? 'perfect' : 'pop', q.at, 0.8); g.juice.burst(q.at.clone(), TIERS[q.item.t].color, 8 + q.item.t * 10, 5, { size: 0.12, life: 0.6 }); }
      const up = Math.min(1, a / 0.3); q.s.position.copy(q.at); q.s.position.y += up * (0.5 + q.k * 0.45); if (a > 1) q.s.position.lerp(_h.copy(me).setY(me.y + 0.2), Math.min(1, (a - 1) / 0.35)); if (a < 1.35) continue;
      this.bin(q); this.flying.splice(i, 1); if (pl.health <= 0) continue;
      const T = TIERS[q.item.t], better = q.item.go(g, q.at, now), name = better || q.item.name; if (q.item.t === 3) { g.modes.say('LEGENDARY!', '#ffc524', 1.8, name); g.screens.play('win', { pri: 4, text: 'LEGENDARY!' }); play('overdrive', null, 1); } else if (better) impact(me.clone().setY(me.y + 0.9), T.color, name, 1.2); play('ring', null, 0.6);
    }
  }
  open(b, now) {
    const g = this.game, at = b.g.position.clone(), T = TIERS[b.tier], things = fill(b.tier, g, this.dry >= PITY - 1); this.dry = things.some((i) => i.t === 3) ? 0 : this.dry + 1;
    g.juice.burst(at, T.color, 34, 8, { size: 0.18, life: 0.8, up: 4, colors: [T.color, 0xffffff, 0xee1068] }); g.juice.ring(at, new THREE.Vector3(0, 1, 0), T.color, 3, 0.45); impact(at, T.color, `${T.name} BOX x${things.length}`, 1.2 + b.tier * 0.2); play('clang', at, 0.8); play('pop', at, 1); g.outfits.style(4);
    things.forEach((item, k) => this.flying.push({ item, k, at: at.clone(), t: now + 0.2 + k * 0.3, s: null })); this.last = things.map((i) => i.id); return things;
  }
  /** Bombs in the box: launches you, hurts everybody else. */
  boom(at) {
    const g = this.game, pl = g.player; impact(at, 0xff6a1a, 'BOOM!', 1.8); play('fire', at, 1); g.juice.burst(at, 0xff6a1a, 40, 12, { size: 0.24, life: 0.8, colors: [0xff6a1a, 0xffc524, 0x3a3040] });
    if (pl.pos.distanceTo(at) < 7) { pl.vel.y = Math.max(pl.vel.y, 20); pl.state = 'air'; pl.jumped = true; pl.t.grounded = -99; pl.refill(); }
    for (const f of [...fighters]) { if (f === pl || f.team === pl.team || !f.feet || !f.hit) continue; const d = f.feet().clone().sub(at), n = d.length(); if (n < 7) f.hit({ damage: 14 * (1 - n / 10), base: 9, growth: 3, time: g.now, dir: d.setY(1).normalize(), point: at.clone(), source: pl, team: pl.team }); }
  }
}
