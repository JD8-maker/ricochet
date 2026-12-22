// A loaded map: collision + everything that moves or does something. Data comes from tools/unity-export (the web maps).
using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace Ricochet
{
    public sealed class BoostPad { public Vector3 pos, dir; public float speed; }
    public sealed class Trampoline
    {
        public Col col; public Vector3 normal, dir; public float launchSpeed, blend; public bool hasDir; public Mover mover; public Color32 color;
        public float lastLaunch = -99, squash = 1;
    }
    public sealed class Mover
    {
        public Vector3 origin, travel, pos, off, offVel; public float period, t, mass, spring, damp; public bool pushed;
        public Col[] cols; public int model; public Vector3 vel;
    }
    public sealed class Rail { public Vector3[] pts; public float[] cum; public float len; public Vector3 min, max; public Color32 color; public float until = float.PositiveInfinity; }
    public sealed class Gate { public Vector3 pos, n; public float r, dashSpeed, readyAt; }
    public sealed class LoopRoute
    {
        public Vector3 entry, exit, forward, lateral; public float radius, width, minSpeed, length; public Vector3[] pts;
        public Vector3 PointAt(float u) { float f = Mathf.Clamp01(u) * (pts.Length - 1); int i = Mathf.Min((int)f, pts.Length - 2); return Vector3.Lerp(pts[i], pts[i + 1], f - i); }
        public Vector3 TangentAt(float u) { float e = 0.004f; return (PointAt(Mathf.Min(1, u + e)) - PointAt(Mathf.Max(0, u - e))).Norm(); }
    }
    public sealed class Vault { public Vector3 pos; public int n, count; public float next; }
    public sealed class Block { public Col col; public Tower tower; public float hp = 20; }
    public sealed class Tower { public Color32 color; public List<Block> blocks = new List<Block>(); public bool dirty = true; }
    public sealed class Sign { public string text; public Vector3 pos; public float height; public Color32 color; }

    public sealed class Body
    {
        public string kind; public Col col; public Vector3 pos, vel, spin, half, home; public Quaternion rot = Quaternion.identity;
        public float radius, mass, bounce, seed, lastRelease = -99, thrownTime = -99; public bool floating, anchor, pullable, debris; public int thrownTeam = -1, model;
        public Fighter thrower; public object heldBy; public Vector3 target;
    }

    public enum TargetKind { Trampoline, Opponent, Projectile, Bounce, Anchor }
    public sealed class HomingPoint
    {
        public TargetKind kind; public float range = 30, bounceUp = 13, arriveRadius = 0.7f; public Vector3 fixedPos; public int model = -1;
        public Trampoline tramp; public Fighter fighter; public Projectile projectile; public Body body; public Col col;
        public bool Dead => (kind == TargetKind.Opponent && (fighter == null || !fighter.Alive)) || (kind == TargetKind.Projectile && (projectile == null || projectile.state != ProjState.Flying));
        public Vector3 Point()
        {
            switch (kind)
            {
                case TargetKind.Trampoline: return tramp.col.Center.WithY(tramp.col.y1 + 0.4f);
                case TargetKind.Opponent: return fighter.pos + Vector3.up;
                case TargetKind.Projectile: return projectile.pos + Vector3.up * projectile.Radius;
                case TargetKind.Anchor: return body.pos + Vector3.up * (body.half.y + 0.3f);
                default: return fixedPos;
            }
        }
    }

    public struct MeshData { public Vector3[] pos, nor; public Color32[] col; public int[] idx; }

    public sealed class SimWorld
    {
        public const float Gravity = 22f, FallMul = 1.25f;
        public string id, name, blurb; public Vector3 spawn, dummySpawn;
        public float grav = 1, killY = -30, speedMul = 1; public bool slick, bouncy, turbo; public float recoilMul = 1;
        public Color32 skyTop, skyHorizon, skyBottom, sunColor; public Vector3 sunDir; public float sunSize, sunGlow, fogNear, fogFar;
        public readonly SimPhysics phys = new SimPhysics();
        public readonly List<Mover> movers = new List<Mover>(); public readonly List<Trampoline> tramps = new List<Trampoline>();
        public readonly List<Rail> rails = new List<Rail>(); public readonly List<Gate> gates = new List<Gate>(); public readonly List<LoopRoute> loops = new List<LoopRoute>();
        public readonly List<Vault> vaults = new List<Vault>(); public readonly List<Body> bodies = new List<Body>(); public readonly List<BoostPad> pads = new List<BoostPad>();
        public readonly List<HomingPoint> homing = new List<HomingPoint>(); public readonly List<Tower> towers = new List<Tower>();
        public readonly List<Vector3> districts = new List<Vector3>(); public readonly List<Sign> signs = new List<Sign>();
        public readonly List<MeshData> chunks = new List<MeshData>(), models = new List<MeshData>();
        public float now;

        // ---------------------------------------------------------------- loading
        public static Vector3 V(BinaryReader r) => new Vector3(r.ReadSingle(), r.ReadSingle(), r.ReadSingle());
        public static Color32 C(BinaryReader r) { byte a = r.ReadByte(), b = r.ReadByte(), c = r.ReadByte(); return new Color32(a, b, c, 255); }
        public static MeshData ReadMesh(BinaryReader r)
        {
            int vn = r.ReadInt32(), n = r.ReadInt32(); var m = new MeshData { pos = new Vector3[vn], nor = new Vector3[vn], col = new Color32[vn], idx = new int[n] };
            for (int i = 0; i < vn; i++)
            {
                m.pos[i] = V(r);
                float a = r.ReadSByte() / 127f, b = r.ReadSByte() / 127f, c = r.ReadSByte() / 127f; r.ReadSByte(); m.nor[i] = new Vector3(a, b, c);
                byte R = r.ReadByte(), G = r.ReadByte(), B = r.ReadByte(), A = r.ReadByte(); m.col[i] = new Color32(R, G, B, A);
            }
            if (vn < 65536) for (int i = 0; i < n; i++) m.idx[i] = r.ReadUInt16(); else for (int i = 0; i < n; i++) m.idx[i] = r.ReadInt32();
            return m;
        }

        public static SimWorld Load(byte[] data)
        {
            var w = new SimWorld(); using var r = new BinaryReader(new MemoryStream(data));
            if (r.ReadString() != "RICOMAP" || r.ReadInt32() != 2) throw new Exception("Not a RICOCHET map (re-run tools/unity-export).");
            w.id = r.ReadString(); w.name = r.ReadString(); w.blurb = r.ReadString(); w.spawn = V(r); w.dummySpawn = V(r); w.grav = r.ReadSingle(); w.killY = r.ReadSingle();
            w.skyTop = C(r); w.skyHorizon = C(r); w.skyBottom = C(r); w.sunDir = V(r); w.sunColor = C(r); w.sunSize = r.ReadSingle(); w.sunGlow = r.ReadSingle(); w.fogNear = r.ReadSingle(); w.fogFar = r.ReadSingle();
            int n = r.ReadInt32(); var cols = new Col[n];
            for (int i = 0; i < n; i++)
            {
                var c = new Col { kind = (ColKind)r.ReadByte() };
                if (c.kind == ColKind.Box) { c.min = V(r); c.max = V(r); }
                else if (c.kind == ColKind.Cyl) { float x = r.ReadSingle(), z = r.ReadSingle(); c.c = new Vector3(x, 0, z); c.r = r.ReadSingle(); c.y0 = r.ReadSingle(); c.y1 = r.ReadSingle(); }
                else { c.c = V(r); c.r = r.ReadSingle(); }
                int f = r.ReadByte(); c.wallrun = (f & 1) != 0; c.lava = (f & 2) != 0; c.ice = (f & 4) != 0; c.skipGround = (f & 8) != 0; c.trigger = (f & 16) != 0; c.skipRay = (f & 64) != 0;
                if ((f & 32) != 0) { c.pad = new BoostPad { dir = V(r), speed = r.ReadSingle() }; c.pad.pos = c.Center.WithY(c.max.y - 0.08f); w.pads.Add(c.pad); }
                cols[i] = c; w.phys.Add(c);
            }
            n = r.ReadInt32();
            for (int i = 0; i < n; i++)
            {
                var m = new Mover { origin = V(r), travel = V(r), period = r.ReadSingle(), t = r.ReadSingle(), mass = r.ReadSingle(), spring = r.ReadSingle(), damp = r.ReadSingle() };
                m.pos = m.origin; m.cols = new Col[r.ReadInt32()]; for (int k = 0; k < m.cols.Length; k++) m.cols[k] = cols[r.ReadInt32()];
                w.movers.Add(m);
            }
            n = r.ReadInt32();
            for (int i = 0; i < n; i++)
            {
                var t = new Trampoline { col = cols[r.ReadInt32()], normal = V(r), launchSpeed = r.ReadSingle(), hasDir = r.ReadByte() != 0, dir = V(r), blend = r.ReadSingle() };
                int m = r.ReadInt32(); if (m >= 0) t.mover = w.movers[m]; t.color = C(r); t.col.tramp = t; w.tramps.Add(t);
                w.homing.Add(new HomingPoint { kind = TargetKind.Trampoline, tramp = t, col = t.col, bounceUp = 13, arriveRadius = 1 });
            }
            n = r.ReadInt32(); for (int i = 0; i < n; i++) { var p = new Vector3[r.ReadInt32()]; for (int k = 0; k < p.Length; k++) p[k] = V(r); w.rails.Add(MakeRail(p)); }
            n = r.ReadInt32(); for (int i = 0; i < n; i++) w.gates.Add(new Gate { pos = V(r), n = V(r), r = r.ReadSingle(), dashSpeed = r.ReadSingle() });
            n = r.ReadInt32();
            for (int i = 0; i < n; i++)
            {
                var l = new LoopRoute { entry = V(r), exit = V(r), forward = V(r), lateral = V(r), radius = r.ReadSingle(), width = r.ReadSingle(), minSpeed = r.ReadSingle(), length = r.ReadSingle() };
                l.pts = new Vector3[r.ReadInt32()]; for (int k = 0; k < l.pts.Length; k++) l.pts[k] = V(r); w.loops.Add(l);
            }
            n = r.ReadInt32(); for (int i = 0; i < n; i++) { var v = new Vault { pos = V(r), n = r.ReadInt32() }; w.vaults.Add(v); }
            n = r.ReadInt32();
            for (int i = 0; i < n; i++)
            {
                var b = new Body { kind = r.ReadString(), col = cols[r.ReadInt32()], pos = V(r) }; b.home = b.pos; b.half = V(r); b.radius = r.ReadSingle(); b.mass = r.ReadSingle(); b.bounce = r.ReadSingle(); b.seed = i * 1.7f;
                int f = r.ReadByte(); b.floating = (f & 1) != 0; b.anchor = (f & 2) != 0; b.pullable = (f & 4) != 0; b.debris = (f & 8) != 0; b.col.body = b; w.bodies.Add(b);
            }
            n = r.ReadInt32(); int firstMapPoint = w.homing.Count;
            for (int i = 0; i < n; i++)
            {
                var h = new HomingPoint { kind = r.ReadByte() == 0 ? TargetKind.Bounce : TargetKind.Anchor, fixedPos = V(r), range = r.ReadSingle(), bounceUp = r.ReadSingle(), arriveRadius = r.ReadSingle() };
                int c = r.ReadInt32(), b = r.ReadInt32(); if (c >= 0) h.col = cols[c]; if (b >= 0) { h.body = w.bodies[b]; h.col = h.body.col; } w.homing.Add(h);
            }
            n = r.ReadInt32();
            for (int i = 0; i < n; i++)
            {
                var t = new Tower { color = C(r) }; int k = r.ReadInt32();
                for (int j = 0; j < k; j++) { int c = r.ReadInt32(); if (c < 0) continue; var b = new Block { col = cols[c], tower = t }; cols[c].block = b; t.blocks.Add(b); }
                w.towers.Add(t);
            }
            n = r.ReadInt32(); for (int i = 0; i < n; i++) w.districts.Add(V(r));
            n = r.ReadInt32(); for (int i = 0; i < n; i++) w.signs.Add(new Sign { text = r.ReadString(), pos = V(r), height = r.ReadSingle(), color = C(r) });
            n = r.ReadInt32(); for (int i = 0; i < n; i++) w.chunks.Add(ReadMesh(r));
            n = r.ReadInt32(); for (int i = 0; i < n; i++) w.models.Add(ReadMesh(r));
            foreach (var m in w.movers) m.model = r.ReadInt32(); foreach (var b in w.bodies) b.model = r.ReadInt32(); for (int i = firstMapPoint; i < w.homing.Count; i++) w.homing[i].model = r.ReadInt32();
            if (r.BaseStream.Position != r.BaseStream.Length) throw new Exception("Map " + w.id + " has leftover bytes: exporter and loader disagree.");
            w.phys.BuildGrid(); return w;
        }

        // ---------------------------------------------------------------- rails
        public static Rail MakeRail(Vector3[] pts)
        {
            var r = new Rail { pts = pts, cum = new float[pts.Length], min = pts[0], max = pts[0] };
            for (int i = 1; i < pts.Length; i++) { r.cum[i] = r.cum[i - 1] + Vector3.Distance(pts[i], pts[i - 1]); r.min = Vector3.Min(r.min, pts[i]); r.max = Vector3.Max(r.max, pts[i]); }
            r.len = r.cum[pts.Length - 1]; r.min -= Vector3.one * 1.2f; r.max += Vector3.one * 1.2f; return r;
        }
        static int Seg(Rail r, float s) { int lo = 0, hi = r.cum.Length - 1; while (hi - lo > 1) { int m = (lo + hi) >> 1; if (r.cum[m] <= s) lo = m; else hi = m; } return lo; }
        public static Vector3 RailPoint(Rail r, float s) { s = Mathf.Clamp(s, 0, r.len); int i = Seg(r, s); float g = r.cum[i + 1] - r.cum[i]; if (g == 0) g = 1; return r.pts[i] + (r.pts[i + 1] - r.pts[i]) * ((s - r.cum[i]) / g); }
        public static Vector3 RailTangent(Rail r, float s) { int i = Seg(r, Mathf.Clamp(s, 0, r.len)); return (r.pts[i + 1] - r.pts[i]).Norm(); }
        public Rail NearestRail(Vector3 p, float maxD, Rail skip, out float bestS, out Vector3 bestP)
        {
            Rail best = null; float bd = maxD; bestS = 0; bestP = p;
            foreach (var r in rails)
            {
                if (r == skip || p.x < r.min.x || p.x > r.max.x || p.y < r.min.y || p.y > r.max.y || p.z < r.min.z || p.z > r.max.z) continue;
                for (int i = 0; i < r.pts.Length - 1; i++)
                {
                    Vector3 a = r.pts[i], ab = r.pts[i + 1] - a; float L2 = ab.sqrMagnitude, t = L2 > 0 ? Mathf.Clamp01(Vector3.Dot(p - a, ab) / L2) : 0;
                    Vector3 q = a + ab * t; float d = Vector3.Distance(q, p);
                    if (d < bd) { bd = d; best = r; bestS = r.cum[i] + Mathf.Sqrt(L2) * t; bestP = q; }
                }
            }
            return best;
        }

        // ---------------------------------------------------------------- per frame
        public Vector3 TrampolineLaunch(Trampoline t, Vector3 vIn, bool jumpHeld)
        {
            Vector3 n = t.normal, surf = t.mover != null ? t.mover.vel : Vector3.zero, rel = vIn - surf; float dn = Vector3.Dot(rel, n), into = Mathf.Max(0, -dn);
            Vector3 tangent = rel - n * dn; float outSpeed = Mathf.Min(Mathf.Max(t.launchSpeed, into) * (jumpHeld ? 1.35f : 1.05f), 60);
            Vector3 m = tangent * 1.15f + n * outSpeed;
            if (t.hasDir) { float mag = Mathf.Max(outSpeed, m.magnitude); m = Vector3.LerpUnclamped(m.Norm(), t.dir, t.blend).Norm() * mag; }
            t.lastLaunch = now; t.squash = 0; return m + surf;
        }

        public void PushMover(Mover m, Vector3 impulse) { m.pushed = true; m.offVel = (m.offVel + impulse / m.mass).ClampLen(30); }

        public void Tick(float dt, float time)
        {
            now = time;
            foreach (var m in movers)
            {
                if (!m.pushed && m.travel.sqrMagnitude == 0) continue;
                m.t += dt; Vector3 prev = m.pos;
                if (m.pushed) { m.offVel = (m.offVel - m.off * (m.spring * dt)) * Mathf.Max(0, 1 - m.damp * dt); m.off += m.offVel * dt; }
                m.pos = m.origin + m.travel * Mathf.Sin(m.t * Mathf.PI * 2 / m.period) + m.off;
                Vector3 d = m.pos - prev; m.vel = d / dt; foreach (var c in m.cols) phys.Translate(c, d, dt);
            }
            foreach (var t in tramps) if (t.squash < 1) t.squash = Mathf.Min(1, t.squash + dt / 0.35f);
            for (int i = rails.Count - 1; i >= 0; i--) if (rails[i].until < now) rails.RemoveAt(i);
        }

        public bool BreakBlock(Block b, float dmg)
        {
            if (b == null || b.col.removed) return false;
            b.hp -= dmg; if (b.hp > 0) return false;
            phys.Remove(b.col); b.tower.blocks.Remove(b); b.tower.dirty = true; return true;
        }

        public static bool Solid(Col c) => c.projectile == null && c.pad == null && !c.trigger;
        public static bool NotProjectile(Col c) => c.projectile == null;
        public static readonly Predicate<Col> SolidFilter = Solid, NotProjectileFilter = NotProjectile;
    }
}
