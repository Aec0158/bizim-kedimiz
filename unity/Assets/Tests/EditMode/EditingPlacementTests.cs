using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using BizimKedimiz.Editing;
using NUnit.Framework;
using UnityEngine;

namespace BizimKedimiz.Tests
{
    public sealed class EditingPlacementTests
    {
        private static Vector2[] Rect(float x0, float z0, float x1, float z1) =>
            new Vector2[] { new(x0, z0), new(x1, z0), new(x1, z1), new(x0, z1) };

        private static LayoutEditSession NewSession(params PlacedItem[] items)
        {
            var rooms = new[]
            {
                new PlacementRoom { id = "home", level = 0, polygon = Rect(0, 0, 6, 4) },
                new PlacementRoom { id = "bath", level = 0, polygon = Rect(6.12f, 0, 8.5f, 2) },
                new PlacementRoom { id = "hall", level = 0, polygon = new Vector2[] { new(0, 5), new(8, 5), new(8, 6), new(3, 6), new(3, 9), new(0, 9) } },
                new PlacementRoom { id = "garden", level = 0, outdoor = true, polygon = Rect(10, 0, 20, 10) }
            };
            var door = new Opening { id = "d", level = 0, x = 6.06f, z = 1f, width = .9f, alongX = false };
            return new LayoutEditSession(items, rooms, new[] { door });
        }

        private static PlacedItem Item(string product, float x, float z, string room = "home", float rot = 0, string id = null) =>
            new() { id = id ?? product + x + z, product = product, room = room, x = x, z = z, rotY = rot };

        [Test]
        public void GridSnapsToTenCentimetres()
        {
            Assert.That(Placement.Snap(.34f), Is.EqualTo(.3f).Within(1e-4f));
            Assert.That(Placement.Snap(-1.26f), Is.EqualTo(-1.3f).Within(1e-4f));
            var s = NewSession(Item("nightstand", 3, 2, id: "n"));
            Assert.That(s.Move("n", new Vector2(1.234f, 1.067f), 0), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.Get("n").x, Is.EqualTo(1.2f).Within(1e-4f));
            Assert.That(s.Get("n").z, Is.EqualTo(1.1f).Within(1e-4f));
        }

        [Test]
        public void ItemMustStayInsideTheRoom()
        {
            var s = NewSession();
            Assert.That(s.Check(Item("sofa", 1.2f, 1)), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.Check(Item("sofa", .5f, 1)), Is.EqualTo(PlacementIssue.OutsideRoom));
            Assert.That(s.Check(Item("sofa", 5.5f, 3.8f)), Is.EqualTo(PlacementIssue.OutsideRoom));
            // L biçimli odada köşeyi kesen eşya dışarıda sayılır.
            Assert.That(s.Check(Item("sofa", 2.5f, 5.7f, "hall")), Is.EqualTo(PlacementIssue.OutsideRoom));
            Assert.That(s.Check(Item("sofa", 1.2f, 6.5f, "hall")), Is.EqualTo(PlacementIssue.None));
        }

        [Test]
        public void OverlapIsRejectedButTouchingIsAllowed()
        {
            var s = NewSession(Item("sofa", 1.2f, 1, id: "sofa"));
            Assert.That(s.Check(Item("table", 2.5f, 1, id: "t")), Is.EqualTo(PlacementIssue.Overlap));
            Assert.That(s.Check(Item("table", 2.7f, 1, id: "t")), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.Check(Item("table", 2.7f, 1, id: "sofa")), Is.EqualTo(PlacementIssue.None), "eşya kendisiyle çakışmaz");
        }

        [Test]
        public void RotatedFootprintsUseTheirTrueCorners()
        {
            var s = NewSession(Item("sofa", 1.2f, 1, id: "sofa"));
            // 90° dönmüş kanepe 0,95 m genişliğinde: yanındaki sehpa artık çakışmaz.
            var turned = Item("sofa", 1.2f, 1.5f, rot: 90, id: "sofa");
            s.Apply(turned);
            Assert.That(s.Check(Item("table", 2.4f, 1.5f, id: "t")), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.Check(Item("table", 1.9f, 1.5f, id: "t")), Is.EqualTo(PlacementIssue.Overlap));
            // Duvara yakın 45° dönüş odanın dışına taşar.
            var edge = NewSession(Item("sofa", 1.1f, .5f, id: "e"));
            Assert.That(edge.Rotate("e"), Is.EqualTo(PlacementIssue.OutsideRoom));
            Assert.That(edge.Get("e").rotY, Is.EqualTo(0));
        }

