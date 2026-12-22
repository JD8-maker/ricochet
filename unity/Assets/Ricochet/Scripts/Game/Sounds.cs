// Every sound and song is computed at startup: no audio files. Songs are built on a background thread so loading never hitches.
using System.Collections.Generic;
using System.Threading;
using UnityEngine;

namespace Ricochet
{
    public sealed class Sounds : MonoBehaviour
    {
        public static float Volume = 0.8f, MusicVolume = 0.5f; const int Rate = 22050; readonly Dictionary<string, AudioClip> clips = new Dictionary<string, AudioClip>(); readonly AudioSource[] pool = new AudioSource[18]; AudioSource music, wind; int next; readonly Dictionary<string, float> last = new Dictionary<string, float>();
        volatile float[] song; volatile string songFor; string want; public float intensity = 0.5f;

        public void Build()
        {
            clips["jump"] = Sweep(0.12f, 300, 600, 1, 0.22f); clips["boing"] = Boing(); clips["pew"] = Sweep(0.09f, 1400, 300, 1, 0.16f); clips["orb"] = Sweep(0.35f, 220, 80, 2, 0.35f); clips["catch"] = Sweep(0.15f, 500, 1300, 0, 0.5f); clips["swat"] = Noise(0.12f, 0.5f, 6000);
            clips["punch"] = Sweep(0.12f, 160, 50, 0, 0.8f, 0.4f); clips["pop"] = Noise(0.18f, 0.5f, 2500); clips["whoosh"] = Noise(0.3f, 0.25f, 900); clips["homing"] = Sweep(0.2f, 400, 1600, 1, 0.13f); clips["block"] = Sweep(0.1f, 900, 700, 1, 0.25f, 0.3f); clips["ringout"] = Sweep(0.7f, 900, 120, 1, 0.26f);
            clips["overdrive"] = Notes(0.08f, 523, 659, 784, 1047); clips["ring"] = Notes(0.06f, 1319, 1976); clips["ringloss"] = Notes(0.05f, 1760, 1480, 1245, 988); clips["grab"] = Sweep(0.08f, 240, 180, 0, 0.6f, 0.25f); clips["ui"] = Sweep(0.05f, 880, 990, 0, 0.35f);
            clips["swish"] = Noise(0.16f, 0.4f, 3200); clips["slash"] = Sweep(0.16f, 1500, 180, 2, 0.4f, 0.55f); clips["clang"] = Notes(0.05f, 2350, 3720, 3560);
            for (int i = 0; i < pool.Length; i++) { var g = Art.Node("sfx", transform); var s = g.AddComponent<AudioSource>(); s.playOnAwake = false; s.spatialBlend = 0.85f; s.minDistance = 2; s.maxDistance = 70; s.rolloffMode = AudioRolloffMode.Linear; s.dopplerLevel = 0; pool[i] = s; }
            music = Art.Node("music", transform).AddComponent<AudioSource>(); music.loop = true; music.spatialBlend = 0; music.playOnAwake = false; wind = Art.Node("wind", transform).AddComponent<AudioSource>(); wind.loop = true; wind.spatialBlend = 0; wind.clip = Wind(); wind.volume = 0; wind.Play();
        }
        public void Play(string id, Vector3 at, float vol)
        {
            if (!clips.TryGetValue(id, out var c)) return; float t = Time.unscaledTime; if (last.TryGetValue(id, out float l) && t - l < 0.035f) return; last[id] = t;
            var s = pool[next]; next = (next + 1) % pool.Length; s.transform.position = at; s.clip = c; s.volume = Mathf.Clamp01(vol) * Volume; s.pitch = 1 + Random.Range(-0.08f, 0.08f); s.Play();
        }
        public void Tick(float speed, float dt) { wind.volume = Mathf.MoveTowards(wind.volume, Mathf.Clamp01((speed - 10) / 35) * 0.5f * Volume, dt); wind.pitch = 0.8f + Mathf.Clamp01(speed / 60) * 0.7f; music.volume = Mathf.MoveTowards(music.volume, MusicVolume * (0.35f + 0.4f * intensity), dt * 0.5f); if (song != null && songFor == want) { var d = song; song = null; Art.Kill(music.clip); var c = AudioClip.Create("song", d.Length, 1, Rate, false); c.SetData(d, 0); music.clip = c; music.volume = 0; music.Play(); } }
        public void Song(string id) { if (want == id) return; want = id; string me = id; var th = new Thread(() => { var d = Compose(me); if (want == me) { songFor = me; song = d; } }) { IsBackground = true, Priority = System.Threading.ThreadPriority.BelowNormal }; th.Start(); }

