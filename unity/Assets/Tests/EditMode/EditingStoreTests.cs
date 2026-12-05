using System.Collections.Generic;
using System.IO;
using System.Linq;
using BizimKedimiz.Editing;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.TestTools;

namespace BizimKedimiz.Tests
{
    public sealed class EditingStoreTests
    {
        private string path;

        [SetUp] public void SetUp() => path = Path.Combine(Path.GetTempPath(), "bk-layout-" + System.Guid.NewGuid().ToString("N") + ".json");
        [TearDown]
        public void TearDown()
        {
            LayoutStoreLocator.ResetForTests();
            File.Delete(path);
        }

        private static PlacedItem Sofa(string id = "a") =>
            new() { id = id, product = "sofa", room = "home", x = 7.5f, z = 10.2f, rotY = 90, wall = null, color = "#cb7c6e" };

        [Test]
        public void SeedsStockOnceAndKeepsRemovedItemsRemoved()
        {
            var defaults = StockCatalog.Defaults();
            Assert.That(defaults.Any(item => item.product == "stock_home_sofa"), Is.True);
            Assert.That(defaults.Select(item => item.id).Distinct().Count(), Is.EqualTo(defaults.Length));
            var store = new LocalLayoutStore(path);
            store.SeedStock(defaults);
            Assert.That(store.Current.Count, Is.EqualTo(defaults.Length));
            foreach (var item in defaults)
                store.Remove(item.id);
            var reloaded = new LocalLayoutStore(path);
            reloaded.SeedStock(defaults);
            Assert.That(reloaded.Current, Is.Empty);
        }

        [Test]
        public void UpgradesAnExistingLayoutWithoutRestoringPreviouslyRemovedStock()
        {
            File.WriteAllText(path, "{\"stockSeeded\":true,\"items\":[]}");
            var defaults = StockCatalog.Defaults();
            var fixtures = StockCatalog.FixtureDefaults();
            var store = new LocalLayoutStore(path);
            store.SeedStock(defaults);
            Assert.That(fixtures.Any(item => item.id == "stock_garden_tree_back"), Is.True);
            var addedMirrors = StockCatalog.Load().entries.Where(entry =>
                fixtures.Any(fixture => fixture.id == entry.addIfDefault)).Select(entry => entry.placement.id);
            Assert.That(store.Current.Select(item => item.id), Is.EquivalentTo(fixtures.Select(item => item.id).Concat(addedMirrors)));
            store.Remove("stock_garden_tree_back");

            var reloaded = new LocalLayoutStore(path);
            reloaded.SeedStock(defaults);
            Assert.That(reloaded.Current.Select(item => item.id), Does.Not.Contain("stock_garden_tree_back"));
        }

        [Test]
        public void MovesOnlyUntouchedPresetsAndNeverRestoresRemovedMirrors()
        {
            var catalog = StockCatalog.Load().entries.ToDictionary(entry => entry.placement.id);
            var vanity = catalog["stock_bath_vanity_80"];
            var washer = catalog["stock_laundry_washer"];
            var mirror = catalog["stock_bath_vanity_mirror"].placement;
            var stock = LocalLayoutStore.Clone(vanity.legacyPlacement);
            stock.color = "#7DA48E";
            var moved = LocalLayoutStore.Clone(washer.legacyPlacement);
            moved.z += .3f;
            var old = new LocalLayoutStore(path);
            old.Upsert(stock);
            old.Upsert(moved);

            var json = File.ReadAllText(path).Replace(@"""stockSeeded"":false", @"""stockSeeded"":true")
                .Replace(@"""fixturesSeeded"":false", @"""fixturesSeeded"":true");
            File.WriteAllText(path, json);
            var upgraded = new LocalLayoutStore(path);
            upgraded.SeedStock(StockCatalog.Defaults());
            var updated = upgraded.Current.Single(item => item.id == stock.id);
            Assert.That(StockCatalog.SamePlacement(updated, vanity.placement), Is.True);
            Assert.That(updated.color, Is.EqualTo(stock.color));
            Assert.That(StockCatalog.SamePlacement(upgraded.Current.Single(item => item.id == moved.id), moved), Is.True);
            Assert.That(upgraded.Current.Select(item => item.id), Is.EquivalentTo(new[] { stock.id, moved.id, mirror.id }));

            upgraded.Remove(mirror.id);
            var reloaded = new LocalLayoutStore(path);
            reloaded.SeedStock(StockCatalog.Defaults());
            Assert.That(reloaded.Current.Select(item => item.id), Is.EquivalentTo(new[] { stock.id, moved.id }));
        }

        [Test]
        public void SavesAndReloadsEveryField()
        {
            var store = new LocalLayoutStore(path);
            store.Upsert(Sofa());
            store.Upsert(new PlacedItem { id = "w", product = "painting", room = "home", x = 6, z = 9.5f, rotY = 180, wall = "home#0" });
            var reloaded = new LocalLayoutStore(path);
            Assert.That(reloaded.Current.Count, Is.EqualTo(2));
            var sofa = reloaded.Current.First(i => i.id == "a");
            Assert.That((sofa.product, sofa.room, sofa.x, sofa.z, sofa.rotY, sofa.color), Is.EqualTo(("sofa", "home", 7.5f, 10.2f, 90f, "#cb7c6e")));
            Assert.That(reloaded.Current.First(i => i.id == "w").wall, Is.EqualTo("home#0"));
        }

        [Test]
        public void UpsertReplacesAndRemoveDeletesAndEventsFire()
        {
            var store = new LocalLayoutStore(path);
            var fired = new List<int>();
            store.Changed += list => fired.Add(list.Count);
            store.Upsert(Sofa());
            var changed = Sofa();
            changed.x = 9;
            store.Upsert(changed);
            Assert.That(store.Current.Count, Is.EqualTo(1));
            Assert.That(store.Current[0].x, Is.EqualTo(9f));
            store.Remove("a");
            store.Remove("yok");
            Assert.That(store.Current, Is.Empty);
            Assert.That(fired, Is.EqualTo(new[] { 1, 1, 0 }));
            Assert.That(new LocalLayoutStore(path).Current, Is.Empty);
        }

        [Test]
        public void StoresCopiesNotReferences()
        {
            var store = new LocalLayoutStore(path);
            var item = Sofa();
            store.Upsert(item);
            item.x = 99;
            Assert.That(store.Current[0].x, Is.EqualTo(7.5f));
        }

        [Test]
        public void BrokenFileStartsEmptyInsteadOfThrowing()
        {
            File.WriteAllText(path, "{ bozuk json");
            LogAssert.ignoreFailingMessages = true;
            try { Assert.That(new LocalLayoutStore(path).Current, Is.Empty); }
            finally { LogAssert.ignoreFailingMessages = false; }
        }

        [Test]
        public void LocatorFallsBackToLocalAndHonoursOverride()
        {
            Assert.That(LayoutStoreLocator.Get(), Is.Not.Null);
            var custom = new LocalLayoutStore(path);
            LayoutStoreLocator.Override = custom;
            Assert.That(LayoutStoreLocator.Get(), Is.SameAs(custom));
        }
    }
}
