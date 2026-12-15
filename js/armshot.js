// ARM SHOT: your fist rockets off your arm on a stretchy cartoon arm, flies out up to 18 m and snaps back.
//   - any bullet it touches (yours or the enemy's, any gun) is STOPPED dead and the bullet menu pops open
//   - an enemy it hits gets punched (and the fist comes back)
//   - a wall/floor it hits: CLANG, it comes back
// VR: make a full fist (grip + trigger) and punch hard. Desktop: H.
import * as THREE from '../vendor/three.module.min.js?v=12150609';
import * as P from './physics.js?v=12150609';
import { GEO, mesh, setColor } from './gfx.js?v=12150609';
import { active as projectiles } from './projectiles.js?v=12150609';
import { bodies } from './world.js?v=12150609';
import { fighters } from './combat.js?v=12150609';
import { impact } from './fx.js?v=12150609';
import { play } from './sfx.js?v=12150609';

const OUT_SPEED = 42, BACK_SPEED = 55, RANGE = 18, COOLDOWN = 0.55, R = 0.28;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class ArmShot {
  constructor(game, scene, hand) {
    this.game = game; this.hand = hand;
    this.state = 'idle'; this.ready = 0;
    this.pos = new THREE.Vector3(); this.dir = new THREE.Vector3(); this.dist = 0;
    this.fist = new THREE.Group(); this.fist.visible = false; scene.add(this.fist);
    this.glove = mesh(GEO.sphere, 0xffffff, { parent: this.fist }); this.glove.scale.setScalar(0.24);
    for (let i = 0; i < 4; i++) { const k = mesh(GEO.sphere, 0xffffff, { parent: this.fist }); k.scale.setScalar(0.07); k.position.set(-0.075 + i * 0.05, 0.05, -0.1); this.glove.userData['k' + i] = k; }
    this.cuff = mesh(GEO.cyl, 0xff3b6b, { parent: this.fist }); this.cuff.scale.set(0.2, 0.08, 0.2); this.cuff.rotation.x = Math.PI / 2; this.cuff.position.z = 0.11;
    this.flame = mesh(GEO.cone, 0xffa020, { parent: this.fist, emissive: 1, outline: false }); this.flame.scale.set(0.12, 0.3, 0.12); this.flame.rotation.x = -Math.PI / 2; this.flame.position.z = 0.3;
    this.arm = mesh(GEO.limb, 0xffffff, { parent: scene }); this.arm.visible = false;
    this.caught = 0;
  }

  setColors(glove, sleeve) {
    setColor(this.glove, glove); for (const c of this.fist.children) if (c !== this.cuff && c !== this.flame && c !== this.glove) setColor(c, glove);
    setColor(this.arm, sleeve);
  }

  fire(dir, now) {
    if (this.state !== 'idle' || now < this.ready) return false;
    this.hand.worldPos(this.pos); this.dir.copy(dir).normalize(); this.dist = 0; this.caught = 0;
    this.state = 'out'; this.fist.visible = this.arm.visible = true;
    play('whoosh', this.pos, 1); this.hand.pulse(1, 90);
    this.game.overdrive.register('armshot');
    return true;
  }

  tick(dt, now) {
    if (this.state === 'idle') return;
    const g = this.game, home = this.hand.worldPos(_a);
    if (this.state === 'out') {
      const step = OUT_SPEED * dt, n = Math.max(1, Math.ceil(step / 0.15));
      for (let i = 0; i < n && this.state === 'out'; i++) {
        this.pos.addScaledVector(this.dir, step / n); this.dist += step / n;
        this.hits(now);
      }
      if (this.dist >= RANGE) this.state = 'back';
    } else {
      const to = _b.copy(home).sub(this.pos), d = to.length();
      if (d < 0.35) { this.state = 'idle'; this.ready = now + COOLDOWN; this.fist.visible = this.arm.visible = false; this.hand.pulse(0.4, 30); play('grab', home, 0.5); return; }
      this.pos.addScaledVector(to.divideScalar(d), Math.min(d, BACK_SPEED * dt));
    }
    // visuals: fist faces where it's going, arm stretches from the hand to the fist
    const fwd = this.state === 'out' ? this.dir : _b.copy(home).sub(this.pos).normalize().negate();
    this.fist.position.copy(this.pos); this.fist.lookAt(_b.copy(this.pos).sub(fwd));
    this.flame.visible = this.state === 'out'; this.flame.scale.y = 0.25 + Math.random() * 0.15;
    const mid = _b.copy(home).add(this.pos).multiplyScalar(0.5), len = home.distanceTo(this.pos);
    this.arm.position.copy(mid); this.arm.scale.set(0.07, Math.max(0.01, len), 0.07);
    this.arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _b.copy(this.pos).sub(home).normalize());
  }

  hits(now) {
    const g = this.game, cmd = g.commander;
    // bullets: stop them dead -> bullet menu
    for (const p of projectiles) {
      if (!cmd.canTag(p) || (p.owner === g.player && p.age < 0.25)) continue;
      if (p.pos.distanceTo(this.pos) < R + p.radius) {
        cmd.tag(p, this.hand, this.caught ? 'STOPPED!' : 'ARM STOP!'); this.caught++;
        if (this.caught >= 3) { this.state = 'back'; return; }
      }
    }
    // fighters: punch
    for (const f of fighters) {
      if (f.team === g.player.team) continue;
      if (P.capsulePointDist(f.feet(), f.radius, f.height, this.pos) < R) {
        f.hit({ damage: 8 * (g.player.char ? g.player.char.punch : 1), base: 8, growth: 9, dir: this.dir.clone().add(new THREE.Vector3(0, 0.35, 0)).normalize(), point: this.pos.clone(), source: g.player });
        g.overdrive.register('hit'); this.hand.pulse(1, 120); this.state = 'back'; return;
      }
    }
    // props: knock them flying
    for (const b of bodies) {
      if (b.anchor || b.heldBy) continue;
      if (b.pos.distanceTo(this.pos) < R + 0.6) { b.vel.addScaledVector(this.dir, 14 / Math.max(1, b.mass / 4)); b.thrownTime = now; b.throwerTeam = g.player.team; play('punch', this.pos, 0.6); this.state = 'back'; return; }
    }
    // world: clang
    const hit = P.overlapSphere(this.pos, R * 0.6, (c) => !c.tags.projectile && !c.tags.body);
    if (hit) { impact(this.pos, 0xffffff, 'CLANG', 0.5); play('block', this.pos, 0.8); this.hand.pulse(0.7, 60); this.state = 'back'; }
  }
}
