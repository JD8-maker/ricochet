// Runs the Unity game core without Unity.   dotnet run -c Release -- soak <maps|all> <modes|all> <seconds>   |   feature   |   motor <script.json-ish>
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Ricochet;
using UnityEngine;

static class Program
{
    static readonly string Res = Find(); static string Find() { var d = Directory.GetCurrentDirectory(); while (d != null && !Directory.Exists(Path.Combine(d, "unity/Assets/Ricochet/Resources"))) d = Path.GetDirectoryName(d); return Path.Combine(d, "unity/Assets/Ricochet/Resources"); }
    static byte[] B(string f) => File.ReadAllBytes(Path.Combine(Res, f)); static List<FighterDef> F() => FighterDef.Load(B("Fighters/fighters.bytes")); static List<GunDef> G() => GunDef.Load(B("Guns/guns.bytes")); static Story S() => Story.Load(B("Story/story.bytes"));
    static bool Bad(Vector3 v) => float.IsNaN(v.x + v.y + v.z) || float.IsInfinity(v.x + v.y + v.z);

    static int Main(string[] a)
    {
        if (a.Length > 0 && a[0] == "at") { var w0 = SimWorld.Load(B("Maps/" + a[1] + ".bytes")); var q0 = new Vector3(float.Parse(a[2]), float.Parse(a[3]), float.Parse(a[4])); if (a.Length > 6) for (int i = 1; i <= int.Parse(a[6]); i++) w0.Tick(1 / 72f, i / 72f); foreach (var c in w0.phys.colliders) if (SimPhysics.SphereContact(c, q0, float.Parse(a[5]), out var n0, out var d0)) Console.WriteLine($"{c.kind} {c.min} {c.max} c{c.c} r{c.r} y{c.y0}..{c.y1} n{n0} body={c.body?.kind} trig={c.trigger} lava={c.lava} tramp={c.tramp != null} dyn={c.dynamic} block={c.block != null}"); return 0; }
        if (a.Length > 0 && a[0] == "trace") { var m = New(a[1], Mode.Brawl); var f = Inp(); var b = (Bot)m.fighters[1]; m.player.pos = new Vector3(float.Parse(a[2]), float.Parse(a[3]), float.Parse(a[4])) + m.player.pos; for (int i = 0; i < 72 * 14; i++) { if (a.Length > 5) b.passive = true; m.Tick(ref f, 1 / 72f); if (i % 36 == 0) Console.WriteLine($"{m.now:F1} bot {b.pos} v {b.vel} gnd={b.grounded} zip={b.zipping} rail={b.rail != null} stun={b.Stunned} me {m.player.pos} hp {m.player.health:F0}"); } return 0; }
        if (a.Length > 0 && a[0] == "feature") return Feature(); if (a.Length > 0 && a[0] == "motor") return MotorRun(a[1], a[2]);
        var maps = a.Length > 1 && a[1] != "all" ? a[1].Split(',') : Directory.GetFiles(Path.Combine(Res, "Maps"), "*.bytes").Select(Path.GetFileNameWithoutExtension).OrderBy(x => x).ToArray(); var modes = a.Length > 2 && a[2] != "all" ? a[2].Split(',').Select(Enum.Parse<Mode>).ToArray() : (Mode[])Enum.GetValues(typeof(Mode)); float secs = a.Length > 3 ? float.Parse(a[3]) : 40; var roster = F(); var guns = G(); int fails = 0;
        foreach (var map in maps) foreach (var mode in modes)
        {
            try
            {
                var w = SimWorld.Load(B("Maps/" + map + ".bytes")); var m = new Match(w, roster, guns, S(), mode, roster[Math.Abs(map.Length * 7 + (int)mode) % roster.Count], 7, 1 + ((int)mode & 1), 42, Blade.All[1]); var rnd = new Random(7); var f = InputFrame.Default; float dt = 1 / 72f; var moved = m.fighters.ToDictionary(x => x, x => 0f); var last = m.fighters.ToDictionary(x => x, x => x.pos); int hits = 0, respawns = 0, onMe = 0; double gap = 0; float lastHp = 100; double worst = 0; int shotsMax = 0; var sw = new System.Diagnostics.Stopwatch(); double total = 0; int n = (int)(secs / dt), idle = 0; float turn = 0;
                Fx.OnSound = (id, p, v) => { if (id == "punch") hits++; }; m.player.onRespawn += () => respawns++;
                for (int i = 0; i < n && !m.over; i++)
                {
                    if (i % 30 == 0) { f.move = new Vector2((float)rnd.NextDouble() * 2 - 1, 1); turn = (float)rnd.NextDouble() * 160 - 80; } m.player.Turn(turn * dt); f.jump.Set(i % 90 < 8 || i % 90 > 20 && i % 90 < 26); f.dash.Set(i % 200 > 130); f.homing.Set(i % 45 == 0); f.slide.Set(i % 240 < 5); f.right.pos = new Vector3(0.2f, 1.35f, 0.4f); f.right.rot = f.left.rot = Quaternion.identity; f.right.SetAnalog(0, i % 40 < 20 ? 1 : 0); f.left.pos = new Vector3(-0.2f + 0.4f * Mathf.Sin(i * 0.25f), 1.3f, 0.45f); f.left.SetAnalog(0, 0); if (i % 300 == 299) f.next.Set(true); else f.next.Set(false);
                    sw.Restart(); m.Tick(ref f, dt); double ms = sw.Elapsed.TotalMilliseconds; if (i > 20) { worst = Math.Max(worst, ms); total += ms; } shotsMax = Math.Max(shotsMax, m.shots.Count); if (m.fighters.Count > 1) gap += Vector3.Distance(m.player.pos, m.fighters[1].pos); if (m.player.health < lastHp - 0.1f) onMe++; lastHp = m.player.health;
                    foreach (var x in m.fighters) { if (Bad(x.pos) || Bad(x.vel)) throw new Exception("NaN on " + x.label); moved[x] += (x.pos - last[x]).magnitude; last[x] = x.pos; if (x.pos.y < w.killY - 60) throw new Exception(x.label + " fell out of the world"); }
                }
                foreach (var x in m.fighters) if (x is Bot b && !b.passive && !x.eliminated && !(x is Boss) && moved[x] < Math.Min(secs, m.now) * 0.8f) idle++;
                Console.WriteLine($"{map,-11}{mode,-9} t={m.now,5:F0} avg={total / Math.Max(1, n):F2}ms worst={worst:F1} hits={hits,4} onYou={onMe,2} gap={gap / Math.Max(1, m.now * 72),3:F0} shots={shotsMax,3} KO={m.fighters.Sum(x => x.kos),3} falls={m.fighters.Sum(x => x.falls),3} you-fell={respawns} duels={m.duel.count} idle={idle} spots={m.Spots.Count} rings={m.rings.Count} over={m.over} {(m.over ? m.won ? "WON" : "LOST" : "")}");
            }
            catch (Exception e) { fails++; Console.WriteLine($"{map,-11}{mode,-9} FAIL {e.Message} {e.StackTrace?.Split('\n')[0]}"); }
        }
        Console.WriteLine(fails == 0 ? "ALL OK" : fails + " FAILED"); return fails;
    }

