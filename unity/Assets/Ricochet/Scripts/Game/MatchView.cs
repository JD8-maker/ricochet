// Draws everything in a match that isn't the map: fighters, your hands, bullets, rings, guns on the floor, ropes, portals,
// things you built, the storm, comic words. Small stuff is packed into a few meshes rebuilt every frame, so draw calls stay low.
using System.Collections.Generic;
using UnityEngine;

namespace Ricochet
{
    public sealed class MatchView
    {
        readonly Match m; readonly Transform root; public readonly GameObject go; readonly Dictionary<Fighter, FighterView> people = new Dictionary<Fighter, FighterView>(); FighterView legs; readonly bool vr;
        readonly Geo solid = new Geo(), flat = new Geo(), ringGeo = new Geo { useSpin = true }; readonly Mesh solidMesh, flatMesh, looseMesh; readonly List<Page> pages = new List<Page>(); readonly Dictionary<Ring, Page> where = new Dictionary<Ring, Page>(); readonly HashSet<Ring> alive = new HashSet<Ring>(); readonly List<Ring> gone = new List<Ring>(); int ringStamp = -1;
        readonly Dictionary<Pickup, (GameObject g, bool cake)> loot = new Dictionary<Pickup, (GameObject, bool)>(); GameObject gunGo, bladeGo; GunDef gunShown; Blade bladeShown; readonly Mesh cake, kit; Vector3 eye, right, up;
        sealed class Page { public readonly List<Ring> rings = new List<Ring>(); public Mesh mesh; public GameObject go; public bool dirty; }
        struct Bit { public Vector3 p, v; public Color32 c; public float life, max, size; } readonly List<Bit> bits = new List<Bit>(400);
        sealed class Word { public Label l; public Vector3 p; public float born = -9, life, size; public bool combo; } readonly Word[] words = new Word[22]; int nextWord; float recoil;
        static readonly Color32 Gold = new Color32(255, 205, 40, 255), White = new Color32(255, 255, 255, 255), Blue = new Color32(77, 163, 255, 255), Orange = new Color32(255, 154, 46, 255), Green = new Color32(77, 255, 136, 255), Red = new Color32(255, 70, 90, 255), Teal = new Color32(77, 255, 210, 255);

        public MatchView(Match match, bool isVr)
        {
            m = match; vr = isVr; go = new GameObject("Match"); root = go.transform; solidMesh = solid.Push(null); flatMesh = flat.Push(null); looseMesh = ringGeo.Push(null); Art.Show(Art.Node("solid", root), solidMesh, Art.Toon, Art.Ink); Art.Show(Art.Node("flat", root), flatMesh, Art.Flat); Art.Show(Art.Node("loose rings", root), looseMesh, Art.Spin);
            foreach (var f in m.fighters) if (f != m.player) { var v = new FighterView(f.def, root); people[f] = v; bool foe = f.team != m.player.team; v.Tag(f.label, m.mode == Mode.Team ? foe ? (Color)Red : (Color)Teal : Color.white); } legs = new FighterView(m.player.def, root, false, true);
            for (int i = 0; i < words.Length; i++) { words[i] = new Word { l = new Label("word", root, 0.5f, TextAnchor.MiddleCenter, true) }; words[i].l.On(false); }
            cake = new Geo().Tube(Vector3.down * 0.22f, Vector3.zero, 0.17f, 0.25f, 10, Art.Inked(new Color32(190, 120, 70, 255))).Ball(Vector3.up * 0.08f, new Vector3(0.29f, 0.2f, 0.29f), Quaternion.identity, Art.Inked(new Color32(255, 140, 190, 255))).Ball(Vector3.up * 0.31f, Vector3.one * 0.07f, Quaternion.identity, Art.Inked(Red)).Bake("cupcake");
            kit = new Geo().Box(Vector3.zero, new Vector3(0.6f, 0.45f, 0.4f), Art.Inked(White)).Box(Vector3.zero, new Vector3(0.34f, 0.12f, 0.42f), Art.Glow(Green)).Box(Vector3.zero, new Vector3(0.12f, 0.34f, 0.42f), Art.Glow(Green)).Bake("medkit"); m.onBlockBroke += OnBlock; m.onPound += OnPound; Fx.OnWord += OnWord;
        }
        public void Dispose() { Fx.OnWord -= OnWord; m.onBlockBroke -= OnBlock; m.onPound -= OnPound; Art.Kill(go); Art.Kill(solidMesh); Art.Kill(flatMesh); Art.Kill(looseMesh); Art.Kill(cake); Art.Kill(kit); foreach (var s in swordMesh.Values) Art.Kill(s); foreach (var p in pages) Art.Kill(p.mesh); }

