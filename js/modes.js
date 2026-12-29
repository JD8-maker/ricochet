// Game modes (picked on the menu screen):
//   SHOOTOUT     - default gunfight: health, reduced launch, respawns, first to ten eliminations
//   FREE PLAY    - the sandbox: practice dummy (tap Y to cycle its behaviour, incl. the CPU fighter)
//   STOCK BRAWL  - you vs a CPU fighter (random character), 3 lives each. Ring them out 3 times.
//   TARGET SMASH - targets are scattered across the map. Break them all (shoot, punch, arm shot, homing,
//                  explosions all count). Clock's running. Best time per map is saved.
//   RING RUSH    - fly through a chain of rings as fast as you can. A beam of light marks the next ring and an
//                  arrow by your face points at it. Best time per map is saved.
//   GRAND PRIX   - 3 laps of a checkpoint loop against 3 rival racers + the ghost of your best run (saved per map).
//                  Rivals skate the course line at their own pace (and rubber-band a bit). Shoot or ram a rival to
//                  spin them out for a second. SPAGHETTI JUNCTION has a hand-built loop; other maps get one generated.
//   SPIRE SIEGE  - team tower destruction on TOPPLE TOWERS (2 / 4 / 8 teams). See siege.js.
// Shows a small head-locked status line, big banners (countdown / KO / results) and the guide arrow.
import { UI, panel, bar, headline, chevrons } from './uistyle.js?v=12291906';
import * as THREE from '../vendor/three.module.min.js?v=12291906';
import * as P from './physics.js?v=12291906';
import { GEO, mesh, hex, textSprite, LiveText } from './gfx.js?v=12291906';
const _pc = new THREE.Vector3(), _bc = new THREE.Vector3(), _rm = new THREE.Matrix4(), _rc = new THREE.Color();
const flat = (c) => { const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };
import { dressSword } from './bladeart.js?v=12291906';
import { fighters, hitHooks, ringOut } from './combat.js?v=12291906';
import { homingTargets, movers, ENV, ballistic } from './world.js?v=12291906';
import { impact } from './fx.js?v=12291906';
import { play } from './sfx.js?v=12291906';
import { raceCourse, MEGAMIX_DISTRICTS } from './maps.js?v=12291906';
import { CHARS, buildFigure } from './characters.js?v=12291906';
import { Dummy, getCpuLevel } from './dummy.js?v=12291906';
import { Boss } from './boss.js?v=12291906';
import { Siege } from './siege.js?v=12291906';
import { Horde } from './zombies.js?v=12291906';
import { spawn, BOLT, ORB, ROCKET } from './projectiles.js?v=12291906';
import { SLOTS, WEAPONS } from './weapons.js?v=12291906';
import { BLADES, BLADE_ORDER } from './blades.js?v=12291906';