        [Test]
        public void FlatRugsDoNotBlockAndDoorwaysStayClear()
        {
            var s = NewSession(Item("rug", 3, 2, id: "rug"));
            Assert.That(s.Check(Item("chair", 3, 2, id: "c")), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.Check(Item("chair", 5.3f, 1, id: "c")), Is.EqualTo(PlacementIssue.BlocksDoor));
            Assert.That(s.Check(Item("chair", 5.3f, 3, id: "c")), Is.EqualTo(PlacementIssue.None));
        }

        [Test]
        public void WallItemsSnapToTheNearestWallAndSlideAlongIt()
        {
            var s = NewSession(Item("painting", 3, 2, id: "p"));
            Assert.That(s.Move("p", new Vector2(3.04f, 3.7f), 0), Is.EqualTo(PlacementIssue.None));
            var p = s.Get("p");
            Assert.That(p.wall, Is.EqualTo("home#2"));
            Assert.That(p.z, Is.EqualTo(4f - Placement.WallInset).Within(1e-3f));
            Assert.That(Mathf.Abs(Mathf.DeltaAngle(p.rotY, 180)), Is.LessThan(.01f), "duvar odanın içine bakar");
            Assert.That(p.x, Is.EqualTo(3.0f).Within(1e-3f));
            // Köşeye sürüklenince duvar uzunluğu içinde kalır.
            s.Move("p", new Vector2(-9, 3.9f), 0);
            Assert.That(s.Get("p").wall, Is.EqualTo("home#2").Or.EqualTo("home#3"));
            Assert.That(s.Check(s.Get("p")), Is.EqualTo(PlacementIssue.None));
            // Aynı duvarda dolu yere ikinci tablo konamaz, boş yere konur.
            s.Move("p", new Vector2(3, 3.9f), 0);
            Assert.That(s.TryAdd(ItemCatalog.Get("clock"), "home", new Vector2(3, 3.9f), out var clock), Is.EqualTo(PlacementIssue.None));
            Assert.That(clock.wall, Is.EqualTo("home#2"));
            Assert.That(clock.x, Is.Not.EqualTo(3f).Within(.05f), "saat boş yere kaydı");
        }

        [Test]
        public void WallItemsStayOutOfDoorsAndOutdoorRooms()
        {
            var s = NewSession();
            var wall = Item("painting", 6f, 1f, rot: -90);
            wall.wall = "home#1";
            Assert.That(s.Check(wall), Is.EqualTo(PlacementIssue.BlocksDoor));
            wall.z = 3f;
            Assert.That(s.Check(wall), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.TryAdd(ItemCatalog.Get("painting"), "garden", new Vector2(15, 5), out _), Is.EqualTo(PlacementIssue.WrongRoom));
        }

        [Test]
        public void RoomRulesAndLocksAreEnforced()
        {
            var s = NewSession();
            Assert.That(s.TryAdd(ItemCatalog.Get("bath"), "home", new Vector2(3, 2), out _), Is.EqualTo(PlacementIssue.WrongRoom));
            Assert.That(s.TryAdd(ItemCatalog.Get("sofa"), "garden", new Vector2(15, 5), out _), Is.EqualTo(PlacementIssue.WrongRoom));
            Assert.That(s.TryAdd(ItemCatalog.Get("plant"), "garden", new Vector2(15, 5), out _), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.TryAdd(ItemCatalog.Get("velvetSofa"), "home", new Vector2(3, 2), out _), Is.EqualTo(PlacementIssue.Locked));
            ItemCatalog.OwnedProducts = id => id == "velvetSofa";
            try
            {
                Assert.That(s.TryAdd(ItemCatalog.Get("velvetSofa"), "home", new Vector2(3, 2), out var sofa), Is.EqualTo(PlacementIssue.None));
                Assert.That(sofa.color, Is.EqualTo("#8f5f8a"));
            }
            finally { ItemCatalog.OwnedProducts = null; }
        }

        [Test]
        public void NewItemsFindTheNearestFreeSpotAndRoomsFillUp()
        {
            var s = NewSession();
            Assert.That(s.TryAdd(ItemCatalog.Get("sofa"), "home", new Vector2(3, 2), out var a), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.TryAdd(ItemCatalog.Get("sofa"), "home", new Vector2(3, 2), out var b), Is.EqualTo(PlacementIssue.None));
            Assert.That(a.id, Is.Not.EqualTo(b.id));
            Assert.That(s.Check(a), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.Check(b), Is.EqualTo(PlacementIssue.None));
            var hall = NewSession();
            var added = 0;
            for (var i = 0; i < Placement.MaxPerRoom + 4; i++)
                if (hall.TryAdd(ItemCatalog.Get("basket"), "home", new Vector2(3, 2), out _) == PlacementIssue.None)
                    added++;
            Assert.That(added, Is.EqualTo(Placement.MaxPerRoom));
            Assert.That(hall.TryAdd(ItemCatalog.Get("basket"), "home", new Vector2(3, 2), out _), Is.EqualTo(PlacementIssue.RoomFull));
        }

