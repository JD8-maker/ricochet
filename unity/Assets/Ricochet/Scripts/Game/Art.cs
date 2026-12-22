// Materials, text and a tiny mesh builder. The whole game is drawn with vertex colours: no textures, no imported models.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Ricochet
{
    public static class Art
    {
        public static Material Toon, World, Ink, Spin, Flat, FlatTop, Words, WordsTop, Sky, Vignette; public static Font Font;
        static readonly int SunDir = Shader.PropertyToID("_RcSunDir"), SkyCol = Shader.PropertyToID("_RcSky"), Ground = Shader.PropertyToID("_RcGround"), FogCol = Shader.PropertyToID("_RcFogCol"), FogId = Shader.PropertyToID("_RcFog"), MainTex = Shader.PropertyToID("_MainTex");
        static Vector4 fog;

        static Material Mat(string n) { var s = Resources.Load<Shader>("Shaders/" + n); if (s == null) { Debug.LogError("[Ricochet] Missing shader Resources/Shaders/" + n); s = Shader.Find("Unlit/Color"); } return new Material(s) { name = "Rc" + n }; }
        public static void Init()
        {
            if (Toon != null) return; Toon = Mat("Toon"); Ink = Mat("Ink"); Spin = Mat("Spin"); Flat = Mat("Flat"); Words = Mat("Words"); Sky = Mat("Sky"); Vignette = Mat("Vignette");
            World = new Material(Toon) { name = "RcWorld" }; World.SetFloat("_Gloss", 0.12f); World.SetFloat("_Detail", 1);   // the ground and buildings: matte, with wear and panel seams
            FlatTop = new Material(Flat) { renderQueue = 4000 }; FlatTop.SetFloat("_ZTest", (float)CompareFunction.Always); WordsTop = new Material(Words) { renderQueue = 4010 }; WordsTop.SetFloat("_ZTest", (float)CompareFunction.Always);
            Font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf"); BindFont(Font); Font.textureRebuilt += BindFont;   // the letter atlas is replaced when it grows
        }
        static void BindFont(Font f) { if (f != Font || f == null || Words == null) return; var t = f.material.mainTexture; Words.SetTexture(MainTex, t); WordsTop.SetTexture(MainTex, t); }

        public static Color Dim(Color32 c, float k) => new Color(c.r / 255f * k, c.g / 255f * k, c.b / 255f * k, 1);
        public static void Mood(SimWorld w)
        {
            Vector3 d = w.sunDir.sqrMagnitude > 0 ? w.sunDir.normalized : Vector3.up; Vector3 key = d.y < 0.35f ? new Vector3(d.x, 0.55f, d.z).normalized : d; Color top = w.skyTop, hor = w.skyHorizon;
            Shader.SetGlobalVector(SunDir, d); Shader.SetGlobalVector(SkyCol, Color.Lerp(Color.white, hor, 0.35f) * 1.05f); Shader.SetGlobalVector(Ground, Color.Lerp(new Color(0.62f, 0.58f, 0.75f), (Color)w.skyBottom, 0.3f)); Shader.SetGlobalVector(FogCol, hor);
            fog = new Vector4(w.fogNear, w.fogFar, w.fogFar > 0 ? 1 : 0, 0); float dark = 1 - Mathf.Max(top.r, Mathf.Max(top.g, top.b)); Sky.SetColor("_Top", top); Sky.SetColor("_Horizon", hor); Sky.SetColor("_Bottom", w.skyBottom); Sky.SetColor("_Sun", w.sunColor);
            Sky.SetFloat("_SunSize", Mathf.Max(0.02f, w.sunSize)); Sky.SetFloat("_Glow", w.sunGlow); Sky.SetFloat("_Stars", dark > 0.55f ? 1 : 0); RenderSettings.skybox = Sky; RenderSettings.fog = false; Tick();
        }
        public static void Tick() { fog.w = Time.time % 1000; Shader.SetGlobalVector(FogId, fog); }

        // ---- objects
        public static GameObject Node(string n, Transform parent) { var g = new GameObject(n); if (parent != null) g.transform.SetParent(parent, false); return g; }
        public static MeshRenderer Show(GameObject g, Mesh m, params Material[] mats)
        {
            var f = g.AddComponent<MeshFilter>(); f.sharedMesh = m; var r = g.AddComponent<MeshRenderer>(); r.sharedMaterials = mats; r.shadowCastingMode = ShadowCastingMode.Off; r.receiveShadows = false; r.lightProbeUsage = LightProbeUsage.Off; r.reflectionProbeUsage = ReflectionProbeUsage.Off; return r;
        }
        public static GameObject Prop(string n, Transform parent, Mesh m, bool ink = true) { var g = Node(n, parent); if (ink) Show(g, m, Toon, Ink); else Show(g, m, Toon); return g; }
        public static GameObject Land(string n, Transform parent, Mesh m, bool ink) { var g = Node(n, parent); if (ink) Show(g, m, World, Ink); else Show(g, m, World); return g; }
        public static bool HasInk(in MeshData d) { foreach (var c in d.col) if (c.a >= 128) return true; return false; }
        public static Mesh Build(in MeshData d, string name = "rc")
        {
            var m = new Mesh { name = name }; if (d.pos.Length > 65535) m.indexFormat = IndexFormat.UInt32; m.SetVertices(d.pos); m.SetNormals(d.nor); m.SetColors(d.col); m.SetTriangles(d.idx, 0, true); m.UploadMeshData(true); return m;
        }
        public static void Kill(Object o) { if (o != null) Object.Destroy(o); }
        public static Color32 Glow(Color32 c, float g = 1, bool ink = false) => new Color32(c.r, c.g, c.b, (byte)(Mathf.RoundToInt(g * 127) | (ink ? 128 : 0)));
        public static Color32 Inked(Color32 c) => new Color32(c.r, c.g, c.b, 128);
        public static Color32 A(Color32 c, float a) => new Color32(c.r, c.g, c.b, (byte)(Mathf.Clamp01(a) * 255));
    }

    /// <summary>World-space text. Size is the height of a line in metres.</summary>
    public sealed class Label
    {
        public readonly TextMesh mesh; public readonly Transform t; public readonly GameObject go; string last;
        public Label(string name, Transform parent, float size, TextAnchor anchor, bool onTop = false)
        {
            go = Art.Node(name, parent); t = go.transform; mesh = go.AddComponent<TextMesh>(); mesh.font = Art.Font; mesh.fontSize = 72; mesh.fontStyle = FontStyle.Bold; mesh.anchor = anchor; mesh.richText = false; mesh.lineSpacing = 0.95f;
            mesh.alignment = anchor == TextAnchor.UpperLeft || anchor == TextAnchor.MiddleLeft || anchor == TextAnchor.LowerLeft ? TextAlignment.Left : anchor == TextAnchor.MiddleRight ? TextAlignment.Right : TextAlignment.Center; Size(size);
            var r = go.GetComponent<MeshRenderer>(); r.sharedMaterial = onTop ? Art.WordsTop : Art.Words; r.shadowCastingMode = ShadowCastingMode.Off; r.receiveShadows = false;
        }
        public void Size(float metres) => mesh.characterSize = metres * 10 / 72f;
        public void Set(string s) { if (s == last) return; last = s; mesh.text = s; }
        public void Set(string s, Color c) { Set(s); mesh.color = c; }
        public void On(bool on) { if (go.activeSelf != on) go.SetActive(on); }
        /// <summary>Drops emoji and friends: Unity's built-in font has no glyphs for them.</summary>
        public static string Plain(string s) { var o = new System.Text.StringBuilder(); foreach (char ch in s) if (ch < 0x300) o.Append(ch); else if (ch == 0x2014 || ch == 0x2013) o.Append('-'); else if (ch == 0x2019) o.Append('\''); return o.ToString().Trim(); }
        public static string Wrap(string s, int width)
        {
            var o = new System.Text.StringBuilder(); int n = 0; foreach (var w in s.Split(' ')) { if (n > 0 && n + w.Length > width) { o.Append('\n'); n = 0; } else if (n > 0) { o.Append(' '); n++; } o.Append(w); n += w.Length; } return o.ToString();
        }
    }

    /// <summary>Reusable triangle list. Fill it, then Push it into a mesh. No garbage once the lists have grown.</summary>
    public sealed class Geo
    {
        public readonly List<Vector3> v = new List<Vector3>(1024), n = new List<Vector3>(1024); public readonly List<Color32> c = new List<Color32>(1024); public readonly List<Vector4> uv = new List<Vector4>(); public readonly List<int> i = new List<int>(2048);
        public Vector4 spin; public bool useSpin; static Vector3[] unit; static int[] unitIdx;
        public void Clear() { v.Clear(); n.Clear(); c.Clear(); uv.Clear(); i.Clear(); }
        public int Count => v.Count;
        void P(Vector3 p, Vector3 nn, Color32 col) { v.Add(p); n.Add(nn); c.Add(col); if (useSpin) uv.Add(spin); }
        public Geo Quad(Vector3 a, Vector3 b, Vector3 d, Vector3 e, Vector3 nn, Color32 col) { int k = v.Count; P(a, nn, col); P(b, nn, col); P(d, nn, col); P(e, nn, col); i.Add(k); i.Add(k + 1); i.Add(k + 2); i.Add(k); i.Add(k + 2); i.Add(k + 3); return this; }
        public Geo Quad(Vector3 mid, Vector3 rx, Vector3 uy, Color32 col) => Quad(mid - rx - uy, mid - rx + uy, mid + rx + uy, mid + rx - uy, Vector3.Cross(uy, rx).normalized, col);
        /// <summary>Flat rectangle in the XY plane, x/y = lower left corner.</summary>
        public Geo Rect(float x, float y, float w, float h, Color32 col, float z = 0) => Quad(new Vector3(x, y, z), new Vector3(x, y + h, z), new Vector3(x + w, y + h, z), new Vector3(x + w, y, z), Vector3.back, col);
        public Geo Box(Vector3 m, Vector3 s, Color32 col) => Box(m, s, Quaternion.identity, col);
        public Geo Box(Vector3 m, Vector3 s, Quaternion q, Color32 col)
        {
            Vector3 x = q * Vector3.right * (s.x * 0.5f), y = q * Vector3.up * (s.y * 0.5f), z = q * Vector3.forward * (s.z * 0.5f);
            Face(m + x, z, y, x, col); Face(m - x, -z, y, -x, col); Face(m + y, x, z, y, col); Face(m - y, x, -z, -y, col); Face(m + z, -x, y, z, col); Face(m - z, x, y, -z, col); return this;
        }
        void Face(Vector3 m, Vector3 r, Vector3 u, Vector3 nn, Color32 col) => Quad(m - r - u, m - r + u, m + r + u, m + r - u, nn.normalized, col);
        /// <summary>Soft round blot that fades to nothing at the edge: shadows, sparks, glows.</summary>
        public Geo Blot(Vector3 mid, Vector3 x, Vector3 y, Color32 col, int seg = 10, float alpha = 1)
        {
            int k = v.Count; Vector3 nn = Vector3.up; P(mid, nn, new Color32(col.r, col.g, col.b, (byte)(col.a * alpha))); var o = new Color32(col.r, col.g, col.b, 0); for (int q = 0; q <= seg; q++) { float g = q * Mathf.PI * 2 / seg; P(mid + x * Mathf.Cos(g) + y * Mathf.Sin(g), nn, o); } for (int q = 1; q <= seg; q++) { i.Add(k); i.Add(k + q); i.Add(k + q + 1); } return this;
        }
        /// <summary>Cylinder or cone between two points.</summary>
        public Geo Tube(Vector3 a, Vector3 b, float ra, float rb, int seg, Color32 col, bool caps = true)
        {
            Vector3 d = (b - a).normalized; if (d == Vector3.zero) return this; Vector3 s = Vector3.Cross(d, Mathf.Abs(d.y) > 0.9f ? Vector3.right : Vector3.up).normalized, t = Vector3.Cross(d, s); int k = v.Count;
            for (int q = 0; q <= seg; q++) { float g = q * Mathf.PI * 2 / seg; Vector3 o = s * Mathf.Cos(g) + t * Mathf.Sin(g); P(a + o * ra, o, col); P(b + o * rb, o, col); }
            for (int q = 0; q < seg; q++) { int j = k + q * 2; i.Add(j); i.Add(j + 2); i.Add(j + 1); i.Add(j + 1); i.Add(j + 2); i.Add(j + 3); }
            if (!caps) return this; for (int e = 0; e < 2; e++) { Vector3 m = e == 0 ? a : b, nn = e == 0 ? -d : d; float r = e == 0 ? ra : rb; if (r <= 0) continue; int j = v.Count; P(m, nn, col); for (int q = 0; q <= seg; q++) { float g = q * Mathf.PI * 2 / seg; P(m + (s * Mathf.Cos(g) + t * Mathf.Sin(g)) * r, nn, col); } for (int q = 1; q <= seg; q++) { i.Add(j); i.Add(e == 0 ? j + q + 1 : j + q); i.Add(e == 0 ? j + q : j + q + 1); } }
            return this;
        }
        public Geo Torus(Vector3 m, Vector3 axis, float R, float r, int seg, int side, Color32 col)
        {
            Vector3 s = Vector3.Cross(axis, Mathf.Abs(axis.y) > 0.9f ? Vector3.right : Vector3.up).normalized, t = Vector3.Cross(axis, s); int k = v.Count;
            for (int a = 0; a <= seg; a++) { float g = a * Mathf.PI * 2 / seg; Vector3 o = s * Mathf.Cos(g) + t * Mathf.Sin(g); for (int b = 0; b <= side; b++) { float h = b * Mathf.PI * 2 / side; Vector3 nn = o * Mathf.Cos(h) + axis * Mathf.Sin(h); P(m + o * R + nn * r, nn, col); } }
            for (int a = 0; a < seg; a++) for (int b = 0; b < side; b++) { int j = k + a * (side + 1) + b, u = j + side + 1; i.Add(j); i.Add(j + 1); i.Add(u); i.Add(u); i.Add(j + 1); i.Add(u + 1); } return this;
        }
        static void MakeUnit() { const int A = 12, B = 8; var l = new List<Vector3>(); var x = new List<int>(); for (int b = 0; b <= B; b++) for (int a = 0; a <= A; a++) { float t = b * Mathf.PI / B, p = a * Mathf.PI * 2 / A; l.Add(new Vector3(Mathf.Sin(t) * Mathf.Cos(p), Mathf.Cos(t), Mathf.Sin(t) * Mathf.Sin(p))); } for (int b = 0; b < B; b++) for (int a = 0; a < A; a++) { int j = b * (A + 1) + a, u = j + A + 1; x.Add(j); x.Add(j + 1); x.Add(u); x.Add(u); x.Add(j + 1); x.Add(u + 1); } unit = l.ToArray(); unitIdx = x.ToArray(); }
        public Geo Ball(Vector3 m, Vector3 r, Quaternion q, Color32 col)
        {
            if (unit == null) MakeUnit(); int k = v.Count; foreach (var u in unit) P(m + q * Vector3.Scale(u, r), q * u, col); foreach (int j in unitIdx) i.Add(k + j); return this;
        }
        public Mesh Push(Mesh m, bool bounds = false)
        {
            if (m == null) { m = new Mesh { name = "rcDynamic" }; m.MarkDynamic(); } m.Clear(true); if (v.Count > 65535) m.indexFormat = IndexFormat.UInt32; m.SetVertices(v); m.SetNormals(n); m.SetColors(c); if (useSpin) m.SetUVs(0, uv); m.SetTriangles(i, 0, bounds); if (!bounds) m.bounds = new Bounds(Vector3.zero, Vector3.one * 20000); return m;
        }
        public Mesh Bake(string name = "rc") { var m = new Mesh { name = name }; Push(m, true); m.RecalculateBounds(); return m; }
    }
}
