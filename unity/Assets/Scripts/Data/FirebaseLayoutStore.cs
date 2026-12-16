using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using BizimKedimiz.Editing;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace BizimKedimiz.Data
{
    public sealed class FirebaseLayoutStore : ILayoutStore, ILayoutStoreFeedback, IStockLayoutStore, IDisposable
    {
        private readonly IHouseDatabase database;
        private readonly string path;
        private readonly string uid;
        private readonly string cacheKey;
        private readonly Func<bool> online;
        private readonly IDisposable subscription;
        private readonly SemaphoreSlim writes = new(1);
        private readonly Dictionary<string, JObject> layouts = new();
        private readonly Dictionary<string, PlacedItem> local = new();
        // Maps occupied web slots to editor identities for the lifetime of this store.
        private readonly Dictionary<string, string> slotIds = new();
        private readonly HashSet<string> issuedIds = new();
        private bool disposed;
        private bool stockSeeded, fixturesSeeded, mountedFixturesSeeded;
        private readonly Dictionary<string, string> stockRooms = new();
        private readonly HashSet<string> stockWebRooms = new();

        public void SeedStock(IReadOnlyList<PlacedItem> defaults)
        {
            foreach (var item in defaults)
            {
                stockRooms[item.id] = item.room;
                if (LayoutCodec.IsLegacyRoom(item.room)) stockWebRooms.Add(item.room);
            }
            var hasDefaults = defaults.Count > 0;
            var needsSave = false;
            if (!fixturesSeeded && hasDefaults)
            {
                if (stockSeeded)
                {
                    var fixtures = StockCatalog.FixtureDefaults().Select(item => item.id).ToHashSet();
                    defaults = defaults.Where(item => fixtures.Contains(item.id)).ToArray();
                }
                fixturesSeeded = true;
                foreach (var item in defaults)
                    if (!local.ContainsKey(item.id)) local.Add(item.id, Copy(item));
                stockSeeded = true;
                needsSave = true;
            }
            if (!mountedFixturesSeeded && hasDefaults)
            {
                var items = local.Values.ToList();
                StockCatalog.UpgradePlacements(items);
                foreach (var item in items)
                    local[item.id] = item;
                mountedFixturesSeeded = true;
                needsSave = true;
            }
            if (needsSave) SaveLocal();
            Publish();
        }

        public event Action<IReadOnlyList<PlacedItem>> Changed;
        public event Action<string> Failed;
        public IReadOnlyList<PlacedItem> Current { get; private set; } = Array.Empty<PlacedItem>();

        public FirebaseLayoutStore(IHouseDatabase database, string roomId, string uid, Func<bool> online = null)
        {
            this.database = database;
            this.uid = uid;
            this.online = online ?? (() => true);
            path = $"rooms/{roomId}";
            cacheKey = $"BizimKedimiz.VillaLayout.{uid}.{roomId}";
            LoadLocal();
            Publish();
            subscription = database.Watch(path + "/roomLayouts", Receive, error =>
            {
                if (disposed) return;
                layouts.Clear();
                Publish();
                Fail(error);
            });
        }

        public float RotationStep(string room) => LayoutCodec.IsLegacyRoom(room) ? 90f : 45f;

        public void Upsert(PlacedItem item)
        {
            if (item == null || string.IsNullOrWhiteSpace(item.id) || string.IsNullOrWhiteSpace(item.product) ||
                string.IsNullOrWhiteSpace(item.room) || !float.IsFinite(item.x) ||
                !float.IsFinite(item.z) || !float.IsFinite(item.rotY))
                throw new ArgumentException("Yerleşim öğesi eksik veya geçersiz.", nameof(item));
            _ = Mutate(item.id, Copy(item));
        }

        public void Remove(string id)
        {
            if (!string.IsNullOrWhiteSpace(id)) _ = Mutate(id, null);
        }

        private async Task Mutate(string id, PlacedItem item)
        {
            await writes.WaitAsync();
            var sourceKey = slotIds.FirstOrDefault(pair => pair.Value == id).Key;
            var parts = sourceKey?.Split(':');
            var toVilla = item != null && (!LayoutCodec.IsLegacyRoom(item.room) || StockCatalog.IsProduct(item.product));
            try
            {
                if (disposed) return;
                issuedIds.Add(id);
                if (sourceKey == null && (toVilla || item == null))
                {
                    KeepLocal(id, item, null);
                    return;
                }
                if (!online())
                {
                    const string message = "Eşya eşitlemek için internet bağlantısı gerekiyor.";
                    if (sourceKey == null && item != null) KeepLocal(id, item, message);
                    else Fail(message);
                    return;
                }

                for (var attempt = 0; ; attempt++)
                {
                    try
                    {
                        await Write(id, toVilla ? null : item, parts?[0], parts?[1]);
                        if (!disposed && toVilla) KeepLocal(id, item, null);
                        return;
                    }
                    catch (Exception error) when (attempt == 0 && !disposed &&
                        error.ToString().IndexOf("permission", StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        // A concurrent room revision or ownership change requires a fresh read.
                    }
                }
            }
            catch (Exception error)
            {
                if (!disposed && sourceKey == null && item != null) KeepLocal(id, item, error.Message);
                else Fail(error.Message);
            }
            finally
            {
                writes.Release();
            }
        }

        private async Task Write(string id, PlacedItem item, string sourceRoom, string sourceSlot)
        {
            var areas = new[] { sourceRoom, item?.room }.Where(area => area != null).Distinct().ToArray();
            var snapshots = await Task.WhenAll(areas.Select(area => database.Read(path + "/roomLayouts/" + area)));
            if (disposed) return;
            var edited = new Dictionary<string, JObject>();
            for (int i = 0; i < areas.Length; i++)
            {
                var snapshot = snapshots[i] as JObject ?? (stockWebRooms.Contains(areas[i])
                    ? new JObject { ["look"] = LegacyLayoutDefaults.Create(areas[i])["look"] }
                    : LegacyLayoutDefaults.Create(areas[i]));
                var items = new JObject();
                foreach (var entry in HouseJson.Entries(snapshot["items"]))
                    items[entry.Key] = entry.Value.DeepClone();
                edited[areas[i]] = new JObject
                {
                    ["items"] = items,
                    ["look"] = snapshot["look"]?.DeepClone(),
                    ["revision"] = ((long?)snapshot["revision"] ?? 0) + 1,
                    ["uid"] = uid
                };
            }

            var sourceItems = sourceRoom == null ? null : (JObject)edited[sourceRoom]["items"];
            var old = sourceSlot == null ? null : sourceItems?[sourceSlot];
            if (item == null && old == null) return;
            string newKey = null;
            if (item != null)
            {
                var destination = (JObject)edited[item.room]["items"];
                var slot = sourceRoom == item.room && old != null ? sourceSlot : Enumerable.Range(0, 32)
                    .Select(index => index.ToString(System.Globalization.CultureInfo.InvariantCulture))
                    .FirstOrDefault(key => !destination.ContainsKey(key));
                if (slot == null)
                {
                    Fail(Placement.Describe(PlacementIssue.RoomFull));
                    return;
                }
                var owned = LayoutCodec.IsPremium(item.product)
                    ? await database.Read($"{path}/shop/owned/{item.product}") : null;
                if (disposed) return;
                var replacement = LayoutCodec.ToWeb(item, slot, old, _ => owned != null);
                if (replacement == null)
                {
                    const string reason = "Bu yerleşim web kurallarına uymuyor.";
                    if (sourceRoom == null) KeepLocal(id, item, reason + " Eşya cihazda saklandı.");
                    else Fail(reason);
                    return;
                }
                destination[slot] = replacement;
                newKey = item.room + ":" + slot;
            }
            if (sourceItems != null && (item == null || sourceRoom != item.room))
                sourceItems.Remove(sourceSlot);

            var patch = new Dictionary<string, object>();
            foreach (var pair in edited)
            {
                var data = (Dictionary<string, object>)HouseJson.DatabaseValue(pair.Value);
                if (!((JObject)pair.Value["items"]).HasValues) data.Remove("items");
                data["at"] = HouseJson.Timestamp;
                patch["roomLayouts/" + pair.Key] = data;
            }

            // The SDK can notify listeners before Update completes.
            var oldKey = sourceRoom == null ? null : sourceRoom + ":" + sourceSlot;
            if (oldKey != null) slotIds.Remove(oldKey);
            if (newKey != null) slotIds[newKey] = id;
            try
            {
                await database.Update(path, patch);
            }
            catch
            {
                if (!disposed)
                {
                    if (newKey != null) slotIds.Remove(newKey);
                    if (oldKey != null) slotIds[oldKey] = id;
                    Publish();
                }
                throw;
            }
            if (!disposed && local.Remove(id))
            {
                SaveLocal();
                Publish();
            }
        }

        private void Receive(JToken value)
        {
            if (disposed) return;
            layouts.Clear();
            foreach (var entry in HouseJson.Entries(value))
                if (entry.Value is JObject layout) layouts[entry.Key] = layout;
            Publish();
        }

        private void Publish()
        {
            var visible = new Dictionary<string, PlacedItem>();
            var occupied = new HashSet<string>();
            foreach (var room in LegacyLayoutDefaults.Rooms.Properties())
            {
                var data = layouts.TryGetValue(room.Name, out var saved)
                    ? saved : stockWebRooms.Contains(room.Name) ? null : LegacyLayoutDefaults.Create(room.Name);
                foreach (var row in HouseJson.Entries(data?["items"]))
                {
                    var item = LayoutCodec.FromWeb(room.Name, row.Key, row.Value);
                    if (item == null) continue;
                    var key = item.id;
                    occupied.Add(key);
                    if (!slotIds.TryGetValue(key, out var id))
                    {
                        id = issuedIds.Add(key) ? key : LayoutEditSession.NewId();
                        issuedIds.Add(id);
                        slotIds[key] = id;
                    }
                    item.id = id;
                    visible[id] = item;
                }
            }
            foreach (var key in slotIds.Keys.Where(key => !occupied.Contains(key)).ToArray())
                slotIds.Remove(key);
            foreach (var entry in local)
                if (!stockRooms.TryGetValue(entry.Key, out var originalRoom) || !layouts.ContainsKey(originalRoom) ||
                    entry.Value.room != originalRoom)
                    visible[entry.Key] = Copy(entry.Value);
            Current = Array.AsReadOnly(visible.Values.ToArray());
            Changed?.Invoke(Current);
        }

        private void KeepLocal(string id, PlacedItem item, string reason)
        {
            if (item == null) local.Remove(id);
            else local[id] = item;
            SaveLocal();
            Publish();
            if (reason != null) Fail(reason);
        }

        private void LoadLocal()
        {
            try
            {
                var json = PlayerPrefs.GetString(cacheKey, "{}");
                var cache = JsonUtility.FromJson<Cache>(json);
                stockSeeded = cache?.stockSeeded ?? false;
                fixturesSeeded = cache?.fixturesSeeded ?? false;
                mountedFixturesSeeded = cache?.mountedFixturesSeeded ?? false;
                foreach (var item in cache?.items ??
                    Array.Empty<PlacedItem>())
                    if (item != null && !string.IsNullOrWhiteSpace(item.id))
                    {
                        local[item.id] = item;
                        issuedIds.Add(item.id);
                        // Older local overrides kept the original web slot ID.
                        if (LayoutCodec.IsLegacyRoom(item.room) && item.id.StartsWith(item.room + ":", StringComparison.Ordinal)
                            && LayoutCodec.IsSlot(item.id.Substring(item.room.Length + 1)))
                            slotIds[item.id] = item.id;
                    }
            }
            catch (ArgumentException error) { Debug.LogWarning(error.Message); }
        }

        private void SaveLocal()
        {
            PlayerPrefs.SetString(cacheKey, JsonUtility.ToJson(new Cache { stockSeeded = stockSeeded, fixturesSeeded = fixturesSeeded, mountedFixturesSeeded = mountedFixturesSeeded, items = local.Values.ToArray() }));
            PlayerPrefs.Save();
        }

        private void Fail(string message)
        {
            if (!disposed) Failed?.Invoke(message);
        }

        private static PlacedItem Copy(PlacedItem item) => new()
        {
            id = item.id, product = item.product, room = item.room, x = item.x, z = item.z,
            rotY = item.rotY, wall = item.wall, color = item.color, art = item.art
        };

        [Serializable]
        private sealed class Cache { public PlacedItem[] items; public bool stockSeeded, fixturesSeeded, mountedFixturesSeeded; }

        public void Dispose()
        {
            if (disposed) return;
            disposed = true;
            subscription.Dispose();
            layouts.Clear();
            local.Clear();
            slotIds.Clear();
            issuedIds.Clear();
            Current = Array.Empty<PlacedItem>();
            Changed?.Invoke(Current);
        }
    }
}
