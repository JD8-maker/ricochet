// Software renderer that mimics Resources/Shaders by hand. Slow, ugly, honest.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;

namespace Eyes
{
    public static class Raster
    {
        public static int W = 960, H = 540, SS = 1; static float[] z; static float[] rgb; static byte[] font; static Vector3 eye; static Quaternion inv; static float fx, fy; static Vector4 sun, sky, gnd, fogC, fog; public static int Tris, Draws;
        struct V { public Vector3 p, w, n; public float r, g, b, a, u, v; }
        static Vector4 G(string n) => Shader.G.TryGetValue(Shader.PropertyToID(n), out var v) ? v : default;
        public static void Shot(string file)
        {
            if (SS > 1) { W *= SS; H *= SS; } try { Shot2(file); } finally { if (SS > 1) { W /= SS; H /= SS; } }
        }
        static void Shot2(string file)
        {
            var cam = UnityEngine.Object.FindObjectsOfType<Camera>().First(c => c.gameObject.activeInHierarchy); eye = cam.transform.position; inv = Quaternion.Inverse(cam.transform.rotation); fy = 1 / Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad); fx = fy * H / W; z = Enumerable.Repeat(1e9f, W * H).ToArray(); rgb = new float[W * H * 3]; Tris = Draws = 0; sun = G("_RcSunDir"); sky = G("_RcSky"); gnd = G("_RcGround"); fogC = G("_RcFogCol"); fog = G("_RcFog"); Sky(cam);
            var list = new List<(MeshRenderer r, Material m, float d)>(); foreach (var g in GameObject.All) if (g.activeInHierarchy) { var r = g.GetComponent<MeshRenderer>(); if (r != null) foreach (var m in r.sharedMaterials) list.Add((r, m, (g.transform.position - eye).magnitude)); } foreach (var q in list.OrderBy(q => q.m.renderQueue).ThenByDescending(q => q.m.renderQueue >= 3000 ? q.d : 0)) Draw(q.r, q.m);
            int ow = W / SS, oh = H / SS; var o = new byte[ow * oh * 3]; for (int y = 0; y < oh; y++) for (int x = 0; x < ow; x++) for (int k = 0; k < 3; k++) { float t = 0; for (int j = 0; j < SS; j++) for (int i = 0; i < SS; i++) t += Mathf.Clamp01(rgb[((y * SS + j) * W + x * SS + i) * 3 + k]); o[(y * ow + x) * 3 + k] = (byte)(t / (SS * SS) * 255); } using var f = File.Create(file); var h = System.Text.Encoding.ASCII.GetBytes($"P6 {ow} {oh} 255\n"); f.Write(h, 0, h.Length); f.Write(o, 0, o.Length);
        }
        static void Sky(Camera c)
        {
            var m = RenderSettings.skybox; Vector4 T = m.Get("_Top", default), Hz = m.Get("_Horizon", default), B = m.Get("_Bottom", default), S = m.Get("_Sun", default); float ss = m.Get("_SunSize", default).x, gl = m.Get("_Glow", default).x, st = m.Get("_Stars", default).x;
            var camRot = c.transform.rotation; System.Threading.Tasks.Parallel.For(0, H, y => { for (int x = 0; x < W; x++) { Vector3 d = (camRot * new Vector3((x * 2f / W - 1) / fx, (1 - y * 2f / H) / fy, 1)).normalized; float k = (float)Math.Pow(Math.Abs(d.y), d.y > 0 ? 0.55 : 0.4), s = Math.Max(0, d.x * sun.x + d.y * sun.y + d.z * sun.z), g = gl * ((float)Math.Pow(s, 60) + 0.35f * (float)Math.Pow(s, 6)); var e = d.y > 0 ? T : B; bool disc = s > 1 - ss * ss * 0.5f; int i = (y * W + x) * 3; rgb[i] = disc ? S.x : Hz.x + (e.x - Hz.x) * k + S.x * g; rgb[i + 1] = disc ? S.y : Hz.y + (e.y - Hz.y) * k + S.y * g; rgb[i + 2] = disc ? S.z : Hz.z + (e.z - Hz.z) * k + S.z * g; if (!disc && d.y > 0.02f) Clouds(d, i, Hz, S, st); } });
        }
        static float Frac(float x) => x - (float)Math.Floor(x); static float Sm(float a, float b, float x) { x = Mathf.Clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); }
        static float Hash(float x, float y) { x = Frac(x * 0.1031f); y = Frac(y * 0.1030f); float d = x * (y + 33.33f) + y * (x + 33.33f); x += d; y += d; return Frac((x + y) * x); }
        static float Noise(float x, float y) { float i = (float)Math.Floor(x), j = (float)Math.Floor(y), f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); float a = Hash(i, j), b = Hash(i + 1, j), c = Hash(i, j + 1), d = Hash(i + 1, j + 1); a += (b - a) * f; c += (d - c) * f; return a + (c - a) * g; }
        static void Clouds(Vector3 d, int i, Vector4 Hz, Vector4 S, float stars)
        {
            float q = 1.3f / (d.y + 0.16f), x = d.x * q + fog.w * 0.012f, y = d.z * q + fog.w * 0.012f, m = Noise(x, y) * 0.55f + Noise(x * 2.3f + 7, y * 2.3f + 7) * 0.3f + Noise(x * 5.1f + 3, y * 5.1f + 3) * 0.15f, up = Mathf.Clamp01((d.y - 0.02f) * 6), sh = 0.86f + 0.18f * Sm(0.5f, 0.75f, m), k = (1 - stars) * Sm(0.5f, 0.68f, m) * up * 0.8f, n = stars * Sm(0.45f, 0.85f, m) * up;
            rgb[i] += ((Hz.x + (1 - Hz.x) * 0.7f) * sh - rgb[i]) * k + n * (Hz.x * 0.45f + S.x * 0.12f); rgb[i + 1] += ((Hz.y + (1 - Hz.y) * 0.7f) * sh - rgb[i + 1]) * k + n * (Hz.y * 0.45f + S.y * 0.12f); rgb[i + 2] += ((Hz.z + (1 - Hz.z) * 0.7f) * sh - rgb[i + 2]) * k + n * (Hz.z * 0.45f + S.z * 0.12f);
        }
        // RcShade from RcCommon.cginc, line by line
        static float gloss, detail, flashNow; static bool shade;
        static void Shade(ref float r, ref float g, ref float b, Vector3 n, Vector3 w, float glow)
        {
            n = n.normalized; Vector3 v = eye - w; float d = v.magnitude; v /= Math.Max(d, 0.001f);
            if (detail > 0)
            {
                float ax = Math.Abs(n.x), ay = Math.Abs(n.y), az = Math.Abs(n.z), u, t; if (ay > 0.6f) { u = w.x; t = w.z; } else if (ax > az) { u = w.z; t = w.y; } else { u = w.x; t = w.y; } float near = Mathf.Clamp01(1 - d / 70) * detail, k = 0.86f + 0.26f * (Noise(u * 0.23f, t * 0.23f) * 0.6f + Noise(u * 1.3f, t * 1.3f) * 0.4f); k = 1 + (k - 1) * detail;
                float gx = (0.5f - Math.Abs(Frac(u / 4) - 0.5f)) * 4, gy = (0.5f - Math.Abs(Frac(t / 4) - 0.5f)) * 4, e = 0.012f + d * 0.0016f, seam = 1 - Sm(e, e * 2.2f, Math.Min(gx, gy)); if (Math.Max(ax, Math.Max(ay, az)) >= 0.985f) k *= 1 - seam * 0.2f * near; r *= k; g *= k; b *= k;
            }
            float l = n.x * sun.x + n.y * sun.y + n.z * sun.z, s = Sm(-0.04f, 0.1f, l) * 0.5f + Sm(0.36f, 0.52f, l) * 0.5f, up = n.y * 0.5f + 0.5f, rim = 1 - Mathf.Clamp01(Vector3.Dot(n, v)); rim = rim * rim * rim * gloss * (0.3f + 0.35f * Mathf.Clamp01(n.y + 0.4f)); float sp = Sm(0.92f, 0.97f, Vector3.Dot(n, (v + new Vector3(sun.x, sun.y, sun.z)).normalized)) * s * gloss * 0.55f;
            float F(float c, float a, float b2, float sh, float hi, float sk) { float amb = (a + (b2 - a) * up) * sh, lit = c * (amb + (hi - amb) * s) + sk * rim + sp; lit += (c * 1.08f - lit) * glow; return lit + (1 - lit) * flashNow; } r = F(r, gnd.x, sky.x, 0.6f, 1.06f, sky.x); g = F(g, gnd.y, sky.y, 0.62f, 1.04f, sky.y); b = F(b, gnd.z, sky.z, 0.74f, 1, sky.z);
            float q = fog.z * Mathf.Clamp01((d - fog.x) / Math.Max(1, fog.y - fog.x)) * 0.92f; r += (fogC.x - r) * q; g += (fogC.y - g) * q; b += (fogC.z - b) * q;
        }
        static void Draw(MeshRenderer r, Material m)
        {
            var tm = r.GetComponent<TextMesh>(); if (tm != null) { Text(tm, m); return; } var mesh = r.GetComponent<MeshFilter>()?.sharedMesh; if (mesh == null || mesh.i.Length == 0) return; if (mesh.dead) throw new Exception("Drawing a destroyed mesh on " + r.gameObject.name); Draws++; string s = m.shader.name; var t = r.transform; Quaternion q = t.rotation; var vs = new V[mesh.v.Length]; bool ink = s == "Ink", top = m.Get("_ZTest", default).x == 8;
            Vector4 tint = new Vector4(1, 1, 1, 1); float flash = 0; if (r.block != null) { if (r.block.TryGetValue(Shader.PropertyToID("_Tint"), out var tt)) tint = tt; if (r.block.TryGetValue(Shader.PropertyToID("_Flash"), out var ff)) flash = ff.x; } if (s == "Vignette") return; shade = s == "Toon" || s == "Spin"; gloss = s == "Spin" ? 1 : m.Get("_Gloss", new Vector4(0.6f, 0, 0, 0)).x; detail = m.Get("_Detail", default).x; flashNow = flash;
            for (int i = 0; i < vs.Length; i++)
            {
                Vector3 p = mesh.v[i], n = mesh.n[i]; if (s == "Spin") { var u = mesh.uv[i]; float a = fog.w * u.w + u.x * 0.4f, sn = Mathf.Sin(a), cs = Mathf.Cos(a); Vector3 c0 = new Vector3(u.x, u.y, u.z), d = p - c0; p = new Vector3(d.x * cs + d.z * sn, d.y, d.z * cs - d.x * sn) + c0; n = new Vector3(n.x * cs + n.z * sn, n.y, n.z * cs - n.x * sn); }
                Vector3 w = t.TransformPoint(p); n = (q * n).normalized; var c = mesh.c[i]; if (ink) w += n * (0.02f * Mathf.Clamp((w - eye).magnitude * 0.12f, 0.35f, 3)); var v = new V { w = w, p = inv * (w - eye), n = n, r = c.r / 255f * tint.x, g = c.g / 255f * tint.y, b = c.b / 255f * tint.z, a = c.a }; if (ink && c.a < 128) v.a = -1; if (shade) v.a = ((int)v.a & 127) / 127f; else if (ink) { v.r = 0.05f; v.g = 0.04f; v.b = 0.09f; Fog(ref v); v.a = v.a < 0 ? -1 : 1; } else v.a /= 255f; vs[i] = v;
            }
            for (int i = 0; i < mesh.i.Length; i += 3) { var a = vs[mesh.i[i]]; var b = vs[mesh.i[i + 1]]; var c = vs[mesh.i[i + 2]]; if (a.a < 0 || b.a < 0 || c.a < 0) continue; Clip(a, b, c, ink ? -1 : s == "Toon" ? 1 : 0, m.renderQueue >= 3000 && !shade, top, null); } shade = false;
        }
        static void Fog(ref V v) { float k = fog.z * Mathf.Clamp01((v.p.magnitude - fog.x) / Math.Max(1, fog.y - fog.x)) * 0.92f; v.r += (fogC.x - v.r) * k; v.g += (fogC.y - v.g) * k; v.b += (fogC.z - v.b) * k; }
        const float Near = 0.04f; static V Mix(V a, V b) { float t = (Near - a.p.z) / (b.p.z - a.p.z); return new V { p = a.p + (b.p - a.p) * t, w = a.w + (b.w - a.w) * t, n = a.n + (b.n - a.n) * t, r = a.r + (b.r - a.r) * t, g = a.g + (b.g - a.g) * t, b = a.b + (b.b - a.b) * t, a = a.a + (b.a - a.a) * t, u = a.u + (b.u - a.u) * t, v = a.v + (b.v - a.v) * t }; }
        static void Clip(V a, V b, V c, int cull, bool blend, bool top, byte[] tex) { var i = new[] { a, b, c }; var o = new List<V>(4); for (int k = 0; k < 3; k++) { var p = i[k]; var q = i[(k + 1) % 3]; if (p.p.z >= Near) o.Add(p); if (p.p.z >= Near != q.p.z >= Near) o.Add(Mix(p, q)); } for (int k = 2; k < o.Count; k++) Fill(o[0], o[k - 1], o[k], cull, blend, top, tex); }
        static void Fill(V a, V b, V c, int cull, bool blend, bool top, byte[] tex)
        {
            Tris++; float X(V v) => (v.p.x * fx / v.p.z + 1) * W / 2; float Y(V v) => (1 - v.p.y * fy / v.p.z) * H / 2; float ax = X(a), ay = Y(a), bx = X(b), by = Y(b), cx = X(c), cy = Y(c), area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.Abs(area) < 1e-6f) return; if (cull == 1 && area < 0 || cull == -1 && area > 0) return;   // y points down here: clockwise on screen = positive = Unity front face
            int x0 = (int)Mathf.Clamp(Math.Min(ax, Math.Min(bx, cx)), 0, W - 1), x1 = (int)Mathf.Clamp(Math.Max(ax, Math.Max(bx, cx)) + 1, 0, W - 1), y0 = (int)Mathf.Clamp(Math.Min(ay, Math.Min(by, cy)), 0, H - 1), y1 = (int)Mathf.Clamp(Math.Max(ay, Math.Max(by, cy)) + 1, 0, H - 1); float ia = 1 / a.p.z, ib = 1 / b.p.z, ic = 1 / c.p.z;
            void Row(int y) { for (int x = x0; x <= x1; x++)
                {
                    float px = x + 0.5f, py = y + 0.5f, w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, w2 = 1 - w0 - w1; if (w0 < 0 || w1 < 0 || w2 < 0) continue; float iz = w0 * ia + w1 * ib + w2 * ic, d = 1 / iz; int i = y * W + x; if (!top && d > z[i] + (blend ? 0 : 0)) continue; float k0 = w0 * ia * d, k1 = w1 * ib * d, k2 = w2 * ic * d, al = blend ? a.a * k0 + b.a * k1 + c.a * k2 : 1;
                    if (tex != null) { int gx = (int)(a.u * k0 + b.u * k1 + c.u * k2), gy = (int)(a.v * k0 + b.v * k1 + c.v * k2), gw = tex[0]; if (gx < 0 || gy < 0 || gx >= gw || gy >= 48) continue; al *= tex[1 + gy * gw + gx] / 255f; } if (al <= 0) continue; if (!blend) z[i] = d; i *= 3;
                    if (shade) { float R = a.r * k0 + b.r * k1 + c.r * k2, Gg = a.g * k0 + b.g * k1 + c.g * k2, Bb = a.b * k0 + b.b * k1 + c.b * k2; Shade(ref R, ref Gg, ref Bb, a.n * k0 + b.n * k1 + c.n * k2, a.w * k0 + b.w * k1 + c.w * k2, Mathf.Clamp01(a.a * k0 + b.a * k1 + c.a * k2)); rgb[i] = R; rgb[i + 1] = Gg; rgb[i + 2] = Bb; continue; }
                    rgb[i] += (a.r * k0 + b.r * k1 + c.r * k2 - rgb[i]) * al; rgb[i + 1] += (a.g * k0 + b.g * k1 + c.g * k2 - rgb[i + 1]) * al; rgb[i + 2] += (a.b * k0 + b.b * k1 + c.b * k2 - rgb[i + 2]) * al;
                } }
            if ((x1 - x0) * (y1 - y0) > 20000) System.Threading.Tasks.Parallel.For(y0, y1 + 1, Row); else for (int y = y0; y <= y1; y++) Row(y);
        }
        static readonly Dictionary<char, byte[]> glyph = new Dictionary<char, byte[]>();
        static byte[] Glyph(char ch) { if (font == null) { font = File.ReadAllBytes(Path.Combine(Program.Dir, "font.bin")); int o = 0; for (int c = 32; c < 127; c++) { int w = font[o]; glyph[(char)c] = font.Skip(o).Take(1 + w * 48).ToArray(); o += 1 + w * 48; } } return glyph.TryGetValue(ch, out var g) ? g : glyph['?']; }
        static void Text(TextMesh t, Material m)
        {
            if (string.IsNullOrEmpty(t.text)) return; Draws++; float px = t.characterSize * t.fontSize * 0.1f / 47f; var lines = t.text.Split('\n'); float lh = 47 * t.lineSpacing, H0 = lh * lines.Length; int col = (int)t.anchor % 3, row = (int)t.anchor / 3; float maxW = lines.Max(l => l.Sum(ch => (float)Glyph(ch)[0])), top = row == 0 ? 0 : row == 1 ? H0 / 2 : H0, left = col == 0 ? 0 : col == 1 ? -maxW / 2 : -maxW; bool over = m.Get("_ZTest", default).x == 8;
            for (int k = 0; k < lines.Length; k++) { float w = lines[k].Sum(ch => (float)Glyph(ch)[0]), x = left + (t.alignment == TextAlignment.Center ? (maxW - w) / 2 : 0), y = top - k * lh; foreach (char ch in lines[k]) { var g = Glyph(ch); int gw = g[0]; V P(float a, float b, float u, float v) => new V { p = inv * (t.transform.TransformPoint(new Vector3(a * px, b * px, 0)) - eye), r = t.color.r, g = t.color.g, b = t.color.b, a = t.color.a, u = u, v = v }; var A = P(x, y, 0, 0); var B = P(x + gw, y, gw, 0); var C = P(x + gw, y - 48, gw, 48); var D = P(x, y - 48, 0, 48); Clip(A, B, C, 0, true, over, g); Clip(A, C, D, 0, true, over, g); x += gw; } }
        }
    }
}
