using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using BizimKedimiz.Pantry;
using Newtonsoft.Json.Linq;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;
using UnityEngine.UIElements;

namespace BizimKedimiz.Tests
{
    public sealed class PantryPlayTests
    {
        private sealed class FakePantry : IPantrySource
        {
            public JObject Current { get; set; }
            public readonly List<string> Feeds = new(), Treats = new();
            public bool FeedResult = true;
            public event Action Changed;
            public Task<bool> Feed(string variety = null)
            {
                Feeds.Add(variety);
                return Task.FromResult(FeedResult);
            }
            public Task<bool> Treat(string variety)
            {
                Treats.Add(variety);
                return Task.FromResult(true);
            }
            public Task EnsureStarter() => Task.CompletedTask;
            public void Raise() => Changed?.Invoke();
        }

        private static JObject Stock(string json) => JObject.Parse(json);

        private HouseView house;
        private PantryDirector director;

        private IEnumerator Open(FakePantry fake, string room)
        {
            PantryAccess.ResetLocal();
            PantryAccess.Override = fake;
            yield return SceneManager.LoadSceneAsync("Room");
            yield return null;
            house = UnityEngine.Object.FindFirstObjectByType<HouseView>();
            house.cat.roam = false;
            director = PantryDirector.Current;
            Assert.That(director, Is.Not.Null, "kiler kendiliğinden eklenmeli");
            for (var i = 0; i < 40 && !director.Hud.Ready; i++)
                yield return null;
            Assert.That(director.Hud.Ready);
            house.Select(house.rooms.First(r => r.id == room), true);
            for (var i = 0; i < 6; i++)
                yield return null;
        }

        [TearDown]
        public void Close() => PantryAccess.ResetLocal();

        private static void Click(Button button)
        {
            Assert.That(button, Is.Not.Null);
            using var submit = NavigationSubmitEvent.GetPooled();
            submit.target = button;
            button.SendEvent(submit);
        }

        [UnityTest]
        public IEnumerator PantryCabinetOpensShowsStockAndFeedsTheBowl()
        {
            var fake = new FakePantry
            {
                Current = Stock(@"{'starterGranted':{'by':'x','at':1},'stock':{'dryTavuk':1500,'snackCubuk':5,
                    'waterKaynak':10000,'litterBentonit':10000,'wetTavukPate':510}}")
            };
            yield return Open(fake, "laundry");
            var hud = director.Hud;
            Assert.That(hud.PillVisible("pantry"), "kiler etiketi görünmeli");
            Assert.That(hud.PillVisible("fridge"), Is.False, "buzdolabı başka odada");

            Click(hud.Pill("pantry"));
            for (var i = 0; i < 10; i++)
                yield return null;
            Assert.That(director.Open, Is.SameAs(director.Cabinet));
            Assert.That(hud.SheetOpen);
            Assert.That(director.Cabinet.IsOpen);
            Assert.That(director.Cabinet.StockedVarieties, Is.EquivalentTo(new[] { "dryTavuk", "snackCubuk", "waterKaynak", "litterBentonit" }));
            Assert.That(director.Cabinet.PackCount, Is.GreaterThan(3));
            Assert.That(hud.BuyEnabled, Is.False, "satın alma şimdilik pasif");
            Assert.That(hud.SoonLabel, Is.EqualTo("Yakında"));
            Assert.That(director.FoodBowl.Full, Is.False);

            Click(hud.Find("feed-dryTavuk"));
            var until = Time.unscaledTime + 25;
            while (director.Busy && Time.unscaledTime < until)
                yield return null;
            Assert.That(director.Busy, Is.False, "akış bitmeli");
            Assert.That(fake.Feeds, Is.EqualTo(new[] { "dryTavuk" }), "CareService feed bir kez çağrılmalı");
            Assert.That(director.FoodBowl.Full, "mama kabı dolmalı");
            director.FoodBowl.Finish();
            Assert.That(director.FoodBowl.Level, Is.EqualTo(1f));
            Assert.That(director.WaterBowl.Full, "su stokta, su kabı dolu");
            Assert.That(hud.SheetOpen, Is.False);
            Assert.That(house.ActiveRoom.id, Is.EqualTo("feed"), "Misket'in kabı mutfakta");
            Assert.That(hud.ToastText, Does.Contain("mama verildi"));
            var bowl = director.FoodBowl.transform.position;
            Assert.That(Vector2.Distance(new Vector2(house.cat.transform.position.x, house.cat.transform.position.z),
                new Vector2(bowl.x, bowl.z)), Is.LessThan(1.6f), "Misket kaba yürümeli");
        }

