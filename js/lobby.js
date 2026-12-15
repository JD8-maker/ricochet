// Selection screen: a floating lobby high above the map. You start here, and hold Y (desktop: Esc/M) to
// come back any time. Point a hand at something (laser) and pull the trigger to pick it — or just touch it.
// Desktop: look at it and left-click.
//   - 6 fighters on podiums in an arc in front of you (big stat board shows the highlighted one)
//   - 6 maps on boards to your left
//   - the green PLAY button on your right drops you into the chosen map
import * as THREE from '../vendor/three.module.min.js?v=12150532';
import * as P from './physics.js?v=12150532';
import { GEO, mesh, textSprite, setSpriteText, setColor, hex } from './gfx.js?v=12150532';
import { CHARS, buildFigure, statLines } from './characters.js?v=12150532';
import { MAPS } from './maps.js?v=12150532';
import { play } from './sfx.js?v=12150532';

export const LOBBY_Y = 600;
const ORIGIN = new THREE.Vector3(0, LOBBY_Y, 0);

export class Lobby {
  constructor(game, scene) {
    this.game = game; this.scene = scene;
    this.root = new THREE.Group(); this.root.position.copy(ORIGIN); scene.add(this.root); this.root.updateMatrixWorld(true);
    this.spawn = new THREE.Vector3(0, LOBBY_Y + 0.1, 3.5);
    this.targets = []; // { kind, id, pos(world), r, obj, onPick }
    this.hover = new Map();
    this.charId = game.player.char.id; this.mapId = 'park';

    // floor + rim
    const floor = mesh(GEO.cyl, 0x2b2840, { parent: this.root }); floor.scale.set(26, 0.6, 26); floor.position.y = -0.3;
    const rim = mesh(GEO.ring, 0x4dff66, { parent: this.root, emissive: 1, outline: false }); rim.rotation.x = Math.PI / 2; rim.scale.setScalar(26); rim.position.y = 0.02;
    P.addCyl(0, 0, 13, LOBBY_Y - 0.6, LOBBY_Y);
    const title = textSprite('RICOCHET', '#ffe14d', 1.1); title.position.set(0, 5.9, -7); this.root.add(title);
    const sub = textSprite('PICK YOUR FIGHTER · POINT + TRIGGER (or touch)', '#ffffff', 0.32); sub.position.set(0, 5.05, -7); this.root.add(sub);

    // fighters in an arc
    this.podiums = CHARS.map((c, i) => {
      const a = THREE.MathUtils.degToRad(-62 + i * (124 / (CHARS.length - 1)));
      const x = Math.sin(a) * 6, z = 3.5 - Math.cos(a) * 6;
      const g = new THREE.Group(); g.position.set(x, 0, z); this.root.add(g); g.lookAt(new THREE.Vector3(0, 0, 3.5).add(ORIGIN)); g.updateMatrixWorld(true);
      const ped = mesh(GEO.cyl, 0x3d3a5c, { parent: g }); ped.scale.set(1.3, 0.5, 1.3); ped.position.y = 0.25;
      const ring = mesh(GEO.ring, c.colors.body, { parent: g, emissive: 1, outline: false }); ring.rotation.x = Math.PI / 2; ring.scale.setScalar(1.5); ring.position.y = 0.52;
      const fig = buildFigure(c); fig.position.y = 0.5; fig.rotation.y = Math.PI; g.add(fig);
      const name = textSprite(c.name, hex(c.colors.body === 0x23202e ? 0xff2e3b : c.colors.body), 0.32); name.position.y = 2.35; g.add(name);
      const role = textSprite(c.role, '#ffffff', 0.13); role.position.y = 2.1; g.add(role);
      const wp = new THREE.Vector3(); g.localToWorld(wp.set(0, 1.2, 0));
      this.targets.push({ kind: 'char', id: c.id, pos: wp, r: 0.75, obj: g });
      return { c, g, fig, ring };
    });

    // stat board
    this.boardCanvas = document.createElement('canvas'); this.boardCanvas.width = 768; this.boardCanvas.height = 420;
    this.boardTex = new THREE.CanvasTexture(this.boardCanvas); this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.97), new THREE.MeshBasicMaterial({ map: this.boardTex, transparent: true }));
    board.position.set(0, 3.55, -5.2); this.root.add(board);

    // maps on the left
    this.mapBoards = MAPS.map((m, i) => {
      // 2 columns x 3 rows, laid out along the board plane
      const th = Math.PI / 2.6, col = Math.floor(i / 3) - 0.5, row = 2 - (i % 3);
      const g = new THREE.Group(); g.position.set(-4.2 + Math.cos(th) * col * 2.55, 1.0 + row * 0.95, 1.2 - Math.sin(th) * col * 2.55); g.rotation.y = th; this.root.add(g); g.updateMatrixWorld(true);
      const slab = mesh(GEO.box, 0x3d3a5c, { parent: g }); slab.scale.set(2.4, 0.8, 0.1);
      const t = textSprite(m.name, '#ffffff', 0.24); t.position.set(0, 0.12, 0.08); g.add(t);
      const b = textSprite(m.blurb, '#ffe14d', 0.11); b.position.set(0, -0.15, 0.08); g.add(b);
      const wp = new THREE.Vector3(); g.localToWorld(wp.set(0, 0, 0));
      this.targets.push({ kind: 'map', id: m.id, pos: wp, r: 0.6, obj: g });
      return { m, g, slab };
    });
    const mt = textSprite('MAP', '#4dff66', 0.3); mt.position.set(-4.2, 4.0, 1.2); this.root.add(mt);

    // PLAY
    const pg = new THREE.Group(); pg.position.set(4.2, 1.4, 1.2); pg.rotation.y = -Math.PI / 2.6; this.root.add(pg); pg.updateMatrixWorld(true);
    this.playSlab = mesh(GEO.box, 0x2ecc55, { parent: pg, emissive: 0.4 }); this.playSlab.scale.set(2.0, 1.0, 0.25);
    const pt = textSprite('PLAY ▶', '#ffffff', 0.45); pt.position.z = 0.16; pg.add(pt);
    const pwp = new THREE.Vector3(); pg.localToWorld(pwp.set(0, 0, 0));
    this.targets.push({ kind: 'play', id: 'play', pos: pwp, r: 0.8, obj: pg });
    const help = textSprite('IN GAME: hold Y to come back here', '#aaaacc', 0.14); help.position.set(4.2, 0.65, 1.2); this.root.add(help);

    // lasers
    this.lasers = [0, 1].map(() => {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffffff }));
      l.frustumCulled = false; l.visible = false; scene.add(l);
      const dot = mesh(GEO.sphere, 0x4dff66, { parent: scene, emissive: 1, outline: false }); dot.scale.setScalar(0.06); dot.visible = false;
      return { l, dot };
    });
    this.refresh();
  }

  setVisible(v) { this.root.visible = v; if (!v) for (const L of this.lasers) { L.l.visible = false; L.dot.visible = false; } }

  refresh() {
    const c = CHARS.find((x) => x.id === this.charId) || CHARS[0];
    for (const p of this.podiums) p.ring.visible = p.c.id === this.charId;
    for (const b of this.mapBoards) setColor(b.slab, b.m.id === this.mapId ? 0x2e9e4a : 0x3d3a5c, b.m.id === this.mapId ? 0.4 : 0);
    const x = this.boardCanvas.getContext('2d');
    x.clearRect(0, 0, 768, 420);
    x.fillStyle = 'rgba(16,12,30,0.88)'; x.beginPath(); x.roundRect(0, 0, 768, 420, 28); x.fill();
    x.fillStyle = hex(c.colors.body === 0x23202e ? 0xff2e3b : c.colors.body); x.font = '900 72px Impact, sans-serif'; x.fillText(c.name, 30, 82);
    x.fillStyle = '#ffffff'; x.font = 'bold 30px sans-serif'; x.fillText(c.role, 32 + x.measureText(c.name).width + 210, 80);
    x.font = '22px sans-serif'; x.fillStyle = '#ffe14d'; wrap(x, c.blurb, 32, 124, 700, 28);
    x.font = 'bold 28px monospace'; x.fillStyle = '#ffffff';
    statLines(c).forEach((l, i) => x.fillText(l, 32, 210 + i * 40));
    x.fillStyle = '#4dff66'; x.font = 'bold 24px monospace';
    x.fillText(`MAP: ${(MAPS.find((m) => m.id === this.mapId) || MAPS[0]).name}`, 420, 250);
    x.fillStyle = '#aaaacc'; x.font = '20px sans-serif';
    x.fillText('point + trigger to pick · PLAY on the right', 420, 290);
    this.boardTex.needsUpdate = true;
  }

  pick(t, now) {
    if (t.kind === 'char') { this.charId = t.id; this.game.pickCharacter(CHARS.find((c) => c.id === t.id)); }
    if (t.kind === 'map') { this.mapId = t.id; play('grab', null, 0.7); }
    if (t.kind === 'play') { play('overdrive', null, 0.7); this.game.startMatch(this.mapId); }
    this.refresh();
  }

  /** Per frame while in the lobby: lasers, hover, picks. rays = [{origin, dir, pressed, touchPos, gripPressed, hand}] */
  tick(rays, now) {
    for (const p of this.podiums) p.fig.rotation.y += 0.008;
    this.playSlab.scale.setScalar(1); this.playSlab.scale.set(2.0 * (1 + Math.sin(now * 4) * 0.03), 1.0, 0.25);
    rays.forEach((r, i) => {
      const L = this.lasers[i]; if (!L) return;
      let best = null, bestT = 12;
      for (const t of this.targets) {
        const to = t.pos.clone().sub(r.origin), tc = to.dot(r.dir);
        if (tc < 0 || tc > bestT) continue;
        if (to.lengthSq() - tc * tc < t.r * t.r) { bestT = tc; best = t; }
      }
      const end = r.origin.clone().addScaledVector(r.dir, best ? bestT : 4);
      const pos = L.l.geometry.attributes.position; pos.setXYZ(0, r.origin.x, r.origin.y, r.origin.z); pos.setXYZ(1, end.x, end.y, end.z); pos.needsUpdate = true;
      L.l.visible = r.showLaser; L.dot.visible = !!best; L.dot.position.copy(end);
      L.l.material.color.set(best ? 0x4dff66 : 0xffffff);
      if (best && r.pressed) { this.pick(best, now); if (r.hand) r.hand.pulse(0.8, 60); }
      // touch + grip also works
      if (r.touchPos && r.gripPressed) for (const t of this.targets) if (r.touchPos.distanceTo(t.pos) < t.r + 0.25) { this.pick(t, now); break; }
    });
  }
}

function wrap(ctx, text, x, y, maxW, lh) {
  let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW) { ctx.fillText(line, x, y); line = w; y += lh; } else line = t;
  }
  if (line) ctx.fillText(line, x, y);
}
