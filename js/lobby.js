// Menu screen. You start here (a quiet platform floating 600 m up) facing one big flat screen, and hold Y
// (desktop: Esc/M) to come back any time. Point a hand at the screen (laser) and pull the trigger to click, or just
// poke it with your finger. Desktop: look at it (crosshair) and left-click.
// The screen is a 2D canvas UI: fighter cards with rendered portraits, a detail panel with stat bars, map cards
// with live thumbnails of the actual maps, option toggles (dual wield, CPU rival) and a fat PLAY button.
import { CPU_LEVELS, CPU_ORDER, getCpuLevel, setCpuLevel } from './dummy.js?v=12151650';
import * as THREE from '../vendor/three.module.min.js?v=12151645';
import * as P from './physics.js?v=12151645';
import { GEO, mesh, hex } from './gfx.js?v=12151645';
import { CHARS, buildFigure } from './characters.js?v=12151650';
import { MAPS, loadMap } from './maps.js?v=12151650';
import { updateSky, SKIES } from './sky.js?v=12151645';
import { drawLogo } from './logo.js?v=12151645';
import { play } from './sfx.js?v=12151645';
import { GAME_MODES, bestText } from './modes.js?v=12151650';

export const LOBBY_Y = 600;
const ORIGIN = new THREE.Vector3(0, LOBBY_Y, 0);
const CW = 2048, CH = 1152;            // canvas pixels
const SW = 3.6, SH = SW * CH / CW;     // screen size in metres
const INK = '#1a0b2e';
const charColor = (c) => hex(c.colors.ui || c.colors.body);

