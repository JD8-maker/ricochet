// PAUSE MENU. Freezes the whole match (the game clock stops, so timers, bombs, races and events all wait).
//   Open:  Quest ≡ menu button (if the browser hands it to us), hold Y, or automatically when the headset
//          menu / Oculus button covers the game. Desktop: Esc (leaving mouse-lock) or M.
//   Pick:  stick up/down (or W/S / arrows / wheel) + A (Space/Enter), or point + trigger, or poke it.
//   Same button again = resume.
import { UI, panel, bar, headline, chevrons } from './uistyle.js?v=12252342';
import * as THREE from '../vendor/three.module.min.js?v=12252342';
import { play } from './sfx.js?v=12252342';
import { BLADES } from './blades.js?v=12252342';
const COMFORT_NAMES = ['COMFY', 'NORMAL', 'FULL SEND'];
const COMFORT_DESC = ['big tunnel, no spins, floor ring, speed cap', 'medium tunnel, no view spins', 'light tunnel, real flips, no limits'];

const OPTS = [
  { id: 'resume', name: 'RESUME', desc: 'back to it', color: 0x4dff66 },
  { id: 'blade', name: 'LEFT HAND', desc: '', color: 0x66e0ff },
  { id: 'comfort', name: 'COMFORT', desc: '', color: 0x4dffd2 },
  { id: 'turn', name: 'TURNING', desc: '', color: 0x4dffd2 },
  { id: 'gfx', name: 'GRAPHICS', desc: '', color: 0x4dffd2 },
  { id: 'tv', name: 'ALLEY TV', desc: '', color: 0xffc524 },
  { id: 'wheel', name: 'WHEEL', desc: '', color: 0x5bff7a },
  { id: 'restart', name: 'RESTART', desc: 'same map, fresh start', color: 0xffaa22 },
  { id: 'quit', name: 'QUIT TO MENU', desc: 'back to the select screen', color: 0xff4d6d },
];
const PW = 0.62, HEAD = 0.13, ROW = 0.1, PH = HEAD + ROW * OPTS.length + 0.04;
const CW = 768, CH = Math.round(CW * PH / PW), S = CW / PW;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();

