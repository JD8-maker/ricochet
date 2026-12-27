// RICOCHET web prototype: boot + per-frame order (input -> poses -> turn -> homing -> motor -> hands -> world -> render).
import { SwordRack } from './blades.js?v=12270555';
import { Shadows } from './shadows.js?v=12270555';
import { GFX, mayPaint, nextFrame } from './gfx.js?v=12270555';
import * as THREE from '../vendor/three.module.min.js?v=12270555';
import { buildLights, updateWorld, updateBodies, bodies, PLAYER_SPAWN, DUMMY_SPAWN, ENV } from './world.js?v=12270555';
import { Events } from './events.js?v=12270555';
import { Juice } from './juice.js?v=12270555';
import { updateBlocks } from './blocks.js?v=12270555';
import { loadMap, MAPS, mapHooks } from './maps.js?v=12270555';
import { Rings } from './rings.js?v=12270555';
import { Lobby } from './lobby.js?v=12270555';
import { Player } from './player.js?v=12270555';
import { InputFrame, XRInput, DesktopInput } from './input.js?v=12270555';
import { Hand } from './hands.js?v=12270555';
import { Tricks } from './tricks.js?v=12270555';
import { tickCyloop, tickPerfectDodge } from './sonic.js?v=12270555';
import { Frontiers } from './frontiers.js?v=12270555';
import { Commander } from './command.js?v=12270555';
import { Pause } from './pause.js?v=12270555';
import { CHARS } from './characters.js?v=12270555';
import { updateSky } from './sky.js?v=12270555';
import { ArmShot } from './armshot.js?v=12270555';
import { drawLogo } from './logo.js?v=12270555';
import { Music } from './music.js?v=12270555';
import { Modes, GAME_MODES } from './modes.js?v=12270555';
import { Weapons, WEAPONS } from './weapons.js?v=12270555';
import { Gadgets } from './gadgets.js?v=12270555';
import { Screens } from './screens.js?v=12270555';
import { Lanes } from './lanes.js?v=12270555';
import { Venues, Wet, Couch } from './venues.js?v=12270555';
import { Loot } from './loot.js?v=12270555';
import { Skate } from './skate.js?v=12270555';
import { Chaos } from './chaos.js?v=12270555';
import { Party } from './party.js?v=12270555';
import { Extras } from './extras.js?v=12270555';
import { Mall } from './mall.js?v=12270555';
import { Junk } from './junk.js?v=12270555';
import { Perf } from './perf.js?v=12270555';
import { Holsters } from './holsters.js?v=12270555';
import { Shields } from './shields.js?v=12270555';
import { Arsenal } from './arsenal.js?v=12270555';
import { Paint } from './paint.js?v=12270555';
import { Ricochets } from './ricochet.js?v=12270555';
import { Outfits, dressed, ownedBy } from './outfits.js?v=12270555';
import { Overdrive, Homing, Blaster } from './systems.js?v=12270555';
import { SkyDuel } from './skyduel.js?v=12270555';
import { Story } from './story.js?v=12270555';
import * as P from './physics.js?v=12270555';
import { Dummy, MODES, specialGuard } from './dummy.js?v=12270555';
import { Body } from './body.js?v=12270555';
import { initProjectiles, updateProjectiles, active as projectiles } from './projectiles.js?v=12270555';
import { fighters, hitHooks, makeHittable, ringOut, stun } from './combat.js?v=12270555';
import { initFx, updateFx, impact } from './fx.js?v=12270555';
import { initAudio, play } from './sfx.js?v=12270555';
import { GEO, mesh, setColor } from './gfx.js?v=12270555';

const SNAP_DEG = 45;
// COMFORT PRESETS (pause menu): 0 COMFY = heavy vignette, no view-spinning flips, floor ring, 32 m/s cap.
//   1 NORMAL = medium vignette, no flips. 2 FULL SEND = light vignette, real flips, no cap.
export const COMFORT = [
  { name: 'COMFY', desc: 'strong tunnel, no view spins, floor ring, speed cap', vignette: 0.95, realFlips: false, floorRing: true, speedCap: 32 },
  { name: 'NORMAL', desc: 'medium tunnel, no view spins', vignette: 0.6, realFlips: false, floorRing: false, speedCap: 0 },
  { name: 'FULL SEND', desc: 'light tunnel, real flips, no limits', vignette: 0.25, realFlips: true, floorRing: false, speedCap: 0 },
];
const savedComfort = (() => { try { const v = Number(localStorage.getItem('ricochet.comfort')); return v >= 0 && v <= 2 && localStorage.getItem('ricochet.comfort') !== null ? v : 0; } catch (e) { return 0; } })();
const game = { debugVisible: true, settings: { comfort: savedComfort, snapTurn: (() => { try { return localStorage.getItem('ricochet.snap') !== '0'; } catch (e) { return true; } })(), vignette: COMFORT[savedComfort].vignette, realFlips: COMFORT[savedComfort].realFlips, guns: 'map', arenaPlayers: 8 } };
window.RICOCHET = game; // handy for testing in the console

// ------------------------------------------------------------ renderer / scene
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.debug.checkShaderErrors = location.hostname === 'localhost';   // asking "did that compile?" freezes the game until it has
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.03, 650);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
game.scene = scene; game.camera = camera; game.renderer = renderer;

buildLights(scene);
mapHooks.push((m) => game.rings && game.rings.layout(new THREE.Vector3(...m.spawn), new THREE.Vector3(...m.dummy)));
loadMap('park', scene);
initFx(scene);
initProjectiles(scene);

// ------------------------------------------------------------ player
const player = new Player(PLAYER_SPAWN);
game.rings = new Rings(scene, player);
{ const m0 = MAPS.find((m) => m.id === 'park') || MAPS[0]; game.rings.layout(new THREE.Vector3(...m0.spawn), new THREE.Vector3(...m0.dummy)); }
scene.add(player.root);
player.rig.add(camera);
player.headObj = camera;
player.weight = 1;
game.player = player;

const frame = new InputFrame(); game.frame = frame;
const xrInput = new XRInput(renderer, player.rig);
const deskInput = new DesktopInput(renderer.domElement);
game.deskInput = deskInput;
game.input = { pulse: (side, a, ms) => (renderer.xr.isPresenting ? xrInput.pulse(side, a, ms) : null) };

const left = new Hand(game, true), right = new Hand(game, false);
player.rig.add(left.obj); player.rig.add(right.obj);
game.hands = { left, right };
player.onMantle = () => { for (const h of [left, right]) { h.climbCol = null; if (h.anchored) { h.heldBody = null; h.anchored = false; } } };
const overdrive = new Overdrive(); game.overdrive = overdrive;
const homing = new Homing(scene); game.homing = homing;
const blaster = new Blaster(game, right);
const body = new Body(scene, game);
const dummy = new Dummy(scene, DUMMY_SPAWN, player); game.dummy = dummy;

