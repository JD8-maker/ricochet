// Procedural full body from head + 2 hands: lagging torso yaw, stretchy two-bone arms, stepping legs.
import * as THREE from '../vendor/three.module.min.js?v=12220300';
import { GEO, mesh, span, setColor } from './gfx.js?v=12220300';
import { BODY_STYLE, buildTorsoExtras } from './characters.js?v=12220300';

const UP = new THREE.Vector3(0, 1, 0);
export function solveTwoBone(root, target, hint, l1, l2, out, stretch = true) {
  const to = new THREE.Vector3().subVectors(target, root);
  const d = to.length();
  if (d < 1e-4) return out.copy(root).y -= l1, out;
  const dir = to.divideScalar(d);
  if (d >= l1 + l2) {
    if (!stretch) { target.copy(root).addScaledVector(dir, (l1 + l2) * 0.999); return out.copy(root).addScaledVector(dir, l1); }
    return out.copy(root).addScaledVector(dir, (d * l1) / (l1 + l2)); // stretch (rubber-hose) arms only
  }
  const a = (l1 * l1 + d * d - l2 * l2) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const bend = new THREE.Vector3().subVectors(hint, root).projectOnVector(dir).negate().add(new THREE.Vector3().subVectors(hint, root));
  if (bend.lengthSq() < 1e-6) bend.set(1, 0, 0); else bend.normalize();
  return out.copy(root).addScaledVector(dir, a).addScaledVector(bend, h);
}

export class Body {
  constructor(scene, game) {
    this.game = game;
    const C = { body: 0x33ccff, accent: 0xffd91a, shoe: 0xf2404d, glove: 0xffffff };
    const part = (geo, c) => mesh(geo, c, { parent: scene });
    this.torso = part(GEO.capsule, C.body);
    this.upL = part(GEO.limb, C.body); this.loL = part(GEO.limb, C.body);
    this.upR = part(GEO.limb, C.body); this.loR = part(GEO.limb, C.body);
    this.gloveL = part(GEO.sphere, C.glove); this.gloveR = part(GEO.sphere, C.glove);
    this.gloveL.scale.setScalar(0.13); this.gloveR.scale.setScalar(0.13);
    this.thL = part(GEO.limb, C.accent); this.shL = part(GEO.limb, C.accent);
    this.thR = part(GEO.limb, C.accent); this.shR = part(GEO.limb, C.accent);
    this.footL = part(GEO.box, C.shoe); this.footR = part(GEO.box, C.shoe);
    this.footL.scale.set(0.14, 0.1, 0.28); this.footR.scale.set(0.14, 0.1, 0.28);
    this.swords = [0, 1].map(() => {
      const sword = new THREE.Group(); scene.add(sword);
      const blade = mesh(GEO.box, 0xd7e7f0, { parent: sword, emissive: 0.2, outline: false });
      blade.scale.set(0.055, 0.78, 0.035); blade.position.y = 0.47;
      const edge = mesh(GEO.box, 0xffffff, { parent: sword, emissive: 0.35, outline: false });
      edge.scale.set(0.012, 0.7, 0.012); edge.position.set(0.026, 0.48, -0.02);
      const guard = mesh(GEO.box, 0xd3aa55, { parent: sword });
      guard.scale.set(0.2, 0.045, 0.085); guard.position.y = 0.08;
      const grip = mesh(GEO.cyl, 0x4a3028, { parent: sword });
      grip.scale.set(0.045, 0.22, 0.045); grip.position.y = -0.055;
      const head = mesh(GEO.box, 0x8a8f9a, { parent: sword }); head.scale.set(0.26, 0.16, 0.16); head.visible = false;
      sword.userData = { blade, edge, guard, head, B: null };
      sword.visible = false;
      return sword;
    });
    this.yaw = 0;
    this.feet = [
      { planted: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, stepping: false },
      { planted: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, stepping: false },
    ];
    this.v = Array.from({ length: 12 }, () => new THREE.Vector3());
  }

