using System.Collections;
using System.Collections.Generic;
using System.IO;
using BizimKedimiz.Cats;
using BizimKedimiz.Data;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace BizimKedimiz.Tests
{
    /// <summary>1080x2400 oda görüntüleri: CAT_SHOTS_DIR verilmezse atlanır.</summary>
    public sealed class CatRoomShots
    {
        private CatHud hud;
        private HouseView house;
        private LocalPantryDatabase database;
        private RenderTexture target;
        private string dir;
        private Camera main;

        private IEnumerator Load(string character = "misket", string toy = "yarn")
        {
            PantryAccess.ResetLocal();
            yield return SceneManager.LoadSceneAsync("Room");
            house = Object.FindFirstObjectByType<HouseView>();
            house.cat.roam = false;
            hud = CatHud.Current;
            yield return new WaitUntil(() => hud.Ready);
            database = PantryAccess.LocalDatabase;
            yield return Set(new Dictionary<string, object>
            {
                ["pet/careCount"] = 20, ["pet/character"] = character, ["pet/coat"] = "peach",
                ["pet/accessory"] = "none", ["pet/toy"] = toy,
                ["elmas/collections/premium_special_collection"] = true,
                ["elmas/collections/premium_ottoman_collection"] = true
            });
        }

        private IEnumerator Set(Dictionary<string, object> values)
        {
            var update = database.Update("rooms/yerel", values);
            yield return new WaitUntil(() => update.IsCompleted);
        }

        private void Frame()
        {
            var cat = house.cat.transform;
            var focus = hud.Appearance.FocusBounds;
            house.cameraRig.SnapTo(cat.eulerAngles.y + 18, 27, 2.35f, focus.center);
        }

        private IEnumerator Capture(string name)
        {
            var camera = main;
            for (var i = 0; i < 5; i++) yield return null;
            camera.Render();
            foreach (var document in Object.FindObjectsByType<UnityEngine.UIElements.UIDocument>(FindObjectsSortMode.None))
                document.rootVisualElement.MarkDirtyRepaint();
            yield return null;
            yield return null;
            var previous = RenderTexture.active;
            RenderTexture.active = target;
            var image = new Texture2D(1080, 2400, TextureFormat.RGB24, false);
            image.ReadPixels(new Rect(0, 0, 1080, 2400), 0, 0);
            image.Apply();
            RenderTexture.active = previous;
            File.WriteAllBytes(Path.Combine(dir, "cv_" + name + ".png"), image.EncodeToPNG());
            Object.Destroy(image);
        }

        private IEnumerator Shots(System.Func<IEnumerator> body)
        {
            dir = System.Environment.GetEnvironmentVariable("CAT_SHOTS_DIR");
            if (string.IsNullOrEmpty(dir)) Assert.Ignore("CAT_SHOTS_DIR verilmedi.");
            Directory.CreateDirectory(dir);
            yield return Load();
            var camera = main = Camera.main;
            var panel = house.GetComponent<UnityEngine.UIElements.UIDocument>().panelSettings;
            target = new RenderTexture(1080, 2400, 24);
            var previousPanel = panel.targetTexture;
            var previousTarget = camera.targetTexture;
            var originalQuality = QualitySettings.GetQualityLevel();
            QualitySettings.SetQualityLevel(0);
            panel.targetTexture = target;
            camera.targetTexture = target;
            camera.enabled = false;
            camera.aspect = 1080f / 2400;
            try { yield return body(); }
            finally
            {
                panel.targetTexture = previousPanel;
                camera.targetTexture = previousTarget;
                camera.enabled = true;
                camera.ResetAspect();
                QualitySettings.SetQualityLevel(originalQuality);
                Object.Destroy(target);
                Time.timeScale = 1;
            }
        }

        [UnityTest]
        public IEnumerator MisketAndOtherCharactersInRoom() => Shots(MisketAndOthers);

        private IEnumerator MisketAndOthers()
        {
            Frame();
            yield return Capture("misket_gunduz");
            foreach (var (id, name) in new[]
            {
                ("cat_van", "van"), ("cat_night_star", "gece"), ("cat_ottoman_sultan", "padisah"),
                ("cat_golden_paw", "altin_pati"), ("cat_ottoman_captain", "kaptan")
            })
            {
                yield return Set(new Dictionary<string, object> { ["pet/character"] = id });
                yield return new WaitForSeconds(.2f);
                Frame();
                yield return Capture("karakter_" + name);
            }
            yield return Set(new Dictionary<string, object> { ["pet/character"] = "misket" });
            var lighting = main.GetComponent<HouseLighting>();
            foreach (var (period, name) in new[] { (1, "aksam"), (2, "gece") })
            {
                lighting.SelectPeriod(period);
                yield return new WaitForSeconds(.7f);
                Frame();
                yield return Capture("misket_" + name);
            }
            lighting.SelectPeriod(0);
            yield return new WaitForSeconds(.7f);
        }

        [UnityTest]
        public IEnumerator PlayWithEveryToy() => Shots(PlayToys);

        private IEnumerator PlayToys()
        {
            var agent = house.cat.GetComponent<UnityEngine.AI.NavMeshAgent>();
            var start = house.cat.transform.position;
            var facing = house.cat.transform.rotation;
            foreach (var toy in new[] { "yarn", "ball", "mouse", "feather", "laser" })
            {
                yield return Set(new Dictionary<string, object> { ["pet/toy"] = toy });
                agent.Warp(start);
                house.cat.transform.rotation = facing;
                Frame();
                hud.Behaviour.Care("play");
                yield return new WaitForSeconds(1.55f);
                var focus = hud.Appearance.FocusBounds.center;
                var middle = hud.Behaviour.ToyPosition is Vector3 at ? (focus + at) * .5f : focus;
                house.cameraRig.SnapTo(facing.eulerAngles.y + 18, 30, 3.1f, middle);
                yield return Capture("oyun_" + toy);
                yield return new WaitUntil(() => !hud.Behaviour.Busy);
            }
        }

        [UnityTest]
        public IEnumerator CareMenuOpen() => Shots(Menu);

        private IEnumerator Menu()
        {
            Frame();
            yield return new WaitForSeconds(1);
            Frame();
            hud.ShowCareMenu(true);
            yield return new WaitForSeconds(.4f);
            yield return Capture("bakim_menusu");
            hud.ShowCareMenu(false);
        }
    }
}