        // ---- a band made of math: 8 bars, looped. Same map = same song.
        public static float[] Compose(string id)
        {
            uint h = 2166136261; foreach (char ch in id) h = (h ^ ch) * 16777619; float bpm = 104 + h % 52; int root = 40 + (int)(h / 7 % 10); bool minor = h / 11 % 3 != 0; int step = (int)(Rate * 60 / bpm / 4), n = step * 128; var o = new float[n]; uint rs = h | 1; float R() { rs = rs * 1664525 + 1013904223; return (rs >> 9) / 8388608f; }
            int[][] progs = { new[] { 0, 5, 3, 7 }, new[] { 0, 8, 3, 10 }, new[] { 0, 3, 5, 10 }, new[] { 0, 7, 8, 5 } }; var prog = progs[h / 13 % 4]; int[] tri = minor ? new[] { 0, 3, 7, 12 } : new[] { 0, 4, 7, 12 }, scale = minor ? new[] { 0, 3, 5, 7, 10, 12 } : new[] { 0, 2, 4, 7, 9, 12 }; int style = (int)(h / 17 % 3), lead = 2;
            float F(int m) => 440 * (float)System.Math.Pow(2, (m - 69) / 12.0);
            void Tone(int at, float dur, float f, int w, float vol) { int len = (int)(dur * Rate); double ph = 0; for (int i = 0; i < len; i++) { ph += f / Rate; double p = ph - System.Math.Floor(ph); float t = i / (float)len, env = System.Math.Min(1, i / 60f) * (1 - t) * (1 - t), x = w == 0 ? (float)System.Math.Sin(p * 6.2831853) : w == 1 ? (p < 0.5 ? 0.6f : -0.6f) : (float)(System.Math.Abs(p * 4 - 2) - 1); o[(at + i) % n] += x * env * vol; } }
            void Kick(int at) { double ph = 0; for (int i = 0; i < 3800; i++) { float t = i / 3800f; ph += (150 * (1 - t) * (1 - t) + 42) / Rate; o[(at + i) % n] += (float)System.Math.Sin(ph * 6.2831853) * (1 - t) * 0.5f; } }
            void Hiss(int at, int len, float vol, float lp) { float y = 0; for (int i = 0; i < len; i++) { float w = R() * 2 - 1; y += (w - y) * lp; float t = 1 - i / (float)len; o[(at + i) % n] += (lp < 1 ? y : w - y * 0.5f) * t * t * vol; } }
            for (int s = 0; s < 128; s++)
            {
                int at = s * step, c = root + prog[s / 16 % 4], b = s % 16; if (style == 0 ? b % 4 == 0 : style == 1 ? b == 0 || b == 6 || b == 10 : b == 0 || b == 3 || b == 8 || b == 11) Kick(at); if (b == 4 || b == 12) Hiss(at, 2600, 0.3f, 0.6f); if (b % 2 == 0) Hiss(at, b % 4 == 2 ? 1500 : 600, 0.07f, 1);
                if (style == 1 ? b % 4 != 1 : b % 2 == 0) Tone(at, 0.2f, F(c - (b % 4 == 2 ? 0 : 12)), 1, 0.17f); Tone(at, 0.16f, F(c + 24 + tri[s % 4]), 2, 0.1f); if (b == 0) for (int k = 0; k < 3; k++) Tone(at, step * 15f / Rate, F(c + 12 + tri[k]), 0, 0.09f);
                if (s >= 64 && (b % 4 == 0 || R() < 0.3f)) { lead = System.Math.Max(0, System.Math.Min(5, lead + (int)(R() * 5) - 2)); Tone(at, 0.3f, F(root + 36 + scale[lead]), 1, 0.07f); }
            }
            for (int i = 0; i < n; i++) o[i] = (float)System.Math.Tanh(o[i] * 1.1f) * 0.8f; return o;
        }

        // ---- effects
        static AudioClip Make(float[] d) { var c = AudioClip.Create("rc", d.Length, 1, Rate, false); c.SetData(d, 0); return c; }
        static float Osc(int w, float p) { p -= Mathf.Floor(p); return w == 1 ? p < 0.5f ? 1 : -1 : w == 2 ? p * 2 - 1 : Mathf.Sin(p * Mathf.PI * 2); }
        static AudioClip Sweep(float dur, float f0, float f1, int w, float vol, float noise = 0)
        {
            int n = (int)(dur * Rate); var d = new float[n]; float p = 0; uint s = 1234; for (int i = 0; i < n; i++) { float t = i / (float)n; p += Mathf.Lerp(f0, f1, t) / Rate; s = s * 1664525u + 1013904223u; float z = (s >> 9) / 8388608f * 2 - 1; d[i] = (Osc(w, p) * (1 - noise) + z * noise) * Mathf.Min(1, t * 40) * (1 - t) * (1 - t) * vol; } return Make(d);
        }
        static AudioClip Noise(float dur, float vol, float cut)
        { int n = (int)(dur * Rate); var d = new float[n]; float lp = 0, a = Mathf.Clamp01(cut / Rate * 6.28f); uint s = 777; for (int i = 0; i < n; i++) { float t = i / (float)n; s = s * 1664525u + 1013904223u; lp += ((s >> 9) / 8388608f * 2 - 1 - lp) * a; d[i] = lp * Mathf.Min(1, t * 30) * (1 - t) * vol * 2; } return Make(d); }
        static AudioClip Wind() { int n = Rate * 2; var d = new float[n]; float lp = 0; uint s = 99; for (int i = 0; i < n; i++) { s = s * 1664525u + 1013904223u; lp += ((s >> 9) / 8388608f * 2 - 1 - lp) * 0.09f; d[i] = lp * 1.4f; } for (int i = 0; i < 2000; i++) { float k = i / 2000f; d[i] = d[i] * k + d[n - 2000 + i] * (1 - k); } var o = new float[n - 2000]; System.Array.Copy(d, o, o.Length); return Make(o); }
        static AudioClip Boing() { int n = (int)(0.45f * Rate); var d = new float[n]; float p = 0; for (int i = 0; i < n; i++) { float t = i / (float)n; p += (180 + 260 * t + Mathf.Sin(t * 60) * 60 * (1 - t)) / Rate; d[i] = Mathf.Sin(p * Mathf.PI * 2) * (1 - t) * 0.5f; } return Make(d); }
        static AudioClip Notes(float each, params float[] f) { int per = (int)(each * Rate); var d = new float[per * f.Length]; for (int k = 0; k < f.Length; k++) { float p = 0; for (int i = 0; i < per; i++) { p += f[k] / Rate; d[k * per + i] = Osc(1, p) * (1 - i / (float)per) * 0.16f; } } return Make(d); }
    }
}
