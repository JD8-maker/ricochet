// Plays the Unity build through its real menu with fake input and takes pictures.   eyes <outDir>
using System;
using System.IO;
using System.Linq;
using System.Reflection;
using Ricochet;
using UnityEngine;
using UnityEngine.XR;

namespace Eyes
{
    public static class Program
    {
        public static string Dir, Out; static Game game; static MethodInfo update; static int frames; static float worst, total;
        static void Step(int n = 1) { for (int i = 0; i < n; i++) { Time.time += Time.deltaTime; Time.unscaledTime = Time.time; var sw = System.Diagnostics.Stopwatch.StartNew(); update.Invoke(game, null); float ms = (float)sw.Elapsed.TotalMilliseconds; if (frames++ > 200) worst = Math.Max(worst, ms); total += ms; UnityEngine.Input.lDown = false; UnityEngine.Input.down.Clear(); UnityEngine.Input.mx = UnityEngine.Input.my = 0; UnityEngine.Input.mouseScrollDelta = default; } }
        static void Shot(string n) { Raster.Shot(Path.Combine(Out, n + ".ppm")); Console.WriteLine($"shot {n}: {Raster.Tris} tris, {Raster.Draws} draws"); }
        /// <summary>Finds a menu button by its text and clicks it with the mouse, like a person would.</summary>
        static void Click(string text, int nth = 0)
        {
            Step(2); var l = UnityEngine.Object.FindObjectsOfType<TextMesh>().Where(t => t.gameObject.activeInHierarchy && t.text == text && t.transform.parent?.gameObject.name == "Menu").Skip(nth).FirstOrDefault(); if (l == null) throw new Exception("No menu button says '" + text + "'"); var cam = UnityEngine.Object.FindObjectsOfType<Camera>().First(); Vector3 p = Quaternion.Inverse(cam.transform.rotation) * (l.transform.position - cam.transform.position); float k = Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad) * p.z;
            if (XRSettings.isDeviceActive) { Vector3 h = (Vector3)Puppet.D[2]["pos"]; var rig = cam.transform.parent; Vector3 dir = Quaternion.Inverse(rig.rotation) * (l.transform.position - rig.TransformPoint(h)); Puppet.D[2]["rot"] = Quaternion.LookRotation(dir); Step(2); Puppet.D[2]["trigger"] = 1f; Step(2); Puppet.D[2]["trigger"] = 0f; Step(2); return; }
            UnityEngine.Input.mousePosition = new Vector3((p.x / (k * cam.aspect) + 1) * Raster.W / 2, (p.y / k + 1) * Raster.H / 2, 0); Step(2); UnityEngine.Input.lDown = true; Step(1); Step(1);
        }
        static void Keys(params KeyCode[] k) { UnityEngine.Input.keys.Clear(); foreach (var x in k) UnityEngine.Input.keys.Add(x); }
        static void Start(Mode mode, string map, string who, int blade = 1) { game.prefs.mode = (int)mode; game.prefs.map = Array.IndexOf(game.maps, map); game.prefs.fighter = game.roster.FindIndex(f => f.id == who); if (!game.MenuOpen) game.OpenMenu(); game.Launch(); var m0 = game.Current; if (blade > 0) { var b0 = Blade.All[blade]; if (!m0.swords.Contains(b0)) m0.swords.Add(b0); m0.left.blade = b0; } Step(3); }

