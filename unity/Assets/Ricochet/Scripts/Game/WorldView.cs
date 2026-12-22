// Draws a loaded map: static chunks, moving platforms, trampolines, props, breakable towers, signs.
using System.Collections.Generic;
using UnityEngine;

namespace Ricochet
{
    public sealed class WorldView
    {
        public readonly SimWorld world; readonly GameObject root; readonly List<Mesh> owned = new List<Mesh>(); readonly Mesh[] models; readonly Geo geo = new Geo();
        readonly Transform[] movers, bodies; readonly List<(Trampoline t, Transform tr)> pads = new List<(Trampoline, Transform)>(); readonly List<(Tower t, Mesh m)> towers = new List<(Tower, Mesh)>();
        readonly List<Label> signs = new List<Label>(); readonly List<(Gate g, Transform a)> gates = new List<(Gate, Transform)>(); Mesh pad;

        public WorldView(SimWorld w)
        {
            world = w; root = new GameObject("World " + w.id); Transform T = root.transform; Art.Mood(w);
            foreach (var c in w.chunks) if (c.pos.Length > 0) Art.Prop("chunk", T, Own(Art.Build(c)), Art.HasInk(c)).isStatic = true;
            models = new Mesh[w.models.Count]; for (int i = 0; i < models.Length; i++) if (w.models[i].pos.Length > 0) models[i] = Own(Art.Build(w.models[i]));
            movers = new Transform[w.movers.Count]; for (int i = 0; i < movers.Length; i++) movers[i] = Model(w.movers[i].model, T, w.movers[i].pos);
            bodies = new Transform[w.bodies.Count]; for (int i = 0; i < bodies.Length; i++) bodies[i] = Model(w.bodies[i].model, T, w.bodies[i].pos);
            foreach (var h in w.homing) if (h.kind == TargetKind.Bounce) Model(h.model, T, h.fixedPos);
            pad = Own(PadMesh(new Color32(255, 255, 255, 255))); foreach (var t in w.tramps) AddPad(t);
            foreach (var t in w.towers) { var m = Own(new Mesh()); m.MarkDynamic(); Art.Prop("tower", T, m); towers.Add((t, m)); t.dirty = true; }
            foreach (var g in w.gates) { var m = Own(new Geo().Torus(Vector3.zero, Vector3.forward, g.r, 0.12f, 28, 6, Art.Glow(new Color32(255, 210, 31, 255), 0.9f)).Torus(Vector3.zero, Vector3.forward, g.r * 0.72f, 0.05f, 24, 5, Art.Glow(new Color32(255, 255, 255, 255), 1)).Bake("gate")); var o = Art.Prop("gate", T, m, false); o.transform.position = g.pos; o.transform.rotation = Quaternion.LookRotation(g.n); gates.Add((g, o.transform)); }
            foreach (var s in w.signs) { var l = new Label("sign", T, Mathf.Max(0.3f, s.height * 0.6f), TextAnchor.MiddleCenter); l.Set(Label.Plain(s.text), s.color); l.t.position = s.pos; signs.Add(l); }
        }
        Mesh Own(Mesh m) { owned.Add(m); return m; }
        Transform Model(int i, Transform p, Vector3 at) { if (i < 0 || i >= models.Length || models[i] == null) return null; var g = Art.Prop("model", p, models[i], Art.HasInk(world.models[i])); g.transform.position = at; return g.transform; }
        static Mesh PadMesh(Color32 c) => new Geo().Tube(new Vector3(0, -0.5f, 0), new Vector3(0, 0.5f, 0), 1, 1, 20, Art.Glow(c, 0.45f, true)).Bake("pad");
        public void AddPad(Trampoline t)
        {
            var g = Art.Prop("trampoline", root.transform, pad); var b = new MaterialPropertyBlock(); b.SetColor("_Tint", t.color); g.GetComponent<MeshRenderer>().SetPropertyBlock(b); pads.Add((t, g.transform)); Place(t, g.transform);
        }
        static void Place(Trampoline t, Transform tr)
        {
            float s = Mathf.Sin(t.squash * Mathf.PI * 3) * (1 - t.squash) * 0.5f, r = t.col.kind == ColKind.Cyl ? t.col.r : 1.2f; tr.position = t.col.Center; tr.rotation = Quaternion.FromToRotation(Vector3.up, t.normal); tr.localScale = new Vector3(r * (1 + s * 0.4f), 0.3f * (1 - s), r * (1 + s * 0.4f));
        }

        public void Tick(Vector3 eye)
        {
            for (int i = 0; i < movers.Length; i++) if (movers[i] != null) movers[i].position = world.movers[i].pos;
            for (int i = 0; i < bodies.Length; i++) if (bodies[i] != null) bodies[i].SetPositionAndRotation(world.bodies[i].pos, world.bodies[i].rot);
            for (int i = pads.Count - 1; i >= 0; i--) { if (!world.tramps.Contains(pads[i].t)) { Art.Kill(pads[i].tr.gameObject); pads.RemoveAt(i); continue; } if (pads[i].t.squash < 1 || pads[i].t.mover != null) Place(pads[i].t, pads[i].tr); }
            if (world.tramps.Count > pads.Count) foreach (var t in world.tramps) if (!pads.Exists(p => p.t == t)) AddPad(t);
            foreach (var (t, m) in towers) if (t.dirty) { t.dirty = false; geo.Clear(); foreach (var b in t.blocks) { var c = b.col; geo.Box(c.Center, c.max - c.min, Art.Inked(Shade(t.color, c.Center))); } geo.Push(m, true); m.RecalculateBounds(); }
            foreach (var g in gates) g.a.Rotate(0, 0, 90 * Time.deltaTime);
            foreach (var s in signs) { Vector3 d = s.t.position - eye; if (d.sqrMagnitude > 0.01f) s.t.rotation = Quaternion.LookRotation(d); }
        }
        static Color32 Shade(Color32 c, Vector3 p) { float k = 0.86f + 0.14f * Mathf.Abs(Mathf.Sin(p.x * 1.7f + p.y * 2.3f + p.z * 1.1f)); return new Color32((byte)(c.r * k), (byte)(c.g * k), (byte)(c.b * k), 255); }
        public void Dispose() { Art.Kill(root); foreach (var m in owned) Art.Kill(m); owned.Clear(); }
    }
}
