using System.Collections;
using System.IO;
using System.Linq;
using BizimKedimiz.Editing;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;
using UnityEngine.UIElements;
using TouchPhase = UnityEngine.InputSystem.TouchPhase;

namespace BizimKedimiz.Tests
{
    public sealed class EditingPlayTests
    {
        private string path;
        private LocalLayoutStore store;
        private HouseView house;
        private EditingRig rig;
        private Touchscreen touch;
        private PanelSettings panel;
        private PanelScaleMode savedScaleMode;
        private float savedScale;
        private InputSettings.BackgroundBehavior background;
#if UNITY_EDITOR
        private InputSettings.EditorInputBehaviorInPlayMode editorInput;
#endif

        private IEnumerator Open(string roomId = "home", bool keepStock = false)
        {
            path = Path.Combine(Path.GetTempPath(), "bk-play-" + System.Guid.NewGuid().ToString("N") + ".json");
            store = new LocalLayoutStore(path);
            LayoutStoreLocator.Override = store;
            yield return SceneManager.LoadSceneAsync("Room");
            yield return null;
            house = Object.FindFirstObjectByType<HouseView>();
            house.cat.roam = false;
            // Test penceresi yatay ve küçük (640x480): arayüzü küçülterek telefondaki yerleşime yaklaştır.
            panel = house.GetComponent<UIDocument>().panelSettings;
            (savedScaleMode, savedScale) = (panel.scaleMode, panel.scale);
            panel.scaleMode = PanelScaleMode.ConstantPixelSize;
            panel.scale = .55f;
            house.Select(house.rooms.First(r => r.id == roomId), true);
            yield return null;
            rig = EditingRig.Current;
            Assert.That(rig, Is.Not.Null, "düzenleyici kendiliğinden eklenmeli");
            if (!keepStock)
                foreach (var item in store.Current.ToArray())
                    store.Remove(item.id);
            for (var i = 0; i < 30 && !rig.Hud.Ready; i++)
                yield return null;
            Assert.That(rig.Hud.Ready, "düzenleme arayüzü kurulmalı");

            background = InputSystem.settings.backgroundBehavior;
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
#if UNITY_EDITOR
            editorInput = InputSystem.settings.editorInputBehaviorInPlayMode;
            InputSystem.settings.editorInputBehaviorInPlayMode =
                InputSettings.EditorInputBehaviorInPlayMode.AllDeviceInputAlwaysGoesToGameView;
#endif
            touch = InputSystem.AddDevice<Touchscreen>();
        }

        [UnityTearDown]
        public IEnumerator Close()
        {
            LayoutStoreLocator.ResetForTests();
            if (panel != null)
            {
                panel.scaleMode = savedScaleMode;
                panel.scale = savedScale;
            }
            if (touch != null)
                InputSystem.RemoveDevice(touch);
            touch = null;
            if (path != null)
                File.Delete(path);
            path = null;
            if (InputSystem.settings != null)
            {
                InputSystem.settings.backgroundBehavior = background;
#if UNITY_EDITOR
                InputSystem.settings.editorInputBehaviorInPlayMode = editorInput;
#endif
            }
            yield return null;
            yield break;
        }

        private static void Push(Touchscreen device, int id, TouchPhase phase, Vector2 position) =>
            InputSystem.QueueStateEvent(device, new TouchState { touchId = id, phase = phase, position = position });

        private static void Click(Button button)
        {
            using var submit = NavigationSubmitEvent.GetPooled();
            submit.target = button;
            button.SendEvent(submit);
        }

        private IEnumerator Tap(Vector2 position, int id = 1)
        {
            Push(touch, id, TouchPhase.Began, position);
            yield return null;
            Push(touch, id, TouchPhase.Ended, position);
            yield return null;
            yield return null;
        }

        private IEnumerator Drag(Vector2 from, Vector2 to, int id = 2)
        {
            Push(touch, id, TouchPhase.Began, from);
            yield return null;
            for (var i = 1; i <= 6; i++)
            {
                Push(touch, id, TouchPhase.Moved, Vector2.Lerp(from, to, i / 6f));
                yield return null;
            }
            Push(touch, id, TouchPhase.Ended, to);
            yield return null;
            yield return null;
        }

        // Test penceresi yatay (640x480) olabildiği için arayüzün ve eşyaların altında kalmayan bir nokta ara.
        private Vector2 FreePoint()
        {
            for (var y = .95f; y > .3f; y -= .05f)
                for (var x = .15f; x < .9f; x += .05f)
                {
                    var p = new Vector2(Screen.width * x, Screen.height * y);
                    if (!rig.Hud.Blocks(p) && !house.IsNavigation(p) &&
                        rig.Presenter.Pick(Camera.main.ScreenPointToRay(p)) == null)
                        return p;
                }
            Assert.Fail("Boş ekran noktası bulunamadı");
            return default;
        }