        // ---------------------------------------------------------------- things that pop
        void OnBlock(Col c) => Burst(c.Center, new Color32(230, 230, 240, 255), 6, 7, 0.22f);
        public void Burst(Vector3 p, Color32 c, int n, float speed, float size) { for (int i = 0; i < n && bits.Count < 380; i++) { float l = Random.Range(0.35f, 0.8f); bits.Add(new Bit { p = p, v = Random.onUnitSphere * speed * Random.Range(0.4f, 1.1f) + Vector3.up * speed * 0.35f, c = c, life = l, max = l, size = size * Random.Range(0.6f, 1.2f) }); } }
        void OnWord(Vector3 p, string text, Color32 c, float size)
        {
            Burst(p, c, Mathf.RoundToInt(4 + size * 7), 3 + size * 4, 0.05f + size * 0.03f); if (string.IsNullOrEmpty(text)) return; bool combo = text.EndsWith("COMBO!"); if (combo) foreach (var o in words) if (o.combo && m.now - o.born < o.life && (o.p - p).sqrMagnitude < 9) { o.p = p + Vector3.up * 0.2f; o.born = m.now - o.life * 0.25f; o.l.Set(text, c); return; } var w = words[nextWord]; nextWord = (nextWord + 1) % words.Length;
            w.p = p + new Vector3(Random.Range(-0.2f, 0.2f), 0.2f, 0); w.born = m.now; w.life = 0.7f + size * 0.25f; w.size = size; w.combo = combo; w.l.Set(text, c); w.l.On(true);
        }

        // ---------------------------------------------------------------- each frame
        public void Tick(Transform cam, float dt)
        {
            eye = cam.position; right = cam.right; up = cam.up; solid.Clear(); flat.Clear(); float now = m.now; var P = m.player;
            foreach (var kv in people) kv.Value.Follow(kv.Key, now, dt, eye); foreach (var f in m.fighters) if (f != P && f.Alive) Bar(f);
            legs.root.SetActive(P.Alive); Vector3 hf = P.HeadFlat(); legs.root.transform.SetPositionAndRotation(P.pos - hf * 0.12f, Quaternion.LookRotation(hf)); legs.root.transform.localScale = new Vector3(1, Mathf.Clamp(P.height / 1.75f, 0.6f, 1.1f), 1); legs.Animate(dt, P.state == MoveState.Slide || P.surfing || P.state == MoveState.Grind ? 0 : P.vel.FlatLen(), P.vel.y, P.Grounded || P.state == MoveState.Grind, 0, false, false);
            Shadows(); Hands(dt); Shots(); Loot(now); Rings(); Extras(now); Waves(); Bits(dt); Words(now); solid.Push(solidMesh); flat.Push(flatMesh);
        }

        // ---------------------------------------------------------------- a soft blob under everything that floats or runs: the cheapest depth cue there is
        readonly Dictionary<object, (float t, float y, Vector3 at)> floor = new Dictionary<object, (float, float, Vector3)>(); float swept;
        void Shadows()
        {
            foreach (var f in m.fighters) if (f.Alive) Blob(f, f.pos + Vector3.up * 0.4f, f.radius * f.scale * 1.7f, 14); foreach (var k in m.pickups) if (m.now >= k.readyAt) Blob(k, k.pos, 0.55f, 4); foreach (var b in m.world.bodies) if (!b.anchor) Blob(b, b.pos, b.radius * 1.5f, 8);
            foreach (var p in m.shots) if (p.Radius > 0.2f && p.state != ProjState.Dead) Blob(p, p.pos, p.Radius * 1.4f, 7); if (m.now < swept) return; swept = m.now + 5; stale.Clear(); foreach (var kv in floor) if (m.now - kv.Value.t > 3) stale.Add(kv.Key); foreach (var k in stale) floor.Remove(k);
        }
        readonly List<object> stale = new List<object>();
        void Blob(object who, Vector3 p, float r, float reach)
        {
            float dist = (p - eye).sqrMagnitude; if (dist > 3600) return;   // the floor below is remembered for a moment, so this costs a few rays a frame, not fifty
            if (!floor.TryGetValue(who, out var f) || m.now > f.t || (f.at - p).sqrMagnitude > 0.25f) { bool hit = m.world.phys.Raycast(p, Vector3.down, reach, SimWorld.SolidFilter, out _, out float d, 0.4f); if (hit) { float lo = d - 0.4f, hi = d; for (int i = 0; i < 5; i++) { float mid = (lo + hi) * 0.5f; if (m.world.phys.Overlap(p + Vector3.down * mid, 0.02f, SimWorld.SolidFilter, out _)) hi = mid; else lo = mid; } d = lo; } f = (m.now + (dist < 400 ? 0.05f : 0.3f), hit ? p.y - d : -1e6f, p); floor[who] = f; }
            float up = p.y - f.y; if (up > reach) return; float k = 1 - up / reach; r *= 0.8f + 0.4f * (1 - k); Vector3 c = new Vector3(p.x, f.y + 0.04f, p.z); Color32 ink = new Color32(14, 8, 40, (byte)(150 * k)); flat.Blot(c, Vector3.right * r, Vector3.forward * r, ink, 12); flat.Blot(c, Vector3.right * (r * 0.72f), Vector3.forward * (r * 0.72f), ink, 10);
        }
        readonly List<(Vector3 p, float r, float t)> waves = new List<(Vector3, float, float)>();
        void OnPound(float r) { waves.Add((m.player.pos + Vector3.up * 0.12f, r, m.now)); Burst(m.player.pos + Vector3.up * 0.2f, new Color32(255, 230, 170, 255), 26, 11, 0.16f); }
        void Waves()
        {
            for (int i = waves.Count - 1; i >= 0; i--)
            {
                var (c, R, t0) = waves[i]; float t = (m.now - t0) / 0.45f; if (t > 1) { waves.RemoveAt(i); continue; } float r = R * (1 - (1 - t) * (1 - t)), w = 0.9f * (1 - t) + 0.1f, h = 0.7f * (1 - t); Color32 a = Art.A(Gold, 0.85f * (1 - t));
                for (int q = 0; q < 28; q++) { float g = q * Mathf.PI / 14, k = g + Mathf.PI / 14; Vector3 x = new Vector3(Mathf.Cos(g), 0, Mathf.Sin(g)), y = new Vector3(Mathf.Cos(k), 0, Mathf.Sin(k)); int n = flat.Count; flat.Quad(c + x * (r - w), c + x * r, c + y * r, c + y * (r - w), Vector3.up, a); flat.c[n] = flat.c[n + 3] = Art.A(Gold, 0); n = flat.Count; flat.Quad(c + x * r, c + x * r + Vector3.up * h, c + y * r + Vector3.up * h, c + y * r, Vector3.up, a); flat.c[n + 1] = flat.c[n + 2] = Art.A(White, 0); }
            }
        }

