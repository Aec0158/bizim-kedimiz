using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace BizimKedimiz.Data
{
    public sealed class CatOption
    {
        public string Id { get; }
        public string Title { get; }
        public int Care { get; }
        public string Owned { get; }
        public string Collection { get; }

        public CatOption(string Id, string Title, int Care = 0, string Owned = "", string Collection = "")
        {
            this.Id = Id;
            this.Title = Title;
            this.Care = Care;
            this.Owned = Owned;
            this.Collection = Collection;
        }
    }
    public sealed class CatCharacter
    {
        public readonly string Fur, Fur2, Stripe, Cream, LeftEye, RightEye, Accent, Pattern, Signature, Effect;
        public readonly float Stripes;
        public readonly string[] Costume;

        public CatCharacter(string fur, string fur2, string stripe, float stripes, string cream, string leftEye,
            string rightEye, string accent, string pattern, string signature, string effect, string[] costume)
        {
            (Fur, Fur2, Stripe, Stripes, Cream) = (fur, fur2, stripe, stripes, cream);
            (LeftEye, RightEye, Accent, Pattern) = (leftEye, rightEye, accent, pattern);
            (Signature, Effect, Costume) = (signature, effect, costume);
        }
    }

    public static partial class CatCatalog
    {
        public static readonly IReadOnlyList<CatOption> Coats = new CatOption[]
        {
            new("peach", "Turuncu tekir"), new("silver", "Beyaz", 10), new("cocoa", "Kiremit", 20),
            new("kara", "Kara", 20), new("sari", "Sarı", 10), new("lavender", "Lavanta", Owned: "coatLavender"),
            new("galaxy", "Galaksi", Owned: "coatGalaxy"), new("golden", "Altın", Owned: "pass")
        };

        public static readonly IReadOnlyList<CatOption> Accessories = new CatOption[]
        {
            new("none", "Sade"), new("bow", "Fiyonk", 5), new("crown", "Taç", 20),
            new("scarf", "Atkı", Owned: "accScarf"), new("glasses", "Gözlük", Owned: "accGlasses"),
            new("flowerCrown", "Çiçek Tacı", Owned: "accFlowerCrown"), new("goldBell", "Altın Çan", Owned: "pass")
        };

        public static readonly IReadOnlyList<CatOption> Toys = new CatOption[]
        {
            new("yarn", "Yumak"), new("ball", "Top", 5), new("mouse", "Oyuncak Fare", 15),
            new("feather", "Tüy Oltası", Owned: "toyFeather"), new("laser", "Lazer Işığı", Owned: "toyLaser")
        };

        public static IReadOnlyList<CatOption> Options(string slot) => slot switch
        {
            "character" => Characters, "coat" => Coats, "accessory" => Accessories, "toy" => Toys,
            _ => Array.Empty<CatOption>()
        };
    }

    public sealed class CatProfileStore : IDisposable
    {
        private const string LocalKey = "bizim-cat-profile-v1";
        private const long PassPeriod = 2592000000;
        private readonly IHouseDatabase database;
        private readonly string room, uid;
        private readonly Func<bool> online;
        private readonly Func<long> clock;
        private readonly List<IDisposable> subscriptions = new();
        private readonly JObject state = new();
        private bool disposed, saving;

        public CatProfileStore(IHouseDatabase database, string roomId, string uid, Func<bool> online,
            Func<long> clock, bool local = false)
        {
            this.database = database;
            this.uid = uid;
            this.online = online;
            this.clock = clock;
            IsLocal = local;
            room = "rooms/" + roomId;
            foreach (var node in new[] { "pet", "members", "shop", "elmas" })
                subscriptions.Add(database.Watch(room + "/" + node, value =>
                {
                    if (disposed || JToken.DeepEquals(state[node], value)) return;
                    if (value == null) state.Remove(node);
                    else state[node] = value.DeepClone();
                    Changed?.Invoke();
                }, error => { if (!disposed) Failed?.Invoke(error); }));
        }

        public bool IsLocal { get; }
        public event Action Changed;
        public event Action<string> Failed;
        public int CareCount => (int?)Pet?["careCount"] ?? 0;
        public JToken Pet => state["pet"] as JObject;
        public string Current(string slot)
        {
            var options = CatCatalog.Options(slot);
            var id = (string)Pet?[slot];
            foreach (var option in options)
                if (option.Id == id) return id;
            return options.Count == 0 ? null : options[0].Id;
        }

        public string LockedReason(CatOption option)
        {
            if (option.Care > CareCount) return $"{option.Care} bakım gerekli ({CareCount}/{option.Care})";
            if (option.Collection.Length > 0 &&
                !Exists(state?["elmas"]?["collections"]?[option.Collection]) &&
                !Exists(state?["elmas"]?["cats"]?[option.Id])) return "Mağazada · Premium koleksiyon";
            if (option.Owned == "pass") return HasPass() ? null : "Mağazada · Cat Pass";
            if (option.Owned.Length > 0 && !Exists(state?["shop"]?["owned"]?[option.Owned])) return "Mağazada";
            return null;
        }

        private static bool Exists(JToken value) => value != null && value.Type != JTokenType.Null;

        private bool HasPass()
        {
            bool Active(string member, bool premiumOnly)
            {
                if (string.IsNullOrEmpty(member)) return false;
                var pass = state?["elmas"]?["pass"]?[member];
                var from = pass?["from"];
                return from?.Type is JTokenType.Integer or JTokenType.Float &&
                    (double)from + PassPeriod > clock() && (!premiumOnly || (string)pass["tier"] == "premium");
            }
            return Active(uid, false) || Active((string)state?["members"]?["ownerUid"], true) ||
                Active((string)state?["members"]?["partnerUid"], true);
        }

        public async Task Select(string slot, string id)
        {
            if (disposed || !online()) throw new InvalidOperationException("Oda bağlantısı bekleniyor.");
            if (!Exists(Pet)) throw new InvalidOperationException("Kedi profili yükleniyor.");
            if (saving) throw new InvalidOperationException("Önceki seçim kaydediliyor.");
            CatOption selected = null;
            foreach (var option in CatCatalog.Options(slot))
                if (option.Id == id) selected = option;
            if (selected == null) throw new ArgumentException("Bilinmeyen kedi seçimi.");
            var reason = LockedReason(selected);
            if (reason != null) throw new InvalidOperationException(reason);
            if (Current(slot) == id) return;

            saving = true;
            try
            {
                var patch = new Dictionary<string, object> { [slot] = id };
                if (slot == "character")
                {
                    patch["characterBy"] = uid;
                    patch["characterAt"] = HouseJson.Timestamp;
                }
                await database.Update(room + "/pet", patch);
                if (IsLocal)
                {
                    PlayerPrefs.SetString(LocalKey + "." + slot, id);
                    PlayerPrefs.Save();
                }
            }
            finally { saving = false; }
        }

        internal static string LocalSelection(string slot) => PlayerPrefs.GetString(LocalKey + "." + slot,
            CatCatalog.Options(slot)[0].Id);

        public void Dispose()
        {
            disposed = true;
            foreach (var subscription in subscriptions) subscription.Dispose();
        }
    }
}
