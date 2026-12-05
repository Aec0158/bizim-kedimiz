using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using BizimKedimiz.Cats;
using BizimKedimiz.Data;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;
using UnityEngine.UIElements;

namespace BizimKedimiz.Tests
{
    public sealed class CatPlayTests
    {
        private CatHud hud;
        private HouseView house;
        private LocalPantryDatabase database;

        private IEnumerator Load()
        {
            PantryAccess.ResetLocal();
            yield return SceneManager.LoadSceneAsync("Room");
            house = Object.FindFirstObjectByType<HouseView>();
            house.cat.roam = false;
            hud = CatHud.Current;
            yield return new WaitUntil(() => hud.Ready);
            database = PantryAccess.LocalDatabase;
            var update = database.Update("rooms/yerel", new Dictionary<string, object>
            {
                ["pet/careCount"] = 20, ["pet/character"] = "misket", ["pet/coat"] = "peach",
                ["pet/accessory"] = "none", ["pet/toy"] = "yarn",
                ["elmas/collections/premium_special_collection"] = true,
                ["elmas/collections/premium_ottoman_collection"] = true
            });
            yield return new WaitUntil(() => update.IsCompleted);
        }

        [UnityTest]
        public IEnumerator WardrobeChangesShaderAndMountsAndRevertsOnClose()
        {
            yield return Load();
            var skin = house.cat.GetComponentInChildren<SkinnedMeshRenderer>();
            var orange = skin.sharedMaterial.mainTexture;
            hud.OpenWardrobe();
            hud.TryOn("cat_van");
            Assert.That(skin.sharedMaterial.shader.name, Is.EqualTo("BizimKedimiz/CharacterCoat"));
            Assert.That(skin.sharedMaterial.GetVector("_Mix").y, Is.EqualTo(1));
            hud.SelectTab("coat");
            hud.TryOn("silver");
            Assert.That(skin.sharedMaterial.mainTexture, Is.Not.SameAs(orange));
            hud.SelectTab("accessory");
            hud.TryOn("crown");
            Assert.That(hud.Appearance.Head.Find("crown"), Is.Not.Null);
            hud.TryOn("none");
            yield return null;
            Assert.That(hud.Appearance.Head.Find("crown"), Is.Null);
            hud.CloseWardrobe();
            Assert.That(hud.Appearance.Character, Is.EqualTo("misket"));
            Assert.That(skin.sharedMaterial.mainTexture, Is.SameAs(orange));
        }

        [UnityTest]
        public IEnumerator PlayPetAndSleepUseActionStatesAndWriteCare()
        {
            yield return Load();
            var brain = hud.Behaviour;
            Assert.That(brain.HasActionState("sig_royal_greet_discover"), Is.True);
            Assert.That(brain.HasActionState("jump"), Is.True);
            Assert.That(brain.HasActionState("pet"), Is.True);
            Assert.That(brain.HasActionState("sleep"), Is.True);
            var recorded = new List<string>();
            brain.CareFinished += (action, written) => { if (written) recorded.Add(action); };
            brain.Care("play");
            Assert.That(brain.HasToy, Is.True);
            yield return new WaitUntil(() => !brain.Busy);
            Assert.That(brain.HasToy, Is.False);
            brain.Care("pet");
            Assert.That(brain.ParticleCount, Is.GreaterThan(0));
            yield return new WaitUntil(() => !brain.Busy);
            brain.Care("sleep");
            yield return new WaitUntil(() => recorded.Count == 3);
            yield return new WaitForSeconds(.25f);
            var animator = house.cat.GetComponent<Animator>();
            var state = animator.GetCurrentAnimatorStateInfo(animator.GetLayerIndex("Cat Actions"));
            Assert.That(state.IsName("Cat Actions.sleep"), Is.True);
            CollectionAssert.AreEqual(new[] { "play", "pet", "sleep" }, recorded);
            var careLog = database.Read("rooms/yerel/careLog");
            yield return new WaitUntil(() => careLog.IsCompleted);
            Assert.That((string)careLog.Result["21"]["action"], Is.EqualTo("play"));
        }

