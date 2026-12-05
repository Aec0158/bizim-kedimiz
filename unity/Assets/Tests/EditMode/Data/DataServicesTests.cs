using System;
using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Editing;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using NUnit.Framework;
using UnityEngine;

namespace BizimKedimiz.Tests
{
    public sealed class DataServicesTests
    {
        private const string WebItem = "{\"product\":\"sofa\",\"x\":0,\"y\":0,\"z\":0," +
            "\"rotation\":90,\"wall\":\"floor\",\"color\":\"#aabbCC\",\"scale\":1.2,\"art\":\"prince-bath\"}";

        [TestCase("home", 8.85f, 11.65f)]
        [TestCase("feed", 13.62f, 11.65f)]
        [TestCase("sleep", 7.8f, 11.65f)]
        [TestCase("bath", 7.15f, 15.17f)]
        public void LegacyRoomRoundTrip(string room, float x, float z)
        {
            var original = JObject.Parse(WebItem);
            var item = LayoutCodec.FromWeb(room, "3", original);
            Assert.That(item.id, Is.EqualTo(room + ":3"));
            Assert.That(item.x, Is.EqualTo(x).Within(.0001));
            Assert.That(item.z, Is.EqualTo(z).Within(.0001));
            Assert.That(item.wall, Is.Null);
            Assert.That(item.rotY, Is.EqualTo(90));
            var roundTrip = LayoutCodec.ToWeb(item, "3", original);
            Assert.That((double)roundTrip["x"], Is.EqualTo(0).Within(.0001));
            Assert.That((double)roundTrip["z"], Is.EqualTo(0).Within(.0001));
            Assert.That((double)roundTrip["scale"], Is.EqualTo(1.2));
            Assert.That((string)roundTrip["art"], Is.EqualTo("prince-bath"));
            Assert.That((string)roundTrip["color"], Is.EqualTo("#aabbCC"));
        }

        [Test]
        public void WallMountRoundTrip()
        {
            var original = JObject.Parse(WebItem);
            original["product"] = "painting";
            original["wall"] = "right";
            original["x"] = 5.72;
            original["y"] = 2.1;
            original["rotation"] = 0;
            var item = LayoutCodec.FromWeb("home", "0", original);
            Assert.That(item.rotY, Is.EqualTo(270));
            Assert.That(item.wall, Is.EqualTo("home#1"));
            var output = LayoutCodec.ToWeb(item, "0", original);
            Assert.That((double)output["x"], Is.EqualTo(5.72));
            Assert.That((double)output["y"], Is.EqualTo(2.1));
            Assert.That((double)output["rotation"], Is.Zero);
        }

        [Test]
        public void WebRulesRejectInvalidItems()
        {
            var item = JObject.Parse(WebItem);
            Assert.That(LayoutCodec.IsValidWebItem("31", item), Is.True);
            Assert.That(LayoutCodec.IsValidWebItem("32", item), Is.False);
            Assert.That(LayoutCodec.IsValidWebItem("01", item), Is.False);
            item["product"] = "velvetSofa";
            Assert.That(LayoutCodec.IsValidWebItem("0", item), Is.False);
            Assert.That(LayoutCodec.IsValidWebItem("0", item, _ => true), Is.True);
            item["product"] = "sofa\n";
            Assert.That(LayoutCodec.IsValidWebItem("0", item), Is.False);
            item["product"] = "sofa";
            item["color"] = "#aabbCC\n";
            Assert.That(LayoutCodec.IsValidWebItem("0", item), Is.False);
            var placed = LayoutCodec.FromWeb("home", "0", JObject.Parse(WebItem));
            placed.room = "cinema";
            Assert.That(LayoutCodec.ToWeb(placed, "0"), Is.Null);
        }