        void Bar(Fighter f)
        {
            if (f.isBoss) return; Vector3 p = f.pos + Vector3.up * (f.height * f.scale + 0.32f); float d = Vector3.Distance(p, eye); if (d > 60 || d < 1) return; float w = Mathf.Clamp(d * 0.03f, 0.35f, 1.4f), h = w * 0.09f, k = Mathf.Clamp01(f.health / f.maxHealth);
            flat.Quad(p, right * (w + h * 0.5f), up * (h * 1.5f), new Color32(10, 8, 24, 200)); flat.Quad(p - right * (w * (1 - k)) - (p - eye).normalized * 0.01f, right * (w * k), up * h, k > 0.5f ? Green : k > 0.25f ? Gold : Red);
        }

        void Hands(float dt)
        {
            var P = m.player; if (!P.Alive) { gunGo?.SetActive(false); bladeGo?.SetActive(false); return; } Color32 glove = Art.Inked(P.def.glove), arm = Art.Inked(P.def.body); recoil = Mathf.MoveTowards(recoil, 0, dt * 6);
            foreach (var h in new[] { m.left, m.right })
            {
                float s = P.def.weight > 1.4f ? 1.35f : 1; Vector3 back = h.rot * Vector3.back; solid.Ball(h.pos + back * 0.02f, (vr ? new Vector3(0.05f, 0.058f, 0.07f) : new Vector3(0.036f, 0.042f, 0.055f)) * s, h.rot, h.Charged ? Art.Glow(Gold) : glove); Vector3 shoulder = P.HeadWorld + Vector3.down * 0.28f + Vector3.Cross(Vector3.up, P.HeadFlat()) * (h.left ? -0.2f : 0.2f);
                if (vr) solid.Tube(h.pos + back * 0.05f, Vector3.Lerp(h.pos, shoulder, 0.55f), 0.035f * s, 0.045f * s, 6, arm, false); if (h.climb != null) flat.Quad(h.pos, right * 0.1f, up * 0.1f, Art.A(Gold, 0.35f));
            }
            var hand = m.right; var g = m.arsenal.current; if (g != gunShown) { gunShown = g; Art.Kill(gunGo); gunGo = null; if (g != null) { gunGo = Art.Prop("my gun", root, FighterView.GunMesh(g)); FighterView.TintGun(gunGo, g); } }
            if (gunGo != null) { gunGo.SetActive(!hand.Holding); if (hand.input.trigger.Pressed) recoil = 1; gunGo.transform.SetPositionAndRotation(hand.pos + hand.Fwd * (0.02f - recoil * 0.05f), hand.rot * Quaternion.Euler(-recoil * 9, 0, 0)); }
            var L = m.left; if (L.blade != bladeShown) { bladeShown = L.blade; Art.Kill(bladeGo); bladeGo = bladeShown == null ? null : Art.Prop("my blade", root, BladeMesh(bladeShown)); } if (bladeGo != null) { bladeGo.SetActive(!L.Holding); bladeGo.transform.SetPositionAndRotation(L.pos, L.rot); if (L.swing > 2.2f && !L.Holding) Swoosh(L); else swoosh.Clear(); }
            float orb = m.arsenal.OrbCharge; if (orb > 0) { solid.Ball(m.arsenal.muzzle + m.arsenal.aim * 0.12f, Vector3.one * (0.04f + orb * 0.14f), hand.rot, Art.Glow(m.Gun("orb").shotColor)); }
        }
        readonly List<(Vector3 a, Vector3 b)> swoosh = new List<(Vector3, Vector3)>();
        void Swoosh(HandSim h) { swoosh.Add((h.pos + h.Fwd * 0.25f, h.Tip)); if (swoosh.Count > 12) swoosh.RemoveAt(0); Color32 c = h.Charged ? Gold : h.blade.color; for (int i = 1; i < swoosh.Count; i++) { float a = 0.75f * i / swoosh.Count; int k = flat.Count; flat.Quad(swoosh[i - 1].a, swoosh[i - 1].b, swoosh[i].b, swoosh[i].a, Vector3.up, Art.A(c, a)); flat.c[k] = flat.c[k + 3] = Art.A(c, 0); Vector3 e = (swoosh[i].b - swoosh[i].a) * 0.05f, d = (swoosh[i - 1].b - swoosh[i - 1].a) * 0.05f; flat.Quad(swoosh[i - 1].b - d, swoosh[i - 1].b, swoosh[i].b, swoosh[i].b - e, Vector3.up, Art.A(White, a)); } }
        /// <summary>Real sword shapes: a ground edge on both sides, a wrapped grip, a guard and a pommel.</summary>
        public static Mesh BladeMesh(Blade b)
        {
            var g = new Geo(); float L = b.len * 1.25f * b.reach, W = b.width; bool glow = b.id == "zapsaber" || b.id == "flamebrand", big = b.id == "greatsword"; Color32 c = Art.Inked(b.color), k = Art.Inked(b.guard), wrap = Art.Inked(new Color32(52, 40, 62, 255)), steel = Art.Inked(new Color32(238, 244, 252, 255)); float grip = big ? 0.15f : 0.1f;
            g.Tube(Vector3.back * grip, Vector3.forward * 0.06f, 0.016f, 0.018f, 8, wrap); for (int i = 0; i < 4; i++) { float z = -grip + 0.02f + i * (grip + 0.03f) / 4; g.Tube(Vector3.forward * z, Vector3.forward * (z + 0.012f), 0.021f, 0.021f, 8, k); } g.Ball(Vector3.back * (grip + 0.012f), Vector3.one * 0.026f, Quaternion.identity, k);
            if (b.head)
            {
                g.Tube(Vector3.forward * 0.05f, Vector3.forward * L, 0.018f, 0.018f, 8, wrap); Vector3 m = Vector3.forward * L; g.Box(m, new Vector3(0.13f, 0.24f, 0.15f), c); foreach (float s in new[] { -1f, 1f }) { g.Tube(m + Vector3.up * (s * 0.11f), m + Vector3.up * (s * 0.17f), 0.07f, 0.1f, 8, k); g.Tube(m + Vector3.up * (s * 0.17f), m + Vector3.up * (s * 0.21f), 0.1f, 0.092f, 8, steel); } g.Box(m, new Vector3(0.14f, 0.05f, 0.16f), Art.Glow(new Color32(255, 170, 60, 255), 0.8f)); return g.Bake("blade");
            }
            if (b.id == "katana") g.Tube(Vector3.forward * 0.06f, Vector3.forward * 0.075f, 0.05f, 0.05f, 12, k); else { g.Box(Vector3.forward * 0.075f, new Vector3(0.032f, 0.13f + W, 0.026f), k); foreach (float s in new[] { -1f, 1f }) g.Ball(new Vector3(0, s * (0.065f + W * 0.5f), 0.08f), Vector3.one * 0.022f, Quaternion.identity, k); }
            if (b.id == "zapsaber") { g.Tube(Vector3.forward * 0.09f, Vector3.forward * L, 0.013f, 0.011f, 8, Art.Glow(White, 1)); g.Tube(Vector3.forward * 0.09f, Vector3.forward * (L + 0.05f), 0.024f, 0.012f, 8, Art.Glow(b.color, 0.9f, true)); foreach (float z in new[] { 0.12f, 0.2f }) g.Torus(Vector3.forward * z, Vector3.forward, 0.032f, 0.007f, 12, 5, k); return g.Bake("blade"); }
            const int N = 9; float T = Mathf.Max(0.008f, W * 0.14f), bend = b.id == "katana" ? 0.09f : 0; Color32 edge = glow ? Art.Glow(new Color32(255, 226, 120, 255), 0.95f, true) : steel; if (glow) c = Art.Glow(b.color, 0.75f, true);
            Vector3 At(float t, float y, float x) => new Vector3(x, y + bend * t * t, 0.085f + (L - 0.085f) * t); float Wid(float t) => t >= 1 ? 0 : W * 0.5f * (b.id == "katana" ? t > 0.86f ? (1 - t) / 0.14f : 1 : b.id == "flamebrand" ? (1 + 0.28f * Mathf.Sin(t * 19)) * Mathf.Min(1, (1 - t) * 5) : Mathf.Lerp(1, 0.72f, t) * Mathf.Min(1, (1 - t) * 7));
            for (int i = 0; i < N * 2; i++)
            {
                float t0 = i / (float)(N * 2), t1 = (i + 1) / (float)(N * 2), w0 = Wid(t0), w1 = Wid(t1), x0 = T * Mathf.Min(1, w0 / (W * 0.25f)), x1 = T * Mathf.Min(1, w1 / (W * 0.25f)); foreach (float s in new[] { -1f, 1f }) foreach (float u in new[] { -1f, 1f })
                {   // spine -> bevel -> cutting edge
                    void Face(float ya, float yb, float fa, float fb, Color32 q) { Vector3 A = At(t0, u * w0 * ya, s * x0 * fa), B = At(t0, u * w0 * yb, s * x0 * fb), C = At(t1, u * w1 * yb, s * x1 * fb), D = At(t1, u * w1 * ya, s * x1 * fa); Vector3 n = new Vector3(s, u * (fa - fb) * T / Mathf.Max(0.002f, W * 0.5f * (yb - ya)), 0).normalized; if (s * u > 0) g.Quad(A, B, C, D, n, q); else g.Quad(D, C, B, A, n, q); }
                    Face(0, 0.55f, 1, 0.8f, c); Face(0.55f, 1, 0.8f, 0, edge);
                }
            }
            if (big) g.Box(new Vector3(0, 0, 0.085f + L * 0.3f), new Vector3(T * 2.3f, W * 0.16f, L * 0.55f), k); return g.Bake("blade");
        }

