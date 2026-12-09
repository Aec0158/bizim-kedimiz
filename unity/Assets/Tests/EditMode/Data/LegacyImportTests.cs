using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using NUnit.Framework;

namespace BizimKedimiz.Tests
{
    public sealed class LegacyImportTests
    {
        [Test]
        public async Task OldRoomReplacesCatPantryAndCareLogButKeepsOtherLocalData()
        {
            var database = new LocalPantryDatabase(() => 1000);
            await database.Update("rooms/" + LocalPantryDatabase.RoomId, new System.Collections.Generic.Dictionary<string, object>
            {
                ["album/one"] = new JObject { ["caption"] = "kalsın" }
            });
            var old = JObject.Parse(@"{
                'pet': {'careCount': 66, 'character': 'cat_sakura', 'hunger': 10, 'joy': 16, 'energy': 0, 'updatedAt': 5},
                'pantry': {'stock': {'dryTavuk': 240, 'snackKek': 3}},
                'careLog': {'0': {'action': 'feed', 'at': 1}, '4': {'action': 'play', 'at': 2}},
                'profiles': {'abc': {'name': 'Ahmet'}, 'ben': {'name': 'Ahmet'}}
            }");

            await database.ImportRoom(old);

            var path = "rooms/" + LocalPantryDatabase.RoomId;
            Assert.That((int)(await database.Read(path + "/pet/careCount")), Is.EqualTo(66));
            Assert.That((string)(await database.Read(path + "/pet/character")), Is.EqualTo("cat_sakura"));
            Assert.That((int)(await database.Read(path + "/pantry/stock/dryTavuk")), Is.EqualTo(240));
            Assert.That(await database.Read(path + "/pantry/stock/wetTavukPate"), Is.Null, "eski kiler başlangıç paketinin yerini alır");
            Assert.That(((JObject)await database.Read(path + "/careLog")).Count, Is.EqualTo(2));
            Assert.That((string)(await database.Read(path + "/profiles/ben/name")), Is.EqualTo("Ahmet"));
            Assert.That((string)(await database.Read(path + "/album/one/caption")), Is.EqualTo("kalsın"));
        }

        [Test]
        public async Task EmptyImportChangesNothing()
        {
            var database = new LocalPantryDatabase(() => 1000);
            var before = (await database.Read("rooms/" + LocalPantryDatabase.RoomId)).ToString();
            await database.ImportRoom(new JObject());
            await database.ImportRoom(null);
            Assert.That((await database.Read("rooms/" + LocalPantryDatabase.RoomId)).ToString(), Is.EqualTo(before));
        }
    }
}