  setCharacter(ch) {
    const st = BODY_STYLE[ch.style] || BODY_STYLE.hero;
    this.style = st;
    const tg = st.torso === 'box' ? GEO.box : st.torso === 'ball' ? GEO.sphere : GEO.capsule;
    this.torso.geometry = tg; if (this.torso.children[0]) this.torso.children[0].geometry = tg;
    const gg = st.glove === 'box' ? GEO.box : GEO.sphere;
    for (const gl of [this.gloveL, this.gloveR]) { gl.geometry = gg; if (gl.children[0]) gl.children[0].geometry = gg; gl.scale.setScalar(st.gloveSize); }
    if (this.extras) this.torso.parent.remove(this.extras);
    this.extras = buildTorsoExtras(ch); this.torso.parent.add(this.extras);
    this.gloveColor = ch.colors.glove;
    this.showSwords = ch.special === 'sword';
    this.setColors(ch.colors);
  }

  setColors(c) {
    for (const m of [this.torso, this.upL, this.loL, this.upR, this.loR]) setColor(m, c.body);
    for (const m of [this.thL, this.shL, this.thR, this.shR]) setColor(m, c.accent);
    for (const m of [this.footL, this.footR]) setColor(m, c.shoe);
  }

  update(dt) {
    const g = this.game, pl = g.player, head = g.camera;
    const [hp, neck, pelvis, fwd, right, sL, sR, elbow, hipL, hipR, tmp, knee] = this.v;
    head.getWorldPosition(hp);
    const hf = head.getWorldDirection(tmp); hf.y = 0;
    const headYaw = Math.atan2(-hf.x, -hf.z);
    let diff = headYaw - this.yaw; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const vRel = new THREE.Vector3().subVectors(pl.vel, pl.platformVel).setY(0);
    const moving = vRel.length() > 0.5;
    if (Math.abs(diff) > 0.6 || moving) this.yaw += diff * Math.min(1, dt * (moving ? 8 : 4));
    fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); right.set(-fwd.z, 0, fwd.x);

    neck.copy(hp).addScaledVector(UP, -0.2).addScaledVector(fwd, -0.08);
    pelvis.copy(neck).addScaledVector(UP, -0.55); pelvis.y = Math.max(pelvis.y, pl.pos.y + 0.45);
    const st = this.style || { torso: 'capsule', tScale: [0.34, 0.3, 0.34], armThick: 0.05, legThick: 0.07 };
    if (st.torso === 'capsule') { span(this.torso, pelvis, neck, 0.17); this.torso.scale.set(st.tScale[0], st.tScale[1], st.tScale[2]); }
    else { this.torso.rotation.set(0, this.yaw, 0); this.torso.scale.set(st.tScale[0], st.tScale[1], st.tScale[2]); }
    this.torso.position.addVectors(pelvis, neck).multiplyScalar(0.5);
    if (this.extras) { this.extras.position.copy(this.torso.position); this.extras.rotation.set(0, this.yaw, 0); }

    // arms
    const L = g.hands.left.worldPos(new THREE.Vector3()), R = g.hands.right.worldPos(new THREE.Vector3());
    sL.copy(neck).addScaledVector(UP, -0.05).addScaledVector(right, -0.19);
    sR.copy(neck).addScaledVector(UP, -0.05).addScaledVector(right, 0.19);
    this.arm(sL, L, right, -1, fwd, this.upL, this.loL, elbow, tmp);
    this.arm(sR, R, right, 1, fwd, this.upR, this.loR, elbow, tmp);
    this.gloveL.position.copy(L); this.gloveR.position.copy(R);
    for (let i = 0; i < this.swords.length; i++) {
      const sword = this.swords[i], hand = i ? g.hands.right : g.hands.left;
      const B = hand.blade; sword.visible = !!B;
      if (B && sword.userData.B !== B) {   // restyle for this blade type
        const u = sword.userData; u.B = B;
        u.blade.scale.set(B.w, B.len, 0.035); u.blade.position.y = 0.08 + B.len / 2; setColor(u.blade, B.color, B.glow || 0.2);
        u.edge.scale.set(0.012, B.len * 0.9, 0.012); u.edge.position.set(B.w / 2, 0.08 + B.len / 2, -0.02); u.edge.visible = !B.head;
        setColor(u.guard, B.guard);
        u.head.visible = !!B.head; u.head.position.y = 0.08 + B.len;
      }
      sword.position.copy(i ? R : L);
      if (sword.visible) sword.quaternion.setFromUnitVectors(UP, hand.forward(tmp).normalize());
    }
    const od = g.overdrive.active;
    const gc = this.gloveColor ?? 0xffffff;
    setColor(this.gloveL, g.hands.left.punchCharged ? 0xfff24d : od ? 0xff661a : gc, g.hands.left.punchCharged || od ? 0.7 : 0);
    setColor(this.gloveR, od ? 0xff661a : gc, od ? 0.7 : 0);

