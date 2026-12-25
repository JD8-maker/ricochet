// Unified input frame from either Quest controllers (WebXR) or keyboard/mouse.
import * as THREE from '../vendor/three.module.min.js?v=12252342';

export class Button {
  constructor() { this.held = false; this.pressed = false; this.released = false; }
  set(now) { this.pressed = now && !this.held; this.released = !now && this.held; this.held = now; }
}

export class HandInput {
  constructor() {
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.tracked = false;
    this.gripValue = 0; this.triggerValue = 0; this.grip = new Button(); this.trigger = new Button();
  }
  setAnalog(g, t) {
    this.gripValue = g; this.triggerValue = t;
    this.grip.set(this.grip.held ? g > 0.35 : g > 0.6);
    this.trigger.set(this.trigger.held ? t > 0.35 : t > 0.6);
  }
}

export class InputFrame {
  constructor() {
    this.headPos = new THREE.Vector3(0, 1.65, 0); this.headQuat = new THREE.Quaternion();
    this.left = new HandInput(); this.right = new HandInput();
    this.move = new THREE.Vector2(); this.turnAxis = 0; this.turnDegrees = 0; this.sprint = false;
    this.jump = new Button(); this.dash = new Button(); this.homing = new Button(); this.slide = new Button();
    this.aButton = new Button(); this.xButton = new Button(); this.yButton = new Button();
    this.debug = new Button(); this.dummy = new Button();
    this.glide = false; this.flip = new Button(); this.command = new Button(); this.nextChar = new Button();
    this.armShot = new Button(); this.weaponNext = new Button(); this.weaponPrev = new Button(); this.weaponSlot = -1; this.menu = new Button(); this.traj = new Button();
    this.swordNext = new Button(); this.swordPrev = new Button(); this.xEaten = false;   // xEaten: this X press was a bullet move, so it is not a dash
    this.holsterGun = new Button(); this.holsterSword = new Button(); this.shieldBtn = new Button(); this.grappleBtn = new Button(); this.timeBtn = new Button(); this.taunt = new Button(); this.timeReady = false;
    this.reflect = new Button(); this.explode = new Button(); this.ride = new Button(); this.orbit = new Button(); // filled from arm gestures in VR, keys on desktop
  }
}

// ------------------------------------------------------------------ XR
// Quest "xr-standard" gamepad: 0 trigger, 1 squeeze, 3 stick click, 4 A/X, 5 B/Y; axes[2],[3] stick.
export class XRInput {
  constructor(renderer, rig) {
    this.renderer = renderer;
    this.hands = { left: null, right: null };
    for (let i = 0; i < 2; i++) {
      const grip = renderer.xr.getControllerGrip(i), ray = renderer.xr.getController(i);
      rig.add(grip); rig.add(ray);
      const entry = { grip, ray, source: null };
      grip.addEventListener('connected', (e) => { entry.source = e.data; this.hands[e.data.handedness] = entry; });
      grip.addEventListener('disconnected', () => { if (entry.source) this.hands[entry.source.handedness] = null; entry.source = null; });
    }
    this.yHeldTime = 0; this.yLong = false;
  }
  get active() { return this.renderer.xr.isPresenting; }