        private static PlacedItem Find(EditModeController c, string product) => c.Session.Items.FirstOrDefault(i => i.product == product);

        [UnityTest]
        public IEnumerator WashingMachineModelFollowsThePlacedItem()
        {
            yield return Open("laundry");
            store.Upsert(new PlacedItem { id = "washer", product = "washer", room = "laundry", x = 13, z = 17 });
            var washer = rig.Presenter.Visual("washer");
            Assert.That(washer.Renderers.All(renderer => renderer.transform.IsChildOf(washer.transform)), Is.True);
            Assert.That(washer.transform.position.x, Is.EqualTo(13).Within(.01f));
            store.Remove("washer");
            Assert.That(washer.Renderers.All(renderer => !renderer.gameObject.activeInHierarchy), Is.True);
        }

        [UnityTest]
        public IEnumerator StockSofaCanBeSelectedMovedRemovedAndRestored()
        {
            yield return Open(keepStock: true);
            var controller = rig.Controller;
            const string id = "stock_home_sofa";
            var original = store.Current.Single(item => item.id == id);
            var visual = rig.Presenter.Visual(id);
            Assert.That(visual.Renderers.All(renderer => !renderer.gameObject.isStatic), Is.True);
            Assert.That(visual.Renderers.All(renderer =>
                renderer.lightProbeUsage == UnityEngine.Rendering.LightProbeUsage.BlendProbes), Is.True);
            controller.Enter();
            yield return null;
            Click(rig.Hud.Find("catalogHeader"));
            yield return null;
            var screen = controller.ScreenPositionOf(id);
            yield return Tap(screen);
            Assert.That(controller.SelectedId, Is.EqualTo(id));

            var start = new Vector2(original.x, original.z);
            var moved = false;
            var camera = Camera.main;
            var ray = camera.ScreenPointToRay(controller.ScreenPositionOf(id));
            Assert.That(new Plane(Vector3.up, Vector3.zero).Raycast(ray, out var depth), Is.True);
            var initialTouch = ray.GetPoint(depth);
            for (var x = house.ActiveRoom.planBounds.xMin + .05f; !moved && x < house.ActiveRoom.planBounds.xMax; x += .1f)
            for (var z = house.ActiveRoom.planBounds.yMin + .05f; !moved && z < house.ActiveRoom.planBounds.yMax; z += .1f)
            {
                var target = new Vector2(x, z);
                if (Vector2.Distance(start, target) < .25f ||
                    controller.Session.Candidate(id, target, 0, out _) != PlacementIssue.None)
                    continue;
                var world = camera.WorldToScreenPoint(initialTouch + new Vector3(x - start.x, 0, z - start.y));
                if (rig.Hud.Blocks(world) || house.IsNavigation(world)) continue;
                yield return Drag(controller.ScreenPositionOf(id), world);
                var item = controller.Session.Get(id);
                moved = Vector2.Distance(start, new Vector2(item.x, item.z)) >= .25f;
            }
            Assert.That(moved, Is.True, "Stok kanepe sürüklenemedi");
            controller.RemoveSelected();
            Assert.That(rig.Presenter.Visual(id), Is.Null);
            controller.Undo();
            Assert.That(rig.Presenter.Visual(id), Is.Not.Null);
            controller.Exit(true);
            Assert.That(new LocalLayoutStore(path).Current.Single(item => item.id == id).x,
                Is.EqualTo(store.Current.Single(item => item.id == id).x));
        }