        void Shots()
        {
            foreach (var p in m.shots)
            {
                Color32 c = Art.Glow(p.cfg.shotColor, 0.75f, true); float r = p.Radius, sp = p.vel.magnitude; Vector3 dir = sp > 0.1f ? p.vel / sp : Vector3.forward; Quaternion q = Quaternion.LookRotation(dir, Mathf.Abs(dir.y) > 0.98f ? Vector3.right : Vector3.up);
                switch (p.cfg.id)
                {
                    case "waveboard": { Quaternion b = Quaternion.LookRotation(dir.Flat().sqrMagnitude > 0.001f ? dir.Flat() : Vector3.forward); solid.Ball(p.pos + Vector3.up * (r * 0.72f), new Vector3(0.36f, 0.06f, 0.95f), b, c); solid.Box(p.pos + Vector3.up * (r * 0.6f) - b * Vector3.forward * 0.7f, new Vector3(0.04f, 0.2f, 0.2f), b, Art.Inked(White)); break; }
                    case "sawblade": { Quaternion b = Quaternion.AngleAxis(m.now * 900, Vector3.up); solid.Tube(p.pos - Vector3.up * 0.03f, p.pos + Vector3.up * 0.03f, r, r, 12, c); for (int i = 0; i < 4; i++) solid.Box(p.pos, new Vector3(r * 2.25f, 0.05f, 0.08f), b * Quaternion.Euler(0, i * 45, 0), Art.Inked(White)); break; }
                    case "boomerang": { Quaternion b = Quaternion.AngleAxis(m.now * 1100, Vector3.up); solid.Box(p.pos + b * new Vector3(r * 0.6f, 0, 0), new Vector3(r * 1.7f, 0.07f, 0.13f), b * Quaternion.Euler(0, 32, 0), c); solid.Box(p.pos - b * new Vector3(r * 0.6f, 0, 0), new Vector3(r * 1.7f, 0.07f, 0.13f), b * Quaternion.Euler(0, -32, 0), c); break; }
                    case "rocket": case "swarm": case "stinger": solid.Tube(p.pos - dir * r * 1.6f, p.pos + dir * r * 0.6f, r * 0.55f, r * 0.55f, 7, Art.Inked(White)); solid.Tube(p.pos + dir * r * 0.6f, p.pos + dir * r * 1.7f, r * 0.55f, 0, 7, c, false); break;
                    case "flamer": { float k = 1 + p.age * 5; flat.Quad(p.pos, right * r * k, up * r * k, Art.A(p.cfg.shotColor, 0.5f / k)); break; }
                    default: { float st = sp > 25 ? 1.8f : 1, sq = p.cfg.squash > 0 && p.cfg.squash < 1 ? p.cfg.squash : 1; solid.Ball(p.pos, new Vector3(r, r * sq, r * st), st > 1 ? q : Quaternion.identity, c); if (p.InVortex) for (int i = 0; i < 3; i++) solid.Torus(p.pos, Quaternion.Euler(m.now * 200, i * 60 + m.now * 300, 0) * Vector3.up, r + 0.5f + i * 0.35f, 0.05f, 16, 4, c); break; }
                }
                if (p.state == ProjState.Flying && sp > 6 && p.cfg.id != "flamer") { Vector3 side = Vector3.Cross(dir, (p.pos - eye).normalized).normalized * (r * 0.7f), tail = p.pos - dir * Mathf.Min(sp * 0.07f, p.age * sp); int k = flat.Count; flat.Quad(p.pos - side, tail, tail, p.pos + side, Vector3.up, Art.A(p.cfg.shotColor, 0.55f)); flat.c[k + 1] = flat.c[k + 2] = Art.A(p.cfg.shotColor, 0); }
            }
        }