        [Test]
        public void PantryPortionsFillAndTreatUseWebValues()
        {
            const long hour = 3600000;
            var pantry = JObject.Parse(@"{
                'stock':{'wetSomon':170,'dryTavuk':60},'inUse':{'food':'wetSomon'},
                'treat':{'at':3600000,'chain':2,'joy':12}
            }");
            Assert.That(PantryModel.Summary(pantry, "food"), Is.EqualTo(("wetSomon", 3, true, false)));
            Assert.That(PantryModel.ResolveVariety(pantry, "food", "dryTavuk"), Is.EqualTo("dryTavuk"));
            Assert.That(PantryModel.Fill(pantry, "wetSomon"), Is.EqualTo(170d / 1020));
            Assert.That(PantryModel.StorageAlerts(pantry), Is.EqualTo((true, true)));
            Assert.That(PantryModel.NextTreat(pantry, "snackKrema", 2 * hour), Is.EqualTo((3, 2d, 12d)));
            Assert.That(PantryModel.NextTreat(pantry, "snackKrema", 4 * hour), Is.EqualTo((1, 8d, 14d)));
        }

        [Test]
        public void AlbumRespectsPixelAndBase64Limits()
        {
            Assert.That(AlbumService.Fit(1920, 1080), Is.EqualTo(new Vector2Int(900, 506)));
            Assert.That(AlbumService.Fit(400, 1200), Is.EqualTo(new Vector2Int(300, 900)));
            Assert.That(AlbumService.FitsPayload(134982), Is.True);
            Assert.That(AlbumService.FitsPayload(134983), Is.False);
        }

        [Test]
        public async Task AlbumDeletionRequiresUploader()
        {
            var database = new FakeDatabase();
            const string path = "rooms/ROOM123456/memories";
            database.Values[path + "/1"] = JObject.Parse("{'uid':'partner'}");
            database.Values[path + "/2"] = JObject.Parse("{'uid':'me'}");
            using var album = new AlbumService(database, "ROOM123456", "me", () => true);
            Assert.ThrowsAsync<InvalidOperationException>(async () => await album.Delete("1"));
            Assert.That(database.Patch, Is.Null);
            await album.Delete("2");
            Assert.That(database.WritePath, Is.EqualTo(path));
            Assert.That(database.Patch["2"], Is.Null);
        }

        [Test]
        public async Task FeedingWritesOneAtomicWebPatch()
        {
            const string path = "rooms/ROOM123456";
            var database = new FakeDatabase();
            database.Values[path + "/pantry"] = JObject.Parse("{'starterGranted':{'by':'me','at':1},'stock':{'dryTavuk':240}}");
            database.Values[path + "/pet"] = JObject.Parse("{'hunger':40,'joy':80,'energy':76,'updatedAt':1000000,'careCount':2}");
            database.Values[path + "/profiles/me"] = JObject.Parse("{'name':'Eda'}");
            using var care = new CareService(database, "ROOM123456", "me", () => true, () => 1001000);
            await care.Report("feed");
            Assert.That(database.WritePath, Is.EqualTo(path));
            var patch = JObject.FromObject(database.Patch);
            Assert.That((int)patch["pet"]["careCount"], Is.EqualTo(3));
            Assert.That((int)patch["pet"]["hunger"], Is.EqualTo(58));
            Assert.That((long)patch["pet"]["actions"]["feed"], Is.EqualTo(1900750));
            Assert.That((long)patch["careLog/3"]["at"], Is.EqualTo((long)patch["pet"]["updatedAt"]));
            Assert.That((int)patch["pantry/stock/dryTavuk"], Is.EqualTo(180));
            Assert.That((string)patch["pantry/use/food"]["at"][".sv"], Is.EqualTo("timestamp"));
        }

        [Test]
        public void LayoutSubscriptionMapsPartnerRowsAndUnsubscribes()
        {
            var database = new FakeDatabase();
            using var layout = new FirebaseLayoutStore(database, "ROOM123456", "data-tests");
            database.Notify(JObject.Parse("{'home':{'revision':1,'items':[" + WebItem + "]}}"));
            var roomItems = System.Linq.Enumerable.Where(layout.Current, item => item.room == "home");
            Assert.That(System.Linq.Enumerable.Single(roomItems).id, Is.EqualTo("home:0"));
            layout.Dispose();
            Assert.That(database.Listener, Is.Null);
            Assert.That(layout.Current, Is.Empty);
        }

