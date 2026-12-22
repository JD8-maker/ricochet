// The player's gun hand: 22 guns, ammo that refills itself, grapple rope, portals, homemade rails and homemade walls.
using System.Collections.Generic;
using UnityEngine;

namespace Ricochet
{
    public sealed class Built { public Col col; public Vector3 center, size; public Color32 color; public float born, until; public Trampoline tramp; public HomingPoint point; }
    public sealed class Portal { public Vector3 pos, n; public bool blue; }

    public sealed class Arsenal
    {
        readonly Match m; Motor P => m.player; public readonly List<GunDef> owned = new List<GunDef>(); public GunDef current;
        readonly Dictionary<string, float> ammo = new Dictionary<string, float>(), regen = new Dictionary<string, float>();
        public Vector3 muzzle, aim; public bool hooked; public Vector3 hookPoint; public Fighter hookFighter, yanked; Col hookCol; Vector3 hookLocal; float yankUntil, next, press, orbReady, nextBurst; int burst; bool charging;
        public readonly Portal[] portals = new Portal[2]; int nextPortal; public readonly List<Built> built = new List<Built>();
        public Arsenal(Match match) { m = match; }
        public float Ammo(GunDef g) => g == null ? 0 : g.ammo > 1e6f ? 999 : ammo.TryGetValue(g.id, out float a) ? a : g.ammo;
        public float OrbCharge => charging && m.now >= orbReady ? Mathf.Clamp01((m.now - press - 0.4f) / 0.6f) : 0;

        public void Reset(bool all)
        {
            Clear(); owned.Clear(); ammo.Clear(); if (all) { foreach (var g in m.guns) if (g.id != "orb") owned.Add(g); }
            else { owned.Add(m.Gun("blaster")); owned.Add(m.Gun("grapple")); if (P.def.special == "shell") { owned.Add(m.Gun("magnum")); owned.Add(m.Gun("bomb")); } }
            current = P.def.special == "shell" ? m.Gun("magnum") : owned[0];
        }
        public void Give(string id) { var g = m.Gun(id); if (!owned.Contains(g)) owned.Add(g); ammo[id] = g.ammo; Select(g); }
        public void Select(GunDef g) { if (g == null || g == current) return; Unhook(); charging = false; burst = 0; current = g; next = m.now + 0.15f; Fx.Sound("ui", P.pos, 0.5f); }
        public void Cycle(int d) { if (owned.Count > 0) Select(owned[(owned.IndexOf(current) + d + owned.Count) % owned.Count]); }
        public void Clear() { Unhook(); foreach (var b in built) Unbuild(b); built.Clear(); portals[0] = portals[1] = null; yanked = null; burst = 0; charging = false; }

        public void Tick(HandSim hand, float dt)
        {
            float now = m.now; aim = hand.Fwd; muzzle = hand.pos + aim * 0.25f + hand.rot * Vector3.up * 0.04f;
            float mul = P.def.special == "reload" || P.def.id == "bastion" ? 2 : 1;
            foreach (var g in owned) if (g.ammo < 1e6f && ammo.TryGetValue(g.id, out float a) && a < g.ammo) { regen.TryGetValue(g.id, out float t); t += dt * mul; if (t >= g.regen) { t = 0; ammo[g.id] = a + 1; } regen[g.id] = t; }
            TickYank(dt); TickWorld();
            if (hand.Holding || !P.Alive) { Unhook(); charging = false; return; } if (current == null) return;
            var trig = hand.input.trigger; if (current.id == "grapple") { TickGrapple(trig, dt); return; } if (current.id == "blaster") { TickBlaster(trig); return; }
            if (!(current.auto ? trig.Held : trig.Pressed) || now < next) return;
            if (Ammo(current) < 1) { next = now + 0.25f; Fx.Sound("block", muzzle, 0.3f); return; }
            next = now + current.cooldown; if (current.ammo < 1e6f) { ammo[current.id] = Ammo(current) - 1; regen[current.id] = 0; } Fire(current);
        }

