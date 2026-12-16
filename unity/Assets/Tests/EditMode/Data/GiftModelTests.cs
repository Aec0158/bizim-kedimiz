using System;
using System.Linq;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using NUnit.Framework;

namespace BizimKedimiz.Tests
{
    /// <summary>Hediye kuralları eski uygulamanın sharedLife.js / shopModel.js davranışıyla aynı kalmalı.</summary>
    public sealed class GiftModelTests
    {
        // 2027-01-10 13:00 İstanbul (UTC+3)
        private const long Noon = 1799575200000;
        private const long Day = 86400000;

        [Test]
        public void GiftDayRollsOverAtIstanbulMidnight()
        {
            var beforeMidnight = Noon + 10 * 3600000 + 59 * 60000; // 23:59 İstanbul
            Assert.That(GiftModel.Period(beforeMidnight), Is.EqualTo(GiftModel.Period(Noon)));
            Assert.That(GiftModel.Period(beforeMidnight + 2 * 60000), Is.EqualTo(GiftModel.Period(Noon) + 1));
            Assert.That(GiftModel.Slot(Noon), Is.EqualTo((GiftModel.Period(Noon) % 14).ToString()));
        }

        [Test]
        public void LaneFollowsTheRoomOwner()
        {
            Assert.That(GiftModel.Lane("a", "a"), Is.EqualTo("owner"));
            Assert.That(GiftModel.Lane("a", "b"), Is.EqualTo("partner"));
        }

        [Test]
        public void PrepareBuildsATrimmedGiftForToday()
        {
            var gift = GiftModel.Prepare("a", "b", "flower", "  merhaba  ", Noon, null);
            Assert.That(gift.Sender, Is.EqualTo("a"));
            Assert.That(gift.Recipient, Is.EqualTo("b"));
            Assert.That(gift.Note, Is.EqualTo("merhaba"));
            Assert.That(gift.Day, Is.EqualTo(GiftModel.Period(Noon)));
            Assert.That(GiftModel.Record(gift, "x")["at"], Is.EqualTo("x"));
        }

        [Test]
        public void PrepareRejectsBadInput()
        {
            Assert.Throws<InvalidOperationException>(() => GiftModel.Prepare("a", "a", "flower", "", Noon, null));
            Assert.Throws<InvalidOperationException>(() => GiftModel.Prepare("a", "b", "bomb", "", Noon, null));
            Assert.Throws<InvalidOperationException>(() => GiftModel.Prepare("a", "b", "flower", new string('x', 161), Noon, null));
            Assert.Throws<InvalidOperationException>(() => GiftModel.Prepare("", "b", "flower", "", Noon, null));
            Assert.DoesNotThrow(() => GiftModel.Prepare("a", "b", "giftRose", new string('x', 160), Noon, null));
        }

        [Test]
        public void OnlyOneGiftPerSenderPerDay()
        {
            var today = JObject.FromObject(new { sender = "a", recipient = "b", kind = "flower", note = "", day = GiftModel.Period(Noon), at = Noon });
            var error = Assert.Throws<InvalidOperationException>(() => GiftModel.Prepare("a", "b", "tea", "", Noon + 1000, today));
            Assert.That(error.Message, Does.Contain("Bugünün sürprizini"));
        }

        [Test]
        public void AnUnopenedOlderGiftBlocksTheNextOneUntilOpened()
        {
            var day = GiftModel.Period(Noon);
            var unopened = JObject.FromObject(new { sender = "a", recipient = "b", kind = "flower", note = "", day = day - 14, at = Noon - 14 * Day });
            var error = Assert.Throws<InvalidOperationException>(() => GiftModel.Prepare("a", "b", "tea", "", Noon, unopened));
            Assert.That(error.Message, Does.Contain("henüz açılmadı"));
            var opened = JObject.FromObject(new { sender = "a", recipient = "b", kind = "flower", note = "", day = day - 14, at = Noon - 14 * Day, openedAt = Noon - 13 * Day });
            Assert.That(GiftModel.Prepare("a", "b", "tea", "", Noon, opened).Day, Is.EqualTo(day));
        }

