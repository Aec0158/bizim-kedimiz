using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Decor;
using BizimKedimiz.Editing;
using NUnit.Framework;
using UnityEngine;

namespace BizimKedimiz.Tests
{
    public sealed class DecorTests
    {
        private static Vector2[] Rect(float x0, float z0, float x1, float z1) =>
            new Vector2[] { new(x0, z0), new(x1, z0), new(x1, z1), new(x0, z1) };

        private static LayoutEditSession NewSession(params PlacedItem[] items)
        {
            var rooms = new[]
            {
                new PlacementRoom { id = "home", level = 0, polygon = Rect(0, 0, 6, 4) },
                new PlacementRoom { id = "sleep", level = 0, polygon = Rect(0, 5, 4, 9) }
            };
            return new LayoutEditSession(items, rooms);
        }

        private static PlacedItem Item(string product, float x, float z, string room = "home", float rot = 0, string id = null,
            string color = null) =>
            new() { id = id ?? product + x + z, product = product, room = room, x = x, z = z, rotY = rot, color = color };

        // ---------- Katalog ----------

        [Test]
        public void CatalogMatchesTheOldShop()
        {
            Assert.That(DecorCatalog.Wallpapers.Select(w => w.Id),
                Is.EqualTo(new[] { "plain", "panels", "dots", "stars", "bricks", "hearts", "waves" }));
            var hearts = DecorCatalog.Wallpaper("hearts");
            Assert.That((hearts.ShopId, hearts.Price, hearts.Stars), Is.EqualTo(("wallHearts", 80, 0)));
            var waves = DecorCatalog.Wallpaper("waves");
            Assert.That((waves.ShopId, waves.Price, waves.Stars), Is.EqualTo(("wallWaves", 80, 80)));
            var lavender = DecorCatalog.Offer("coatLavender");
            Assert.That((lavender.Value, lavender.Price, lavender.Stars), Is.EqualTo(("lavender", 150, 0)));
            var galaxy = DecorCatalog.Offer("coatGalaxy");
            Assert.That((galaxy.Value, galaxy.Price, galaxy.Stars), Is.EqualTo(("galaxy", 250, 200)));
            Assert.That(DecorCatalog.Collections.Select(c => c.Title), Is.EqualTo(new[]
                { "Sıcak Keten", "Botanik Ev", "B-612 Gecesi", "Klasik Galeri", "Sonbahar Akşamı", "Kış Masalı" }));
            Assert.That(DecorCatalog.Collections.Select(c => c.Stars), Is.EqualTo(new[] { 0, 30, 80, 140, 220, 320 }));
            foreach (var collection in DecorCatalog.Collections)
            {
                Assert.That(DecorCatalog.Wallpaper(collection.Wallpaper), Is.Not.Null, collection.Id);
                foreach (var extra in collection.Extras)
                    Assert.That(ItemCatalog.Get(extra), Is.Not.Null, collection.Id + " " + extra);
            }
        }

        [Test]
        public void CoatOffersMatchTheWardrobe()
        {
            foreach (var offer in DecorCatalog.Offers.Where(o => o.Kind == "coat"))
                Assert.That(Data.CatCatalog.Coats.Any(c => c.Id == offer.Value && c.Owned == offer.Id), offer.Id);
        }

        [Test]
        public void EveryArtworkHasAnImageAndACredit()
        {
            foreach (var art in DecorCatalog.Artworks)
            {
                Assert.That(Resources.Load<TextAsset>("Art/" + art.Id), Is.Not.Null, art.Id);
                Assert.That(art.Credit, Is.Not.Empty, art.Id);
                Assert.That(art.Aspect, Is.GreaterThan(0), art.Id);
            }
            Assert.That(DecorCatalog.ArtFor("classic-mona", "x").Id, Is.EqualTo("classic-mona"));
            Assert.That(DecorCatalog.ArtFor(null, "abc").Id, Is.EqualTo(DecorCatalog.ArtFor("bilinmeyen", "abc").Id));
            Assert.That(DecorCatalog.NextArt(DecorCatalog.Artworks.Last().Id), Is.EqualTo(DecorCatalog.Artworks[0].Id));
        }