        [UnityTest]
        public IEnumerator AllTwentyCharactersEightCoatsAndSixAccessoriesAreBuiltFromAssets()
        {
            yield return Load();
            var appearance = hud.Appearance;
            var skin = house.cat.GetComponentInChildren<SkinnedMeshRenderer>();
            var mounts = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(
                Resources.Load<TextAsset>("Cats/Pieces/Mounts").text);
            Transform Find(string id) => appearance.GetComponentsInChildren<Transform>(true).FirstOrDefault(t => t.name == id);
            Assert.That(CatCatalog.Characters.Count, Is.EqualTo(20));
            foreach (var option in CatCatalog.Characters)
            {
                appearance.Apply(option.Id, "peach", "none");
                Assert.That(skin.sharedMaterial.shader.name, Is.EqualTo(option.Id == "misket" ? "Universal Render Pipeline/Lit" : "BizimKedimiz/CharacterCoat"), option.Id);
                if (!CatCatalog.Looks.TryGetValue(option.Id, out var look)) continue;
                foreach (var piece in look.Costume)
                {
                    Assert.That(mounts.ContainsKey(piece), Is.True, $"{option.Id}: {piece} bağlama tablosunda yok");
                    if (mounts[piece] == "") continue;
                    Assert.That(Resources.Load<GameObject>("Cats/Pieces/" + piece), Is.Not.Null, $"{option.Id}: {piece} modeli yok");
                    Assert.That(Find(piece), Is.Not.Null, $"{option.Id}: {piece} takılmadı");
                }
            }
            var textures = new HashSet<Texture>();
            var coatAssets = new Dictionary<string, string>
            {
                ["peach"] = "misket", ["silver"] = "beyaz", ["cocoa"] = "kiremit", ["kara"] = "kara",
                ["sari"] = "sari", ["lavender"] = "lavender", ["galaxy"] = "galaxy", ["golden"] = "golden"
            };
            Assert.That(CatCatalog.Coats.Count, Is.EqualTo(8));
            foreach (var coat in CatCatalog.Coats)
            {
                appearance.Apply("misket", coat.Id, "none");
                Assert.That(skin.sharedMaterial.mainTexture.name, Is.EqualTo(coatAssets[coat.Id] + "_animal_cat_albedo"), coat.Id);
                textures.Add(skin.sharedMaterial.mainTexture);
            }
            Assert.That(textures.Count, Is.EqualTo(8));
            appearance.Apply("misket", "peach", "none");
            yield return null;
            var size = appearance.FocusBounds.size.magnitude;
            foreach (var accessory in CatCatalog.Accessories.Where(item => item.Id != "none"))
            {
                appearance.Apply("misket", "peach", accessory.Id);
                yield return null;
                var mounted = Find(accessory.Id);
                Assert.That(mounted, Is.Not.Null, accessory.Id + " takılmadı");
                Assert.That(mounted.IsChildOf(appearance.Head), Is.True, accessory.Id + " kafa kemiğine bağlı olmalı");
                var bounds = mounted.GetComponentsInChildren<Renderer>().Select(item => item.bounds).Aggregate((a, b) => { a.Encapsulate(b); return a; });
                Assert.That(Vector3.Distance(bounds.center, appearance.Head.position), Is.LessThan(size * .55f), accessory.Id + " kafadan çok uzakta");
            }
            appearance.Apply("misket", "peach", "none");
            yield return null;
            Assert.That(Find("crown"), Is.Null);
        }

