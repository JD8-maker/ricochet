// RICOCHET for Unity. Open any scene, press Play: this builds the camera, menu, world and match from code.
using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace Ricochet
{
    public sealed class Game : MonoBehaviour
    {
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot() { if (UnityEngine.Object.FindAnyObjectByType<Game>() == null) DontDestroyOnLoad(new GameObject("RICOCHET").AddComponent<Game>().gameObject); }

        public static readonly string[] MapOrder = { "park", "downtown", "sky", "city", "volcano", "ice", "space", "mall", "pinball", "rail", "lagoon", "glasshouse", "shipyard", "overpass", "causeway", "rapids", "cloudline", "reactor", "spires", "tidal", "close", "megamix" };
        public readonly Prefs prefs = new Prefs(); public List<FighterDef> roster; public List<GunDef> guns; public Story story; public string[] maps; public Sounds sounds;
        readonly Dictionary<string, string> names = new Dictionary<string, string>(); readonly VrInput vrIn = new VrInput(); readonly FlatInput flatIn = new FlatInput(); InputFrame frame = InputFrame.Default;
        Transform rig, cam; Camera eye; Menu menu; Hud hud; WorldView worldView; MatchView view; Match match; bool vr, snapped, ready, trig; float vig, spinDeg; Vector3 lastVel; Material vigMat; GameObject vigGo; string error;
        public bool InMatch => match != null; public bool MatchOver => match != null && match.over; public Match Current => match; public bool MenuOpen => menu != null && menu.Open;

        void Awake()
        {
            try
            {
                Application.targetFrameRate = 120; QualitySettings.antiAliasing = 4; Art.Init(); prefs.Load(); roster = FighterDef.Load(Bytes("Fighters/fighters")); guns = GunDef.Load(Bytes("Guns/guns")); story = Story.Load(Bytes("Story/story")); foreach (var id in PlayerPrefs.GetString("rc.tapes", "").Split(',')) if (id != "") story.found.Add(id); story.save = () => { PlayerPrefs.SetString("rc.tapes", string.Join(",", story.found)); PlayerPrefs.Save(); };
                maps = MapOrder; prefs.fighter = Mathf.Clamp(prefs.fighter, 0, roster.Count - 1); prefs.map = Mathf.Clamp(prefs.map, 0, maps.Length - 1); foreach (var c in Camera.allCameras) c.gameObject.SetActive(false); foreach (var l in FindObjectsByType<AudioListener>(FindObjectsSortMode.None)) l.enabled = false;
                rig = new GameObject("Rig").transform; rig.SetParent(transform, false); cam = Art.Node("Eyes", rig).transform; cam.gameObject.tag = "MainCamera"; eye = cam.gameObject.AddComponent<Camera>(); eye.nearClipPlane = 0.04f; eye.farClipPlane = 1500; eye.fieldOfView = 80; eye.clearFlags = CameraClearFlags.Skybox; eye.allowHDR = false; cam.gameObject.AddComponent<AudioListener>();
                sounds = Art.Node("Sounds", transform).AddComponent<Sounds>(); sounds.Build(); Fx.OnSound = sounds.Play; Fx.OnHaptic = Buzz; vigMat = new Material(Art.Vignette); vigGo = Art.Node("Vignette", cam); Art.Show(vigGo, new Geo().Ball(Vector3.zero, Vector3.one * 0.3f, Quaternion.identity, Color.white).Bake("vignette"), vigMat);
                menu = new Menu(this); LoadWorld(maps[prefs.map]); Park(); Application.onBeforeRender += LatePose; ready = true; OpenMenu();
            }
            catch (Exception e) { error = e.Message; Debug.LogException(e); }
        }
        void OnDestroy() { Application.onBeforeRender -= LatePose; Fx.OnSound = null; Fx.OnHaptic = null; view?.Dispose(); worldView?.Dispose(); }
        void OnApplicationPause(bool p) { if (p && ready && match != null && !match.over) OpenMenu(); }
        void OnGUI() { if (error != null) GUI.Label(new Rect(20, 20, 900, 200), "RICOCHET could not start:\n" + error); }
        static byte[] Bytes(string path) { var t = Resources.Load<TextAsset>(path); if (t == null) throw new Exception("Missing Resources/" + path + ".bytes (run tools/unity-export)"); return t.bytes; }
        public string MapName(int i) { if (i < 0 || i >= maps.Length) return "?"; string id = maps[i]; if (names.TryGetValue(id, out var n)) return n; using (var r = new System.IO.BinaryReader(new System.IO.MemoryStream(Bytes("Maps/" + id)))) { r.ReadString(); r.ReadInt32(); r.ReadString(); return names[id] = r.ReadString().ToUpperInvariant(); } }
        public void Buzz(bool left, float amp, float secs) => vrIn.Buzz(left, amp, secs);

        // ---------------------------------------------------------------- flow
        void LoadWorld(string id) { view?.Dispose(); view = null; hud?.Dispose(); hud = null; match = null; worldView?.Dispose(); worldView = new WorldView(SimWorld.Load(Bytes("Maps/" + id))); Resources.UnloadUnusedAssets(); sounds.Song(id); }
        void Park() { var w = worldView.world; rig.SetPositionAndRotation(w.spawn, Quaternion.LookRotation((w.dummySpawn - w.spawn).Flat().sqrMagnitude > 0.1f ? (w.dummySpawn - w.spawn).Flat() : Vector3.forward)); }
        public void Launch()
        {
            LoadWorld(maps[prefs.map]); vr = vrIn.Active; int seed = Environment.TickCount & 0xffff; match = new Match(worldView.world, roster, guns, story, (Mode)prefs.mode, roster[prefs.fighter], prefs.cpus, prefs.level, seed, null) { flat = !vr, flatReach = vr ? 0 : 0.55f }; view = new MatchView(match, vr); hud = new Hud(cam, vr); frame = InputFrame.Default; lastVel = Vector3.zero; Resume();
        }
        public void Resume() { menu.Show(false); hud?.Show(true); trig = true; if (!vrIn.Active) { Cursor.lockState = CursorLockMode.Locked; Cursor.visible = false; } }
        public void OpenMenu() { menu.Place(cam, vrIn.Active); menu.Show(true); hud?.Show(false); if (!vrIn.Active) { Cursor.lockState = CursorLockMode.None; Cursor.visible = true; } }

        // ---------------------------------------------------------------- every frame
        void Update()
        {
            if (!ready) return; float dt = Mathf.Min(Time.unscaledDeltaTime, 0.05f); bool nowVr = vrIn.Active; if (nowVr != vr) { vr = nowVr; if (menu.Open) menu.Place(cam, vr); else if (match != null) { match.flat = !vr; match.flatReach = vr ? 0 : 0.55f; hud?.Dispose(); hud = new Hud(cam, vr); } }
            flatIn.sensitivity = prefs.mouse / 5f; if (vr) vrIn.Poll(ref frame); else flatIn.Poll(ref frame, dt, !menu.Open && Cursor.lockState == CursorLockMode.Locked); Art.Tick();
            if (frame.menu.Pressed) { if (!menu.Open) OpenMenu(); else if (match != null && !match.over) Resume(); } if (!vr && !menu.Open && Cursor.lockState != CursorLockMode.Locked && flatIn.click) { Cursor.lockState = CursorLockMode.Locked; Cursor.visible = false; }
            if (trig) { if (frame.right.trigger.Held) frame.right.trigger = default; else trig = false; }   // the click that closed the menu must not fire a gun
            if (menu.Open) { cam.localPosition = frame.headPos; if (vr) cam.localRotation = frame.headRot; Ray ray = vr ? new Ray(rig.TransformPoint(frame.right.pos), rig.rotation * frame.right.rot * Vector3.forward) : eye.ScreenPointToRay(flatIn.mouse); worldView.Tick(cam.position); menu.Tick(ray, vr ? frame.right.trigger.Pressed : flatIn.click, frame.move, dt); Vig(0, 0, dt); sounds.Tick(0, dt); sounds.intensity = 0.2f; return; }
            if (match == null) return; Turn(dt); match.Tick(ref frame, dt); var p = match.player; rig.SetPositionAndRotation(p.pos + p.rigOffset, p.RigRot); cam.localPosition = frame.headPos; cam.localRotation = frame.headRot;
            worldView.Tick(cam.position); view.Tick(cam, dt); hud.Tick(match, eye, dt); float sp = p.vel.magnitude; Vig(sp, dt > 0 ? (p.vel - lastVel).magnitude / dt : 0, dt); lastVel = p.vel; sounds.Tick(sp, dt); sounds.intensity = Mathf.Clamp01(0.45f + (match.now < match.odUntil ? 0.5f : 0) + (match.duel.Active ? 0.5f : 0) + sp / 120);
        }
        // Head pose again right before drawing, so the picture never lags behind your neck.
        void LatePose() { if (!ready || !vrIn.Active || cam == null) return; Vector3 p = cam.localPosition; Quaternion r = cam.localRotation; vrIn.HeadPose(ref p, ref r); cam.localPosition = p; cam.localRotation = r; }
        void Turn(float dt)
        {
            float deg = frame.turnDegrees; if (vr) { float a = frame.turnAxis; if (prefs.turn == 3) deg = a * 150 * dt; else { deg = 0; if (Mathf.Abs(a) > 0.6f && !snapped) { snapped = true; deg = Mathf.Sign(a) * (prefs.turn == 0 ? 30 : prefs.turn == 1 ? 45 : 90); } else if (Mathf.Abs(a) < 0.35f) snapped = false; } } spinDeg = dt > 0 && prefs.turn == 3 ? deg / dt : 0; if (deg != 0) match.player.Turn(deg);
        }
        void Vig(float speed, float accel, float dt)
        {
            float k = vr ? prefs.vignette == 0 ? 0 : prefs.vignette == 1 ? 0.6f : 1 : 0, want = Mathf.Clamp01(Mathf.Clamp01((speed - 7) / 20) * 0.7f + Mathf.Clamp01(accel / 150) * 0.6f + Mathf.Clamp01(Mathf.Abs(spinDeg) / 120) * 0.6f) * k; vig = Mathf.MoveTowards(vig, want, (want > vig ? 6 : 1.5f) * dt); bool on = vig > 0.01f; if (vigGo.activeSelf != on) vigGo.SetActive(on); vigMat.SetFloat("_Intensity", vig);
        }
    }
}