        readonly Dictionary<Blade, Mesh> swordMesh = new Dictionary<Blade, Mesh>(); Mesh Sword(Blade b) { if (!swordMesh.TryGetValue(b, out var x)) swordMesh[b] = x = BladeMesh(b); return x; }
        void Loot(float now)
        {
            if (loot.Count != m.pickups.Count || m.pickups.Exists(k => !loot.ContainsKey(k)))
            {
                gone2.Clear(); foreach (var kv in loot) if (!m.pickups.Contains(kv.Key)) gone2.Add(kv.Key); foreach (var k in gone2) { Art.Kill(loot[k].g); loot.Remove(k); }
                foreach (var k in m.pickups) if (!loot.ContainsKey(k)) loot[k] = (Art.Prop("pickup", root, k.cupcake ? cake : k.medkit ? kit : k.blade != null ? Sword(k.blade) : FighterView.GunMesh(k.gun)), k.cupcake);
            }
            foreach (var kv in loot)
            {
                var k = kv.Key; var t = kv.Value.g.transform; bool on = now >= k.readyAt && (k.blade == null || !m.swords.Contains(k.blade)) && (k.pos - eye).sqrMagnitude < 14400; if (kv.Value.g.activeSelf != on) kv.Value.g.SetActive(on); if (!on) continue; t.position = k.pos + Vector3.up * (0.25f + Mathf.Sin(now * 2 + k.pos.x) * 0.12f); t.rotation = k.blade != null ? Quaternion.Euler(0, now * 80, 0) * Quaternion.Euler(-68, 0, 0) : Quaternion.Euler(0, now * 80, 0); if (k.blade != null) t.position += t.rotation * Vector3.back * 0.4f; t.localScale = Vector3.one * (k.gun != null && !k.medkit && !k.cupcake ? 2.4f : 1.3f);
                Color32 c = k.medkit ? Green : k.cupcake ? new Color32(255, 122, 168, 255) : k.blade != null ? k.blade.color : k.gun.color; Vector3 f = k.pos + Vector3.down * 0.55f; if (k.gun != null) FighterView.TintGun(kv.Value.g, k.gun); Beam(f, 2.2f, 0.42f, c, 0.28f);
            }
        }
        readonly List<Pickup> gone2 = new List<Pickup>();
        void Beam(Vector3 foot, float h, float r, Color32 c, float a) { Vector3 s = Vector3.Cross(Vector3.up, (foot - eye).Flat().normalized) * r; int k = flat.Count; flat.Quad(foot - s, foot - s + Vector3.up * h, foot + s + Vector3.up * h, foot + s, Vector3.up, Art.A(c, a)); flat.c[k + 1] = flat.c[k + 2] = Art.A(c, 0); }