  poll(f, camera, dt) {
    f.headPos.copy(camera.position); f.headQuat.copy(camera.quaternion);
    const L = this.hands.left, R = this.hands.right;
    this.pose(L, f.left); this.pose(R, f.right);
    const lg = L?.source?.gamepad, rg = R?.source?.gamepad;
    const b = (g, i) => !!(g && g.buttons[i] && g.buttons[i].pressed);
    const v = (g, i) => (g && g.buttons[i] ? g.buttons[i].value : 0);
    const ax = (g, i) => (g && g.axes.length > i ? g.axes[i] : 0);
    f.left.setAnalog(v(lg, 1), v(lg, 0));
    f.right.setAnalog(v(rg, 1), v(rg, 0));
    const lx = ax(lg, 2), ly = -ax(lg, 3);
    f.move.set(lx, ly); if (f.move.length() < 0.15) f.move.set(0, 0); if (f.move.length() > 1) f.move.normalize();
    const rx = ax(rg, 2); f.turnAxis = Math.abs(rx) < 0.2 ? 0 : rx; f.turnDegrees = 0;
    // right stick up/down = next/previous gun (only when the stick is clearly vertical, so turning doesn't trigger it)
    const ry = ax(rg, 3), vert = Math.abs(ry) > 0.75 && Math.abs(rx) < 0.45;
    const lGrip = f.left.grip.held, lTrig = f.left.trigger.held;   // LEFT GRIP + right stick = swap swords instead of guns
    f.weaponNext.set(vert && ry < 0 && !lGrip); f.weaponPrev.set(vert && ry > 0 && !lGrip); f.weaponSlot = -1;
    f.swordNext.set(vert && ry < 0 && lGrip); f.swordPrev.set(vert && ry > 0 && lGrip);
    const stick = b(lg, 3);
    f.flipBtn = false;
    f.sprint = stick;
    f.jump.set(b(rg, 4)); const bb = b(rg, 5); if (bb && !this.bWas) { this.bGrab = f.right.grip.held; this.bTime = !this.bGrab && f.left.grip.held && f.timeReady; } this.bWas = bb; f.homing.set(bb && !this.bGrab && !this.bTime); f.timeBtn.set(bb && !!this.bTime); f.grappleBtn.set(bb && this.bGrab);   // RIGHT GRIP + B = grapple, right now
    const xb = b(lg, 4); if (!xb) f.xEaten = false; f.dash.set((xb && !f.xEaten) || stick); f.slide.set(b(rg, 3));
    f.aButton.set(b(rg, 4)); f.xButton.set(xb);
    // ONE-PRESS BULLET MOVES: X = reflect, grip+X = explode, trigger+X = ride, grip+Y = orbit. No bullet around? X is still a dash.
    const xNew = f.xButton.pressed;
    f.reflect.pressed = xNew && !lGrip && !lTrig; f.explode.pressed = xNew && lGrip; f.ride.pressed = xNew && lTrig && !lGrip;
    // Y tap opens trajectory control; holding Y opens the pause menu.
    const y = b(lg, 5);
    let tap = false, long = false;
    if (y) { this.yHeldTime += dt; if (this.yHeldTime > 0.8 && !this.yLong) { this.yLong = true; long = true; } }
    else { if (this.yHeldTime > 0 && !this.yLong) tap = true; this.yHeldTime = 0; this.yLong = false; }
    // pause: the ≡ menu button if the browser exposes it (not a standard slot, so check the spare ones), or hold Y
    let spare = false;
    for (const g of [lg, rg]) if (g) for (let i = 6; i < g.buttons.length; i++) if (g.buttons[i] && g.buttons[i].pressed) spare = true;
    if (lg && b(lg, 2)) spare = true;
    f.orbit.set(tap && lGrip); f.traj.set(tap && !lGrip); f.yButton.set(tap); f.dummy.set(false); f.menu.set(long || spare); f.debug.set(false); // Y hold / ≡ = pause menu
  }

  pose(entry, h) {
    h.tracked = !!entry;
    if (!entry) return;
    h.pos.copy(entry.grip.position);       // grip pose: where your hand is
    h.quat.copy(entry.ray.quaternion);     // aim pose: where the controller points
  }

  pulse(hand, amp, ms) {
    const e = this.hands[hand];
    const act = e?.source?.gamepad?.hapticActuators?.[0];
    if (act && act.pulse) act.pulse(Math.min(1, amp), ms);
  }
}