        /// <summary>The pictures in unity/screenshots. eyes OUT gallery</summary>
        static int Gallery()
        {
            Raster.W = 1280; Raster.H = 720; Raster.SS = 2; Step(30); Shot("menu"); Match m; Bot foe; void Face(Vector3 at, float back, float up, float side = 0) { m = game.Current; Vector3 d = (at - m.world.spawn).Flat().Norm(); if (d == Vector3.zero) d = Vector3.forward; m.player.pos = at - d * back + Vector3.up * up + new Vector3(d.z, 0, -d.x) * side; m.player.vel = Vector3.zero; m.player.yaw = Mathf.Atan2(d.x, d.z) * Mathf.Rad2Deg; }
            void Fight(string map, string who, string vs, int blade) { Start(Mode.Brawl, map, who, 0); m = game.Current; int t = 0; while (m.fighters[1].def.id != vs && t++ < 300) { Start(Mode.Brawl, map, who, 0); m = game.Current; } m.captions.Clear(); foe = (Bot)m.fighters[1]; foe.passive = true; foe.gun = null; if (blade > 0) { m.swords.Add(Blade.All[blade]); m.left.blade = Blade.All[blade]; } Step(200); foe.pos = m.world.spawn + (m.world.dummySpawn - m.world.spawn).Flat().Norm() * 6 + Vector3.up * 0.5f; foe.vel = Vector3.zero; Step(30); }
            void Swing(string shot, int at) { game.Current.captions.Clear(); Face(game.Current.fighters[1].pos, 2.6f, 0.1f, 0.5f); UnityEngine.Input.r = true; for (int i = 0; i < 4; i++) { Step(i == 0 ? 4 : 3); Shot(shot + i); } UnityEngine.Input.r = false; Step(20); }
            Fight("park", "ace", "marcus", 1); Face(game.Current.fighters[1].pos, 2.1f, 0.1f, 0.2f); Step(3); Swing("katana", 9);
            Fight("sky", "ronin", "grit", 4); Face(game.Current.fighters[1].pos, 2.3f, 0.1f, 0.3f); Step(3); Swing("flamebrand", 9);
            Fight("close", "turtle", "bean", 0); m = game.Current; for (int i = 1; i < Blade.All.Length; i++) m.pickups.Add(new Pickup { blade = Blade.All[i], pos = m.world.spawn + (m.world.dummySpawn - m.world.spawn).Flat().Norm() * 4 + Vector3.Cross(Vector3.up, (m.world.dummySpawn - m.world.spawn).Flat().Norm()) * ((i - 3.5f) * 1.15f) + Vector3.up * 0.9f }); m.player.pos = m.world.spawn; m.player.vel = Vector3.zero; m.player.yaw = Mathf.Atan2(m.world.dummySpawn.x - m.world.spawn.x, m.world.dummySpawn.z - m.world.spawn.z) * Mathf.Rad2Deg; m.captions.Clear(); Step(150); m.player.pos = m.world.spawn; m.player.vel = Vector3.zero; m.captions.Clear(); Step(2); Shot("swords");
            Fight("park", "brick", "zip", 6); m = game.Current; Vector3 q = m.fighters[1].pos; Face(q, 3.2f, 7); m.player.state = MoveState.Air; Keys(KeyCode.C); Step(2); Keys(); UnityEngine.Input.my = -8; int n = 0; while (m.player.stomping && n++ < 80) Step(1); Step(5); Shot("ground_pound");
            Fight("volcano", "nova", "umbra", 5); m = game.Current; Face(m.fighters[1].pos, 6, 0.1f); Step(2); for (int i = 0; i < 1; i++) m.Spawn(m.Gun("rocket"), m.player.HeadWorld + m.player.HeadForward * 5 + Vector3.right * 0.5f, m.player.HeadForward * -9, m.fighters[1]); Step(6); Keys(KeyCode.N); Step(7); Shot("reflect"); Keys();
            Start(Mode.Boss, "volcano", "marcus", 2); Step(200); m = game.Current; Vector3 bp = m.fighters[1].pos; m.player.pos = m.world.spawn; m.player.vel = Vector3.zero; bp -= m.player.pos; m.player.yaw = Mathf.Atan2(bp.x, bp.z) * Mathf.Rad2Deg; m.captions.Clear(); Step(2); Shot("boss");
            foreach (var (map, who) in new[] { ("sky", "puff"), ("city", "mako"), ("rapids", "zip"), ("space", "nova"), ("glasshouse", "sable") }) { Start(Mode.Explore, map, who, 0); m = game.Current; m.captions.Clear(); m.pickups.Clear(); Step(60); Shot("map_" + map); }
            Console.WriteLine("ALL OK"); return 0;
        }