export const GAME_MODES = [
  { id: 'shootout', name: 'SHOOTOUT', desc: '100 HP · medkits · gun pickups · first to 10 eliminations' },
  { id: 'tutorial', name: 'TUTORIAL', desc: '8 quick steps · nobody shoots you', map: 'park' },
  { id: 'explore', name: 'EXPLORE', desc: 'no enemies · all guns · 5 shards + a hidden story tape per stage' },
  { id: 'free', name: 'FREE PLAY', desc: 'sandbox + practice dummy' },
  { id: 'brawl', name: 'STOCK BRAWL', desc: '100 HP + medkits · 3 lives vs a CPU' },
  { id: 'team', name: 'TEAM BRAWL', desc: '4–32 fighters · 100 HP · medkits · three lives' },
  { id: 'royale', name: 'BATTLE ROYALE', desc: '4–32 fighters · medkits · three lives · last standing' },
  { id: 'sudden', name: 'SUDDEN DEATH', desc: 'one life · 50 HP · quick eliminations' },
  { id: 'ladder', name: 'GUN LADDER', desc: 'every K.O. swaps your weapon · 10 weapons · last one is your fists' },
  { id: 'onebullet', name: 'ONE BULLET', desc: 'one shot kills · miss and you have to go get it back · 8 max' },
  { id: 'lava', name: 'THE FLOOR IS LAVA', desc: 'it rises · climb or cook · one life · last one up wins', map: 'lanes' },
  { id: 'sword', name: 'BLADE DUEL', desc: '100 HP · medkits · twin-blade fighters · no guns' },
  { id: 'storm', name: 'BULLET STORM', desc: 'brawl while bullets rain down. grab them!' },
  { id: 'laststand', name: 'LAST STAND', desc: '100 HP · medkits · survive 60 seconds of rising bullet rain' },
  { id: 'combo', name: 'COMBO RUSH', desc: '60 seconds · chain target smashes for points' },
  { id: 'zombies', name: 'GRAVEYARD SHIFT', desc: 'endless waves of fungus bowlers · 3 lives · boss every 5th · any stage' },
  { id: 'hill', name: 'HILL CLASH', desc: '100 HP · medkits · capture the moving zone · first to 20 points' },
  { id: 'targets', name: 'TARGET SMASH', desc: 'break every target, fast' },
  { id: 'rings', name: 'RING RUSH', desc: 'fly the ring course, fast' },
  { id: 'race', name: 'GRAND PRIX', desc: '3 laps vs 3 rivals + your ghost' },
  { id: 'boss', name: 'BOSS: OVERCLOCK', desc: '100 HP · medkits · 3 lives · a giant war-core · catch its shots and throw them back' },
  { id: 'siege', name: 'SPIRE SIEGE', desc: '100 HP · medkits · 4 teams · blow up enemy cores', teams: 4, map: 'spires' },
  { id: 'siege8', name: 'SIEGE: 8 TEAMS', desc: 'medkits · every tower, total chaos', teams: 8, map: 'spires' },
  { id: 'siege2', name: 'SIEGE: DUEL', desc: 'medkits · you vs one tower', teams: 2, map: 'spires' },
];
const LAPS = 3;
const ghostKey = (map) => `ricochet.ghost.race.${map}`;
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const bestKey = (mode, map) => `ricochet.best.${mode}.${map}`;
const getBest = (mode, map) => { try { const v = parseFloat(localStorage.getItem(bestKey(mode, map))); return isFinite(v) ? v : null; } catch (e) { return null; } };
const setBest = (mode, map, t) => { try { localStorage.setItem(bestKey(mode, map), String(t)); } catch (e) {} };
export function bestText(mode, map) { const v = getBest(mode, map); return v === null ? '' : mode === 'combo' ? 'best ' + Math.round(v) + ' pts' : mode === 'zombies' ? 'best: wave ' + Math.round(v) : 'best ' + fmt(v); }
const STYLE_KEY = (map) => `ricochet.style.${map}`;
const getStyleBest = (map) => { try { const v = parseInt(localStorage.getItem(STYLE_KEY(map)), 10); return Number.isFinite(v) ? v : 0; } catch (e) { return 0; } };
const setStyleBest = (map, score) => { try { localStorage.setItem(STYLE_KEY(map), String(score)); } catch (e) {} };
const STYLE_POINTS = { return: 120, orbit: 90, ride: 130, boom: 105 };
export function awardTrajectoryStyle(state, action, now) {
  const base = STYLE_POINTS[action];
  if (!base) return state;
  const chain = now < state.until ? state.chain + 1 : 1;
  const points = Math.round(base * (1 + Math.min(5, chain - 1) * 0.2));
  return { score: state.score + points, chain, until: now + 2.3, lastAction: action, lastAward: points };
}
export function trajectoryRank(score) { return score >= 1800 ? 'S' : score >= 1200 ? 'A' : score >= 700 ? 'B' : score >= 300 ? 'C' : 'D'; }

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export class Modes {
  constructor(game, scene, camera) {
    this.game = game; this.scene = scene; this.camera = camera;
    this.mode = 'free'; this.map = null; this.phase = 'idle'; this.targetRespawns = []; this.comboSpawns = []; this.comboSpawnIdx = 0;
    this.objs = []; this.targets = []; this.rings = []; this.swordPickups = []; this.gunPickups = []; this.healingPickups = [];
    this.shooterHitHook = (f, h, kb) => {
      if (this.mode === 'shootout' && h.source === this.game.player && h.trajectoryAction) {
        this.style = awardTrajectoryStyle(this.style, h.trajectoryAction, Number.isFinite(h.time) ? h.time : (this.game.now || 0));
        if (this.style.score > this.styleBest) { this.styleBest = this.style.score; setStyleBest(this.map, this.styleBest); }
        if ([2, 4, 6].includes(this.style.chain) && h.point) {
          impact(h.point.clone().setY(h.point.y + 0.7), 0xff3df2, `${this.style.chain} TRAJECTORY CHAIN! +${this.style.lastAward}`, 0.9);
          play('overdrive', h.point, 0.35);
        }
      }
      if (this.mode !== 'shootout' || kb <= 0 || !f.vel) return;
      const dir = h.dir && h.dir.lengthSq() > 1e-6 ? h.dir.clone().normalize() : new THREE.Vector3(0, 1, 0);
      dir.y = Math.max(dir.y, 0.25); dir.normalize();
      const appliedAlongHit = Math.max(0, f.vel.dot(dir));
      if (appliedAlongHit > 0) f.vel.addScaledVector(dir, -appliedAlongHit * 0.7);
      const now = this.game.now || 0;
      if (f.t) f.t.hitstunUntil = Math.min(f.t.hitstunUntil || now, now + 0.1);
      else if (f.stunT > now) f.stunT = now + 0.1;
    };
    hitHooks.push(this.shooterHitHook);
    // head-locked HUD: each plate is painted once, the words on it are LiveText and the rest is little meshes
    const plate = (w, h, W, H, order, at, draw) => { const c = document.createElement('canvas'); c.width = W * 0.75; c.height = H * 0.75; const x = c.getContext('2d'); x.scale(0.75, 0.75); draw(x); const t = flat(c); t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false, fog: false })); m.renderOrder = order; m.position.set(...at); m.visible = false; camera.add(m); return m; };
    const flatMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, toneMapped: false, fog: false });
    this.status = plate(0.56, 0.061, 1024, 112, 1000, [0, 0.2, -0.85], (x) => { x.fillStyle = 'rgba(18,10,34,0.75)'; x.beginPath(); x.roundRect(4, 4, 1016, 104, 30); x.fill(); });
    this.statusText = new LiveText(this.status, 110, 0.043, { order: 1002, maxW: 0.54 }); this.statusText.s.position.y = 0.003; this.statusAt = 0;
    const bar = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0); this.hpBack = new THREE.Mesh(bar, flatMat(0x3d3650)); this.hpBar = new THREE.Mesh(bar, flatMat(0xffffff));
    for (const [m, o] of [[this.hpBack, 1001], [this.hpBar, 1002]]) { m.renderOrder = o; m.position.set(-0.238, -0.0215, 0); m.scale.set(0.476, 0.0044, 1); m.frustumCulled = false; this.status.add(m); }
    this.radar = plate(0.72, 0.112, 1024, 160, 999, [0, 0.11, -0.86], (x) => {
      x.fillStyle = 'rgba(18,10,34,0.78)'; x.beginPath(); x.roundRect(4, 4, 1016, 152, 24); x.fill();
      x.strokeStyle = 'rgba(220,210,255,0.42)'; x.lineWidth = 3; x.beginPath(); x.moveTo(80, 82); x.lineTo(944, 82); x.stroke();
      for (let i = 0; i <= 8; i++) { const tx = 80 + i * 108; x.strokeStyle = i === 4 ? '#ffffff' : 'rgba(220,210,255,0.34)'; x.lineWidth = i === 4 ? 4 : 2; x.beginPath(); x.moveTo(tx, i === 4 ? 55 : 69); x.lineTo(tx, 94); x.stroke(); }
      x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(512, 47); x.lineTo(500, 64); x.lineTo(524, 64); x.closePath(); x.fill();
    });
    this.dots = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14), flatMat(0xffffff), 40); this.dots.setColorAt(0, new THREE.Color(1, 1, 1)); this.dots.count = 0; this.dots.frustumCulled = false; this.dots.renderOrder = 1000; this.radar.add(this.dots);
    this.gunMark = new THREE.Mesh(new THREE.CircleGeometry(0.0085, 4), flatMat(0xffe17a)); this.gunMark.renderOrder = 1001; this.radar.add(this.gunMark);
    const rt = (n, h, align, px, py, maxW) => { const t = new LiveText(this.radar, n, h, { order: 1001, align, maxW }); t.s.position.set((px / 1024 - 0.5) * 0.72, (0.5 - py / 160) * 0.112, 0); return t; };
    this.rTop = rt(40, 0.024, 0.5, 512, 27, 0.5); this.rL = rt(40, 0.024, 0, 16, 132, 0.33); this.rR = rt(40, 0.024, 1, 1008, 132, 0.33); this.rTag = [rt(16, 0.019, 0.5, 512, 50, 0.2), rt(16, 0.019, 0.5, 512, 50, 0.2)];
    this.radarAt = 0;
    // banner
    this.banner = plate(1.3, 0.406, 1024, 320, 1001, [0, 0.08, -1.5], (x) => {
      x.save(); x.fillStyle = UI.ink; x.globalAlpha = 0.75; x.beginPath(); x.moveTo(60, 70); x.lineTo(1000, 70); x.lineTo(964, 210); x.lineTo(24, 210); x.fill(); x.restore();
      chevrons(x, 60, 60, 900, 14); chevrons(x, 24, 210, 900, 14); });
    this.sayBig = new LiveText(this.banner, 40, 0.25, { order: 1002, maxW: 1.24 }); this.saySub = new LiveText(this.banner, 90, 0.1, { order: 1002, maxW: 1.24 }); this.sayBig.s.position.y = 0.028; this.saySub.s.position.y = -0.137;
    this.bannerUntil = 0;
    // guide arrow
    this.arrow = new THREE.Group(); scene.add(this.arrow); this.arrow.visible = false;
    const cone = mesh(GEO.cone, 0xffe14d, { parent: this.arrow, emissive: 0.8 }); cone.scale.set(0.05, 0.12, 0.05); cone.rotation.x = Math.PI / 2;
    this.lastStatus = '';
    this.siege = new Siege(game, scene, this);
    this.boss = new Boss(scene); this.horde = new Horde(game, scene, this);
    this.extraDummies = [new Dummy(scene, game.dummy.spawn, game.player), new Dummy(scene, game.dummy.spawn, game.player)];
    for (const cpu of this.extraDummies) { cpu.active = false; cpu.root.visible = false; cpu.root.position.set(0, -900, 0); const i = fighters.indexOf(cpu); if (i >= 0) fighters.splice(i, 1); }
    this.arenaRoster = []; this.arenaStocks = new Map();
  }

  get dummyActive() { return this.mode === 'free' || this.mode === 'tutorial' || this.isBrawl || this.isArena || this.mode === 'hill'; }
  get isBrawl() { return this.mode === 'shootout' || this.mode === 'brawl' || this.mode === 'sudden' || this.mode === 'storm' || this.mode === 'sword' || this.mode === 'ladder'; }
  get isArena() { return this.mode === 'team' || this.mode === 'royale' || this.mode === 'lava' || this.mode === 'onebullet'; }
  get usesHealth() { return ['shootout', 'free', 'brawl', 'team', 'royale', 'sudden', 'sword', 'storm', 'laststand', 'hill', 'boss', 'zombies', 'ladder', 'lava', 'onebullet'].includes(this.mode) || this.isSiege; }
  get lives() { return this.mode === 'ladder' ? 99 : this.mode === 'sudden' || this.mode === 'sword' || this.mode === 'lava' ? 1 : 3; }
  get isSiege() { return this.mode.startsWith('siege'); }
  get name() { return (GAME_MODES.find((m) => m.id === this.mode) || GAME_MODES[0]).name; }

  // ---------------------------------------------------------------- lifecycle
  start(mode, mapId) {
    this.stop();
    const g = this.game, d = g.dummy;
    this.mode = mode; this.map = mapId; this.t = 0; this.phase = ['free', 'shootout', 'explore', 'tutorial'].includes(mode) ? 'live' : 'countdown'; this.cd = 2.4;
    this.style = { score: 0, chain: 0, until: 0, lastAction: null, lastAward: 0 }; this.styleBest = getStyleBest(mapId);
    const bladeChar = mode === 'sword' ? CHARS.find((c) => c.special === 'sword') : null;
    if (bladeChar) { this.swordRestoreChar = g.player.char; g.pickCharacter(bladeChar); }
    this.playerKO0 = g.player.ringOuts; this.cpuKO0 = d.ringOuts; this.lastPK = 0; this.lastCK = 0;
    for (const f of [g.player, d, ...this.extraDummies]) { f.maxHealth = 100; f.health = 100; f.damage = 0; f.healTarget = null; }
    if (mode === 'sudden') { g.player.maxHealth = d.maxHealth = 50; g.player.health = d.health = 50; }
    this.lastStandKO = 0; this.stormT = 0; this.score = 0; this.combo = 0; this.comboUntil = 0; this.targetRespawns = []; this.hillScore = [0, 0];
    if (this.isArena) this.setupArena(mode);
    else if (this.isBrawl) { d.setMode(4, bladeChar); d.root.visible = true; this.stormT = 0; }
    else if (mode === 'hill') { d.setMode(4); d.root.visible = true; }
    else if (mode === 'tutorial') { d.setMode(0); d.root.visible = true; }
    else if (mode === 'free') { if (d.mode === 4 && !g.settings.cpu) d.setMode(0); d.root.visible = true; }
    else { d.setMode(0); d.root.visible = false; d.root.position.set(0, -900, 0); d.vel.set(0, 0, 0); }
    const gunMode = mode === 'sword' || mode === 'ladder' || mode === 'onebullet' ? 'off' : mode === 'explore' || mode === 'tutorial' ? 'all' : ['map', 'all', 'off'].includes(g.settings.guns) ? g.settings.guns : 'map';
    // Let the player find a weapon before CPUs start hunting pickups.
    this.gunBotPickupReady = gunMode === 'map' ? (g.now || 0) + 7.5 : 0;
    for (const cpu of [d, ...this.extraDummies]) cpu.setGunMode(gunMode);
    if (mode === 'ladder') d.setGunMode('map');
    if (gunMode === 'map') this.spawnGunPickups();
    if (gunMode !== 'all' && !['race', 'rings'].includes(mode)) this.spawnSwordPickups();
    if (this.usesHealth) this.spawnHealingPickups();
    if (mode === 'targets' || mode === 'combo') this.spawnTargets();
    if (mode === 'combo') {
      this.comboSpawns = this.spots(48, 7, this.bigMap() ? 150 : 30, 1.6);
      this.comboSpawnIdx = 0;
    }
    if (mode === 'zombies') { this.horde.level = getCpuLevel(); this.horde.start(); if (gunMode === 'map') { g.weapons.grant('molotov', g.now || 0); g.weapons.grant('magnum', g.now || 0); } }
    if (mode === 'hill') this.spawnHill();
    if (mode === 'rings') this.spawnRings();
    if (mode === 'race') this.spawnRace();
    if (mode === 'boss') { this.bossT0 = null; this.boss.start(g.dummy.spawn, g.player, getCpuLevel(), g.now || 0); }
    if (this.isSiege) this.siege.start((GAME_MODES.find((m) => m.id === mode) || {}).teams || 4);
    this.status.visible = mode !== 'free' && mode !== 'tutorial';
    if (mode === 'shootout') this.say('GO!', '#4dff66', 0.8, 'FIRST TO 10 · FIND A GUN');
    else if (mode === 'explore') this.say('EXPLORE', '#4dffd2', 1.4, 'FIND 5 SHARDS + THE TAPE');
    else if (mode !== 'free' && mode !== 'tutorial') this.say('3', '#ffe14d', 0.8);
  }


  ensureExtraDummies(count) {
    while (this.extraDummies.length < count) {
      const cpu = new Dummy(this.scene, this.game.dummy.spawn, this.game.player);
      cpu.active = false; cpu.root.visible = false; cpu.root.position.set(0, -900, 0);
      const i = fighters.indexOf(cpu); if (i >= 0) fighters.splice(i, 1);
      this.extraDummies.push(cpu);
    }
  }

  setupArena(mode) {
    const g = this.game, d = g.dummy, playerSpawn = g.player.spawn.clone(), cpuSpawn = d.spawn.clone();
    const count = [4, 8, 12, 16, 24, 32].includes(Number(g.settings.arenaPlayers)) ? Math.min(mode === 'onebullet' ? 8 : 32, Number(g.settings.arenaPlayers)) : 8;
    this.ensureExtraDummies(count - 2);
    const center = playerSpawn.clone().add(cpuSpawn).multiplyScalar(0.5);
    const radius = Math.min(11, 6.25 + (count - 4) * 0.2), teamCounts = [0, 0];
    const districtOrder = MEGAMIX_DISTRICTS.map((_, i) => i).sort(() => Math.random() - 0.5);
    const randomPts = this.map === 'megamix' ? [] : this.randomSpawns(count - 1);
    const roster = Array.from({ length: count }, (_, i) => {
      const angle = -Math.PI / 2 + i * Math.PI * 2 / count;
      let spawn = new THREE.Vector3(center.x + Math.cos(angle) * radius, center.y, center.z + Math.sin(angle) * radius);
      if (this.map === 'megamix' && MEGAMIX_DISTRICTS.length && i > 0) {   // drop into a random district
        const dc = MEGAMIX_DISTRICTS[districtOrder[(i - 1) % districtOrder.length]], k = Math.floor((i - 1) / districtOrder.length);
        spawn = dc.clone().add(new THREE.Vector3(8 + k * 3 + Math.random() * 3, 9, 6 + k * 2 + Math.random() * 3));
      } else if (i > 0 && randomPts[i - 1]) spawn = randomPts[i - 1].clone();   // CPUs start scattered, not in one huddle
      const team = mode === 'team' ? i % 2 : i;
      const name = mode === 'team' ? (team === 0 ? 'BLUE ' : 'RED ') + (++teamCounts[team]) : i === 0 ? 'YOU' : 'CPU ' + i;
      return { fighter: i === 0 ? g.player : i === 1 ? d : this.extraDummies[i - 2], team, spawn, name };
    });
    this.arenaRoster = roster.map((slot) => {
      const f = slot.fighter;
      f.team = slot.team; f.arenaOut = false; f.active = true; f.damage = 0; f.maxHealth = 100; f.health = 100; f.vel.set(0, 0, 0);
      f.spawn.copy(slot.spawn); f.root.position.copy(slot.spawn); f.root.visible = true;
      if (f === g.player) {
        if (!fighters.includes(f)) fighters.push(f);
      } else {
        f.teamName = slot.name; f.target = g.player; f.setMode(4); f.lastLabel = '';
        if (!fighters.includes(f)) fighters.push(f);
      }
      const color = slot.team === 0 ? 0x35d9ff : 0xff526c;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.48, 0.62, 32),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, toneMapped: false })
      );
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; ring.renderOrder = 3;
      f.root.add(ring); f.teamRing = ring;
      return f;
    });
    this.arenaStocks = new Map(this.arenaRoster.map((f) => [f, f.ringOuts]));
    g.player.root.visible = true;
  }

  assignGunTargets(roster, now = this.game.now || 0) {
    if (this.mode === 'onebullet') { for (const f of roster) if (f !== this.game.player) f.gunTarget = this.game.junk.wants(f); return; }
    const available = now >= this.gunBotPickupReady ? this.gunPickups.filter((p) => p.obj.visible) : [];
    for (const f of roster) {
      if (f === this.game.player || f.mode !== 4 || f.gunMode !== 'map' || f.mapGun || f.active === false || f.arenaOut) { if (f !== this.game.player) f.gunTarget = null; continue; }
      let best = null, bestD = Infinity;
      for (const p of available) {
        const d = f.pos.distanceToSquared(p.obj.position);
        if (d < bestD) { bestD = d; best = p; }
      }
      f.gunTarget = best;
    }
  }

  updateFighters(dt, now) {
    const g = this.game, d = g.dummy;
    if (g.inLobby) { d.active = false; return; }
    if (this.isSiege) { this.assignHealingTargets([g.player, ...this.siege.bots]); return; }
    if (this.isArena && this.arenaRoster.length) {
      const roster = this.arenaRoster.filter((f) => !f.arenaOut);
      this.assignGunTargets(roster, now);
      this.assignHealingTargets(roster);
      for (const f of roster) {
        if (f === g.player) continue;
        let target = null, best = Infinity;
        for (const other of roster) {
          if (other === f || other.team === f.team) continue;
          if (other === f.ignoreTarget && now < f.ignoreT) continue;
          const dist = f.pos.distanceToSquared(other.pos);
          if (dist < best) { best = dist; target = other; }
        }
        // a raid boss nearby beats a far-off rival: CPUs gang up on it too
        const rb = this.boss && this.boss.active && this.mode !== 'boss' ? this.boss.f : null;
        if (rb && f.pos.distanceToSquared(rb.pos) < Math.min(best, 625)) target = rb;
        f.target = target || g.player;
      }
      for (const f of roster) if (f !== g.player && f.active) f.update(dt, now);
      return;
    }
    d.active = this.dummyActive;
    if (d.active) { this.assignGunTargets([d], now); this.assignHealingTargets([d]); d.target = g.player; d.update(dt, now); }
    for (const cpu of this.extraDummies) cpu.active = false;
  }

  stop() {
    for (const o of this.objs) this.scene.remove(o);
    for (const p of [...this.gunPickups, ...this.swordPickups]) { if (p.label && p.label.material) { if (p.label.material.map) p.label.material.map.dispose(); p.label.material.dispose(); } }
    if (this.hill && this.hill.label && this.hill.label.material) { if (this.hill.label.material.map) this.hill.label.material.map.dispose(); this.hill.label.material.dispose(); }
    for (const t of this.targets) { const i = fighters.indexOf(t); if (i >= 0) fighters.splice(i, 1); const h = homingTargets.indexOf(t.homing); if (h >= 0) homingTargets.splice(h, 1); }
    for (const f of this.arenaRoster || []) if (f.teamRing) {
      f.root.remove(f.teamRing); f.teamRing.geometry.dispose(); f.teamRing.material.dispose(); f.teamRing = null;
    }
    this.siege.stop(); if (this.horde) this.horde.stop();
    if (this.boss) this.boss.stop();
    this.stormWarned = false; if (this.stormWall) this.stormWall.visible = false;
    for (const cpu of this.extraDummies || []) { cpu.active = false; cpu.arenaOut = false; cpu.root.visible = false; cpu.root.position.set(0, -900, 0); cpu.vel.set(0, 0, 0); cpu.teamName = ''; const i = fighters.indexOf(cpu); if (i >= 0) fighters.splice(i, 1); } this.game.dummy.teamName = '';
    if (this.game.player) { this.game.player.arenaOut = false; this.game.player.active = true; this.game.player.root.visible = true; if (!fighters.includes(this.game.player)) fighters.push(this.game.player); }
    this.arenaRoster = []; this.arenaStocks = new Map();
    for (const r of this.rivals || []) { const i = fighters.indexOf(r); if (i >= 0) fighters.splice(i, 1); }
    if (this.game.player) { this.game.player.team = 0; }
    this.objs = []; this.targets = []; this.rings = []; this.gunPickups = []; this.swordPickups = []; this.healingPickups = []; this.rivals = []; this.course = null; this.ghost = null; this.targetRespawns = []; this.comboSpawns = []; this.comboSpawnIdx = 0; this.hill = null; this.hillScore = [0, 0];
    this.arrow.visible = false; this.status.visible = false; this.radar.visible = false; this.banner.visible = false;
    const d = this.game.dummy;
    if (d) { d.active = false; d.arenaOut = false; if (!d.root.visible) { d.root.visible = true; d.root.position.copy(d.spawn); d.vel.set(0, 0, 0); } }
    if (this.swordRestoreChar) {
      const restore = this.swordRestoreChar; this.swordRestoreChar = null;
      if (this.game.player && this.game.player.char !== restore && this.game.pickCharacter) this.game.pickCharacter(restore);
    }
    this.phase = 'idle'; this.mode = 'free';
  }

  // ---------------------------------------------------------------- spots on the map to put things
  spots(n, minGap, maxR, lift) {
    const spawn = this.game.player.spawn, R = rng(this.map.length * 977 + n);
    const moving = new Set(); for (const m of movers) for (const c of m.cols) moving.add(c);
    const cand = [];
    for (const c of P.colliders) {
      if (!c.map || c.removed || moving.has(c)) continue;
      const tg = c.tags; if (tg.trampoline || tg.lava || tg.projectile || tg.body || tg.rideable) continue;
      let p, size;
      if (c.kind === 'box') { size = Math.min(c.max.x - c.min.x, c.max.z - c.min.z); p = new THREE.Vector3((c.min.x + c.max.x) / 2, c.max.y, (c.min.z + c.max.z) / 2); }
      else if (c.kind === 'cyl') { size = c.r * 2; p = new THREE.Vector3(c.c.x, c.y1, c.c.z); if (c.r > 60) continue; }
      else { size = c.r * 1.4; p = c.c.clone().setY(c.c.y + c.r); }
      if (size < 2.2) continue;
      const dist = Math.hypot(p.x - spawn.x, p.z - spawn.z);
      if (dist < 9 || dist > maxR || p.y > spawn.y + 75 || p.y < ENV.killY + 6) continue;
      cand.push(p.setY(p.y + lift));
    }
    const inside = (p) => this.map !== 'deadmall' || (Math.abs(p.x) < 44 && Math.abs(p.z) < 46 && p.y < 16);   // it has walls
    for (let i = cand.length - 1; i >= 0; i--) if (!inside(cand[i])) cand.splice(i, 1);
    for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
    const out = [];
    for (const p of cand) { if (out.length >= n) break; if (out.every((q) => q.distanceTo(p) > minGap)) out.push(p); }
    // small maps run out of ledges: hang the rest in the air (that's what multi-jumps and recoil are for)
    for (let tries = 0; out.length < n && tries < 400; tries++) {
      const a = R() * Math.PI * 2, d = 10 + R() * (maxR - 10);
      const p = new THREE.Vector3(spawn.x + Math.cos(a) * d, spawn.y + lift + 1.5 + R() * 9, spawn.z + Math.sin(a) * d);
      if (inside(p) && out.every((q) => q.distanceTo(p) > minGap)) out.push(p);
    }
    return out;
  }
  bigMap() { return this.map !== 'park'; }

  mapRange() { return ({ park: 32, close: 44, pinball: 52, cloudline: 72, lanes: 48, skatepark: 50, deadmall: 84, couch: 44, laser: 40, aero: 52, casino: 48, airhead: 44, causeway: 210, spires: 90, mall: 170, shipyard: 225, megamix: 245, reactor: 40, lagoon: 60, rapids: 60 })[this.map] || 170; }
  /** Random solid-ground spawn points around the map (shuffled fresh every match). */
  randomSpawns(n) {
    const pts = this.spots(n * 2, 6, this.mapRange(), 0.3).filter((q) => P.raycast(q.clone().setY(q.y + 0.5), new THREE.Vector3(0, -1, 0), 3, (c) => !c.tags.projectile && !c.tags.lava, 0.3));
    for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pts[i], pts[j]] = [pts[j], pts[i]]; }
    return pts;
  }

  spawnGunPickups() {
    // Every gun type is always available, with duplicates so the lobby's weapon hunt doesn't feel sparse.
    const copies = this.map === 'park' || this.map === 'close' ? 1 : 2;   // 30 kinds of gun: two of each is plenty
    const range = this.mapRange();
    const total = SLOTS.length * copies;
    const points = this.spots(total, this.bigMap() ? 9 : 4.5, range, 1.8);
    // Preserve a visible spawn for every slot even on maps with very few collidable surfaces.
    const origin = this.game.player.spawn;
    for (let i = points.length; i < total; i++) {
      const a = i * 2.399963, r = 14 + (i % 4) * 2.5;
      points.push(new THREE.Vector3(origin.x + Math.cos(a) * r, origin.y + 3 + (i % 3) * 2, origin.z + Math.sin(a) * r));
    }
    this.gunPickups = SLOTS.flatMap((id, i) => Array.from({ length: copies }, (_, copy) => {
      const index = i * copies + copy, W = WEAPONS[id], obj = new THREE.Group();
      obj.position.copy(points[index]); this.scene.add(obj); this.objs.push(obj);
      const label = textSprite(W.name, hex(W.color), 0.2);
      label.position.y = 0.66; obj.add(label);
      return { id, obj, spin: index, label,   // the orb itself is drawn by perf.js
        homeY: points[index].y, phase: index * 0.73, respawnAt: 0 };
    }));
  }

  /** Swords sit around the map like guns do. One is always right next to you so you never start a fight empty-handed. */
  spawnSwordPickups() {
    const ids = BLADE_ORDER.filter((id) => id !== 'fists'), n = this.map === 'park' || this.map === 'close' ? 6 : 12;
    const pts = this.spots(n + 1, this.bigMap() ? 11 : 5, this.mapRange(), 1.3).slice(1), pl = this.game.player, near = pl.pos.clone().add(new THREE.Vector3(2.2, 1.2, 0));
    const first = pl.char?.special === 'sword' ? 'zapsaber' : 'katana';
    this.swordPickups = [[first, near], ...pts.map((p, i) => [ids[(i + 1) % ids.length], p])].map(([id, p], i) => {
      const B = BLADES[id], obj = new THREE.Group(), spin = new THREE.Group(); obj.position.copy(p); this.scene.add(obj); this.objs.push(obj); obj.add(spin); spin.rotation.z = 0.35;
      dressSword(spin, B); for (const m of spin.children) m.position.y = -0.35;
      const ring = mesh(GEO.ring, B.color, { parent: obj, emissive: 0.8, outline: false }); ring.rotation.x = Math.PI / 2; ring.scale.setScalar(0.6); ring.position.y = -0.6;
      const label = textSprite(B.name, hex(B.color), 0.2); label.position.y = 1.05; obj.add(label);
      return { id, obj, spin, label, homeY: p.y, phase: i * 0.9, respawnAt: 0 };
    });
  }
  tickSwordPickups(dt, now) {
    const g = this.game, me = g.player.center(new THREE.Vector3()), hand = g.hands.left.worldPos(new THREE.Vector3());
    for (const p of this.swordPickups) {
      if (!p.obj.visible) { if (now < p.respawnAt) continue; p.obj.visible = true; }
      p.obj.position.y = p.homeY + Math.sin(now * 2 + p.phase) * 0.12; p.spin.rotation.y += dt * 1.6;
      if (g.swords.has(p.id) || g.player.arenaOut || (p.obj.position.distanceTo(me) > 1.3 && p.obj.position.distanceTo(hand) > 0.6)) continue;
      g.swords.grant(p.id); p.obj.visible = false; p.respawnAt = now + 16;
      const n = g.swords.owned.size;
      this.say(BLADES[p.id].name, hex(BLADES[p.id].color), 1.2, n > 2 ? (g.vr ? 'LEFT GRIP + RIGHT STICK UP/DOWN = SWAP' : 'B = SWAP SWORDS') : 'JUST SWING IT');
    }
  }

  spawnHealingPickups() {
    const count = Math.min(6, Math.max(3, Math.ceil((Number(this.game.settings.arenaPlayers) || 8) / 6)));
    const range = ({ park: 28, close: 42, pinball: 52, cloudline: 72, lanes: 44, skatepark: 46, deadmall: 80, couch: 36, laser: 36, aero: 48, casino: 46, airhead: 42, causeway: 180, mall: 150, shipyard: 190, overpass: 145, glasshouse: 125 })[this.map] || (this.bigMap() ? 135 : 48);
    const points = this.spots(count, 14, range, 1.05);
    const origin = this.game.player.spawn;
    for (let i = points.length; i < count; i++) {
      const a = i * 2.399963, r = 10 + i * 3;
      points.push(new THREE.Vector3(origin.x + Math.cos(a) * r, origin.y + 2, origin.z + Math.sin(a) * r));
    }
    this.healingPickups = points.map((p, i) => {
      const obj = new THREE.Group(); obj.position.copy(p); this.scene.add(obj); this.objs.push(obj);
      const capsule = mesh(GEO.box, 0xe64d62, { parent: obj, emissive: 0.35 });
      capsule.scale.set(0.42, 0.48, 0.25);
      const crossV = mesh(GEO.box, 0xfff5e9, { parent: obj, emissive: 0.7, outline: false });
      crossV.scale.set(0.11, 0.34, 0.28); crossV.position.z = -0.14;
      const crossH = mesh(GEO.box, 0xfff5e9, { parent: obj, emissive: 0.7, outline: false });
      crossH.scale.set(0.28, 0.11, 0.28); crossH.position.z = -0.145;
      const halo = mesh(GEO.torus, 0x6bffb1, { parent: obj, emissive: 0.9, outline: false });
      halo.scale.set(0.62, 0.62, 0.62); halo.rotation.x = Math.PI / 2; halo.position.y = -0.35;
      const label = textSprite('MEDKIT +35', '#91ffc0', 0.22); label.position.y = 0.72; obj.add(label);
      return { obj, halo, homeY: p.y, phase: i * 1.31, respawnAt: 0, amount: 35 };
    });
  }

  assignHealingTargets(roster) {
    const available = this.healingPickups.filter((p) => p.obj.visible);
    for (const f of roster) {
      if (f === this.game.player || f.mode !== 4 || f.active === false || f.arenaOut || !f.root.visible || f.health >= 58 || !available.length) {
        if (f !== this.game.player) f.healTarget = null;
        continue;
      }
      let best = null, bestD = Infinity;
      for (const p of available) {
        const d = f.pos.distanceToSquared(p.obj.position);
        if (d < bestD) { bestD = d; best = p; }
      }
      f.healTarget = best;
    }
  }

  tickHealingPickups(dt, now) {
    if (!this.usesHealth || (this.phase !== 'live' && this.mode !== 'free')) return;
    for (const pickup of this.healingPickups) {
      if (!pickup.obj.visible) {
        if (now < pickup.respawnAt) continue;
        pickup.obj.visible = true;
      }
      pickup.obj.position.y = pickup.homeY + Math.sin(now * 2.6 + pickup.phase) * 0.16;
      pickup.obj.rotation.y += dt * 0.8;
      pickup.halo.rotation.z -= dt * 1.8;
      const roster = this.isArena ? this.arenaRoster : this.isSiege ? [this.game.player, ...this.siege.bots] : [this.game.player, ...(this.dummyActive ? [this.game.dummy] : [])];
      for (const f of roster) {
        if (f.health >= f.maxHealth || f.active === false || f.arenaOut || !f.root.visible) continue;
        if (pickup.obj.position.distanceTo(f.center(new THREE.Vector3())) > 1.8) continue;
        const before = f.health;
        f.health = Math.min(f.maxHealth, f.health + pickup.amount);
        pickup.obj.visible = false; pickup.respawnAt = now + 14;
        if (f.healTarget === pickup) f.healTarget = null;
        const healed = Math.ceil(f.health - before);
        impact(pickup.obj.position.clone(), 0x73ffad, `+${healed} HP`, 0.9);
        play('catch', pickup.obj.position, 0.9);
        if (f === this.game.player) this.say(`+${healed} HP`, '#73ffad', 0.8, 'MEDKIT');
        break;
      }
    }
  }

  tickGunPickups(dt, now) {
    const g = this.game, bots = this.botList || (this.botList = []); let nb = 0; if (g.player) g.player.center(_pc);
    if (now >= this.gunBotPickupReady) for (const f of fighters) if (f !== g.player && f.mode === 4 && f.char && f.gunMode === 'map' && !f.mapGun && f.active !== false && !f.arenaOut && f.root.visible) bots[nb++] = f;
    for (const pickup of this.gunPickups) {
      if (!pickup.obj.visible) {
        if (now < pickup.respawnAt) continue;
        pickup.obj.visible = true;
      }
      pickup.obj.position.y = pickup.homeY + Math.sin(now * 2.2 + pickup.phase) * 0.14;
      pickup.spin += dt * 1.8;
      const playerNear = g.player && pickup.obj.position.distanceToSquared(_pc) <= 1.5625;
      let bot = null;
      if (!playerNear) for (let i = 0; i < nb; i++) { const f = bots[i]; if (!f.mapGun && pickup.obj.position.distanceToSquared(f.center(_bc)) <= 1.5625) { bot = f; break; } }
      if (!playerNear && !bot) continue;
      const W = WEAPONS[pickup.id];
      if (playerNear) {
        g.weapons.grant(pickup.id, now);
        this.say(W.name, hex(W.color), 0.8, 'PICKED UP');
      } else {
        bot.mapGun = pickup.id; bot.gunTarget = null; bot.nextFire = 0;
        this.say('CPU FOUND ' + W.name, hex(W.color), 0.8, 'THEY ARE ARMED');
      }
      pickup.obj.visible = false; pickup.respawnAt = now + 16;
      impact(pickup.obj.position.clone(), W.color, W.name, 0.65);
      play('catch', pickup.obj.position, 0.8);
    }
  }


  spawnHill() {
    const points = this.spots(5, 17, this.bigMap() ? 145 : 35, 1.1);
    const obj = new THREE.Group(); this.scene.add(obj); this.objs.push(obj);
    const ring = mesh(GEO.ring, 0xffe14d, { parent: obj, emissive: 1, outline: false });
    ring.rotation.x = Math.PI / 2; ring.scale.setScalar(5.2);
    const beacon = mesh(GEO.sphere, 0x48f0d4, { parent: obj, emissive: 1, outline: false });
    beacon.scale.set(0.24, 1.5, 0.24); beacon.position.y = 0.9;
    const label = textSprite('HILL', '#ffe14d', 0.32); label.position.y = 1.9; obj.add(label);
    obj.position.copy(points[0]);
    this.hill = { obj, ring, label, points, index: 0, moveAt: 14 };
    this.hillScore = [0, 0];
  }

  tickHill(dt, now) {
    const g = this.game, h = this.hill;
    if (!h) return;
    h.ring.rotation.z += dt * 0.8;
    if (this.t >= h.moveAt) {
      h.index = (h.index + 1) % h.points.length;
      h.obj.position.copy(h.points[h.index]);
      h.moveAt = this.t + 14;
      impact(h.obj.position, 0xffe14d, 'HILL MOVED', 0.9);
      play('catch', h.obj.position, 0.65);
    }
    const pc = g.player.center(new THREE.Vector3());
    const cc = g.dummy.center(new THREE.Vector3());
    const playerOn = pc.distanceTo(h.obj.position) < 5.5;
    const cpuOn = g.dummy.active && g.dummy.root.visible && cc.distanceTo(h.obj.position) < 5.5;
    if (playerOn && !cpuOn) this.hillScore[0] += dt;
    else if (cpuOn && !playerOn) this.hillScore[1] += dt;
    this.point(h.obj.position);
    if (this.hillScore[0] >= 20 || this.hillScore[1] >= 20 || this.t >= 90) this.finishHill(now);
  }

  finishHill(now) {
    const won = this.hillScore[0] >= this.hillScore[1];
    this.phase = 'done'; this.doneAt = now + 4.8;
    this.say(won ? 'HILL HELD!' : 'ZONE LOST', won ? '#4dff66' : '#ff4d4d', 4.6,
      'YOU ' + Math.floor(this.hillScore[0]) + ' · CPU ' + Math.floor(this.hillScore[1]));
    play(won ? 'overdrive' : 'ringout', null, 1); this.game.bulletTime(1.2);
  }

  spawnTargets() {
    const pts = this.spots(this.bigMap() ? 12 : 8, this.bigMap() ? 16 : 6, this.bigMap() ? 150 : 30, 1.6);
    for (const p of pts) {
      const g = new THREE.Group(); g.position.copy(p); this.scene.add(g); this.objs.push(g);
      const ball = mesh(GEO.sphere, 0xff3355, { parent: g, emissive: 0.3 }); ball.scale.setScalar(1.1);
      const band = mesh(GEO.ring, 0xffffff, { parent: g, emissive: 0.6, outline: false }); band.scale.setScalar(1.25); band.rotation.x = Math.PI / 2;
      const dot = mesh(GEO.sphere, 0xffffff, { parent: g, emissive: 0.8, outline: false }); dot.scale.setScalar(0.35); dot.position.y = 0.45;
      const base = p.clone().setY(p.y - 0.6);
      const t = { team: 2, damage: 0, ringOuts: 0, radius: 0.6, height: 1.2, weight: 99, g, broken: false,
        home: p, base, feet: () => base, knockback: () => {}, center: (o) => o.copy(t.home) };
      t.hit = () => this.breakTarget(t);
      t.homing = { kind: 'opponent', ref: t, range: 30, bounceUp: 10, arriveRadius: 0.9, owner: t, point: (o) => o.copy(t.home) };
      fighters.push(t); homingTargets.push(t.homing);
      this.targets.push(t);
    }
    this.total = this.targets.length;
  }
  breakTarget(t) {
    if (t.broken || this.phase === 'done') return;
    t.broken = true; t.g.visible = false;
    const i = fighters.indexOf(t); if (i >= 0) fighters.splice(i, 1);
    const h = homingTargets.indexOf(t.homing); if (h >= 0) homingTargets.splice(h, 1);
    if (this.mode === 'combo') {
      const now = this.game.now;
      this.combo = now < this.comboUntil ? Math.min(10, this.combo + 1) : 1;
      this.comboUntil = now + 4;
      const points = 100 * this.combo; this.score += points;
      this.targetRespawns.push({ target: t, at: now + 0.7 });
      impact(t.g.position, 0xff3355, `+${points} · x${this.combo}`, 1.1); play('pop', t.g.position, 0.9);
      this.game.overdrive.register('trick');
      return;
    }
    const left = this.targets.filter((x) => !x.broken).length;
    impact(t.g.position, 0xff3355, left ? 'SMASH!' : 'LAST ONE!', 1.2); play('pop', t.g.position, 1);
    this.game.overdrive.register('trick');
    if (!left) this.finish();
  }

  tickCombo(now) {
    for (let i = this.targetRespawns.length - 1; i >= 0; i--) {
      const item = this.targetRespawns[i];
      if (now < item.at) continue;
      const t = item.target, p = this.comboSpawns[this.comboSpawnIdx++ % Math.max(1, this.comboSpawns.length)];
      if (p) {
        t.home.copy(p); t.base.copy(p).setY(p.y - 0.6); t.g.position.copy(p);
      }
      t.broken = false; t.g.visible = true;
      if (!fighters.includes(t)) fighters.push(t);
      if (!homingTargets.includes(t.homing)) homingTargets.push(t.homing);
      this.targetRespawns.splice(i, 1);
    }
  }

  spawnRings() {
    const pts = this.spots(this.bigMap() ? 10 : 6, this.bigMap() ? 22 : 8, this.bigMap() ? 170 : 30, 3.2);
    // chain them nearest-neighbour from the spawn so the course flows
    const order = []; let cur = this.game.player.spawn.clone();
    const left = [...pts];
    while (left.length) { left.sort((a, b) => a.distanceTo(cur) - b.distanceTo(cur)); cur = left.shift(); order.push(cur); }
    let prev = this.game.player.spawn.clone();
    for (const p of order) {
      const g = new THREE.Group(); g.position.copy(p); this.scene.add(g); this.objs.push(g);
      const r = mesh(GEO.ring, 0xffe14d, { parent: g, emissive: 0.9, outline: false }); r.scale.setScalar(4.4);
      const beam = mesh(GEO.cyl, 0xffe14d, { parent: g, outline: false }); beam.material = beam.material.clone(); beam.material.transparent = true; beam.material.opacity = 0.18; beam.material.depthWrite = false;
      beam.scale.set(0.8, 80, 0.8); beam.position.y = 40;
      const dir = p.clone().sub(prev).setY(0); if (dir.lengthSq() > 0.01) g.lookAt(p.clone().add(dir));
      this.rings.push({ g, r, beam, p }); prev = p;
    }
    this.ringIdx = 0; this.total = this.rings.length; this.styleRings();
  }
  styleRings() {
    this.rings.forEach((R, i) => {
      const cur = i === this.ringIdx, next = i === this.ringIdx + 1;
      R.g.visible = i >= this.ringIdx; R.beam.visible = cur;
      R.r.scale.setScalar(cur ? 4.4 : next ? 3.6 : 3.0);
      R.r.material.color.set(cur ? 0xffe14d : next ? 0xff9a3a : 0x8a7ad8);
    });
  }

  // ---------------------------------------------------------------- GRAND PRIX
  spawnRace() {
    const g = this.game, sp = g.player.spawn.clone();
    let pts = raceCourse ? raceCourse.map((p) => p.clone()) : null;
    if (!pts) {
      // generated loop: spread spots, chained nearest-neighbour from the spawn, which closes back home
      const raw = this.spots(this.bigMap() ? 9 : 6, this.bigMap() ? 30 : 9, this.bigMap() ? 160 : 28, 2.2);
      pts = []; let cur = sp.clone(); const left = [...raw];
      while (left.length) { left.sort((a, b) => a.distanceTo(cur) - b.distanceTo(cur)); cur = left.shift(); pts.push(cur); }
      pts.push(sp.clone().setY(sp.y + 2.2));
    } else {
      // start at the station nearest your spawn
      let k = 0, bd = Infinity; pts.forEach((p, i) => { const d = p.distanceTo(sp); if (d < bd) { bd = d; k = i; } });
      pts = [...pts.slice(k + 1), ...pts.slice(0, k + 1)];
    }
    this.course = pts; this.gateIdx = 0; this.total = pts.length * LAPS;
    pts.forEach((p, i) => {
      const gr = new THREE.Group(); gr.position.copy(p); this.scene.add(gr); this.objs.push(gr);
      const fin = i === pts.length - 1;
      const r = mesh(GEO.ring, fin ? 0xffffff : 0x3ff2ff, { parent: gr, emissive: 0.9, outline: false }); r.scale.setScalar(9);
      const beam = mesh(GEO.cyl, 0x3ff2ff, { parent: gr, outline: false }); beam.material = beam.material.clone(); beam.material.transparent = true; beam.material.opacity = 0.2; beam.material.depthWrite = false;
      beam.scale.set(1, 90, 1); beam.position.y = 45;
      const nx = pts[(i + 1) % pts.length]; gr.lookAt(nx.x, p.y, nx.z);
      this.rings.push({ g: gr, r, beam, p, fin });
    });
    this.styleGates();
    // path the rivals skate: spawn -> every gate, LAPS times
    const path = [sp.clone().setY(sp.y + 1)]; for (let l = 0; l < LAPS; l++) for (const p of pts) path.push(p.clone());
    const cum = [0]; for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + path[i].distanceTo(path[i - 1]));
    this.rpath = { path, cum, len: cum[cum.length - 1] };
    const lapLen = this.rpath.len / LAPS;
    const pool = CHARS.filter((c) => c.id !== g.player.char.id).sort(() => Math.random() - 0.5);
    this.rivals = [0, 1, 2].map((i) => {
      const fig = buildFigure(pool[i % pool.length]); this.scene.add(fig); this.objs.push(fig);
      // pace: a lap in ~ lapLen / speed seconds; the three are slow / medium / fast
      const r = { fig, s: 0, base: [15, 18.5, 22][i] * Math.min(1.25, Math.max(0.8, lapLen / 600)), stunT: 0, done: false, finishT: 0, name: pool[i % pool.length].name,
        team: 3, damage: 0, ringOuts: 0, radius: 0.4, height: 1.8, weight: 1, pos: new THREE.Vector3().copy(sp) };
      r.feet = () => r.pos; r.knockback = () => {}; r.center = (o) => o.copy(r.pos).setY(r.pos.y + 0.9);
      r.hit = () => { if (this.game.now > r.stunT) { r.stunT = this.game.now + 1.1; impact(r.pos.clone().setY(r.pos.y + 1.5), 0xffe14d, 'SPUN OUT!', 1); play('punch', r.pos, 0.8); } };
      fighters.push(r);
      return r;
    });
    // your ghost
    this.ghostRec = []; this.ghostT = 0;
    try { const raw = localStorage.getItem(ghostKey(this.map)); if (raw) { const o = JSON.parse(raw); if (o && o.pts && o.pts.length > 6) this.ghost = o; } } catch (e) {}
    if (this.ghost) {
      const gm = buildFigure(g.player.char); gm.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.35; o.material.depthWrite = false; } });
      this.scene.add(gm); this.objs.push(gm); this.ghostFig = gm;
    }
  }
  styleGates() {
    const n = this.course.length, cur = this.gateIdx % n;
    this.rings.forEach((R, i) => {
      const isCur = i === cur, next = i === (cur + 1) % n;
      R.beam.visible = isCur; R.r.scale.setScalar(isCur ? 9 : 7);
      R.r.material.color.set(isCur ? 0xffe14d : next ? 0xff9a3a : R.fin ? 0xffffff : 0x6a5ad8);
    });
  }
  rivalPoint(s, out) {
    const { path, cum } = this.rpath; s = Math.min(s, this.rpath.len);
    let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const a = path[i - 1], b = path[i], seg = cum[i] - cum[i - 1] || 1, u = (s - cum[i - 1]) / seg;
    out.copy(a).lerp(b, u); out.y += Math.sin(u * Math.PI) * Math.min(14, seg * 0.12) - 2.2; // they leap between gates
    return { a, b, i };
  }
  /** Your progress along the rival path (metres), comparable with rival.s */
  playerProgress() {
    const { path, cum } = this.rpath, k = Math.min(this.gateIdx + 1, path.length - 1);
    return cum[k] - Math.min(path[k].distanceTo(this.game.player.pos), cum[k] - cum[k - 1]);
  }
  tickRace(dt, now) {
    const g = this.game, pl = g.player, n = this.course.length;
    const R = this.rings[this.gateIdx % n];
    for (const r of this.rings) r.r.rotation.z += dt;
    if (this.phase === 'live' && this.gateIdx < this.total && pl.center(new THREE.Vector3()).distanceTo(R.p) < 5) {
      this.gateIdx++; play('catch', R.p, 1);
      const lap = Math.floor(this.gateIdx / n);
      impact(R.p, 0xffe14d, this.gateIdx >= this.total ? 'FINISH!' : this.gateIdx % n === 0 ? `LAP ${lap + 1}!` : `${this.gateIdx % n}/${n}`, 1.3);
      if (this.gateIdx % n === 0 && this.gateIdx < this.total) this.say(lap + 1 === LAPS ? 'FINAL LAP' : `LAP ${lap + 1}`, '#3ff2ff', 1.2);
      g.overdrive.register('trick'); pl.addBoost(20);
      this.styleGates();
      if (this.gateIdx >= this.total) this.finishRace();
    }
    // rivals
    const me = this.playerProgress(), tmp = new THREE.Vector3();
    for (const r of this.rivals) {
      if (this.phase === 'live' && !r.done && now > r.stunT) {
        const gap = r.s - me; // rubber band: ease off when way ahead, push when way behind
        const k = gap > 80 ? 0.82 : gap < -80 ? 1.18 : 1;
        r.s += r.base * k * dt;
        if (r.s >= this.rpath.len) { r.done = true; r.finishT = this.t; impact(r.pos.clone().setY(r.pos.y + 2), 0xff5fa8, r.name + ' FINISHED', 1.3); }
      }
      const seg = this.rivalPoint(r.s, r.pos);
      r.fig.position.copy(r.pos);
      tmp.copy(seg.b).sub(seg.a); r.fig.rotation.y = Math.atan2(-tmp.x, -tmp.z) + (now < r.stunT ? now * 20 : 0);
    }
    // ghost: record yours (10 Hz), play back your best
    if (this.phase === 'live') {
      this.ghostT += dt;
      if (this.ghostT >= 0.1) { this.ghostT -= 0.1; this.ghostRec.push(Math.round(pl.pos.x * 10), Math.round(pl.pos.y * 10), Math.round(pl.pos.z * 10)); }
      if (this.ghostFig && this.ghost) {
        const f = this.t / 0.1, i = Math.floor(f), P = this.ghost.pts, N = P.length / 3;
        const a = Math.min(i, N - 1), b = Math.min(i + 1, N - 1), u = f - i;
        this.ghostFig.position.set((P[a * 3] + (P[b * 3] - P[a * 3]) * u) / 10, (P[a * 3 + 1] + (P[b * 3 + 1] - P[a * 3 + 1]) * u) / 10, (P[a * 3 + 2] + (P[b * 3 + 2] - P[a * 3 + 2]) * u) / 10);
      }
    }
    this.point(this.gateIdx < this.total ? R.p : null);
  }
  racePlace() {
    const me = this.phase === 'done' && this.gateIdx >= this.total ? Infinity : this.playerProgress();
    let ahead = 0;
    for (const r of this.rivals) if (r.done ? !(this.gateIdx >= this.total) || r.finishT < this.t : r.s > me) ahead++;
    return ahead + 1;
  }
  finishRace() {
    const place = this.racePlace();
    const best = getBest('race', this.map), nb = best === null || this.t < best;
    if (nb) { setBest('race', this.map, this.t); try { localStorage.setItem(ghostKey(this.map), JSON.stringify({ pts: this.ghostRec })); } catch (e) {} }
    this.phase = 'done'; this.doneAt = this.game.now + 5.5;
    const ord = ['1ST!', '2ND', '3RD', '4TH'][place - 1] || place + 'TH';
    this.say(ord, place === 1 ? '#ffe14d' : '#ffffff', 5.4, `${fmt(this.t)}${nb ? ' · NEW BEST (ghost saved)' : ' · best ' + fmt(best)}`);
    play(place === 1 ? 'overdrive' : 'ringout', null, 1); this.game.bulletTime(1.2);
  }

  endSiege(win) {
    if (this.phase === 'done') return;
    this.phase = 'done'; this.doneAt = this.game.now + 6;
    this.say(win ? 'TOWERS TOPPLED' : 'YOUR SPIRE FELL', win ? '#4dff66' : '#ff4d4d', 5.8, win ? `you win · ${fmt(this.t)}` : 'run it back');
    play(win ? 'overdrive' : 'ringout', null, 1); this.game.bulletTime(1.6);
    if (win) { const b = getBest(this.mode, this.map); if (b === null || this.t < b) setBest(this.mode, this.map, this.t); }
  }

  // ---------------------------------------------------------------- per frame
  tick(dt, now) {
    const g = this.game;
    if (this.banner.visible && now > this.bannerUntil) this.banner.visible = false;
    this.tickGunPickups(dt, now); this.tickSwordPickups(dt, now);
    this.drawRadar(now);
    if (this.mode === 'free') {
      this.tickHealingPickups(dt, now);
      this.processHealthKOs(now);
      return;
    }
    if (this.phase === 'idle') return;
    this.tickHealingPickups(dt, now);
    this.processHealthKOs(now);
    if (this.phase === 'countdown') {
      const before = Math.ceil(this.cd); this.cd -= dt; const after = Math.ceil(this.cd);
      if (after !== before && after > 0) this.say(String(after), '#ffe14d', 0.8);
      if (this.cd <= 0) { this.phase = 'live'; if (this.isArena) this.arenaStocks = new Map(this.arenaRoster.map((f) => [f, f.ringOuts])); this.say('GO!', '#4dff66', 0.8); play('overdrive', null, 0.8); }
    } else if (this.phase === 'live') this.t += dt;
    if (this.mode === 'combo' && this.phase === 'live' && this.t >= 60) this.finishCombo();
    if (this.phase === 'done' && now > this.doneAt) { this.stop(); g.enterLobby(); return; }

    if (this.isBrawl) this.tickBrawl(now);
    if (this.mode === 'lava' && this.phase !== 'done') g.extras.tickLava(dt, now, this.phase === 'live', this.t, this.arenaRoster);
    if (this.isArena) this.tickArena(now);
    if (this.mode === 'zombies') this.tickZombies(dt, now);
    if (this.mode === 'hill' && this.phase === 'live') this.tickHill(dt, now);
    if (this.mode === 'boss' && this.phase === 'live') this.tickBoss(dt, now);
    if (this.isArena && this.map === 'megamix' && this.phase === 'live') this.tickMegaStorm(dt, now);
    else if (this.stormWall) this.stormWall.visible = false;
    if (this.mode === 'storm' && this.phase === 'live' && now > this.stormT) {
      // The sky throws bullets at the arena: free ammo for TRAJECTORY (Y), danger for everyone.
      this.stormT = now + 0.9;
      const c = g.player.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 24, 16, (Math.random() - 0.5) * 24));
      const cfg = [BOLT, ORB, ROCKET][Math.floor(Math.random() * 3)];
      const aim = (Math.random() < 0.5 ? g.player.pos : g.dummy.pos).clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6));
      spawn(cfg, c, aim.sub(c).normalize().multiplyScalar(Math.min(cfg.speed, 16)), 97, null, now);
    }
    if (this.mode === 'laststand' && this.phase === 'live' && now > this.stormT) {
      // A denser, player-focused barrage escalates over one minute; every shot can be caught and redirected.
      const intensity = Math.min(3, 1 + Math.floor(this.t / 20));
      this.stormT = now + Math.max(0.55, 0.95 - this.t * 0.0067);
      for (let i = 0; i < intensity; i++) {
        const a = Math.random() * Math.PI * 2, radius = 10 + Math.random() * 16;
        const c = g.player.pos.clone().add(new THREE.Vector3(Math.cos(a) * radius, 12 + Math.random() * 10, Math.sin(a) * radius));
        const cfg = [BOLT, ORB, ROCKET][Math.floor(Math.random() * 3)];
        const aim = g.player.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 5));
        spawn(cfg, c, aim.sub(c).normalize().multiplyScalar(Math.min(cfg.speed, 12 + this.t * 0.2)), 97, null, now);
      }
    }
    if (this.mode === 'laststand' && this.phase === 'live') this.tickLastStand(now);
    if (this.mode === 'combo' && this.phase === 'live') this.tickCombo(now);
    if (this.mode === 'race' && this.course) this.tickRace(dt, now);
    if (this.isSiege) this.siege.tick(dt, now);
    if (this.mode === 'targets' || this.mode === 'combo') {
      for (const t of this.targets) if (!t.broken) { t.g.rotation.y += dt * 1.5; t.g.position.y += Math.sin(now * 2 + t.g.position.x) * 0.004; }
      // touching a target also smashes it (body slam!)
      const pc = g.player.center(new THREE.Vector3());
      for (const t of this.targets) if (!t.broken && pc.distanceTo(t.g.position) < 1.3 && this.phase === 'live') this.breakTarget(t);
      const near = this.targets.filter((t) => !t.broken).sort((a, b) => a.g.position.distanceTo(pc) - b.g.position.distanceTo(pc))[0];
      this.point(near ? near.g.position : null);
    }
    if (this.mode === 'rings') {
      const R = this.rings[this.ringIdx];
      if (R) {
        R.r.rotation.z += dt * 2;
        if (this.phase === 'live' && g.player.center(new THREE.Vector3()).distanceTo(R.p) < 2.8) {
          this.ringIdx++; play('catch', R.p, 1); impact(R.p, 0xffe14d, this.ringIdx >= this.total ? 'FINISH!' : `${this.ringIdx}/${this.total}`, 1.1);
          g.overdrive.register('trick'); g.player.addBoost && g.player.addBoost(15);
          this.styleRings();
          if (this.ringIdx >= this.total) this.finish();
        }
      }
      this.point(R ? R.p : null);
    }
    this.drawStatus();
  }

  finishCombo() {
    const best = getBest('combo', this.map), isBest = best === null || this.score > best;
    if (isBest) setBest('combo', this.map, this.score);
    this.phase = 'done'; this.doneAt = this.game.now + 5;
    this.say(`${this.score} PTS`, '#ffe14d', 4.9, isBest ? 'NEW HIGH SCORE!' : `BEST ${best} PTS`);
    play('overdrive', null, 1); this.game.bulletTime(1.2);
  }

  finishLastStand() {
    const survived = Math.min(60, this.t), best = getBest('laststand', this.map), isBest = best === null || survived > best;
    if (isBest) setBest('laststand', this.map, survived);
    this.phase = 'done'; this.doneAt = this.game.now + 5;
    this.say(survived >= 60 ? 'YOU SURVIVED!' : 'WAVE GOT YOU', survived >= 60 ? '#4dff66' : '#ff4d4d', 4.9,
      `${fmt(survived)}${isBest ? ' · NEW BEST' : ' · best ' + fmt(best)}`);
    play(survived >= 60 ? 'overdrive' : 'ringout', null, 1);
    if (survived >= 60) this.game.bulletTime(1.2);
  }

  tickLastStand(now) {
    const lost = this.game.player.ringOuts - this.playerKO0;
    if (lost !== this.lastStandKO) {
      this.lastStandKO = lost;
      if (lost >= this.lives) { this.finishLastStand(); return; }
      this.say(`RING OUT · ${this.lives - lost} LEFT`, '#ff4d4d', 1.5);
    }
    if (this.t >= 60) this.finishLastStand();
  }

  processHealthKOs(now) {
    if (!this.usesHealth || (this.mode !== 'free' && this.phase !== 'live')) return;
    const g = this.game;
    const roster = this.isArena ? this.arenaRoster : this.isSiege ? [g.player, ...this.siege.bots] : [g.player, ...(this.dummyActive ? [g.dummy] : [])];
    for (const f of roster) {
      if (!f || f.health > 0 || f.arenaOut || f.active === false) continue;
      // Shootout already owns its score and respawn timing; its normal KO pass handles the reset.
      if (this.mode === 'shootout') { ringOut(f); continue; }
      if (f === g.player) {
        g.party.died(now); f.healthKO = true;
        f.respawn();
        f.healthKO = false;
      } else {
        ringOut(f);
        this.respawnShooter(f, now);
      }
      if (f === g.player) g.screens.play('gutter', { pri: 2 }); else if (f.lastHitBy === g.player) g.screens.ko(now, f);
      const name = f === g.player ? 'YOU' : (f.teamName || 'CPU');
      this.say(name + ' DOWN', '#ff6b72', 1.1, 'HEALTH DEPLETED');
    }
  }

  respawnShooter(f, now) {
    const g = this.game;
    f.root.position.copy(f.spawn); f.vel.set(0, 0, 0); f.damage = 0; f.health = f.maxHealth || 100;
    if (f === g.player) {
      f.rig.position.set(0, 0, 0); f.rig.rotation.set(0, 0, 0); f.state = 'air';
      f.platformVel.set(0, 0, 0); f.rail = null; f.homingTarget = null; f.surfing = false; f.wasSurfing = false; f.gliding = false;
      f.refill(); f.boost = 100; f.boosting = false; f.t.hitstunUntil = now; f.t.dashReady = now + 0.35; f.t.homingReady = now + 1;
    } else {
      f.stunT = now; f.windup = 0; f.nextPunch = now + 0.6; f.nextFire = now + 1;
      f.jumpsLeft = f.char ? f.char.jumps : 1; f.root.visible = true;
    }
    impact(f.center(new THREE.Vector3()).add(new THREE.Vector3(0, 0.6, 0)), 0x4dffd2, 'RESPAWN', 0.65);
  }

  tickBrawl(now) {
    const g = this.game;
    if (this.mode === 'shootout') {
      const pk = g.player.ringOuts - this.playerKO0, ck = g.dummy.ringOuts - this.cpuKO0;
      if (pk > this.lastPK) this.respawnShooter(g.player, now);
      if (ck > this.lastCK) this.respawnShooter(g.dummy, now);
      const changed = pk !== this.lastPK || ck !== this.lastCK;
      this.lastPK = pk; this.lastCK = ck;
      if (changed && this.phase === 'live') this.say(`SCORE  ${ck} — ${pk}`, '#ffe17a', 1.1, 'YOU — CPU');
      if (this.phase === 'live' && (pk >= 10 || ck >= 10)) {
        const draw = pk >= 10 && ck >= 10, won = ck >= 10 && pk < 10;
        this.phase = 'done'; this.doneAt = now + 4.5;
        this.say(draw ? 'DRAW!' : won ? 'YOU WIN!' : 'CPU WINS', draw || won ? '#4dff66' : '#ff4d4d', 4.4, `FINAL  ${ck} — ${pk} · STYLE ${this.style.score} · RANK ${trajectoryRank(this.style.score)}`);
        play(draw || won ? 'overdrive' : 'ringout', null, 1); g.bulletTime(1.2); g.screens.play(draw || won ? 'win' : 'lose', { pri: 9, text: draw ? 'DRAW!' : '' });
      }
      return;
    }
    const pk = g.player.ringOuts - this.playerKO0, ck = g.dummy.ringOuts - this.cpuKO0;
    if (this.mode === 'ladder') {
      if (this.phase === 'done') return; if (pk > this.lastPK) this.say('THEY MOVED UP', '#ff4d4d', 1.2, `CPU IS ON WEAPON ${Math.min(10, pk + 1)} OF 10`); this.lastPK = pk; this.lastCK = ck;
      if (pk < 10 && ck < 10) { g.extras.ladder(ck, pk, now); return; }
      const win = ck >= 10; this.phase = 'done'; this.doneAt = now + 5; this.say(win ? 'TOP OF THE LADDER!' : 'CPU WINS', win ? '#4dff66' : '#ff4d4d', 4.6, `${ck} — ${pk} · ${fmt(this.t)}`); play(win ? 'overdrive' : 'ringout', null, 1); g.bulletTime(1.4); g.screens.play(win ? 'win' : 'lose', { pri: 9 }); return;
    }
    if (pk !== this.lastPK || ck !== this.lastCK) {
      if (this.lastPK !== undefined && this.phase === 'live') {
        if (pk > this.lastPK) this.say(pk >= this.lives ? 'YOU GOT WRECKED' : `YOU'RE OUT · ${this.lives - pk} LEFT`, '#ff4d4d', 1.6);
        if (ck > this.lastCK) this.say(ck >= this.lives ? 'K.O.!!' : `CPU OUT · ${this.lives - ck} LEFT`, '#4dff66', 1.6);
      }
      this.lastPK = pk; this.lastCK = ck;
      if ((pk >= this.lives || ck >= this.lives) && this.phase === 'live') {
        const win = ck >= this.lives;
        this.phase = 'done'; this.doneAt = now + 4.5;
        this.say(win ? 'YOU WIN!' : 'CPU WINS', win ? '#4dff66' : '#ff4d4d', 4.4, win ? `beat ${g.dummy.char.name} in ${fmt(this.t)}` : 'run it back');
        play(win ? 'overdrive' : 'ringout', null, 1);
        g.bulletTime(1.6); g.screens.play(win ? 'win' : 'lose', { pri: 9 });
      }
    }
  }


  tickArena(now) {
    if (this.phase !== 'live') return;
    const g = this.game;
    for (const f of this.arenaRoster) {
      if (f.arenaOut) continue;
      const start = this.arenaStocks.get(f) ?? f.ringOuts;
      if (f.ringOuts - start < this.lives) continue;
      f.arenaOut = true; f.active = false; f.root.visible = false; f.vel.set(0, 0, 0);
      const i = fighters.indexOf(f); if (i >= 0) fighters.splice(i, 1);
      const name = f === g.player ? 'YOU' : (f.teamName || 'CPU');
      this.say(name + ' ELIMINATED', '#ff4d4d', 1.8); play('ringout', f.pos, 0.8);
    }
    const alive = this.arenaRoster.filter((f) => !f.arenaOut);
    let winner = null, ended = false;
    if (this.mode === 'team') {
      const teams = [...new Set(alive.map((f) => f.team))];
      if (teams.length <= 1) { ended = true; winner = teams.length ? teams[0] : null; }
    } else if (alive.length <= 1) { ended = true; winner = alive[0] || null; }
    if (!ended) return;
    const won = this.mode === 'team' ? winner === g.player.team : winner === g.player;
    this.phase = 'done'; this.doneAt = now + 5;
    const title = winner === null ? 'DRAW!' : won ? (this.mode === 'team' ? 'YOUR TEAM WINS!' : 'YOU WIN!') : (this.mode === 'team' ? 'RIVAL TEAM WINS' : (g.player.arenaOut ? 'ELIMINATED' : 'CPU WINS'));
    const sub = this.mode === 'team' ? alive.length + ' fighter' + (alive.length === 1 ? '' : 's') + ' left' : (winner === g.player ? 'last one standing' : (winner && winner.char ? winner.char.name + ' wins' : 'run it back'));
    this.say(title, won ? '#4dff66' : '#ff4d4d', 4.8, sub); play(won ? 'overdrive' : 'ringout', null, 1); g.bulletTime(1.5); g.screens.play(winner === null ? 'gutter' : won ? 'win' : 'lose', { pri: 9, text: winner === null ? 'DRAW!' : '' });
  }

  // MEGAMIX storm: after 40 s the safe zone shrinks from the outer districts to the reactor hub. Outside it you
  // lose 6 HP/s. CPUs caught outside fire a STORM JUMP cannon-hop toward the hub (they can't read highways).
  tickMegaStorm(dt, now) {
    if (!this.stormWall) {
      this.stormWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 120, 64, 1, true), new THREE.MeshBasicMaterial({ color: 0xa04dff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, toneMapped: false, fog: false }));
      this.stormWall.position.y = 20; this.scene.add(this.stormWall);
    }
    const r = this.zoneR = Math.max(34, 290 - Math.max(0, this.t - 40) * 1.6);
    this.stormWall.visible = true; this.stormWall.scale.set(r, 1, r);
    if (this.t > 40 && !this.stormWarned) { this.stormWarned = true; this.say('STORM INCOMING', '#c07bff', 1.6, 'get to the reactor hub'); }
    for (const f of this.arenaRoster) {
      if (f.arenaOut || f.active === false || f.health <= 0) continue;
      const p = f.feet ? f.feet() : f.pos, d = Math.hypot(p.x, p.z);
      if (d <= r) continue;
      f.health = Math.max(0, f.health - 6 * dt);
      if (f !== this.game.player && f.vel && f.grounded && now > (f.stormHopT || 0)) {
        f.stormHopT = now + 5;
        const to = new THREE.Vector3(-p.x, 0, -p.z).normalize().multiplyScalar(Math.min(d - 24, 150)).add(p).setY(0.5);
        const v = ballistic(p.clone().setY(p.y + 0.3), to, Math.max(p.y, 0) + 25);
        f.vel.copy(v); f.stunT = now + 0.4;
        impact(p.clone().setY(p.y + 1), 0xc07bff, 'STORM JUMP!', 0.8); play('boing', p, 0.6);
      }
    }
  }

  tickZombies(dt, now) {
    const g = this.game, lost = g.player.ringOuts - this.playerKO0; if (this.phase === 'live' && lost !== this.lastPK) { this.lastPK = lost; for (const z of this.horde.list) if (!z.K.boss && z.pos.distanceTo(g.player.pos) < 8) z.stunT = now + 1.5; if (lost < this.lives) this.say('YOU GOT CHEWED', '#ff4d4d', 1.4, `${this.lives - lost} ${this.lives - lost === 1 ? 'LIFE' : 'LIVES'} LEFT`); }
    if (this.phase === 'live' && lost >= this.lives) {
      const h = this.horde, nb = h.wave > (getBest('zombies', this.map) || 0); if (nb) setBest('zombies', this.map, h.wave);
      this.phase = 'done'; this.doneAt = now + 6; this.say('SHIFT\'S OVER', '#ff4d4d', 5.5, `WAVE ${h.wave} · ${h.kills} BOWLED OVER · ${h.score} PTS${nb ? ' · NEW BEST!' : ''}`); g.screens.play('lose', { pri: 9, text: 'CHEWED UP' }); play('ringout', null, 1);
    }
    this.horde.tick(g.worldDt ?? dt, now, this.phase === 'live');
  }
  tickBoss(dt, now) {
    const g = this.game, b = this.boss;
    const res = b.tick(dt, now);
    if (b.phaseChanged) { this.say(b.phaseChanged === 2 ? 'OVERHEATING' : 'MELTDOWN', '#ff2a3a', 1.4, b.phaseChanged === 2 ? 'it got faster' : 'final phase · everything at once'); b.phaseChanged = 0; }
    const lost = g.player.ringOuts - this.playerKO0;
    this.status.visible = true;
    if (res === 'dead') {
      const best = getBest('boss', this.map), nb = best === null || this.t < best;
      if (nb) setBest('boss', this.map, this.t);
      this.phase = 'done'; this.doneAt = now + 6;
      this.say('BOSS DOWN!', '#4dff66', 5.5, fmt(this.t) + (nb ? ' · NEW BEST!' : ' · best ' + fmt(best)) + ' · ' + (3 - lost) + ' lives left');
      play('overdrive', null, 1); g.bulletTime(2); g.screens.play('win', { pri: 9, text: 'BOSS DOWN!' });
    } else if (lost >= 3) {
      this.phase = 'done'; this.doneAt = now + 5; b.stop();
      this.say('GAME OVER', '#ff4d4d', 4.8, 'OVERCLOCK at ' + Math.ceil(b.health / b.maxHealth * 100) + '%');
      play('ringout', null, 1); g.screens.play('lose', { pri: 9 });
    }
  }

  finish() {
    this.game.screens.play('win', { pri: 9, text: 'FINISH!' });
    const g = this.game, best = getBest(this.mode, this.map), nb = best === null || this.t < best;
    if (nb) setBest(this.mode, this.map, this.t);
    this.phase = 'done'; this.doneAt = g.now + 5;
    this.say(fmt(this.t), '#ffe14d', 4.9, nb ? 'NEW BEST!' : 'best ' + fmt(best));
    play('overdrive', null, 1); g.bulletTime(1.2);
  }

  // ---------------------------------------------------------------- UI bits
  point(target) {
    this.arrow.visible = !!target && this.phase !== 'done';
    if (!target) return;
    const cam = this.camera, cp = cam.getWorldPosition(new THREE.Vector3()), q = cam.getWorldQuaternion(new THREE.Quaternion());
    this.arrow.position.copy(cp).add(new THREE.Vector3(0, -0.22, -0.7).applyQuaternion(q));
    this.arrow.lookAt(target);
  }

  say(text, color, secs, sub = '') {
    this.sayBig.h = text.length > 9 ? 0.2 : 0.27; this.sayBig.text = null; this.sayBig.set(text, color); this.saySub.set(sub, UI.yellow);
    this.banner.visible = true; this.bannerUntil = this.game.now + secs;
  }

  drawRadar(now) {
    const g = this.game, player = g.player;
    let roster = this.mode === 'zombies' ? this.horde.list : this.isArena ? (this.arenaRoster || []) : [g.dummy, ...(this.extraDummies || [])];
    roster = roster.filter((f) => f && f !== player && f.mode === 4 && f.active !== false && !f.arenaOut && f.root?.visible && f.pos);
    const showGunGuide = g.settings.guns === 'map' && !g.weapons?.owned?.size && this.gunPickups.some((p) => p.obj.visible);
    if (!roster.length && !showGunGuide) { this.radar.visible = false; return; }
    const nearestGun = showGunGuide ? this.gunPickups.filter((p) => p.obj.visible).sort((a, b) => a.obj.position.distanceToSquared(player.pos) - b.obj.position.distanceToSquared(player.pos))[0] : null;
    let gunAngle = 0, gunDistance = 0;
    if (nearestGun) {
      const dx = nearestGun.obj.position.x - player.pos.x, dz = nearestGun.obj.position.z - player.pos.z;
      gunDistance = Math.hypot(dx, dz);
      const facing = this.camera.getWorldDirection(new THREE.Vector3());
      const yaw = Math.atan2(facing.x, -facing.z);
      gunAngle = Math.atan2(dx, -dz) - yaw;
      while (gunAngle > Math.PI) gunAngle -= Math.PI * 2;
      while (gunAngle < -Math.PI) gunAngle += Math.PI * 2;
    }
    const wasHidden = !this.radar.visible;
    this.radar.visible = true;
    if (!wasHidden && now < this.radarAt && now > this.radarAt - 1) return;
    this.radarAt = now + 0.07;
    const facing = this.camera.getWorldDirection(new THREE.Vector3());
    const yaw = Math.atan2(facing.x, -facing.z);
    const points = roster.map((f) => {
      const dx = f.pos.x - player.pos.x, dz = f.pos.z - player.pos.z;
      let angle = Math.atan2(dx, -dz) - yaw;
      while (angle > Math.PI) angle -= Math.PI * 2;
      while (angle < -Math.PI) angle += Math.PI * 2;
      return { f, angle, dist: Math.hypot(dx, dz), ally: this.mode === 'team' && f.team === player.team };
    }).sort((a, b) => a.dist - b.dist);
    this.rTop.set(nearestGun ? `GUN: ${WEAPONS[nearestGun.id]?.name || nearestGun.id.toUpperCase()} · ${Math.round(gunDistance)}m` : '', '#ffe17a');
    const X = (a) => a / Math.PI * 420 / 1024 * 0.72, Y = (py) => (0.5 - py / 160) * 0.112, stacks = []; let k = 0;
    points.forEach((p, i) => {
      const px = p.angle / Math.PI * 420, stack = stacks.filter((q) => Math.abs(q.x - px) < 18 && q.ally === p.ally).length; stacks.push({ x: px, ally: p.ally });
      const py = 73 - (stack % 3) * 14, r = (i < 2 ? 9 : 6) / 1024 * 0.72; if (k >= 40) return;
      this.dots.setMatrixAt(k, _rm.makeScale(r, r, 1).setPosition(X(p.angle), Y(py), 0)); this.dots.setColorAt(k++, _rc.set(p.ally ? 0x55dcff : 0xff536c));
      if (i < 2) { const t = this.rTag[i]; t.set(p.f.teamName || (p.ally ? 'ALLY' : 'RIVAL'), p.ally ? '#55dcff' : '#ff9aaa'); t.s.position.set(X(p.angle), Y(py - 19), 0); }
    });
    for (let i = points.length; i < 2; i++) this.rTag[i].set('');
    this.dots.count = k; this.dots.instanceMatrix.needsUpdate = this.dots.instanceColor.needsUpdate = true;
    this.gunMark.visible = !!nearestGun; this.gunMark.position.set(X(gunAngle), Y(105), 0);
    const ally = points.find((p) => p.ally), rival = points.find((p) => !p.ally);
    this.rL.set(ally ? 'ALLY ' + (ally.f.teamName || '') + ' · ' + Math.round(ally.dist) + 'm' : roster.length ? 'CYAN = TEAMMATE' : '', '#55dcff');
    this.rR.set(rival ? 'RIVAL ' + (rival.f.teamName || '') + ' · ' + Math.round(rival.dist) + 'm' : roster.length ? 'RED = RIVAL' : '', '#ff8294');
  }

  drawStatus() {
    const g = this.game;
    let txt = '';
    if (this.mode === 'shootout') {
      const pk = g.player.ringOuts - this.playerKO0, ck = g.dummy.ringOuts - this.cpuKO0;
      const chain = g.now < this.style.until ? this.style.chain : 0;
      txt = `SHOOTOUT  ${ck} — ${pk} YOU—CPU · YOU ${Math.ceil(g.player.health ?? 100)} HP · CPU ${Math.ceil(g.dummy.health ?? 100)} HP · STYLE ${this.style.score} ${trajectoryRank(this.style.score)} · CHAIN ${chain} · BEST ${this.styleBest}`;
    } else if (this.mode === 'ladder') { txt = `GUN LADDER  YOU ${Math.min(10, g.dummy.ringOuts - this.cpuKO0 + 1)}/10  ·  CPU ${Math.min(10, g.player.ringOuts - this.playerKO0 + 1)}/10  ·  ${Math.ceil(g.player.health)} HP`;
    } else if (this.mode === 'onebullet') { txt = `ONE BULLET  ${this.game.junk.status()}  ·  ${this.arenaRoster.filter((f) => !f.arenaOut).length} LEFT  ·  YOU ${'●'.repeat(Math.max(0, 3 - (g.player.ringOuts - (this.arenaStocks.get(g.player) ?? 0))))}`;
    } else if (this.mode === 'lava') { txt = `${this.arenaRoster.filter((f) => !f.arenaOut).length} LEFT  ·  LAVA ${Math.max(0, g.player.pos.y - g.extras.level).toFixed(0)} M BELOW YOU  ·  ${Math.ceil(g.player.health)} HP`;
    } else if (this.mode === 'laststand') {
      const lost = g.player.ringOuts - this.playerKO0, remaining = Math.max(0, this.lives - lost);
      txt = `LAST STAND  ${'●'.repeat(remaining)}${'○'.repeat(this.lives - remaining)}   ${fmt(Math.max(0, 60 - this.t))}   YOU ${Math.ceil(g.player.health)} HP`;
    } else if (this.mode === 'combo') {
      const best = getBest('combo', this.map), chain = g.now < this.comboUntil ? this.combo : 0;
      const chainText = chain ? `CHAIN x${chain} · ${(this.comboUntil - g.now).toFixed(1)}s` : 'CHAIN READY';
      txt = `SCORE ${this.score}   ${chainText}   ${fmt(Math.max(0, 60 - this.t))}${best === null ? '' : '   BEST ' + best}`;
    } else if (this.mode === 'zombies') { txt = this.horde.status();
    } else if (this.mode === 'hill') {
      txt = 'HILL CLASH  YOU ' + Math.floor(this.hillScore[0]) + '  ·  CPU ' + Math.floor(this.hillScore[1]) + '   ' + fmt(Math.max(0, 90 - this.t)) + '   YOU ' + Math.ceil(g.player.health) + ' HP';
    } else if (this.isArena) {
      const stocks = (f) => { const lost = Math.max(0, f.ringOuts - (this.arenaStocks.get(f) ?? f.ringOuts)); const left = Math.max(0, this.lives - lost); return '●'.repeat(left) + '○'.repeat(this.lives - left); };
      if (this.mode === 'team') {
        const teamStocks = (team) => {
          const squad = this.arenaRoster.filter((f) => f.team === team);
          const remaining = squad.reduce((sum, f) => sum + Math.max(0, this.lives - Math.max(0, f.ringOuts - (this.arenaStocks.get(f) ?? f.ringOuts))), 0);
          return remaining + '/' + (squad.length * this.lives);
        };
        txt = 'TEAM BRAWL  BLUE ' + teamStocks(0) + '  vs  RED ' + teamStocks(1) + '   YOU ' + Math.ceil(g.player.health) + ' HP   ' + fmt(this.t);
      } else {
        const alive = this.arenaRoster.filter((f) => !f.arenaOut).length;
        txt = (this.map === 'megamix' && this.zoneR ? 'ZONE ' + Math.round(this.zoneR) + 'm · ' : '') + 'BATTLE ROYALE  ' + alive + '/' + this.arenaRoster.length + ' LEFT   YOU ' + stocks(g.player) + ' · ' + Math.ceil(g.player.health) + ' HP   ' + fmt(this.t);
      }
    } else if (this.isBrawl) {
      const pk = g.player.ringOuts - this.playerKO0, ck = g.dummy.ringOuts - this.cpuKO0;
      const L = this.lives, lives = (n) => '●'.repeat(Math.max(0, L - n)) + '○'.repeat(Math.min(L, n));
      txt = `YOU ${Math.ceil(g.player.health)} HP ${lives(pk)}   ${fmt(this.t)}   ${lives(ck)} CPU ${Math.ceil(g.dummy.health)} HP ${g.dummy.char ? g.dummy.char.name : 'CPU'}`;
    } else if (this.mode === 'targets') txt = `TARGETS ${this.targets.filter((t) => t.broken).length}/${this.total}   ${fmt(this.t)}   ${bestText('targets', this.map)}`;
    else if (this.mode === 'rings') txt = `RING ${Math.min(this.ringIdx + 1, this.total)}/${this.total}   ${fmt(this.t)}   ${bestText('rings', this.map)}`;
    else if (this.mode === 'race' && this.course) { const n = this.course.length; txt = `LAP ${Math.min(LAPS, Math.floor(this.gateIdx / n) + 1)}/${LAPS}  CP ${this.gateIdx % n}/${n}  POS ${this.racePlace()}/4  ${fmt(this.t)}  ${bestText('race', this.map)}`; }
    else if (this.mode === 'explore') txt = g.story ? g.story.exploreStatus() : 'EXPLORE';
    else if (this.isSiege) txt = `${fmt(this.t)}   ${this.siege.statusText()}`;
    else if (this.mode === 'boss') { const lost = g.player.ringOuts - this.playerKO0, b = this.boss; txt = `OVERCLOCK ${Math.max(0, Math.ceil(b.health / b.maxHealth * 100))}% · PHASE ${b.phase}   ${'●'.repeat(Math.max(0, 3 - lost))}${'○'.repeat(Math.min(3, lost))}   YOU ${Math.ceil(g.player.health)} HP   ${fmt(this.t)}`; }
    const bar = this.usesHealth && this.mode !== 'free'; this.hpBack.visible = this.hpBar.visible = bar;
    if (bar) { const hp = Math.max(0.001, Math.min(1, g.player.health / Math.max(1, g.player.maxHealth))); this.hpBar.scale.x = 0.476 * hp; this.hpBar.material.color.set(hp > 0.6 ? 0x64f5a1 : hp > 0.3 ? 0xffd45e : 0xff5b68); }
    if (txt === this.lastStatus || (g.now < this.statusAt && g.now > this.statusAt - 1)) return;
    this.lastStatus = txt; this.statusAt = g.now + 0.1; this.statusText.set(txt);
  }
}