        void TickBlaster(ButtonState t)
        {
            float now = m.now; if (t.Pressed) { charging = true; press = now; burst = 3; nextBurst = now; }
            if (burst > 0 && now >= nextBurst) { burst--; nextBurst = now + 0.07f; Shoot(current, Spread(aim, 0.04f)); Fx.Sound("pew", muzzle, 0.5f); Fx.Haptic(false, 0.3f, 0.03f); }
            if (!charging || !t.Released) return; charging = false; if (now - press < 0.4f || now < orbReady) return;
            var orb = m.Gun("orb"); var p = Shoot(orb, aim); p.pos += aim * orb.radius; p.charge = OrbSize(now - press); orbReady = now + 1.2f; Fx.Sound("orb", muzzle, 1); Fx.Haptic(false, 0.8f, 0.12f); P.Recoil(aim, 4, 7);
        }
        static float OrbSize(float held) => Mathf.Clamp01((held - 0.4f) / 1.2f) * 0.5f;
        Vector3 Spread(Vector3 d, float s) => (d + new Vector3((float)m.rng.NextDouble() - 0.5f, (float)m.rng.NextDouble() - 0.5f, (float)m.rng.NextDouble() - 0.5f) * s).Norm();
        Projectile Shoot(GunDef g, Vector3 d) => m.Spawn(g, muzzle, d * g.speed + P.vel * 0.5f, P);

        public void Fire(GunDef g)
        {
            Vector3 d = aim, side = Vector3.Cross(Vector3.up, d).Norm(); Fx.Haptic(false, 0.7f, 0.08f); m.Style(2, "gun");
            switch (g.id)
            {
                case "shotgun": for (int i = 0; i < 9; i++) Shoot(g, Spread(d, 0.24f)); Fx.Sound("punch", muzzle, 1); Fx.Word(muzzle, null, g.color, 0.6f); break;
                case "bouncer": Shoot(g, (d + Vector3.up * 0.06f).Norm()); Fx.Sound("boing", muzzle, 0.6f); break;
                case "spindrive": { var p = Shoot(g, d); float run = P.vel.FlatLen(); if (run > 8) p.vel += d * Mathf.Min(12, (run - 8) * 0.55f); Fx.Sound("boing", muzzle, 0.8f); Fx.Word(muzzle, "SPIN!", g.color, 0.6f); break; }
                case "boomerang": { var p = Shoot(g, (d + side * 0.25f).Norm()); p.onReturn = () => ammo["boomerang"] = Mathf.Min(g.ammo, Ammo(g) + 1); Fx.Sound("whoosh", muzzle, 0.9f); break; }
                case "bomb": { var p = Shoot(g, (d + Vector3.up * (d.y < -0.5f ? 0 : 0.22f)).Norm()); p.vel.y -= Mathf.Min(0, P.vel.y * 0.5f); Fx.Sound("whoosh", muzzle, 0.6f); break; }
                case "flamer": Shoot(g, Spread(d, 0.18f)); Fx.Sound("pop", muzzle, 0.25f); break;
                case "stinger": Shoot(g, Spread(d, 0.04f)); Fx.Sound("pew", muzzle, 0.35f); break;
                case "swarm": { var t = m.AimTarget(P, muzzle, d, 60, 0.6f); for (int i = 0; i < 4; i++) { var p = Shoot(g, (d + side * ((i - 1.5f) * 0.35f) + Vector3.up * 0.25f).Norm()); p.guide = t; p.turn = 2.2f + i * 0.4f; } Fx.Word(muzzle + d, t != null ? "LOCKED!" : null, g.color, 0.6f); Fx.Sound("whoosh", muzzle, 0.8f); break; }
                case "clasher": Clash(g, d); break; case "railmaker": MakeRail(g, d); break; case "portal": MakePortal(d); break;
                case "waveboard": { Vector3 f = d.Flat(); f = f.sqrMagnitude < 0.01f ? P.HeadFlat() : f.Norm(); if (P.surfing) P.board?.Pop(); if (P.Grounded) P.pos += Vector3.up * 0.5f; var p = m.Spawn(g, P.pos, f * Mathf.Max(g.rideSpeed, P.vel.FlatLen()), P); P.RideNow(p); Fx.Word(P.pos + f * 2 + Vector3.up, "COWABUNGA!", g.color, 1); Fx.Sound("whoosh", P.pos, 1); m.Style(10, "surf"); break; }
                case "yanker": Yank(g, d); break; case "bricklayer": Build(d); break;
                default: Shoot(g, d); Fx.Sound(g.explode > 0 ? "whoosh" : "pew", muzzle, 1); break;
            }
            if (g.recoilAir > 0 || g.recoilGround > 0) P.Recoil(d, g.recoilGround, g.recoilAir);
        }