makeHittable(player);
const FALL_HP = 35;   // health modes: falling off costs health, not a stock
player.onRespawn = () => {
  const healthKO = player.healthKO;
  if (!healthKO && !game.inLobby && game.modes && game.modes.usesHealth) {
    player.health = Math.max(0, player.health - FALL_HP); player.rings = 0;
    impact(camera.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, -2)), 0xffa53a, 'FELL! -' + FALL_HP + ' HP', 1.1);
    play('ringloss', null, 0.8);
    return;
  }
  ringOut(player);
  impact(camera.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, -2)), healthKO ? 0xff536c : 0x33ffff, healthKO ? 'K.O.!' : 'RING OUT!', 1.2);
  play('ringout', null, 0.8);
};
const SOUND = { slam: null, grind: 'grab', railjump: 'jump', railend: 'whoosh', boostpad: 'whoosh', gate: 'catch', hop: 'jump', lava: 'pop', stompstart: 'whoosh', hover: 'whoosh', boost: 'whoosh', airjump: 'jump', glide: 'whoosh', climb: 'grab', jump: 'jump', walljump: 'jump', trampoline: 'boing', surf: 'boing', dash: 'whoosh', slide: 'whoosh', tornado: 'whoosh', fling: 'whoosh', wallrun: 'whoosh', homing: 'homing', surfstrike: 'homing', hominghit: 'punch', surge: 'whoosh', loopstart: 'whoosh', loopexit: 'whoosh', loopjump: 'jump', dashring: 'boing', mantle: 'jump' };
const tricks = new Tricks(game); game.tricks = tricks;
const commander = new Commander(game, scene); game.commander = commander;
const weapons = new Weapons(game, scene, right); game.weapons = weapons;
// dual wield (menu option): the left hand gets its own copy of whatever gun the right hand has out
const leftWeapons = new Weapons(game, scene, left); leftWeapons.follow = weapons; game.leftWeapons = leftWeapons;
const leftBlaster = new Blaster(game, left);
game.weaponTable = WEAPONS;
const swords = new SwordRack(game, (B) => {   // swords work like guns: find them, keep them, swap them
  play(B.reach ? 'clang' : 'grab', left.worldPos(new THREE.Vector3()), 0.5); left.pulse(0.5, 50);
  impact(left.worldPos(new THREE.Vector3()).add(new THREE.Vector3(0, 0.25, 0)), B.color || 0xffffff, B.name, 0.45);
}); game.swords = swords;
const music = new Music(); game.music = music;
// BULLET TIME: the world (bullets, props, enemies, platforms) runs at 35% for a moment. You don't.
let slowUntil = 0, stopUntil = 0;
game.bulletTime = (secs) => { slowUntil = Math.max(slowUntil, game.now + secs); };
const frontiers = new Frontiers(game, scene); game.frontiers = frontiers;
player.guard = (h) => specialGuard(player.char.special, h, camera.getWorldDirection(new THREE.Vector3()), player.now - (player.t.lastDashAt ?? -99) < 0.4);
frontiers.installParry(player);
const duel = new SkyDuel(game); game.duel = duel; player.startDuel = (f) => duel.start(f, game.now || 0);
player.homingCooldown = (t, now) => frontiers.homingCooldown(player, t, now);
// HIT-STOP: on a heavy hit the world freezes for a few frames (you and your head never do)
game.hitStop = (secs) => { stopUntil = Math.max(stopUntil, game.now + Math.min(0.14, secs)); };
const juice = new Juice(game, scene); game.juice = juice;
game.onSettings = () => music.setEnabled(game.settings.music !== false);
const armShots = { left: new ArmShot(game, scene, left), right: new ArmShot(game, scene, right) }; game.armShots = armShots;
// always-on boost gauge strapped to the back of the left glove
const boostBack = mesh(GEO.box, 0x222233, { parent: left.obj, outline: false }); boostBack.scale.set(0.012, 0.012, 0.16); boostBack.position.set(0, 0.055, 0.02);
const boostFill = mesh(GEO.box, 0x33e6ff, { parent: left.obj, emissive: 0.9, outline: false }); boostFill.position.set(0, 0.062, 0.02);
let boostColor = -1;
function updateBoostGauge(now) {
  const k = Math.max(0.001, player.boost / 100);
  boostFill.scale.set(0.014, 0.014, 0.16 * k); boostFill.position.z = 0.02 + 0.08 * (1 - k);
  const c = player.boosting ? (Math.sin(now * 40) > 0 ? 0xffffff : 0x33e6ff) : player.boost < 15 ? 0xff4d4d : 0x33e6ff;
  if (c !== boostColor) { setColor(boostFill, c, 0.9); boostColor = c; }
}
/** Put the current outfit on without touching anything else about the match. */
game.redress = () => { const c = dressed(CHARS.find((q) => q.id === player.char.id)); player.char = c; body.setCharacter(c); for (const k in armShots) armShots[k].setColors(c.colors.glove, c.colors.body); if (game.lobby) game.lobby.restyle(c.id); };
function pickCharacter(c) {
  c = dressed(c);
  player.setCharacter(c); body.setCharacter(c);
  for (const k in armShots) armShots[k].setColors(c.colors.glove, c.colors.body);
  overdrive.gainMul = c.special === 'allround' ? 1.3 : 1;
  impact(camera.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.3, -1.5).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()))), c.colors.body, c.name + '!', 1.1);
  play('overdrive', null, 0.5);
  try { localStorage.setItem('ricochet.char', c.id); } catch (e) {}
}
game.pickCharacter = pickCharacter;
{ let saved = null; try { saved = localStorage.getItem('ricochet.char'); } catch (e) {}
  const c = dressed(CHARS.find((x) => x.id === saved) || CHARS[0]);
  player.setCharacter(c); body.setCharacter(c); overdrive.gainMul = c.special === 'allround' ? 1.3 : 1;
  for (const k in armShots) armShots[k].setColors(c.colors.glove, c.colors.body); }

