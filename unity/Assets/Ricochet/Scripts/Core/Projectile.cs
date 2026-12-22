// Bullets. Every one of them can bounce, be caught, be swatted, blow up or (some) be ridden. Ported from js/projectiles.js.
using System;
using UnityEngine;

namespace Ricochet
{
    public enum ProjState { Flying, Held, Dead }

    public sealed class Projectile
    {
        public GunDef cfg; public Vector3 pos, prev, vel; public Quaternion spin = Quaternion.identity; public int team, bounces; public Fighter owner, shooter, guide, lastHit; public ProjState state;
        public float age, rideTime, heldTime, charge, bonus = 1, turn = 8, guideSpeed, lastHitT = -99, lastTouch = -99, portalT, riderSeen = -99, vortexUntil, orbitUntil, orbitA; public int moves; public Motor rider; public Col deck; public HomingPoint point; public Action onReturn;
        readonly Match m;
        public float Radius => cfg.radius * (1 + charge * 0.5f);
        public bool Ridden => rider != null && m.now - riderSeen < 0.15f;
        public bool InVortex => vortexUntil > 0;

        public Projectile(Match match, GunDef c, Vector3 p, Vector3 v, Fighter from)
        {
            m = match; cfg = c; pos = prev = p; vel = v; owner = shooter = from; team = from != null ? from.team : -1; bonus = from != null ? from.fireBonus : 1;
            if (c.canRide) Deck();
            if (c.canRide || c.explode > 0) { point = new HomingPoint { kind = TargetKind.Projectile, projectile = this, col = deck, bounceUp = 11, arriveRadius = c.radius + 0.3f }; m.world.homing.Add(point); }
        }
        void Deck() { deck = new Col { kind = ColKind.Cyl, projectile = this, dynamic = true }; Sync(); m.world.phys.Add(deck); }
        /// <summary>Heavy and exploding shots can be steered once, the rest twice.</summary>
        public bool Steerable => state == ProjState.Flying && !InVortex && !Ridden && orbitUntil == 0 && moves < (cfg.explode > 0 || cfg.vortex || cfg.fuse ? 1 : 2);
        public void MakeBoard() { if (cfg.canRide) return; cfg = cfg.Board(); Deck(); }
        void Sync() { if (deck == null) return; float r = Radius; deck.c = new Vector3(pos.x, 0, pos.z); deck.y0 = pos.y - r; deck.y1 = pos.y + r; deck.r = r; deck.vel = state == ProjState.Flying ? vel : Vector3.zero; deck.active = state == ProjState.Flying; }

        public void Despawn() { if (state == ProjState.Dead) return; state = ProjState.Dead; if (deck != null) m.world.phys.Remove(deck); if (point != null) m.world.homing.Remove(point); }
        public void Pop() { if (state == ProjState.Dead) return; if (cfg.explode > 0) { m.Explode(this, cfg.explode); Despawn(); return; } Fx.Word(pos, null, cfg.shotColor, 0.5f); Fx.Sound("pop", pos, 0.3f); Despawn(); }

        public void MarkRidden(Motor r) { rider = r; riderSeen = m.now; owner = r; team = r.team; }
        public void OnRidden(Motor r, Vector3 wish, float dt)
        {
            MarkRidden(r); Vector3 dir = vel.Flat(); dir = dir.sqrMagnitude > 0.01f ? dir.Norm() : r.HeadFlat(); if (wish.sqrMagnitude > 0.01f) dir = Vec.RotateTowards(dir, wish.Norm(), cfg.steer * dt).Flat().Norm();
            float spd = vel.FlatLen(), y = vel.y; spd += (cfg.rideSpeed - spd) * Mathf.Min(1, 3 * dt);
            if (cfg.fly) { float look = r.HeadForward.y, want = Mathf.Abs(look) < 0.12f ? 0 : Mathf.Clamp(look, -0.8f, 0.7f) * cfg.rideSpeed; y += (want - y) * Mathf.Min(1, 3.5f * dt); }
            vel = new Vector3(dir.x * spd, y, dir.z * spd);
        }

