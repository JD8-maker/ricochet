// Menu screen. You start here (a quiet platform floating 600 m up) facing one big flat screen, and hold Y
// (desktop: Esc/M) to come back any time. Point a hand at the screen (laser) and pull the trigger to click, or just
// poke it with your finger. Desktop: look at it (crosshair) and left-click.
// The screen is a 2D canvas UI: fighter cards with rendered portraits, a detail panel with stat bars, map cards
// with live thumbnails of the actual maps, option toggles (dual wield, CPU rival) and a fat PLAY button.
import { UI, panel, bar as slantBar, headline, chevrons, cutPath } from './uistyle.js?v=12252342';
import { CPU_LEVELS, CPU_ORDER, getCpuLevel, setCpuLevel } from './dummy.js?v=12252342';
import * as THREE from '../vendor/three.module.min.js?v=12252342';
import * as P from './physics.js?v=12252342';
import { GEO, mesh, hex } from './gfx.js?v=12252342';
import { CHARS, buildFigure } from './characters.js?v=12252342';
import { MAPS, loadMap } from './maps.js?v=12252342';
import { updateSky, SKIES } from './sky.js?v=12252342';
import { drawLogo, onLogo } from './logo.js?v=12252342';
import { OUTFITS, dressed, ownedBy, wearing } from './outfits.js?v=12252342';
import { drawStoryPage, tapeCount, tapeTotal } from './story.js?v=12252342';
import { play } from './sfx.js?v=12252342';
import { GAME_MODES, bestText } from './modes.js?v=12252342';

export const LOBBY_Y = 600;
const ORIGIN = new THREE.Vector3(0, LOBBY_Y, 0);
const CW = 2048, CH = 1152;            // canvas pixels
const SW = 3.6, SH = SW * CH / CW;     // screen size in metres
const INK = '#1a0b2e';
export const charColor = (c) => { const k = new THREE.Color(c.colors.ui ?? c.colors.body), h = k.getHSL({}); if (h.l < 0.5 && 0.3 * k.r + 0.6 * k.g + 0.1 * k.b < 0.13) k.setHSL(h.h, Math.min(1, h.s * 1.1), Math.max(0.62, h.l)); return hex(k); };