        private const string HousePath = "rooms/ROOM123456";
        private const string HomePath = HousePath + "/roomLayouts/home";
        private static readonly PlacementRoom[] EditRooms =
        {
            RectRoom("home", 5.75f, 9.25f, 11.95f, 14.05f),
            RectRoom("partnerA", 12f, 9.25f, 18f, 14.05f),
        };

        private static PlacementRoom RectRoom(string id, float x0, float z0, float x1, float z1) =>
            new() { id = id, polygon = new Vector2[] { new(x0,z0), new(x1,z0), new(x1,z1), new(x0,z1) } };

        private static JObject Home(JObject items) => new()
        {
            ["revision"] = 1, ["items"] = items,
            ["look"] = JObject.Parse("{'wallpaper':'panels','wall':'#f6efdb','floor':'oak','floorColor':'#c69569','background':'#e8cbb0'}"),
        };

        [Test]
        public void SavedWebRoomWinsAndStockChangesStayLocal()
        {
            var uid = Guid.NewGuid().ToString("N");
            using var database = new FakeDatabase();
            const string id = "stock_home_sofa";
            var sofa = new PlacedItem { id = id, product = id, room = "home", x = 8, z = 11 };
            using var store = new FirebaseLayoutStore(database, "ROOM123456", uid);
            store.SeedStock(new[] { sofa });
            Assert.That(store.Current.Single(item => item.room == "home").id, Is.EqualTo(id));
            sofa.x = 9;
            store.Upsert(sofa);
            Assert.That(store.Current.Single(item => item.id == id).x, Is.EqualTo(9));
            Assert.That(database.Patch, Is.Null);
            database.ExternalHome(Home(new JObject()));
            Assert.That(store.Current.Any(item => item.room == "home"), Is.False);
            database.ExternalHome(Home(new JObject { ["0"] = JObject.Parse(WebItem) }));
            Assert.That(store.Current.Single(item => item.room == "home").product, Is.EqualTo("sofa"));
            PlayerPrefs.DeleteKey($"BizimKedimiz.VillaLayout.{uid}.ROOM123456");
        }

        [Test]
        public void CatalogCommitAndPartnerUpdatePreserveIdentityAndUndo()
        {
            using var database = new FakeDatabase { EchoLayouts = true };
            database.ExternalHome(Home(new JObject()));
            using var store = new FirebaseLayoutStore(database, "ROOM123456", Guid.NewGuid().ToString("N"));
            var session = new LayoutEditSession(store, EditRooms);
            Assert.That(session.TryAdd(ItemCatalog.Get("sofa"), "home", new Vector2(8, 11), out var sofa),
                Is.EqualTo(PlacementIssue.None));
            Assert.That(sofa.id, Does.Match("^u[0-9a-f]{10}$"));
            Assert.That(session.Commit(store), Is.EqualTo(1));
            var row = ((JObject)database.Values[HomePath]["items"]).Properties().Single();
            var slot = row.Name;
            Assert.That(LayoutCodec.IsValidWebItem(slot, row.Value), Is.True);
            Assert.That(store.Current.Single(i => i.room == "home").id, Is.EqualTo(sofa.id));

            session = new LayoutEditSession(store, EditRooms);
            Assert.That(session.Move(sofa.id, new Vector2(8.5f, 12), 0), Is.EqualTo(PlacementIssue.None));
            Assert.That(session.Rotate(sofa.id), Is.EqualTo(PlacementIssue.None));
            Assert.That(session.Remove(sofa.id), Is.True);
            var external = (JObject)database.Values[HomePath].DeepClone();
            external["revision"] = (int)external["revision"] + 1;
            external["items"][slot]["color"] = "#112233";
            external["items"]["31"] = JObject.Parse(WebItem);
            database.ExternalHome(external);
            Assert.That(session.Undo(), Is.True);
            Assert.That(session.Get(sofa.id).rotY, Is.EqualTo(90));
            Assert.That(session.Undo(), Is.True);
            Assert.That(session.Get(sofa.id).rotY, Is.Zero);
            Assert.That(session.Undo(), Is.True);
            Assert.That(session.IsDirty, Is.False);
            Assert.That(session.Move(sofa.id, new Vector2(8.5f, 12), 0), Is.EqualTo(PlacementIssue.None));
            Assert.That(session.Rotate(sofa.id), Is.EqualTo(PlacementIssue.None));
            Assert.That(session.Commit(store), Is.EqualTo(1));
            var saved = (JObject)database.Values[HomePath]["items"];
            Assert.That(saved.Properties().Select(property => property.Name), Is.EquivalentTo(new[] { slot, "31" }));
            Assert.That((int)saved[slot]["rotation"], Is.EqualTo(90));
            Assert.That((string)saved[slot]["color"], Is.EqualTo("#112233"));
            Assert.That(store.Current.Single(i => i.id == sofa.id).z, Is.EqualTo(12).Within(.001));
        }