export class Lobby {
  constructor(game, scene) {
    this.game = game; this.scene = scene;
    this.root = new THREE.Group(); this.root.position.copy(ORIGIN); scene.add(this.root);
    this.spawn = new THREE.Vector3(0, LOBBY_Y + 0.1, 3.5);
    this.charId = game.player.char.id; this.mapId = 'park';
    this.hoverId = null; this.dirty = true;
    game.settings = game.settings || {};
    if (!['map', 'all', 'off'].includes(game.settings.guns)) game.settings.guns = 'map';
    if (![4, 8, 12, 16, 24].includes(Number(game.settings.arenaPlayers))) game.settings.arenaPlayers = 8;

    // platform
    const floor = mesh(GEO.cyl, 0x2b2840, { parent: this.root }); floor.scale.set(14, 0.6, 14); floor.position.set(0, -0.3, 3);
    const rim = mesh(GEO.ring, 0x4dffd2, { parent: this.root, emissive: 1, outline: false }); rim.rotation.x = Math.PI / 2; rim.scale.setScalar(14); rim.position.set(0, 0.02, 3);
    P.addCyl(0, 3, 7, LOBBY_Y - 0.6, LOBBY_Y);

    // the screen
    this.canvas = document.createElement('canvas'); this.canvas.width = CW; this.canvas.height = CH;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false, fog: false }));
    this.screen.position.set(0, 1.62, 0.75); this.root.add(this.screen);
    const frame = mesh(GEO.box, 0x1a0b2e, { parent: this.root }); frame.scale.set(SW + 0.12, SH + 0.12, 0.06); frame.position.set(0, 1.62, 0.71);
    const stand = mesh(GEO.box, 0x3d3a5c, { parent: this.root }); stand.scale.set(0.3, 0.7, 0.2); stand.position.set(0, 0.35, 0.65);
    this.root.updateMatrixWorld(true);
    this.inv = new THREE.Matrix4().copy(this.screen.matrixWorld).invert();

    this.rects = [];
    this.portraits = {}; this.thumbs = {};
    this.renderPortraits(game.renderer);
    this.renderThumbs(game.renderer, scene);

    this.lasers = [0, 1].map(() => {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffffff }));
      l.frustumCulled = false; l.visible = false; scene.add(l);
      const dot = mesh(GEO.sphere, 0x4dffd2, { parent: scene, emissive: 1, outline: false }); dot.scale.setScalar(0.035); dot.visible = false;
      return { l, dot, wasBehind: false };
    });
    this.refresh();
  }

  // ---------------------------------------------------------------- offscreen renders -> canvases
  grab(renderer, scene, cam, w, h) {
    const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const prevXR = renderer.xr.enabled; renderer.xr.enabled = false;
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null);
    renderer.xr.enabled = prevXR;
    const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); rt.dispose();
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const img = c.getContext('2d').createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); // flip
    c.getContext('2d').putImageData(img, 0, 0);
    return c;
  }

  renderPortraits(renderer) {
    if (!renderer) return;
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight(0xffffff, 0x8888aa, 1.5));
    const dl = new THREE.DirectionalLight(0xffffff, 1.8); dl.position.set(-2, 4, -5); s.add(dl);
    const cam = new THREE.PerspectiveCamera(28, 256 / 320, 0.1, 50);
    for (const c of CHARS) {
      const f = buildFigure(c); f.rotation.y = 0.45; s.add(f);
      const box = new THREE.Box3().setFromObject(f), hgt = box.max.y - box.min.y, mid = (box.max.y + box.min.y) / 2;
      const dist = hgt / (2 * Math.tan(THREE.MathUtils.degToRad(14))) * 1.12;
      cam.position.set(0, mid + 0.1, -dist); cam.lookAt(0, mid, 0);
      try { this.portraits[c.id] = this.grab(renderer, s, cam, 256, 320); } catch (e) { console.warn('portrait', e); }
      s.remove(f);
    }
  }

  renderThumbs(renderer, scene) {
    if (!renderer) return;
    const VIEW = { park: [[0, 22, 44], [0, 0, 0]], sky: [[70, 55, 150], [0, 18, 0]], city: [[110, 80, 150], [0, 18, 0]],
      volcano: [[0, 55, 200], [0, 18, 0]], ice: [[30, 40, 120], [0, 2, 0]], space: [[20, 25, 70], [0, 15, -40]],
      rail: [[0, 70, 190], [0, 10, 0]], spires: [[0, 45, 120], [0, 14, 0]],
      tidal: [[100, 55, 120], [0, 12, 0]], pinball: [[65, 45, 90], [0, 7, 0]],
      cloudline: [[78, 48, 110], [0, 8, 0]], close: [[48, 36, 54], [0, 4, 0]], causeway: [[250, 180, 270], [0, 18, 0]] };
    const cam = new THREE.PerspectiveCamera(60, 16 / 10, 0.1, 650);
    for (const m of MAPS) {
      try {
        loadMap(m.id, scene);
        const [p, l] = VIEW[m.id] || VIEW.park; cam.position.set(...p); cam.lookAt(...l); cam.updateMatrixWorld();
        updateSky(cam, 0, 1);
        this.thumbs[m.id] = this.grab(renderer, scene, cam, 320, 200);
      } catch (e) { console.warn('thumb', m.id, e); }
    }
    loadMap('park', scene);
  }

  // ---------------------------------------------------------------- drawing
  setVisible(v) { this.root.visible = v; if (!v) for (const L of this.lasers) { L.l.visible = false; L.dot.visible = false; } }
  refresh() { this.dirty = true; }

  draw(now) {
    const x = this.ctx, R = [];
    const S = this.game.settings;
    x.clearRect(0, 0, CW, CH);
    // backdrop: deep purple with diagonal speed stripes
    const bg = x.createLinearGradient(0, 0, CW, CH); bg.addColorStop(0, '#2a1450'); bg.addColorStop(1, '#120a26');
    x.fillStyle = bg; x.fillRect(0, 0, CW, CH);
    x.save(); x.globalAlpha = 0.06; x.fillStyle = '#ffffff';
    for (let i = -10; i < 40; i++) { x.beginPath(); x.moveTo(i * 90, 0); x.lineTo(i * 90 + 40, 0); x.lineTo(i * 90 - 360, CH); x.lineTo(i * 90 - 400, CH); x.fill(); }
    x.restore();
    drawLogo(x, 30, 8, 600, { t: now });
    x.fillStyle = '#ffffff'; x.font = '900 46px "Arial Black", Impact, sans-serif'; x.fillText('PICK YOUR FIGHTER', 680, 110);
    x.fillStyle = '#b8a8e8'; x.font = '600 26px system-ui, sans-serif';
    x.fillText('point + trigger to click (or poke the screen) · in a match, hold Y to come back', 682, 154);

    // Roster cards compress into four columns when the roster grows past six fighters.
    const c0 = CHARS.find((c) => c.id === this.charId) || CHARS[0];
    const compactRoster = CHARS.length > 6, cols = compactRoster ? 4 : 3;
    const cardW = compactRoster ? 232 : 312, portraitW = compactRoster ? 126 : 178, portraitH = compactRoster ? 158 : 222;
    const textX = compactRoster ? 132 : 180, textW = compactRoster ? 94 : 126;
    CHARS.forEach((c, i) => {
      const cx = 40 + (i % cols) * (compactRoster ? 242 : 330), cy = 220 + Math.floor(i / cols) * 290, w = cardW, h = 274, id = 'char:' + c.id;
      const sel = c.id === this.charId, hov = this.hoverId === id;
      card(x, cx, cy, w, h, sel ? charColor(c) : hov ? '#8a7ad8' : '#3d3266', sel ? '#3b2a6a' : '#241a44', sel);
      if (this.portraits[c.id]) x.drawImage(this.portraits[c.id], cx + 6, cy + 6, portraitW, portraitH);
      x.fillStyle = charColor(c); x.font = compactRoster ? '900 34px "Arial Black", Impact, sans-serif' : '900 44px "Arial Black", Impact, sans-serif';
      x.fillText(c.name, cx + textX, cy + 60, textW);
      x.fillStyle = '#ffffff'; x.font = compactRoster ? '700 16px system-ui, sans-serif' : '700 21px system-ui, sans-serif';
      wrapText(x, c.role, cx + textX + 2, cy + 92, textW, compactRoster ? 19 : 24);
      x.fillStyle = '#ffe14d'; x.font = compactRoster ? '900 18px system-ui, sans-serif' : '900 24px system-ui, sans-serif';
      x.fillText('JUMPS ' + c.jumps, cx + textX, cy + (compactRoster ? 185 : 180));
      pips(x, cx + textX, cy + (compactRoster ? 197 : 192), c.jumps, 6, '#ffe14d', compactRoster ? 0.7 : 1);
      R.push({ id, x: cx, y: cy, w, h });
    });

    // detail panel
    {
      const px = 1040, py = 220, w = 968, h = 564;
      card(x, px, py, w, h, charColor(c0), '#1d1438', true);
      if (this.portraits[c0.id]) x.drawImage(this.portraits[c0.id], px + 14, py + 40, 384, 480);
      const tx = px + 420;
      x.fillStyle = charColor(c0); x.font = '900 92px "Arial Black", Impact, sans-serif'; x.fillText(c0.name, tx, py + 108);
      x.fillStyle = '#ffffff'; x.font = '800 30px system-ui, sans-serif'; x.fillText(c0.role.toUpperCase(), tx + 4, py + 150);
      x.fillStyle = '#e8ddff'; x.font = '500 25px system-ui, sans-serif'; const yEnd = wrapText(x, c0.blurb, tx + 4, py + 196, 520, 32);
      const stats = [['SPEED', c0.speed, 1.3], ['WEIGHT', c0.weight, 1.6], ['POWER', c0.punch, 1.6], ['FLOATY', 1 / c0.grav, 1.7], ['BOOST', c0.boost, 42]];
      const sy0 = Math.max(yEnd + 30, py + 330);
      stats.forEach(([n, v, max], i) => {
        const sy = sy0 + i * 42;
        x.fillStyle = '#b8a8e8'; x.font = '900 24px system-ui, sans-serif'; x.fillText(n, tx + 4, sy + 22);
        bar(x, tx + 130, sy, 380, 26, Math.min(1, v / max), charColor(c0));
      });
    }

    // map cards
    x.fillStyle = '#ffffff'; x.font = '900 34px "Arial Black", Impact, sans-serif'; x.fillText('MAP', 42, 838);
    const step = Math.floor(1580 / MAPS.length), forced = (GAME_MODES.find((g) => g.id === (S.mode || 'free')) || {}).map;
    MAPS.forEach((m, i) => {
      const mx = 40 + i * step, my = 856, w = step - 10, h = 262, id = 'map:' + m.id;
      const sel = forced ? m.id === forced : m.id === this.mapId, hov = this.hoverId === id;
      card(x, mx, my, w, h, sel ? '#4dffd2' : hov ? '#8a7ad8' : '#3d3266', '#241a44', sel);
      const th = this.thumbs[m.id];
      if (th) x.drawImage(th, mx + 8, my + 8, w - 16, (w - 16) * 0.625);
      else { const sk = SKIES[m.sky] || SKIES.noon; const g = x.createLinearGradient(0, my, 0, my + 150); g.addColorStop(0, hex(sk.top)); g.addColorStop(1, hex(sk.horizon)); x.fillStyle = g; x.fillRect(mx + 8, my + 8, w - 16, 146); }
      x.fillStyle = sel ? '#4dffd2' : '#ffffff'; x.font = '900 21px "Arial Black", Impact, sans-serif'; wrapText(x, m.name, mx + 10, my + 142, w - 16, 24);
      x.fillStyle = '#c8b8f0'; x.font = '600 15px system-ui, sans-serif'; wrapText(x, m.blurb, mx + 10, my + 222, w - 16, 18);
      R.push({ id, x: mx, y: my, w, h });
    });

    // options + play
    const ox = 1630, ow = 378, rowTop = 818, rowStep = 37, rowH = 34;
    [['opt:dual', 'DUAL WIELD', !!S.dual, 'a gun in each hand'],
      ['opt:music', 'MUSIC', S.music !== false, this.game.music ? this.game.music.title.toLowerCase() : ''],
      ['opt:events', 'EVENTS', S.events !== false, 'random chaos mid-match']].forEach(([id, label, on, sub], i) => {
      const oy = rowTop + i * rowStep, hov = this.hoverId === id;
      card(x, ox, oy, ow, rowH, on ? '#4dff66' : hov ? '#8a7ad8' : '#3d3266', '#241a44', on);
      x.fillStyle = on ? '#4dff66' : '#5a4a8a'; x.beginPath(); x.roundRect(ox + 14, oy + 6, 52, 22, 11); x.fill();
      x.fillStyle = '#ffffff'; x.beginPath(); x.arc(on ? ox + 52 : ox + 28, oy + 17, 8, 0, Math.PI * 2); x.fill();
      x.font = '900 18px "Arial Black", Impact, sans-serif'; x.fillStyle = '#ffffff'; x.fillText(label, ox + 78, oy + 16);
      x.fillStyle = '#c8b8f0'; x.font = '600 12px system-ui, sans-serif'; x.fillText(sub, ox + 80, oy + 30, ow - 92);
      R.push({ id, x: ox, y: oy, w: ow, h: rowH });
    });
    {
      const oy = rowTop + 3 * rowStep, lv = getCpuLevel(), col = { easy: '#4dd2ff', hard: '#ffaa22', brutal: '#ff3d5a' }[lv];
      const cpuW = 182, countX = ox + 190, countW = ow - 190, count = [4, 8, 12, 16, 24].includes(Number(S.arenaPlayers)) ? Number(S.arenaPlayers) : 8;
      const cpuHover = this.hoverId === 'opt:cpu', countHover = this.hoverId === 'opt:arenaPlayers';
      card(x, ox, oy, cpuW, rowH, cpuHover ? '#ffffff' : col, '#241a44', true);
      x.fillStyle = col; x.beginPath(); x.roundRect(ox + 10, oy + 6, 43, 22, 11); x.fill();
      x.fillStyle = '#14081e'; x.font = '900 11px system-ui, sans-serif'; x.textAlign = 'center';
      x.fillText(['▮▯▯', '▮▮▯', '▮▮▮'][CPU_ORDER.indexOf(lv)], ox + 31, oy + 17); x.textAlign = 'left';
      x.fillStyle = '#ffffff'; x.font = '900 16px "Arial Black", Impact, sans-serif'; x.fillText('CPU: ' + CPU_LEVELS[lv].name, ox + 60, oy + 16);
      x.fillStyle = '#c8b8f0'; x.font = '600 11px system-ui, sans-serif';
      x.fillText({ easy: 'sparring', hard: 'dodges + leads', brutal: 'swats shots' }[lv], ox + 62, oy + 30, cpuW - 70);
      card(x, countX, oy, countW, rowH, countHover ? '#ffe14d' : '#3d3266', '#241a44', true);
      x.fillStyle = '#ffffff'; x.font = '900 15px "Arial Black", Impact, sans-serif'; x.fillText('FIGHTERS: ' + count, countX + 10, oy + 16);
      x.fillStyle = '#c8b8f0'; x.font = '600 11px system-ui, sans-serif'; x.fillText('TEAM / ROYALE', countX + 12, oy + 30, countW - 20);
      R.push({ id: 'opt:cpu', x: ox, y: oy, w: cpuW, h: rowH });
      R.push({ id: 'opt:arenaPlayers', x: countX, y: oy, w: countW, h: rowH });
    }
    {
      const oy = rowTop + 4 * rowStep, hov = this.hoverId === 'opt:guns';
      const mode = ['map', 'all', 'off'].includes(S.guns) ? S.guns : 'map';
      const labels = { map: 'FIND ON MAP', all: 'ALL GUNS', off: 'NO GUNS' };
      const subs = { map: 'default · bots start unarmed and hunt pickups', all: 'start with every weapon', off: 'no handheld guns' };
      card(x, ox, oy, ow, rowH, hov ? '#ffe14d' : '#59458a', '#241a44', true);
      x.fillStyle = '#ffe14d'; x.font = '900 18px "Arial Black", Impact, sans-serif'; x.fillText('GUNS: ' + labels[mode], ox + 14, oy + 16);
      x.fillStyle = '#c8b8f0'; x.font = '600 12px system-ui, sans-serif'; x.fillText(subs[mode], ox + 16, oy + 30, ow - 30);
      R.push({ id: 'opt:guns', x: ox, y: oy, w: ow, h: rowH });
    }
    {
      const oy = 1004, hov = this.hoverId === 'opt:mode', M = GAME_MODES.find((m) => m.id === (S.mode || 'free')) || GAME_MODES[0];
      card(x, ox, oy, ow, 54, hov ? '#ffe14d' : '#c8a83a', '#2e2244', true);
      x.fillStyle = '#ffe14d'; x.font = '900 16px system-ui, sans-serif'; x.fillText('MODE ◀ ▶', ox + 16, oy + 21);
      x.font = '900 26px "Arial Black", Impact, sans-serif'; x.fillText(M.name, ox + 120, oy + 25);
      const bt = bestText(M.id, M.map || this.mapId);
      x.fillStyle = '#c8b8f0'; x.font = '600 15px system-ui, sans-serif'; x.fillText(M.desc + (bt ? ' · ' + bt : ''), ox + 16, oy + 46, ow - 30);
      R.push({ id: 'opt:mode', x: ox, y: oy, w: ow, h: 54 });
    }
    {
      const py = 1066, ph = 78, hov = this.hoverId === 'play', pulse = 1 + Math.sin(now * 4) * 0.02;
      x.save(); x.translate(ox + ow / 2, py + ph / 2); x.scale(pulse, pulse);
      x.fillStyle = INK; x.beginPath(); x.roundRect(-ow / 2 + 8, -ph / 2 + 8, ow, ph, 20); x.fill();
      x.fillStyle = hov ? '#7dff8f' : '#2ee65a'; x.beginPath(); x.roundRect(-ow / 2, -ph / 2, ow, ph, 20); x.fill();
      x.lineWidth = 6; x.strokeStyle = INK; x.stroke();
      x.fillStyle = INK; x.font = '900 54px "Arial Black", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('PLAY ▶', 0, 4);
      x.restore();
      R.push({ id: 'play', x: ox, y: py, w: ow, h: ph });
    }
    this.rects = R;
    this.tex.needsUpdate = true;
    this.dirty = false;
  }

  // ---------------------------------------------------------------- input
  pick(id) {
    const [kind, val] = id.split(':');
    const S = this.game.settings;
    if (kind === 'char') { this.charId = val; this.game.pickCharacter(CHARS.find((c) => c.id === val)); play('grab', null, 0.8); }
    if (kind === 'map') { this.mapId = val; play('grab', null, 0.7); }
    if (kind === 'opt' && val === 'mode') { const i = GAME_MODES.findIndex((m) => m.id === (S.mode || 'free')); S.mode = GAME_MODES[(i + 1) % GAME_MODES.length].id; play('catch', null, 0.6); }
    else if (kind === 'opt' && val === 'guns') { const opts = ['map', 'all', 'off']; S.guns = opts[(opts.indexOf(S.guns) + 1) % opts.length]; play('catch', null, 0.6); }
    else if (kind === 'opt' && val === 'arenaPlayers') { const opts = [4, 8, 12, 16, 24], i = opts.indexOf(Number(S.arenaPlayers)); S.arenaPlayers = opts[(i + 1 + opts.length) % opts.length]; play('catch', null, 0.6); }
    else if (kind === 'opt' && val === 'music') { S.music = S.music === false; play('catch', null, 0.6); if (this.game.onSettings) this.game.onSettings(); }
    else if (kind === 'opt' && val === 'cpu') { setCpuLevel(CPU_ORDER[(CPU_ORDER.indexOf(getCpuLevel()) + 1) % CPU_ORDER.length]); play('catch', null, 0.6); }
    else if (kind === 'opt' && val === 'events') { S.events = S.events === false; play('catch', null, 0.6); }
    else if (kind === 'opt') { S[val] = !S[val]; play('catch', null, 0.6); if (this.game.onSettings) this.game.onSettings(); }
    if (kind === 'play') { play('overdrive', null, 0.7); this.game.startMatch(this.mapId); }
    this.refresh();
  }

  /** world point -> canvas pixel coords (+ local z = distance in front of the screen) */
  toCanvas(p) {
    const l = p.clone().applyMatrix4(this.inv);
    return { u: (l.x / SW + 0.5) * CW, v: (0.5 - l.y / SH) * CH, z: l.z, inside: Math.abs(l.x) <= SW / 2 && Math.abs(l.y) <= SH / 2 };
  }
  hitId(u, v) { for (const r of this.rects) if (u >= r.x && u <= r.x + r.w && v >= r.y && v <= r.y + r.h) return r.id; return null; }

  /** Per frame while in the lobby. rays = [{origin, dir, pressed, touchPos, hand, showLaser}] */
  tick(rays, now) {
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(this.screen.getWorldQuaternion(new THREE.Quaternion()));
    const sp = this.screen.getWorldPosition(new THREE.Vector3());
    let hover = null;
    rays.forEach((r, i) => {
      const L = this.lasers[i]; if (!L) return;
      // poke: fingertip crossing the screen from the front
      if (r.touchPos) {
        const t = this.toCanvas(r.touchPos);
        if (t.inside && t.z < 0.06 && t.z > -0.15) {
          const id = this.hitId(t.u, t.v); if (id) hover = id;
          if (t.z < 0 && !L.wasBehind && id) { this.pick(id); if (r.hand) r.hand.pulse(0.8, 60); }
          L.wasBehind = t.z < 0;
        } else L.wasBehind = false;
      }
      // laser
      const denom = r.dir.dot(n);
      let end = r.origin.clone().addScaledVector(r.dir, 3), hitId = null, onScreen = false;
      if (denom < -1e-3) {
        const dist = sp.clone().sub(r.origin).dot(n) / denom;
        if (dist > 0 && dist < 15) {
          const p = r.origin.clone().addScaledVector(r.dir, dist), t = this.toCanvas(p);
          if (t.inside) { end = p; onScreen = true; hitId = this.hitId(t.u, t.v); if (hitId) hover = hover || hitId; }
        }
      }
      const pos = L.l.geometry.attributes.position; pos.setXYZ(0, r.origin.x, r.origin.y, r.origin.z); pos.setXYZ(1, end.x, end.y, end.z); pos.needsUpdate = true;
      L.l.visible = !!r.showLaser; L.dot.visible = onScreen; L.dot.position.copy(end);
      L.l.material.color.set(hitId ? 0x4dffd2 : 0xffffff);
      if (hitId && r.pressed) { this.pick(hitId); if (r.hand) r.hand.pulse(0.8, 60); }
    });
    if (hover !== this.hoverId) { this.hoverId = hover; this.dirty = true; }
    // logo + play button animate: redraw a few times a second, or immediately on change
    if (this.dirty || now - (this.lastDraw || 0) > 0.12) { this.draw(now); this.lastDraw = now; }
  }
}

