using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace BizimKedimiz.Data
{
    /// <summary>Gönderilebilen hediye türü: ücretsiz küçük sürprizler ve mağazadan alınan stoklu hediyeler.</summary>
    public sealed class GiftKind
    {
        public string Id;
        public string Title;   // mağaza adı: "Mühürlü Mektup"
        public string Phrase;  // cümle içinde: "Mühürlü bir mektup"
        public string Icon;    // MenuIcons/icon-{Icon}
        public int Price;      // Pati Parası; ücretsiz türlerde 0
        public int Stars;      // açılması için gereken yıldız
        public string Detail;
        public bool Shop;      // true: stoktan düşer
    }

    public static class GiftCatalog
    {
        /// <summary>Eski uygulamadaki mağaza sınırı: bir üründen en fazla bu kadar stok tutulur.</summary>
        public const int MaxStock = 99;

        /// <summary>Eski uygulamadaki satın alma defteri sınırı (SHOP_LIMITS.purchases).</summary>
        public const int MaxPurchases = 5000;

        public static readonly IReadOnlyList<GiftKind> Free = new[]
        {
            new GiftKind { Id = "flower", Title = "Çiçek", Phrase = "Bir demet çiçek", Icon = "sparkle" },
            new GiftKind { Id = "tea", Title = "Çay", Phrase = "Sıcacık bir çay", Icon = "moon" },
            new GiftKind { Id = "star", Title = "Yıldız", Phrase = "Bir avuç yıldız", Icon = "star" },
            new GiftKind { Id = "hug", Title = "Sarılma", Phrase = "Kocaman bir sarılma", Icon = "heartfill" }
        };

        public static readonly IReadOnlyList<GiftKind> Shop = new[]
        {
            new GiftKind { Id = "giftLetter", Title = "Mühürlü Mektup", Phrase = "Mühürlü bir mektup", Icon = "send", Price = 20, Shop = true, Detail = "Partnerine notunla birlikte gider." },
            new GiftKind { Id = "giftRose", Title = "Kırmızı Gül", Phrase = "Kırmızı bir gül", Icon = "heart", Price = 30, Shop = true, Detail = "Tek ama özenle seçilmiş." },
            new GiftKind { Id = "giftBalloon", Title = "Kalp Balon", Phrase = "Kalpli bir balon", Icon = "cloud", Price = 35, Shop = true, Detail = "Evde partnerinin ekranında süzülür." },
            new GiftKind { Id = "giftChocolate", Title = "Çikolata Kutusu", Phrase = "Bir kutu çikolata", Icon = "store", Price = 45, Stars = 40, Shop = true, Detail = "Paylaşılması beklenir." }
        };

        public static readonly IReadOnlyList<GiftKind> All = Free.Concat(Shop).ToArray();

        public static GiftKind Get(string id) => id == null ? null : All.FirstOrDefault(kind => kind.Id == id);
    }

    public sealed class Gift
    {
        public string Sender, Recipient, Kind, Note, Lane;
        /// <summary>The key the gift is stored under; opening writes back to this same record.</summary>
        public string Key;
        public int Day;
        public long At, OpenedAt;
        public bool Opened => OpenedAt > 0;
        public string Slot => Key ?? GiftModel.SlotOfDay(Day);
    }

    /// <summary>
    /// Eski uygulamanın sharedLife.js hediye kuralları: kişi başına günde tek hediye (İstanbul günü), 14 yeniden
    /// kullanılan yuva, önceki hediye açılmadan yenisi gönderilemez. Veri <c>home/gifts/{owner|partner}/{yuva}</c>.
    /// </summary>
    public static class GiftModel
    {
        public const int NoteLimit = 160;
        public const int HistoryLimit = 6;
        private const int Slots = 14;

        public static int Period(long now) => (int)((now + 10800000L) / 86400000L);
        public static string SlotOfDay(int day) => (day % Slots).ToString();
        public static string Slot(long now) => SlotOfDay(Period(now));

        /// <summary>Gönderenin hediye şeridi: oda sahibi "owner", diğer üye "partner".</summary>
        public static string Lane(string ownerUid, string uid) => ownerUid == uid ? "owner" : "partner";

        /// <summary>Yeni hediyeyi doğrular. <paramref name="old"/> aynı yuvadaki eski kayıttır (yoksa null).</summary>
        public static Gift Prepare(string uid, string recipient, string kind, string note, long now, JToken old)
        {
            note ??= "";
            if (string.IsNullOrEmpty(uid) || uid.Length > 128 || string.IsNullOrEmpty(recipient) || recipient.Length > 128 ||
                uid == recipient || GiftCatalog.Get(kind) == null || now <= 0 || note.Trim().Length > NoteLimit)
                throw new InvalidOperationException("Hediye bilgilerini kontrol et.");
            var day = Period(now);
            var previous = old as JObject;
            var oldDay = previous?["day"]?.Type == JTokenType.Integer ? (int?)previous["day"] : null;
            var opened = previous?["openedAt"] != null && previous["openedAt"].Type != JTokenType.Null;
            if (oldDay.HasValue && !opened && oldDay.Value < day)
                throw new InvalidOperationException("Önceki sürprizin henüz açılmadı. Partnerin açınca yeniden gönderebilirsin.");
            if (oldDay.HasValue && oldDay.Value >= day)
                throw new InvalidOperationException("Bugünün sürprizini zaten gönderdin. Yarın yeniden gönderebilirsin.");
            return new Gift { Sender = uid, Recipient = recipient, Kind = kind, Note = note.Trim(), Day = day, At = now };
        }

        /// <summary>Bugün zaten hediye göndermiş mi?</summary>
        public static bool SentToday(IEnumerable<Gift> gifts, string uid, long now)
        {
            var day = Period(now);
            return gifts.Any(g => g.Sender == uid && g.Day == day);
        }

        /// <summary>Hediyenin veritabanı kaydı; <paramref name="at"/> sunucu zaman damgası olabilir.</summary>
        public static Dictionary<string, object> Record(Gift gift, object at) => new()
        {
            ["sender"] = gift.Sender, ["recipient"] = gift.Recipient, ["kind"] = gift.Kind,
            ["note"] = gift.Note ?? "", ["day"] = gift.Day, ["at"] = at
        };

        /// <summary><c>home/gifts</c> düğümünü yeniden eskiye doğru sıralı listeye çevirir; bozuk kayıtları atlar.</summary>
        public static List<Gift> List(JToken gifts)
        {
            var result = new List<Gift>();
            if (gifts is not JObject lanes) return result;
            foreach (var lane in new[] { "owner", "partner" })
            {
                foreach (var entry in HouseJson.Entries(lanes[lane]))
                {
                    if (entry.Value is not JObject g) continue;
                    var sender = g["sender"]?.Type == JTokenType.String ? (string)g["sender"] : null;
                    var recipient = g["recipient"]?.Type == JTokenType.String ? (string)g["recipient"] : null;
                    var kind = g["kind"]?.Type == JTokenType.String ? (string)g["kind"] : null;
                    if (sender == null || recipient == null || GiftCatalog.Get(kind) == null) continue;
                    if (g["day"]?.Type != JTokenType.Integer || g["at"] == null || !IsNumber(g["at"])) continue;
                    result.Add(new Gift
                    {
                        Sender = sender, Recipient = recipient, Kind = kind, Lane = lane, Key = entry.Key,
                        Note = g["note"]?.Type == JTokenType.String ? (string)g["note"] : "",
                        Day = (int)g["day"], At = (long)g["at"],
                        OpenedAt = g["openedAt"] != null && IsNumber(g["openedAt"]) ? (long)g["openedAt"] : 0
                    });
                }
            }
            return result.OrderByDescending(g => g.At).ToList();
        }

        private static bool IsNumber(JToken token) => token.Type is JTokenType.Integer or JTokenType.Float;

        /// <summary>Bana gönderilmiş, henüz açılmamış hediyeler (en yeni önce).</summary>
        public static List<Gift> Unread(IEnumerable<Gift> gifts, string uid) =>
            gifts.Where(g => g.Recipient == uid && g.Sender != uid && !g.Opened).ToList();

        /// <summary>
        /// Açma isteği için kayıt durumu: "open" (yazılabilir), "done" (zaten açılmış) ya da hata iletisi.
        /// </summary>
        public static string OpenState(JToken value, Gift gift, string uid)
        {
            var saved = value as JObject;
            if (saved == null || (int?)saved["day"] != gift.Day || (string)saved["recipient"] != uid)
                return "Hediye değişti. Listeyi yenileyip tekrar dene.";
            return saved["openedAt"] != null && saved["openedAt"].Type != JTokenType.Null ? "done" : "open";
        }

        /// <summary>Mağaza stoğu: tamsayı ve 0..99 dışındakiler 0 sayılır (eski nat() kuralı).</summary>
        public static int StockOf(JToken stock, string id)
        {
            var value = (stock as JObject)?[id];
            return value?.Type == JTokenType.Integer && (int)value >= 0 ? Math.Min(GiftCatalog.MaxStock, (int)value) : 0;
        }

        /// <summary>Satın alınabilir mi? Hata iletisini ya da null döner (eski itemStatus kuralları).</summary>
        public static string PurchaseError(GiftKind kind, int stars, int coins, int stock, int purchaseCount)
        {
            if (kind == null || !kind.Shop) return "Bu ürün satılmıyor.";
            if (stars < kind.Stars) return $"{kind.Stars} yıldızda açılır. {kind.Stars - stars} yıldız kaldı.";
            if (stock >= GiftCatalog.MaxStock) return "Stok dolu. Önce birkaçını kullanın.";
            if (purchaseCount >= GiftCatalog.MaxPurchases) return "Satın alma sınırına ulaşıldı.";
            if (coins < kind.Price) return $"{kind.Price - coins} Pati Parası eksik.";
            return null;
        }

        /// <summary>Gönderimde stoktan bir düşer; stok yoksa hata (eski giftStockPatch).</summary>
        public static int StockAfterSend(GiftKind kind, int stock)
        {
            if (kind == null || !kind.Shop) throw new InvalidOperationException("Bu ürün hediye değil.");
            if (stock < 1) throw new InvalidOperationException("Bu hediyeden stokta kalmadı.");
            return stock - 1;
        }
    }
}
