// Turns OpenXR on for Quest (and for PC VR through Link). Only compiled once the VR packages are installed; RicochetMenu calls it by name.
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.XR.Management;
using UnityEditor.XR.Management.Metadata;
using UnityEditor.XR.OpenXR.Features;
using UnityEngine;
using UnityEngine.XR.Management;
using UnityEngine.XR.OpenXR;
using UnityEngine.XR.OpenXR.Features;

namespace Ricochet.EditorTools
{
    public static class XrSetup
    {
        const string Key = "com.unity.xr.management.loader_settings", AssetPath = "Assets/XR/XRGeneralSettingsPerBuildTarget.asset", Loader = "UnityEngine.XR.OpenXR.OpenXRLoader";
        static readonly string[] Touch = { "OculusTouchControllerProfile", "MetaQuestTouchPlusControllerProfile", "MetaQuestTouchProControllerProfile" };

        /// <summary>Returns a warning to show, or an empty string.</summary>
        public static string Apply()
        {
            var warn = new List<string>();
            if (!EditorBuildSettings.TryGetConfigObject(Key, out XRGeneralSettingsPerBuildTarget all) || all == null)
            {
                Directory.CreateDirectory("Assets/XR"); all = AssetDatabase.LoadAssetAtPath<XRGeneralSettingsPerBuildTarget>(AssetPath);
                if (all == null) { all = ScriptableObject.CreateInstance<XRGeneralSettingsPerBuildTarget>(); AssetDatabase.CreateAsset(all, AssetPath); }
                EditorBuildSettings.AddConfigObject(Key, all, true);
            }
            foreach (var group in new[] { BuildTargetGroup.Android, BuildTargetGroup.Standalone })
            {
                if (!all.HasSettingsForBuildTarget(group)) all.CreateDefaultSettingsForBuildTarget(group);
                if (!all.HasManagerSettingsForBuildTarget(group)) all.CreateDefaultManagerSettingsForBuildTarget(group);
                var general = all.SettingsForBuildTarget(group); general.InitManagerOnStart = true; var manager = all.ManagerSettingsForBuildTarget(group);
                if (!manager.activeLoaders.Any(l => l != null && l.GetType().FullName == Loader) && !XRPackageMetadataStore.AssignLoader(manager, Loader, group)) warn.Add("OpenXR would not switch on for " + group + ". Tick it yourself in Project Settings > XR Plug-in Management.");
                EditorUtility.SetDirty(manager); EditorUtility.SetDirty(general); Features(group, warn);
            }
            EditorUtility.SetDirty(all); AssetDatabase.SaveAssets(); return string.Join("\n", warn);
        }

        static void Features(BuildTargetGroup group, List<string> warn)
        {
            FeatureHelpers.RefreshFeatures(group); var s = OpenXRSettings.GetSettingsForBuildTargetGroup(group); if (s == null) { warn.Add("No OpenXR settings for " + group + " yet. Run the setup again."); return; }
            s.renderMode = OpenXRSettings.RenderMode.SinglePassInstanced; bool quest = group == BuildTargetGroup.Android, found = false;
            foreach (var f in s.GetFeatures<OpenXRFeature>())
            {
                if (f == null) continue; string n = f.GetType().Name; if (n == "MetaQuestFeature") found = true;
                if (Touch.Contains(n) || quest && (n == "MetaQuestFeature" || n == "XrPerformanceSettingsFeature")) { f.enabled = true; EditorUtility.SetDirty(f); }
            }
            if (quest && !found) warn.Add("The Meta Quest feature is missing. Tick 'Meta Quest Support' in Project Settings > XR Plug-in Management > OpenXR."); EditorUtility.SetDirty(s);
        }
    }
}
