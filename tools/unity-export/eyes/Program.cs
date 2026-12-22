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

        public static int Main(string[] a)
        {
            Out = a.Length > 0 ? a[0] : "."; Directory.CreateDirectory(Out); Dir = Directory.GetCurrentDirectory(); while (!File.Exists(Path.Combine(Dir, "font.bin"))) Dir = Path.GetDirectoryName(Dir); Resources.Root = Path.Combine(Dir, "../../../unity/Assets/Ricochet/Resources"); update = typeof(Game).GetMethod("Update", BindingFlags.Instance | BindingFlags.NonPublic);
            typeof(Game).GetMethod("Boot", BindingFlags.Static | BindingFlags.NonPublic).Invoke(null, null); game = UnityEngine.Object.FindObjectOfType<Game>(); Step(30); Shot("01_menu"); Click("STORY"); Step(3); Shot("02_story"); Click("CONTROLS"); Step(3); Shot("03_controls"); Click("OPTIONS"); Click(">", 0); Step(3); Shot("04_options"); Click("PLAY"); Click("TURTLE"); Step(3); Shot("05_turtle"); Click("ACE"); Click("BREAK THE MOMENTUM"); if (game.MenuOpen) throw new Exception("menu did not close"); Step(60); Shot("06_countdown"); Step(150);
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
