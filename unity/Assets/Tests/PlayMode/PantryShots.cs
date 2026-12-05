using System.Collections;
using System.IO;
using System.Linq;
using BizimKedimiz.Data;
using BizimKedimiz.Editing;
using BizimKedimiz.Pantry;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;
using UnityEngine.UIElements;

namespace BizimKedimiz.Tests
{
    /// <summary>
    /// Kiler ve düzenleme kadrajı ekran görüntüleri (1080x2400). Yalnızca Logs/pantry-shots-dir.txt dosyası
    /// (içinde hedef klasör) varsa çalışır; PANTRY_SHOTS_DIR ortam değişkeni de olur.
    /// </summary>
    public sealed class PantryShots
    {
        private const int W = 1080, H = 2400;

        private static string Dir()
        {
            var env = System.Environment.GetEnvironmentVariable("PANTRY_SHOTS_DIR");
            if (!string.IsNullOrEmpty(env))
                return env;
            var file = Path.Combine(Application.dataPath, "../Logs/pantry-shots-dir.txt");
            return File.Exists(file) ? File.ReadAllText(file).Trim() : null;
        }

        private static IEnumerator Settle(HouseView house, int frames = 80)
        {
            var end = Time.unscaledTime + frames / 30f;
            yield return null;
            while (Time.unscaledTime < end)
                yield return null;
        }

        private static IEnumerator Capture(Camera cam, RenderTexture rt, string path)
        {
            for (var i = 0; i < 6; i++)
                yield return null;
            cam.Render();
            foreach (var document in Object.FindObjectsByType<UIDocument>(FindObjectsSortMode.None))
                document.rootVisualElement.MarkDirtyRepaint();
            yield return null;
            yield return null;
            var previous = RenderTexture.active;
            RenderTexture.active = rt;
            var tex = new Texture2D(W, H, TextureFormat.RGB24, false);
            tex.ReadPixels(new Rect(0, 0, W, H), 0, 0);
            tex.Apply();
            RenderTexture.active = previous;
            File.WriteAllBytes(path, tex.EncodeToPNG());
            Object.Destroy(tex);
        }

        private static void Click(Button button)
        {
            using var submit = NavigationSubmitEvent.GetPooled();
            submit.target = button;
            button.SendEvent(submit);
        }

        [UnityTest]
        public IEnumerator Shots()
        {
            var dir = Dir();
            if (string.IsNullOrEmpty(dir))
                Assert.Ignore("Ekran görüntüsü klasörü verilmedi");
            Directory.CreateDirectory(dir);
            var path = Path.Combine(Path.GetTempPath(), "bk-pshots-" + System.Guid.NewGuid().ToString("N") + ".json");
            LayoutStoreLocator.Override = new LocalLayoutStore(path);
            PantryAccess.ResetLocal();
            yield return SceneManager.LoadSceneAsync("Room");
            yield return null;
            var house = Object.FindFirstObjectByType<HouseView>();
            house.cat.roam = false;
            var director = PantryDirector.Current;
            var rig = EditingRig.Current;
            for (var i = 0; i < 40 && !(rig.Hud.Ready && director.Hud.Ready); i++)
                yield return null;

            // Daha dolu raflar için yerel stoka çeşit ekle.
            var db = PantryAccess.LocalDatabase;
            foreach (var (id, amount) in new[]
                { ("dryTon", 3000), ("drySomon", 1500), ("wetSomon", 510), ("wetKuzuSos", 170), ("snackKrema", 12),
                  ("snackTon", 5), ("waterMineral", 5000), ("litterCam", 10000), ("dryOrdek", 400) })
                db.Grant(id, amount);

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
                var kitchen = house.rooms.First(r => r.id == "feed");
                var laundry = house.rooms.First(r => r.id == "laundry");
                house.Select(kitchen, true);
                house.cameraRig.ResetView(true);
                yield return Settle(house, 30);
                yield return Capture(cam, rt, Path.Combine(dir, "p_mutfak_kapali.png"));

                var bowl = director.FoodBowl.transform.position;
                house.cameraRig.SnapTo(210, 48, 3.6f, bowl + new Vector3(.2f, .1f, -.2f));
                yield return Settle(house, 20);
                yield return Capture(cam, rt, Path.Combine(dir, "p_kase_bos.png"));
                house.cameraRig.ResetView(true);

                director.OpenCabinet("fridge");
                yield return Settle(house);
                director.Fridge.Finish();
                yield return Capture(cam, rt, Path.Combine(dir, "p_buzdolabi_acik.png"));
                director.CloseCabinet();
                yield return Settle(house, 40);
                director.Fridge.Finish();

                house.Select(laundry, true);
                yield return Settle(house, 30);
                director.OpenCabinet("pantry");
                yield return Settle(house);
                director.Cabinet.Finish();
                yield return Capture(cam, rt, Path.Combine(dir, "p_kiler_acik.png"));

                // Mama ver → kase dolar, Misket kaba yürür.
                Click(director.Hud.Find("feed-dryTon"));
                var until = Time.unscaledTime + 30;
                while (director.Busy && Time.unscaledTime < until)
                    yield return null;
                yield return Settle(house, 60);
                director.FoodBowl.Finish();
                director.WaterBowl.Finish();
                yield return Capture(cam, rt, Path.Combine(dir, "p_mama_dolu.png"));
                house.cameraRig.SnapTo(210, 48, 3.6f, bowl + new Vector3(.2f, .1f, -.2f));
                yield return Settle(house, 20);
                yield return Capture(cam, rt, Path.Combine(dir, "p_kase_dolu.png"));

                // Düzenleme modu kadrajı.
                var home = house.rooms.First(r => r.id == "home");
                house.Select(home, true);
                house.cameraRig.ResetView(true);
                yield return Settle(house, 30);
                var c = rig.Controller;
                c.Enter();
                yield return null;
                foreach (var id in new[] { "sofa", "table", "rug", "tv", "plant", "lamp", "cushion", "painting", "shelf" })
                    c.AddItem(ItemCatalog.Get(id));
                c.Select(null);
                yield return Settle(house, 60);
                yield return Capture(cam, rt, Path.Combine(dir, "p_duzenle_katalog.png"));
                var sofa = c.Session.Items.FirstOrDefault(i => i.product == "sofa") ?? c.Session.Items.First();
                c.Select(sofa.id);
                yield return Settle(house, 60);
                yield return Capture(cam, rt, Path.Combine(dir, "p_duzenle_secili.png"));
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
                PantryAccess.ResetLocal();
                File.Delete(path);
            }
        }
    }
}