// ---------------------------------------------------------------- canvas helpers
function card(x, cx, cy, w, h, edge, fill, glow) {
  x.save();
  if (glow) { x.shadowColor = edge; x.shadowBlur = 30; }
  x.fillStyle = INK; x.beginPath(); x.roundRect(cx + 7, cy + 7, w, h, 22); x.fill();
  x.fillStyle = fill; x.beginPath(); x.roundRect(cx, cy, w, h, 22); x.fill();
  x.shadowBlur = 0; x.lineWidth = glow ? 7 : 4; x.strokeStyle = edge; x.stroke();
  x.restore();
}
function bar(x, bx, by, w, h, f, color) {
  x.fillStyle = '#2a2048'; x.beginPath(); x.roundRect(bx, by, w, h, h / 2); x.fill();
  x.fillStyle = color; x.beginPath(); x.roundRect(bx, by, Math.max(h, w * f), h, h / 2); x.fill();
  x.lineWidth = 3; x.strokeStyle = INK; x.beginPath(); x.roundRect(bx, by, w, h, h / 2); x.stroke();
}
function pips(x, px, py, n, max, color, scale = 1) {
  for (let i = 0; i < max; i++) { x.fillStyle = i < n ? color : '#3d3266'; x.beginPath(); x.arc(px + 10 * scale + i * 20 * scale, py + 12 * scale, 8 * scale, 0, Math.PI * 2); x.fill(); }
}
function wrapText(ctx, text, x, y, maxW, lh) {
  let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, y); line = w; y += lh; } else line = t;
  }
  if (line) ctx.fillText(line, x, y);
  return y;
}
