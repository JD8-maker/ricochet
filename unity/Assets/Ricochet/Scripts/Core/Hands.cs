// Two physical hands. Swing = punch or slash, grip = catch bullets, grab props, or hang off the world and climb.
using System.Collections.Generic;
using UnityEngine;

namespace Ricochet
{
    public sealed class Blade
    {
        public string id, name, desc; public float reach, dmg, cd, kb, stun, len, width; public Color32 color, guard; public bool head;
        static Color32 H(int h) => new Color32((byte)(h >> 16), (byte)(h >> 8), (byte)h, 255);
        static Blade B(string id, string n, float reach, float dmg, float cd, float kb, float stun, float len, float w, int c, int g, string d, bool head = false) => new Blade { id = id, name = n, reach = reach, dmg = dmg, cd = cd, kb = kb, stun = stun, len = len, width = w, color = H(c), guard = H(g), desc = d, head = head };
        public static readonly Blade[] All = {
            null,
            B("katana", "KATANA", 1, 1, 0.42f, 1, 0, 0.78f, 0.055f, 0xd7e7f0, 0xd3aa55, "balanced, long reach"),
            B("greatsword", "GREATSWORD", 1.45f, 1.65f, 0.8f, 1.6f, 0, 1.25f, 0.11f, 0x9aa3b0, 0x5a4a3a, "slow, huge reach, launches"),
            B("daggers", "DAGGER", 0.5f, 0.6f, 0.16f, 0.5f, 0, 0.36f, 0.045f, 0xc8ffd8, 0x2a6a4a, "tiny, stupid fast combos"),
            B("flamebrand", "FLAMEBRAND", 1, 1.25f, 0.5f, 1.1f, 0, 0.82f, 0.07f, 0xff6a1a, 0x3a1a10, "hits harder, gives you boost"),
            B("zapsaber", "ZAP SABER", 1.1f, 0.85f, 0.45f, 0.4f, 0.55f, 0.9f, 0.04f, 0x66e0ff, 0x222233, "stuns on hit: free follow-ups"),
            B("hammer", "WARHAMMER", 0.9f, 1.9f, 0.95f, 2.1f, 0.25f, 0.7f, 0.05f, 0x8a8f9a, 0x6b4428, "heavy head, home-run swings", true),
        };
    }

    public sealed class HandSim
    {
        public readonly bool left; public Vector3 pos, prevPos, vel; public Quaternion rot = Quaternion.identity; public HandInput input; public Blade blade;
        public Projectile proj; public Body body; public Col climb; public bool anchored; public float swingUntil; public Vector3 lastSwing;
        readonly Match m; Motor P => m.player; readonly Vector3[] hp = new Vector3[5]; readonly float[] ht = new float[5]; int hi, hn;
        Vector3 local, bodyLocal; Quaternion bodyRot; float gripT = -99, ready, chargeT; bool charged; Body pulling;
        public HandSim(Match match, bool isLeft) { m = match; left = isLeft; }
        public Vector3 Fwd => rot * Vector3.forward;
        public bool Holding => proj != null || body != null || climb != null;
        public bool Charged => charged;
        public Vector3 Tip => pos + Fwd * (blade != null ? blade.len * 1.25f * blade.reach : 0);
        void Buzz(float a, float s) => Fx.Haptic(left, a, s);

        public void Tick(HandInput h, float dt)
        {
            float now = m.now; input = h; prevPos = hn > 0 ? pos : P.ToWorld(h.pos); pos = P.ToWorld(h.pos); rot = P.RigRot * h.rot;
            // speed is measured inside the play space, so running at somebody is not a punch
            hi = (hi + 1) % 5; hp[hi] = P.RigRot * h.pos; ht[hi] = now; hn = Mathf.Min(5, hn + 1); int o = hn < 5 ? (hi - hn + 1 + 5) % 5 : (hi + 1) % 5; float span = now - ht[o]; vel = span > 1e-4f ? (hp[hi] - hp[o]) / span : Vector3.zero;
            if (vel.magnitude > 2.5f) lastSwing = vel.Norm(); if (h.grip.Pressed) gripT = now;
            if (proj != null) { TickProj(); return; }
            if (body != null) { TickBody(); if (body != null && !anchored) Melee(); return; }
            if (climb != null) { P.AddAnchorDelta(climb.Center + local - pos); if (!h.grip.Held || climb.removed) Drop(); return; }
            if (h.grip.Held && vel.magnitude < 2.2f && TryCatch()) return;
            if (h.grip.Pressed && TryGrab()) return;
            Swat();
            if (h.grip.Held && left && h.trigger.Held) { chargeT += dt; if (chargeT > 0.6f && !charged) { charged = true; Buzz(0.7f, 0.12f); Fx.Word(pos, "CHARGED!", new Color32(255, 210, 58, 255), 0.65f); } } else { chargeT = 0; if (!h.grip.Held) charged = false; }
            if (h.grip.Held || blade != null) Melee(); if (h.grip.Held) Pull(); else pulling = null;
        }

