// The collision world, ported 1:1 from js/physics.js. Boxes, upright cylinders and spheres; everything that moves is
// tested as a sphere. No PhysX: the web build and this one share the same rules, so movement feels the same in both.
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Ricochet
{
    public enum ColKind { Box, Cyl, Sphere }

    public sealed class Col
    {
        public ColKind kind;
        public Vector3 min, max;      // box
        public Vector3 c;             // cylinder (y unused) / sphere centre
        public float r, y0, y1;       // cylinder / sphere
        public Vector3 vel;
        public bool active = true, dynamic, removed;
        // tags
        public bool wallrun, lava, ice, skipGround, trigger, skipRay;
        public BoostPad pad; public Trampoline tramp; public Body body; public Projectile projectile; public Block block;
        public bool Rideable => projectile != null && projectile.cfg.canRide;
        internal int stamp;

        public Vector3 Center => kind == ColKind.Box ? (min + max) * 0.5f : kind == ColKind.Cyl ? new Vector3(c.x, (y0 + y1) * 0.5f, c.z) : c;
    }

    public struct Contact { public Col col; public Vector3 n; public float depth; }

    public sealed class SimPhysics
    {
        const float Cell = 16f;
        public readonly List<Col> colliders = new List<Col>();
        readonly List<Col> dynamic = new List<Col>();
        readonly Dictionary<long, List<Col>> grid = new Dictionary<long, List<Col>>();
        bool ready; int stamp = 1;

        static long Key(int x, int z) => ((long)x << 32) ^ (uint)z;
        static int F(float v) => (int)Math.Floor(v / Cell);

        public Col Add(Col c) { colliders.Add(c); if (ready) { c.dynamic = true; dynamic.Add(c); } return c; }
        public Col AddBox(Vector3 min, Vector3 max) => Add(new Col { kind = ColKind.Box, min = min, max = max });
        public Col AddCyl(float x, float z, float r, float y0, float y1) => Add(new Col { kind = ColKind.Cyl, c = new Vector3(x, 0, z), r = r, y0 = y0, y1 = y1 });
        public Col AddSphere(Vector3 c, float r) => Add(new Col { kind = ColKind.Sphere, c = c, r = r });
        public void Remove(Col c) { if (c == null) return; c.removed = true; c.active = false; colliders.Remove(c); dynamic.Remove(c); }

        /// <summary>Bucket everything that never moves. Rows run along -Z so contacts resolve in the same order as the web version.</summary>
        public void BuildGrid()
        {
            grid.Clear(); dynamic.Clear();
            foreach (var c in colliders)
            {
                if (c.dynamic || c.body != null) { c.dynamic = true; dynamic.Add(c); continue; }
                float x0, x1, z0, z1;
                if (c.kind == ColKind.Box) { x0 = c.min.x; x1 = c.max.x; z0 = -c.max.z; z1 = -c.min.z; }
                else { x0 = c.c.x - c.r; x1 = c.c.x + c.r; z0 = -c.c.z - c.r; z1 = -c.c.z + c.r; }
                for (int ix = F(x0); ix <= F(x1); ix++) for (int iz = F(z0); iz <= F(z1); iz++)
                {
                    long k = Key(ix, iz);
                    if (!grid.TryGetValue(k, out var b)) grid[k] = b = new List<Col>();
                    b.Add(c);
                }
            }
            ready = true;
        }

        /// <summary>Colliders that might touch a sphere. Fills the caller's list (nothing here allocates per frame).</summary>
        public void Query(Vector3 p, float r, List<Col> outList)
        {
            outList.Clear(); int s = ++stamp;
            for (int i = 0; i < dynamic.Count; i++) { var c = dynamic[i]; if (!c.removed) { c.stamp = s; outList.Add(c); } }
            int x0 = F(p.x - r), x1 = F(p.x + r), z0 = F(-p.z - r), z1 = F(-p.z + r);
            for (int ix = x0; ix <= x1; ix++) for (int iz = z0; iz <= z1; iz++)
            {
                if (!grid.TryGetValue(Key(ix, iz), out var b)) continue;
                for (int i = 0; i < b.Count; i++) { var c = b[i]; if (c.stamp != s && !c.dynamic && !c.removed) { c.stamp = s; outList.Add(c); } }
            }
        }

        void MarkDynamic(Col c) { if (!c.dynamic) { c.dynamic = true; if (ready) dynamic.Add(c); } }

        public void Translate(Col c, Vector3 d, float dt)
        {
            MarkDynamic(c);
            if (c.kind == ColKind.Box) { c.min += d; c.max += d; }
            else if (c.kind == ColKind.Cyl) { c.c.x += d.x; c.c.z += d.z; c.y0 += d.y; c.y1 += d.y; }
            else c.c += d;
            if (dt > 0) c.vel = d / dt;
        }

        static float Clamp(float v, float a, float b) => v < a ? a : v > b ? b : v;

        public static bool SphereContact(Col col, Vector3 p, float r, out Vector3 n, out float depth)
        {
            n = Vector3.up; depth = 0;
            if (!col.active) return false;
            if (col.kind == ColKind.Sphere)
            {
                Vector3 d = p - col.c; float d2 = d.sqrMagnitude, R = r + col.r;
                if (d2 >= R * R) return false;
                float l = Mathf.Sqrt(d2); if (l >= 1e-6f) n = d / l;
                depth = R - l; return true;
            }
            if (col.kind == ColKind.Box)
            {
                Vector3 mn = col.min, mx = col.max;
                float dx = p.x - Clamp(p.x, mn.x, mx.x), dy = p.y - Clamp(p.y, mn.y, mx.y), dz = p.z - Clamp(p.z, mn.z, mx.z), d2 = dx * dx + dy * dy + dz * dz;
                if (d2 >= r * r) return false;
                if (d2 > 1e-10f) { float d = Mathf.Sqrt(d2); n = new Vector3(dx / d, dy / d, dz / d); depth = r - d; return true; }
                float best = p.x - mn.x; n = Vector3.left;   // centre inside: leave through the nearest face
                if (mx.x - p.x < best) { best = mx.x - p.x; n = Vector3.right; }
                if (p.y - mn.y < best) { best = p.y - mn.y; n = Vector3.down; }
                if (mx.y - p.y < best) { best = mx.y - p.y; n = Vector3.up; }
                if (mx.z - p.z < best) { best = mx.z - p.z; n = Vector3.forward; }
                if (p.z - mn.z < best) { best = p.z - mn.z; n = Vector3.back; }
                depth = best + r; return true;
            }
            {
                float dx = p.x - col.c.x, dz = p.z - col.c.z, rd = Mathf.Sqrt(dx * dx + dz * dz);
                bool inR = rd < col.r, inY = p.y > col.y0 && p.y < col.y1;
                if (inR && inY)
                {
                    float top = col.y1 - p.y, bot = p.y - col.y0, side = col.r - rd;
                    if (top <= bot && top <= side) { n = Vector3.up; depth = top + r; }
                    else if (bot <= side) { n = Vector3.down; depth = bot + r; }
                    else { n = new Vector3(rd > 1e-6f ? dx / rd : 1, 0, rd > 1e-6f ? dz / rd : 0); depth = side + r; }
                    return true;
                }
                float s = inR ? 1 : col.r / rd;
                float ex = p.x - (col.c.x + dx * s), ey = p.y - Clamp(p.y, col.y0, col.y1), ez = p.z - (col.c.z + dz * s), d2 = ex * ex + ey * ey + ez * ez;
                if (d2 >= r * r) return false;
                float d = Mathf.Sqrt(d2);
                if (d >= 1e-6f) n = new Vector3(ex / d, ey / d, ez / d);
                depth = r - d; return true;
            }
        }

        readonly List<Col> resolveList = new List<Col>(64), overlapList = new List<Col>(64), rayList = new List<Col>(64);

        /// <summary>Push a sphere out of the world, collecting contacts if a list is given.</summary>
        public Vector3 Resolve(Vector3 p, float r, Predicate<Col> filter, List<Contact> contacts)
        {
            Query(p, r + 0.5f, resolveList);
            for (int i = 0; i < resolveList.Count; i++)
            {
                var col = resolveList[i];
                if (filter != null && !filter(col)) continue;
                if (SphereContact(col, p, r, out var n, out var depth)) { p += n * depth; contacts?.Add(new Contact { col = col, n = n, depth = depth }); }
            }
            return p;
        }

        public bool Overlap(Vector3 p, float r, Predicate<Col> filter, out Contact best)
        {
            best = default; float bd = -1;
            Query(p, r + 0.5f, overlapList);
            for (int i = 0; i < overlapList.Count; i++)
            {
                var col = overlapList[i];
                if (filter != null && !filter(col)) continue;
                if (SphereContact(col, p, r, out var n, out var depth) && depth > bd) { bd = depth; best = new Contact { col = col, n = n, depth = depth }; }
            }
            return bd >= 0;
        }

        public bool Raycast(Vector3 o, Vector3 dir, float max, Predicate<Col> filter, out Col col, out float dist, float step = 0.35f)
        {
            for (float t = step; t <= max; t += step)
            {
                Vector3 p = o + dir * t; Query(p, 0.1f, rayList);
                for (int i = 0; i < rayList.Count; i++)
                {
                    if (filter != null && !filter(rayList[i])) continue;
                    if (SphereContact(rayList[i], p, 0.05f, out _, out _)) { col = rayList[i]; dist = t; return true; }
                }
            }
            col = null; dist = max; return false;
        }
        public bool Raycast(Vector3 o, Vector3 dir, float max, Predicate<Col> filter, float step = 0.35f) => Raycast(o, dir, max, filter, out _, out _, step);

        public static float CapsuleDist(Vector3 feet, float radius, float height, Vector3 p)
        {
            float y = Clamp(p.y, feet.y + radius, feet.y + height - radius), dx = p.x - feet.x, dy = p.y - y, dz = p.z - feet.z;
            return Mathf.Sqrt(dx * dx + dy * dy + dz * dz) - radius;
        }
    }

    /// <summary>Small vector helpers with the exact three.js behaviour the movement code was tuned with.</summary>
    public static class Vec
    {
        public static Vector3 Flat(this Vector3 v) => new Vector3(v.x, 0, v.z);
        public static Vector3 WithY(this Vector3 v, float y) => new Vector3(v.x, y, v.z);
        public static float FlatLen(this Vector3 v) => Mathf.Sqrt(v.x * v.x + v.z * v.z);
        public static Vector3 Norm(this Vector3 v) { float l = v.magnitude; return l > 0 ? v / l : v; }
        public static Vector3 SetLen(this Vector3 v, float len) => v.Norm() * len;
        public static Vector3 ClampLen(this Vector3 v, float max) { float l = v.magnitude; return l > max ? v / l * max : v; }
        public static Vector3 OnPlane(this Vector3 v, Vector3 n) { float d = n.sqrMagnitude; return d < 1e-12f ? v : v - n * (Vector3.Dot(v, n) / d); }
        public static Vector3 Reflected(this Vector3 v, Vector3 n) => v - n * (2 * Vector3.Dot(v, n));

        public static Vector3 RotateTowards(Vector3 dir, Vector3 target, float maxAngle)
        {
            float den = Mathf.Sqrt(dir.sqrMagnitude * target.sqrMagnitude); if (den == 0) return dir;
            float ang = Mathf.Acos(Mathf.Clamp(Vector3.Dot(dir, target) / den, -1f, 1f));
            if (ang < 1e-5f) return dir;
            if (ang <= maxAngle) return target.SetLen(dir.magnitude);
            Vector3 ax = Vector3.Cross(dir, target); if (ax.sqrMagnitude < 1e-10f) ax = Vector3.up;
            ax = ax.Norm(); float c = Mathf.Cos(maxAngle), s = Mathf.Sin(maxAngle);          // Rodrigues
            return dir * c + Vector3.Cross(ax, dir) * s + ax * (Vector3.Dot(ax, dir) * (1 - c));
        }
        public static Vector3 MoveTowards(Vector3 v, Vector3 target, float maxDelta)
        {
            Vector3 d = target - v; float l = d.magnitude;
            return l <= maxDelta || l < 1e-6f ? target : v + d * (maxDelta / l);
        }
    }
}