        // ---------------------------------------------------------------- rings: resting ones live in pages of 48, only touched pages get rebuilt
        void Rings()
        {
            int stamp = 0; foreach (var r in m.rings) if (!r.loose) stamp++; ringGeo.Clear(); foreach (var r in m.rings) if (r.loose && (r.life > 1.5f || (int)(r.life * 12) % 2 == 0)) RingAt(r); ringGeo.Push(looseMesh);
            if (stamp == ringStamp) return; ringStamp = stamp; alive.Clear(); foreach (var r in m.rings) if (!r.loose) alive.Add(r); gone.Clear(); foreach (var kv in where) if (!alive.Contains(kv.Key)) gone.Add(kv.Key);
            foreach (var r in gone) { var p = where[r]; p.rings.Remove(r); p.dirty = true; where.Remove(r); }
            foreach (var r in alive) { if (where.ContainsKey(r)) continue; Page p = pages.Find(x => x.rings.Count < 48); if (p == null) { p = new Page { mesh = new Mesh() }; p.mesh.MarkDynamic(); p.go = Art.Node("rings", root); Art.Show(p.go, p.mesh, Art.Spin); pages.Add(p); } p.rings.Add(r); p.dirty = true; where[r] = p; }
            foreach (var p in pages) if (p.dirty) { p.dirty = false; ringGeo.Clear(); foreach (var r in p.rings) RingAt(r); ringGeo.Push(p.mesh); }
        }
        void RingAt(Ring r) { ringGeo.spin = new Vector4(r.pos.x, r.pos.y, r.pos.z, r.loose ? 9 : 3); ringGeo.Torus(r.pos, Vector3.forward, 0.27f, 0.058f, 14, 6, Art.Glow(Gold, 0.22f)); }