// ------------------------------------------------------------ selection screen + matches
game.inLobby = true;
const lobby = new Lobby(game, scene); game.lobby = lobby;
const screens = new Screens(game, camera); game.screens = screens;
const modes = new Modes(game, scene, camera); game.modes = modes;
const gadgets = new Gadgets(game, scene); game.gadgets = gadgets;
const lanes = new Lanes(game, scene); game.lanes = lanes; const venues = new Venues(game); game.venues = venues; const wet = new Wet(game); game.wet = wet; const couch = new Couch(game); game.couch = couch; const loot = new Loot(game); game.loot = loot; const skate = new Skate(game); game.skate = skate; const paint = new Paint(game); game.paint = paint; const arsenal = new Arsenal(game, scene); game.arsenal = arsenal; const shields = new Shields(game); game.shields = shields; const holsters = new Holsters(game, scene); game.holsters = holsters; game.body = body; const chaos = new Chaos(game); game.chaos = chaos; const party = new Party(game); game.party = party; const extras = new Extras(game); game.extras = extras; const mall = new Mall(game); game.mall = mall; const junk = new Junk(game); game.junk = junk; const perf = new Perf(game); game.perf = perf; game.bodies = bodies; try { game.settings.wheel = localStorage.getItem('ricochet.wheel') !== '0'; } catch (e) {} player.isPlayer = true; player.onBed = () => venues.bounced(game.now);
const ricochets = new Ricochets(game); game.ricochets = ricochets; const outfits = new Outfits(game); game.outfits = outfits;
const events = new Events(game, modes); game.events = events;
const story = new Story(game, scene, camera); game.story = story;
hitHooks.push((f, h) => { if (h.source === player && h.melee) story.onEvent('landed'); });
function teleport(p) { player.pos.copy(p); player.vel.set(0, 0, 0); player.state = 'air'; player.rig.position.set(0, 0, 0); player.rig.rotation.set(0, 0, 0); }
function clearProjectiles() { for (const p of [...projectiles]) p.despawn(); if (game.frontiers) game.frontiers.clear(); if (game.duel) game.duel.clear(); if (game.weapons) game.weapons.clearGadgets(); }
function enterLobby() {
  modes.stop(); events.reset(); music.play('menu'); screens.clear();
  game.inLobby = true; player.spawn.copy(lobby.spawn); teleport(lobby.spawn); clearProjectiles();
  lobby.charId = player.char.id; lobby.refresh();
}
let loadedMap = 'park';
game.startMatch = (mapId) => {
  const gm = GAME_MODES.find((m) => m.id === (game.settings.mode || 'shootout'));
  if (gm && gm.map) mapId = gm.map;   // SPIRE SIEGE always plays on TOPPLE TOWERS
  events.reset();
  if (mapId !== loadedMap) { loadMap(mapId, scene); loadedMap = mapId; }
  screens.worldTvs = mapId !== 'park';
  const map = MAPS.find((m) => m.id === mapId);
  player.spawn.set(...map.spawn); dummy.spawn.set(...map.dummy);
  dummy.root.position.copy(dummy.spawn); dummy.vel.set(0, 0, 0); dummy.damage = 0;
  clearProjectiles(); screens.clear(); lanes.reset(); venues.reset(); wet.reset(); couch.reset(); loot.reset(); skate.reset(); paint.reset(); shields.reset(); arsenal.reset(); chaos.reset(); party.reset(); extras.reset(); junk.reset(); mall.reset(); outfits.reset(); player.gotUp = null; teleport(player.spawn); player.damage = 0; player.health = player.maxHealth || 100; player.rings = 0;
  game.inLobby = false;
  const selectedGunMode = ['map', 'all', 'off'].includes(game.settings.guns) ? game.settings.guns : 'map';
  game.settings.guns = selectedGunMode;
  const gunMode = ['sword', 'onebullet'].includes(game.settings.mode) ? 'off' : ['explore', 'tutorial'].includes(game.settings.mode) ? 'all' : selectedGunMode;
  weapons.setLoadout(gunMode, game.now || 0);
  if (map.starter && gunMode === 'map') for (const id of [map.starter].flat()) weapons.grant(id, game.now || 0);   // laser tag hands you a gun at the door
  leftWeapons.setLoadout(gunMode, game.now || 0); swords.reset(gunMode === 'all'); holsters.reset();
  modes.start(game.settings.mode || 'shootout', mapId); chaos.start(); music.play(mapId);
  story.onMatch(game.settings.mode || 'shootout', mapId); cakeT = (game.now || 0) + 8;
  if (modes.isSiege) teleport(player.spawn);  // siege moved your spawn into your tower
  impact(camera.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.3, -2).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()))), 0x4dff66, map.name, 1.3);
  perf.warm(renderer); perf.again = 4;
};
game.enterLobby = enterLobby;
const pause = new Pause(game, scene); game.pause = pause;
game.pauseGame = () => { if (!game.inLobby && !pause.open) pause.show(camera); };
// leaving mouse-lock (Esc) or the tab / headset menu covering the game = pause
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !renderer.xr.isPresenting) game.pauseGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) game.pauseGame(); });
enterLobby();
if (renderer.compileAsync) renderer.compileAsync(scene, camera).catch(() => {});   // get the shaders ready while you read the menu
function lobbyRays(vr) {
  if (!vr) {
    const o = camera.getWorldPosition(new THREE.Vector3()), d = camera.getWorldDirection(new THREE.Vector3());
    return [{ origin: o, dir: d, pressed: frame.right.trigger.pressed || frame.left.trigger.pressed, showLaser: false }];
  }
  return [left, right].map((h) => ({ origin: h.worldPos(new THREE.Vector3()), dir: h.forward(new THREE.Vector3()), pressed: h.in.trigger.pressed,
    touchPos: h.worldPos(new THREE.Vector3()), gripPressed: h.in.grip.pressed, hand: h, showLaser: true }));
}

