// SHIELDS. One rides on your back. Reach over your shoulder and squeeze to grab it, with either hand.
//   it faces where that hand points   bullets bounce off (perfect timing sends them home)   swing it = bash   trigger = throw it
import * as THREE from '../vendor/three.module.min.js?v=12291906';
import * as P from './physics.js?v=12291906';
import { GEO, mesh, textSprite, setColor } from './gfx.js?v=12291906';
import { artTexture, swirlTexture } from './murals.js?v=12291906';
import { boardModel } from './skate.js?v=12291906';
import { fighters, stun } from './combat.js?v=12291906';
import { bodies } from './world.js?v=12291906';
import { hooks } from './projectiles.js?v=12291906';
import { impact } from './fx.js?v=12291906';
import { play } from './sfx.js?v=12291906';

export const SHIELDS = {
  plate:   { name: 'PIN PLATE',    r: 0.42, hp: 70,  bash: 1,   chain: 2, color: 0xffc524, art: 0, desc: 'bullets bounce off' },
  door:    { name: 'RIOT DOOR',    r: 0.6,  hp: 140, bash: 1.3, chain: 1, color: 0x7fb4ff, art: 5, absorb: true, door: true, desc: 'huge. eats bullets, gives you boost' },
  mirror:  { name: 'DISCO DISC',   r: 0.4,  hp: 60,  bash: 1,   chain: 2, color: 0xff5fe0, mirror: true, desc: 'sends every bullet back to whoever fired it' },
  spikes:  { name: 'SPIKE LID',    r: 0.42, hp: 70,  bash: 2,   chain: 2, color: 0xff4d4d, art: 4, spikes: true, desc: 'punch it and it punches back' },
  frisbee: { name: 'FRISBEE',      r: 0.36, hp: 45,  bash: 0.8, chain: 6, color: 0x5bff7a, art: 2, desc: 'made to be thrown. hits six people' },
  bubble:  { name: 'BUBBLE MAKER', r: 0.32, hp: 80,  bash: 0.8, chain: 1, color: 0x39e6ff, bubble: true, desc: 'hold grip = blocks every side' },
  deck:    { name: 'SKATE DECK',   r: 0.36, hp: 60,  bash: 2.2, chain: 3, color: 0xff7a1a, deck: true, desc: 'your skateboard. hit people with it' },
};
export const SHIELD_FINDS = Object.keys(SHIELDS).filter((k) => k !== 'deck');
const NO = new Set(['race', 'rings', 'tutorial', 'targets', 'combo']), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), _n = V(), _c = V(), _d = V(), _e = V(), _q = new THREE.Quaternion();
let rimGeo = null;
/** Front of the shield looks down -Z, like everything else you hold. */
export function shieldModel(id, kind = 0) {
  const S = SHIELDS[id], g = new THREE.Group(), add = (geo, c, x, y, z, px, py, pz, o = {}) => { const m = mesh(geo, c, { parent: g, ...o }); m.scale.set(x, y, z); m.position.set(px, py, pz); return m; };
  if (S.deck) { const b = boardModel(kind); b.rotation.x = -Math.PI / 2; b.rotation.y = Math.PI; g.add(b); g.traverse((o) => { o.userData.keep = true; }); return g; }
  const pane = new THREE.MeshBasicMaterial({ color: S.color, transparent: true, opacity: 0.2, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }), face = (map, geo, z) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map })); m.rotation.y = Math.PI; m.position.z = z; g.add(m); };
  if (S.door) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.14), pane); g.add(p); for (const k of [-1, 1]) { add(GEO.box, 0x2b3a78, 0.06, 1.2, 0.06, k * 0.42, 0, 0); add(GEO.box, 0x2b3a78, 0.9, 0.06, 0.06, 0, k * 0.58, 0); } add(GEO.box, 0xffc524, 0.84, 0.1, 0.035, 0, 0.1, 0); face(artTexture(S.art), new THREE.PlaneGeometry(0.62, 0.42), -0.03); g.children.at(-1).position.y = -0.2;
  } else {
    rimGeo = rimGeo || new THREE.TorusGeometry(1, 0.075, 10, 36); add(rimGeo, S.color, S.r, S.r, S.r, 0, 0, 0); g.add(new THREE.Mesh(new THREE.CircleGeometry(S.r, 32), pane)); const c = new THREE.CircleGeometry(S.r * (S.spikes ? 0.74 : 0.86), 32); if (S.art !== undefined || S.mirror) face(S.mirror ? swirlTexture() : artTexture(S.art), c, -0.02);
    if (S.mirror) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; add(GEO.box, i % 2 ? 0xffffff : 0xdfe6ff, 0.075, 0.075, 0.02, Math.cos(a) * S.r * 0.78, Math.sin(a) * S.r * 0.78, -0.035, { outline: false, emissive: 0.5 }); }
    if (S.spikes) for (let i = 0; i < 9; i++) { const a = i / 8 * 6.283, k = i === 8 ? 0 : S.r * 0.86; add(GEO.cone, 0xeaf0ff, 0.075, i === 8 ? 0.22 : 0.15, 0.075, Math.cos(a) * k, Math.sin(a) * k, -0.09).rotation.x = -Math.PI / 2; }
    if (S.bubble) { add(GEO.cyl, 0xee1068, 0.2, 0.05, 0.2, 0, 0, -0.03).rotation.x = Math.PI / 2; add(GEO.sphere, 0xffffff, 0.12, 0.12, 0.12, 0, 0, -0.06, { emissive: 0.6 }); }
  }
  add(GEO.box, 0x241640, 0.05, 0.05, 0.22, 0, 0, 0.1, { outline: false }).scale.set(0.2, 0.04, 0.03); g.traverse((o) => { o.userData.keep = true; }); return g;
}

