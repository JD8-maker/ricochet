// Story + exploration: captions, rival intros, the hidden memory tapes + shards, EXPLORE mode, and the TUTORIAL.
import * as THREE from '../vendor/three.module.min.js?v=12270545';
import * as P from './physics.js?v=12270545';
import { GEO, mesh, hex } from './gfx.js?v=12270545';
import { impact } from './fx.js?v=12270545';
import { play } from './sfx.js?v=12270545';
import { CHARS } from './characters.js?v=12270545';
import { fighters } from './combat.js?v=12270545';
import { PREMISE, CAST, TAPES, ENDING } from './story-data.js?v=12270545';

const KEY = 'ricochet.tapes';
const load = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) { return new Set(); } };
export const found = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...found])); } catch (e) {} };
export const tapeCount = () => [...found].filter((k) => TAPES[k]).length;
export const tapeTotal = Object.keys(TAPES).length;
/** How many lines of a fighter's arc you've earned: 1 for free, 2 at 6 tapes, 3 at 14. */
export const arcOpen = () => 1 + (tapeCount() >= 6) + (tapeCount() >= 14);
export const rivalOf = (id) => CAST[id] && CAST[id].rival;
const colorOf = (name) => { const c = CHARS.find((x) => x.name === name); if (!c) return '#ff5b68'; const k = new THREE.Color(c.colors.ui ?? c.colors.body), h = k.getHSL({}); if (0.3 * k.r + 0.6 * k.g + 0.1 * k.b < 0.13) k.setHSL(h.h, h.s, Math.max(0.62, h.l)); return hex(k); };

