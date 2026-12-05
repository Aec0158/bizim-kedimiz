using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Cats;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using NUnit.Framework;

namespace BizimKedimiz.Tests
{
    public sealed class CatProfileTests
    {
        private const long Now = 1800000000000;
        private const string Room = "rooms/yerel";

        [Test]
        public async Task CareAndOwnershipUseTheRoomRuleBoundaries()
        {
            var database = new LocalPantryDatabase(() => Now);
            using var store = new CatProfileStore(database, "yerel", "ben", () => true, () => Now);
            Assert.ThrowsAsync<InvalidOperationException>(async () => await store.Select("coat", "silver"));
            Assert.ThrowsAsync<ArgumentException>(async () => await store.Select("coat", "beyaz"));
            await database.Update(Room, new Dictionary<string, object> { ["pet/careCount"] = 10 });
            await store.Select("coat", "silver");
            await store.Select("accessory", "bow");
            await store.Select("toy", "ball");
            var pet = await database.Read(Room + "/pet");
            Assert.That((string)pet["coat"], Is.EqualTo("silver"));
            Assert.That((string)pet["accessory"], Is.EqualTo("bow"));
            Assert.That((string)pet["toy"], Is.EqualTo("ball"));
            Assert.ThrowsAsync<InvalidOperationException>(async () => await store.Select("accessory", "crown"));
            Assert.ThrowsAsync<InvalidOperationException>(async () => await store.Select("toy", "laser"));

            await database.Update(Room, new Dictionary<string, object> { ["shop/owned/toyLaser"] = true });
            await store.Select("toy", "laser");
            Assert.That(store.Current("toy"), Is.EqualTo("laser"));
            Assert.ThrowsAsync<InvalidOperationException>(async () => await store.Select("coat", "golden"));
            await database.Update(Room, new Dictionary<string, object>
            {
                ["members/ownerUid"] = "partner", ["elmas/pass/partner/tier"] = "premium",
                ["elmas/pass/partner/from"] = Now - 2591999999
            });
            await store.Select("coat", "golden");
            await database.Update(Room, new Dictionary<string, object> { ["elmas/pass/partner/from"] = Now - 2592000000 });
            Assert.ThrowsAsync<InvalidOperationException>(async () => await store.Select("accessory", "goldBell"));
        }

        [Test]
        public async Task CharacterWritesAuthorAndServerTimeWithTheId()
        {
            var database = new LocalPantryDatabase(() => Now);
            using var store = new CatProfileStore(database, "yerel", "ben", () => true, () => Now);
            Assert.ThrowsAsync<InvalidOperationException>(async () => await store.Select("character", "cat_van"));
            await database.Update(Room, new Dictionary<string, object>
            {
                ["elmas/collections/premium_special_collection"] = true,
                ["elmas/cats/cat_ottoman_lala"] = true
            });
            await store.Select("character", "cat_van");
            var pet = await database.Read(Room + "/pet");
            Assert.That((string)pet["character"], Is.EqualTo("cat_van"));
            Assert.That((string)pet["characterBy"], Is.EqualTo("ben"));
            Assert.That(pet["characterAt"].Type, Is.EqualTo(JTokenType.Integer));
            Assert.That((long)pet["characterAt"], Is.EqualTo(Now));
            await store.Select("character", "cat_ottoman_lala");
            Assert.That(store.Current("character"), Is.EqualTo("cat_ottoman_lala"));
            Assert.ThrowsAsync<InvalidOperationException>(async () => await store.Select("character", "cat_ottoman_sultan"));
        }

        [Test]
        public void AllPremiumCatsHaveLookAndPatternParametersMatchTheReferenceMasks()
        {
            Assert.That(CatCatalog.Characters.Count, Is.EqualTo(20));
            CollectionAssert.AreEquivalent(CatCatalog.Characters.Skip(1).Select(item => item.Id), CatCatalog.Looks.Keys);
            Assert.That(CatAppearance.PatternParameters(CatCatalog.Looks["cat_van"]).y, Is.EqualTo(1));
            Assert.That(CatAppearance.PatternParameters(CatCatalog.Looks["cat_night_star"]).z, Is.EqualTo(1));
            Assert.That(CatAppearance.PatternParameters(CatCatalog.Looks["cat_sakura"]).w, Is.EqualTo(1));
            Assert.That(CatCatalog.Looks["cat_van"].LeftEye, Is.Not.EqualTo(CatCatalog.Looks["cat_van"].RightEye));
        }
    }
}
