// Health, boost, ammo, score, subtitles. On a monitor it sits in the corners; in VR it floats low and lazily follows your head.
using UnityEngine;

namespace Ricochet
{
    public sealed class Hud
    {
        readonly Transform root, front; readonly Geo g = new Geo(); readonly Mesh mesh; readonly Label hp, gun, blade, score, big, sub, talk, who, info; readonly bool vr; float yaw, talkUntil, shownHp = 100; bool placed; string talkText = "";
        static readonly Color32 Back = new Color32(16, 12, 38, 190), Green = new Color32(77, 255, 136, 255), Gold = new Color32(255, 210, 31, 255), Red = new Color32(255, 83, 108, 255), Cyan = new Color32(77, 214, 255, 255), Pink = new Color32(255, 61, 242, 255);
        public Hud(Transform cam, bool isVr)
        {
            vr = isVr; root = Art.Node("HUD", vr ? null : cam).transform; front = Art.Node("front", root).transform; mesh = g.Push(null); Art.Show(Art.Node("bars", front), mesh, Art.FlatTop); Label L(string n, float s, TextAnchor a) => new Label(n, front, s, a, true);
            hp = L("hp", 0.05f, TextAnchor.MiddleLeft); gun = L("gun", 0.05f, TextAnchor.MiddleRight); blade = L("blade", 0.036f, TextAnchor.MiddleRight); score = L("score", 0.05f, TextAnchor.MiddleCenter); big = L("big", 0.17f, TextAnchor.MiddleCenter); sub = L("sub", 0.055f, TextAnchor.MiddleCenter); who = L("who", 0.04f, TextAnchor.UpperCenter); talk = L("talk", 0.042f, TextAnchor.UpperCenter); info = L("info", 0.038f, TextAnchor.MiddleCenter);
        }
        public void Show(bool on) { if (root.gameObject.activeSelf != on) root.gameObject.SetActive(on); if (!on) placed = false; }
        public void Dispose() { Art.Kill(root.gameObject); Art.Kill(mesh); }

