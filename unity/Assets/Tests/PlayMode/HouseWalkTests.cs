using System.Collections;
using System.IO;
using System.Linq;
using BizimKedimiz.Editing;
using UnityEngine.UIElements;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace BizimKedimiz.Tests
{
    public sealed class HouseWalkTests
    {
        private string visibilityStorePath;

        [TearDown]
        public void RemoveVisibilityStore()
        {
            if (visibilityStorePath == null)
                return;
            LayoutStoreLocator.ResetForTests();
            File.Delete(visibilityStorePath);
            visibilityStorePath = null;
        }

        [UnityTest]
        public IEnumerator VillaVisibilityFollowsTheFloorAndKeepsTheSiteVisible()
        {
            visibilityStorePath = Path.Combine(Path.GetTempPath(), $"villa-visibility-{System.Guid.NewGuid():N}.json");
            LayoutStoreLocator.Override = new LocalLayoutStore(visibilityStorePath);
            yield return SceneManager.LoadSceneAsync("Room");
            var house = Object.FindFirstObjectByType<HouseView>();
            var presenter = Object.FindFirstObjectByType<LayoutPresenter>();
            var site = house.site.GetComponentsInChildren<Renderer>()
                .Concat(house.foliage.GetComponentsInChildren<Renderer>()).ToArray();
            var roof = house.roof.GetComponentsInChildren<Renderer>();
            Assert.That(site, Is.Not.Empty);
            Assert.That(roof.Any(renderer => renderer.name.StartsWith("Kanopi") || renderer.transform.parent.name.StartsWith("Kanopi")), Is.True);
            house.cat.roam = false;

            var stock = presenter.Visuals.ToArray();
            const string playRoom = "play";
            foreach (var id in new[] { "feed", "cinema", playRoom, "partnerA", "terrace" })
                Assert.That(stock.Any(visual => visual.Data.room == id), Is.True, id);

            var sections = house.upperWalls.Select(group => group.GetComponentsInChildren<CutawayWall>()).ToArray();
            Assert.That(sections.All(walls => walls.Any(wall => wall.exteriorFace)), Is.True);

            foreach (var (level, focus) in new[] {
                (0, "home"), (0, "feed"), (0, null), (1, "partnerA"), (1, null),
                (-1, "garden"), (-1, "terrace"), (-1, "frontyard"), (-1, null), (0, "home")
            })
            {
                if (focus == null)
                    house.SelectLevel(level, true);
                else
                    house.Select(house.rooms.Single(room => room.id == focus), true);
                yield return null;

                Assert.That(house.ActiveLevel, Is.EqualTo(level), focus);
                Assert.That(site.All(renderer => renderer.enabled && !renderer.forceRenderingOff), Is.True, focus);
                Assert.That(roof.All(renderer => renderer.forceRenderingOff == (level >= 0)), Is.True, focus);
                for (var i = 0; i < sections.Length; i++)
                foreach (var wall in sections[i])
                {
                    if (i == level && focus != null) continue;
                    var isShell = level < 0 || i < level;
                    var full = isShell && wall.exteriorFace;
                    Assert.That(wall.upper.GetComponentsInChildren<Renderer>()
                        .All(renderer => renderer.forceRenderingOff == !full), Is.True, wall.name);
                    Assert.That(wall.cap.GetComponentsInChildren<Renderer>()
                        .All(renderer => renderer.forceRenderingOff == (i != level)), Is.True, wall.name);
                }

                foreach (var room in house.rooms)
                {
                    var visible = room.level == level || room.outdoor && room.level == 0;
                    foreach (var renderer in room.GetComponentsInChildren<Renderer>())
                        Assert.That(renderer.forceRenderingOff, Is.EqualTo(!visible), room.id);
                    foreach (var visual in stock.Where(visual => visual.Data.room == room.id))
                    {
                        // Raised fixtures follow their wall cut on a focused floor.
                        if (!visual.Def.IsWall || !visible || focus == null)
                        {
                            var fixtureVisible = visible && (!visual.Def.IsWall ||
                                visual.Def.mountY + visual.Def.h <= CutawayWall.SectionHeight);
                            Assert.That(visual.Visible, Is.EqualTo(fixtureVisible), visual.Data.id);
                        }
                        Assert.That(visual.Renderers.All(renderer => renderer.forceRenderingOff == !visual.Visible),
                            Is.True, visual.Data.id);
                    }
                }
                Assert.That(house.CatVisible, Is.EqualTo(level != 1));
                var catStatus = house.GetComponent<UIDocument>().rootVisualElement.Q<Label>("cat-level");
                Assert.That(catStatus.text, Is.EqualTo(level == 1 ? "Misket zemin katta" : ""));
            }
        }

        [UnityTest]
        public IEnumerator WindowCurtainAndDoorFollowTheSupportingWallDuringAnOrbit()
        {
            visibilityStorePath = Path.Combine(Path.GetTempPath(), $"villa-fixtures-{System.Guid.NewGuid():N}.json");
            LayoutStoreLocator.Override = new LocalLayoutStore(visibilityStorePath);
            yield return SceneManager.LoadSceneAsync("Room");
            var house = Object.FindFirstObjectByType<HouseView>();
            var presenter = EditingRig.Current.Presenter;
            var home = house.rooms.Single(room => room.id == "home");
            var fixtures = house.upperWalls[0].GetComponentsInChildren<CutawayWall>();
            var window = fixtures.Single(part => part.name == "home / pencere 1").upper.GetComponentsInChildren<Renderer>();
            var door = fixtures.Single(part => part.name == "d_home_terrace").upper.GetComponentsInChildren<Renderer>();
            var curtain = presenter.Visual("stock_home_curtain_0");
            Assert.That(window, Is.Not.Empty);
            Assert.That(door, Is.Not.Empty);

            house.Select(home, true);
            foreach (var (yaw, visible) in new[] { (180f, false), (0f, true), (180f, false) })
            {
                house.cameraRig.SnapTo(yaw, 47, 12, home.transform.position);
                yield return null;
                yield return null;
                Assert.That(window.Concat(door).All(renderer => renderer.forceRenderingOff == !visible), Is.True);
                Assert.That(curtain.Visible, Is.EqualTo(visible));
            }
            house.SelectLevel(-1, true);
            yield return null;
            Assert.That(window.Concat(door).All(renderer => !renderer.forceRenderingOff), Is.True);
            Assert.That(curtain.Visible, Is.False);
        }

        [UnityTest]
        public IEnumerator MisketWalksFromSalonToPartnerAAndThenToTheGarden()
        {
            yield return SceneManager.LoadSceneAsync("Room");
            var house = Object.FindFirstObjectByType<HouseView>();
            var cat = house.cat;
            cat.roam = false;
            Assert.That(house.ActiveLevel, Is.EqualTo(0));
            Assert.That(house.ActiveRoom.id, Is.EqualTo("home"));
            Assert.That(Object.FindObjectsByType<CatWalker>(FindObjectsSortMode.None), Has.Length.EqualTo(1));

            house.SelectLevel(1, true);
            Assert.That(house.CatVisible, Is.False);
            var partner = house.rooms.Single(room => room.id == "partnerA");
            var upstairs = new Vector3(13.8f, 3, 12.8f);
            var upstairsTap = new Ray(upstairs + Vector3.up * 8, Vector3.down);
            Assert.That(house.TapGround(upstairsTap), Is.True);
            Assert.That(house.ActiveRoom, Is.EqualTo(partner));
            Assert.That(house.TapGround(upstairsTap), Is.True);

            try
            {
                Time.timeScale = 4;
                yield return Arrive(cat, upstairs, 40);
                Assert.That(partner.Contains(cat.transform.position), Is.True);
                Assert.That(house.CatVisible, Is.True);
                house.SelectLevel(-1, true);
                Assert.That(house.ActiveRoom, Is.Null);
                var garden = new Vector3(17.2f, 0, 5);
                Assert.That(house.TapGround(new Ray(garden + Vector3.up * 8, Vector3.down)), Is.True);
                yield return Arrive(cat, garden, 45);
                Assert.That(house.rooms.Single(room => room.id == "garden").Contains(cat.transform.position), Is.True);
                Debug.Log("Misket: Salon → Partner A Odası → Bahçe; iki hedefe de ulaştı.");
            }
            finally { Time.timeScale = 1; }
        }

        private static IEnumerator Arrive(CatWalker cat, Vector3 point, float seconds)
        {
            var timeout = Time.time + seconds;
            while (cat.Walking && Time.time < timeout)
                yield return null;
            Assert.That(cat.Walking, Is.False, $"Walk timed out at {cat.transform.position}");
            Assert.That(Vector3.Distance(cat.transform.position, point), Is.LessThan(.25f));
        }
    }
}