        private static JToken Gifts(long at, bool opened)
        {
            var openedPart = opened ? ", \"openedAt\": " + at : "";
            return JToken.Parse($@"{{
            ""owner"": {{ ""3"": {{ ""sender"": ""a"", ""recipient"": ""b"", ""kind"": ""giftRose"", ""note"": ""gül"", ""day"": 20000, ""at"": {at - 1000}{openedPart} }} }},
            ""partner"": [ {{ ""sender"": ""b"", ""recipient"": ""a"", ""kind"": ""hug"", ""day"": 20001, ""at"": {at} }}, {{ ""sender"": ""b"", ""recipient"": ""a"", ""kind"": ""nope"", ""day"": 20001, ""at"": {at} }} ],
            ""other"": {{ ""0"": {{ ""sender"": ""x"", ""recipient"": ""a"", ""kind"": ""tea"", ""day"": 1, ""at"": 1 }} }}
        }}");
        }

        [Test]
        public void ListSortsNewestFirstAndSkipsBrokenRecords()
        {
            var list = GiftModel.List(Gifts(Noon, false));
            Assert.That(list.Select(g => g.Kind), Is.EqualTo(new[] { "hug", "giftRose" }));
            Assert.That(list[0].Lane, Is.EqualTo("partner"));
            Assert.That(list[1].Lane, Is.EqualTo("owner"));
            Assert.That(list[1].Slot, Is.EqualTo("3"));
            Assert.That(GiftModel.List(null), Is.Empty);
            Assert.That(GiftModel.List(new JValue("x")), Is.Empty);
        }

        [Test]
        public void UnreadOnlyHoldsGiftsForMeThatAreStillClosed()
        {
            var list = GiftModel.List(Gifts(Noon, false));
            Assert.That(GiftModel.Unread(list, "a").Select(g => g.Kind), Is.EqualTo(new[] { "hug" }));
            Assert.That(GiftModel.Unread(list, "b").Select(g => g.Kind), Is.EqualTo(new[] { "giftRose" }));
            var opened = GiftModel.List(Gifts(Noon, true));
            Assert.That(GiftModel.Unread(opened, "b"), Is.Empty);
            Assert.That(GiftModel.SentToday(list, "b", Noon), Is.False);
        }

        [Test]
        public void OpenStateGuardsRecipientDayAndDoubleOpen()
        {
            var gift = new Gift { Sender = "a", Recipient = "b", Kind = "tea", Day = 20000, Lane = "owner" };
            var saved = JObject.FromObject(new { sender = "a", recipient = "b", kind = "tea", day = 20000, at = Noon });
            Assert.That(GiftModel.OpenState(saved, gift, "b"), Is.EqualTo("open"));
            Assert.That(GiftModel.OpenState(saved, gift, "a"), Does.Contain("değişti"));
            Assert.That(GiftModel.OpenState(null, gift, "b"), Does.Contain("değişti"));
            saved["day"] = 20014;
            Assert.That(GiftModel.OpenState(saved, gift, "b"), Does.Contain("değişti"));
            saved["day"] = 20000;
            saved["openedAt"] = Noon;
            Assert.That(GiftModel.OpenState(saved, gift, "b"), Is.EqualTo("done"));
        }

        [Test]
        public void ShopGiftsMatchTheOriginalCatalogue()
        {
            var shop = GiftCatalog.Shop.ToDictionary(k => k.Id);
            Assert.That(shop["giftLetter"].Price, Is.EqualTo(20));
            Assert.That(shop["giftRose"].Price, Is.EqualTo(30));
            Assert.That(shop["giftBalloon"].Price, Is.EqualTo(35));
            Assert.That(shop["giftChocolate"].Price, Is.EqualTo(45));
            Assert.That(shop["giftChocolate"].Stars, Is.EqualTo(40));
            Assert.That(shop.Values.Where(k => k.Id != "giftChocolate").All(k => k.Stars == 0), Is.True);
            Assert.That(GiftCatalog.Free.All(k => k.Price == 0 && !k.Shop), Is.True);
            Assert.That(GiftCatalog.Get("tea"), Is.Not.Null);
            Assert.That(GiftCatalog.Get("unknown"), Is.Null);
        }

