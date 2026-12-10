using System;
using System.Collections.Generic;
using System.Globalization;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;

namespace BizimKedimiz.Data
{
    public sealed class CareService : IDisposable
    {
        private static readonly Dictionary<string, (string Need, int Amount, long Cooldown, string Verb)> Actions = new()
        {
            ["feed"] = ("hunger", 18, 900000, "besledi"),
            ["pet"] = ("joy", 16, 1800000, "okşadı"),
            ["play"] = ("joy", 15, 2700000, "oynattı"),
            ["sleep"] = ("energy", 25, 3600000, "dinlendirdi")
        };

        private readonly IHouseDatabase database;
        private readonly string path;
        private readonly string uid;
        private readonly Func<bool> online;
        private readonly Func<long> serverNow;
        private readonly SemaphoreSlim gate = new(1);
        private bool disposed;

        public CareService(IHouseDatabase database, string roomId, string uid, Func<bool> online, Func<long> serverNow)
        {
            this.database = database;
            path = $"rooms/{roomId}";
            this.uid = uid;
            this.online = online;
            this.serverNow = serverNow;
        }

        /// <summary>Bakımı yazar. Soğuma süresi dolmadığı için yazılmadıysa false döner.</summary>
        public Task<bool> Report(string action) => Report(action, null);

        internal Task<bool> Report(string action, string preferredVariety)
        {
            if (action == "food") action = "feed";
            if (action == null || (!Actions.ContainsKey(action) && action is not ("water" or "litter" or "bowl")))
                throw new ArgumentException("Bilinmeyen bakım türü.", nameof(action));
            return Run(() => BuildPatch(action, preferredVariety));
        }

        /// <summary>Oda kilerine başlangıç paketini (web starterPatch) bir kez verir; zaten verilmişse bir şey yazmaz.</summary>
        public Task EnsureStarterGranted() => Run(async () =>
        {
            await EnsureStarter();
            return null;
        });

        /// <summary>Kilerden bir ödül verir (web treatPatch): stok bir azalır, zincir ve keyif kaydı yazılır.</summary>
        public Task<bool> Treat(string variety) => Run(async () =>
        {
            var pantry = await EnsureStarter();
            return PantryModel.TreatPatch(pantry, variety, uid, serverNow());
        });

        private async Task<bool> Run(Func<Task<Dictionary<string, object>>> build)
        {
            await gate.WaitAsync();
            try
            {
                for (var attempt = 0; ; attempt++)
                {
                    CheckOnline();
                    var patch = await build();
                    CheckOnline();
                    if (patch == null) return false;
                    try
                    {
                        await database.Update(path, patch);
                        return true;
                    }
                    catch (Exception error) when (attempt < 2 &&
                        error.ToString().IndexOf("permission", StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        // Rules compare the previous count and consumption amount with this update.
                    }
                }
            }
            finally { gate.Release(); }
        }

        private async Task<Dictionary<string, object>> BuildPatch(string action, string preferred)
        {
            var patch = new Dictionary<string, object>();
            var slot = action == "feed" ? "food" : action;
            if (slot is "food" or "water" or "litter")
            {
                var pantry = await EnsureStarter();
                PantryModel.AddConsumption(patch, pantry, slot, preferred);
            }

            if (action is "water" or "litter" or "bowl")
            {
                var old = await database.Read($"{path}/houseCare/{action}");
                if (serverNow() - ((long?)old?["at"] ?? 0) < 60000) return null;
                patch["houseCare/" + action] = new Dictionary<string, object>
                {
                    ["at"] = HouseJson.Timestamp, ["uid"] = uid
                };
                return patch;
            }

            var profileTask = database.Read($"{path}/profiles/{uid}");
            var petTask = database.Read(path + "/pet");
            await Task.WhenAll(profileTask, petTask);
            var actor = (string)(await profileTask)?["name"];
            var pet = await petTask as JObject;
            if (string.IsNullOrEmpty(actor) || pet == null)
                throw new InvalidOperationException("Kedi veya üye profili bulunamadı.");

            // RTDB has no timestamp-plus-duration placeholder. Pet, log and deadline share a
            // numeric time calibrated by .info/serverTimeOffset and checked by the server.
            var previous = (long?)pet["updatedAt"] ?? 0;
            var now = Math.Max(previous, serverNow() - 250);
            var deadline = (long?)pet["actions"]?[action] ?? 0;
            if (action == "feed" && (long?)pet["feedCooldownMs"] != 900000) deadline -= 2700000;
            if (deadline > now) return null;

            var count = ((int?)pet["careCount"] ?? 0) + 1;
            if (count > 4000) throw new InvalidOperationException("Bakım geçmişi sınırına ulaşıldı.");
            var definition = Actions[action];
            var elapsed = Math.Max(0, now - previous) / 3600000d;
            Decay(pet, "hunger", 4, elapsed, definition);
            Decay(pet, "joy", 2, elapsed, definition);
            Decay(pet, "energy", 3, elapsed, definition);
            pet["careCount"] = count;
            pet["updatedAt"] = now;
            pet["lastActor"] = uid;
            if (pet["actions"] is not JObject) pet["actions"] = new JObject();
            pet["actions"][action] = now + definition.Cooldown;
            if (action == "feed") pet["feedCooldownMs"] = 900000;
            var eventId = count.ToString(CultureInfo.InvariantCulture);
            patch["pet"] = HouseJson.DatabaseValue(pet);
            patch["careLog/" + eventId] = new Dictionary<string, object>
            {
                ["id"] = eventId, ["actorUid"] = uid, ["actor"] = actor, ["action"] = action, ["at"] = now
            };
            patch["activity"] = new Dictionary<string, object>
            {
                ["text"] = $"{actor} kediyi {definition.Verb}!", ["actorUid"] = uid, ["at"] = now
            };
            return patch;
        }

        private async Task<JToken> EnsureStarter()
        {
            var pantry = await database.Read(path + "/pantry");
            if (pantry?["starterGranted"] != null) return pantry;
            CheckOnline();
            try { await database.Update(path, PantryModel.Starter(pantry, uid)); }
            catch (Exception error) when (error.ToString().IndexOf("permission",
                StringComparison.OrdinalIgnoreCase) >= 0)
            {
                pantry = await database.Read(path + "/pantry");
                if (pantry?["starterGranted"] == null) throw;
            }
            return await database.Read(path + "/pantry");
        }

        private static void Decay(JObject pet, string key, int hourly, double elapsed, (string Need, int Amount, long Cooldown, string Verb) action)
        {
            var value = Math.Max(0, Math.Floor(((double?)pet[key] ?? 70) - elapsed * hourly + .5));
            pet[key] = Math.Min(100, value + (action.Need == key ? action.Amount : 0));
        }

        private void CheckOnline()
        {
            if (disposed) throw new ObjectDisposedException(nameof(CareService));
            if (!online()) throw new InvalidOperationException("Bakım için internet bağlantısı gerekiyor.");
        }

        public void Dispose() => disposed = true;
    }
}