// ------------------------------------------------------------ character specials that touch the world
let zipHitT = 0, cakeT = 0, cake = null;
// BEAN: a cupcake lands nearby every 18 s. Eat it: +25 HP and a full boost bar
function cupcakes(dt, now) {
  if (cake && (game.inLobby || player.char.special !== 'bean' || now > cake.until)) { scene.remove(cake.g); cake = null; }
  if (game.inLobby || player.char.special !== 'bean') return;
  if (!cake) {
    if (now < cakeT) return;
    cakeT = now + 18;
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * 6.283, r = 7 + Math.random() * 7, at = player.pos.clone().add(new THREE.Vector3(Math.cos(a) * r, 3, Math.sin(a) * r));
      const hit = P.raycast(at, new THREE.Vector3(0, -1, 0), 12, (c) => !c.tags.projectile && !c.tags.body && !c.tags.lava, 0.2); if (!hit) continue;
      const g = new THREE.Group(), add = (geo, c, sx, sy, sz, y, rx = 0) => { const m = mesh(geo, c, { parent: g, emissive: 0.25 }); m.scale.set(sx, sy, sz); m.position.y = y; m.rotation.x = rx; };
      add(GEO.cone, 0x43b6cf, 0.62, 0.7, 0.62, 0.25, Math.PI); add(GEO.sphere, 0xff7aa8, 0.72, 0.4, 0.72, 0.55); add(GEO.sphere, 0xffa8c8, 0.52, 0.34, 0.52, 0.76); add(GEO.sphere, 0xd32f3c, 0.18, 0.18, 0.18, 0.98);
      g.position.copy(hit.point).setY(hit.point.y + 0.35); scene.add(g); cake = { g, until: now + 15 };
      impact(g.position.clone().setY(g.position.y + 1.4), 0xff7aa8, 'CUPCAKE!', 1); play('ring', g.position, 0.7); return;
    }
    return;
  }
  cake.g.rotation.y += dt * 2;
  if (cake.g.position.distanceTo(player.pos) < 1.8) {
    player.health = Math.min(player.maxHealth || 100, player.health + 25); player.boost = 100;
    impact(cake.g.position, 0xff7aa8, 'NOM! +25', 1.4); play('overdrive', null, 0.6); scene.remove(cake.g); cake = null; cakeT = now + 18;
  }
}
function specials(now) {
  if (commander.menu) return;
  const sp = player.char.special;
  if (sp === 'afterimage' && player.boosting) {
    const c = player.center(new THREE.Vector3());
    for (const b of bodies) if (!b.anchor && !b.heldBy && b.pos.distanceTo(c) < 1.4) b.vel.copy(player.vel).multiplyScalar(1.2).setY(6);
    if (now > zipHitT && dummy.feet().distanceTo(player.pos) < 1.6) {
      zipHitT = now + 0.6; dummy.hit({ melee: true, damage: 6, base: 8, growth: 8, dir: player.vel.clone().normalize(), point: c, source: player });
    }
  }
}
function stompWave() {
  const c = player.pos.clone(), big = player.char.special === 'stomp', R = big ? 5.5 : 4;   // BRICK and MARCUS hit the floor harder than you do
  for (const f of fighters) {
    if (f === player) continue;
    const d = f.feet().distanceTo(c); if (d > R) continue;
    const dir = f.feet().clone().sub(c).setY(0); if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1); dir.normalize().setY(0.8);
    if (f.team === player.team) continue;
    f.hit({ melee: true, damage: (big ? 10 : 7) * (1 - d / (R + 0.5)), base: 0, growth: 0, knockbackScale: 0, dir, point: c.clone().setY(c.y + 0.5), source: player });
    stun(f, big ? 1.3 : 0.8, game.now);   // ground pound stuns everyone around you instead of scattering them
  }
  for (const b of bodies) if (!b.anchor && !b.heldBy && b.pos.distanceTo(c) < R + 0.5) b.vel.add(b.pos.clone().sub(c).normalize().multiplyScalar(9).setY(8));
  impact(c.clone().setY(c.y + 0.3), 0xffd16b, 'POUND!', big ? 1.4 : 1); play('ringout', c, 0.9);
}
function slideKick() {
  const speed = player.vel.length();
  const forward = player.vel.clone().setY(0);
  if (forward.lengthSq() < 1) return;
  forward.normalize();
  const center = player.center(new THREE.Vector3());
  let hit = false;
  for (const f of fighters) {
    if (f === player || f.team === player.team || f.dead || f.active === false || f.arenaOut) continue;
    const point = f.feet().clone().setY(f.feet().y + (f.height || 1.6) * 0.5);
    const to = point.clone().sub(center), flat = new THREE.Vector3(to.x, 0, to.z), dist = flat.length();
    if (dist > 2.5 || Math.abs(to.y) > 2 || (dist > 0.01 && flat.normalize().dot(forward) < 0.2)) continue;
    f.hit({ melee: true, damage: 7 + Math.min(5, speed * 0.22), base: 7, growth: 8,
      dir: forward.clone().setY(0.32).normalize(), point, source: player });
    hit = true;
  }
  if (hit) { impact(center, 0xffc66b, 'SLIDE KICK!', 0.9); play('punch', center, 0.9); }
}
function tornadoWave() {
  const center = player.center(new THREE.Vector3());
  for (const f of fighters) {
    if (f === player || f.team === player.team || f.dead || f.active === false || f.arenaOut) continue;
    const point = f.feet().clone().setY(f.feet().y + (f.height || 1.6) * 0.5);
    const away = point.clone().sub(center), dist = away.length();
    if (dist > 3.4) continue;
    if (dist < 0.01) away.set(0, 1, 0); else away.divideScalar(dist);
    away.y = Math.max(0.45, away.y + 0.75); away.normalize();
    f.hit({ melee: true, damage: 11 * (1 - dist / 5), base: 8, growth: 9, dir: away, point, source: player });
  }
  for (const p of projectiles) {
    if (p.state !== 'flying' || p.team === player.team || p.rider || p.tagHand || p.vortex || p.mine || p.orbit) continue;
    if (p.pos.distanceTo(center) > 3.2) continue;
    let target = null, best = Infinity;
    for (const f of fighters) {
      if (f === player || f.team === player.team || f.dead || f.active === false || f.arenaOut) continue;
      const d = f.feet().distanceToSquared(p.pos);
      if (d < best) { best = d; target = f; }
    }
    const toward = target ? target.feet().clone().setY(target.feet().y + (target.height || 1.6) * 0.5).sub(p.pos) : p.pos.clone().sub(center);
    if (toward.lengthSq() < 0.01) toward.set(0, 0.7, 1);
    const speed = Math.max(24, p.vel.length());
    p.redirect(toward.normalize().multiplyScalar(speed), player.team, player, game.now);
  }
  for (const b of bodies) if (!b.anchor && !b.heldBy && b.pos.distanceTo(center) < 3.4) {
    b.vel.add(b.pos.clone().sub(center).normalize().multiplyScalar(8).setY(6));
  }
  impact(center, 0x62efff, 'TORNADO!', 1.35);
  left.pulse && left.pulse(0.9, 130); right.pulse && right.pulse(0.9, 130);
}
const tornadoFx = new THREE.Group();
const tornadoMats = [];
for (let i = 0; i < 3; i++) {
  const mat = new THREE.MeshBasicMaterial({ color: [0x63efff, 0x81a8ff, 0xffffff][i], transparent: true, opacity: 0.58, depthWrite: false, toneMapped: false });
  tornadoMats.push(mat);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72 + i * 0.11, 0.045, 5, 28), mat);
  ring.rotation.x = Math.PI * (0.32 + i * 0.12); ring.position.y = (i - 1) * 0.42; ring.scale.z = 0.78;
  tornadoFx.add(ring);
}
scene.add(tornadoFx); tornadoFx.visible = false;
const MOMENTUM_WORDS = { surfstrike: ['SURF STRIKE!', 0x4dffd2], gate: ['SPEED GATE!', 0x3ff2ff], railjump: ['RAIL LAUNCH!', 0xffe14d], boostpad: [null, 0x3ff2ff], surge: ['TIDE SURGE!', 0x48f0d4], loopstart: ['LOOP IT!', 0x48f0d4], loopexit: ['LOOP COMPLETE!', 0xffd84d], loopjump: ['LOOP LAUNCH!', 0xff4fa3], dashring: ['DASH RING!', 0xffd21f], mantle: ['VAULT!', 0xffffff] };
player.onEvent = (e) => {
  juice.onPlayerEvent(e); if (game.story) game.story.onEvent(e);
  if (MOMENTUM_WORDS[e]) { const [w, c] = MOMENTUM_WORDS[e]; impact(player.center(new THREE.Vector3()).add(player.vel.clone().setLength(2)), c, w, 0.9); }
  if (e === 'dash') player.t.lastDashAt = player.now;
  if (e === 'hop' && player.hopChain >= 3) impact(player.pos.clone(), 0xffe14d, `HOP x${player.hopChain}`, 0.7);
  if (e === 'grind') { left.pulse && left.pulse(0.4, 60); right.pulse && right.pulse(0.4, 60); }
  if (e === 'slide') slideKick(); if (e === 'tornado') { tornadoWave(); frontiers.spawnCyclone(player.pos.clone(), player.now); }
  overdrive.register(e); tricks.onPlayerEvent(e); if (game.skate) game.skate.event(e); if (game.shields) game.shields.event(e);
  if (e === 'flip') startFlip(); if (e === 'stomp') stompWave();
  if (e === 'lava') impact(player.pos.clone(), 0xff7a1a, 'TOASTY!', 1.2);
  if (SOUND[e]) play(SOUND[e], player.pos, e === 'wallrun' ? 0.5 : 0.8);
};
overdrive.onChange = (on) => {
  player.statMul = on ? 1.15 : 1; player.bonusDashes = on ? 1 : 0;
  if (on) { impact(camera.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.3, -1.5).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()))), 0xff661a, 'OVERDRIVE!', 1.2); play('overdrive', null); }
};