        public void Tick(float dt)
        {
            float now = m.now; if (state == ProjState.Held) { heldTime += dt; Sync(); return; } if (state != ProjState.Flying) return;
            age += dt; bool ridden = Ridden; if (ridden) rideTime += dt;
            if (InVortex) { TickVortex(dt); return; }
            if (orbitUntil > 0)
            {   // ORBIT: a guard bullet. It circles you, bonks whoever gets close, then flies where you are looking
                var o = owner as Motor; if (o == null || !o.Alive) { orbitUntil = 0; return; } orbitA += 5.5f * dt; prev = pos; Vector3 at = o.Center + new Vector3(Mathf.Cos(orbitA) * 1.7f, 0.25f, Mathf.Sin(orbitA) * 1.7f); vel = ((at - pos) * 14).ClampLen(45); pos += vel * dt; if (HitFighters()) return; Sync();
                if (now < orbitUntil) return; orbitUntil = 0; Throw(m.AimAssist(pos, o.HeadForward, 9, o.team) * Mathf.Max(30, cfg.speed), o); Fx.Word(pos, "GO!", cfg.shotColor, 0.8f); Fx.Sound("whoosh", pos, 0.7f); return;
            }
            if ((!ridden && age > cfg.lifetime) || rideTime > cfg.rideMax) { if (cfg.vortex) StartVortex(); else Pop(); return; }
            if (pos.sqrMagnitude > 420 * 420) { Despawn(); return; }
            if (cfg.boomerang && age > 0.42f && owner != null)
            {
                Vector3 to = owner.Center - pos; float d = to.magnitude; if (d < 1.1f) { onReturn?.Invoke(); Fx.Sound("catch", pos, 0.5f); Despawn(); return; }
                vel = Vector3.Lerp(vel, to / d * cfg.speed * 1.1f, Mathf.Min(1, 3.2f * dt));
            }
            else if (guide != null && guide.Alive) { Vector3 to = guide.Center - pos; vel = Vec.RotateTowards(vel, to.Norm() * vel.magnitude, turn * dt); if (guideSpeed > 0) vel = vel.SetLen(Mathf.Min(guideSpeed, vel.magnitude + 60 * dt)); }
            else if (!ridden && !cfg.fuse && age > 0.06f) Assist(dt);
            if (!ridden) vel.y -= cfg.gravity * dt; else if (!cfg.fly) vel.y -= vel.y * Mathf.Min(1, 10 * dt);
            prev = pos; int steps = Mathf.Clamp(Mathf.CeilToInt(vel.magnitude * dt / Mathf.Max(0.05f, Radius * 0.8f)), 1, 60); float s = dt / steps;
            for (int i = 0; i < steps && state == ProjState.Flying && !InVortex; i++) { pos += vel * s; if (HitFighters()) return; HitWorld(); }
            if (state != ProjState.Flying) return; Sync(); spin = Quaternion.AngleAxis(vel.magnitude * dt * 40, Vector3.up) * spin;
            if (cfg.fly && ridden && rider.board == this) { riderSeen = now; rider.pos = pos + Vector3.up * (Radius + 0.02f); rider.vel = vel; }
        }

        // a gentle nudge toward whoever you were obviously aiming at (10 degree cone)
        void Assist(float dt)
        {
            float bestA = 10 * Mathf.Deg2Rad; Vector3 best = default; float sp = vel.magnitude; if (sp < 1) return; Vector3 dir = vel / sp;
            foreach (var f in m.fighters) { if (!f.Alive || f.team == team) continue; Vector3 to = f.Center - pos; float d = to.magnitude; if (d > 45 || d < 0.5f) continue; float a = Mathf.Acos(Mathf.Clamp(Vector3.Dot(dir, to / d), -1, 1)); if (a < bestA) { bestA = a; best = to / d; } }
            if (best != default) vel = Vec.RotateTowards(vel, best * sp, 1.2f * dt);
        }