        // ---- grapple: you go to them
        void TickGrapple(ButtonState t, float dt)
        {
            if (t.Pressed && !hooked) { hookFighter = m.AimTarget(P, muzzle, aim, 40, 0.97f, true); if (hookFighter != null) { hooked = true; hookCol = null; Fx.Sound("grab", muzzle, 0.8f); hookFighter.TakeHit(new Hit(1, 0, 0, aim, hookFighter.Center, P) { kbScale = 0 }); }
                else if (m.world.phys.Raycast(muzzle, aim, 48, SimWorld.SolidFilter, out hookCol, out float d, 0.3f)) { hooked = true; hookLocal = muzzle + aim * d - hookCol.Center; Fx.Sound("grab", muzzle, 0.8f); } else Fx.Sound("block", muzzle, 0.3f); if (hooked) { P.onEvent("grapple"); m.Style(4, "grapple"); } }
            if (hooked && !t.Held) { Unhook(); return; } if (!hooked) return;
            Vector3 c = P.Center;
            if (hookFighter != null)
            {
                if (!hookFighter.Alive) { Unhook(); return; } hookPoint = hookFighter.Center; Vector3 r = hookPoint - c; float d = r.magnitude; r /= Mathf.Max(d, 0.01f);
                if (d < 1.65f + hookFighter.radius) { if (m.duel.TryStart(hookFighter)) { Unhook(); return; } P.vel = (P.vel + r * Mathf.Max(0, 7 - Vector3.Dot(P.vel, r))).ClampLen(40); P.vel.y = Mathf.Max(P.vel.y, 4.5f); Fx.Word(hookPoint, "ZIP!", current.color, 0.8f); Unhook(); return; }
                P.Launch(P.vel); P.vel += r * ((38 + d * 0.65f) * dt); float al = Vector3.Dot(P.vel, r); if (al < 0) P.vel -= r * (al * Mathf.Min(1, 7 * dt)); P.vel = P.vel.ClampLen(38); P.vel.y += 10 * dt; return;
            }
            if (hookCol == null || hookCol.removed) { Unhook(); return; } hookPoint = hookCol.Center + hookLocal; Vector3 to = hookPoint - c; float dist = to.magnitude; if (dist < 1.6f) { P.vel.y = Mathf.Max(P.vel.y, 5); Unhook(); return; } to /= dist;
            if (P.state != MoveState.Air) P.Launch(P.vel + Vector3.up * 2); float along = Vector3.Dot(P.vel, to); if (along < 0) P.vel -= to * (along * Mathf.Min(1, 5 * dt)); P.vel = (P.vel + to * ((34 + dist * 0.5f) * dt)).ClampLen(42); P.vel.y += 12 * dt;
        }
        public void Unhook() { hooked = false; hookFighter = null; hookCol = null; }