    // legs
    hipL.copy(pelvis).addScaledVector(right, -0.1); hipR.copy(pelvis).addScaledVector(right, 0.1);
    const groundY = pl.pos.y;
    const targets = [new THREE.Vector3(), new THREE.Vector3()];
    if (pl.grounded || (pl.state === 'anchor' && pl.vel.lengthSq() < 0.1)) {
      const carry = pl.platformVel.clone().multiplyScalar(dt);
      const speed = vRel.length();
      const thr = 0.25 + speed * 0.03, dur = Math.min(0.25, Math.max(0.09, 0.25 - speed * 0.012));
      const lead = vRel.clone().multiplyScalar(0.12);
      const base = [hipL.clone().addScaledVector(right, -0.03).setY(groundY), hipR.clone().addScaledVector(right, 0.03).setY(groundY)];
      this.feet.forEach((f) => { f.planted.add(carry); f.from.add(carry); f.to.add(carry); });
      this.feet.forEach((f, i) => { if (f.planted.distanceTo(base[i]) > 0.75) { f.planted.copy(base[i]).add(lead); f.stepping = false; } });
      const anyStepping = this.feet.some((f) => f.stepping);
      for (let i = 0; i < 2 && !anyStepping; i++) {
        const f = this.feet[i];
        if (f.planted.distanceTo(base[i].clone().add(lead)) > thr) {
          f.stepping = true; f.t = 0; f.from.copy(f.planted); f.to.copy(base[i]).addScaledVector(lead, 1.5); break;
        }
      }
      this.feet.forEach((f, i) => {
        if (f.stepping) {
          f.t += dt / dur;
          if (f.t >= 1) { f.stepping = false; f.planted.copy(f.to); targets[i].copy(f.to); }
          else targets[i].lerpVectors(f.from, f.to, f.t).y += Math.sin(f.t * Math.PI) * 0.12;
        } else targets[i].copy(f.planted);
      });
    } else {
      const tuck = Math.min(1, Math.max(0, pl.vel.y / 10)) * 0.25 + 0.1;
      targets[0].copy(hipL).addScaledVector(UP, -(0.9 - tuck)).addScaledVector(fwd, 0.12);
      targets[1].copy(hipR).addScaledVector(UP, -(0.9 - tuck * 1.6)).addScaledVector(fwd, -0.05);
      this.feet.forEach((f, i) => { f.planted.copy(targets[i]); f.stepping = false; });
    }
    this.legLen = Math.min(0.55, Math.max(0.3, (pelvis.y - groundY) * 0.53));
    this.leg(hipL, targets[0], fwd, this.thL, this.shL, this.footL, knee);
    this.leg(hipR, targets[1], fwd, this.thR, this.shR, this.footR, knee);
  }

  arm(shoulder, hand, right, side, fwd, up, lo, elbow, tmp) {
    const hint = tmp.copy(shoulder).addScaledVector(right, side * 0.3).addScaledVector(UP, -0.3).addScaledVector(fwd, -0.2);
    solveTwoBone(shoulder, hand, hint, 0.28, 0.28, elbow);
    const t = this.style ? this.style.armThick : 0.05;
    span(up, shoulder, elbow, t); span(lo, elbow, hand, t * 0.9);
  }
  leg(hip, foot, fwd, th, sh, shoe, knee) {
    const hint = hip.clone().addScaledVector(fwd, 0.5).addScaledVector(UP, -0.3);
    const l = this.legLen || 0.45;
    solveTwoBone(hip, foot, hint, l, l, knee, false); // clamps foot to reach: no spaghetti legs
    const lt = this.style ? this.style.legThick : 0.07;
    span(th, hip, knee, lt); span(sh, knee, foot, lt * 0.85);
    shoe.position.copy(foot).addScaledVector(UP, 0.05).addScaledVector(fwd, 0.05);
    shoe.rotation.set(0, this.yaw, 0);
  }
}