        bool HitFighters()
        {
            foreach (var f in m.fighters)
            {
                if (f.team == team || !f.Alive || SimPhysics.CapsuleDist(f.pos, f.radius, f.height, pos) >= Radius) continue;
                if (cfg.vortex) { StartVortex(); return true; } if (cfg.explode > 0) { m.Explode(this, cfg.explode); Despawn(); return true; }
                if (cfg.pierce && lastHit == f && m.now - lastHitT < 0.6f) continue;
                bool ridden = Ridden; float gain = 1 + bounces * cfg.bounceGain, mul = (1 + charge) * bonus;
                f.TakeHit(new Hit(cfg.damage * mul * gain * (ridden ? 1.5f : 1), (cfg.baseKb * (1 + charge * 0.5f) + 4) * Mathf.Sqrt(gain), cfg.growth, vel.Norm(), pos, owner) { kbScale = cfg.kbScale });
                if (ridden) { rider.vel.y += 9; Fx.Word(pos, "RAMMED!", cfg.shotColor, 1.1f); }
                if (cfg.pierce) { lastHit = f; lastHitT = m.now; continue; }
                Despawn(); return true;
            }
            return false;
        }

        void HitWorld()
        {
            if (!m.world.phys.Overlap(pos, Radius, SimWorld.SolidFilter, out var h)) return;
            if (cfg.vortex) { StartVortex(); return; } if (cfg.explode > 0 && !cfg.fuse) { m.Explode(this, cfg.explode); Despawn(); return; }
            if (h.col.block != null && !cfg.fuse && m.world.BreakBlock(h.col.block, cfg.damage * (1 + charge) * 1.4f)) m.BlockBroke(h.col);
            if (h.col.body != null && !h.col.body.anchor) h.col.body.vel += vel * (0.6f / Mathf.Max(1, h.col.body.mass));
            if (h.col.tramp != null || bounces < cfg.maxBounces)
            {
                pos += h.n * (h.depth + 0.01f); if (Vector3.Dot(vel, h.n) < 0) vel = vel.Reflected(h.n) * (h.col.tramp != null ? 1.3f : cfg.restitution);
                if (cfg.maxSpeed > 0) vel = vel.ClampLen(cfg.maxSpeed); bounces++; if (h.col.tramp != null) h.col.tramp.squash = 0;
                Fx.Word(pos, null, cfg.shotColor, 0.35f); Fx.Sound("block", pos, 0.15f); return;
            }
            Pop();
        }

        void StartVortex() { vortexUntil = m.now + 2.6f; vel = Vector3.zero; Fx.Word(pos, "VORTEX!", cfg.shotColor, 1.3f); Fx.Sound("orb", pos, 1); }
        void TickVortex(float dt)
        {
            foreach (var f in m.fighters) { if (!f.Alive || f == owner && Vector3.Distance(f.pos, pos) < 3) continue; Vector3 to = pos - f.Center; float d = to.magnitude; if (d > 13 || d < 0.3f) continue; float pull = (f.isBoss ? 12 : 46) * (1 - d / 13) + 10; f.vel += to / d * (pull * dt); if (f.team != team) f.vel *= Mathf.Max(0, 1 - 1.2f * dt); }
            foreach (var b in m.world.bodies) { if (b.anchor) continue; Vector3 to = pos - b.pos; float d = to.magnitude; if (d < 13 && d > 0.3f) b.vel += to / d * (60 * (1 - d / 13) * dt); }
            foreach (var p in m.shots) if (p != this && p.state == ProjState.Flying && !p.InVortex) { Vector3 to = pos - p.pos; float d = to.magnitude; if (d < 9 && d > 0.3f) p.vel += to / d * (70 * dt); }
            if (m.now > vortexUntil) { m.Explode(this, 5.5f); Despawn(); }
        }

        // ---- hands
        public void Grab() { state = ProjState.Held; heldTime = 0; guide = null; rider = null; lastTouch = m.now; Sync(); }
        public void Throw(Vector3 v, Fighter by) { state = ProjState.Flying; vel = v; prev = pos; owner = by; team = by.team; age = 0; lastTouch = m.now; guide = null; lastHit = null; bonus = Mathf.Max(bonus, 1.25f); Sync(); }
    }
}