        [Test]
        public void PurchaseRulesFollowTheShopModel()
        {
            var rose = GiftCatalog.Get("giftRose");
            var chocolate = GiftCatalog.Get("giftChocolate");
            Assert.That(GiftModel.PurchaseError(rose, 0, 30, 0, 0), Is.Null);
            Assert.That(GiftModel.PurchaseError(rose, 0, 25, 0, 0), Is.EqualTo("5 Pati Parası eksik."));
            Assert.That(GiftModel.PurchaseError(chocolate, 15, 100, 0, 0), Is.EqualTo("40 yıldızda açılır. 25 yıldız kaldı."));
            Assert.That(GiftModel.PurchaseError(chocolate, 40, 45, 0, 0), Is.Null);
            Assert.That(GiftModel.PurchaseError(rose, 0, 99, GiftCatalog.MaxStock, 0), Does.Contain("Stok dolu"));
            Assert.That(GiftModel.PurchaseError(rose, 0, 99, 0, GiftCatalog.MaxPurchases), Does.Contain("sınırına"));
            Assert.That(GiftModel.PurchaseError(GiftCatalog.Get("flower"), 0, 99, 0, 0), Is.Not.Null);
        }

        [Test]
        public void SendingAShopGiftConsumesOneFromStock()
        {
            var rose = GiftCatalog.Get("giftRose");
            Assert.That(GiftModel.StockAfterSend(rose, 3), Is.EqualTo(2));
            Assert.Throws<InvalidOperationException>(() => GiftModel.StockAfterSend(rose, 0));
            Assert.Throws<InvalidOperationException>(() => GiftModel.StockAfterSend(GiftCatalog.Get("flower"), 5));
        }

        [Test]
        public void StockIsReadAsASmallNaturalNumber()
        {
            var stock = JObject.Parse(@"{ ""giftRose"": 4, ""giftLetter"": -2, ""giftBalloon"": ""x"", ""giftChocolate"": 250 }");
            Assert.That(GiftModel.StockOf(stock, "giftRose"), Is.EqualTo(4));
            Assert.That(GiftModel.StockOf(stock, "giftLetter"), Is.EqualTo(0));
            Assert.That(GiftModel.StockOf(stock, "giftBalloon"), Is.EqualTo(0));
            Assert.That(GiftModel.StockOf(stock, "giftChocolate"), Is.EqualTo(GiftCatalog.MaxStock));
            Assert.That(GiftModel.StockOf(null, "giftRose"), Is.EqualTo(0));
        }
    }

    public sealed class PresenceStatusTests
    {
        private const long Now = 1800000000000;

        [Test]
        public void OnlineMeansFreshAndNotMarkedOffline()
        {
            Assert.That(PresenceStatus.IsOnline(Now - 10000, false, Now), Is.True);
            Assert.That(PresenceStatus.IsOnline(Now - 44999, false, Now), Is.True);
            Assert.That(PresenceStatus.IsOnline(Now - 45000, false, Now), Is.False);
            Assert.That(PresenceStatus.IsOnline(Now - 1000, true, Now), Is.False);
            Assert.That(PresenceStatus.IsOnline(0, false, Now), Is.False);
        }

        [Test]
        public void DescribeShowsOnlineOrLastSeen()
        {
            Assert.That(PresenceStatus.Describe(Now - 5000, false, Now), Is.EqualTo("Çevrimiçi"));
            Assert.That(PresenceStatus.Describe(Now - 5000, true, Now), Is.EqualTo("En son 1 dakika önce görüldü"));
            Assert.That(PresenceStatus.Describe(Now - 5 * 60000, false, Now), Is.EqualTo("En son 5 dakika önce görüldü"));
            Assert.That(PresenceStatus.Describe(Now - 3 * 3600000, true, Now), Is.EqualTo("En son 3 saat önce görüldü"));
            Assert.That(PresenceStatus.Describe(Now - 50 * 3600000, true, Now), Is.EqualTo("En son 2 gün önce görüldü"));
            Assert.That(PresenceStatus.Describe(0, false, Now), Is.EqualTo("Çevrimdışı"));
        }
    }
}