// ------------------------------------------------------------ momentum extras
// RAM: hit anyone at 17+ m/s and you plough through them. Damage + knockback scale with your speed.
const ramReady = new Map();
function ram(now) {
  if (game.inLobby || commander.menu) return;
  const spd = player.vel.length(); if (spd < 17) return;
  const c = player.center(new THREE.Vector3());
  for (const f of fighters) {
    if (f === player || f.team === player.team) continue;
    const fc = f.feet().clone().setY(f.feet().y + (f.height || 1.6) * 0.5);
    if (fc.distanceTo(c) > 1.1 + (f.radius || 0.4)) continue;
    if ((ramReady.get(f) || 0) > now) continue;
    ramReady.set(f, now + 0.6);
    f.hit({ melee: true, damage: spd * 0.45, base: spd * 0.55, growth: 8, dir: player.vel.clone().normalize(), point: fc, source: player });
    player.vel.multiplyScalar(0.85);
    impact(fc, 0xff3fa4, spd > 30 ? 'TRAIN WRECK!' : 'RAMMED!', 1.3);
    overdrive.register('hit');
  }
}
let sparkT = 0;
function grindFx(dt, now) {
  if (player.state !== 'grind') return;
  sparkT -= dt;
  if (sparkT <= 0) { sparkT = 0.11; impact(player.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.05, (Math.random() - 0.5) * 0.3)), player.railBoosting ? 0x3ff2ff : 0xffb03a, null, 0.22); }
  if (vrOn()) { left.pulse && left.pulse(0.08 + Math.min(0.3, player.grindSpeed / 150), 20); }
}
const vrOn = () => renderer.xr.isPresenting;

