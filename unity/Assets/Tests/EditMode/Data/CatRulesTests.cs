using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using NUnit.Framework;
using UnityEngine;

namespace BizimKedimiz.Tests
{
    /// <summary>Unity'nin kedi yazımları <c>database.rules.json</c> içindeki rooms/$roomId/pet kurallarıyla birebir uyuşmalı.</summary>
    public sealed class CatRulesTests
    {
        private const long Now = 1800000000000;
        private static JObject Pet => (JObject)JObject.Parse(File.ReadAllText(Path.GetFullPath(
            Path.Combine(Application.dataPath, "../../database.rules.json"))))["rules"]["rooms"]["$roomId"]["pet"];

        private static string Rule(string slot) => (string)Pet[slot][".write"] + " " + (string)Pet[slot][".validate"];

        [Test]
        public void CatalogThresholdsAndOwnershipMatchRuleText()
        {
            foreach (var slot in new[] { "coat", "accessory", "toy" })
            {
                var rule = Rule(slot);
                foreach (var option in CatCatalog.Options(slot))
                {
                    Assert.That(rule, Does.Contain($"'{option.Id}'"), $"{slot}/{option.Id} kuralda yok");
                    if (option.Care > 0)
                        Assert.That(Regex.IsMatch(rule, $"'{option.Id}' && [^|]*?: 0\\) >= {option.Care}\\)"), Is.True,
                            $"{slot}/{option.Id} bakım eşiği {option.Care} kuralla uyuşmuyor");
                    if (option.Owned.Length > 0 && option.Owned != "pass")
                        Assert.That(Regex.IsMatch(rule, $"'{option.Id}' && root[^|]*shop/owned/{option.Owned}'\\)"), Is.True,
                            $"{slot}/{option.Id} sahiplik anahtarı {option.Owned} kuralla uyuşmuyor");
                    if (option.Owned == "pass")
                        Assert.That(Regex.IsMatch(rule, $"'{option.Id}' && \\(\\(root[^|]*elmas/pass"), Is.True);
                }
            }
            var character = Rule("character");
            foreach (var option in CatCatalog.Characters)
            {
                Assert.That(character, Does.Contain($"'{option.Id}'"));
                if (option.Collection.Length > 0)
                    Assert.That(character, Does.Contain($"elmas/collections/{option.Collection}"));
            }
            Assert.That(character, Does.Contain("characterBy").And.Contain("characterAt"));
        }

        [TestCase("pet", "pet", 1800000, "joy", 16)]
        [TestCase("play", "play", 2700000, "joy", 15)]
        [TestCase("sleep", "sleep", 3600000, "energy", 25)]
        [TestCase("feed", "feed", 900000, "hunger", 18)]
        public async Task CareWriteMatchesTheRuleBranch(string action, string key, long cooldown, string need, int amount)
        {
            var database = new LocalPantryDatabase(() => Now);
            await database.Update("rooms/yerel", new Dictionary<string, object>
            {
                ["profiles/ben/name"] = "Ben", ["pet/hunger"] = 50, ["pet/joy"] = 50, ["pet/energy"] = 50,
                ["pet/updatedAt"] = Now - 3600000, ["pet/careCount"] = 3, ["pet/name"] = "Misket",
                ["pet/coat"] = "peach", ["pet/decor"] = "flower", ["pet/character"] = "misket",
                ["pet/accessory"] = "none", ["pet/toy"] = "yarn", ["pet/roomStyle"] = "warm",
                ["pet/feedCooldownMs"] = 900000, ["pet/actions/pet"] = 0
            });
            var service = new CareService(database, "yerel", "ben", () => true, () => Now);
            Assert.That(await service.Report(action), Is.True);
            var room = await database.Read("rooms/yerel");
            var pet = room["pet"];
            var logId = (string)null;
            Assert.That((int)pet["careCount"], Is.EqualTo(4));
            Assert.That((string)pet["lastActor"], Is.EqualTo("ben"));
            var updatedAt = (long)pet["updatedAt"];
            Assert.That((long)pet["actions"][key], Is.EqualTo(updatedAt + cooldown));
            var log = room["careLog"]["4"];
            logId = (string)log["id"];
            Assert.That(logId, Is.EqualTo("4"));
            Assert.That((string)log["action"], Is.EqualTo(action));
            Assert.That((long)log["at"], Is.EqualTo(updatedAt));
            Assert.That((string)log["actorUid"], Is.EqualTo("ben"));
            // Rule branch: new cooldown, amount for the need, unchanged selections.
            var rule = (string)Pet[".write"];
            Assert.That(rule, Does.Contain($"newData.child('actions/{key}').val() == newData.child('updatedAt').val() + {cooldown}"));
            Assert.That(rule, Does.Contain($"newData.child('{need}').val() >= (("), "ihtiyaç ifadesi bulunamadı");
            Assert.That(rule, Does.Contain($"+ {amount} - 0.501"));
            foreach (var kept in new[] { "coat", "decor", "accessory", "toy", "character", "roomStyle" })
                Assert.That(pet[kept], Is.Not.Null, kept + " pet düğümünde korunmalı");
            Assert.That((string)pet["coat"], Is.EqualTo("peach"));
            Assert.That(await service.Report(action), Is.False, "soğuma süresi dolmadan ikinci yazım yapılmamalı");
        }
    }
}