        // ---- yanker: they come to you
        void Yank(GunDef g, Vector3 d)
        {
            var f = m.AimTarget(P, muzzle, d, 42, 0.93f, true); if (f == null || f.isBoss) { Fx.Word(muzzle + d * 4, f != null ? "TOO FAT!" : "MISS", g.color, 0.6f); return; }
            yanked = f; yankUntil = m.now + 1.3f; f.TakeHit(new Hit(2, 0, 0, d, f.Center, P) { kbScale = 0 }); f.stunUntil = m.now + 0.5f; Fx.Word(f.Center, "C'MERE!", g.color, 1.1f); Fx.Sound("grab", f.pos, 1);
        }
        void TickYank(float dt)
        {
            var f = yanked; if (f == null) return; if (m.now > yankUntil || !f.Alive) { yanked = null; return; } Vector3 to = P.Center - f.Center; float d = to.magnitude;
            if (d < 2.3f) { yanked = null; f.vel = f.vel * 0.15f + Vector3.up * 3; if (!m.duel.TryStart(f)) { f.Stun(0.9f); Fx.Word(f.Center, "GOTCHA!", new Color32(255, 225, 77, 255), 0.9f); } return; }
            f.stunUntil = m.now + 0.15f; f.vel = to * (Mathf.Min(34, 16 + d) / d) + Vector3.up * 2.5f; f.grounded = false;
        }
        void Clash(GunDef g, Vector3 d)
        {
            var t = m.AimTarget(P, muzzle, d, 26, 0.85f, true); var p = Shoot(g, d); if (t == null) { Fx.Word(muzzle + d * 3, "NO LOCK", g.color, 0.55f); Fx.Sound("pew", muzzle, 0.6f); return; }
            p.guide = t; p.guideSpeed = 42; Vector3 to = t.Center - P.Center; float dist = to.magnitude; to /= dist; float want = Mathf.Min(22, 9 + dist * 0.5f), has = Vector3.Dot(P.vel, to); if (has < want) P.Launch(P.vel + to * (want - has)); Fx.Word(t.Center, "CLOSING!", g.color, 0.8f); Fx.Sound("whoosh", muzzle, 0.7f);
        }

        // ---- guns that make stuff
        void MakeRail(GunDef g, Vector3 d)
        {
            Vector3 end = m.world.phys.Raycast(muzzle, d, 45, SimWorld.SolidFilter, out _, out float dist, 0.5f) ? muzzle + d * (dist - 1.2f) + Vector3.up : muzzle + d * 30, start = P.pos + d.Flat().Norm() * 0.8f + Vector3.up * 0.35f, mid = (start + end) * 0.5f; mid.y = Mathf.Max(mid.y, Mathf.Max(start.y, end.y) + Vector3.Distance(start, end) * 0.08f);
            var pts = new Vector3[17]; for (int i = 0; i < 17; i++) { float t = i / 16f; pts[i] = Vector3.Lerp(Vector3.Lerp(start, mid, t), Vector3.Lerp(mid, end, t), t); } var r = SimWorld.MakeRail(pts); r.until = m.now + 7; r.color = g.color; m.world.rails.Add(r); int own = 0; for (int i = m.world.rails.Count - 1; i >= 0; i--) if (m.world.rails[i].until < 1e9f && ++own > 3) m.world.rails.RemoveAt(i); Fx.Sound("orb", start, 0.7f); Fx.Word(start, "RAIL!", g.color, 0.8f);
        }
        void MakePortal(Vector3 d)
        {
            if (!m.world.phys.Raycast(muzzle, d, 70, SimWorld.SolidFilter, out var col, out float dist, 0.25f)) { Fx.Word(muzzle + d * 2, "NO SURFACE", new Color32(255, 85, 85, 255), 0.5f); return; }
            Vector3 p = muzzle + d * dist; if (!SimPhysics.SphereContact(col, p, 0.4f, out var n, out _)) n = -d; bool blue = nextPortal == 0; portals[nextPortal] = new Portal { pos = p - d * 0.3f + n * 0.06f, n = n, blue = blue }; nextPortal = 1 - nextPortal; Fx.Sound("orb", p, 0.8f); Fx.Word(p, blue ? "BLUE PORTAL" : "ORANGE PORTAL", blue ? new Color32(77, 195, 255, 255) : new Color32(255, 154, 60, 255), 0.6f);
        }
        static readonly Color32[] Paint = { new Color32(255, 184, 77, 255), new Color32(255, 143, 107, 255), new Color32(127, 214, 255, 255), new Color32(183, 240, 122, 255) };
        void Build(Vector3 d)
        {
            Vector3 f = d.Flat(); f = f.sqrMagnitude < 1e-4f ? P.HeadFlat() : f.Norm(); bool falling = !P.Grounded; Color32 c = Paint[built.Count % 4]; var ph = m.world.phys;
            if (d.y < -0.5f && falling) { Add(P.pos + Vector3.down * 0.35f, new Vector3(3, 0.35f, 3), c, "SAVED!"); P.vel.y = Mathf.Max(P.vel.y, 0); }
            else if (d.y < -0.5f)
            {
                Vector3 at = P.pos + f * 2.6f; if (!ph.Raycast(at + Vector3.up * 1.5f, Vector3.down, 4, SimWorld.SolidFilter, out _, out float dist, 0.2f)) { Fx.Word(at, "NO FLOOR", new Color32(255, 85, 85, 255), 0.6f); return; }
                at.y += 1.5f - dist; var col = ph.AddCyl(at.x, at.z, 1.3f, at.y, at.y + 0.35f); var t = new Trampoline { col = col, normal = Vector3.up, launchSpeed = 21, color = c }; col.tramp = t; m.world.tramps.Add(t); var h = new HomingPoint { kind = TargetKind.Trampoline, tramp = t, col = col, arriveRadius = 1 }; m.world.homing.Add(h);
                built.Add(new Built { col = col, center = at + Vector3.up * 0.17f, size = new Vector3(2.6f, 0.35f, 2.6f), color = c, born = m.now, until = m.now + 14, tramp = t, point = h }); Fx.Word(at + Vector3.up, "SPRING!", c, 0.8f);
            }
            else if (d.y > 0.35f) Add(P.pos + d * 7 + Vector3.up * 0.6f, new Vector3(3.4f, 0.35f, 3.4f), c, "STEP!");
            else { float k = ph.Raycast(P.Center, f, 5, SimWorld.SolidFilter, out _, out float dist, 0.3f) ? Mathf.Max(1.4f, dist - 0.5f) : 4.5f; bool x = Mathf.Abs(f.x) > Mathf.Abs(f.z); Add(P.pos + f * k + Vector3.up * 1.65f, new Vector3(x ? 0.4f : 4.6f, 3.3f, x ? 4.6f : 0.4f), c, "WALL!"); }
            while (built.Count > 8) { Unbuild(built[0]); built.RemoveAt(0); } Fx.Sound("grab", P.pos, 0.9f);
        }
        void Add(Vector3 c, Vector3 s, Color32 col, string word)
        {
            foreach (var f in m.fighters) if (f != P && f.Alive && Mathf.Abs(f.pos.x - c.x) < s.x / 2 + 0.4f && Mathf.Abs(f.pos.z - c.z) < s.z / 2 + 0.4f && f.pos.y + 1.8f > c.y - s.y / 2 && f.pos.y < c.y + s.y / 2) { Fx.Word(f.Center + Vector3.up, "IN THE WAY", new Color32(255, 85, 85, 255), 0.6f); return; }
            built.Add(new Built { col = m.world.phys.AddBox(c - s / 2, c + s / 2), center = c, size = s, color = col, born = m.now, until = m.now + 14 }); Fx.Word(c + Vector3.up * s.y * 0.5f, word, col, 0.8f);
        }
        void Unbuild(Built b) { m.world.phys.Remove(b.col); if (b.tramp != null) { m.world.tramps.Remove(b.tramp); m.world.homing.Remove(b.point); } }