        public void Tick(Match m, Camera cam, float dt)
        {
            Transform c = cam.transform; float W, H; if (vr) { float y = c.eulerAngles.y; if (!placed) { yaw = y; placed = true; } float off = Mathf.DeltaAngle(yaw, y); if (Mathf.Abs(off) > 14) yaw += (off - Mathf.Sign(off) * 14) * Mathf.Min(1, 6 * dt); root.SetPositionAndRotation(c.position, Quaternion.Euler(0, yaw, 0)); front.localPosition = new Vector3(0, -0.12f, 1.7f); W = 0.72f; H = 0.52f; }
            else { front.localPosition = new Vector3(0, 0, 1); H = Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad); W = H * cam.aspect; }
            var p = m.player; g.Clear(); float s = vr ? 1 : H * 1.35f, x = -W + 0.05f * s, yy = -H + 0.09f * s, w = 0.55f * s, h = 0.05f * s; shownHp = Mathf.MoveTowards(shownHp, p.health, dt * 45); float k = Mathf.Clamp01(p.health / p.maxHealth), low = k < 0.3f ? 0.6f + 0.4f * Mathf.Sin(Time.time * 10) : 1;
            g.Rect(x - 0.012f * s, yy - 0.062f * s, w + 0.024f * s, 0.125f * s, Back); g.Rect(x, yy, w * Mathf.Clamp01(shownHp / p.maxHealth), h, Color.white); g.Rect(x, yy, w * k, h, Art.A(k > 0.5f ? Green : k > 0.25f ? Gold : Red, low)); g.Rect(x, yy - 0.026f * s, w * p.boost / 100, 0.018f * s, p.boosting ? Color.white : (Color)Cyan); bool od = m.now < m.odUntil; g.Rect(x, yy - 0.05f * s, w * (od ? (m.odUntil - m.now) / 8 : m.overdrive / 100), 0.018f * s, od && (int)(m.now * 10) % 2 == 0 ? Gold : Pink);
            Put(hp, x, yy + 0.095f * s, 0.05f * s, Mathf.CeilToInt(p.health) + " HP   " + p.rings + " RINGS", Color.white); var a = m.arsenal; string am = a.current == null ? "" : a.current.ammo > 1e6f ? a.current.name : a.current.name + "  " + (int)a.Ammo(a.current) + "/" + (int)a.current.ammo; Put(gun, W - 0.05f * s, yy + 0.03f * s, 0.05f * s, am, a.current == null ? Color.white : (Color)a.current.color);
            string bl = m.left.blade != null ? m.left.blade.name : m.swords.Count > 1 ? "FISTS" : "FISTS - FIND A SWORD"; Put(blade, W - 0.05f * s, yy + 0.095f * s, 0.036f * s, bl, m.left.blade != null ? (Color)m.left.blade.color : new Color(0.8f, 0.78f, 0.95f)); string sc = ""; switch (m.mode) { case Mode.Brawl: case Mode.Team: sc = m.teamKills + "  -  " + m.foeKills; break; case Mode.Royale: { int n = 0; foreach (var f in m.fighters) if (f.Alive) n++; sc = n + " LEFT"; break; } case Mode.Boss: { var b = m.fighters.Count > 1 ? m.fighters[1] : null; if (b != null) { float q = Mathf.Clamp01(b.health / b.maxHealth); g.Rect(-0.45f * s, H - 0.1f * s, 0.9f * s, 0.045f * s, Back); g.Rect(-0.45f * s, H - 0.1f * s, 0.9f * s * q, 0.045f * s, Red); sc = "OVERCLOCK"; } break; } case Mode.Explore: sc = m.ExploreStatus(); break; }
            Put(score, 0, H - 0.05f * s, 0.05f * s, sc, Color.white);
            bool on = m.now < m.bigUntil; Put(big, 0, vr ? 0.38f : H * 0.42f, (m.bigText.Length > 14 ? 0.1f : 0.17f) * s, on ? m.bigText : "", m.over ? m.won ? (Color)Gold : (Color)Red : Color.white); string st = on ? Label.Wrap(m.subText, 46) : m.duel.Active ? "HITS " + m.duel.hits + "/" + SkyDuel.Hits + (vr ? "   FISTS UP = BLOCK" : "   RIGHT CLICK = SWING   HOLD C = BLOCK") : ""; Put(sub, 0, vr ? 0.25f : H * 0.28f, 0.055f * s, st, Gold);
            if (Time.time > talkUntil && m.captions.Count > 0) { var q = m.captions.Dequeue(); talkUntil = Time.time + q.secs; who.Set(q.who, Gold); talkText = Label.Wrap(q.text, 52); } bool t = Time.time < talkUntil; float ty = vr ? -0.3f : -H + 0.42f * s; int lines = 1; foreach (char ch in talkText) if (ch == '\n') lines++; if (t) g.Rect(-0.68f * s, ty - (0.07f + lines * 0.047f) * s, 1.36f * s, (0.09f + lines * 0.047f) * s, Back); Put(who, 0, ty + 0.01f * s, 0.04f * s, t ? null : "", Gold); who.On(t); Put(talk, 0, ty - 0.04f * s, 0.042f * s, t ? talkText : "", Color.white);
            string tip = !p.Alive ? "BACK IN A SEC" : p.surfing ? "SURFING - LOOK UP TO CLIMB" : p.state == MoveState.Grind ? "GRIND" : ""; float sp = p.vel.magnitude; if (tip == "" && sp > 12) tip = Mathf.RoundToInt(sp) + " M/S"; Put(info, 0, -H + 0.05f * s, 0.038f * s, tip, Cyan);
            if (!vr) { g.Rect(-0.0015f, -0.008f, 0.003f, 0.016f, Color.white); g.Rect(-0.008f, -0.0015f, 0.016f, 0.003f, Color.white); } g.Push(mesh);
        }
        void Put(Label l, float x, float y, float size, string text, Color c) { l.t.localPosition = new Vector3(x, y, -0.002f); l.Size(size); if (text == null) return; l.Set(text, c); }
    }
}