        // ---------------------------------------------------------------- ropes, portals, builds, storm, markers
        void Extras(float now)
        {
            var A = m.arsenal; var P = m.player; if (A.hooked) { Rope(A.muzzle, A.hookPoint, 0.02f, A.current.color); solid.Ball(A.hookPoint, Vector3.one * 0.1f, Quaternion.identity, Art.Inked(White)); } if (A.yanked != null) Rope(A.muzzle, A.yanked.Center, 0.035f, m.Gun("yanker").color);
            foreach (var f in m.fighters) if (f is Bot b && b.Alive && b.zipping) Rope(b.Center, b.zipTo, 0.02f, White);
            foreach (var b in A.built) if (b.tramp == null) { float k = Mathf.Clamp01((now - b.born) * 6), left = b.until - now; if (left > 2 || (int)(left * 8) % 2 == 0) solid.Box(b.center, b.size * k, Art.Inked(b.color)); }
            foreach (var p in A.portals) if (p != null) { Color32 c = p.blue ? Blue : Orange; solid.Torus(p.pos + p.n * 0.08f, p.n, 1.05f, 0.09f, 24, 6, Art.Glow(c)); Quaternion q = Quaternion.LookRotation(p.n, Mathf.Abs(p.n.y) > 0.9f ? Vector3.right : Vector3.up); for (int i = 0; i < 8; i++) { float g = i * Mathf.PI / 4 + now, h = g + Mathf.PI / 4; Vector3 mid = p.pos + p.n * 0.07f; flat.Quad(mid, mid + q * new Vector3(Mathf.Cos(g), Mathf.Sin(g)), mid + q * new Vector3(Mathf.Cos(h), Mathf.Sin(h)), mid, p.n, Art.A(c, 0.45f)); } }
            foreach (var r in m.world.rails) if (!float.IsInfinity(r.until)) for (int i = 1; i < r.pts.Length; i++) solid.Tube(r.pts[i - 1], r.pts[i], 0.09f, 0.09f, 6, Art.Glow(r.color, 0.7f, true), false);
            if (m.mode == Mode.Royale) Storm(now); if (m.tapeHere && (m.tapeLit || (m.tapePos - eye).sqrMagnitude < 900)) { Quaternion q = Quaternion.Euler(0, now * 90, 0); Vector3 t = m.tapePos + Vector3.up * Mathf.Sin(now * 2) * 0.1f; solid.Box(t, new Vector3(0.5f, 0.32f, 0.08f), q, Art.Inked(new Color32(40, 36, 60, 255))); solid.Box(t, new Vector3(0.36f, 0.14f, 0.1f), q, Art.Glow(Gold)); if (m.tapeLit) Beam(m.tapePos + Vector3.down, 60, 1.1f, Gold, 0.6f); }
            foreach (var s in m.shards) { solid.Ball(s + Vector3.up * Mathf.Sin(now * 2 + s.x) * 0.15f, new Vector3(0.2f, 0.42f, 0.2f), Quaternion.Euler(0, now * 120, 0), Art.Glow(Teal, 0.9f, true)); Beam(s + Vector3.down * 0.8f, 9, 0.35f, Teal, 0.4f); }
            foreach (var f in m.fighters) if (f is Bot b && b.Alive && b.windup > 0) { Vector3 p = b.pos + Vector3.up * (b.height * b.scale + 0.7f); flat.Quad(p, right * 0.09f, up * 0.28f, Red); }
            if (m.duel.Active && m.duel.tell > 0) { Vector3 c = m.duel.foe.Center; float k = Mathf.Clamp01((m.duel.tell - now) * 2); Disc(c, 0.5f + k * 1.2f, 0.08f, Red); }
            if (m.reticle != null) { Vector3 p = m.reticle.Point(); float d = Vector3.Distance(p, eye), s = Mathf.Max(0.25f, d * 0.035f); Disc(p, s, s * 0.16f, Green); for (int i = 0; i < 4; i++) { float g = now * 2 + i * Mathf.PI / 2; Vector3 o = right * Mathf.Cos(g) + up * Mathf.Sin(g); flat.Quad(p + o * s * 1.25f, o * (s * 0.22f), Vector3.Cross(o, (p - eye).normalized) * (s * 0.07f), White); } }
            float sp = P.vel.magnitude; if (sp > 22) { Vector3 d = P.vel / sp; Vector3 a = Vector3.Cross(d, Mathf.Abs(d.y) > 0.9f ? Vector3.right : Vector3.up).normalized, b = Vector3.Cross(d, a); float al = Mathf.Clamp01((sp - 22) / 30) * 0.35f; for (int i = 0; i < 14; i++) { float g = i * 2.4f, z = Mathf.Repeat(i * 0.37f - now * 3, 1) * 12 - 4, r = 1.8f + i % 4 * 0.6f; Vector3 q = eye + (a * Mathf.Cos(g) + b * Mathf.Sin(g)) * r + d * z; flat.Quad(q, d * 0.9f, Vector3.Cross(d, (q - eye).normalized) * 0.012f, Art.A(White, al)); } }
        }
        void Disc(Vector3 p, float r, float w, Color32 c) { for (int i = 0; i < 20; i++) { float g = i * Mathf.PI / 10, h = g + Mathf.PI / 10; Vector3 a = right * Mathf.Cos(g) + up * Mathf.Sin(g), b = right * Mathf.Cos(h) + up * Mathf.Sin(h); flat.Quad(p + a * r, p + a * (r + w), p + b * (r + w), p + b * r, Vector3.up, c); } }
        void Rope(Vector3 a, Vector3 b, float r, Color32 c) => solid.Tube(a, b, r, r, 5, Art.Glow(c, 0.8f), false);
        void Storm(float now) { const int N = 48; Vector3 c = m.zoneCenter; float R = m.zone; for (int i = 0; i < N; i++) { float g = i * Mathf.PI * 2 / N, h = g + Mathf.PI * 2 / N; Vector3 a = c + new Vector3(Mathf.Cos(g) * R, -40, Mathf.Sin(g) * R), b = c + new Vector3(Mathf.Cos(h) * R, -40, Mathf.Sin(h) * R); a.y = b.y = c.y - 40; int k = flat.Count; byte al = (byte)(70 + 30 * Mathf.Sin(now * 3 + i)); flat.Quad(a, a + Vector3.up * 130, b + Vector3.up * 130, b, Vector3.up, new Color32(255, 61, 180, al)); flat.c[k + 1] = flat.c[k + 2] = new Color32(255, 61, 180, 0); } }