        [Test]
        public void WebAndVillaMovesKeepOneItemEvenWhenPartnerReusesItsOldSlot()
        {
            using var database = new FakeDatabase { EchoLayouts = true };
            database.ExternalHome(Home(new JObject { ["0"] = JObject.Parse(WebItem) }));
            var uid = Guid.NewGuid().ToString("N");
            try
            {
                using var store = new FirebaseLayoutStore(database, "ROOM123456", uid);
                var id = store.Current.Single(i => i.room == "home").id;
                var session = new LayoutEditSession(store, EditRooms);
                Assert.That(session.Move(id, new Vector2(15, 12), 0), Is.EqualTo(PlacementIssue.None));
                session.Commit(store);
                Assert.That(database.Values[HomePath]["items"], Is.Null);
                Assert.That(store.Current.Single(i => i.id == id).room, Is.EqualTo("partnerA"));

                var partnerLayout = (JObject)database.Values[HomePath].DeepClone();
                partnerLayout["revision"] = (int)partnerLayout["revision"] + 1;
                partnerLayout["items"] = new JObject { ["0"] = JObject.Parse(WebItem) };
                database.ExternalHome(partnerLayout);
                var partnerId = store.Current.Single(i => i.room == "home").id;
                Assert.That(partnerId, Is.Not.EqualTo(id));
                session = new LayoutEditSession(store, EditRooms);
                Assert.That(session.Rotate(id), Is.EqualTo(PlacementIssue.None));
                Assert.That(session.Get(id).rotY, Is.EqualTo(135));
                session.Commit(store);
                Assert.That(database.LayoutWrites, Is.EqualTo(1));

                session = new LayoutEditSession(store, EditRooms);
                Assert.That(session.Move(id, new Vector2(10.7f, 12), 0), Is.EqualTo(PlacementIssue.None));
                session.Commit(store);
                Assert.That(store.Current.Single(i => i.id == id).room, Is.EqualTo("home"));
                Assert.That(store.Current.Single(i => i.id == partnerId).room, Is.EqualTo("home"));
                Assert.That(database.Patch.Keys, Is.EqualTo(new[] { "roomLayouts/home" }));
                session = new LayoutEditSession(store, EditRooms);
                Assert.That(session.Remove(id), Is.True);
                session.Commit(store);
                Assert.That(((JObject)database.Values[HomePath]["items"]).Properties().Single().Name, Is.EqualTo("0"));
                Assert.That(store.Current.Any(i => i.id == id), Is.False);
            }
            finally { PlayerPrefs.DeleteKey($"BizimKedimiz.VillaLayout.{uid}.ROOM123456"); }
        }