        public static int Main(string[] a)
        {
            Out = a.Length > 0 ? a[0] : "."; Directory.CreateDirectory(Out); Dir = Directory.GetCurrentDirectory(); while (!File.Exists(Path.Combine(Dir, "font.bin"))) Dir = Path.GetDirectoryName(Dir); Resources.Root = Path.Combine(Dir, "../../../unity/Assets/Ricochet/Resources"); update = typeof(Game).GetMethod("Update", BindingFlags.Instance | BindingFlags.NonPublic);
            typeof(Game).GetMethod("Boot", BindingFlags.Static | BindingFlags.NonPublic).Invoke(null, null); game = UnityEngine.Object.FindAnyObjectByType<Game>(); if (a.Length > 1 && a[1] == "gallery") return Gallery(); Step(30); Shot("01_menu"); Click("STORY"); Step(3); Shot("02_story"); Click("CONTROLS"); Step(3); Shot("03_controls"); Click("OPTIONS"); Click(">", 0); Step(3); Shot("04_options"); Click("PLAY"); Click("TURTLE"); Step(3); Shot("05_turtle"); Click("ACE"); Click("BREAK THE MOMENTUM"); if (game.MenuOpen) throw new Exception("menu did not close"); Step(60); Shot("06_countdown"); Step(150);
            var m = game.Current; var foe = m.fighters[1]; Keys(KeyCode.W); Step(40); Keys(); m.player.pos = foe.pos + new Vector3(0, 0, -4); m.player.yaw = 0; Step(4); Shot("07_brawl"); UnityEngine.Input.r = true; Step(7); Shot("08_swing"); UnityEngine.Input.r = false; Step(30); UnityEngine.Input.l = true; Step(20); Shot("09_shoot"); UnityEngine.Input.l = false; Step(60); Keys(KeyCode.Escape); Step(2); Keys(); if (!game.MenuOpen) throw new Exception("ESC did not open menu"); Step(5); Shot("10_pause"); Click("KEEP PLAYING"); if (game.MenuOpen) throw new Exception("resume failed");
            Start(Mode.Team, "downtown", "zip"); Step(400); Shot("11_team"); Start(Mode.Boss, "volcano", "brick", 2); Step(240); m = game.Current; m.player.pos = m.fighters[1].pos + (m.world.spawn - m.fighters[1].pos).Flat().Norm() * 9 + Vector3.up; m.player.yaw = Mathf.Atan2(m.fighters[1].pos.x - m.player.pos.x, m.fighters[1].pos.z - m.player.pos.z) * Mathf.Rad2Deg; Step(2); Shot("12_boss");
            Start(Mode.Explore, "sky", "puff", 5); Step(60); m = game.Current; foreach (var (g, i) in new[] { "waveboard", "portal", "railmaker", "bricklayer", "vortex", "rocket" }.Select((g, i) => (g, i))) { m.arsenal.Select(m.Gun(g)); Step(20); UnityEngine.Input.l = true; Step(1); UnityEngine.Input.l = false; Step(16); Shot("13_gun_" + g); Step(40); }
            m.player.Teleport(m.tapePos + new Vector3(0, 0.3f, -6), 0); m.tapeLit = true; Step(6); Shot("14_tape"); Start(Mode.Royale, "megamix", "bean", 6); Step(300); Shot("15_royale");
            foreach (var id in game.maps) { Start(Mode.Brawl, id, "nova"); Step(230); m = game.Current; Shot("map_" + id); }
            // now with a headset on
            XRSettings.isDeviceActive = true; for (int i = 0; i < 3; i++) { var d = Puppet.D[i]; d["pos"] = i == 0 ? new Vector3(0, 1.7f, 0) : new Vector3(i == 1 ? -0.25f : 0.25f, 1.25f, 0.4f); d["rot"] = i == 1 ? Quaternion.Euler(-35, 10, 0) : Quaternion.identity; d["grip"] = d["trigger"] = 0f; d["stick"] = new Vector2(0, 0); foreach (var b in new[] { "a", "b", "menu", "click" }) d[b] = false; }
            game.OpenMenu(); Step(5); Shot("20_vr_menu"); Click("EXPLORE".Length > 0 ? "NEW MATCH" : ""); if (game.MenuOpen) throw new Exception("VR trigger did not start a match"); Step(230); Puppet.D[1]["stick"] = new Vector2(0, 1); Puppet.D[2]["a"] = true; float y0 = game.Current.player.pos.y; Step(12); if (game.Current.player.pos.y < y0 + 0.2f) throw new Exception("VR jump did nothing"); Puppet.D[2]["a"] = false; float yaw = game.Current.player.yaw; Puppet.D[2]["stick"] = new Vector2(1, 0); Step(5); if (Mathf.Abs(Mathf.DeltaAngle(yaw, game.Current.player.yaw)) < 30) throw new Exception("VR snap turn did nothing"); Puppet.D[2]["stick"] = new Vector2(0, 0); Step(20); Shot("21_vr_play");
            Console.WriteLine($"ran {frames} frames, avg {total / frames:F2} ms, worst {worst:F1} ms (scripts only, desktop CPU). ALL OK"); return 0;
        }
    }
}