        void TickWorld()
        {
            for (int i = built.Count - 1; i >= 0; i--) if (m.now > built[i].until) { Unbuild(built[i]); built.RemoveAt(i); }
            if (portals[0] == null || portals[1] == null) return; Vector3 c = P.Center;
            for (int k = 0; k < 2; k++)
            {
                var a = portals[k]; var b = portals[1 - k];
                if (m.now > portalT && Vector3.Distance(c, a.pos) < 1.3f) { float sp = Mathf.Max(P.vel.magnitude, 12); P.pos = b.pos + b.n * 1.4f - Vector3.up * P.height * 0.5f; Vector3 v = b.n * sp; if (b.n.y > -0.5f) v.y = Mathf.Max(v.y, 3); P.Launch(v); portalT = m.now + 0.45f; Fx.Sound("whoosh", b.pos, 1); Fx.Word(b.pos + b.n * 2, "PORTAL!", new Color32(255, 255, 255, 255), 0.8f); return; }
                foreach (var p in m.shots) if (p.state == ProjState.Flying && m.now > p.portalT && Vector3.Distance(p.pos, a.pos) < 1.1f) { p.pos = p.prev = b.pos + b.n * 0.8f; p.vel = b.n * p.vel.magnitude; p.portalT = m.now + 0.4f; }
            }
        }
        float portalT;
    }
}