export class Pause {
  constructor(game, scene) {
    this.game = game; this.open = false; this.hi = 0; this.drawn = -1; this.openedAt = 0; this.stickArmed = true;
    this.canvas = document.createElement('canvas'); this.canvas.width = CW; this.canvas.height = CH;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, toneMapped: false, fog: false }));
    this.panel.renderOrder = 1000; this.panel.visible = false; scene.add(this.panel);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false });
    this.rays = [0, 1].map(() => {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), lineMat);
      l.renderOrder = 1001; l.frustumCulled = false; l.visible = false; scene.add(l); return l;
    });
    this.inv = new THREE.Matrix4();
  }

  show(camera) {
    if (this.open || this.game.inLobby) return;
    this.open = true; this.hi = 0; this.drawn = -1; this.openedAt = performance.now(); this.stickArmed = false;
    // float it 1.1 m in front of your face, upright, facing you
    const head = camera.getWorldPosition(_a), fwd = camera.getWorldDirection(_b).setY(0);
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();
    this.panel.position.copy(head).addScaledVector(fwd, 1.1).setY(head.y - 0.08);
    this.panel.lookAt(head.x, head.y - 0.08, head.z);
    this.panel.updateMatrixWorld(true); this.inv.copy(this.panel.matrixWorld).invert();
    this.panel.visible = true;
    play('ui', null, 0.6);
    if (this.game.music && this.game.music.setIntensity) this.game.music.setIntensity(0.15);
  }
  hide() {
    this.open = false; this.panel.visible = false; for (const r of this.rays) r.visible = false;
    this.game.menuEatT = this.game.now;
  }

  draw() {
    const st = this.game.settings, key = this.hi + '|' + this.game.swords.current + this.game.swords.owned.size + '|' + st.comfort + '|' + st.snapTurn + '|' + st.gfx + st.wheel;
    if (this.drawn === key) return;
    this.drawn = key;
    const x = this.canvas.getContext('2d');
    x.clearRect(0, 0, CW, CH);
    panel(x, CW, CH, UI.yellow);
    x.textBaseline = 'middle'; x.textAlign = 'left';
    headline(x, 'PAUSED', 40, HEAD * S / 2 + 14, 66, UI.yellow);
    x.textAlign = 'right'; x.font = '800 24px system-ui, sans-serif'; x.fillStyle = 'rgba(255,255,255,0.7)';
    x.fillText('stick to pick · A = GO', CW - 36, HEAD * S / 2 + 10);
    OPTS.forEach((o, i) => {
      const y = (HEAD + i * ROW) * S + 6, h = ROW * S - 12, on = i === this.hi;
      bar(x, on ? 20 : 34, y, CW - 54, h, on ? UI.yellow : '#000', on);
      x.textAlign = 'left'; x.fillStyle = on ? '#14081e' : '#ffffff'; x.font = 'italic 900 46px \"Arial Black\", Impact, sans-serif';
      const B = BLADES[this.game.swords.current];
      const label = o.id === 'wheel' ? 'MUTATOR WHEEL: ' + (st.wheel === false ? 'OFF' : 'ON') : o.id === 'blade' ? 'L: ' + B.name : o.id === 'comfort' ? COMFORT_NAMES[st.comfort ?? 0] : o.id === 'turn' ? (st.snapTurn ? 'SNAP TURN' : 'SMOOTH TURN') : o.id === 'gfx' ? 'LOOKS: ' + st.gfx.toUpperCase() : o.id === 'tv' ? 'ALLEY TV: ' + (st.tv === false ? 'OFF' : 'ON') : o.name;
      x.fillText((on ? '▶ ' : '') + label, 44, y + h / 2 + 2);
      x.textAlign = 'right'; x.fillStyle = on ? '#14081e' : '#b8a8e8'; x.font = '600 22px system-ui, sans-serif';
      const d = o.id === 'wheel' ? 'two random rules every match · A' : o.id === 'tv' ? 'the little K.O. cartoons in the corner · A' : o.id === 'blade' ? (B.desc || 'punch stuff') + (this.game.swords.owned.size > 1 ? ' · A = swap' : ' · go find a sword') : o.id === 'comfort' ? COMFORT_DESC[st.comfort ?? 0] + ' · A' : o.id === 'turn' ? (st.snapTurn ? 'easiest on the stomach' : 'smoother, spicier') + ' · A' : o.id === 'gfx' ? { auto: 'pretty until it lags', pretty: 'always pretty', fast: 'plain, best frame rate' }[st.gfx] + ' · A' : o.desc;
      x.fillText(d, CW - 44, y + h / 2 + 2);
    });
    this.tex.needsUpdate = true;
  }

  cycleBlade(step) {
    this.game.swords.cycle(step);
  }

  // which row a world point on the panel lands on (-1 = none)
  rowAt(world) {
    const l = _a.copy(world).applyMatrix4(this.inv);
    if (Math.abs(l.x) > PW / 2) return -1;
    const fromTop = PH / 2 - l.y - HEAD;
    const i = Math.floor(fromTop / ROW);
    return fromTop >= 0 && i < OPTS.length ? i : -1;
  }

  // returns the chosen option id, or null
  tick(frame, hands, vr) {
    const g = this.game, ready = performance.now() - this.openedAt > 250;
    // scroll
    const y = frame.move.y;
    if (Math.abs(y) < 0.3) this.stickArmed = true;
    let step = 0;
    if (frame.weaponNext.pressed) step = vr ? -1 : 1;
    if (frame.weaponPrev.pressed) step = vr ? 1 : -1;
    if (this.stickArmed && Math.abs(y) > 0.7) { step = y > 0 ? -1 : 1; this.stickArmed = false; }
    const dk = g.deskInput;
    if (!vr && dk) {
      const up = dk.k('ArrowUp'), dn = dk.k('ArrowDown');
      if (up && !this.upHeld) step = -1;
      if (dn && !this.dnHeld) step = 1;
      this.upHeld = up; this.dnHeld = dn;
    }
    if (step) { this.hi = (this.hi + step + OPTS.length) % OPTS.length; play('ui', null, 0.3); }
    // point / poke (VR)
    let pick = false;
    hands.forEach((h, k) => {
      const ray = this.rays[k];
      if (!vr) { ray.visible = false; return; }
      const o = h.worldPos(new THREE.Vector3()), d = h.forward(new THREE.Vector3());
      // poke: hand pushed through the panel
      const local = _b.copy(o).applyMatrix4(this.inv);
      if (Math.abs(local.z) < 0.05) { const r = this.rowAt(o); if (r >= 0) { this.hi = r; if (ready && local.z < 0) pick = true; } }
      // laser
      const n = _q.setFromRotationMatrix(this.panel.matrixWorld);
      const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(n);
      const denom = d.dot(normal);
      let end = o.clone().addScaledVector(d, 3);
      if (denom < -1e-3) {
        const t = this.panel.position.clone().sub(o).dot(normal) / denom;
        if (t > 0 && t < 6) {
          const hit = o.clone().addScaledVector(d, t), r = this.rowAt(hit);
          end = hit;
          if (r >= 0) { if (r !== this.hi && !h.in.trigger.held) this.hi = r; if (ready && h.in.trigger.pressed) pick = true; }
        }
      }
      ray.geometry.attributes.position.setXYZ(0, o.x, o.y, o.z);
      ray.geometry.attributes.position.setXYZ(1, end.x, end.y, end.z);
      ray.geometry.attributes.position.needsUpdate = true; ray.visible = true;
    });
    // A (Space) or desktop click / Enter
    if (ready && (frame.jump.pressed || (!vr && (frame.right.trigger.pressed || (dk && dk.k('Enter')))))) pick = true;
    this.draw();
    if (!pick) return null;
    for (const h of hands) h.pulse && h.pulse(0.6, 40);
    play('ui', null, 0.7);
    if (OPTS[this.hi].id === 'blade') { this.cycleBlade(1); return null; }
    if (OPTS[this.hi].id === 'comfort') { g.applyComfort && g.applyComfort(((g.settings.comfort ?? 0) + 1) % 3); return null; }
    if (OPTS[this.hi].id === 'wheel') { g.settings.wheel = g.settings.wheel === false; if (g.settings.wheel) g.chaos.spinWheel(); else g.chaos.stopWheel(); try { localStorage.setItem('ricochet.wheel', g.settings.wheel ? '1' : '0'); } catch (e) {} return null; }
    if (OPTS[this.hi].id === 'tv') { g.settings.tv = g.settings.tv === false; try { localStorage.setItem('ricochet.tv', g.settings.tv ? '1' : '0'); } catch (e) {} return null; }
    if (OPTS[this.hi].id === 'gfx') { g.applyGfx({ auto: 'pretty', pretty: 'fast', fast: 'auto' }[g.settings.gfx]); return null; }
    if (OPTS[this.hi].id === 'turn') {
      g.settings.snapTurn = !g.settings.snapTurn;
      try { localStorage.setItem('ricochet.snap', g.settings.snapTurn ? '1' : '0'); } catch (e) {}
      const sn = document.getElementById('snap'); if (sn) sn.checked = g.settings.snapTurn;
      return null;
    }
    return OPTS[this.hi].id;
  }
}
