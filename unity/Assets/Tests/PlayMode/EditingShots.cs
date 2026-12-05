using System.Collections;
using System.IO;
using System.Linq;
using BizimKedimiz.Editing;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;
using UnityEngine.UIElements;

namespace BizimKedimiz.Tests
{
    /// <summary>
    /// Düzenleme modu ekran görüntüleri (1080x2400). Yalnızca EDITING_SHOTS_DIR ortam değişkeni verilince çalışır:
    /// EDITING_SHOTS_DIR=/tmp/shots unity test --mode PlayMode --filter EditingShots
    /// </summary>
    public sealed class EditingShots
    {
        private static readonly int Divisor = int.TryParse(System.Environment.GetEnvironmentVariable("EDITING_SHOTS_DIVISOR"), out var d) ? d : 1;
        private static int W => 1080 / Divisor;
        private static int H => 2400 / Divisor;

        private static IEnumerator Capture(PanelSettings panel, Camera cam, RenderTexture rt, string path, string statsName = null)
        {
            for (var i = 0; i < 6; i++)
                yield return null;
            // Yazılım çizimde 1080x2400 kare çok yavaş: kamera yalnızca yakalama anında çizer, ardından arayüz üstüne biner.
            cam.Render();
            foreach (var document in Object.FindObjectsByType<UIDocument>(FindObjectsSortMode.None))
                document.rootVisualElement.MarkDirtyRepaint();
            yield return null;
            yield return null;
            if (statsName != null)
            {
                cam.enabled = true;
                yield return null;
                yield return null;
                LogStats(statsName);
                cam.enabled = false;
            }
            var previous = RenderTexture.active;
            RenderTexture.active = rt;
            var tex = new Texture2D(W, H, TextureFormat.RGB24, false);
            tex.ReadPixels(new Rect(0, 0, W, H), 0, 0);
            tex.Apply();
            RenderTexture.active = previous;
            File.WriteAllBytes(path, tex.EncodeToPNG());
            Object.Destroy(tex);
        }

        [UnityTest]
        public IEnumerator VillaFixtureAndCameraShots()
        {
            var dir = System.Environment.GetEnvironmentVariable("VILLA_FIXTURE_SHOTS_DIR");
            if (string.IsNullOrEmpty(dir))
                Assert.Ignore("VILLA_FIXTURE_SHOTS_DIR verilmedi");
            Directory.CreateDirectory(dir);
            var path = Path.Combine(Path.GetTempPath(), "bk-villa-shots-" + System.Guid.NewGuid().ToString("N") + ".json");
            LayoutStoreLocator.Override = new LocalLayoutStore(path);
            yield return SceneManager.LoadSceneAsync("Room");
            yield return null;
            var house = Object.FindFirstObjectByType<HouseView>();
            house.cat.roam = false;
            Object.FindFirstObjectByType<HouseLighting>()?.Apply(0);
            var rig = EditingRig.Current;
            for (var i = 0; i < 30 && !rig.Hud.Ready; i++) yield return null;

            var camera = Camera.main;
            var panel = house.GetComponent<UIDocument>().panelSettings;
            var target = new RenderTexture(W, H, 24);
            var oldTarget = panel.targetTexture;
            panel.targetTexture = target;
            camera.targetTexture = target;
            camera.enabled = false;
            camera.aspect = (float)W / H;

            try
            {
                foreach (var (room, id, name) in new[]
                {
                    ("feed", "stock_feed_fridge", "fridge"),
                    ("garden", "stock_garden_tree_back", "tree")
                })
                {
                    house.Select(house.rooms.Single(r => r.id == room), true);
                    rig.Controller.Enter();
                    rig.Controller.Select(id);
                    var category = room == "feed" ? "kitchen" : "garden";
                    rig.Hud.SetCategory(category);
                    yield return null;
                    var tab = rig.Hud.Find("tab-" + category);
                    tab.GetFirstAncestorOfType<ScrollView>()?.ScrollTo(tab);
                    Assert.That(rig.Controller.SelectedId, Is.EqualTo(id));
                    var visual = rig.Presenter.Visual(id);
                    var center = visual.transform.TransformPoint(visual.LocalBounds.center);
                    var angle = room == "feed" ? (yaw: 30, pitch: 64, distance: 11) : (yaw: 210, pitch: 48, distance: 18);
                    house.cameraRig.SnapTo(angle.yaw, angle.pitch, angle.distance, center - Vector3.up * .7f);
                    yield return Capture(panel, camera, target, Path.Combine(dir, $"c_{name}.png"), name);
                    rig.Controller.Exit(false);
                }

                house.SelectLevel(-1, true);
                foreach (var (yaw, pitch, distance, name) in new[] { (210f, 15f, 89f, "low"), (180f, 85f, 114f, "overhead") })
                {
                    house.cameraRig.SnapTo(yaw, pitch, distance, new Vector3(12, .7f, 13.5f));
                    yield return Capture(panel, camera, target, Path.Combine(dir, $"c_{name}.png"), name);
                }
            }
            finally
            {
                panel.targetTexture = oldTarget;
                camera.targetTexture = null;
                camera.enabled = true;
                camera.ResetAspect();
                Object.Destroy(target);
                LayoutStoreLocator.ResetForTests();
                File.Delete(path);
            }
        }