export class Story {
  constructor(game, scene, camera) {
    this.game = game; this.scene = scene; this.queue = []; this.until = 0; this.shards = []; this.tape = null; this.got = 0; this.step = -1;
    this.c = document.createElement('canvas'); this.c.width = 1024; this.c.height = 208;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.175), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, toneMapped: false, fog: false }));
    this.panel.renderOrder = 1002; this.panel.position.set(0, -0.3, -1.15); this.panel.rotation.x = -0.18; this.panel.visible = false; camera.add(this.panel);
    this.group = new THREE.Group(); scene.add(this.group);
  }

  // ---------------------------------------------------------------- captions
  say(who, text, secs = 0) { this.queue.push({ who, text, secs: secs || 1.6 + text.length * 0.045 }); }
  hush() { this.queue.length = 0; this.until = 0; this.panel.visible = false; }
  drawCaption(q) {
    const x = this.c.getContext('2d'), col = colorOf(q.who);
    x.clearRect(0, 0, 1024, 208);
    x.fillStyle = 'rgba(10,8,26,0.84)'; x.beginPath(); x.roundRect(6, 22, 1012, 180, 26); x.fill();
    x.lineWidth = 6; x.strokeStyle = col; x.stroke();
    x.font = 'italic 900 34px "Arial Black", Impact, sans-serif'; const w = x.measureText(q.who).width + 44;
    x.fillStyle = col; x.beginPath(); x.roundRect(34, 2, w, 48, 14); x.fill();
    x.fillStyle = '#0b0a1c'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(q.who, 56, 28);
    x.fillStyle = '#ffffff'; x.textBaseline = 'alphabetic';
    let size = 38, lines;
    do { x.font = `700 ${size}px system-ui, sans-serif`; lines = wrap(x, q.text, 950); size -= 3; } while (lines.length > 3 && size > 20);
    const lh = size + 9; lines.forEach((l, i) => x.fillText(l, 38, 126 - (lines.length - 1) * lh / 2 + i * lh + 8));
    this.tex.needsUpdate = true;
  }
  tickCaptions(now) {
    if (now < this.until) return;
    const q = this.queue.shift();
    if (!q) { this.panel.visible = false; return; }
    this.drawCaption(q); this.panel.visible = true; this.until = now + q.secs; play('ui', null, 0.35);
  }

  // ---------------------------------------------------------------- a match starts
  onMatch(mode, map) {
    const g = this.game, me = g.player.char, now = g.now || 0;
    this.hush(); this.clearProps(); this.step = -1; this.got = 0;
    if (TAPES[map] && mode !== 'tutorial') this.placeTape(mode === 'explore');
    if (mode === 'tutorial') { this.startTutorial(); return; }
    if (mode === 'explore') {
      this.say('OVERCLOCK', found.has(map) ? 'You already have this tape. The shards are still worth it: all five = the tape shows itself.' : 'Something is hidden here. Find 5 shards and I will light it up. I did not say that.');
      this.exploreT = now; return;
    }
    let seen = false; try { seen = !!localStorage.getItem('ricochet.premise'); localStorage.setItem('ricochet.premise', '1'); } catch (e) {}
    if (!seen) { PREMISE.forEach((t) => this.say('OVERCLOCK', t)); return; }
    const foes = fighters.filter((f) => f !== g.player && f.char && f.active !== false && f.root && f.root.visible);
    const mine = CAST[me.id], rival = mine && foes.find((f) => f.char.id === mine.rival || (CAST[f.char.id] && CAST[f.char.id].rival === me.id));
    if (rival) {
      this.say(rival.char.name, CAST[rival.char.id].rival === me.id ? CAST[rival.char.id].beef : CAST[rival.char.id].line);
      this.say(me.name, mine.rival === rival.char.id ? mine.beef : mine.line);
    } else {
      if (mine) this.say(me.name, mine.line);
      if (foes.length === 1 && CAST[foes[0].char.id]) this.say(foes[0].char.name, CAST[foes[0].char.id].line);
    }
  }

  // ---------------------------------------------------------------- tapes + shards
  clearProps() { this.group.clear(); this.shards = []; this.tape = null; this.beam = null; }
  goodSpots(n) {
    const m = this.game.modes, spawn = this.game.player.spawn;
    const solid = (c) => !c.tags.projectile && !c.tags.body;
    return m.spots(n, 7, m.map === 'park' ? 30 : Math.min(150, m.mapRange()), 1.2)
      .filter((p) => !P.overlapSphere(p, 0.55, solid))
      .map((p) => ({ p, s: Math.hypot(p.x - spawn.x, p.z - spawn.z) + Math.max(0, p.y - spawn.y) * 1.6 })).sort((a, b) => b.s - a.s).map((q) => q.p);
  }
  placeTape(explore) {
    const map = this.game.modes.map, pts = this.goodSpots(40);
    if (!pts.length) return;
    if (!found.has(map) || explore) {
      const g = new THREE.Group(), add = (geo, c, sx, sy, sz, x, y, z, rx = 0, e = 0) => { const q = mesh(geo, c, { parent: g, emissive: e }); q.scale.set(sx, sy, sz); q.position.set(x, y, z); q.rotation.x = rx; };
      add(GEO.box, 0x2b1d4a, 0.95, 0.6, 0.16, 0, 0, 0); add(GEO.box, 0xffd21f, 0.78, 0.2, 0.17, 0, 0.13, 0, 0, 0.5);
      for (const s of [-1, 1]) add(GEO.cyl, 0xffffff, 0.17, 0.18, 0.17, s * 0.2, -0.08, 0, Math.PI / 2, 0.4);
      g.position.copy(pts[0]); this.group.add(g); this.tape = { obj: g, pos: pts[0].clone() };
    }
    if (explore) {
      const rest = pts.slice(1), step = Math.max(1, Math.floor(rest.length / 5));
      for (let i = 0; i < 5 && rest[i * step]; i++) {
        const s = mesh(GEO.hex, 0x4dffd2, { parent: this.group, emissive: 0.9 }); s.scale.set(0.34, 0.9, 0.34); s.position.copy(rest[i * step]);
        this.shards.push(s);
      }
      this.shardTotal = this.shards.length;
    }
  }
  lightTape() {
    if (!this.tape || this.beam) return;
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 160, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd21f, transparent: true, opacity: 0.35, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, toneMapped: false, fog: false }));
    this.beam.position.copy(this.tape.pos).setY(this.tape.pos.y + 80); this.group.add(this.beam);
  }
  tickProps(dt, now) {
    const g = this.game, c = g.player.center(new THREE.Vector3());
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]; s.rotation.y += dt * 2.4;
      if (s.position.distanceTo(c) > 1.9) continue;
      this.group.remove(s); this.shards.splice(i, 1); this.got++;
      g.player.addBoost(40); impact(s.position, 0x4dffd2, `SHARD ${this.got}/${this.shardTotal}`, 1.2); play('ring', null, 0.9);
      if (!this.shards.length) { this.lightTape(); this.say('OVERCLOCK', 'Fine. Look for the yellow light.'); }
    }
    const t = this.tape; if (!t) return;
    t.obj.rotation.y += dt * 1.5; t.obj.position.y = t.pos.y + Math.sin(now * 2) * 0.12;
    const d = t.pos.distanceTo(c);
    if (d < 30 && now > (this.humT || 0)) { this.humT = now + 0.25 + d * 0.06; play('ui', t.pos, 0.5); }       // it ticks faster as you get close
    if (d < 2) {
      const map = g.modes.map, fresh = !found.has(map); found.add(map); save();
      this.group.remove(t.obj); if (this.beam) this.group.remove(this.beam); this.tape = null; this.beam = null;
      impact(t.pos, 0xffd21f, fresh ? `TAPE ${tapeCount()}/${tapeTotal}` : 'TAPE', 1.6); play('overdrive', null, 0.8);
      const [who, text] = TAPES[map]; this.queue.length = 0; this.until = 0; this.say(who, text, 6 + text.length * 0.03);
      if (fresh && (tapeCount() === 6 || tapeCount() === 14)) this.say('STORY LOG', 'New chapter unlocked for every fighter. Read it from the menu.');
      if (fresh && tapeCount() === tapeTotal) this.say('THE END?', ENDING, 14);
      g.player.health = g.player.maxHealth || 100;
    }
  }
  exploreStatus() {
    const t = this.tape, pl = this.game.player;
    if (!t) return `SHARDS ${this.got}/${this.shardTotal || 5}   TAPE FOUND   ${tapeCount()}/${tapeTotal} TOTAL`;
    const d = t.pos.distanceTo(pl.pos);
    return `SHARDS ${this.got}/${this.shardTotal || 5}   TAPE: ${d < 15 ? 'RIGHT THERE' : d < 35 ? 'HOT' : d < 70 ? 'WARM' : 'COLD'}`;
  }

  // ---------------------------------------------------------------- tutorial: do the thing, get the next thing
  startTutorial() {
    const vr = this.game.vr, k = (a, b) => (vr ? a : b);
    this.steps = [
      ['MOVE', k('Left stick. Go on. Walk it off.', 'WASD to run, mouse to look.'), () => this.run > 12],
      ['JUMP', k('A to jump. Again in the air to jump again.', 'SPACE. Again in the air for another one.'), (e) => e === 'airjump'],
      ['DASH', k('Push the left stick IN to dash. Hold it to BOOST.', 'SHIFT to dash. Hold it to BOOST.'), (e) => e === 'boost'],
      ['SLIDE', k('Push the right stick IN while running.', 'C while running = slide.'), (e) => e === 'slide'],
      ['GROUND POUND', k('Jump, then push the right stick IN. Land on somebody.', 'Jump, then C in the air.'), (e) => e === 'stomp'],
      ['GRAPPLE', k('Right trigger with the GRAPPLE. Aim high, hold it, let go to fling.', 'Pick the GRAPPLE (wheel or 5), hold left click on something high.'), () => !!(this.game.weapons.hook)],
      ['HOMING', k('Look at the green reticle, press B. You fly at it.', 'Look at the green reticle, press Q.'), (e) => e === 'hominghit' || e === 'homing'],
      ['SWORD', k('Your left hand has a sword. Swing it at the orange idiot. No button.', 'F swings the sword. Hit the orange idiot. B swaps swords.'), (e) => e === 'landed'],
      ['SURF', 'Grab the WAVEBOARD gun and fire it. You are now riding a bullet. Look up to climb.', (e) => e === 'surf'],
    ];
    this.step = 0; this.run = 0; this.lastPos = this.game.player.pos.clone();
    this.say('OVERCLOCK', 'First day? Great. Nobody has ever died in the tutorial. On paper.'); this.showStep();
  }
  showStep() {
    const s = this.steps[this.step];
    if (!s) { this.step = -1; this.say('OVERCLOCK', 'You are qualified to be hit by strangers. Menu when ready.', 6); play('overdrive', null, 1); try { localStorage.setItem('ricochet.tutorial', '1'); } catch (e) {} return; }
    this.say(`${this.step + 1}/${this.steps.length} ${s[0]}`, s[1], 3); this.stepT = this.game.now || 0;
    if (s[0] === 'GRAPPLE') this.game.weapons.select('grapple', this.game.now); if (s[0] === 'SURF') this.game.weapons.select('waveboard', this.game.now);
  }
  onEvent(e) {
    if (this.step < 0) return;
    if (this.steps[this.step][2](e)) { impact(this.game.player.center(new THREE.Vector3()).add(this.game.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(2)), 0x4dff66, 'NICE!', 1); play('ring', null, 0.9); this.step++; this.queue.length = 0; this.until = 0; this.showStep(); }
  }

  tick(dt, now) {
    const g = this.game;
    if (g.inLobby) { if (this.panel.visible || this.queue.length || this.group.children.length) { this.hush(); this.clearProps(); this.step = -1; } return; }
    this.tickCaptions(now); this.tickProps(dt, now);
    if (this.step >= 0) {
      this.run += Math.min(2, g.player.pos.distanceTo(this.lastPos)); this.lastPos.copy(g.player.pos); this.onEvent('tick');
      if (this.step >= 0 && !this.queue.length && now > this.until) { const s = this.steps[this.step]; this.say(`${this.step + 1}/${this.steps.length} ${s[0]}`, s[1], 6); }   // keep the instruction up
    }
  }
}