        public void Drop()
        {
            if (climb != null) { climb = null; P.EndAnchor(); }
            if (body != null) { if (anchored) P.EndAnchor(); else { body.heldBy = null; body.vel = (vel * 1.25f + P.vel * 0.6f).ClampLen(50); body.thrownTime = body.lastRelease = m.now; body.thrownTeam = P.team; body.thrower = P; body.spin = Vector3.Cross(Vector3.up, vel) * 2; } body = null; anchored = false; }
            if (proj != null) { if (proj.state == ProjState.Held) proj.Throw(ThrowVel(proj), P); proj = null; }
            pulling = null;
        }

        // ---- bullets
        bool TryCatch()
        {
            Projectile best = null; float bd = 1e9f;
            foreach (var p in m.shots) { if (p.state != ProjState.Flying || p.InVortex || !p.cfg.canCatch || p.Ridden || m.now - p.lastTouch < 0.2f || (p.owner == P && p.age < 0.25f)) continue; float d = SegDist(p.prev, p.pos, pos + Fwd * 0.05f); if (d < 0.32f + p.Radius * 0.5f + p.vel.magnitude * 0.008f && d < bd) { bd = d; best = p; } }
            if (best == null) return false; proj = best; best.Grab(); Buzz(0.9f, 0.1f); Fx.Word(pos, "CATCH!", best.cfg.shotColor, 0.8f); Fx.Sound("catch", pos); m.Style(12, "catch"); return true;
        }
        Vector3 ThrowVel(Projectile p)
        {
            Vector3 aim = Fwd; float hs = vel.magnitude; if (hs > 2 && Vector3.Dot(vel, aim) > 0.3f * hs) aim = Vector3.Lerp(aim, vel / hs, 0.6f).Norm(); aim = m.AimAssist(pos, aim, 8, P.team);
            return aim * Mathf.Clamp(hs * 3, p.cfg.speed * 1.1f, p.cfg.speed * 1.8f) + P.vel * 0.5f;
        }
        void TickProj()
        {
            var p = proj; if (p.state != ProjState.Held) { proj = null; return; } p.pos = pos + Fwd * (0.05f + p.Radius * 0.8f); p.charge = p.cfg.id == "orb" ? Mathf.Min(1, p.heldTime / 1.5f) : 0;
            if (input.grip.Held && p.heldTime < 4) return; proj = null;
            if (p.cfg.canRide && Fwd.y < -0.6f) { p.pos = P.pos - Vector3.up * p.Radius; p.Throw(P.HeadFlat() * Mathf.Max(p.cfg.rideSpeed, P.vel.FlatLen()), P); P.RideNow(p); Fx.Word(p.pos, "SURF!", p.cfg.shotColor, 0.9f); m.Style(15, "surf"); }
            else { p.Throw(ThrowVel(p), P); Fx.Sound("whoosh", pos, 0.6f); m.Style(8, "redirect"); }
            Buzz(0.6f, 0.06f);
        }
        void Swat()
        {
            float hs = vel.magnitude; if (hs < 2.2f) return; Vector3 dir = vel / hs, tip = Tip;
            foreach (var p in m.shots)
            {
                if (p.state != ProjState.Flying || p.InVortex || !p.cfg.canReflect || p.Ridden || p.team == P.team || m.now - p.lastTouch < 0.2f) continue;
                if (Mathf.Min(SegDist(p.prev, p.pos, pos), SegDist(pos, tip, p.pos)) > 0.24f + p.Radius) continue;
                if (p.shooter != null) { Vector3 to = (p.shooter.Center - p.pos).Norm(); if (Vector3.Dot(dir, to) > 0.5f) dir = to; }
                p.Throw(m.AimAssist(p.pos, dir, 8, P.team) * Mathf.Max(p.vel.magnitude * 1.25f, hs * 4), P); Buzz(1, 0.08f); Fx.Word(pos, "SWAT!", p.cfg.shotColor, 0.9f); Fx.Sound("swat", pos); m.Style(10, "redirect");
            }
        }