    // one targeted check per headline mechanic
    static int bad; static void Check(string n, bool ok, string info = "") { if (!ok) bad++; Console.WriteLine((ok ? "ok    " : "FAIL  ") + n + "  " + info); }
    static Match New(string map, Mode mode, string me = "ace") { var r = F(); return new Match(SimWorld.Load(B("Maps/" + map + ".bytes")), r, G(), S(), mode, r.Find(x => x.id == me), 7, 1, 5, Blade.All[1]) { startAt = 0 }; }
    static InputFrame Inp(float aimPitch = 0) { var f = InputFrame.Default; f.right.pos = new Vector3(0.2f, 1.4f, 0.3f); f.right.rot = Quaternion.Euler(aimPitch, 0, 0); f.left.pos = new Vector3(-0.2f, 1.2f, 0.3f); f.left.rot = Quaternion.identity; return f; }
    static void Run(Match m, ref InputFrame f, float s, Action<int> each = null) { int n = (int)(s * 72); for (int i = 0; i < n; i++) { each?.Invoke(i); m.Tick(ref f, 1 / 72f); } }
    static void Tap(Match m, ref InputFrame f) { f.right.SetAnalog(0, 1); m.Tick(ref f, 1 / 72f); f.right.SetAnalog(0, 0); m.Tick(ref f, 1 / 72f); }
    static Bot Foe(Match m) { var b = (Bot)m.fighters[1]; b.passive = true; b.gun = null; return b; }
    static int Feature()
    {
        { var m = New("downtown", Mode.Brawl); var f = Inp(); var b = Foe(m); var p = m.player; Run(m, ref f, 0.5f); p.pos = new Vector3(p.pos.x, p.pos.y + 14, p.pos.z); p.yaw = 0; b.pos = p.pos + new Vector3(0, 0, 9); b.vel = Vector3.zero; p.vel = Vector3.zero; p.state = MoveState.Air; m.arsenal.Give("yanker"); Vector3 to = b.Center - (p.pos + new Vector3(0.2f, 1.4f, 0.3f)); f.right.rot = Quaternion.Euler(-Mathf.Atan2(to.y, to.z) * Mathf.Rad2Deg, 0, 0); for (int i = 0; i < 14; i++) { p.vel = b.vel = Vector3.zero; m.Tick(ref f, 1 / 72f); } Tap(m, ref f); bool y = m.arsenal.yanked == b || m.duel.Active; Run(m, ref f, 1.1f); Check("yank mid-air starts a sky duel", y && m.duel.count == 1, "active=" + m.duel.Active);
          float y0 = p.pos.y; int swings = 0; for (int i = 0; i < 72 * 4 && m.duel.Active; i++) { float s = Mathf.Sin(i * 0.42f); f.left.pos = new Vector3(-0.1f, 1.25f, 0.45f + 0.3f * s); if (s > 0.95f) swings++; m.Tick(ref f, 1 / 72f); } Check("duel holds you up, 6 hits = SMASH", m.duel.hits >= 6 && !m.duel.Active && Mathf.Abs(p.pos.y - y0) < 5, $"hits={m.duel.hits} dy={p.pos.y - y0:F1} foe hp={b.health:F0} foe v={b.vel.magnitude:F0}"); }
        { var m = New("downtown", Mode.Explore); var f = Inp(); var p = m.player; Run(m, ref f, 0.4f); m.arsenal.Select(m.Gun("waveboard")); Run(m, ref f, 0.3f); Vector3 a = p.pos; Tap(m, ref f); Run(m, ref f, 0.5f); bool r1 = p.surfing; f.headRot = Quaternion.Euler(-35, 0, 0); Run(m, ref f, 1.5f); Check("waveboard rides and climbs", r1 && p.surfing && p.pos.y > a.y + 5, $"moved {Vector3.Distance(a, p.pos):F0} m, up {p.pos.y - a.y:F0}"); }
        { var m = New("downtown", Mode.Explore); var f = Inp(-50); var p = m.player; Run(m, ref f, 0.4f); m.arsenal.Select(m.Gun("bricklayer")); Run(m, ref f, 0.3f); Tap(m, ref f); f.right.rot = Quaternion.Euler(60, 0, 0); Run(m, ref f, 0.4f); Tap(m, ref f); f.right.rot = Quaternion.identity; Run(m, ref f, 0.4f); Tap(m, ref f); int n = m.arsenal.built.Count; bool tr = m.arsenal.built.Exists(x => x.tramp != null); p.Teleport(p.pos + Vector3.up * 40, 0); Run(m, ref f, 0.2f); f.right.rot = Quaternion.Euler(70, 0, 0); Run(m, ref f, 0.2f); Tap(m, ref f); Run(m, ref f, 0.4f); bool saved = p.Grounded; Run(m, ref f, 15); Check("bricklayer: step, springboard, wall, panic floor, cleanup", n == 3 && tr && saved && m.arsenal.built.Count == 0, $"n={n} spring={tr} saved={saved}"); }
        { var m = New("downtown", Mode.Explore); var f = Inp(-35); var p = m.player; Run(m, ref f, 0.4f); m.arsenal.Select(m.Gun("railmaker")); Run(m, ref f, 0.3f); int r0 = m.world.rails.Count; Tap(m, ref f); Check("railmaker", m.world.rails.Count == r0 + 1); m.arsenal.Select(m.Gun("grapple")); f.right.rot = Quaternion.Euler(-12, 0, 0); Run(m, ref f, 0.3f); f.right.SetAnalog(0, 1); float v = 0; bool h = false; for (int i = 0; i < 60; i++) { m.Tick(ref f, 1 / 72f); h |= m.arsenal.hooked; v = Mathf.Max(v, p.vel.magnitude); } Check("grapple pulls you", h && v > 12, $"top speed {v:F0}"); }
        { var m = New("park", Mode.Brawl); var f = Inp(); var b = Foe(m); var p = m.player; Run(m, ref f, 0.6f); b.pos = p.pos + new Vector3(0, 0, 1.2f); p.yaw = 0; float hp = b.health; for (int i = 0; i < 40; i++) { f.left.pos = new Vector3(-0.1f, 1.2f, 0.4f + 0.3f * Mathf.Sin(i * 0.4f)); m.Tick(ref f, 1 / 72f); } Check("sword swing lands", b.health < hp, $"{hp}->{b.health:F0}");
          var q = m.Spawn(m.Gun("rocket"), p.pos + new Vector3(-0.1f, 1.2f, 3), new Vector3(0, 0, -20), b); f.left.pos = new Vector3(-0.1f, 1.2f, 0.4f); f.left.SetAnalog(1, 0); bool c = false; for (int i = 0; i < 30; i++) { b.pos = p.pos + new Vector3(0, 0, 8); m.Tick(ref f, 1 / 72f); c |= m.left.proj != null; } Check("catch a rocket", c); f.left.SetAnalog(0, 0); m.Tick(ref f, 1 / 72f); Check("throw it back", q.team == p.team && q.vel.z > 0 || q.state == ProjState.Dead, "" + q.vel); }
        { var m = New("park", Mode.Brawl, "turtle"); var p = m.player; var b = Foe(m); p.yaw = 0; p.TakeHit(new Hit(10, 0, 0, Vector3.forward, p.Center, b) { kbScale = 0 }); float back = 100 - p.health; p.TakeHit(new Hit(10, 0, 0, Vector3.back, p.Center, b) { kbScale = 0 }); Check("turtle shell", back < 8 && 100 - p.health - back > 19, $"back={back} front={100 - p.health - back}"); Check("turtle starts armed", m.arsenal.current.id == "magnum"); }
        { var m = New("park", Mode.Brawl, "bean"); var f = Inp(); Foe(m); Run(m, ref f, 9); Check("bean cupcake drops", m.pickups.Exists(x => x.cupcake)); }
        { var m = New("sky", Mode.Explore); var f = Inp(); var p = m.player; Run(m, ref f, 0.2f); int n = m.shards.Count; while (m.shards.Count > 0) { p.Teleport(m.shards[0] - Vector3.up, 0); m.Tick(ref f, 1 / 72f); } bool lit = m.tapeLit; p.Teleport(m.tapePos - Vector3.up, 0); m.Tick(ref f, 1 / 72f); Check("explore: 5 shards light the tape, tape saves", n == 5 && lit && m.story.found.Contains("sky"), m.ExploreStatus()); }
        { var m = New("downtown", Mode.Boss); var f = Inp(); float hp = m.player.health; m.player.maxHealth = m.player.health = 1e5f; Run(m, ref f, 25); Check("boss attacks", m.player.health < 1e5f, $"took {1e5f - m.player.health:F0}"); m.fighters[1].health = 0; Run(m, ref f, 0.2f); Check("boss dies = win", m.over && m.won); }
        { var m = New("downtown", Mode.Royale); var f = Inp(); m.player.maxHealth = m.player.health = 1e6f; Run(m, ref f, 200); Check("royale ends", m.over, $"t={m.now:F0} won={m.won} left={m.fighters.Count(x => x.Alive)}"); }
        Console.WriteLine(bad == 0 ? "ALL OK" : bad + " FAILED"); return bad;
    }

