using NUnit.Framework;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz.Tests
{
    public sealed class BootSettingsTests
    {
        [Test]
        public void AndroidPlayerUsesTheExpectedSettings()
        {
            Assert.That(PlayerSettings.GetApplicationIdentifier(NamedBuildTarget.Android),
                Is.EqualTo("com.bizimkedimiz.unity"));
            Assert.That(PlayerSettings.GetScriptingBackend(NamedBuildTarget.Android),
                Is.EqualTo(ScriptingImplementation.IL2CPP));
            Assert.That(PlayerSettings.Android.targetArchitectures, Is.EqualTo(AndroidArchitecture.ARM64));
            Assert.That(PlayerSettings.Android.minSdkVersion, Is.EqualTo(AndroidSdkVersions.AndroidApiLevel25));
            Assert.That(PlayerSettings.defaultInterfaceOrientation, Is.EqualTo(UIOrientation.Portrait));
            Assert.That(PlayerSettings.colorSpace, Is.EqualTo(ColorSpace.Linear));
        }

        [Test]
        public void BootPrecedesRoomAndOpensWithoutAnAccount()
        {
            Assert.That(EditorBuildSettings.scenes.Length, Is.EqualTo(2));
            Assert.That(EditorBuildSettings.scenes[0].enabled, Is.True);
            Assert.That(EditorBuildSettings.scenes[0].path, Is.EqualTo("Assets/Scenes/Boot.unity"));
            Assert.That(EditorBuildSettings.scenes[1].enabled, Is.True);
            Assert.That(EditorBuildSettings.scenes[1].path, Is.EqualTo("Assets/Scenes/Room.unity"));
            var scene = EditorSceneManager.OpenPreviewScene(EditorBuildSettings.scenes[0].path);
            try
            {
                var boot = System.Array.Find(scene.GetRootGameObjects(), item => item.name == "Boot");
                Assert.That(boot, Is.Not.Null);
                var document = boot.GetComponent<UIDocument>();
                Assert.That(document.panelSettings.themeStyleSheet, Is.Not.Null);
                var form = document.visualTreeAsset.CloneTree();
                Assert.That(form.Q<Button>("enter-house").text, Is.EqualTo("Eve gir"));
                Assert.That(form.Query<TextField>().ToList(), Is.Empty);
            }
            finally
            {
                EditorSceneManager.ClosePreviewScene(scene);
            }
        }
    }
}