        [Test]
        public void SanitizeKeepsOnlyKnownValues()
        {
            var look = RoomLook.Sanitize("diamonds", "#AABBCC", "marble", "#112233", "kırmızı");
            Assert.That(look.wallpaper, Is.EqualTo("plain"));
            Assert.That(look.wall, Is.EqualTo("#aabbcc"));
            Assert.That(look.floor, Is.EqualTo("oak"));
            Assert.That(look.background, Is.EqualTo(DecorCatalog.ThemeBackground));
            Assert.That(RoomLook.Sanitize("plain", "red", "oak", "blue", null), Is.Null);
        }

        [Test]
        public void LegacyDefaultsKeepTheVillaFinish()
        {
            Assert.That(DecorCatalog.Custom("home", DecorCatalog.LegacyDefault("home")), Is.EqualTo((false, false, false)));
            Assert.That(DecorCatalog.Custom("cinema", null), Is.EqualTo((false, false, false)));
            var wall = DecorCatalog.LegacyDefault("feed");
            wall.wallpaper = "bricks";
            Assert.That(DecorCatalog.Custom("feed", wall), Is.EqualTo((true, false, false)));
            var dark = DecorCatalog.Starting("cinema", null);
            dark.background = "#343c4c";
            Assert.That(DecorCatalog.Custom("cinema", dark), Is.EqualTo((false, false, true)));
            var restored = DecorCatalog.OriginalWall("feed", wall);
            Assert.That(DecorCatalog.Custom("feed", restored).Wall, Is.False);
        }

        [Test]
        public void CoverCropsToTheFrame()
        {
            var tall = ArtLibrary.CoverScaleOffset(.5f, 1f);
            Assert.That(tall.y, Is.EqualTo(.5f).Within(1e-5f));
            Assert.That(tall.w, Is.EqualTo(.25f).Within(1e-5f));
            var wide = ArtLibrary.CoverScaleOffset(2f, 1f);
            Assert.That(wide.x, Is.EqualTo(.5f).Within(1e-5f));
            Assert.That(wide.z, Is.EqualTo(.25f).Within(1e-5f));
        }

        [Test]
        public void PatternsAreGeneratedWithoutAssets()
        {
            var plain = DecorTextures.WallPixels("plain", new Color32(240, 230, 210, 255));
            Assert.That(plain.Length, Is.EqualTo(DecorTextures.Size * DecorTextures.Size));
            Assert.That(plain.Distinct().Count(), Is.EqualTo(1));
            foreach (var pattern in DecorCatalog.Wallpapers.Where(w => w.Id != "plain").Select(w => w.Id))
                Assert.That(DecorTextures.WallPixels(pattern, new Color32(240, 230, 210, 255)).Distinct().Count(), Is.GreaterThan(1), pattern);
            foreach (var floor in DecorCatalog.Floors)
                Assert.That(DecorTextures.FloorPixels(floor.Id, new Color32(198, 149, 105, 255)).Distinct().Count(), Is.GreaterThan(1), floor.Id);
        }

        // ---------- Düzenleyici ----------

        [Test]
        public void DuplicateKeepsColourRotationAndArt()
        {
            var s = NewSession(Item("chair", 2, 2, rot: 90, id: "c", color: "#cb7c6e"));
            Assert.That(s.Duplicate("c", out var copy), Is.EqualTo(PlacementIssue.None));
            Assert.That(copy.id, Is.Not.EqualTo("c"));
            Assert.That((copy.product, copy.room, copy.color, copy.rotY), Is.EqualTo(("chair", "home", "#cb7c6e", 90f)));
            Assert.That(s.Check(copy), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.Items.Count, Is.EqualTo(2));
            Assert.That(s.Undo(), Is.True);
            Assert.That(s.Items.Count, Is.EqualTo(1));

            var wall = NewSession();
            Assert.That(wall.TryAdd(ItemCatalog.Get("painting"), "home", new Vector2(3, 0), out var painting), Is.EqualTo(PlacementIssue.None));
            wall.SetArt(painting.id, "classic-wave");
            Assert.That(wall.Duplicate(painting.id, out var second), Is.EqualTo(PlacementIssue.None));
            Assert.That(second.art, Is.EqualTo("classic-wave"));
            Assert.That(second.wall, Is.Not.Null);
        }

