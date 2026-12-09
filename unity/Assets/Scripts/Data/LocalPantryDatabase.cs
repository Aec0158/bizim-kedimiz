using System;
using System.Collections.Generic;
using System.Linq;
using System.IO;
using Newtonsoft.Json;
using UnityEngine;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;

namespace BizimKedimiz.Data
{
    /// <summary>
    /// Çevrimdışı evin cihazda saklanan veri kaynağı. Gerçek <see cref="CareService"/> ve
    /// <see cref="PantryStore"/> aynı yama mantığıyla bunun üstünde çalışır; ilk bakımda web'deki başlangıç
    /// paketi (starterPatch) verilir.
    /// </summary>
    public sealed class LocalPantryDatabase : IHouseDatabase
    {
        public const string RoomId = "yerel";
        public const string UserId = "ben";
        private readonly JObject root = new();
        private readonly List<(string Path, Action<JToken> Changed)> watchers = new();
        private readonly Func<long> clock;
        private readonly bool persistent;
        private const string CountKey = "bizim-cat-care-count-v1";
        private const string RoomPath = "rooms/" + RoomId;
        private readonly string savePath;

        public LocalPantryDatabase(Func<long> clock = null, bool persistent = false)
        {
            this.persistent = persistent;
            this.clock = clock ?? (() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
            if (persistent)
            {
                savePath = Path.Combine(Application.persistentDataPath, "unity-local-house.json");
                if (File.Exists(savePath))
                {
                    try
                    {
                        var saved = JObject.Parse(File.ReadAllText(savePath));
                        if (saved["pet"] is JObject && saved["pantry"] is JObject)
                        {
                            Set(RoomPath, saved);
                            return;
                        }
                    }
                    catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException)
                    {
                        Debug.LogWarning("Yerel ev kaydı okunamadı: " + error.Message);
                    }
                }
            }
            var now = this.clock();
            Set($"rooms/{RoomId}/pet", new JObject
            {
                ["hunger"] = 40, ["joy"] = 80, ["energy"] = 76, ["updatedAt"] = now, ["careCount"] = persistent ? UnityEngine.PlayerPrefs.GetInt(CountKey, 0) : 0
            });
            if (persistent)
                foreach (var slot in new[] { "character", "coat", "accessory", "toy" })
                    Set($"rooms/{RoomId}/pet/{slot}", new JValue(CatProfileStore.LocalSelection(slot)));
            Set($"rooms/{RoomId}/profiles/{UserId}", new JObject { ["name"] = "Sen" });
            // Giriş yokken de kiler boş görünmesin: web'deki başlangıç paketi hemen verilir.
            _ = Update($"rooms/{RoomId}", PantryModel.Starter(null, UserId));
        }

        /// <summary>
        /// Eski uygulamadaki odanın kedi, kiler, bakım ve mağaza bölümlerini bu cihazdaki eve yazar.
        /// Önceki kayıt "unity-local-house.json.before-import" olarak saklanır.
        /// </summary>
        public Task ImportRoom(JObject room)
        {
            if (room == null || !room.HasValues) return Task.CompletedTask;
            if (persistent && File.Exists(savePath))
            {
                try { File.Copy(savePath, savePath + ".before-import", true); }
                catch (IOException error) { Debug.LogWarning("Yerel ev yedeklenemedi: " + error.Message); }
            }
            var values = room.Properties().ToDictionary(p => p.Name, p => (object)p.Value.DeepClone());
            return Update(RoomPath, values);
        }

        /// <summary>Testler ve ekran görüntüleri için stoka ürün ekler.</summary>
        public void Grant(string variety, int amount)
        {
            var path = $"rooms/{RoomId}/pantry/stock/{variety}";
            _ = Update($"rooms/{RoomId}", new Dictionary<string, object>
            {
                [$"pantry/stock/{variety}"] = ((int?)Get(path) ?? 0) + amount
            });
        }

        public Task<JToken> Read(string path) => Task.FromResult(Get(path)?.DeepClone());

        public IDisposable Watch(string path, Action<JToken> changed, Action<string> failed)
        {
            var entry = (path, changed);
            watchers.Add(entry);
            changed(Get(path)?.DeepClone());
            return new Handle(() => watchers.Remove(entry));
        }