    // replays an input script from parity.js and writes the path the C# motor took
    static int MotorRun(string inFile, string outFile)
    {
        var lines = File.ReadAllLines(inFile); var h = lines[0].Split(' '); var r = F(); var w = SimWorld.Load(B("Maps/" + h[0] + ".bytes")); var p = new Motor { world = w }; p.SetCharacter(r.Find(x => x.id == h[1])); foreach (var mv in w.movers) mv.t = 0; p.pos = p.spawn = w.spawn; p.yaw = float.Parse(h[2]); var f = InputFrame.Default; using var o = new StreamWriter(outFile); float t = 0, dt = 1 / 72f;
        for (int i = 1; i < lines.Length; i++) { var q = lines[i].Split(' '); f.move = new Vector2(float.Parse(q[0]), float.Parse(q[1])); f.jump.Set(q[2] == "1"); f.dash.Set(q[3] == "1"); f.slide.Set(q[4] == "1"); f.sprint = q[5] == "1"; f.headRot = Quaternion.Euler(float.Parse(q[7]), 0, 0); p.Turn(float.Parse(q[6])); t += dt; w.Tick(dt, t); p.Simulate(ref f, dt, t); o.WriteLine($"{p.pos.x:F4} {p.pos.y:F4} {p.pos.z:F4} {p.state} {p.vel.magnitude:F3}"); } return 0;
    }
}