        [UnityTest]
        public IEnumerator EveryToyIsPlayedAndWritesCare()
        {
            yield return Load();
            var brain = hud.Behaviour;
            Time.timeScale = 6;
            try
            {
                foreach (var toy in CatCatalog.Toys.Select(item => item.Id))
                {
                    yield return Set(new Dictionary<string, object> { ["pet/toy"] = toy });
                    Assert.That(hud.Behaviour, Is.Not.Null);
                    brain.Care("play");
                    yield return new WaitUntil(() => brain.HasToy);
                    Assert.That(brain.ToyId, Is.EqualTo(toy));
                    Assert.That(GameObject.Find("Oyuncak · " + toy), Is.Not.Null);
                    var seen = new HashSet<Vector3>();
                    var particles = 0;
                    while (brain.Busy)
                    {
                        if (brain.ToyPosition is Vector3 at) seen.Add(at);
                        particles = Mathf.Max(particles, brain.ParticleCount);
                        yield return null;
                    }
                    Assert.That(seen.Count, Is.GreaterThan(10), toy + " hareket etmeli");
                    Assert.That(particles, Is.GreaterThan(0), toy + " yıldız efekti vermeli");
                    Assert.That(brain.HasToy, Is.False);
                }
            }
            finally { Time.timeScale = 1; }
            var careLog = database.Read("rooms/yerel/careLog");
            yield return new WaitUntil(() => careLog.IsCompleted);
            Assert.That(((Newtonsoft.Json.Linq.JObject)careLog.Result).PropertyValues().Count(item => (string)item["action"] == "play"), Is.GreaterThanOrEqualTo(1));
        }

        [UnityTest]
        public IEnumerator TappingMisketOpensSevBesleOynaUyutMenu()
        {
            yield return Load();
            var camera = Camera.main;
            var target = hud.Appearance.FocusBounds.center;
            var ray = new Ray(camera.transform.position, target - camera.transform.position);
            Assert.That(house.HandleTap(ray), Is.True);
            yield return null;
            Assert.That(hud.CareMenuOpen, Is.True);
            var labels = Object.FindFirstObjectByType<UIDocument>() == null ? null : new[] { "catPet", "catFeed", "catPlay", "catSleep" };
            foreach (var name in labels)
            {
                var button = hud.GetComponent<UIDocument>().rootVisualElement.Q<Button>(name);
                Assert.That(button, Is.Not.Null, name);
                CollectionAssert.Contains(new[] { "Sev", "Besle", "Oyna", "Uyut" }, button.text);
            }
        }

        [UnityTest]
        public IEnumerator MisketKeepsItsPaletteInShadeAtEveryPeriod()
        {
            yield return Load();
            var lighting = Camera.main.GetComponent<HouseLighting>();
            var directions = new[] { Vector3.up, Vector3.down, Vector3.left, Vector3.forward, Vector3.back };
            for (var period = 0; period < 3; period++)
            {
                lighting.SelectPeriod(period);
                yield return new WaitForSeconds(.7f);
                yield return null;
                var probe = hud.Appearance.FillProbe();
                var results = new Color[directions.Length];
                probe.Evaluate(directions, results);
                foreach (var colour in results)
                    Assert.That(colour.r * .3f + colour.g * .59f + colour.b * .11f, Is.GreaterThan(.1f),
                        $"period {period}: gölgede ambient çok koyu {colour}");
            }
        }

        private IEnumerator Set(Dictionary<string, object> values)
        {
            var update = database.Update("rooms/yerel", values);
            yield return new WaitUntil(() => update.IsCompleted);
        }