        [Test]
        public void FullRoomRejectsCatalogAndStaleCommitWithTurkishWarning()
        {
            using var database = new FakeDatabase { EchoLayouts = true };
            database.ExternalHome(Home(new JObject()));
            using var store = new FirebaseLayoutStore(database, "ROOM123456", Guid.NewGuid().ToString("N"));
            var session = new LayoutEditSession(store, EditRooms);
            var point = new Vector2(8, 11);
            Assert.That(session.TryAdd(ItemCatalog.Get("sofa"), "home", point, out var sofa), Is.EqualTo(PlacementIssue.None));
            var full = new JObject();
            for (var i = 0; i < 32; i++) full[i.ToString()] = JObject.Parse(WebItem);
            database.ExternalHome(Home(full));
            string warning = null;
            store.Failed += message => warning = message;
            session.Commit(store);
            Assert.That(warning, Does.Contain("en çok 32 eşya"));
            Assert.That(database.LayoutWrites, Is.Zero);
            Assert.That(store.Current.Any(i => i.id == sofa.id), Is.False);
            Assert.That(store.Current.Count(i => i.room == "home"), Is.EqualTo(32));
            session = new LayoutEditSession(store, EditRooms);
            Assert.That(session.TryAdd(ItemCatalog.Get("sofa"), "home", point, out _), Is.EqualTo(PlacementIssue.RoomFull));
        }

        [Test]
        public async Task TreatWritesOneStockUnitAndTheChain()
        {
            const string path = "rooms/ROOM123456";
            var database = new FakeDatabase();
            database.Values[path + "/pantry"] = JObject.Parse("{'starterGranted':{'by':'me','at':1},'stock':{'snackKrema':3}}");
            using var care = new CareService(database, "ROOM123456", "me", () => true, () => 5000000);
            Assert.That(await care.Treat("snackKrema"), Is.True);
            var patch = JObject.FromObject(database.Patch);
            Assert.That((int)patch["pantry/stock/snackKrema"], Is.EqualTo(2));
            Assert.That((int)patch["pantry/treat"]["chain"], Is.EqualTo(1));
            Assert.That((double)patch["pantry/treat"]["joy"], Is.EqualTo(8d));
            Assert.That((string)patch["pantry/treat"]["by"], Is.EqualTo("me"));
            database.Values[path + "/pantry"] = JObject.Parse("{'starterGranted':{'by':'me','at':1},'stock':{'dryTavuk':60}}");
            Assert.ThrowsAsync<InvalidOperationException>(async () => await care.Treat("snackKrema"));
            Assert.ThrowsAsync<InvalidOperationException>(async () => await care.Treat("dryTavuk"));
        }

        [Test]
        public async Task FeedReportsFalseWhileTheMealCooldownRuns()
        {
            const string path = "rooms/ROOM123456";
            var database = new FakeDatabase();
            database.Values[path + "/pantry"] = JObject.Parse("{'starterGranted':{'by':'me','at':1},'stock':{'dryTavuk':240}}");
            database.Values[path + "/pet"] = JObject.Parse("{'hunger':40,'joy':80,'energy':76,'updatedAt':1000000,'careCount':2,'feedCooldownMs':900000,'actions':{'feed':1900000}}");
            database.Values[path + "/profiles/me"] = JObject.Parse("{'name':'Eda'}");
            using var care = new CareService(database, "ROOM123456", "me", () => true, () => 1001000);
            Assert.That(await care.Report("feed"), Is.False);
            Assert.That(database.Patch, Is.Null, "soğuma sürerken yazılmaz");
        }

        [Test]
        public async Task LocalPantryStartsWithTheWebStarterKitAndFeedsOncePerCooldown()
        {
            PantryAccess.ResetLocal();
            try
            {
                var source = PantryAccess.Source;
                Assert.That(PantryAccess.IsLocal);
                Assert.That(PantryModel.Amount(source.Current, "dryTavuk"), Is.EqualTo(1500));
                Assert.That(PantryModel.Amount(source.Current, "wetTavukPate"), Is.EqualTo(510));
                Assert.That(PantryModel.Amount(source.Current, "waterKaynak"), Is.EqualTo(10000));
                Assert.That(PantryModel.Amount(source.Current, "litterBentonit"), Is.EqualTo(10000));
                Assert.That(PantryModel.Amount(source.Current, "snackCubuk"), Is.EqualTo(5));
                var changes = 0;
                source.Changed += () => changes++;
                Assert.That(await source.Feed("dryTavuk"), Is.True);
                Assert.That(PantryModel.Amount(source.Current, "dryTavuk"), Is.EqualTo(1440));
                Assert.That((string)source.Current["use"]["food"]["variety"], Is.EqualTo("dryTavuk"));
                Assert.That((long)source.Current["use"]["food"]["at"], Is.GreaterThan(1600000000000));
                Assert.That(changes, Is.GreaterThan(0));
                Assert.That(await source.Feed("dryTavuk"), Is.False, "15 dakika soğuma");
                Assert.That(await source.Treat("snackCubuk"), Is.True);
                Assert.That(PantryModel.Amount(source.Current, "snackCubuk"), Is.EqualTo(4));
            }
            finally { PantryAccess.ResetLocal(); }
        }