        [UnityTest]
        public IEnumerator VillaFixturesCanBePickedMovedAndUndone()
        {
            yield return Open("feed", keepStock: true);
            var controller = rig.Controller;
            var defaults = StockCatalog.Defaults();
            var ids = new[]
            {
                "stock_feed_fridge", defaults.First(i => i.product.EndsWith("_bathtub_freestanding")).id,
                "stock_garden_tree_back", defaults.First(i => i.product.StartsWith("stock_home_curtain_")).id
            };
            // Keep the test focused on input and placement for each fixture.
            foreach (var item in store.Current.ToArray())
                if (!ids.Contains(item.id) && item.id != "stock_laundry_pantry_shelf")
                    store.Remove(item.id);

            foreach (var id in ids)
            {
                var original = store.Current.Single(item => item.id == id);
                var room = house.rooms.Single(r => r.id == original.room);
                house.Select(room, true);
                controller.Enter();
                yield return null;
                Click(rig.Hud.Find("catalogHeader"));
                yield return null;
                var visual = rig.Presenter.Visual(id);
                var camera = Camera.main;
                var center = visual.transform.TransformPoint(visual.LocalBounds.center);
                house.cameraRig.SnapTo(210, 58, 10, center - Vector3.up * .45f);
                yield return null;
                var from = controller.ScreenPositionOf(id);
                yield return Tap(from);
                Assert.That(controller.SelectedId, Is.EqualTo(id));

                var y = visual.Def.IsWall ? center.y : room.transform.position.y;
                var plane = new Plane(Vector3.up, Vector3.up * y);
                var ray = camera.ScreenPointToRay(from);
                Assert.That(plane.Raycast(ray, out var enter), Is.True);
                var anchor = ray.GetPoint(enter);
                var start = new Vector2(original.x, original.z);
                Vector2 movedPointer = default;
                var moved = false;
                for (var x = start.x - 2f; !moved && x <= start.x + 2f; x += .2f)
                for (var z = start.y - 2f; !moved && z <= start.y + 2f; z += .2f)
                {
                    if (controller.Session.Candidate(id, new Vector2(x, z), room.level, out var candidate) != PlacementIssue.None ||
                        Vector2.Distance(start, new Vector2(candidate.x, candidate.z)) < .28f)
                        continue;
                    var to = camera.WorldToScreenPoint(anchor + new Vector3(x - start.x, 0, z - start.y));
                    if (to.z <= 0 || house.IsNavigation(to) || rig.Hud.Blocks(to)) continue;
                    yield return Drag(from, to);
                    var item = controller.Session.Get(id);
                    moved = Vector2.Distance(start, new Vector2(item.x, item.z)) >= .28f;
                    if (moved) movedPointer = new Vector2(x, z);
                }
                Assert.That(moved, Is.True, id);
                controller.Undo();
                var restored = controller.Session.Get(id);
                Assert.That(new Vector2(restored.x, restored.z), Is.EqualTo(start), id);

                if (id != "stock_feed_fridge")
                {
                    controller.Exit(false);
                    continue;
                }
                Assert.That(controller.Session.Move(id, movedPointer, room.level), Is.EqualTo(PlacementIssue.None));
                controller.Exit(true);
                yield return null;
                var pantry = BizimKedimiz.Pantry.PantryDirector.Current;
                Click(pantry.Hud.Pill("fridge"));
                yield return null;
                Assert.That(pantry.Open, Is.SameAs(pantry.Fridge));
                Assert.That(pantry.Hud.SheetOpen, Is.True);
                pantry.CloseCabinet();
            }
        }

        [UnityTest]
        public IEnumerator CatalogAddsSelectsRotatesColorsRemovesAndSaves()
        {
            yield return Open();
            var controller = rig.Controller;
            Click(rig.Hud.Find("editToggle"));
            yield return null;
            Assert.That(controller.Active, Is.True);
            Assert.That(rig.Hud.VisibleCardIds(), Does.Contain("sofa"));

            Click(rig.Hud.Find("item-sofa"));
            yield return null;
            var sofa = Find(controller, "sofa");
            Assert.That(sofa, Is.Not.Null, "katalogdan dokununca eşya eklenmeli");
            Assert.That(sofa.room, Is.EqualTo("home"));
            Assert.That(controller.SelectedId, Is.EqualTo(sofa.id));
            Assert.That(controller.Session.Check(sofa), Is.EqualTo(PlacementIssue.None));
            Assert.That(rig.Presenter.Visual(sofa.id), Is.Not.Null);

            Assert.That(controller.Session.Move(sofa.id, house.ActiveRoom.planBounds.center, 0), Is.EqualTo(PlacementIssue.None));
            var before = Find(controller, "sofa").rotY;
            Click(rig.Hud.Find("rotateButton"));
            yield return null;
            Assert.That(Mathf.DeltaAngle(before, Find(controller, "sofa").rotY), Is.EqualTo(45f).Within(.01f));

            Click(rig.Hud.Find("swatch#ed9ba4"));
            yield return null;
            Assert.That(Find(controller, "sofa").color, Is.EqualTo("#ed9ba4"));

            Click(rig.Hud.Find("undoButton"));
            yield return null;
            Assert.That(Find(controller, "sofa").color, Is.Null);

            Click(rig.Hud.Find("removeButton"));
            yield return null;
            Assert.That(Find(controller, "sofa"), Is.Null);
            Assert.That(rig.Presenter.Visuals.Count(v => v.gameObject.activeSelf), Is.EqualTo(0));

            Click(rig.Hud.Find("undoButton"));
            yield return null;
            Assert.That(Find(controller, "sofa"), Is.Not.Null);
            Click(rig.Hud.Find("doneButton"));
            yield return null;
            Assert.That(controller.Active, Is.False);
            Assert.That(store.Current.Count, Is.EqualTo(1));
            Assert.That(new LocalLayoutStore(path).Current.Single().product, Is.EqualTo("sofa"));
        }