function wrap(x, text, w) {
  const out = []; let l = '';
  for (const s of text.split(' ')) { const t = l ? l + ' ' + s : s; if (x.measureText(t).width > w && l) { out.push(l); l = s; } else l = t; }
  if (l) out.push(l); return out;
}

/** The lobby's STORY LOG page. Draws into the menu canvas and returns the click rects. */
export function drawStoryPage(x, W, H, charId, portrait) {
  const c = CHARS.find((q) => q.id === charId) || CHARS[0], s = CAST[c.id], open = arcOpen(), col = colorOf(c.name);
  const T = (t, px, py, font, fill, mw = 900, lh = 0) => { x.font = font; x.fillStyle = fill; const ls = lh ? wrap(x, t, mw) : [t]; ls.forEach((l, i) => x.fillText(l, px, py + i * lh, mw)); return py + ls.length * lh; };
  T('STORY LOG', 60, 96, 'italic 900 64px "Arial Black", Impact, sans-serif', '#ffc524');
  T(`${tapeCount()} / ${tapeTotal} tapes. Play EXPLORE on any stage to hunt them, or stumble on one mid-match.`, 480, 90, '600 24px system-ui, sans-serif', '#9fb8ff', 1050);
  let y = 150;
  for (const l of PREMISE) y = T(l, 60, y, '600 22px system-ui, sans-serif', '#e2ebff', 1900, 28);
  x.fillStyle = '#120838'; x.beginPath(); x.roundRect(50, 280, 900, 850, 24); x.fill(); x.lineWidth = 5; x.strokeStyle = col; x.stroke();
  if (portrait) x.drawImage(portrait, 70, 300, 250, 361);
  if (s) {
    T(c.name, 345, 360, 'italic 900 60px "Arial Black", Impact, sans-serif', col, 580);
    T(c.role, 347, 396, '800 22px system-ui, sans-serif', '#ffffff', 580);
    y = T(`“${s.line}”`, 347, 440, 'italic 700 24px system-ui, sans-serif', '#ffe17a', 570, 31);
    T('WOULD UN-STOP', 347, y + 22, '900 16px system-ui, sans-serif', '#4dffd2'); y = T(s.want, 347, y + 50, '600 23px system-ui, sans-serif', '#ffffff', 570, 29);
    T('RIVAL', 347, y + 22, '900 16px system-ui, sans-serif', '#ff7a6b'); T((CHARS.find((q) => q.id === s.rival) || {}).name || '?', 347, y + 52, 'italic 900 26px "Arial Black", Impact, sans-serif', '#ffffff');
    y = 705;
    s.arc.forEach((a, i) => {
      const ok = i < open; T(`PART ${i + 1}`, 80, y, '900 18px system-ui, sans-serif', ok ? col : '#5a6390');
      y = T(ok ? a : `Locked. Find ${[0, 6, 14][i]} tapes.`, 80, y + 32, '600 25px system-ui, sans-serif', ok ? '#ffffff' : '#5a6390', 840, 33) + 30;
    });
  }
  Object.entries(TAPES).forEach(([id, [who, text]], i) => {
    const px = 975 + (i % 2) * 520, py = 280 + Math.floor(i / 2) * 78, ok = found.has(id);
    x.fillStyle = ok ? '#1c2a66' : '#111839'; x.beginPath(); x.roundRect(px, py, 508, 70, 12); x.fill();
    if (ok) { T(who, px + 12, py + 21, '900 15px system-ui, sans-serif', colorOf(who)); T(text, px + 12, py + 40, '600 15px system-ui, sans-serif', '#ffffff', 486, 17); }
    else T(`TAPE ${i + 1}: still out there`, px + 12, py + 41, '700 18px system-ui, sans-serif', '#46507f');
  });
}
