using System.Collections;
using System.IO;
using System.Linq;
using BizimKedimiz.Editing;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace BizimKedimiz.Tests
{
    public sealed class CameraInsetTests
    {
        // Kare hızı değişken: kamera yumuşatması zamana bağlı, bu yüzden kare değil saniye beklenir.
        private static IEnumerator Frames(int count) => Seconds(count / 30f);

        private static IEnumerator Seconds(float seconds)
        {
            var end = Time.unscaledTime + seconds;
            yield return null;
            while (Time.unscaledTime < end)
                yield return null;
        }

        private static void AssertRoomInVisibleBand(HouseView house, HouseRoom room, Vector2 insets, string label)
        {
            var camera = Camera.main;
            foreach (var x in new[] { room.planBounds.xMin, room.planBounds.xMax })
            foreach (var z in new[] { room.planBounds.yMin, room.planBounds.yMax })
            {
                var point = camera.WorldToViewportPoint(new Vector3(x, room.transform.position.y, z));
                Assert.That(point.z, Is.Positive, label);
                Assert.That(point.x, Is.InRange(0f, 1f), label + " x");
                Assert.That(point.y, Is.InRange(insets.x - .01f, 1 - insets.y + .01f), label + " y");
            }
        }

        [UnityTest]
        public IEnumerator FitFollowsBottomInsetChangesAndStaysInTheVisibleBand()
        {
            yield return SceneManager.LoadSceneAsync("Room");
            yield return null;
            var house = Object.FindFirstObjectByType<HouseView>();
            var camera = Camera.main;
            camera.aspect = 1080f / 2400;
            var inset = new Vector2(.12f, .1f);
            house.insetProviders.Add(() => inset);
            house.SetNavigationVisible(false);
            var home = house.rooms.First(r => r.id == "home");
            house.Select(home, true);
            yield return Frames(30);
            AssertRoomInVisibleBand(house, home, house.ViewInsets, "başlangıç");
            var centers = new System.Collections.Generic.List<float>();
            foreach (var bottom in new[] { .4f, .2f, .5f })
            {
                inset = new Vector2(bottom, .1f);
                yield return Frames(90);
                Assert.That(house.cameraRig.UserAdjusted, Is.False);
                AssertRoomInVisibleBand(house, home, inset, "alt=" + bottom);
                var corners = new[] { home.planBounds.min, home.planBounds.max }
                    .Select(p => camera.WorldToViewportPoint(new Vector3(p.x, home.transform.position.y, p.y)).y).ToArray();
                centers.Add((corners[0] + corners[1]) / 2);
            }
            // Tepsi büyüdükçe oda yukarı, küçüldükçe aşağı taşınır.
            Assert.That(centers[1], Is.LessThan(centers[0]));
            Assert.That(centers[2], Is.GreaterThan(centers[1]));
            house.SetNavigationVisible(true);
            camera.ResetAspect();
        }

        [UnityTest]
        public IEnumerator UserZoomIsOnlyShiftedToTheNewVisibleCenter()
        {
            yield return SceneManager.LoadSceneAsync("Room");
            yield return null;
            var house = Object.FindFirstObjectByType<HouseView>();
            var rig = house.cameraRig;
            var camera = Camera.main;
            camera.aspect = 1080f / 2400;
            var inset = new Vector2(.1f, .02f);
            house.insetProviders.Add(() => inset);
            house.SetNavigationVisible(false);
            var home = house.rooms.First(r => r.id == "home");
            house.Select(home, true);
            yield return Frames(10);
            var focus = home.transform.position + new Vector3(0, .5f, 0);
            rig.SnapTo(210, 56, 9f, focus);
            Assert.That(rig.UserAdjusted);
            var before = camera.WorldToViewportPoint(focus).y;
            float LookDistance() => (focus.y - camera.transform.position.y) / camera.transform.forward.y;
            var distance = LookDistance();
            var yaw = camera.transform.eulerAngles.y;
            inset = new Vector2(.45f, .02f);
            yield return Frames(90);
            var after = camera.WorldToViewportPoint(focus).y;
            var expected = before + ((.45f + .98f) / 2 - (.1f + .98f) / 2);
            Assert.That(after, Is.EqualTo(expected).Within(.05f), "görünür alan merkezine kayar");
            Assert.That(rig.UserAdjusted, Is.True, "elle ayarlı kadraj yeniden sığdırılmaz");
            Assert.That(LookDistance(), Is.EqualTo(distance).Within(.3f), "zoom korunur");
            Assert.That(Mathf.DeltaAngle(camera.transform.eulerAngles.y, yaw), Is.EqualTo(0).Within(.2f), "açı korunur");
            house.SetNavigationVisible(true);
            camera.ResetAspect();
        }

        [UnityTest]
        public IEnumerator EditTrayHeightRefitsTheRoomWhenAnItemIsSelected()
        {
            var path = Path.Combine(Path.GetTempPath(), "bk-cam-" + System.Guid.NewGuid().ToString("N") + ".json");
            LayoutStoreLocator.Override = new LocalLayoutStore(path);
            yield return SceneManager.LoadSceneAsync("Room");
            yield return null;
            var house = Object.FindFirstObjectByType<HouseView>();
            house.cat.roam = false;
            var rig = EditingRig.Current;
            for (var i = 0; i < 40 && !rig.Hud.Ready; i++)
                yield return null;
            var camera = Camera.main;
            camera.aspect = 1080f / 2400;
            var panel = house.GetComponent<UnityEngine.UIElements.UIDocument>().panelSettings;
            var mode = (panel.scaleMode, panel.scale);
            panel.scaleMode = UnityEngine.UIElements.PanelScaleMode.ConstantPixelSize;
            panel.scale = .55f;
            try
            {
                var home = house.rooms.First(r => r.id == "home");
                house.Select(home, true);
                yield return Frames(20);
                var c = rig.Controller;
                c.Enter();
                yield return null;
                c.AddItem(ItemCatalog.Get("sofa"));
                c.Select(null);
                yield return Frames(80);
                Assert.That(house.ViewInsets.x, Is.GreaterThan(.06f), "menü gizli, tepsi görünür alanı daraltmalı");
                AssertRoomInVisibleBand(house, home, house.ViewInsets, "katalog açık");
                var closedTray = house.ViewInsets;

                c.Select(c.Session.Items.First().id);
                yield return Frames(90);
                Assert.That(house.ViewInsets.x, Is.GreaterThan(closedTray.x), "seçim çubuğu tepsiyi büyütür");
                AssertRoomInVisibleBand(house, home, house.ViewInsets, "seçim çubuğu açık");
                c.Exit(false);
                yield return Frames(80);
                Assert.That(house.ViewInsets.x, Is.GreaterThan(.1f), "alt menü geri geldi");
                AssertRoomInVisibleBand(house, home, house.ViewInsets, "düzenleme bitti");
            }
            finally
            {
                (panel.scaleMode, panel.scale) = mode;
                camera.ResetAspect();
                LayoutStoreLocator.ResetForTests();
                File.Delete(path);
            }
        }
    }
}