        [Test]
        public void CatalogUsesWebNamesAndTurkishAmounts()
        {
            Assert.That(PantryCatalog.Find("dryTavuk").Title, Is.EqualTo("Tavuklu"));
            Assert.That(PantryCatalog.Find("snackKek").Boost, Is.EqualTo(15));
            Assert.That(PantryCatalog.Find("wetSomon").Fridge, Is.True);
            Assert.That(PantryCatalog.FormatAmount("dry", 1500), Is.EqualTo("1,5 kg"));
            Assert.That(PantryCatalog.FormatAmount("litter", 800), Is.EqualTo("800 ml"));
            Assert.That(PantryCatalog.FormatAmount("snack", 5), Is.EqualTo("5 adet"));
            Assert.That(PantryCatalog.SlotEmpty("food"), Is.EqualTo("Mama bitti! Kilere uğrayıp mama alalım."));
            Assert.That(PantryModel.VarietyLine(JObject.Parse("{'stock':{'dryTavuk':1500}}"), "dryTavuk"), Is.EqualTo("1,5 kg · 25 öğün"));
        }

        private sealed class FakeDatabase : IHouseDatabase, IDisposable
        {
            public readonly Dictionary<string, JToken> Values = new();
            public string WritePath;
            public Dictionary<string, object> Patch;
            public Action<JToken> Listener;
            public bool EchoLayouts;
            public int LayoutWrites;

            public void ExternalHome(JObject home)
            {
                Values[HomePath] = home.DeepClone();
                Notify(new JObject { ["home"] = home.DeepClone() });
            }

            public Task<JToken> Read(string path) => Task.FromResult(
                Values.TryGetValue(path, out var value) ? value.DeepClone() : null);

            public Task Update(string path, Dictionary<string, object> values)
            {
                WritePath = path;
                Patch = values;
                if (EchoLayouts)
                {
                    var snapshot = new JObject();
                    foreach (var pair in values)
                    {
                        var area = pair.Key.Split('/')[1];
                        var key = path + "/" + pair.Key;
                        var data = JObject.FromObject(pair.Value);
                        var previous = Values.TryGetValue(key, out var value) ? (int)value["revision"] : 0;
                        Assert.That((int)data["revision"], Is.EqualTo(previous + 1));
                        Assert.That((string)data["at"][".sv"], Is.EqualTo("timestamp"));
                        Assert.That(data["look"], Is.Not.Null);
                        Assert.That((string)data["uid"], Is.Not.Empty);
                        foreach (var row in (data["items"] as JObject ?? new JObject()).Properties())
                            Assert.That(LayoutCodec.IsValidWebItem(row.Name, row.Value), Is.True, row.Name);
                        Values[key] = data;
                        snapshot[area] = data.DeepClone();
                    }
                    LayoutWrites++;
                    Notify(snapshot);
                }
                return Task.CompletedTask;
            }

            public IDisposable Watch(string path, Action<JToken> changed, Action<string> failed)
            {
                Listener = changed;
                if (EchoLayouts)
                    Notify(new JObject { ["home"] = Values[HomePath].DeepClone() });
                return this;
            }

            public void Notify(JToken value) => Listener?.Invoke(value);
            public void Dispose() => Listener = null;
        }
    }
}