        [Test]
        public void CoarseGridSnapsToQuarterMetres()
        {
            var s = NewSession(Item("nightstand", 3, 2, id: "n"));
            s.Step = Placement.CoarseGrid;
            Assert.That(s.Move("n", new Vector2(1.36f, 1.12f), 0), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.Get("n").x, Is.EqualTo(1.25f).Within(1e-4f));
            Assert.That(s.Get("n").z, Is.EqualTo(1f).Within(1e-4f));
            s.Step = Placement.Grid;
            Assert.That(s.Move("n", new Vector2(1.36f, 1.12f), 0), Is.EqualTo(PlacementIssue.None));
            Assert.That(s.Get("n").x, Is.EqualTo(1.4f).Within(1e-4f));
        }

        [Test]
        public void ArtChangesAreTrackedAndUndoable()
        {
            var s = NewSession(Item("painting", 3, 0, id: "p"));
            Assert.That(s.IsDirty, Is.False);
            Assert.That(s.SetArt("p", "classic-mona"), Is.True);
            Assert.That(s.IsDirty, Is.True);
            Assert.That(s.Undo(), Is.True);
            Assert.That(s.Get("p").art, Is.Null);
        }

        [Test]
        public void CollectionRestylesOnlyTheChosenRoom()
        {
            var items = new[]
            {
                Item("sofa", 2, 2, id: "s", color: "#cb7c6e"),
                Item("plant", 4, 1, id: "p"),
                Item("painting", 3, 0, id: "art"),
                Item("table", 1, 3, id: "t", color: "#bc9a75"),
                Item("sofa", 2, 7, room: "sleep", id: "other", color: "#cb7c6e")
            };
            var gallery = DecorCatalog.Collection("gallery");
            var result = CollectionPlanner.Restyle(items, "home", gallery, 0).ToDictionary(i => i.id);
            Assert.That(result["s"].color, Is.EqualTo(gallery.Fabric));
            Assert.That(result["p"].color, Is.EqualTo(gallery.Plant));
            Assert.That(result["art"].art, Is.EqualTo("classic-wave"));
            Assert.That(result["t"].color, Is.EqualTo("#bc9a75"));
            Assert.That(result["other"].color, Is.EqualTo("#cb7c6e"));
            Assert.That(items[0].color, Is.EqualTo("#cb7c6e"), "girdi değişmez");
            Assert.That(CollectionPlanner.MissingExtras(items, "home", gallery), Is.EqualTo(new[] { "bench", "tv" }));
            Assert.That(CollectionPlanner.MissingExtras(items, "sleep", gallery), Is.EqualTo(new[] { "bench", "tv", "painting" }));
            Assert.That(DecorCatalog.Collection("prince").ArtFor("sleep", 0), Is.EqualTo("prince-comet"));
        }

        // ---------- Taslak ----------

        [Test]
        public void DraftHashIgnoresOrderButNotChanges()
        {
            var a = Item("sofa", 2, 2, id: "a", color: "#cb7c6e");
            var b = Item("lamp", 1, 1, id: "b");
            var looks = new Dictionary<string, RoomLook> { ["home"] = new RoomLook { wallpaper = "dots" } };
            var first = LayoutDraft.Hash(new[] { a, b }, looks);
            Assert.That(LayoutDraft.Hash(new[] { b, a }, looks), Is.EqualTo(first));
            var moved = LocalLayoutStore.Clone(a);
            moved.color = "#7d9d92";
            Assert.That(LayoutDraft.Hash(new[] { moved, b }, looks), Is.Not.EqualTo(first));
            Assert.That(LayoutDraft.Hash(new[] { a, b }, new Dictionary<string, RoomLook>()), Is.Not.EqualTo(first));
        }

        [Test]
        public void DraftExpiresAfterThirtyDaysAndSurvivesJson()
        {
            const long now = 1_800_000_000_000;
            var draft = LayoutDraft.Create(now, "yerel:rooms/yerel", "h", new[] { Item("sofa", 2, 2, id: "a") },
                new Dictionary<string, RoomLook> { ["home"] = new RoomLook { wallpaper = "stars" }, ["sleep"] = null });
            Assert.That(draft.Expired(now + LayoutDraft.MaxAgeMs - 1), Is.False);
            Assert.That(draft.Expired(now + LayoutDraft.MaxAgeMs + 1), Is.True);
            var copy = JsonUtility.FromJson<LayoutDraft>(JsonUtility.ToJson(draft));
            Assert.That(copy.items.Single().id, Is.EqualTo("a"));
            var looks = copy.Looks.ToDictionary(p => p.Key, p => p.Value);
            Assert.That(looks["home"].wallpaper, Is.EqualTo("stars"));
            Assert.That(looks["sleep"], Is.Null);
        }
    }
}