// ------------------------------------------------------------ comfort vignette (shell around the head)
const vignetteMat = new THREE.ShaderMaterial({
  uniforms: { intensity: { value: 0 } },
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform float intensity; varying vec3 vDir;
    void main(){ float d = dot(normalize(vDir), vec3(0.,0.,-1.)); float inner = mix(0.2, 0.85, intensity);
      float a = clamp((inner - d) / 0.25, 0., 1.) * clamp(intensity * 3., 0., 1.); gl_FragColor = vec4(0.02,0.02,0.05,a); }`,
  transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
});
const vignette = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), vignetteMat);
vignette.renderOrder = 999; vignette.frustumCulled = false; camera.add(vignette);
let vigI = 0; const lastVel = new THREE.Vector3();
// COMFY floor ring: a fixed hoop at your feet that never spins or rolls = a stable reference for your inner ear
const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.47, 40),
  new THREE.MeshBasicMaterial({ color: 0x66e0ff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false, toneMapped: false }));
floorRing.rotation.x = -Math.PI / 2; floorRing.position.y = 0.03; floorRing.renderOrder = 5; floorRing.visible = false;
// GRAPHICS: auto = pretty, but drops to fast by itself if a headset can't hold 60 for a few seconds
let shadows = null, gfxT = 0, gfxN = 0, gfxBad = 0;
game.applyGfx = (v) => { game.settings.gfx = v; GFX.hi.value = v === 'fast' ? 0 : v === 'auto' && renderer.xr.isPresenting ? 0.6 : 1; gfxBad = gfxN = 0; try { localStorage.setItem('ricochet.gfx', v); } catch (e) {} };
game.applyGfx((() => { try { const v = localStorage.getItem('ricochet.gfx'); return ['auto', 'pretty', 'fast'].includes(v) ? v : 'auto'; } catch (e) { return 'auto'; } })());
function tuneGfx(vr) {
  const t = performance.now();
  if (!vr || game.inLobby || game.settings.gfx !== 'auto' || !GFX.hi.value) { gfxN = 0; return; }
  if (!gfxN++) { gfxT = t; return; }
  if (t - gfxT < 1000) return;
  gfxBad = (gfxN - 1) * 1000 / (t - gfxT) < 64 ? gfxBad + 1 : 0; gfxN = 0;
  if (gfxBad >= 3) { GFX.hi.value = 0; try { localStorage.setItem('ricochet.slow', '1'); } catch (e) {} }   // next time the headset starts at a lower resolution too
}
game.applyComfort = (lvl) => {
  const c = COMFORT[lvl] || COMFORT[0], st = game.settings;
  st.comfort = COMFORT.indexOf(c); st.vignette = c.vignette; st.realFlips = c.realFlips;
  try { localStorage.setItem('ricochet.comfort', String(st.comfort)); } catch (e) {}
  const v = document.getElementById('vig'); if (v) v.value = c.vignette;
  const f = document.getElementById('flips'); if (f) f.checked = c.realFlips;
};

// ------------------------------------------------------------ wrist HUD
const hudCanvas = document.createElement('canvas'); hudCanvas.width = 384; hudCanvas.height = 255;
const hudCtx = hudCanvas.getContext('2d'); hudCtx.scale(0.75, 0.75);
const hudTex = new THREE.CanvasTexture(hudCanvas); hudTex.colorSpace = THREE.SRGBColorSpace; hudTex.generateMipmaps = false; hudTex.minFilter = THREE.LinearFilter;
const hud = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.133), new THREE.MeshBasicMaterial({ map: hudTex, transparent: true }));
scene.add(hud);
let hudNext = 0, fpsFrames = 0, fpsTime = 0, fps = 0, worst = 0;
function drawHud(now) {
  const c = hudCtx, pl = player, v = pl.vel;
  c.clearRect(0, 0, 512, 340);
  c.fillStyle = 'rgba(10,8,25,0.78)'; c.beginPath(); c.roundRect(0, 0, 512, 340, 24); c.fill();
  c.font = 'bold 26px monospace'; c.fillStyle = '#fff';
  const lines = [
    `FPS ${fps.toFixed(0)}  worst ${(worst * 1000).toFixed(1)}ms`,
    `${pl.state.toUpperCase()}${pl.surfing ? ' (SURF)' : ''}${pl.inHitstun ? ' HITSTUN' : ''}`,
    `SPD ${v.length().toFixed(1)}  H ${Math.hypot(v.x, v.z).toFixed(1)}  V ${v.y.toFixed(1)}`,
    `${pl.char.name}  JUMPS ${pl.airJumps + (pl.grounded ? 1 : 0)}/${pl.char.jumps}  DASH ${pl.airDashes}`,
    `L:${left.label()}  R:${right.label()}`,
    `HP ${Math.ceil(pl.health)}/${pl.maxHealth}  KO ${pl.ringOuts}  ${pl.hopChain > 1 ? 'HOP x' + pl.hopChain : ''}${pl.state === 'grind' ? ' GRIND ' + pl.grindSpeed.toFixed(0) : ''}`,
    events.active ? `EVENT: ${events.label(now)}` : `PROJ ${projectiles.length}`,
    `GUN ${weapons.current ? (weapons.slot + 1) + ':' + weapons.current.toUpperCase() : 'NONE'}  ${modes.mode === 'free' ? 'DUMMY ' + MODES[dummy.mode] : modes.name}`,
  ];
  lines.forEach((l, i) => c.fillText(l, 18, 34 + i * 29.5));
  // overdrive bar
  c.fillStyle = '#333'; c.fillRect(18, 262, 476, 22);
  c.fillStyle = overdrive.active ? '#ff661a' : '#4dff66'; c.fillRect(18, 262, 4.76 * overdrive.meter, 22);
  c.fillStyle = '#fff'; c.font = 'bold 20px monospace'; c.fillText(`OVERDRIVE  chain x${overdrive.chain}`, 26, 280);
  c.fillStyle = '#333'; c.fillRect(18, 300, 476, 22);
  c.fillStyle = pl.boosting ? '#ffffff' : pl.boost < 15 ? '#ff4d4d' : '#33e6ff'; c.fillRect(18, 300, 4.76 * pl.boost, 22);
  c.fillStyle = '#000'; c.fillText(`BOOST ${Math.round(pl.boost)}%`, 26, 318);
  hudTex.needsUpdate = true;
}

// ------------------------------------------------------------ debug lines
const MAXSEG = 64;
const dbgPos = new Float32Array(MAXSEG * 6), dbgCol = new Float32Array(MAXSEG * 6);
const dbgGeo = new THREE.BufferGeometry();
dbgGeo.setAttribute('position', new THREE.BufferAttribute(dbgPos, 3));
dbgGeo.setAttribute('color', new THREE.BufferAttribute(dbgCol, 3));
const dbgLines = new THREE.LineSegments(dbgGeo, new THREE.LineBasicMaterial({ vertexColors: true }));
dbgLines.frustumCulled = false; scene.add(dbgLines);
let dbgN = 0; const _col = new THREE.Color();
game.debugLine = (a, b, color) => {
  if (dbgN >= MAXSEG) return;
  _col.set(color);
  dbgPos.set([a.x, a.y, a.z, b.x, b.y, b.z], dbgN * 6);
  dbgCol.set([_col.r, _col.g, _col.b, _col.r, _col.g, _col.b], dbgN * 6);
  dbgN++;
};

// ------------------------------------------------------------ turning (rotates play space around your head)
let snapArmed = true;
// Real flip: spin the play space 360 degrees backwards around your head over ~0.5 s (toggle on the start screen).
let flipT = -1, flipYaw = 0;
const FLIP_TIME = 0.5;
function startFlip() { if (!game.settings.realFlips || flipT >= 0) return; flipT = 0; flipYaw = player.rig.rotation.y; }
function updateFlip(dt) {
  if (flipT < 0) return;
  const prev = flipT; flipT = Math.min(FLIP_TIME, flipT + dt);
  const ease = (t) => { const x = t / FLIP_TIME; return x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x); };
  const dA = (ease(flipT) - ease(prev)) * Math.PI * 2;
  const axis = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), flipYaw);
  const head = camera.getWorldPosition(new THREE.Vector3()).sub(player.pos);
  const rel = player.rig.position.clone().sub(head).applyAxisAngle(axis, dA);
  player.rig.position.copy(head).add(rel);
  player.rig.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, dA));
  if (flipT >= FLIP_TIME) { player.rig.rotation.set(0, flipYaw, 0); player.rig.position.y = 0; flipT = -1; }
}
// Safety net for the "camera stuck in the floor" glitch: outside a flip the play space must sit at floor height.
function settleRig(dt) {
  if (flipT >= 0) return;
  const r = player.rig;
  if (Math.abs(r.rotation.x) > 1e-3 || Math.abs(r.rotation.z) > 1e-3) r.rotation.set(0, r.rotation.y, 0);
  if (Math.abs(r.position.y) > 1e-3) r.position.y *= Math.max(0, 1 - dt * 12);
}

function applyTurn(degrees) {
  if (Math.abs(degrees) < 1e-4) return;
  const head = camera.getWorldPosition(new THREE.Vector3()).sub(player.pos);
  const a = THREE.MathUtils.degToRad(degrees);
  const rel = player.rig.position.clone().sub(head).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
  player.rig.position.copy(head).add(rel);
  player.rig.rotation.y += a;
}

// ------------------------------------------------------------ loop
function leftReaching(vr) {
  if (!vr) return deskInput.mouse.r;   // desktop: right mouse = left hand reaching out
  const hp = left.worldPos(new THREE.Vector3()), head = camera.getWorldPosition(new THREE.Vector3());
  return hp.sub(head).dot(camera.getWorldDirection(new THREE.Vector3())) > 0.38;
}
// paused: hands + panel still work, nothing else moves
function pausedFrame(vr, now, dt) {
  commander.panel.visible = false; commander.tether.visible = false;   // bullet menu waits underneath
  if (!pause.open) pause.show(camera);
  else if (frame.menu.pressed && performance.now() - pause.openedAt > 300) { pause.hide(); return finishPaused(); }
  settleRig(dt); player.rig.updateMatrixWorld(true);
  const pick = pause.tick(frame, [left, right], vr);
  if (pick === 'resume') pause.hide();
  else if (pick === 'restart') { pause.hide(); game.startMatch(loadedMap); }
  else if (pick === 'quit') { pause.hide(); enterLobby(); }
  finishPaused();
}
function finishPaused() {
  body.update(0);
  updateSky(camera, 0, game.now);
  renderer.render(scene, camera);
}
const clock = new THREE.Clock();
let elapsed = 0, wasOverdrive = false;
function loop() {
  nextFrame();
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!pause.open) elapsed += dt;
  const now = elapsed;
  fpsFrames++; fpsTime += dt; worst = Math.max(worst, dt);
  if (fpsTime >= 0.5) { fps = fpsFrames / fpsTime; fpsFrames = 0; fpsTime = 0; }

  const vr = renderer.xr.isPresenting;
  game.vr = vr; game.now = now;
  if (vr) xrInput.poll(frame, camera, dt);
  else {
    deskInput.poll(frame, dt);
    camera.position.copy(frame.headPos); camera.quaternion.copy(frame.headQuat);
  }
  left.obj.position.copy(frame.left.pos); left.obj.quaternion.copy(frame.left.quat);
  right.obj.position.copy(frame.right.pos); right.obj.quaternion.copy(frame.right.quat);
  player.rig.updateMatrixWorld(true);

  if (pause.open || (frame.menu.pressed && !game.inLobby)) { pausedFrame(vr, now, dt); return; }

  // turning
  let deg = frame.turnDegrees, turnRate = 0;
  if (vr) {
    if (game.settings.snapTurn) {
      if (snapArmed && Math.abs(frame.turnAxis) > 0.7) { deg -= Math.sign(frame.turnAxis) * SNAP_DEG; snapArmed = false; }
      if (Math.abs(frame.turnAxis) < 0.3) snapArmed = true;
    } else { deg -= frame.turnAxis * 140 * dt; turnRate = Math.abs(frame.turnAxis * 140); }
  }
  if (flipT < 0) applyTurn(deg);
  player.rig.updateMatrixWorld(true);

  // B while reaching your LEFT hand out = grab the bullet you're looking at into the menu (instead of homing)
  if (modes.mode === 'shootout' && !commander.menu && frame.homing.pressed) weapons.cycle(1, now);
  const homingPress = frame.homing.pressed && modes.mode !== 'shootout' && !commander.menu;
  if (!player.arenaOut) { homing.tick(camera, player, homingPress, now); if (!commander.menu) tricks.gestures(frame, dt, vr); }
  if (!game.inLobby && !commander.menu) {
    const rack = shields.hand ? shields : swords; if (frame.swordNext.pressed) rack.cycle(1); if (frame.swordPrev.pressed) rack.cycle(-1);
    holsters.tick(frame, dt, now); if (!vr && weapons.holstered && frame.right.trigger.pressed) deskInput.punchT = 0;
    commander.quickInput(frame, left);
  }
  frame.confirm = frame.jump.pressed;
  if (commander.menu) frame.jump.pressed = false; // A belongs to the bullet menu while it's open
  // FREEZE-FRAME: while the bullet menu is up you hang right where you are (even mid-air).
  // Your velocity is kept on ice, so you carry ALL your momentum out the moment you pick.
  if (!commander.menu && !player.arenaOut) {
    player.simulate(frame, camera, dt, now);
    const cap = vr ? COMFORT[game.settings.comfort]?.speedCap : 0;
    if (cap) { const h = Math.hypot(player.vel.x, player.vel.z); if (h > cap) { player.vel.x *= cap / h; player.vel.z *= cap / h; } }
    duel.tick(dt, now, frame);
    tickCyloop(player, now); frontiers.tick(dt, now); weapons.tickWorldGadgets(now, projectiles);
    if (!game.inLobby) tickPerfectDodge(player, projectiles, now, game);
  }
  if (!commander.menu) { tricks.tick(dt, camera); updateFlip(dt); }
  player.root.updateMatrixWorld(true);
  if (!player.arenaOut) { left.tick(frame.left, dt, now); right.tick(frame.right, dt, now); commander.tick(frame, [left, right], camera, vr); }
  const tornadoLeft = (player.t.tornadoUntil || 0) - now;
  tornadoFx.visible = tornadoLeft > 0 && !game.inLobby;
  if (tornadoFx.visible) {
    tornadoFx.position.copy(player.pos).add(new THREE.Vector3(0, 0.88, 0));
    tornadoFx.rotation.y += dt * 17;
    const fade = Math.min(1, tornadoLeft / 0.18) * 0.58;
    for (const mat of tornadoMats) mat.opacity = fade;
  }
  if (game.inLobby) lobby.tick(lobbyRays(vr), now);
  // idle in the lobby: quietly pre-build the big-royale CPU pool (one every few frames) so a 32-player match starts smooth
  if (game.inLobby && modes.extraDummies.length < 30 && (fpsFrames % 4) === 0) { modes.ensureExtraDummies(modes.extraDummies.length + 1); modes.extraDummies[modes.extraDummies.length - 1].prewarm(); }
  specials(now); cupcakes(dt, now); story.tick(dt, now);
  updateBoostGauge(now);
  if (!player.arenaOut && frame.nextChar && frame.nextChar.pressed) { pickCharacter(CHARS[(CHARS.findIndex((q) => q.id === player.char.id) + 1) % CHARS.length]); lobby.charId = player.char.id; lobby.refresh(); }
  const menuBusy = !!commander.menu || game.menuEatT === now;
  weapons.tick(frame, dt, now, vr, !game.inLobby && !player.arenaOut);
  blaster.tick(frame.right, !player.arenaOut && !right.holding && !weapons.holstered && shields.hand !== 'right' && (!frame.right.grip.held || right.drawing) && weapons.has('blaster') && weapons.current === 'blaster' && !weapons.active && !game.inLobby && !menuBusy, now);
  const dual = !!game.settings.dual && !game.inLobby && !player.arenaOut;
  leftWeapons.tick(frame, dt, now, vr, dual);
  leftBlaster.tick(frame.left, dual && !player.arenaOut && !left.holding && !weapons.holstered && shields.hand !== 'left' && !frame.left.grip.held && leftWeapons.has('blaster') && leftWeapons.current === 'blaster' && !leftWeapons.active && !menuBusy, now);
  if (!game.inLobby && !player.arenaOut && !menuBusy && frame.armShot && frame.armShot.pressed) armShots.left.fire(camera.getWorldDirection(new THREE.Vector3()), now);
  armShots.left.tick(dt, now); armShots.right.tick(dt, now);
  overdrive.tick(dt, now, player.grounded);
  if (!menuBusy && frame.debug.pressed) game.debugVisible = !game.debugVisible;
  if (!menuBusy && frame.dummy.pressed && modes.mode === 'free') dummy.cycleMode();

  // bullet time kicks in when Overdrive fires up
  if (overdrive.active && !wasOverdrive) { game.bulletTime(1.1); play('overdrive', null, 0.6); }
  wasOverdrive = overdrive.active;
  const wdt = chaos.stopped ? dt * 0.008 : now < stopUntil ? dt * 0.03 : now < slowUntil ? dt * 0.35 : dt;
  game.worldDt = wdt; updateWorld(wdt, now);
  updateBodies(wdt, now, fighters);
  updateProjectiles(wdt, now);
  modes.updateFighters(wdt, now);
  updateBlocks(wdt, now);
  gadgets.tick(wdt, now); lanes.tick(wdt, now); venues.tick(wdt, now); wet.tick(wdt, now); couch.tick(wdt, now); loot.tick(wdt, now); skate.tick(dt, now); paint.tick(now); outfits.tick(now); modes.tick(dt, now); screens.tick(now);
  events.tick(dt, now);
  ram(now); grindFx(dt, now);
  if (!commander.menu) game.rings.tick(wdt, now);
  juice.tick(dt, wdt, now);
  music.poke();
  const close = (modes.isBrawl || modes.isArena) && (player.health < 35 || dummy.health < 35);
  music.setIntensity(game.inLobby ? 0.3 : overdrive.active || now < slowUntil || close || events.active ? 1 : modes.mode === 'free' ? 0.6 : 0.82);
  shields.tick(frame, dt, now); arsenal.tick(frame, dt, now); chaos.tick(frame, dt, wdt, now); party.tick(frame, dt, now); extras.tick(dt, now); junk.tick(dt, now); mall.tick(dt, now);
  body.update(dt); holsters.draw(); shields.draw(now);
  updateFx(dt);

  // vignette: speed + sudden velocity change + smooth turning
  const relV = player.vel.clone().sub(player.platformVel);
  const accel = relV.distanceTo(lastVel) / Math.max(dt, 1e-3); lastVel.copy(relV);
  let target = Math.min(1, Math.max(0, (relV.length() - 7) / 20)) * 0.7 + Math.min(1, accel / 150) * 0.6 + Math.min(1, turnRate / 120) * 0.6;
  target = vr ? Math.min(1, target) * game.settings.vignette : 0;
  vigI += (target - vigI) * Math.min(1, (target > vigI ? 6 : 1.5) * dt);
  vignetteMat.uniforms.intensity.value = vigI;
  if (!floorRing.parent && player.root) player.root.add(floorRing);
  floorRing.visible = vr && !game.inLobby && !!COMFORT[game.settings.comfort]?.floorRing;

  // HUD on left wrist, facing the eye
  hud.visible = game.debugVisible;
  if (game.debugVisible) {
    const lp = left.worldPos(new THREE.Vector3());
    hud.position.copy(lp).add(new THREE.Vector3(0, 0.1, 0));
    if (!vr) hud.position.copy(camera.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(-0.17, -0.12, -0.3).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())));
    hud.lookAt(camera.getWorldPosition(new THREE.Vector3()));
    // only repaint it while you're actually looking at your wrist
    if ((now >= hudNext || now < hudNext - 1) && (!vr || camera.worldToLocal(hud.position.clone()).normalize().z < -0.75) && mayPaint()) { drawHud(now); hudNext = now + 0.3; worst = 0; }
    // debug vectors
    const c = player.center(new THREE.Vector3());
    game.debugLine(c, c.clone().addScaledVector(player.vel, 0.15), 0x00ff00);
    if (player.grounded) game.debugLine(player.pos, player.pos.clone().addScaledVector(player.groundNormal, 0.6), 0x3366ff);
    if (player.state === 'wall') game.debugLine(c, c.clone().addScaledVector(player.wallNormal, 0.8), 0xff00ff);
    if (player.homingTarget) game.debugLine(c, player.homingTarget.point(new THREE.Vector3()), 0xffff00);
    for (const p of projectiles) if (p.state === 'flying') game.debugLine(p.pos, p.pos.clone().addScaledVector(p.vel, 0.3), p.cfg.color);
  }
  dbgGeo.setDrawRange(0, dbgN * 2);
  dbgGeo.attributes.position.needsUpdate = true; dbgGeo.attributes.color.needsUpdate = true;
  dbgN = 0;

  if (!shadows) shadows = new Shadows(scene); shadows.tick(game, now); perf.tick(); tuneGfx(vr);
  updateSky(camera, dt, now);
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(loop);

// ------------------------------------------------------------ UI: Enter VR + overlay
const btn = document.getElementById('enter-vr');
const status = document.getElementById('status');
async function setupVR() {
  if (!navigator.xr) { status.textContent = 'No WebXR here: desktop mode. Click the game, WASD + mouse. (Open this on your Quest browser for VR.)'; btn.style.display = 'none'; return; }
  const ok = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  if (!ok) { status.textContent = 'VR not available in this browser: desktop mode. Click the game, WASD + mouse.'; btn.style.display = 'none'; return; }
  btn.disabled = false; btn.textContent = 'ENTER VR';
  btn.onclick = async () => {
    initAudio(camera);
    try {
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
      // stand where the rig is (reset desktop head offset)
      camera.position.set(0, 0, 0); camera.quaternion.identity();
      const slow = (() => { try { return localStorage.getItem('ricochet.slow') === '1'; } catch (e) { return false; } })(), look = game.settings.gfx;
      renderer.xr.setFramebufferScaleFactor(look === 'pretty' ? 1 : look === 'fast' || slow ? 0.75 : 0.88); renderer.xr.setFoveation(1);
      await renderer.xr.setSession(session); game.applyGfx(look);
      // ask for a steady 72 rather than chasing 90 and dropping to 45
      try { if (session.updateTargetFrameRate && session.supportedFrameRates?.includes(72)) await session.updateTargetFrameRate(72); } catch (e) {}
      document.getElementById('overlay').style.display = 'none';
      // Quest system menu / Oculus button covering the game = pause
      session.addEventListener('visibilitychange', () => { if (session.visibilityState !== 'visible') game.pauseGame(); });
      session.addEventListener('end', () => { game.applyGfx(game.settings.gfx); document.getElementById('overlay').style.display = ''; });
    } catch (e) { status.textContent = 'Could not start VR: ' + e.message; }
  };
}
setupVR();
// start-page logo (same code-drawn logo as the menu screen), gently animated while the page is up
{ const lc = document.getElementById('logo');
  if (lc) { const ctx = lc.getContext('2d'); const t0 = performance.now();
    const draw = () => { if (!lc.isConnected) return; setTimeout(draw, 100); if (document.getElementById('overlay')?.style.display === 'none') return; ctx.clearRect(0, 0, lc.width, lc.height); drawLogo(ctx, 0, 0, 1000, { t: (performance.now() - t0) / 1000 }); };
    draw(); } }
addEventListener('mousedown', (e) => { if (e.target.closest && e.target.closest('button,input,summary,label')) return; initAudio(camera); document.getElementById('overlay')?.classList.add('mini'); });
const flipBox = document.getElementById('flips'); if (flipBox) flipBox.onchange = (e) => { game.settings.realFlips = e.target.checked; };
{ const sn = document.getElementById('snap'); sn.checked = game.settings.snapTurn; sn.onchange = (e) => { game.settings.snapTurn = e.target.checked; try { localStorage.setItem('ricochet.snap', e.target.checked ? '1' : '0'); } catch (er) {} }; }
{ const v = document.getElementById('vig'), f = document.getElementById('flips'); if (v) v.value = game.settings.vignette; if (f) f.checked = game.settings.realFlips; }
document.getElementById('vig').oninput = (e) => { game.settings.vignette = +e.target.value; };