// ------------------------------------------------------------------ desktop
export class DesktopInput {
  constructor(canvas) {
    this.keys = new Set(); this.mouse = { l: false, r: false, dx: 0, dy: 0 };
    this.pitch = 0; this.punchT = 1; this.wheel = 0; this.digitHeld = Array(10).fill(false);
    addEventListener('wheel', (e) => { this.wheel = Math.sign(e.deltaY); }, { passive: true });
    this.locked = false;
    addEventListener('keydown', (e) => { this.keys.add(e.code); if (e.code === 'Tab') e.preventDefault(); if (e.code === 'KeyF') this.punchT = 0; });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('mousedown', (e) => {
      if (e.target.closest && e.target.closest('button,input,summary,label')) return;
      if (!this.locked && canvas.requestPointerLock) canvas.requestPointerLock();
      if (e.button === 0) this.mouse.l = true; if (e.button === 2) this.mouse.r = true;
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.l = false; if (e.button === 2) this.mouse.r = false; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    addEventListener('mousemove', (e) => { if (this.locked) { this.mouse.dx += e.movementX; this.mouse.dy += e.movementY; } });
  }
  k(c) { return this.keys.has(c); }

  poll(f, dt) {
    const sens = 0.12;
    this.pitch = Math.max(-85, Math.min(85, this.pitch - this.mouse.dy * sens));
    f.turnDegrees = -this.mouse.dx * sens; f.turnAxis = 0;
    this.mouse.dx = this.mouse.dy = 0;
    f.headPos.set(0, 1.65, 0);
    f.headQuat.setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(this.pitch), 0, 0));
    f.move.set((this.k('KeyD') ? 1 : 0) - (this.k('KeyA') ? 1 : 0), (this.k('KeyW') ? 1 : 0) - (this.k('KeyS') ? 1 : 0));
    if (f.move.length() > 1) f.move.normalize();
    f.sprint = this.k('ShiftLeft') || this.k('ShiftRight');
    f.jump.set(this.k('Space')); f.dash.set(this.k('KeyE')); f.homing.set(this.k('KeyQ')); f.aButton.set(false); f.xButton.set(false); f.yButton.set(false);
    f.slide.set(this.k('KeyC')); f.debug.set(this.k('Tab')); f.dummy.set(this.k('KeyT'));
    f.glide = this.k('KeyV'); f.flip.set(this.k('KeyX')); f.command.set(false); f.traj.set(this.k('KeyZ')); f.armShot.set(this.k('KeyH')); f.nextChar.set(this.k('KeyK')); f.menu.set(this.k('Escape') || this.k('KeyM'));
    f.reflect.set(this.k('KeyN')); f.ride.set(this.k('KeyJ')); f.orbit.set(this.k('KeyU')); f.explode.set(this.k('KeyL')); f.swordNext.set(this.k('KeyB')); f.swordPrev.set(false);
    f.holsterGun.set(this.k('KeyI')); f.holsterSword.set(this.k('KeyO')); f.shieldBtn.set(this.k('KeyP')); f.grappleBtn.set(this.k('KeyY')); f.timeBtn.set(this.k('Backquote')); f.taunt.set(this.k('Enter'));
    f.weaponNext.set(this.wheel > 0); f.weaponPrev.set(this.wheel < 0); this.wheel = 0;
    f.weaponSlot = -1; for (let i = 0; i < 9; i++) if (this.k('Digit' + (i + 1)) && !this.digitHeld[i]) f.weaponSlot = i;
    if (this.k('Digit0') && !this.digitHeld[9]) f.weaponSlot = 9;
    for (let i = 0; i < 9; i++) this.digitHeld[i] = this.k('Digit' + (i + 1));
    this.digitHeld[9] = this.k('Digit0');

    this.punchT = Math.min(1, this.punchT + dt / 0.18);
    const ext = Math.sin(this.punchT * Math.PI) * 0.45;
    // keep the hand out briefly after release so letting go isn't read as a backwards throw
    if (this.mouse.r) this.reachHold = 0.25; else this.reachHold = Math.max(0, (this.reachHold || 0) - dt);
    const reach = this.mouse.r || this.reachHold > 0;
    const gripping = this.mouse.r;
    const lOff = reach ? new THREE.Vector3(-0.1, -0.1, -0.55) : new THREE.Vector3(-0.22, -0.28, -0.35 - ext);
    f.left.pos.copy(lOff).applyQuaternion(f.headQuat).add(f.headPos); f.left.quat.copy(f.headQuat); f.left.tracked = true;
    f.left.setAnalog(gripping || this.punchT < 1 ? 1 : 0, this.k('KeyG') ? 1 : 0);
    f.right.pos.set(0.22, -0.25, -0.4).applyQuaternion(f.headQuat).add(f.headPos); f.right.quat.copy(f.headQuat); f.right.tracked = true;
    f.right.setAnalog(this.k('KeyR') ? 1 : 0, this.locked && this.mouse.l ? 1 : 0);
  }
  pulse() {}
}