export class Shields {
  constructor(game) {
    this.game = game; this.models = {}; this.picks = []; this.owned = new Set(); this.hp = {}; this.current = null; this.hand = null; this.fly = null;
    this.bub = new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 16), new THREE.MeshBasicMaterial({ color: 0x39e6ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false })); this.bub.visible = false; this.bub.userData.keep = true; game.scene.add(this.bub);
    hooks.shield = (p) => this.bullet(p); const prev = game.player.guard; game.player.guard = (h) => (this.guard(h) ? 0 : prev ? prev(h) : 1);
  }
  get S() { return this.current && SHIELDS[this.current]; }
  get up() { return !!this.hand && !this.fly && this.hp[this.current] > 0; }
  reset() { for (const p of this.picks) this.game.scene.remove(p.g); this.picks.length = 0; this.owned.clear(); this.hp = {}; this.current = this.hand = this.fly = null; this.need = true; this.brokeT = 0; this.bub.visible = false; for (const k in this.models) this.models[k].visible = false; }
  model() { const k = this.current === 'deck' ? 'deck' + this.game.skate.kind : this.current; if (!k) return null; if (!this.models[k]) { this.models[k] = shieldModel(this.current, this.game.skate.kind); this.game.scene.add(this.models[k]); } for (const j in this.models) this.models[j].visible = j === k; return this.models[k]; }

  grant(id, quiet) {
    this.owned.add(id); this.hp[id] = SHIELDS[id].hp; if (!this.current || (!quiet && !this.fly)) this.current = id; if (quiet) return SHIELDS[id].name;
    this.game.modes.say(SHIELDS[id].name, '#' + new THREE.Color(SHIELDS[id].color).getHexString(), 1.8, this.hand ? SHIELDS[id].desc.toUpperCase() : this.game.vr ? 'REACH OVER YOUR SHOULDER + GRIP' : 'P = GRAB IT OFF YOUR BACK'); return SHIELDS[id].name;
  }
  lose(id) { this.owned.delete(id); if (this.current !== id) return; if (this.hand) this.stow(true); this.fly = null; this.current = [...this.owned][0] || null; if (!this.current) for (const k in this.models) this.models[k].visible = false; }
  cycle(step) { const l = [...this.owned]; if (l.length < 2 || this.fly) return; this.current = l[(l.indexOf(this.current) + step + l.length) % l.length]; impact(this.game.hands[this.hand || 'left'].worldPos(V()), this.S.color, this.S.name, 0.5); play('grab', null, 0.5); }
  toggle(hand) {
    const g = this.game; if (!this.current || this.fly || this.game.party.surf === this.current) return false; if (this.hand === hand.side) { this.stow(); return true; }
    if (!(this.hp[this.current] > 0)) { const l = [...this.owned].find((k) => this.hp[k] > 0); if (!l) { impact(hand.worldPos(V()), 0xff4d4d, 'BROKEN', 0.6); play('block', null, 0.4); return true; } this.current = l; }
    if (this.hand) this.stow(true);
    this.hand = hand.side; this.t0 = g.now; if (hand.isLeft) { this.had = g.swords.holstered; } else { this.had = g.weapons.holstered; g.weapons.holstered = true; g.weapons.releaseHook(); }
    play('draw', null, 0.9); hand.pulse(0.9, 80); return true;
  }
  /** Back on your back. Whatever that hand had before comes out again. */
  stow(quiet) { const g = this.game; if (!this.hand) return; if (this.hand === 'right') g.weapons.holstered = this.had; else g.swords.holstered = this.had; if (!quiet) { play('stow', null, 0.8); g.hands[this.hand].pulse(0.4, 40); } this.hand = null; }

  normal(out) { return this.game.hands[this.hand].forward(out).normalize(); }
  centre(out) { return this.game.hands[this.hand].worldPos(out).addScaledVector(this.normal(_n), 0.12); }
  get raised() { return !this.game.vr && this.game.deskInput.mouse.r; }
  get bubbling() { return this.S.bubble && this.game.hands[this.hand].in?.grip.held; }
  /** Is something heading along `v` (unit) stopped by the way you are holding it? */
  covers(v) { return this.bubbling || -v.dot(this.normal(_n)) > (this.game.vr ? 0.72 : this.raised ? 0.3 : 0.82); }
  perfect() { const h = this.game.hands[this.hand]; return this.game.now - this.t0 < 0.35 || (this.game.vr ? h.swing > 2 : this.game.now - (this.raiseT ?? -9) < 0.28); }
  pay(n, at) {
    const id = this.current; this.hp[id] -= n; this.hurtT = this.game.now; this.flash = this.game.now; if (this.hp[id] > 0) return;
    this.hp[id] = 0; this.mend = this.mend || {}; this.mend[id] = this.game.now + 8; impact(at.clone(), 0xff4d4d, 'SHIELD BROKE!', 1.4); play('clang', at, 1); play('pop', at, 1); this.game.juice.burst(at.clone(), this.S.color, 30, 8, { size: 0.16, life: 0.8 }); this.stow(true);
  }
  bullet(p) {
    const pl = this.game.player; if (!this.up || p.team === pl.team || pl.arenaOut) return false; const sp = p.vel.length(); if (sp < 0.5) return false; const S = this.S, n = this.normal(_n).clone(), c = this.centre(_c), v = _d.copy(p.vel).divideScalar(sp), to = _e.copy(p.pos).sub(c), along = to.dot(n), side = Math.sqrt(Math.max(0, to.lengthSq() - along * along));
    const disc = v.dot(n) < 0 && along > -0.3 && along < 0.4 + p.radius && side < S.r * 1.25 + p.radius; if (!disc && !(p.pos.distanceTo(pl.center(_e)) < (this.bubbling ? 1.35 : 1.05) + p.radius && this.covers(v))) return false;
    const g = this.game, hand = g.hands[this.hand], perfect = this.perfect(), at = p.pos.clone(); g.overdrive.register('redirect'); hand.pulse(1, 70); this.pay(perfect ? 0 : Math.max(2, p.cfg.damage * 1.6), at);
    if ((S.absorb && !perfect) || !p.cfg.canReflect || p.cfg.burst) { pl.addBoost(8); play('block', at, 0.8); impact(at, S.color, S.absorb ? 'NOM' : 'BLOCK!', 0.7); p.despawn(); return true; }
    const dir = V().copy(v).addScaledVector(n, -2 * v.dot(n)); if (disc === false || dir.dot(n) < 0.1) dir.copy(n); const s = p.shooter;
    if ((S.mirror || perfect) && s && s !== pl && s.feet && s.health > 0) dir.copy(s.feet()).setY(s.feet().y + (s.height || 1.6) * 0.55).sub(at).normalize(); else hand.aimAssist(dir, 14);
    p.redirect(dir.multiplyScalar(Math.max(18, sp * (perfect ? 1.5 : S.mirror ? 1.25 : 1))), pl.team, pl, g.now); p.pos.addScaledVector(n, 0.15); play(perfect ? 'perfect' : 'clang', at, 0.9); impact(at, perfect ? 0xffffff : S.color, perfect ? 'PERFECT!' : 'BLOCK!', perfect ? 1.2 : 0.7); g.juice.burst(at, S.color, perfect ? 18 : 7, 6, { size: 0.1, life: 0.35 }); return false;
  }
  guard(h) {
    if (!this.up || h.source === this.game.player) return false; const g = this.game, pl = g.player, s = h.source, v = V(); if (s && s.feet && h.melee) v.copy(pl.pos).sub(s.feet()).setY(0); else v.copy(h.dir || UP); if (v.lengthSq() < 1e-4) return false; if (!this.covers(v.normalize())) return false;
    const perfect = this.perfect(), at = (h.point || pl.pos).clone(); this.pay(perfect ? 0 : h.damage * 1.5, at); g.hands[g.shields.hand || 'left'].pulse(1, 110);
    if (h.melee && s && !s.isBoss && (perfect || (SHIELDS[this.current]?.spikes))) { stun(s, perfect ? 1.3 : 0.5, g.now); if (this.S.spikes) s.hit({ damage: 6, base: 5, growth: 3, dir: v.clone().negate(), point: at, source: pl, team: pl.team, time: g.now }); impact(at, 0xffffff, perfect ? 'PARRY!' : 'OW!', 1.2); play('perfect', at, 0.8); }
    return true;
  }
  /** The hand holding it: bash and throw. */
  handTick(hand, input, now) {
    if (!this.up) return; const g = this.game, S = this.S;
    if (input.trigger.pressed && !g.commander.menu) { const dir = hand.forward(V()).normalize(); hand.aimAssist(dir, 12); this.fly = { pos: this.centre(V()), v: dir.multiplyScalar(32).addScaledVector(g.player.vel, 0.4), side: this.hand, left: S.chain, walls: 3, hit: new Set(), until: now + 1.7, back: false }; play('whoosh', null, 1); hand.pulse(0.8, 90); g.overdrive.register('armshot'); return; }
    if (hand.swing < 2.4 || now < (this.bashT || 0) || (!g.vr && g.deskInput.punchT >= 1)) return; const c = this.centre(V()), n = this.normal(V());
    for (const f of fighters) { if (f.team === g.player.team || f.dead || f.active === false || f.arenaOut || f.health <= 0 || P.capsulePointDist(f.feet(), f.radius, f.height, c) > S.r + 0.3) continue; this.bashT = now + 0.45; f.hit({ damage: 5 * S.bash, base: 9 * Math.sqrt(S.bash), growth: 6, melee: true, dir: n.clone().setY(0.45), point: c, source: g.player }); if (!f.isBoss) stun(f, 0.35, now); impact(c, S.color, S.deck ? 'BONK!' : S.spikes ? 'STABBY!' : 'BASH!', 1.1); play(S.deck ? 'thunk' : 'clang', c, 1); hand.pulse(1, 120); g.hitStop(0.06); g.overdrive.register('hit'); return; }
    hand.shoveProps(c, S.r, 1.6);
  }
  tickFly(dt, now) {
    const f = this.fly, g = this.game, pl = g.player, hand = g.hands[f.side], home = hand.worldPos(V()); if (f.left <= 0 || now > f.until || f.pos.distanceTo(home) > 24) f.back = true;
    if (f.back) { const to = home.sub(f.pos), d = to.length(); if (d < 0.7 || now > f.until + 4) { this.fly = null; hand.pulse(0.9, 70); play('catch', f.pos, 0.8); if (this.hand && (hand.holding || this.hand !== f.side)) this.stow(true); return; } f.v.copy(to).multiplyScalar(Math.max(38, pl.vel.length() + 20) / d); }
    const steps = Math.max(1, Math.ceil(f.v.length() * dt / 0.3)); for (let i = 0; i < steps; i++) {
      f.pos.addScaledVector(f.v, dt / steps); if (!f.back) { const h = P.overlapSphere(f.pos, 0.28, (c) => c.active !== false && !c.tags.projectile && !c.tags.body); if (h) { f.pos.addScaledVector(h.n, h.depth); if (f.v.dot(h.n) < 0) f.v.reflect(h.n); play('clang', f.pos, 0.7); impact(f.pos.clone(), this.S.color, null, 0.4); if (--f.walls < 0) f.back = true; else this.next(f, 20); } }
      for (const q of fighters) { if (q.team === pl.team || f.hit.has(q) || q.active === false || q.arenaOut || q.dead || q.health <= 0 || P.capsulePointDist(q.feet(), q.radius, q.height, f.pos) > 0.5) continue; f.hit.add(q); f.left--; q.hit({ damage: 6 + this.S.bash * 2, base: 7, growth: 6, dir: f.v.clone().normalize(), point: f.pos.clone(), source: pl, time: now }); if (!q.isBoss) stun(q, 0.4, now); play('clang', f.pos, 1); impact(f.pos.clone(), this.S.color, `RICOCHET x${f.hit.size}`, 0.8 + f.hit.size * 0.15); g.overdrive.register('hit'); if (f.left > 0) { f.until = now + 1.2; if (!this.next(f, 16)) f.back = true; } }
    }
  }
  /** Bounce toward somebody it hasn't hit yet. */
  next(f, range) { let b = null, bd = range; for (const q of fighters) { if (q.team === this.game.player.team || f.hit.has(q) || q.active === false || q.arenaOut || q.dead || q.health <= 0) continue; const d = q.feet().distanceTo(f.pos); if (d < bd) { bd = d; b = q; } } if (!b) return false; f.v.copy(b.feet()).setY(b.feet().y + (b.height || 1.6) * 0.55).sub(f.pos).setLength(34); return true; }

  event(e) { const pl = this.game.player; if (e === 'board') this.lose('deck'); if (e === 'unboard' && pl.hasBoard) this.grant('deck', true); }
  place() {
    const g = this.game; this.need = false; if (NO.has(g.settings.mode)) return; const s = g.player.spawn, pts = g.modes.spots(34, 8, g.modes.mapRange(), 1.15).reverse().filter((p) => g.skate.boards.every((b) => b.g.position.distanceTo(p) > 3) && !P.overlapSphere(p, 0.5, (c) => !c.tags.projectile)).slice(0, 6), k = Math.floor(Math.random() * SHIELD_FINDS.length); pts.unshift(V(s.x - 2.4, s.y + 1.2, s.z + 1.2));
    pts.forEach((p, i) => { const id = SHIELD_FINDS[(k + i) % SHIELD_FINDS.length], S = SHIELDS[id], o = new THREE.Group(), m = shieldModel(id); m.scale.setScalar(1.15); o.add(m); const ring = mesh(GEO.ring, S.color, { parent: o, emissive: 0.8, outline: false }); ring.rotation.x = Math.PI / 2; ring.scale.setScalar(0.7); ring.position.y = -0.7; const l = textSprite(S.name, '#' + new THREE.Color(S.color).getHexString(), 0.2); l.position.y = 0.85; o.add(l); o.position.copy(p); g.scene.add(o); this.picks.push({ g: o, m, id, y: p.y, back: 0 }); });
  }
  tick(frame, dt, now) {
    const g = this.game, pl = g.player; if (g.inLobby) { if (this.owned.size || this.picks.length) this.reset(); return; } if (this.need && dt > 0) this.place();
    const me = pl.center(V()); for (const p of this.picks) { const on = now > p.back, d = p.g.position.distanceTo(pl.pos); p.g.visible = on && d < 55; if (!p.g.visible) continue; p.m.rotation.y = now * 1.4 + p.y; p.g.position.y = p.y + Math.sin(now * 2 + p.g.position.x) * 0.1; if (pl.arenaOut || pl.health <= 0 || (this.owned.has(p.id) && this.hp[p.id] > 0) || p.g.position.distanceTo(me) > 1.35) continue; p.back = now + 18; play('catch', p.g.position, 0.9); this.grant(p.id); }
    if (this.raised && !this.wasUp) this.raiseT = now; this.wasUp = this.raised;
    for (const id of this.owned) { if (this.hp[id] <= 0) { if (now > (this.mend?.[id] ?? 0)) { this.hp[id] = SHIELDS[id].hp * 0.6; if (id === this.current) impact(me.setY(me.y + 0.5), SHIELDS[id].color, 'SHIELD FIXED', 0.8); } } else if (now - (this.hurtT ?? -9) > 2.5) this.hp[id] = Math.min(SHIELDS[id].hp, this.hp[id] + dt * 9); }
    if (this.fly && dt > 0) this.tickFly(dt, now);
  }
  draw(now) {
    this.bub.visible = false; const g = this.game; if (g.inLobby || !this.current) return; const m = this.model(); if (g.player.arenaOut || g.party.surf === this.current || (!(this.hp[this.current] > 0) && !this.fly)) { m.visible = false; return; }
    if (this.fly) { m.position.copy(this.fly.pos); m.rotation.set(Math.PI / 2, 0, now * 22); m.scale.setScalar(1); return; }
    if (this.hand) { const h = g.hands[this.hand]; m.position.copy(this.centre(V())); h.obj.getWorldQuaternion(m.quaternion); m.scale.setScalar(now - (this.flash ?? -9) < 0.1 ? 1.12 : 1); if (this.bubbling) { this.bub.visible = true; this.bub.position.copy(g.player.center(V())).y += 0.1; this.bub.scale.setScalar(1 + Math.sin(now * 9) * 0.02); } return; }
    const yaw = g.player.rig.rotation.y + g.holsters.yaw + Math.PI, b = g.body; _q.setFromAxisAngle(UP, yaw); m.quaternion.copy(_q); m.position.copy(b.v[2]).lerp(b.v[1], 0.62).add(_e.set(0, 0, -0.3).applyQuaternion(_q)); m.scale.setScalar(this.S.door ? 0.62 : 0.85);
  }
}
