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
        public static int W = 960, H = 540; static float[] z; static float[] rgb; static byte[] font; static Vector3 eye; static Quaternion inv; static float fx, fy; static Vector4 sun, sky, gnd, fogC, fog; public static int Tris, Draws;
        struct V { public Vector3 p, w, n; public float r, g, b, a, u, v; }
        static Vector4 G(string n) => Shader.G.TryGetValue(Shader.PropertyToID(n), out var v) ? v : default;
        public static void Shot(string file)
        {
            var cam = UnityEngine.Object.FindObjectsOfType<Camera>().First(c => c.gameObject.activeInHierarchy); eye = cam.transform.position; inv = Quaternion.Inverse(cam.transform.rotation); fy = 1 / Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad); fx = fy * H / W; z = Enumerable.Repeat(1e9f, W * H).ToArray(); rgb = new float[W * H * 3]; Tris = Draws = 0; sun = G("_RcSunDir"); sky = G("_RcSky"); gnd = G("_RcGround"); fogC = G("_RcFogCol"); fog = G("_RcFog"); Sky(cam);
            var list = new List<(MeshRenderer r, Material m, float d)>(); foreach (var g in GameObject.All) if (g.activeInHierarchy) { var r = g.GetComponent<MeshRenderer>(); if (r != null) foreach (var m in r.sharedMaterials) list.Add((r, m, (g.transform.position - eye).magnitude)); } foreach (var q in list.OrderBy(q => q.m.renderQueue).ThenByDescending(q => q.m.renderQueue >= 3000 ? q.d : 0)) Draw(q.r, q.m);
            var o = new byte[W * H * 3]; for (int i = 0; i < o.Length; i++) o[i] = (byte)(Mathf.Clamp01(rgb[i]) * 255); using var f = File.Create(file); var h = System.Text.Encoding.ASCII.GetBytes($"P6 {W} {H} 255\n"); f.Write(h, 0, h.Length); f.Write(o, 0, o.Length);
        }
        static void Sky(Camera c)
        {
            var m = RenderSettings.skybox; Vector4 T = m.Get("_Top", default), Hz = m.Get("_Horizon", default), B = m.Get("_Bottom", default), S = m.Get("_Sun", default); float ss = m.Get("_SunSize", default).x, gl = m.Get("_Glow", default).x;
            for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { Vector3 d = (c.transform.rotation * new Vector3((x * 2f / W - 1) / fx, (1 - y * 2f / H) / fy, 1)).normalized; float k = (float)Math.Pow(Math.Abs(d.y), d.y > 0 ? 0.55 : 0.4), s = Math.Max(0, d.x * sun.x + d.y * sun.y + d.z * sun.z), g = gl * ((float)Math.Pow(s, 60) + 0.35f * (float)Math.Pow(s, 6)); var e = d.y > 0 ? T : B; bool disc = s > 1 - ss * ss * 0.5f; int i = (y * W + x) * 3; rgb[i] = disc ? S.x : Hz.x + (e.x - Hz.x) * k + S.x * g; rgb[i + 1] = disc ? S.y : Hz.y + (e.y - Hz.y) * k + S.y * g; rgb[i + 2] = disc ? S.z : Hz.z + (e.z - Hz.z) * k + S.z * g; }
        }
        static void Draw(MeshRenderer r, Material m)
        {
            var tm = r.GetComponent<TextMesh>(); if (tm != null) { Text(tm, m); return; } var mesh = r.GetComponent<MeshFilter>()?.sharedMesh; if (mesh == null || mesh.i.Length == 0) return; if (mesh.dead) throw new Exception("Drawing a destroyed mesh on " + r.gameObject.name); Draws++; string s = m.shader.name; var t = r.transform; Quaternion q = t.rotation; var vs = new V[mesh.v.Length]; bool ink = s == "Ink", top = m.Get("_ZTest", default).x == 8;
            Vector4 tint = new Vector4(1, 1, 1, 1); float flash = 0; if (r.block != null) { if (r.block.TryGetValue(Shader.PropertyToID("_Tint"), out var tt)) tint = tt; if (r.block.TryGetValue(Shader.PropertyToID("_Flash"), out var ff)) flash = ff.x; } if (s == "Vignette") return;
            for (int i = 0; i < vs.Length; i++)
            {
                Vector3 p = mesh.v[i], n = mesh.n[i]; if (s == "Spin") { var u = mesh.uv[i]; float a = fog.w * u.w + u.x * 0.4f, sn = Mathf.Sin(a), cs = Mathf.Cos(a); Vector3 c0 = new Vector3(u.x, u.y, u.z), d = p - c0; p = new Vector3(d.x * cs + d.z * sn, d.y, d.z * cs - d.x * sn) + c0; n = new Vector3(n.x * cs + n.z * sn, n.y, n.z * cs - n.x * sn); }
                Vector3 w = t.TransformPoint(p); n = (q * n).normalized; var c = mesh.c[i]; if (ink) w += n * (0.02f * Mathf.Clamp((w - eye).magnitude * 0.12f, 0.35f, 3)); var v = new V { w = w, p = inv * (w - eye), n = n, r = c.r / 255f * tint.x, g = c.g / 255f * tint.y, b = c.b / 255f * tint.z, a = c.a }; if (ink && c.a < 128) v.a = -1; if (s == "Toon" || s == "Spin") Lit(ref v, flash); else if (ink) { v.r = 0.05f; v.g = 0.04f; v.b = 0.09f; Fog(ref v); v.a = v.a < 0 ? -1 : 1; } else v.a /= 255f; vs[i] = v;
            }
            for (int i = 0; i < mesh.i.Length; i += 3) { var a = vs[mesh.i[i]]; var b = vs[mesh.i[i + 1]]; var c = vs[mesh.i[i + 2]]; if (a.a < 0 || b.a < 0 || c.a < 0) continue; Clip(a, b, c, ink ? -1 : s == "Toon" ? 1 : 0, m.renderQueue >= 3000, top, null); }
        }
        static void Lit(ref V v, float flash) { int bits = (int)v.a; float glow = (bits & 127) / 127f, l = v.n.x * sun.x + v.n.y * sun.y + v.n.z * sun.z, band = l > 0.45f ? 1 : l > 0.02f ? 0.82f : 0.62f, k = v.n.y * 0.5f + 0.5f; float F(float c, float a, float b) { float lit = c * (band + 0.04f) * (1 + (a + (b - a) * k - 1) * 0.35f); lit += (c * 1.08f - lit) * glow; return lit + (1 - lit) * flash; } v.r = F(v.r, gnd.x, sky.x); v.g = F(v.g, gnd.y, sky.y); v.b = F(v.b, gnd.z, sky.z); v.a = 1; Fog(ref v); }
        static void Fog(ref V v) { float k = fog.z * Mathf.Clamp01((v.p.magnitude - fog.x) / Math.Max(1, fog.y - fog.x)) * 0.92f; v.r += (fogC.x - v.r) * k; v.g += (fogC.y - v.g) * k; v.b += (fogC.z - v.b) * k; }
        const float Near = 0.04f; static V Mix(V a, V b) { float t = (Near - a.p.z) / (b.p.z - a.p.z); return new V { p = a.p + (b.p - a.p) * t, r = a.r + (b.r - a.r) * t, g = a.g + (b.g - a.g) * t, b = a.b + (b.b - a.b) * t, a = a.a + (b.a - a.a) * t, u = a.u + (b.u - a.u) * t, v = a.v + (b.v - a.v) * t }; }
        static void Clip(V a, V b, V c, int cull, bool blend, bool top, byte[] tex) { var i = new[] { a, b, c }; var o = new List<V>(4); for (int k = 0; k < 3; k++) { var p = i[k]; var q = i[(k + 1) % 3]; if (p.p.z >= Near) o.Add(p); if (p.p.z >= Near != q.p.z >= Near) o.Add(Mix(p, q)); } for (int k = 2; k < o.Count; k++) Fill(o[0], o[k - 1], o[k], cull, blend, top, tex); }
        static void Fill(V a, V b, V c, int cull, bool blend, bool top, byte[] tex)
        {
            Tris++; float X(V v) => (v.p.x * fx / v.p.z + 1) * W / 2; float Y(V v) => (1 - v.p.y * fy / v.p.z) * H / 2; float ax = X(a), ay = Y(a), bx = X(b), by = Y(b), cx = X(c), cy = Y(c), area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.Abs(area) < 1e-6f) return; if (cull == 1 && area < 0 || cull == -1 && area > 0) return;   // y points down here: clockwise on screen = positive = Unity front face
            int x0 = (int)Mathf.Clamp(Math.Min(ax, Math.Min(bx, cx)), 0, W - 1), x1 = (int)Mathf.Clamp(Math.Max(ax, Math.Max(bx, cx)) + 1, 0, W - 1), y0 = (int)Mathf.Clamp(Math.Min(ay, Math.Min(by, cy)), 0, H - 1), y1 = (int)Mathf.Clamp(Math.Max(ay, Math.Max(by, cy)) + 1, 0, H - 1); float ia = 1 / a.p.z, ib = 1 / b.p.z, ic = 1 / c.p.z;
            for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++)
                {
                    float px = x + 0.5f, py = y + 0.5f, w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, w2 = 1 - w0 - w1; if (w0 < 0 || w1 < 0 || w2 < 0) continue; float iz = w0 * ia + w1 * ib + w2 * ic, d = 1 / iz; int i = y * W + x; if (!top && d > z[i] + (blend ? 0 : 0)) continue; float k0 = w0 * ia * d, k1 = w1 * ib * d, k2 = w2 * ic * d, al = blend ? a.a * k0 + b.a * k1 + c.a * k2 : 1;
                    if (tex != null) { int gx = (int)(a.u * k0 + b.u * k1 + c.u * k2), gy = (int)(a.v * k0 + b.v * k1 + c.v * k2), gw = tex[0]; if (gx < 0 || gy < 0 || gx >= gw || gy >= 48) continue; al *= tex[1 + gy * gw + gx] / 255f; } if (al <= 0) continue; if (!blend) z[i] = d; i *= 3; rgb[i] += (a.r * k0 + b.r * k1 + c.r * k2 - rgb[i]) * al; rgb[i + 1] += (a.g * k0 + b.g * k1 + c.g * k2 - rgb[i + 1]) * al; rgb[i + 2] += (a.b * k0 + b.b * k1 + c.b * k2 - rgb[i + 2]) * al;
                }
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