        [UnityTest]
        public IEnumerator TouchSelectsDragsAndKeepsItemsApart()
        {
            yield return Open();
            var controller = rig.Controller;
            controller.Enter();
            yield return null;
            Click(rig.Hud.Find("catalogHeader"));
            yield return null;
            controller.AddItem(ItemCatalog.Get("nightstand"));
            yield return null;
            var stand = Find(controller, "nightstand");
            controller.Select(null);
            yield return null;
            Assert.That(controller.SelectedId, Is.Null);

            // Dokunma seçer.
            yield return Tap(controller.ScreenPositionOf(stand.id));
            Assert.That(controller.SelectedId, Is.EqualTo(stand.id));

            // Sürükleme taşır ve ızgaraya oturtur (duvara çarpmayan bir yön bulunana kadar dene).
            var start = new Vector2(stand.x, stand.z);
            PlacedItem moved = null;
            foreach (var direction in new[] { new Vector2(60, 0), new Vector2(-60, 0), new Vector2(0, 60), new Vector2(0, -60) })
            {
                var from = controller.ScreenPositionOf(stand.id);
                yield return Drag(from, from + direction);
                moved = Find(controller, "nightstand");
                if (Vector2.Distance(start, new Vector2(moved.x, moved.z)) > .2f)
                    break;
            }
            Assert.That(Vector2.Distance(start, new Vector2(moved.x, moved.z)), Is.GreaterThan(.2f), "eşya sürüklenmedi");
            Assert.That(moved.x * 10, Is.EqualTo(Mathf.Round(moved.x * 10)).Within(.01f));
            Assert.That(moved.z * 10, Is.EqualTo(Mathf.Round(moved.z * 10)).Within(.01f));
            Assert.That(controller.Session.Check(moved), Is.EqualTo(PlacementIssue.None));
            Assert.That(controller.Session.UndoDepth, Is.GreaterThan(0));

            // Yemek masasının üstüne bırakılan komodin çakışmadan önceki geçerli yerde kalır.
            controller.AddItem(ItemCatalog.Get("dining"));
            yield return null;
            var table = Find(controller, "dining");
            var standPos = controller.ScreenPositionOf(moved.id);
            yield return Drag(standPos, controller.ScreenPositionOf(table.id));
            var after = Find(controller, "nightstand");
            Assert.That(controller.Session.Check(after), Is.EqualTo(PlacementIssue.None), "çakışan yer kaydedilmemeli");
            Assert.That(controller.Session.Check(Find(controller, "dining")), Is.EqualTo(PlacementIssue.None));
            controller.Exit(false);
        }

        [UnityTest]
        public IEnumerator CameraOrbitsWhenTheFingerMissesEveryItem()
        {
            yield return Open();
            var controller = rig.Controller;
            controller.Enter();
            yield return null;
            var camera = Camera.main;
            var start = camera.transform.rotation;
            Click(rig.Hud.Find("catalogHeader"));
            yield return null;
            var center = FreePoint();
            yield return Drag(center, center + new Vector2(60, 35));
            Assert.That(Quaternion.Angle(camera.transform.rotation, start), Is.GreaterThan(1f));
            controller.Exit(false);
        }

        [UnityTest]
        public IEnumerator PlacedItemsAppearInTheSceneAndCarveTheNavMesh()
        {
            yield return Open();
            store.Upsert(new PlacedItem { id = "t1", product = "scratchingPost", room = "home", x = 8.5f, z = 10.5f });
            store.Upsert(new PlacedItem { id = "b1", product = "food", room = "feed", x = 13.2f, z = 10.4f });
            yield return null;
            var post = rig.Presenter.Visual("t1");
            Assert.That(post, Is.Not.Null);
            Assert.That(post.transform.position.x, Is.EqualTo(8.5f).Within(.01f));
            Assert.That(post.GetComponent<UnityEngine.AI.NavMeshObstacle>().carving, Is.True);
            Assert.That(house.cat.interestPoints.Count, Is.EqualTo(2));
            store.Remove("t1");
            yield return null;
            Assert.That(rig.Presenter.Visual("t1"), Is.Null);
            Assert.That(house.cat.interestPoints.Count, Is.EqualTo(1));
        }
    }
}