        void Bits(float dt)
        {
            for (int i = bits.Count - 1; i >= 0; i--) { var b = bits[i]; b.life -= dt; if (b.life <= 0) { bits[i] = bits[bits.Count - 1]; bits.RemoveAt(bits.Count - 1); continue; } b.v += Vector3.down * (14 * dt); b.p += b.v * dt; bits[i] = b; float s = b.size * (b.life / b.max); float sp = b.v.magnitude, long2 = Mathf.Clamp(sp * 0.16f, 1, 3.2f), a = Mathf.Clamp01(b.life / b.max * 2); Vector3 d = sp > 0.5f ? b.v / sp : up, side = Vector3.Cross(d, (b.p - eye).normalized).normalized; if (side == Vector3.zero) side = right; flat.Blot(b.p, d * (s * 1.5f * long2), side * (s * 1.5f), b.c, 7, a); flat.Blot(b.p, d * (s * 0.7f * long2), side * (s * 0.6f), White, 6, a); }
        }
        void Words(float now)
        {
            foreach (var w in words) { float t = (now - w.born) / w.life; if (t >= 1 || t < 0) { w.l.On(false); continue; } Vector3 p = w.p + Vector3.up * (t * 0.7f), d = p - eye; float far = Mathf.Max(0.6f, d.magnitude), pop = t < 0.15f ? 0.4f + t / 0.15f * 0.9f : t < 0.25f ? 1.3f - (t - 0.15f) * 3 : 1; w.l.t.position = p; w.l.t.rotation = Quaternion.LookRotation(d) * Quaternion.Euler(0, 0, Mathf.Sin(w.born * 50) * 9); w.l.Size(Mathf.Clamp(far * 0.07f, 0.1f, 2.4f) * w.size * pop * 0.8f); var c = w.l.mesh.color; c.a = t > 0.7f ? (1 - t) / 0.3f : 1; w.l.mesh.color = c; }
        }
    }
}