        [Test]
        public void DraggingIntoAnotherRoomMovesTheItemThere()
        {
            var s = NewSession(Item("nightstand", 3, 2, id: "n"));
            Assert.That(s.Move("n", new Vector2(7.3f, 1f), 0), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.Get("n").room, Is.EqualTo("bath"));
            Assert.That(s.Move("n", new Vector2(7.3f, 40f), 0), Is.Not.EqualTo(PlacementIssue.None));
            Assert.That(s.Get("n").room, Is.EqualTo("bath"), "geçersiz yer uygulanmaz");
        }

        [Test]
        public void UndoKeepsOnlyTheLastTenOperations()
        {
            var s = NewSession(Item("plant", 3, 2, id: "p"));
            for (var i = 0; i < 12; i++)
                Assert.That(s.Rotate("p"), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.UndoDepth, Is.EqualTo(LayoutEditSession.UndoLimit));
            Assert.That(s.Get("p").rotY, Is.EqualTo(180f).Within(.01f));
            for (var i = 0; i < 10; i++)
                Assert.That(s.Undo(), Is.True);
            Assert.That(s.Get("p").rotY, Is.EqualTo(90f).Within(.01f));
            Assert.That(s.Undo(), Is.False);
        }

        [Test]
        public void RemoveColorAndUndoRoundTrip()
        {
            var s = NewSession(Item("sofa", 1.2f, 1, id: "s"));
            Assert.That(s.SetColor("s", "#ed9ba4"), Is.True);
            Assert.That(s.Get("s").color, Is.EqualTo("#ed9ba4"));
            Assert.That(s.Remove("s"), Is.True);
            Assert.That(s.Items, Is.Empty);
            s.Undo();
            Assert.That(s.Get("s"), Is.Not.Null);
            s.Undo();
            Assert.That(s.Get("s").color, Is.Null);
        }

        [Test]
        public void CommitWritesOnlyTheDifferences()
        {
            var path = Path.Combine(Path.GetTempPath(), "bk-commit-" + System.Guid.NewGuid().ToString("N") + ".json");
            try
            {
                var store = new LocalLayoutStore(path);
                store.Upsert(Item("sofa", 1.2f, 1, id: "old"));
                store.Upsert(Item("plant", 4, 2, id: "keep"));
                var s = NewSession(store.Current.ToArray());
                Assert.That(s.IsDirty, Is.False);
                s.Remove("old");
                s.TryAdd(ItemCatalog.Get("lamp"), "home", new Vector2(2, 3), out var lamp);
                Assert.That(s.IsDirty, Is.True);
                Assert.That(s.Commit(store), Is.EqualTo(2));
                Assert.That(store.Current.Select(i => i.id), Is.EquivalentTo(new[] { "keep", lamp.id }));
                Assert.That(s.IsDirty, Is.False);
                Assert.That(s.Commit(store), Is.EqualTo(0));
            }
            finally { File.Delete(path); }
        }

        [Test]
        public void CatalogMatchesTheDatabaseRules()
        {
            var rules = File.ReadAllText(Path.Combine(Application.dataPath, "../../database.rules.json"));
            var match = Regex.Match(rules, @"newData\.val\(\)\.matches\(/\^\((sofa\|[a-zA-Z|]+)\)\$/\)");
            Assert.That(match.Success, "ürün düzenli ifadesi bulunamadı");
            var allowed = match.Groups[1].Value.Split('|');
            foreach (var def in ItemCatalog.All)
                if (StockCatalog.IsProduct(def.id))
                    Assert.That(rules, Does.Not.Contain(def.id));
                else if (def.baseId == null)
                    Assert.That(allowed, Does.Contain(def.id), def.id + " veritabanı kurallarında yok");
                else
                    Assert.That(rules, Does.Contain("newData.val() == '" + def.id + "' && root.child('rooms')"), def.id + " mağaza varyantı kurallarda yok");
            Assert.That(ItemCatalog.All.Select(d => d.id).Distinct().Count(), Is.EqualTo(ItemCatalog.All.Count));
            Assert.That(ItemCatalog.All.Count, Is.GreaterThanOrEqualTo(60));
            foreach (var def in ItemCatalog.All)
            {
                Assert.That(ItemCatalog.Categories.Select(c => c.id), Does.Contain(def.category), def.id);
                Assert.That(def.w, Is.GreaterThan(0), def.id);
            }
        }
    }
}
