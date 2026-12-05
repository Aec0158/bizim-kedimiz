using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;

namespace BizimKedimiz.Data
{
    /// <summary>Kiler arayüzünün konuştuğu yüzey: canlı stok verisi, mama ve ödül verme.</summary>
    public interface IPantrySource
    {
        JObject Current { get; }
        event Action Changed;
        Task<bool> Feed(string preferredVariety = null);
        Task<bool> Treat(string variety);
        Task EnsureStarter();
    }

    public sealed class PantryStore : IPantrySource, IDisposable
    {
        private readonly IDisposable subscription;
        private readonly CareService care;
        private bool disposed;

        public JObject Current { get; private set; } = new();
        public event Action Changed;
        public event Action<string> Failed;

        internal PantryStore(IHouseDatabase database, string path, CareService care)
        {
            this.care = care;
            subscription = database.Watch(path + "/pantry", value =>
            {
                if (disposed) return;
                Current = value as JObject ?? new JObject();
                Changed?.Invoke();
            }, error =>
            {
                if (disposed) return;
                Current = new JObject();
                Changed?.Invoke();
                Failed?.Invoke(error);
            });
        }

        public Task<bool> Feed(string preferredVariety = null) => care.Report("feed", preferredVariety);

        public Task<bool> Treat(string variety) => care.Treat(variety);

        public Task EnsureStarter() => care.EnsureStarterGranted();

        public void Dispose()
        {
            disposed = true;
            subscription.Dispose();
            Current = new JObject();
            Changed?.Invoke();
        }
    }

    public static class PantryModel
    {
        private static PantryVariety Find(string id) => PantryCatalog.Find(id);

        public static int Amount(JToken pantry, string id) => Natural(pantry?["stock"]?[id]);

        public static int Portions(JToken pantry, string id) =>
            Find(id) is PantryVariety item ? Amount(pantry, id) / item.Portion : 0;

        public static double Fill(JToken pantry, string id) =>
            Find(id) is PantryVariety item ? Math.Clamp((double)Amount(pantry, id) / item.Capacity, 0, 1) : 0;

        public static string FormatAmount(JToken pantry, string id) =>
            Find(id) is PantryVariety item ? PantryCatalog.FormatAmount(item.Type, Amount(pantry, id)) : "";

        public static string VarietyLine(JToken pantry, string id)
        {
            var item = Find(id);
            if (item == null) return "";
            var text = FormatAmount(pantry, id);
            return item.Type == "snack" ? text : $"{text} · {Portions(pantry, id)} {item.PortionName}";
        }

        public static string ResolveVariety(JToken pantry, string slot, string preferred = null)
        {
            var available = PantryCatalog.InSlot(slot).Where(item => Portions(pantry, item.Id) > 0).ToArray();
            var active = (string)pantry?["inUse"]?[slot];
            return available.FirstOrDefault(item => item.Id == preferred)?.Id ??
                available.FirstOrDefault(item => item.Id == active)?.Id ?? available.FirstOrDefault()?.Id;
        }

        public static (string Variety, int Portions, bool Low, bool Empty) Summary(JToken pantry, string slot)
        {
            var count = PantryCatalog.InSlot(slot).Sum(item => Portions(pantry, item.Id));
            return (ResolveVariety(pantry, slot), count, count <= 3, count == 0);
        }

        public static (bool Pantry, bool Fridge) StorageAlerts(JToken pantry)
        {
            bool cabinet = false, fridge = false;
            foreach (var slot in new[] { "food", "water", "litter" })
            {
                var summary = Summary(pantry, slot);
                if (!summary.Low) continue;
                if (Find(summary.Variety)?.Fridge == true) fridge = true;
                else cabinet = true;
            }
            return (cabinet, fridge);
        }

        /// <summary>Web treatPatch: bir ödül düşer, zincir ve keyif kaydı yazılır.</summary>
        internal static Dictionary<string, object> TreatPatch(JToken pantry, string variety, string uid, long now)
        {
            if (Find(variety)?.Type != "snack") throw new InvalidOperationException("Bu ürün ödül değil.");
            var left = Amount(pantry, variety);
            if (left < 1) throw new InvalidOperationException(PantryCatalog.SlotEmpty("treat"));
            var (chain, _, joy) = NextTreat(pantry, variety, now);
            return new Dictionary<string, object>
            {
                [$"pantry/stock/{variety}"] = left - 1,
                ["pantry/treat"] = new Dictionary<string, object>
                {
                    ["variety"] = variety, ["by"] = uid, ["at"] = HouseJson.Timestamp, ["chain"] = chain, ["joy"] = joy
                }
            };
        }

        public static (int Chain, double Gain, double Joy) NextTreat(JToken pantry, string variety, long now)
        {
            const long hour = 3600000;
            var treat = pantry?["treat"];
            var at = Number(treat?["at"]);
            var joy = Number(treat?["joy"]);
            var chain = double.IsFinite(at) && now - at < 3 * hour
                ? Natural(treat?["chain"]) + 1 : 1;
            var remaining = double.IsFinite(at) && double.IsFinite(joy) && at <= now + 60000
                ? Math.Min(25, joy) * Math.Max(0, 1 - Math.Max(0, now - at) / (6 * hour)) : 0;
            var gain = (Find(variety)?.Boost ?? 0) * Math.Pow(.5, chain - 1);
            return (chain, gain, Math.Min(25, Math.Floor((remaining + gain) * 10 + .5) / 10));
        }

        internal static Dictionary<string, object> Starter(JToken pantry, string uid) => new()
        {
            ["pantry/starterGranted"] = new Dictionary<string, object> { ["by"] = uid, ["at"] = HouseJson.Timestamp },
            ["pantry/stock/dryTavuk"] = Amount(pantry, "dryTavuk") + 1500,
            ["pantry/stock/wetTavukPate"] = Amount(pantry, "wetTavukPate") + 510,
            ["pantry/stock/waterKaynak"] = Amount(pantry, "waterKaynak") + 10000,
            ["pantry/stock/litterBentonit"] = Amount(pantry, "litterBentonit") + 10000,
            ["pantry/stock/snackCubuk"] = Amount(pantry, "snackCubuk") + 5
        };

        internal static void AddConsumption(Dictionary<string, object> patch, JToken pantry, string slot, string preferred)
        {
            var id = ResolveVariety(pantry, slot, preferred);
            if (id == null) throw new InvalidOperationException(PantryCatalog.SlotEmpty(slot));
            patch[$"pantry/stock/{id}"] = Amount(pantry, id) - Find(id).Portion;
            patch[$"pantry/use/{slot}"] = new Dictionary<string, object>
            {
                ["variety"] = id,
                ["at"] = HouseJson.Timestamp
            };
            patch[$"pantry/inUse/{slot}"] = id;
        }

        private static double Number(JToken value) =>
            value?.Type is JTokenType.Integer or JTokenType.Float ? (double)value : double.NaN;

        private static int Natural(JToken value)
        {
            var number = Number(value);
            return number >= 0 && number < int.MaxValue && Math.Floor(number) == number ? (int)number : 0;
        }
    }
}