        [UnityTest]
        public IEnumerator PortraitScreenshots()
        {
            var dir = System.Environment.GetEnvironmentVariable("CAT_SHOTS_DIR");
            if (string.IsNullOrEmpty(dir)) Assert.Ignore("CAT_SHOTS_DIR verilmedi.");
            yield return Load();
            Directory.CreateDirectory(dir);
            var camera = Camera.main;
            var panel = house.GetComponent<UIDocument>().panelSettings;
            var target = new RenderTexture(1080, 2400, 24);
            var previousPanel = panel.targetTexture;
            var previousTarget = camera.targetTexture;
            panel.targetTexture = target;
            camera.targetTexture = target;
            camera.enabled = false;
            camera.aspect = 1080f / 2400;
            try
            {
                var locks = database.Update("rooms/yerel", new Dictionary<string, object>
                {
                    ["elmas/collections/premium_special_collection"] = null,
                    ["elmas/collections/premium_ottoman_collection"] = null
                });
                yield return new WaitUntil(() => locks.IsCompleted);
                hud.OpenWardrobe();
                yield return new WaitForSeconds(1.2f);
                yield return Capture(camera, target, dir, "gardirobu");
                foreach (var (id, name) in new[]
                {
                    ("cat_van", "van"), ("cat_sakura", "sakura"), ("cat_ottoman_sultan", "padisah")
                })
                {
                    hud.TryOn(id);
                    yield return Capture(camera, target, dir, name);
                }

                var equipped = database.Update("rooms/yerel/pet", new Dictionary<string, object> { ["accessory"] = "bow" });
                yield return new WaitUntil(() => equipped.IsCompleted);
                hud.SelectTab("accessory");
                hud.TryOn("crown");
                yield return Capture(camera, target, dir, "tac_ve_fiyonk");
                hud.CloseWardrobe();

                var cat = house.cat.transform;
                void Frame()
                {
                    var focus = hud.Appearance.FocusBounds;
                    house.cameraRig.SnapTo(cat.eulerAngles.y + 18, 27, 2.35f, focus.center);
                }
                Frame();
                hud.Behaviour.Care("play");
                yield return new WaitForSeconds(1.34f);
                Frame();
                yield return Capture(camera, target, dir, "oyun");
                yield return new WaitUntil(() => !hud.Behaviour.Busy);
                Frame();
                hud.Behaviour.Care("pet");
                yield return new WaitForSeconds(.55f);
                yield return Capture(camera, target, dir, "sevgi");
                yield return new WaitUntil(() => !hud.Behaviour.Busy);
                hud.Behaviour.Care("sleep");
                Frame();
                yield return new WaitForSeconds(1.1f);
                yield return Capture(camera, target, dir, "uyku");

                var timer = Stopwatch.StartNew();
                const int frames = 12;
                for (var i = 0; i < frames; i++) camera.Render();
                timer.Stop();
                UnityEngine.Debug.Log($"Cat render sample, 1080x2400: {timer.Elapsed.TotalMilliseconds / frames:F2} ms CPU submission/frame (n={frames})");
                camera.enabled = true;
                yield return null;
                timer.Restart();
                for (var i = 0; i < frames; i++) yield return null;
                timer.Stop();
                UnityEngine.Debug.Log($"Cat frame sample, 1080x2400: {timer.Elapsed.TotalMilliseconds / frames:F2} ms/frame (n={frames})");
            }
            finally
            {
                panel.targetTexture = previousPanel;
                camera.targetTexture = previousTarget;
                camera.enabled = true;
                camera.ResetAspect();
                Object.Destroy(target);
            }
        }

        private static IEnumerator Capture(Camera camera, RenderTexture target, string dir, string name)
        {
            for (var i = 0; i < 5; i++) yield return null;
            camera.Render();
            foreach (var document in Object.FindObjectsByType<UIDocument>(FindObjectsSortMode.None))
                document.rootVisualElement.MarkDirtyRepaint();
            yield return null;
            yield return null;
            var previous = RenderTexture.active;
            RenderTexture.active = target;
            var image = new Texture2D(1080, 2400, TextureFormat.RGB24, false);
            image.ReadPixels(new Rect(0, 0, 1080, 2400), 0, 0);
            image.Apply();
            RenderTexture.active = previous;
            File.WriteAllBytes(Path.Combine(dir, "cat_" + name + ".png"), image.EncodeToPNG());
            Object.Destroy(image);
        }
    }
}
