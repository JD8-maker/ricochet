// The menu is a panel floating in the world: point at it with the right controller (or the mouse) and pull the trigger (or click).
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Ricochet
{
    /// <summary>What you picked last time. Saved on the device.</summary>
    public sealed class Prefs
    {
        public int fighter, map, mode, blade = 1, level = 1, cpus = 7, turn = 1, vignette = 1, sound = 8, music = 5, mouse = 5;
        static readonly string[] Keys = { "fighter", "map", "mode", "blade", "level", "cpus", "turn", "vignette", "sound", "music", "mouse" };
        int this[int i] { get => i == 0 ? fighter : i == 1 ? map : i == 2 ? mode : i == 3 ? blade : i == 4 ? level : i == 5 ? cpus : i == 6 ? turn : i == 7 ? vignette : i == 8 ? sound : i == 9 ? music : mouse; set { switch (i) { case 0: fighter = value; break; case 1: map = value; break; case 2: mode = value; break; case 3: blade = value; break; case 4: level = value; break; case 5: cpus = value; break; case 6: turn = value; break; case 7: vignette = value; break; case 8: sound = value; break; case 9: music = value; break; default: mouse = value; break; } } }
        public void Load() { for (int i = 0; i < Keys.Length; i++) this[i] = PlayerPrefs.GetInt("rc." + Keys[i], this[i]); Apply(); }
        public void Save() { for (int i = 0; i < Keys.Length; i++) PlayerPrefs.SetInt("rc." + Keys[i], this[i]); PlayerPrefs.Save(); Apply(); }
        void Apply() { Sounds.Volume = sound / 10f; Sounds.MusicVolume = music / 10f; }
    }

    public sealed class Menu
    {
        const float W = 2.7f, H = 1.62f; readonly Game game; readonly Transform root, stage; readonly Geo g = new Geo(), dot = new Geo(); readonly Mesh mesh, dotMesh; readonly List<Label> labels = new List<Label>(); int used, page; FighterView preview; int previewOf = -1; float clock;
        sealed class Btn { public Rect r; public Action go; } readonly List<Btn> btns = new List<Btn>(); int hover = -1, tape = -1; bool dirty = true; public bool Open { get; private set; }
        static readonly Color32 Panel = new Color32(20, 14, 46, 235), Box = new Color32(48, 36, 96, 255), Hot = new Color32(96, 72, 190, 255), On = new Color32(255, 210, 31, 255), Go = new Color32(255, 61, 130, 255), Dark = new Color32(30, 22, 66, 255); static readonly Color White = Color.white, Soft = new Color(0.78f, 0.75f, 0.95f), Yell = new Color(1, 0.84f, 0.2f), Mint = new Color(0.4f, 1, 0.7f), Pinky = new Color(1, 0.5f, 0.6f), Ink = new Color(0.08f, 0.05f, 0.2f);
        public static readonly string[] Modes = { "BRAWL", "TEAMS", "ROYALE", "BOSS", "EXPLORE", "TUTORIAL" }, ModeBlurb = { "1 on 1. First to 5.", "Your team vs theirs. First to 15.", "Everybody. One life. The storm shrinks.", "OVERCLOCK. 3x your size. Dodge the tells.", "No fighting. 5 shards, 1 hidden tape.", "9 steps. Takes two minutes." }, Levels = { "CHILL", "NORMAL", "SWEATY" }, Turns = { "SNAP 30", "SNAP 45", "SNAP 90", "SMOOTH" }, Vigs = { "OFF", "ON", "STRONG" };

        public Menu(Game game) { this.game = game; root = new GameObject("Menu").transform; mesh = g.Push(null); dotMesh = dot.Push(null); Art.Show(Art.Node("panel", root), mesh, Art.FlatTop); Art.Show(Art.Node("pointer", root), dotMesh, new Material(Art.FlatTop) { renderQueue = 4020 }); stage = Art.Node("stage", null).transform; stage.gameObject.SetActive(false); root.gameObject.SetActive(false); }
        public void Show(bool on) { Open = on; dirty = true; root.gameObject.SetActive(on); stage.gameObject.SetActive(on); }
        public void Place(Transform cam, bool vr)
        {
            if (vr) { Vector3 f = cam.forward.Flat().sqrMagnitude > 0.01f ? cam.forward.Flat().normalized : Vector3.forward; root.SetParent(null, false); root.localScale = Vector3.one; root.SetPositionAndRotation(cam.position + f * 1.75f + Vector3.down * 0.1f, Quaternion.LookRotation(f)); }
            else { var c = cam.GetComponent<Camera>(); float h = Mathf.Tan(c.fieldOfView * 0.5f * Mathf.Deg2Rad) * 2 * 1.5f, s = Mathf.Min(h * 0.94f / H, h * c.aspect * 0.96f / W); root.SetParent(cam, false); root.localPosition = Vector3.forward * 1.5f; root.localRotation = Quaternion.identity; root.localScale = Vector3.one * s; }
        }

        // ---------------------------------------------------------------- pointing
        public void Tick(Ray ray, bool click, Vector2 stick, float dt)
        {
            if (!Open) return; clock += dt; Vector3 n = root.forward; float den = Vector3.Dot(ray.direction, n); int was = hover; hover = -1; dot.Clear(); if (den > 0.05f)
            {
                float t = Vector3.Dot(root.position - ray.origin, n) / den; Vector3 q = root.InverseTransformPoint(ray.origin + ray.direction * t); if (t > 0 && Mathf.Abs(q.x) < W * 0.6f && Mathf.Abs(q.y) < H * 0.6f) { for (int i = 0; i < btns.Count; i++) if (btns[i].r.Contains(new Vector2(q.x, q.y))) hover = i; dot.Rect(q.x - 0.01f, q.y - 0.01f, 0.02f, 0.02f, Color.white, -0.01f); }
            }
            dot.Push(dotMesh); if (hover != was) { dirty = true; if (hover >= 0) { game.sounds.Play("ui", root.position, 0.3f); game.Buzz(false, 0.2f, 0.02f); } } if (click && hover >= 0) { game.sounds.Play("catch", root.position, 0.4f); btns[hover].go(); dirty = true; if (!Open) return; }
            if (dirty) Draw(); if (preview != null) { stage.SetPositionAndRotation(root.TransformPoint(new Vector3(1.02f, -0.02f, -0.02f)), root.rotation * Quaternion.Euler(0, 180 + Mathf.Sin(clock * 0.8f) * 35, 0)); stage.localScale = root.lossyScale * 0.31f; preview.Animate(dt, 5, 0, true, 0, false, false); preview.root.SetActive(page == 0); }
        }

        // ---------------------------------------------------------------- drawing
        Label Text(float x, float y, float size, string s, Color c, TextAnchor a = TextAnchor.MiddleCenter) { if (used == labels.Count) labels.Add(new Label("t", root, size, a, true)); var l = labels[used++]; l.mesh.anchor = a; l.mesh.alignment = a == TextAnchor.MiddleCenter || a == TextAnchor.UpperCenter ? TextAlignment.Center : TextAlignment.Left; l.On(true); l.Size(size); l.Set(s, c); l.t.localPosition = new Vector3(x, y, -0.004f); return l; }
        void Button(float x, float y, float w, float h, string s, Action go, Color32 fill, Color text, float size = 0.05f) { bool hot = btns.Count == hover; if (hot) g.Rect(x - 0.008f, y - 0.008f, w + 0.016f, h + 0.016f, Color.white); g.Rect(x, y, w, h, hot && fill.Equals(Box) ? Hot : fill); Text(x + w / 2, y + h / 2, size, s, text); btns.Add(new Btn { r = new Rect(x, y, w, h), go = go }); }
        void Pick(float x, float y, float w, string name, string value, Action<int> step) { Text(x, y + 0.045f, 0.038f, name, Soft, TextAnchor.MiddleLeft); float bx = x + 0.3f; Button(bx, y, 0.09f, 0.09f, "<", () => step(-1), Box, White); g.Rect(bx + 0.1f, y, w - 0.5f, 0.09f, Dark); Text(bx + 0.1f + (w - 0.5f) / 2, y + 0.045f, 0.042f, value, White); Button(bx + w - 0.39f, y, 0.09f, 0.09f, ">", () => step(1), Box, White); }
        static int Wrap(int v, int d, int n) => ((v + d) % n + n) % n;

        void Draw()
        {
            dirty = false; g.Clear(); btns.Clear(); used = 0; g.Rect(-W / 2, -H / 2, W, H, Panel); g.Rect(-W / 2, H / 2 - 0.012f, W, 0.012f, Go); Text(-W / 2 + 0.06f, H / 2 - 0.1f, 0.13f, "RICOCHET", Yell, TextAnchor.MiddleLeft); string[] tabs = { "PLAY", "STORY", "OPTIONS", "CONTROLS" };
            for (int i = 0; i < 4; i++) { int k = i; Button(-0.32f + i * 0.41f, H / 2 - 0.16f, 0.39f, 0.11f, tabs[i], () => { page = k; }, page == i ? On : Box, page == i ? Ink : White, 0.048f); }
            if (page == 0) DrawPlay(); else if (page == 1) DrawStory(); else if (page == 2) DrawOptions(); else DrawControls(); for (int i = used; i < labels.Count; i++) labels[i].On(false); g.Push(mesh);
        }
        void DrawPlay()
        {
            var p = game.prefs; var R = game.roster; var d = R[p.fighter]; float x0 = -W / 2 + 0.06f; for (int i = 0; i < R.Count; i++) { int k = i; float x = x0 + i % 4 * 0.29f, y = 0.48f - i / 4 * 0.125f; Button(x, y, 0.28f, 0.115f, R[i].name, () => { p.fighter = k; p.Save(); }, p.fighter == i ? On : Box, p.fighter == i ? Ink : White, R[i].name.Length > 7 ? 0.034f : 0.042f); g.Rect(x, y, 0.014f, 0.115f, R[i].body); }
            float mx = -0.1f; Text(mx, 0.55f, 0.085f, d.name, White, TextAnchor.MiddleLeft); Text(mx, 0.475f, 0.04f, d.role.ToUpperInvariant(), Yell, TextAnchor.MiddleLeft); Text(mx, 0.44f, 0.036f, Label.Wrap(d.blurb, 44), Soft, TextAnchor.UpperLeft); Text(mx, 0.22f, 0.034f, Label.Wrap("+ " + d.plus, 46), Mint, TextAnchor.UpperLeft); Text(mx, 0.12f, 0.034f, Label.Wrap("- " + d.minus, 46), Pinky, TextAnchor.UpperLeft);
            void Row(int i, string n, string v, Action<int> f) => Pick(x0 + i % 2 * 1.2f, -0.11f - i / 2 * 0.115f, 1.15f, n, v, s => { f(s); p.Save(); });
            Row(0, "MODE", Modes[p.mode], s => p.mode = Wrap(p.mode, s, 6)); var M = game.InMatch ? game.Current : null; var held = M?.left.blade; Row(1, "SWORD", M == null ? "FIND ONE IN THE MAP" : held == null ? "FISTS" : held.name, s => M?.CycleSword(s)); Row(2, "MAP", game.MapName(p.map), s => { p.map = Wrap(p.map, s, game.maps.Length); }); Row(3, "CPUS", Levels[p.level] + (p.mode == 1 || p.mode == 2 ? " x" + p.cpus : ""), s => { p.level = Wrap(p.level, s, 3); });
            Text(x0, -0.4f, 0.038f, ModeBlurb[p.mode], Soft, TextAnchor.MiddleLeft); Text(x0, -0.46f, 0.034f, held == null ? "Left hand = close combat: swing it. Touch a floating sword to keep it." : "Left hand: " + held.desc + ". You have " + (M.swords.Count - 1) + "/6 swords.", Soft, TextAnchor.MiddleLeft);
            if (game.InMatch) { Button(x0, -0.75f, 0.8f, 0.17f, game.MatchOver ? "RUN IT BACK" : "KEEP PLAYING", () => { if (game.MatchOver) game.Launch(); else game.Resume(); }, Go, White, 0.085f); Button(x0 + 0.85f, -0.75f, 0.8f, 0.17f, "NEW MATCH", game.Launch, Box, White, 0.07f); }
            else Button(x0, -0.75f, 1.65f, 0.19f, "BREAK THE MOMENTUM", game.Launch, Go, White, 0.095f);
            if (previewOf != p.fighter) { previewOf = p.fighter; preview?.Kill(); preview = new FighterView(d, stage, false); preview.OnTop(); }
        }
        void DrawStory()
        {
            var s = game.story; float x0 = -W / 2 + 0.06f; if (s == null) return; var c = s.Get(game.roster[game.prefs.fighter].id); Text(x0, 0.56f, 0.05f, "TAPES " + s.found.Count + "/" + s.tapes.Count, Yell, TextAnchor.MiddleLeft); Text(x0, 0.5f, 0.032f, "One is hidden on every map. EXPLORE mode helps.", Soft, TextAnchor.MiddleLeft);
            for (int i = 0; i < s.tapes.Count; i++) { int k = i; var t = s.tapes[i]; bool have = s.found.Contains(t.map); int m = Array.IndexOf(game.maps, t.map); Button(x0 + i % 3 * 0.33f, 0.36f - i / 3 * 0.125f, 0.32f, 0.115f, have ? game.MapName(m) : "? ? ?", () => { tape = have ? k : -2 - m; }, tape == i ? On : have ? Box : Dark, tape == i ? Ink : have ? White : Soft, 0.028f); }
            float x = -0.24f, y = 0.56f; if (tape >= 0) { Text(x, y, 0.05f, s.tapes[tape].who, Yell, TextAnchor.MiddleLeft); Text(x, y - 0.05f, 0.042f, Label.Wrap(s.tapes[tape].text, 58), White, TextAnchor.UpperLeft); }
            else if (tape < -1) { Text(x, y, 0.05f, "LOCKED", Yell, TextAnchor.MiddleLeft); Text(x, y - 0.05f, 0.042f, "Go find it on " + game.MapName(-2 - tape) + ".", White, TextAnchor.UpperLeft); } else { Text(x, y, 0.05f, "WHAT IS THIS PLACE", Yell, TextAnchor.MiddleLeft); Text(x, y - 0.05f, 0.037f, Label.Wrap(s.found.Count >= s.tapes.Count ? s.ending : string.Join(" ", s.premise), 66), White, TextAnchor.UpperLeft); }
            if (c != null) { var rv = game.roster.Find(f => f.id == c.rival); Text(x, -0.12f, 0.05f, c.id.ToUpperInvariant() + "  vs  " + (rv != null ? rv.name : "?"), Yell, TextAnchor.MiddleLeft); Text(x, -0.17f, 0.036f, Label.Wrap("Wants: " + c.want, 66), Mint, TextAnchor.UpperLeft); int[] need = { 0, 6, 14 }; float ay = -0.29f; for (int i = 0; i < c.arc.Length && i < 3; i++) { string a = Label.Wrap(i < s.ArcOpen ? c.arc[i] : "Find " + need[i] + " tapes to unlock part " + (i + 1) + ".", 70); Text(x, ay, 0.034f, a, i < s.ArcOpen ? White : Soft, TextAnchor.UpperLeft); ay -= 0.05f + a.Split('\n').Length * 0.036f; } }
        }
        void DrawOptions()
        {
            var p = game.prefs; float x = -0.75f, y = 0.42f; void Row(string n, string v, Action<int> f) { Pick(x, y, 1.5f, n, v, s => { f(s); p.Save(); }); y -= 0.13f; }
            Row("TURNING", Turns[p.turn], s => p.turn = Wrap(p.turn, s, 4)); Row("TUNNEL VISION", Vigs[p.vignette], s => p.vignette = Wrap(p.vignette, s, 3)); Row("SOUND", p.sound * 10 + "%", s => p.sound = Mathf.Clamp(p.sound + s, 0, 10)); Row("MUSIC", p.music * 10 + "%", s => p.music = Mathf.Clamp(p.music + s, 0, 10)); Row("CPU COUNT", p.cpus.ToString(), s => p.cpus = Mathf.Clamp(p.cpus + s, 3, 11)); Row("MOUSE SPEED", p.mouse.ToString(), s => p.mouse = Mathf.Clamp(p.mouse + s, 1, 10));
            Text(0, -0.5f, 0.038f, "Feeling sick? SNAP 45 + TUNNEL VISION STRONG, and take a break. Seriously.\nLaggy? Lower CPU COUNT.", Soft);
        }
        void DrawControls()
        {
            string[] a = { "MOVE", "TURN", "JUMP", "BOOST / DASH", "SLIDE / GROUND POUND", "HOMING ATTACK", "SHOOT", "HEAVY ORB", "CHANGE GUN", "SWORD / PUNCH", "SWAP SWORD", "REFLECT A BULLET", "EXPLODE / RIDE IT", "ORBIT IT", "SLOW-MO TO PICK", "GRAB, CATCH, CLIMB", "BLOCK IN A SKY DUEL", "MENU" }, b = { "left stick", "right stick", "A", "left stick click, or X", "right stick click", "look + B", "right trigger", "hold trigger (blaster)", "right stick up / down", "swing your left hand", "left grip + right stick", "X (else it dashes)", "left grip / trigger + X", "left grip + Y", "tap Y", "grips", "both fists up", "hold Y" }, c = { "WASD", "mouse", "SPACE", "hold / tap SHIFT", "C", "look + Q", "left click", "hold left click", "wheel or 1-9", "right click", "B", "N", "L / J", "U", "Z", "hold F", "hold C", "ESC" };
            float y = 0.5f; Text(-1.2f, y, 0.042f, "DO THIS", Yell, TextAnchor.MiddleLeft); Text(-0.1f, y, 0.042f, "QUEST", Yell, TextAnchor.MiddleLeft); Text(0.72f, y, 0.042f, "KEYBOARD", Yell, TextAnchor.MiddleLeft); for (int i = 0; i < a.Length; i++) { y -= 0.066f; if (i % 2 == 0) g.Rect(-1.25f, y - 0.033f, 2.5f, 0.066f, Dark); Text(-1.2f, y, 0.036f, a[i], White, TextAnchor.MiddleLeft); Text(-0.1f, y, 0.036f, b[i], Soft, TextAnchor.MiddleLeft); Text(0.72f, y, 0.036f, c[i], Soft, TextAnchor.MiddleLeft); }
        }
    }
}