        public Task Update(string path, Dictionary<string, object> values)
        {
            var previous = persistent ? Get(RoomPath)?.DeepClone() : null;
            try
            {
                foreach (var pair in values)
                    Set(path + "/" + pair.Key, pair.Value == null ? null : Resolve(JToken.FromObject(pair.Value)));
                if (persistent)
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(savePath));
                    var staging = savePath + ".tmp";
                    File.WriteAllText(staging, Get(RoomPath).ToString(Formatting.None));
                    if (File.Exists(savePath)) File.Replace(staging, savePath, null);
                    else File.Move(staging, savePath);
                }
            }
            catch (Exception error)
            {
                if (persistent) Set(RoomPath, previous);
                return Task.FromException(error);
            }
            foreach (var watcher in watchers.ToArray())
                watcher.Changed(Get(watcher.Path)?.DeepClone());
            return Task.CompletedTask;
        }

        private JToken Resolve(JToken value)
        {
            if (value is JObject obj && (string)obj[".sv"] == "timestamp")
                return clock();
            if (value is JObject map)
                foreach (var property in map.Properties().ToArray())
                    property.Value = Resolve(property.Value);
            return value;
        }

        private JToken Get(string path)
        {
            JToken node = root;
            foreach (var part in path.Split('/'))
            {
                node = (node as JObject)?[part];
                if (node == null) return null;
            }
            return node;
        }

        private void Set(string path, JToken value)
        {
            var parts = path.Split('/');
            var node = root;
            for (var i = 0; i < parts.Length - 1; i++)
            {
                if (node[parts[i]] is not JObject next)
                    node[parts[i]] = next = new JObject();
                node = next;
            }
            if (value == null) node.Remove(parts[^1]);
            else node[parts[^1]] = value;
        }

        private sealed class Handle : IDisposable
        {
            private readonly Action dispose;
            public Handle(Action dispose) => this.dispose = dispose;
            public void Dispose() => dispose();
        }
    }

    /// <summary>
    /// Kiler arayüzünün kullandığı kaynak: oturum açılmışsa Firebase, değilse yerel sahte stok.
    /// </summary>
    public static class PantryAccess
    {
        private static LocalPantryDatabase localDatabase;
        private static CareService localCare;
        private static PantryStore localPantry;
        private static CatProfileStore localCats;
        public static CareService Care => HouseServices.Care ?? Local().care;
        public static CatProfileStore LocalCats { get { Local(); return localCats; } }

        /// <summary>Testler gerçek veritabanı olmadan sahte bir kaynak verebilir.</summary>
        public static IPantrySource Override { get; set; }
        public static bool IsLocal => Override == null && HouseServices.Pantry == null;
        public static IPantrySource Source => Override ?? HouseServices.Pantry ?? Local().pantry;

        private static (PantryStore pantry, CareService care) Local()
        {
            if (localPantry == null)
            {
                localDatabase = new LocalPantryDatabase(persistent: true);
                var path = "rooms/" + LocalPantryDatabase.RoomId;
                localCare = new CareService(localDatabase, LocalPantryDatabase.RoomId, LocalPantryDatabase.UserId,
                    () => true, () => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
                localPantry = new PantryStore(localDatabase, path, localCare);
                localCats = new CatProfileStore(localDatabase, LocalPantryDatabase.RoomId, LocalPantryDatabase.UserId,
                    () => true, () => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), true);
            }
            return (localPantry, localCare);
        }

        public static LocalPantryDatabase LocalDatabase
        {
            get
            {
                Local();
                return localDatabase;
            }
        }

        /// <summary>Testler için: yerel stoku sıfırlar.</summary>
        public static void ResetLocal()
        {
            localCats?.Dispose();
            localCats = null;
            localPantry?.Dispose();
            localCare?.Dispose();
            localPantry = null;
            localCare = null;
            localDatabase = null;
            Override = null;
        }

        [UnityEngine.RuntimeInitializeOnLoadMethod(UnityEngine.RuntimeInitializeLoadType.SubsystemRegistration)]
        private static void Reset() => ResetLocal();
    }
}