        private static void LogStats(string name)
        {
#if UNITY_EDITOR
            Debug.Log($"{name}: draws={UnityEditor.UnityStats.drawCalls}, triangles={UnityEditor.UnityStats.triangles}");
#endif
        }

        [UnityTest]
        public IEnumerator Shots()
        {
            var dir = System.Environment.GetEnvironmentVariable("EDITING_SHOTS_DIR");
            if (string.IsNullOrEmpty(dir))
                Assert.Ignore("EDITING_SHOTS_DIR verilmedi");
            Directory.CreateDirectory(dir);
            Debug.Log("SHOT start");
            var path = Path.Combine(Path.GetTempPath(), "bk-shots-" + System.Guid.NewGuid().ToString("N") + ".json");
            var store = new LocalLayoutStore(path);
            LayoutStoreLocator.Override = store;
            yield return SceneManager.LoadSceneAsync("Room");
            yield return null;
            var house = Object.FindFirstObjectByType<HouseView>();
            house.cat.roam = false;
            var rig = EditingRig.Current;
            // This fixture photographs catalogue additions in an initially empty room.
            foreach (var item in store.Current.ToArray())
                store.Remove(item.id);
            for (var i = 0; i < 30 && !rig.Hud.Ready; i++)
                yield return null;

            var cam = Camera.main;
            var panel = house.GetComponent<UIDocument>().panelSettings;
            var rt = new RenderTexture(W, H, 24);
            var oldTarget = panel.targetTexture;
            panel.targetTexture = rt;
            cam.targetTexture = rt;
            cam.enabled = false;
            cam.aspect = (float)W / H;
            try
            {
                house.Select(house.rooms.First(r => r.id == "home"), true);
                house.cameraRig.ResetView(true);
                Debug.Log("SHOT selected room");
                var c = rig.Controller;
                c.Enter();
                yield return null;
                foreach (var id in new[] { "sofa", "table", "rug", "tv", "plant", "lamp", "cushion", "painting", "shelf" })
                    c.AddItem(ItemCatalog.Get(id));
                Debug.Log("SHOT items added");
                c.Select(null);
                for (var i = 0; i < 30; i++)
                    yield return null;
                yield return Capture(panel, cam, rt, Path.Combine(dir, "e_catalog.png"));

                var sofa = c.Session.Items.First(i => i.product == "sofa");
                c.Select(sofa.id);
                
                yield return Capture(panel, cam, rt, Path.Combine(dir, "e_selected.png"));
                

                // Çakışma: kitaplığı kanepenin üstüne sürükle (bırakmadan yakala).
                var shelf = c.Session.Items.First(i => i.product == "shelf");
                var from = c.ScreenPositionOf(shelf.id);
                var to = c.ScreenPositionOf(sofa.id);
                Assert.That(c.Claim(from), Is.True);
                for (var i = 1; i <= 8; i++)
                {
                    c.Drag(Vector2.Lerp(from, to, i / 8f));
                    yield return null;
                }
                Debug.Log("SHOT issue=" + c.LastIssue);
                yield return Capture(panel, cam, rt, Path.Combine(dir, "e_collision.png"));
                c.Release(to, true);
                c.Exit(false);
            }
            finally
            {
                panel.targetTexture = oldTarget;
                cam.targetTexture = null;
                cam.enabled = true;
                cam.ResetAspect();
                Object.Destroy(rt);
                LayoutStoreLocator.ResetForTests();
                File.Delete(path);
            }
        }
    }
}