        // ---- the world: props, ledges, walls
        bool TryGrab()
        {
            Body best = null; float bd = 0.55f; foreach (var b in m.world.bodies) { float d = b.anchor || b.mass > 25 ? (SimPhysics.SphereContact(b.col, pos, 0.18f, out _, out _) ? 0 : 9) : Vector3.Distance(b.pos, pos) - b.radius; if (d < bd) { bd = d; best = b; } }
            if (best != null) { Hold(best); return true; }
            if (!m.world.phys.Overlap(pos, 0.15f, c => c.tramp == null && c.projectile == null && c.body == null && c.pad == null && !c.trigger && !c.lava, out var hit)) return false;
            climb = hit.col; local = pos - climb.Center; P.BeginAnchor(); P.onEvent("climb"); Buzz(0.6f, 0.04f); Fx.Sound("grab", pos, 0.5f); return true;
        }
        void Hold(Body b)
        {
            pulling = null; body = b; anchored = b.anchor || b.mass > 25; if (anchored) { local = pos - b.pos; P.BeginAnchor(); }
            else { if (b.heldBy is HandSim other && other != this) other.body = null; b.heldBy = this; Quaternion inv = Quaternion.Inverse(rot); bodyLocal = inv * (b.pos - pos); bodyRot = inv * b.rot; }
            Buzz(0.5f, 0.05f); Fx.Sound("grab", pos, 0.6f);
        }
        void TickBody()
        {
            if (anchored) P.AddAnchorDelta(body.pos + local - pos); else { body.target = pos + rot * bodyLocal; body.rot = rot * bodyRot; }
            if (!input.grip.Held) Drop();
        }
        void Pull()
        {
            if (m.now - gripT < 0.25f || vel.magnitude > 1.5f) { pulling = null; return; }
            if (pulling == null) { if (m.world.phys.Raycast(pos, Fwd, 18, c => c.projectile == null && !c.skipRay && !c.trigger, out var c2, out _, 0.4f) && c2.body != null && c2.body.pullable && c2.body.heldBy == null) pulling = c2.body; if (pulling == null) return; }
            Vector3 to = pos - pulling.pos; pulling.vel = Vector3.Lerp(pulling.vel, to.Norm() * 12, 0.5f); pulling.lastRelease = m.now; if (to.magnitude < 0.6f) Hold(pulling);
        }

        // ---- hitting people. Only a real swing counts
        void Melee()
        {
            float hs = vel.magnitude, now = m.now; bool sword = blade != null || (body != null && body.kind == "sword"); if (hs < (sword ? 1.6f : 2f) || now < ready) return;
            var B = blade; float reach = sword ? (B != null ? B.len * 1.25f * B.reach : 1f) : 0, pad = (sword ? 0.18f : 0.22f) + m.flatReach; Vector3 a = pos, b = pos + Fwd * reach;
            if (sword) swingUntil = now + 0.2f;
            foreach (var f in m.fighters)
            {
                if (f == P || f.team == P.team || !f.Alive) continue; float d = 9; Vector3 at = a; for (int i = 0; i <= 4; i++) { Vector3 q = Vector3.Lerp(a, b, i / 4f); float k = Mathf.Min(SimPhysics.CapsuleDist(f.pos, f.radius, f.height, q), SimPhysics.CapsuleDist(f.pos, f.radius, f.height, Vector3.Lerp(prevPos, q, 0.5f))); if (k < d) { d = k; at = q; } if (!sword) break; }
                if (d > pad) continue; Vector3 dir = Vector3.Lerp(vel / hs, (f.Center - P.Center).Norm(), 0.4f).Norm();
                float dmg = sword ? Mathf.Min(6 + hs * 1.25f, 16) * (B != null ? B.dmg : 1) : Mathf.Min(3 + hs * 1.2f, 12); if (P.def.special == "sword") dmg *= 1.1f; dmg *= P.def.punch * P.fireBonus * (charged ? (sword ? 1.85f : 2.5f) : 1) * (P.Dashing ? 1.2f : 1);
                if (f.TakeHit(new Hit(dmg, (sword ? 7 : 6) + hs * 0.6f + (charged ? 8 : 0), 9, dir, at, P, true) { kbScale = B != null ? B.kb : 1 }))
                { if (B != null && B.stun > 0) f.Stun(B.stun); if (B != null && B.id == "flamebrand") P.AddBoost(15); P.AddBoost(6); m.HitStop(charged ? 0.09f : 0.04f); m.Style(14, "melee"); P.onEvent("landed"); }
                Buzz(1, 0.09f); ready = now + (B != null ? B.cd : 0.35f); charged = false; chargeT = 0; return;
            }
            if (m.world.phys.Overlap(sword ? b : a, 0.2f, c => c.block != null, out var hit)) { if (m.world.BreakBlock(hit.col.block, 12)) m.BlockBroke(hit.col); Buzz(0.8f, 0.06f); ready = now + 0.3f; }
        }
        public static float SegDist(Vector3 a, Vector3 b, Vector3 p) { Vector3 ab = b - a; float l = ab.sqrMagnitude, t = l > 1e-8f ? Mathf.Clamp01(Vector3.Dot(p - a, ab) / l) : 0; return Vector3.Distance(a + ab * t, p); }
    }
}
