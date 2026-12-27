// PARTY TRICKS: shield surfing, going huge, paint that does things, taunts, and the bowling scoresheet at the end.
import * as THREE from '../vendor/three.module.min.js?v=12270545';
import * as P from './physics.js?v=12270545';
import { fighters, hitHooks } from './combat.js?v=12270545';
import { impact } from './fx.js?v=12270545';
import { play } from './sfx.js?v=12270545';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), BIG = 1.6, HOT = [0xee1068, 0xffc524, 0x39e6ff, 0x5bff7a];
const TAUNTS = ['FINGER GUNS!', 'MOONWALK!', 'GUTTER DANCE!', 'KISS THE PINS!'];
const DUMB = { blade: 'got sliced like deli meat', fist: 'caught a fist with your face', gun: 'stood in front of a bullet', boom: 'hugged an explosion', fall: 'walked off the edge. nobody pushed you', mimic: 'got eaten by a box' };
const hostile = (f, pl) => f !== pl && f.team !== pl.team && f.feet && f.health > 0 && f.active !== false && !f.arenaOut && !f.isCore && !f.dead;

export class Party {
  constructor(game) {
    this.game = game; this.spots = []; this.hugeT = 0; this.surf = null; this.taunt = 0; this.clear();
    hitHooks.push((f, h) => this.onHit(f, h));
    const c = document.createElement('canvas'); c.width = 640; c.height = 440; this.x = c.getContext('2d'); this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.03), new THREE.MeshBasicMaterial({ map: this.tex, fog: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true, depthTest: false, transparent: true })); this.card.renderOrder = 990; this.card.visible = false; this.card.userData.keep = true; game.scene.add(this.card);
  }
  clear() { this.st = { kos: 0, frames: [], combo: 0, grind: 0, air: 0, speed: 0, taunts: 0, deaths: 0, dumb: null }; this.grindT = this.airT = 0; this.wasDown = false; this.shown = false; }
  reset() { this.clear(); this.spots.length = 0; this.shrink(true); this.surf = null; this.nextTaunt = 0; if (this.gloat?.f.fig) { this.gloat.f.fig.rotation.set(0, 0, 0); this.gloat.f.fig.position.set(0, 0, 0); } this.gloat = null; if (this.card) this.card.visible = false; for (const f of fighters) f.madT = 0; }
  kindOf(h) { return h.kind === 'blade' ? 'blade' : h.melee ? 'fist' : h.explosive || h.blast || h.base > 13 ? 'boom' : 'gun'; }
  onHit(f, h) {
    const g = this.game, pl = g.player; if (g.inLobby) return; f.koBy = this.kindOf(h); f.koT = g.now;
    if (f === pl) { pl.eaten = !!h.source?.isMimic; return; } if (h.source !== pl || f.isCore) return; this.st.combo = Math.max(this.st.combo, f.comboCount || 0);
    if (f.health <= 0 && !f.isMimic && this.st.lastF !== f) { this.st.lastF = f; this.st.lastT = g.now; this.st.kos++; this.st.frames.push(f.koBy); }
  }
  /** Which cartoon goes with this K.O. */
  toon(f, now) { if (!f) return 'ko'; const k = now - (f.koT ?? -9) < 1.5 ? f.koBy : 'fall'; return { blade: 'sliced', gun: 'shot', boom: 'kaboom', fall: 'byebye' }[k] || 'ko'; }

  // ---------------------------------------------------------------- HUGE
  get huge() { return this.game.now < this.hugeT; }
  roomy() { const pl = this.game.player, h = P.raycast(pl.pos.clone().setY(pl.pos.y + 0.9), UP, 2.6, (c) => c.active !== false && !c.dynamic && !c.tags.projectile && !c.tags.body, 0.1); return !h || h.dist > 2.2; }
  grow(now) {
    const g = this.game, pl = g.player; if (this.huge) return false; if (!this.roomy()) { impact(g.hands.right.worldPos(V()), 0xff5a5a, 'NO HEADROOM', 0.8); return false; }
    this.fell = false; this.hugeT = now + 10; this.wt = pl.weight; pl.weight = this.wt * 2; pl.rig.scale.setScalar(BIG); g.modes.say('HUGE!', '#5bff7a', 1.6, 'JUMP ON THEM'); play('oomph', null, 1); play('overdrive', null, 0.7); g.juice.ring(pl.pos.clone().setY(pl.pos.y + 0.1), UP, 0x5bff7a, 5, 0.5); return true;
  }
  shrink(quiet) { if (this.wt === undefined) return; const pl = this.game.player; pl.weight = this.wt; this.wt = undefined; pl.rig.scale.setScalar(1); pl.dealMul = 1; this.hugeT = 0; if (!quiet) { play('shrink', null, 0.8); impact(pl.center(V()), 0xc58bff, 'NORMAL AGAIN', 0.8); } }
  tickHuge(now) {
    const g = this.game, pl = g.player; if (this.wt === undefined) return; if (!this.huge || pl.health <= 0 || !this.roomy()) { this.shrink(); this.fell = false; return; } pl.dealMul = 1.7;
    if (!pl.grounded) { this.fell = this.fell || pl.vel.y < -5; return; } if (!this.fell) return; this.fell = false; const at = pl.pos.clone(); g.juice.ring(at.clone().setY(at.y + 0.1), UP, 0xffc524, 6, 0.45); g.juice.burst(at, 0xffc524, 26, 9, { size: 0.2, life: 0.6, colors: HOT }); play('oomph', at, 1);
    for (const f of [...fighters]) { if (!hostile(f, pl)) continue; const to = f.feet().clone().sub(at), d = to.length(); if (d > 5) continue; f.hit({ damage: 13 - d * 1.6, base: 9, growth: 9, melee: true, dir: to.setY(1.6).normalize(), point: f.feet().clone(), source: pl, time: now }); impact(f.feet().clone().setY(f.feet().y + 2), 0xffc524, 'STOMPED!', 1.2); }
  }
  // ---------------------------------------------------------------- SHIELD SURFING
  tickSurf(f, dt, now) {
    const g = this.game, pl = g.player, sh = g.shields;
    if (!this.surf) { if (!sh.hand || sh.current === 'deck' || pl.skate || !f.slide.pressed || !pl.grounded || Math.hypot(pl.vel.x, pl.vel.z) < 4 || pl.crawling) return; this.surf = sh.current; sh.stow(true); this.had = pl.hasBoard; pl.skate = true; pl.rideSpeed = 0; if (pl.state === 'slide') pl.state = 'ground'; pl.vel.setLength(Math.max(15, pl.vel.length() + 4)); g.skate.kind = 'surf:' + this.surf; g.skate.dress = null; this.bump = 0; impact(pl.pos.clone(), 0x39e6ff, 'SHIELD SURF!', 1.1); play('grab', pl.pos, 1); return; }
    const out = !pl.skate || pl.health <= 0 || pl.arenaOut || !sh.owned.has(this.surf) || (f.slide.pressed && now > (this.surfT ?? 0)); if (out) { pl.skate = false; pl.vert = null; pl.rideSpeed = 0; this.surf = null; g.skate.kind = 0; g.skate.dress = null; return; }
    const v = pl.vel.length(); if (v > 7) for (const e of [...fighters]) { if (!hostile(e, pl) || now < (e.surfT || 0) || e.feet().distanceTo(pl.pos) > 1.7) continue; e.surfT = now + 0.9; e.hit({ damage: Math.min(14, 4 + v * 0.4), base: 8 + v * 0.25, growth: 8, melee: true, dir: pl.vel.clone().setY(v * 0.5).normalize(), point: e.feet().clone().setY(e.feet().y + 0.5), source: pl, time: now }); impact(e.feet().clone().setY(e.feet().y + 1.8), 0x39e6ff, 'WIPEOUT!', 1.3); play('pins', e.feet(), 0.8); }
  }
  // ---------------------------------------------------------------- PAINT
  /** Pink bounces, yellow is glue, blue is fast. Floors only; the other colours are just pretty. */
  splash(p, n, color) { const k = { 0: 'bounce', 1: 'glue', 2: 'fast' }[color]; if (!k || n.y < 0.75) return; const l = this.spots.find((s) => s.p.distanceToSquared(p) < 0.25); if (l) { l.k = k; l.t = this.game.now; return; } this.spots.push({ p: p.clone(), k, t: this.game.now }); if (this.spots.length > 160) this.spots.shift(); }
  under(pos) { let b = null; for (const s of this.spots) if (Math.abs(s.p.y - pos.y) < 0.6 && (s.p.x - pos.x) ** 2 + (s.p.z - pos.z) ** 2 < 0.72 && (!b || s.t > b.t)) b = s; return b; }
  tickPaint(dt, now) {
    if (!this.spots.length) return; const g = this.game;
    for (const f of fighters) { if (!f.vel || !f.feet || f.isCore || f.isBoss || f.health <= 0 || f.active === false) continue; const me = f === g.player, s = this.under(f.feet()); if (!s || now - s.t < 0.6) continue;
      if (s.k === 'bounce') { if (now < (f.boingT || 0) || f.vel.y > 3 || (me && !f.grounded)) continue; f.boingT = now + 0.5; f.vel.y = 13; if (me) { f.state = 'air'; f.t.grounded = -99; f.jumped = true; f.refill(); } play('boing', f.feet(), 0.8); g.juice.ring(s.p.clone().setY(s.p.y + 0.05), UP, 0xee1068, 1.6, 0.3); }
      else if (s.k === 'fast') { const h = Math.hypot(f.vel.x, f.vel.z), top = me ? 24 : 13; if (h > 1 && h < top) { const m = Math.min(top, h + 45 * dt) / h; f.vel.x *= m; f.vel.z *= m; } }
      else if (f.team !== g.player.team) { f.vel.x *= Math.max(0, 1 - 11 * dt); f.vel.z *= Math.max(0, 1 - 11 * dt); if (f.vel.y > 0 && f.vel.y < 9) f.vel.y *= 0.6; if (now > (f.glueT || 0)) { f.glueT = now + 3; impact(f.feet().clone().setY(f.feet().y + 2), 0xffc524, 'STUCK!', 0.9); } } }
  }
  // ---------------------------------------------------------------- TAUNTS
  doTaunt(now) {
    const g = this.game, pl = g.player; if (now < (this.nextTaunt || 0) || pl.health <= 0) return; this.nextTaunt = now + 6; this.st.taunts++; const w = TAUNTS[this.taunt++ % TAUNTS.length]; g.screens.play('strike', { pri: 2, text: w }); g.modes.say(w, '#ffc524', 1.2, 'THEY DID NOT LIKE THAT'); play('catch', null, 0.9); g.juice.burst(pl.center(V()), 0xffc524, 30, 7, { size: 0.16, life: 0.8, colors: HOT }); pl.addBoost(40); g.outfits.style(4);
    for (const f of fighters) if (hostile(f, pl) && f.think && f.pos.distanceTo(pl.pos) < 35) { f.madT = now + 6; f.target = pl; impact(f.feet().clone().setY(f.feet().y + 2.2), 0xff3a3a, 'OH YOU\'RE DEAD', 0.9); }
  }
  tickTaunt(f, dt, now) {
    const g = this.game, pl = g.player, up = g.vr && pl.grounded && !f.left.grip.held && !f.right.grip.held && f.left.pos.y > f.headPos.y + 0.12 && f.right.pos.y > f.headPos.y + 0.12; this.upT = up ? (this.upT || 0) + dt : 0; if (f.taunt.pressed || (this.upT > 0.6 && this.upT - dt <= 0.6)) this.doTaunt(now);
    for (const e of fighters) if (now < (e.madT || 0) && e.think && !e.windup && now > (e.stunT || 0) && e.health > 0) { const to = pl.pos.clone().sub(e.pos).setY(0), d = to.length(); if (d > 2.5 && e.grounded) e.vel.addScaledVector(to.divideScalar(d), 22 * dt); }
    const q = this.gloat; if (q) { const F = q.f.fig; if (now > q.t || !F || q.f.health <= 0) { if (F) { F.rotation.set(0, 0, 0); F.position.set(0, 0, 0); } this.gloat = null; } else { q.f.stunT = Math.max(q.f.stunT || 0, now + 0.1); if (q.w === 0) F.rotation.y = now * 9; else if (q.w === 1) { F.position.z = Math.sin(now * 3) * 0.7; F.rotation.x = -0.18; } else { F.rotation.z = Math.sin(now * 11) * 0.35; F.position.y = Math.abs(Math.sin(now * 11)) * 0.25; } } }
  }
  // ---------------------------------------------------------------- SCORESHEET
  died(now) { const pl = this.game.player, s = this.st; if (!this.gloat && pl.lastHitBy?.fig) this.gloat = { f: pl.lastHitBy, t: now + 2.6, w: Math.floor(Math.random() * 3) }; s.deaths++; const k = pl.eaten ? 'mimic' : now - (pl.koT ?? -9) < 2 ? pl.koBy : 'fall', rank = ['gun', 'fist', 'blade', 'boom', 'fall', 'mimic']; if (!s.dumb || rank.indexOf(k) > rank.indexOf(s.dumb)) s.dumb = k; pl.eaten = false; }
  sheet() {
    const x = this.x, s = this.st, T = (t, a, b, z, c = '#1a0a3a', al = 'left') => { x.font = `900 italic ${z}px "Arial Black", Impact, sans-serif`; x.textAlign = al; x.fillStyle = c; x.fillText(t, a, b); }; x.fillStyle = '#12063e'; x.fillRect(0, 0, 640, 440); x.fillStyle = '#fff3d6'; x.fillRect(12, 12, 616, 416); x.fillStyle = '#ee1068'; x.fillRect(12, 12, 616, 62); T('YOUR SCORESHEET', 320, 58, 40, '#fff', 'center');
    const fr = s.frames.slice(-10); for (let i = 0; i < 10; i++) { const a = 25 + i * 59; x.strokeStyle = '#1a0a3a'; x.lineWidth = 3; x.strokeRect(a, 88, 59, 62); T(String(i + 1), a + 6, 104, 13); const k = fr[i]; T(k ? { blade: '/', fist: 'X', gun: '•', boom: '✸', fall: '–' }[k] || 'X' : '', a + 30, 140, 36, HOT_CSS[i % 4], 'center'); }
    T('/ sword   X fist   • gun   ✸ boom', 320, 172, 15, '#5b3bb0', 'center'); [['K.O.s', s.kos], ['BEST COMBO', s.combo + ' HITS'], ['LONGEST GRIND', s.grind.toFixed(1) + ' SEC'], ['LONGEST AIR', s.air.toFixed(1) + ' SEC'], ['TOP SPEED', Math.round(s.speed * 2.237) + ' MPH'], ['TAUNTS', s.taunts]].forEach(([a, b], i) => { const y = 206 + i * 29; T(a, 34, y, 21); T(String(b), 606, y, 21, '#ee1068', 'right'); });
    x.fillStyle = '#12063e'; x.fillRect(12, 368, 616, 60); T('DUMBEST DEATH', 320, 390, 16, '#ffc524', 'center'); T(s.dumb ? DUMB[s.dumb] : 'none. show off.', 320, 416, 20, '#fff', 'center'); this.tex.needsUpdate = true;
  }
  tickStats(dt, now) {
    const g = this.game, pl = g.player, s = this.st, m = g.modes; if (pl.state === 'grind') { this.grindT += dt; s.grind = Math.max(s.grind, this.grindT); } else this.grindT = 0; if (!pl.grounded && pl.state === 'air') { this.airT += dt; s.air = Math.max(s.air, this.airT); } else this.airT = 0; if (!pl.arenaOut) s.speed = Math.max(s.speed, Math.min(120, pl.vel.length())); if (s.lastF && now - s.lastT > 1) s.lastF = null;
    if (m.phase === 'done' && !this.shown && m.mode !== 'tutorial') { this.shown = true; this.sheet(); const cam = g.camera.getWorldPosition(V()), d = pl.headFlat(V()), r = V(-d.z, 0, d.x); this.card.position.copy(cam).addScaledVector(d, 1.9).addScaledVector(r, -1.25); this.card.position.y += 0.22; this.card.lookAt(cam); this.card.visible = true; } if (m.phase !== 'done' && this.card.visible) { this.card.visible = false; this.clear(); }
  }
  tick(frame, dt, now) { const g = this.game; if (g.inLobby) { if (this.card.visible || this.wt !== undefined || this.spots.length || this.surf) this.reset(); return; } if (dt <= 0) return; this.tickHuge(now); this.tickSurf(frame, dt, now); this.tickPaint(dt, now); this.tickTaunt(frame, dt, now); this.tickStats(dt, now); }
}
const HOT_CSS = ['#ee1068', '#e08a00', '#0a8fc0', '#1f9a3a'];
