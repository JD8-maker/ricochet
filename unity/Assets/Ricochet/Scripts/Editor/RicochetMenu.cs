// The RICOCHET menu at the top of the Unity Editor: set up for Quest, then build the APK.
using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEditor.PackageManager;
using UnityEditor.PackageManager.Requests;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

namespace Ricochet.EditorTools
{
    public static class RicochetMenu
    {
        const string ScenePath = "Assets/Ricochet/Scenes/Main.unity", Step = "ricochet.setup", First = "ricochet.first";
        static AddAndRemoveRequest adding;

        // ---------------------------------------------------------------- runs on every script reload
        [InitializeOnLoadMethod]
        static void OnLoad()
        {
            if (Application.isBatchMode) return;
            EditorApplication.delayCall += () =>
            {
                if (SessionState.GetInt(Step, 0) == 1) FinishSetup();
                else if (!File.Exists(ScenePath) && !SessionState.GetBool(First, false)) { SessionState.SetBool(First, true); Basics(); }
            };
        }

        /// <summary>First open: make the (empty) scene and use linear colour. The game builds everything else from code.</summary>
        static void Basics()
        {
            if (EditorApplication.isPlayingOrWillChangePlaymode) return;
            PlayerSettings.productName = "RICOCHET"; PlayerSettings.colorSpace = ColorSpace.Linear;
            if (!File.Exists(ScenePath))
            {
                if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
                Directory.CreateDirectory(Path.GetDirectoryName(ScenePath)); EditorSceneManager.SaveScene(EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single), ScenePath);
            }
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) }; AssetDatabase.SaveAssets();
        }

        // ---------------------------------------------------------------- 1. set up
        [MenuItem("RICOCHET/1. Set up for Quest", priority = 1)]
        static void Setup()
        {
            if (!AndroidReady()) return;
            Basics(); adding = Client.AddAndRemove(new[] { "com.unity.inputsystem", "com.unity.xr.management", "com.unity.xr.openxr" });   // no versions: Unity picks the ones made for this Editor
            SessionState.SetInt(Step, 1); EditorUtility.DisplayProgressBar("RICOCHET", "Downloading the VR packages...", 0.4f); EditorApplication.update += WaitForPackages;
        }

        static void WaitForPackages()
        {
            if (adding == null || !adding.IsCompleted) return;
            EditorApplication.update -= WaitForPackages; EditorUtility.ClearProgressBar(); bool ok = adding.Status == StatusCode.Success; string why = adding.Error?.message; adding = null;
            if (!ok) { SessionState.SetInt(Step, 0); Say("Unity could not download the VR packages:\n\n" + why); return; }
            EditorApplication.delayCall += () => { if (SessionState.GetInt(Step, 0) == 1 && !EditorApplication.isCompiling) FinishSetup(); };   // nothing new installed = no reload to wait for
        }

        static void FinishSetup()
        {
            EditorUtility.ClearProgressBar(); var apply = XrSetup(); if (apply == null) return;   // package scripts not compiled yet: the next reload calls this again
            SessionState.SetInt(Step, 0);
            try
            {
                PlayerSettingsForQuest(); string warn = (string)apply.Invoke(null, null);
                if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.Android) EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android);
                AssetDatabase.SaveAssets(); Say("Quest setup done." + (string.IsNullOrEmpty(warn) ? "" : "\n\nHeads up: " + warn) + "\n\nNow plug in the headset and use RICOCHET > 2. Build and run on Quest.\n(If Unity asks to restart for input settings, let it.)");
            }
            catch (Exception e) { Debug.LogException(e); Say("Setup hit an error: " + e.GetBaseException().Message + "\n\nThe details are in the Console window."); }
        }

        static System.Reflection.MethodInfo XrSetup() => Type.GetType("Ricochet.EditorTools.XrSetup, Ricochet.XRSetup.Editor")?.GetMethod("Apply");

        static void PlayerSettingsForQuest()
        {
            var android = NamedBuildTarget.Android; PlayerSettings.SetScriptingBackend(android, ScriptingImplementation.IL2CPP); PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel32; PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false); PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { GraphicsDeviceType.Vulkan });
            if (!PlayerSettings.GetApplicationIdentifier(android).EndsWith(".ricochet")) PlayerSettings.SetApplicationIdentifier(android, "com.breakthemomentum.ricochet");
            // New input system only: "Both" is not supported on Android.
            var all = AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/ProjectSettings.asset"); if (all.Length == 0) return; var so = new SerializedObject(all[0]); var p = so.FindProperty("activeInputHandler"); if (p != null && p.intValue != 1) { p.intValue = 1; so.ApplyModifiedPropertiesWithoutUndo(); }
        }

        // ---------------------------------------------------------------- 2. build
        [MenuItem("RICOCHET/2. Build and run on Quest", priority = 2)] static void BuildRun() => Build(BuildTarget.Android, "Builds/ricochet.apk", BuildOptions.AutoRunPlayer);
        [MenuItem("RICOCHET/Build Quest APK only", priority = 20)] static void BuildApk() => Build(BuildTarget.Android, "Builds/ricochet.apk", BuildOptions.None);
        [MenuItem("RICOCHET/Build Windows game", priority = 21)] static void BuildPc() => Build(BuildTarget.StandaloneWindows64, "Builds/Windows/RICOCHET.exe", BuildOptions.None);

        static bool Build(BuildTarget target, string path, BuildOptions options)
        {
            bool quest = target == BuildTarget.Android; if (quest && !AndroidReady()) return false;
            if (quest && (XrSetup() == null || PlayerSettings.GetScriptingBackend(NamedBuildTarget.Android) != ScriptingImplementation.IL2CPP)) { Say("Run RICOCHET > 1. Set up for Quest first."); return false; }
            Basics(); if (!File.Exists(ScenePath)) return false; Directory.CreateDirectory(Path.GetDirectoryName(path)); if (quest) EditorUserBuildSettings.buildAppBundle = false;
            var s = BuildPipeline.BuildPlayer(new BuildPlayerOptions { scenes = new[] { ScenePath }, locationPathName = path, target = target, targetGroup = BuildPipeline.GetBuildTargetGroup(target), options = options }).summary;
            if (s.result == BuildResult.Succeeded) { Debug.Log($"RICOCHET built: {Path.GetFullPath(path)} ({s.totalSize / 1048576} MB)"); if (options == BuildOptions.None && !Application.isBatchMode) EditorUtility.RevealInFinder(path); }
            else if (s.result != BuildResult.Cancelled) Say("The build failed. The red lines in the Console window say why." + (quest ? "\n\nIf it only failed at the very end, the headset probably isn't plugged in, or USB debugging isn't allowed on it yet." : ""));
            return s.result == BuildResult.Succeeded;
        }

        static bool AndroidReady()
        {
            if (BuildPipeline.IsBuildTargetSupported(BuildTargetGroup.Android, BuildTarget.Android)) return true;
            Say("This Unity has no Android support, and the Quest is an Android device.\n\nUnity Hub > Installs > the cog on this version > Add modules > tick Android Build Support and everything under it. Then restart Unity."); return false;
        }
        static void Say(string s) { if (Application.isBatchMode) Debug.Log("[RICOCHET] " + s); else EditorUtility.DisplayDialog("RICOCHET", s, "OK"); }

        // ---------------------------------------------------------------- builds without a window:  Unity -batchmode -quit -projectPath unity -executeMethod Ricochet.EditorTools.RicochetMenu.BatchWindows
        public static void BatchWindows() => Batch(() => Build(BuildTarget.StandaloneWindows64, "Builds/Windows/RICOCHET.exe", BuildOptions.None));
        public static void BatchLinux() => Batch(() => Build(BuildTarget.StandaloneLinux64, "Builds/Linux/RICOCHET.x86_64", BuildOptions.None));
        /// <summary>Quest takes two runs: this one downloads the VR packages, then BatchQuest (a fresh start, so they are compiled) sets up and builds.</summary>
        public static void BatchQuestPackages() => Batch(() =>
        {
            Basics(); var r = Client.AddAndRemove(new[] { "com.unity.inputsystem", "com.unity.xr.management", "com.unity.xr.openxr" }); while (!r.IsCompleted) System.Threading.Thread.Sleep(100);
            if (r.Status != StatusCode.Success) throw new Exception("VR packages: " + r.Error?.message); return true;
        });
        public static void BatchQuest() => Batch(() => { if (XrSetup() == null) throw new Exception("The VR packages are missing. Run BatchQuestPackages first."); FinishSetup(); return Build(BuildTarget.Android, "Builds/ricochet.apk", BuildOptions.None); });
        static void Batch(Func<bool> work) { bool ok = false; try { ok = work(); } catch (Exception e) { Debug.LogException(e); } if (!ok) EditorApplication.Exit(1); }
    }
}