export class Lobby {
  constructor(game, scene) {
    this.game = game; this.scene = scene;
    this.root = new THREE.Group(); this.root.position.copy(ORIGIN); scene.add(this.root);
    this.spawn = new THREE.Vector3(0, LOBBY_Y + 0.1, 3.5);
    this.charId = game.player.char.id; this.mapId = 'park'; this.mapPage = 0;
    this.hoverId = null; this.dirty = true;
    game.settings = game.settings || {};
    if (!['map', 'all', 'off'].includes(game.settings.guns)) game.settings.guns = 'map';
    if (![4, 8, 12, 16, 24, 32].includes(Number(game.settings.arenaPlayers))) game.settings.arenaPlayers = 8;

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
    this.refresh(); onLogo(() => this.refresh());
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

  /** One fighter changed clothes: redo their picture. */
  restyle(id) { this.restyleId = id; this.refresh(); }
  renderPortraits(renderer, only = null) {
    if (!renderer) return;
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight(0xffffff, 0x8888aa, 1.5));
    const dl = new THREE.DirectionalLight(0xffffff, 1.8); dl.position.set(-2, 4, -5); s.add(dl);
    const cam = new THREE.PerspectiveCamera(28, 256 / 320, 0.1, 50);
    for (const c0 of CHARS) {
      if (only && c0.id !== only) continue; const c = dressed(c0), f = buildFigure(c); f.rotation.y = 0.45; s.add(f);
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
      cloudline: [[78, 48, 110], [0, 8, 0]], close: [[48, 36, 54], [0, 4, 0]], lanes: [[34, 26, 40], [0, 5, -20]], casino: [[40, 30, 52], [0, 5, -12]], airhead: [[42, 32, 50], [0, 3, -4]], laser: [[34, 38, 44], [0, 0, -2]], couch: [[30, 26, 40], [-2, 0, -8]], skatepark: [[44, 44, 62], [-2, 0, -8]], deadmall: [[40, 52, 62], [0, 0, 0]], aero: [[46, 34, 56], [0, 3, -8]], causeway: [[250, 180, 270], [0, 18, 0]],
      mall: [[255, 170, 285], [0, 26, 0]], shipyard: [[330, 220, 345], [0, 18, 0]],
      overpass: [[250, 140, 250], [0, 8, 0]], glasshouse: [[190, 130, 210], [0, 18, 0]], lagoon: [[110, 90, 140], [0, 0, 0]], rapids: [[120, 110, 140], [0, 30, 0]], reactor: [[70, 55, 80], [0, 4, 0]], megamix: [[320, 260, 360], [0, 0, 0]], downtown: [[220, 160, 260], [0, 10, 0]] };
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
    panel(x, CW, CH, UI.yellow, { alpha: 1, header: 26 });
    x.save(); x.globalAlpha = 0.0; x.fillStyle = '#ffffff';
    for (let i = -10; i < 40; i++) {
      x.beginPath(); x.moveTo(i * 90, 0); x.lineTo(i * 90 + 40, 0);
      x.lineTo(i * 90 - 360, CH); x.lineTo(i * 90 - 400, CH); x.fill();
    }
    x.restore();

    drawLogo(x, 44, 8, 430, { t: now });
    headline(x, 'BUILD YOUR FIGHT', 680, 92, 52, UI.yellow);
    x.fillStyle = '#9fb8ff'; x.font = '600 24px system-ui, sans-serif';
    x.fillText('Pick a fighter, stage and rules, then jump straight in.', 682, 151);

    {   // STORY LOG button
      const hov = this.hoverId === 'story', on = this.view === 'story';
      card(x, 1640, 60, 368, 84, on ? '#ff7a6b' : hov ? '#ffffff' : '#ffc524', hov ? '#6a5fff' : '#4a3df0', true);
      x.fillStyle = '#ffffff'; x.font = 'italic 900 30px \"Arial Black\", Impact, sans-serif'; x.textAlign = 'center'; x.fillText(on ? '◀ BACK' : 'STORY LOG', 1824, 100);
      x.fillStyle = '#ffe17a'; x.font = '800 18px system-ui, sans-serif'; x.fillText(on ? 'to the fight' : `${tapeCount()} / ${tapeTotal} tapes found`, 1824, 128); x.textAlign = 'left';
    }
    if (this.view === 'story') {
      x.fillStyle = '#130a3e'; x.fillRect(30, 30, 1560, 120); x.fillRect(30, 150, 1988, 1000);
      drawStoryPage(x, CW, CH, this.charId, this.portraits[this.charId]);
      R.push({ id: 'story', x: 1640, y: 60, w: 368, h: 84 });
      ['◀', '▶'].forEach((t, i) => { const bx = 70 + i * 130; card(x, bx, 1062, 118, 56, '#ffc524', '#4a3df0', this.hoverId === 'storychar:' + (i ? 1 : -1)); x.fillStyle = '#fff'; x.font = '900 28px system-ui, sans-serif'; x.fillText(t, bx + 44, 1100); R.push({ id: 'storychar:' + (i ? 1 : -1), x: bx, y: 1062, w: 118, h: 56 }); });
      this.rects = R; this.tex.needsUpdate = true; this.dirty = false; return;
    }
    R.push({ id: 'story', x: 1640, y: 60, w: 368, h: 84 });
    const c0 = CHARS.find((c) => c.id === this.charId) || CHARS[0];
    x.fillStyle = '#4dffd2'; headline(x, 'FIGHTERS', 42, 178, 30, UI.yellow);
    CHARS.forEach((c, i) => {
      const cols = CHARS.length > 12 ? 5 : 4, cw = cols === 5 ? 194 : 242;
      const cx = 40 + (i % cols) * cw, cy = 195 + Math.floor(i / cols) * 117;
      const w = cw - 10, h = 109, id = 'char:' + c.id, sel = c.id === this.charId, hov = this.hoverId === id;
      card(x, cx, cy, w, h, sel ? charColor(c) : hov ? '#6a5fff' : '#3a2a9a', sel ? '#4a3df0' : '#130a3e', sel);
      if (this.portraits[c.id]) x.drawImage(this.portraits[c.id], cx + 6, cy + 4, 70, 100);
      x.fillStyle = sel ? '#ffffff' : charColor(c); x.font = 'italic 900 28px \"Arial Black\", Impact, sans-serif';
      x.fillText(c.name, cx + 82, cy + 32, w - 88);
      x.fillStyle = '#e2ebff'; x.font = '700 14px system-ui, sans-serif';
      wrapText(x, c.role, cx + 83, cy + 52, w - 88, 16);
      x.fillStyle = '#ffe14d'; x.font = '900 15px system-ui, sans-serif';
      pips(x, cx + 82, cy + 84, Math.min(c.jumps, 6), 6, '#ffe14d', 0.7);
      R.push({ id, x: cx, y: cy, w, h });
    });

    // Selected fighter profile
    {
      const px = 1040, py = 195, w = 968, h = 440;
      card(x, px, py, w, h, charColor(c0), '#120838', true);
      x.fillStyle = 'rgba(15,10,28,0.45)'; x.beginPath(); x.roundRect(px + 8, py + 8, w - 16, h - 16, 18); x.fill();
      if (this.portraits[c0.id]) x.drawImage(this.portraits[c0.id], px + 20, py + 18, 280, 404);
      { const n = ownedBy(c0.id).length, o = OUTFITS.find((q) => q.id === wearing[c0.id]);   // outfit swapper, under the portrait
        x.fillStyle = 'rgba(5,3,26,0.82)'; x.fillRect(px + 20, py + 366, 280, 56); x.textAlign = 'center'; x.fillStyle = '#ffc524'; x.font = 'italic 900 20px "Arial Black", Impact, sans-serif'; x.fillText(o ? o.name : 'NORMAL CLOTHES', px + 160, py + 390, 190);
        x.fillStyle = '#c9c2ff'; x.font = '700 14px system-ui, sans-serif'; x.fillText(n ? `outfits ${n} / ${OUTFITS.length}` : 'play well to win outfits', px + 160, py + 411, 190);
        if (n) for (const d of [-1, 1]) { const bx = d < 0 ? px + 24 : px + 256; x.fillStyle = this.hoverId === 'outfit:' + d ? '#ffc524' : '#5b50ff'; x.fillRect(bx, py + 372, 40, 44); x.fillStyle = '#fff'; x.font = '900 24px system-ui, sans-serif'; x.fillText(d < 0 ? '◀' : '▶', bx + 20, py + 403); R.push({ id: 'outfit:' + d, x: bx, y: py + 366, w: 40, h: 56 }); } x.textAlign = 'left'; }
      const tx = px + 320;
      x.fillStyle = '#4dffd2'; x.font = '900 20px system-ui, sans-serif'; x.fillText('FIGHTER PROFILE', tx + 4, py + 38);
      headline(x, c0.name, tx, py + 80, 72, charColor(c0));
      x.fillStyle = '#ffffff'; x.font = '800 26px system-ui, sans-serif'; x.fillText(c0.role.toUpperCase(), tx + 4, py + 138);
      x.fillStyle = '#e2ebff'; x.font = '500 22px system-ui, sans-serif';
      let yEnd = wrapText(x, c0.blurb, tx + 4, py + 172, 600, 25);
      // STRENGTH / WEAKNESS: every fighter has a reason to pick them and a reason to fear picking them
      x.font = '800 19px system-ui, sans-serif';
      if (c0.plus) { x.fillStyle = '#4dff66'; x.fillText('+ ' + c0.plus, tx + 4, yEnd + 30); }
      if (c0.minus) { x.fillStyle = '#ff7a6b'; x.fillText('− ' + c0.minus, tx + 4, yEnd + 54); }
      yEnd += c0.plus || c0.minus ? 60 : 0;
      const stats = [['SPEED', c0.speed, 1.3], ['WEIGHT', c0.weight, 1.6], ['POWER', c0.punch, 1.6], ['FLOATY', 1 / c0.grav, 1.7], ['BOOST', c0.boost, 42]];
      const sy0 = Math.max(yEnd + 4, py + 280);
      stats.forEach(([n, v, max], i) => {
        const sy = sy0 + i * 24;
        x.fillStyle = '#9fb8ff'; x.font = '900 15px system-ui, sans-serif'; x.fillText(n, tx + 4, sy + 14);
        bar(x, tx + 116, sy, 365, 15, Math.min(1, v / max), charColor(c0));
      });
      if (c0.special === 'sword') {
        x.fillStyle = '#ffe17a'; x.font = '800 16px system-ui, sans-serif';
        x.fillText('Charged blade hits add a quick follow-through burst.', tx + 4, py + h - 18);
      }
    }

    // Seven stages per page keeps the entire stage list readable.
    const perPage = 7, pageCount = Math.ceil(MAPS.length / perPage);
    const forced = (GAME_MODES.find((g) => g.id === (S.mode || 'shootout')) || {}).map;
    const forcedIndex = forced ? MAPS.findIndex((m) => m.id === forced) : -1;
    const page = forcedIndex >= 0 ? Math.floor(forcedIndex / perPage) : Math.min(pageCount - 1, this.mapPage || 0);
    if (forcedIndex >= 0) this.mapPage = page;
    x.fillStyle = '#4dffd2'; headline(x, 'STAGES', 42, 690, 30, UI.yellow);
    x.fillStyle = '#9fb8ff'; x.font = '600 17px system-ui, sans-serif';
    x.fillText(forced ? 'This mode uses a fixed stage.' : 'Choose a stage · ' + (page + 1) + ' / ' + pageCount, 190, 697);
    if (forced) {
      card(x, 1370, 670, 238, 40, '#3a2a9a', '#130a3e', false);
      x.fillStyle = '#ffe17a'; x.font = '800 15px system-ui, sans-serif'; x.textAlign = 'center';
      x.fillText('LOCKED: ' + (MAPS[forcedIndex]?.name || forced).toUpperCase(), 1489, 695, 218); x.textAlign = 'left';
    } else {
      [['prev', 1390, '◀ PREV'], ['next', 1502, 'NEXT ▶']].forEach(([id, px, label]) => {
        const hov = this.hoverId === 'mapPage:' + id;
        card(x, px, 670, 106, 40, hov ? '#6a5fff' : '#3a2a9a', '#130a3e', false);
        x.fillStyle = '#ffffff'; x.font = '900 15px system-ui, sans-serif'; x.textAlign = 'center';
        x.fillText(label, px + 53, 696); x.textAlign = 'left';
        R.push({ id: 'mapPage:' + id, x: px, y: 670, w: 106, h: 40 });
      });
    }
    MAPS.slice(page * perPage, page * perPage + perPage).forEach((m, i) => {
      const mx = 40 + i * 225, my = 716, w = 215, h = 224, id = 'map:' + m.id;
      const sel = forced ? m.id === forced : m.id === this.mapId, hov = this.hoverId === id;
      card(x, mx, my, w, h, sel ? '#4dffd2' : hov ? '#6a5fff' : '#3a2a9a', sel ? '#4a3df0' : '#130a3e', sel);
      const th = this.thumbs[m.id];
      if (th) x.drawImage(th, mx + 8, my + 8, w - 16, 104);
      else {
        const sk = SKIES[m.sky] || SKIES.noon;
        const g = x.createLinearGradient(0, my + 8, 0, my + 112);
        g.addColorStop(0, hex(sk.top)); g.addColorStop(1, hex(sk.horizon));
        x.fillStyle = g; x.fillRect(mx + 8, my + 8, w - 16, 104);
      }
      x.fillStyle = sel ? '#4dffd2' : '#ffffff'; x.font = 'italic 900 18px \"Arial Black\", Impact, sans-serif';
      wrapText(x, m.name, mx + 10, my + 137, w - 20, 21);
      x.fillStyle = '#a9c0ff'; x.font = '600 13px system-ui, sans-serif';
      wrapText(x, m.blurb, mx + 10, my + 184, w - 20, 17);
      if (forcedIndex < 0) R.push({ id, x: mx, y: my, w, h });
    });

    // Match setup panel
    const ox = 1630, ow = 378;
    x.fillStyle = '#4dffd2'; headline(x, 'MATCH SETUP', ox, 690, 30, UI.yellow);
    const rowTop = 716, rowStep = 44, rowH = 40;
    [['opt:dual', 'DUAL WIELD', !!S.dual, 'carry a gun in each hand'],
      ['opt:music', 'MUSIC', S.music !== false, this.game.music ? this.game.music.title.toLowerCase() : 'map soundtrack'],
      ['opt:events', 'EVENTS', S.events !== false, 'map-wide chaos during a match']].forEach(([id, label, on, sub], i) => {
      const oy = rowTop + i * rowStep, hov = this.hoverId === id;
      card(x, ox, oy, ow, rowH, on ? '#4dff8a' : hov ? '#6a5fff' : '#3a2a9a', on ? '#1d5a41' : '#130a3e', on);
      x.fillStyle = on ? '#4dff8a' : '#5a4a8a'; x.beginPath(); x.roundRect(ox + 12, oy + 8, 48, 24, 12); x.fill();
      x.fillStyle = '#ffffff'; x.beginPath(); x.arc(on ? ox + 48 : ox + 24, oy + 20, 8, 0, Math.PI * 2); x.fill();
      x.font = 'italic 900 17px \"Arial Black\", Impact, sans-serif'; x.fillStyle = '#ffffff'; x.fillText(label, ox + 72, oy + 18);
      x.fillStyle = '#a9c0ff'; x.font = '600 12px system-ui, sans-serif'; x.fillText(sub, ox + 74, oy + 34, ow - 88);
      R.push({ id, x: ox, y: oy, w: ow, h: rowH });
    });
    {
      const oy = 856, lv = getCpuLevel(), col = { easy: '#4dd2ff', hard: '#ffaa22', brutal: '#ff3d5a' }[lv];
      const cpuW = 190, countX = ox + 198, countW = ow - 198;
      const count = [4, 8, 12, 16, 24, 32].includes(Number(S.arenaPlayers)) ? Number(S.arenaPlayers) : 8;
      const cpuHover = this.hoverId === 'opt:cpu', countHover = this.hoverId === 'opt:arenaPlayers';
      card(x, ox, oy, cpuW, 42, cpuHover ? '#ffffff' : col, '#130a3e', true);
      x.fillStyle = col; x.beginPath(); x.roundRect(ox + 9, oy + 9, 42, 23, 11); x.fill();
      x.fillStyle = '#14081e'; x.font = '900 11px system-ui, sans-serif'; x.textAlign = 'center';
      x.fillText(['▮▯▯', '▮▮▯', '▮▮▮'][CPU_ORDER.indexOf(lv)], ox + 30, oy + 25); x.textAlign = 'left';
      x.fillStyle = '#ffffff'; x.font = 'italic 900 15px \"Arial Black\", Impact, sans-serif'; x.fillText('CPU ' + CPU_LEVELS[lv].name, ox + 58, oy + 20);
      x.fillStyle = '#a9c0ff'; x.font = '600 11px system-ui, sans-serif'; x.fillText({ easy: 'sparring', hard: 'leads + dodges', brutal: 'swats shots' }[lv], ox + 60, oy + 35, cpuW - 68);
      card(x, countX, oy, countW, 42, countHover ? '#655329' : '#3a2a9a', '#130a3e', true);
      x.fillStyle = '#ffffff'; x.font = 'italic 900 15px \"Arial Black\", Impact, sans-serif'; x.fillText('FIGHTERS: ' + count, countX + 9, oy + 20);
      x.fillStyle = '#a9c0ff'; x.font = '600 11px system-ui, sans-serif'; x.fillText('TEAM / ROYALE', countX + 11, oy + 35, countW - 18);
      R.push({ id: 'opt:cpu', x: ox, y: oy, w: cpuW, h: 42 });
      R.push({ id: 'opt:arenaPlayers', x: countX, y: oy, w: countW, h: 42 });
    }
    {
      const oy = 904, mode = ['map', 'all', 'off'].includes(S.guns) ? S.guns : 'map';
      const label = { map: 'FIND ON MAP', all: 'ALL GUNS', off: 'NO GUNS' }[mode];
      const sub = { map: 'everyone starts unarmed', all: 'start with every weapon', off: 'no handheld guns' }[mode];
      const hov = this.hoverId === 'opt:guns';
      card(x, ox, oy, ow, 42, hov ? '#665329' : '#3a2a9a', '#130a3e', true);
      x.fillStyle = '#ffe17a'; x.font = 'italic 900 17px \"Arial Black\", Impact, sans-serif'; x.fillText('GUNS: ' + label, ox + 12, oy + 20);
      x.fillStyle = '#a9c0ff'; x.font = '600 12px system-ui, sans-serif'; x.fillText(sub, ox + 14, oy + 36, ow - 28);
      R.push({ id: 'opt:guns', x: ox, y: oy, w: ow, h: 42 });
    }
    {
      const oy = 958, hov = this.hoverId === 'opt:mode';
      const M = GAME_MODES.find((m) => m.id === (S.mode || 'shootout')) || GAME_MODES[0];
      card(x, ox, oy, ow, 68, hov ? '#6a5fff' : '#4b3a68', '#130a3e', true);
      x.fillStyle = '#ffe17a'; x.font = '900 15px system-ui, sans-serif'; x.fillText('MODE  ◀  CLICK TO CYCLE  ▶', ox + 14, oy + 21);
      x.fillStyle = '#ffffff'; x.font = 'italic 900 23px \"Arial Black\", Impact, sans-serif'; x.fillText(M.name, ox + 14, oy + 47, ow - 28);
      x.fillStyle = '#a9c0ff'; x.font = '600 13px system-ui, sans-serif'; wrapText(x, M.desc, ox + 14, oy + 64, ow - 28, 15);
      R.push({ id: 'opt:mode', x: ox, y: oy, w: ow, h: 68 });
    }
    {
      const py = 1040, ph = 78, hov = this.hoverId === 'play', pulse = 1 + Math.sin(now * 4) * 0.015;
      x.save(); x.translate(ox + ow / 2, py + ph / 2); x.scale(pulse, pulse);
      slantBar(x, -ow / 2, -ph / 2, ow, ph, hov ? '#fff07a' : UI.yellow, true);
      headline(x, 'PLAY ▶', 0, 4, 54, UI.white, { align: 'center' });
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
    if (kind === 'story') { this.view = this.view === 'story' ? null : 'story'; play('catch', null, 0.7); }
    if (kind === 'storychar') { const i = CHARS.findIndex((c) => c.id === this.charId); this.charId = CHARS[(i + Number(val) + CHARS.length) % CHARS.length].id; play('grab', null, 0.6); this.game.pickCharacter(CHARS.find((c) => c.id === this.charId)); }
    if (kind === 'outfit') { this.game.outfits.cycle(this.charId, Number(val)); play('grab', null, 0.8); }
    if (kind === 'char') { this.charId = val; this.game.pickCharacter(CHARS.find((c) => c.id === val)); play('grab', null, 0.8); }
    if (kind === 'map') { this.mapId = val; this.mapPage = Math.floor(MAPS.findIndex((m) => m.id === val) / 7); play('grab', null, 0.7); }
    if (kind === 'mapPage') {
      const pages = Math.ceil(MAPS.length / 7);
      this.mapPage = (this.mapPage + (val === 'next' ? 1 : pages - 1)) % pages;
      play('catch', null, 0.6);
    }
    if (kind === 'opt' && val === 'mode') { const i = GAME_MODES.findIndex((m) => m.id === (S.mode || 'shootout')); S.mode = GAME_MODES[(i + 1) % GAME_MODES.length].id; play('catch', null, 0.6); }
    else if (kind === 'opt' && val === 'guns') { const opts = ['map', 'all', 'off']; S.guns = opts[(opts.indexOf(S.guns) + 1) % opts.length]; play('catch', null, 0.6); }
    else if (kind === 'opt' && val === 'arenaPlayers') { const opts = [4, 8, 12, 16, 24, 32], i = opts.indexOf(Number(S.arenaPlayers)); S.arenaPlayers = opts[(i + 1 + opts.length) % opts.length]; play('catch', null, 0.6); }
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
    if (this.restyleId) { const id = this.restyleId; this.restyleId = null; this.renderPortraits(this.game.renderer, id); this.refresh(); }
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
  const c = Math.min(22, h * 0.35);
  x.fillStyle = INK; cutPath(x, cx + 7, cy + 7, w, h, c); x.fill();
  x.fillStyle = fill; cutPath(x, cx, cy, w, h, c); x.fill();
  x.shadowBlur = 0; x.lineWidth = glow ? 7 : 4; x.strokeStyle = edge; x.stroke();
  x.restore();
}
function bar(x, bx, by, w, h, f, color) {
  x.fillStyle = '#101c50'; x.beginPath(); x.roundRect(bx, by, w, h, h / 2); x.fill();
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
