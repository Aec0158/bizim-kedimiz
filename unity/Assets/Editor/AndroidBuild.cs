using System;
using System.IO;
using System.Text.RegularExpressions;
using GooglePlayServices;
using UnityEditor;
using UnityEditor.Android;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace BizimKedimiz.Editor
{
    public static class AndroidBuild
    {
        public static void Run()
        {
            if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.Android)
                throw new BuildFailedException("Android hedefi için -buildTarget Android kullanın.");

            if (!PlayServicesResolver.ResolveSync(false))
                throw new BuildFailedException("Firebase Android bağımlılıkları çözümlenemedi.");

            EditorUserBuildSettings.buildAppBundle = false;
            EditorUserBuildSettings.androidBuildSubtarget = MobileTextureSubtarget.ASTC;
            Directory.CreateDirectory("Builds");

            var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
            {
                scenes = EditorBuildSettingsScene.GetActiveSceneList(EditorBuildSettings.scenes),
                locationPathName = "Builds/bizim-kedimiz-debug.apk",
                target = BuildTarget.Android,
                options = BuildOptions.Development
            });

            if (report.summary.result != BuildResult.Succeeded)
                throw new BuildFailedException($"Android derlemesi: {report.summary.result}");
        }
    }

    public sealed class FirebaseGradleProject : IPostGenerateGradleAndroidProject
    {
        public int callbackOrder => 0;

        public void OnPostGenerateGradleAndroidProject(string unityLibraryPath)
        {
            var settingsPath = Path.Combine(Path.GetDirectoryName(unityLibraryPath), "settings.gradle");
            var settings = File.ReadAllText(settingsPath);
            var projectRoot = Path.GetDirectoryName(Application.dataPath);
            var projectUri = new Uri(projectRoot).AbsoluteUri.Replace("'", "%27");

            // EDM4U 1.2.190 inserts an unescaped file URI, which Gradle rejects in paths with spaces.
            var updated = Regex.Replace(settings,
                @"(?m)^(\s*def unityProjectPath = )\$/file:///[^\r\n]+",
                match => $"{match.Groups[1].Value}'{projectUri}'");

            if (updated != settings)
                File.WriteAllText(settingsPath, updated);
        }
    }
}