        [UnityTest]
        public IEnumerator FridgeHoldsColdStockAndCooldownEmptiesTheBowl()
        {
            var fake = new FakePantry
            {
                FeedResult = false,
                Current = Stock(@"{'starterGranted':{'by':'x','at':1},'inUse':{'food':'wetTavukPate'},
                    'stock':{'dryTavuk':100,'wetTavukPate':170,'snackKrema':3,'waterKaynak':10000}}")
            };
            yield return Open(fake, "feed");
            var hud = director.Hud;
            Assert.That(hud.Pill("fridge").ClassListContains("alert"), "düşük stok uyarısı");
            Assert.That(hud.Pill("fridge").text, Does.Contain("Az kaldı"));
            Assert.That(hud.PillVisible("pantry"), Is.False);

            var hinge = BizimKedimiz.Editing.EditingRig.Current.Presenter.Visual("stock_feed_fridge")
                .GetComponentsInChildren<Transform>(true).Single(node => node.name == "DoorUpper");
            var closed = hinge.localRotation;
            Click(hud.Pill("fridge"));
            director.Fridge.Finish();
            Assert.That(Quaternion.Angle(closed, hinge.localRotation), Is.GreaterThan(90));
            for (var i = 0; i < 10; i++)
                yield return null;
            Assert.That(director.Fridge.StockedVarieties, Is.EquivalentTo(new[] { "wetTavukPate", "snackKrema" }));
            Assert.That(hud.Find("feed-wetTavukPate"), Is.Not.Null);
            Assert.That(hud.FindLabel("low-wetTavukPate"), Is.Not.Null, "2 öğün kaldı: Az kaldı");
            Assert.That(hud.FindLabel("chip-food").ClassListContains("low"));

            Click(hud.Find("feed-wetTavukPate"));
            var until = Time.unscaledTime + 25;
            while (director.Busy && Time.unscaledTime < until)
                yield return null;
            Assert.That(fake.Feeds, Is.EqualTo(new[] { "wetTavukPate" }));
            Assert.That(hud.ToastText, Does.Contain("henüz tok"));
            for (var i = 0; i < 5; i++)
                yield return null;
            Assert.That(director.FoodBowl.Full, Is.False, "soğuma sürerken kase boş kalır");
        }

        [UnityTest]
        public IEnumerator TreatGoesThroughCareAndEmptyShelfShowsNote()
        {
            var fake = new FakePantry { Current = Stock(@"{'starterGranted':{'by':'x','at':1},'stock':{'snackCubuk':2}}") };
            yield return Open(fake, "laundry");
            director.OpenCabinet("pantry");
            for (var i = 0; i < 5; i++)
                yield return null;
            Click(director.Hud.Find("treat-snackCubuk"));
            for (var i = 0; i < 5; i++)
                yield return null;
            Assert.That(fake.Treats, Is.EqualTo(new[] { "snackCubuk" }));
            Assert.That(director.Hud.ToastText, Does.Contain("Ödül Çubuğu"));

            fake.Current = Stock(@"{'starterGranted':{'by':'x','at':1},'stock':{}}");
            fake.Raise();
            for (var i = 0; i < 5; i++)
                yield return null;
            Assert.That(director.Hud.FindLabel("pantryEmpty"), Is.Not.Null);
            Assert.That(director.Cabinet.PackCount, Is.Zero, "boş raf");
            Assert.That(director.WaterBowl.Full, Is.False, "su stoğu yoksa su kabı boş");
        }

        [UnityTest]
        public IEnumerator LocalModeGrantsTheStarterKitAndFeedsForReal()
        {
            PantryAccess.ResetLocal();
            yield return SceneManager.LoadSceneAsync("Room");
            yield return null;
            house = UnityEngine.Object.FindFirstObjectByType<HouseView>();
            house.cat.roam = false;
            director = PantryDirector.Current;
            for (var i = 0; i < 40 && !director.Hud.Ready; i++)
                yield return null;
            Assert.That(PantryAccess.IsLocal);
            house.Select(house.rooms.First(r => r.id == "laundry"), true);
            director.OpenCabinet("pantry");
            for (var i = 0; i < 5; i++)
                yield return null;
            Assert.That(PantryModel.Amount(PantryAccess.Source.Current, "dryTavuk"), Is.EqualTo(1500));
            Click(director.Hud.Find("feed-dryTavuk"));
            var until = Time.unscaledTime + 25;
            while (director.Busy && Time.unscaledTime < until)
                yield return null;
            Assert.That(PantryModel.Amount(PantryAccess.Source.Current, "dryTavuk"), Is.EqualTo(1440));
            Assert.That(director.FoodBowl.Full);
        }
    }
}
