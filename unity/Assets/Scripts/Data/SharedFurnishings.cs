using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Editing;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace BizimKedimiz.Data
{
    internal sealed class SharedFurnishings : ILayoutStore, ILayoutBatchStore, ILayoutStoreFeedback, IStockLayoutStore, IDisposable
    {
        private readonly UnityWorld world;
        private readonly string room;
        private readonly string outboxKey;
        private readonly HashSet<string> rooms;
        private readonly Dictionary<string, PlacedItem> pending = new();
        private IReadOnlyList<PlacedItem> defaults = Array.Empty<PlacedItem>();
        private JToken snapshot;
        private bool busy, disposed, reportedFailure;

        public IReadOnlyList<PlacedItem> Current { get; private set; } = Array.Empty<PlacedItem>();
        public bool HasPending => pending.Count > 0;
        public event Action<IReadOnlyList<PlacedItem>> Changed;
        public event Action<string> Failed;

        internal SharedFurnishings(UnityWorld world, IEnumerable<string> rooms)
        {
            this.world = world;
            room = world.Room;
            this.rooms = rooms.ToHashSet();
            outboxKey = $"shared-furnishings-outbox-{world.UserId}-{room}";
            try
            {
                var saved = JObject.Parse(PlayerPrefs.GetString(outboxKey, "{}"));
                foreach (var (id, value) in saved)
                    pending[id] = (bool?)value["removed"] == true ? null : value.ToObject<PlacedItem>();
            }
            catch (Newtonsoft.Json.JsonException)
            {
                Debug.LogWarning("Bekleyen ortak düzen kayıtları okunamadı.");
            }
        }

        internal async Task Load()
        {
            var next = await world.ReadFurnishings(room);
            if (disposed) return;
            snapshot = next;
            Rebuild();
        }

        public float RotationStep(string roomId) => 45f;

        public void SeedStock(IReadOnlyList<PlacedItem> stock)
        {
            defaults = stock;
            Rebuild();
        }

        public void Upsert(PlacedItem item) => Apply(new Dictionary<string, PlacedItem> { [item.id] = item });
        public void Remove(string id) => Apply(new Dictionary<string, PlacedItem> { [id] = null });

        public void Apply(IReadOnlyDictionary<string, PlacedItem> edits)
        {
            foreach (var (id, item) in edits)
                pending[id] = item == null ? null : LocalLayoutStore.Clone(item);
            SaveOutbox();
            Rebuild();
            _ = Tick();
        }

        internal async Task Tick()
        {
            if (busy || disposed) return;
            busy = true;
            try
            {
                if (HasPending)
                {
                    var batch = pending.ToArray();
                    var patch = Pack(batch);
                    try
                    {
                        await world.WriteFurnishings(room, patch);
                    }
                    catch (UnityWorld.CloudError error) when (error.Code is 400 or 401 or 403)
                    {
                        if (disposed) return;
                        RemoveSent(batch);
                        Rebuild();
                        Failed?.Invoke("Ortak ev düzeni kabul edilmedi. Düzen tekrar açılabilir.");
                        return;
                    }
                    if (disposed) return;
                    snapshot = snapshot as JObject ?? new JObject();
                    foreach (var entry in patch) snapshot[entry.Key] = entry.Value.DeepClone();
                    RemoveSent(batch);
                }

                var next = await world.ReadFurnishings(room);
                if (disposed) return;
                if (!JToken.DeepEquals(next, snapshot))
                {
                    snapshot = next;
                    Rebuild();
                }
                reportedFailure = false;
            }
            catch (OperationCanceledException) { }
            catch (Exception)
            {
                if (!disposed && !reportedFailure)
                {
                    reportedFailure = true;
                    Failed?.Invoke(HasPending ? "Ortak düzen bağlantı gelince yeniden gönderilecek." : "Ortak ev bağlantısı kesildi.");
                }
            }
            finally { busy = false; }
        }

        private void RemoveSent(IEnumerable<KeyValuePair<string, PlacedItem>> batch)
        {
            foreach (var (id, item) in batch)
                if (pending.TryGetValue(id, out var latest) && ReferenceEquals(latest, item))
                    pending.Remove(id);
            SaveOutbox();
        }

        private static JObject Pack(IEnumerable<KeyValuePair<string, PlacedItem>> edits)
        {
            var result = new JObject();
            foreach (var (id, item) in edits)
                result[id] = item == null ? new JObject { ["removed"] = true } : JObject.FromObject(item);
            return result;
        }

        private void SaveOutbox()
        {
            if (HasPending) PlayerPrefs.SetString(outboxKey, Pack(pending).ToString(Newtonsoft.Json.Formatting.None));
            else PlayerPrefs.DeleteKey(outboxKey);
            PlayerPrefs.Save();
        }

        private void Rebuild()
        {
            var items = defaults.ToDictionary(item => item.id, LocalLayoutStore.Clone);
            foreach (var (id, value) in HouseJson.Entries(snapshot))
            {
                if ((bool?)value["removed"] == true) items.Remove(id);
                else
                {
                    var item = value.ToObject<PlacedItem>();
                    if (item != null && item.id == id && item.room != null && rooms.Contains(item.room) &&
                        ItemCatalog.Get(item.product) != null)
                        items[id] = item;
                }
            }
            foreach (var (id, item) in pending)
            {
                if (item == null) items.Remove(id);
                else items[id] = item;
            }
            Current = items.Values.ToArray();
            Changed?.Invoke(Current);
        }

        public void Dispose() => disposed = true;
    }
}
