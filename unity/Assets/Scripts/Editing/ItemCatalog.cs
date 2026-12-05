using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace BizimKedimiz.Editing
{
    public enum ItemKind { Floor, Wall }
    public enum AnchorKind { None, Food, Water, Litter, Bed, Tree }

    /// <summary>Katalogdaki tek bir ürün (web'deki roomCatalog.js ürün kimlikleriyle birebir aynı).</summary>
    [Serializable]
    public sealed class ItemDef
    {
        public string id, title, category, model, baseId;
        public ItemKind kind;
        /// <summary>Ayak izi ve yükseklik (metre). Model bu kutuya sığacak biçimde ölçeklenir.</summary>
        public float w, d, h;
        /// <summary>Duvar eşyası için zeminden alt kenar yüksekliği.</summary>
        public float mountY;
        public string windowWall;
        public float wallOffset, wallYaw;
        /// <summary>Model kutuya her eksende gerilir (yakın model kullanılan ürünler).</summary>
        public bool stretch;
        /// <summary>Gerçek modeli yok; en yakın model kullanılıyor.</summary>
        public bool approx;
        public bool colorable, outdoorOk, flat;
        /// <summary>İzinli oda etiketleri (herhangi biri); null = her kapalı oda.</summary>
        public string[] tags;
        public int price, stars;
        public AnchorKind anchor;
        public bool blocksCat = true;
        public string tint;

        public bool IsWall => kind == ItemKind.Wall;
        public bool Locked => price > 0 && !ItemCatalog.Owned(id);
        public bool HasModel => !string.IsNullOrEmpty(model);
        public float MaxSide => Mathf.Max(w, d, h);
        public ItemDef Clone() => (ItemDef)MemberwiseClone();
    }

    public static class ItemCatalog
    {
        public static readonly string[] Palette =
        {
            "#b2d970", "#ed9ba4", "#f5dbb8", "#a9c8db", "#b79bc9", "#edc76c",
            "#c69569", "#76523e", "#f0eadc", "#7d9d92", "#cb7c6e", "#343c4c"
        };

        public static readonly (string id, string title)[] Categories =
        {
            ("furniture", "Mobilya"), ("plants", "Bitkiler"), ("lights", "Aydınlatma"), ("textiles", "Halı & Tekstil"),
            ("decor", "Dekor"), ("art", "Tablolar"), ("fixtures", "Oda Donanımı"),
            ("kitchen", "Mutfak"), ("bath", "Banyo"), ("garden", "Bahçe")
        };

        /// <summary>Mağazadan alınmış ürünleri bildirir (veri katmanı bağlayabilir). Varsayılan: hiçbiri.</summary>
        public static Func<string, bool> OwnedProducts { get; set; }
        public static bool Owned(string id) => OwnedProducts != null && OwnedProducts(id);

        /// <summary>Plan etiketleri (docs/house-plan.json) — oda kimliği → etiketler.</summary>
        public static readonly Dictionary<string, string[]> RoomTags = new()
        {
            ["home"] = new[] { "living" }, ["feed"] = new[] { "kitchen" }, ["play"] = new[] { "play" },
            ["bath"] = new[] { "bath", "wet" }, ["entry"] = new[] { "entry" }, ["hall"] = new[] { "hall" },
            ["laundry"] = new[] { "laundry", "utility" }, ["cinema"] = new[] { "cinema" },
            ["sleep"] = new[] { "bedroom" }, ["ensuite"] = new[] { "bath", "wet" }, ["dressing"] = new[] { "dressing" },
            ["partnerA"] = new[] { "bedroom" }, ["partnerB"] = new[] { "bedroom" }, ["bath2"] = new[] { "bath", "wet" },
            ["hall_up"] = new[] { "hall" }
        };

        private static readonly string[] Wet = { "bath" }, Kitchen = { "kitchen" };
        private static List<ItemDef> all;
        private static Dictionary<string, ItemDef> index;

        public static IReadOnlyList<ItemDef> All => all ??= Build();
        public static ItemDef Get(string id)
        {
            index ??= All.ToDictionary(d => d.id);
            return id != null && index.TryGetValue(id, out var def) ? def : null;
        }
        public static IEnumerable<ItemDef> InCategory(string category) => All.Where(d => d.category == category);
        public static IEnumerable<ItemDef> NeedingSubstitute => All.Where(d => d.approx || !d.HasModel);

        public static bool AllowedIn(ItemDef def, string roomId, bool outdoor)
        {
            if (!string.IsNullOrEmpty(def.windowWall) && !def.windowWall.StartsWith(roomId + "#", StringComparison.Ordinal))
                return false;
            if (def.category == "garden")
                return outdoor && (roomId is "garden" or "frontyard" or "terrace");
            if (outdoor)
                return def.outdoorOk && !def.IsWall;
            if (def.tags == null || def.tags.Length == 0)
                return true;
            return RoomTags.TryGetValue(roomId ?? "", out var tags) && tags.Intersect(def.tags).Any();
        }

        // id, ad, kategori, w, d, h (m), BlenderKitV2 model anahtarı
        private static ItemDef F(string id, string title, string category, float w, float d, float h, string model,
            Action<ItemDef> more = null)
        {
            var def = new ItemDef { id = id, title = title, category = category, w = w, d = d, h = h, model = model, kind = ItemKind.Floor };
            more?.Invoke(def);
            return def;
        }

        private static ItemDef W(string id, string title, string category, float w, float d, float h, float mountY, string model,
            Action<ItemDef> more = null)
        {
            var def = new ItemDef { id = id, title = title, category = category, w = w, d = d, h = h, mountY = mountY, model = model, kind = ItemKind.Wall };
            more?.Invoke(def);
            return def;
        }

        private static List<ItemDef> Build()
        {
            var list = new List<ItemDef>
            {
                // — Mobilya —
                F("sofa", "Keten Kanepe", "furniture", 2.1f, .95f, .85f, "sofa", x => x.colorable = true),
                F("chair", "Okuma Koltuğu", "furniture", .85f, .85f, .9f, "chair", x => x.colorable = true),
                F("bed", "Çift Kişilik Yatak", "furniture", 1.7f, 2.1f, .9f, "bed", x => x.colorable = true),
                F("table", "Yuvarlak Sehpa", "furniture", .9f, .9f, .45f, "table"),
                F("dining", "Yemek Masası", "furniture", 1.6f, .9f, .76f, "dining"),
                F("shelf", "Kitaplık", "furniture", .9f, .35f, 1.9f, "shelf"),
                F("nightstand", "Komodin", "furniture", .5f, .4f, .55f, "nightstand"),
                F("desk", "Çalışma Masası", "furniture", 1.4f, .7f, .76f, "desk"),
                F("piano", "Piyano", "furniture", 1.5f, .65f, 1.2f, "piano"),
                F("bench", "Ahşap Dinlenme Bankı", "furniture", 1.3f, .5f, .5f, "bench", x => { x.outdoorOk = true; }),
                F("pouf", "Kadife Puf", "furniture", .6f, .6f, .4f, "pouf", x => x.colorable = true),
                F("tv", "Retro Televizyon Ünitesi", "furniture", 1.4f, .45f, 1f, "tv"),
                F("sideboard", "Kemerli Konsol", "furniture", 1.4f, .4f, .85f, "sideboard"),
                F("dresser", "Üç Çekmeceli Şifonyer", "furniture", 1f, .5f, .9f, "dresser"),
                F("linenTower", "Havlu Dolabı", "furniture", .5f, .4f, 1.6f, "linenTower", x => { x.tags = Wet; }),
                F("rockingChair", "Ahşap Sallanan Koltuk", "furniture", .7f, .9f, .95f, "rockingChair", x => { x.outdoorOk = true; x.colorable = true; }),
                F("radioStand", "Radyo Sehpası", "furniture", .5f, .4f, .7f, "radioStand"),
                F("singleBed", "Tek Kişilik Yatak", "furniture", 1f, 2f, .8f, "singleBed", x => { x.colorable = true; }),
                F("wardrobe", "Çift Kapılı Gardırop", "furniture", 1f, .55f, 2f, "wardrobe"),
                F("alarmStand", "Saatli Komodin", "furniture", .5f, .4f, .7f, "alarmStand"),
                F("barStool", "Minderli Bar Taburesi", "furniture", .4f, .4f, .7f, "barStool", x => { x.tags = Kitchen; x.colorable = true; }),
                // — Bitkiler —
                F("plant", "Yapraklı Saksı", "plants", .5f, .5f, 1.1f, "plant", x => x.outdoorOk = true),
                F("palm", "Salon Palmiyesi", "plants", .6f, .6f, 1.7f, "palm", x => { x.outdoorOk = true; }),
                F("cactus", "Kaktüs", "plants", .3f, .3f, .5f, "cactus", x => x.outdoorOk = true),
                // — Aydınlatma —
                F("lamp", "Lambader", "lights", .4f, .4f, 1.6f, "lamp", x => x.outdoorOk = true),
                F("tableLamp", "Masa Lambası", "lights", .3f, .3f, .45f, "tableLamp"),
                F("starLamp", "Yıldız Gece Lambası", "lights", .35f, .35f, .5f, "starLamp"),
                W("stringLights", "Sıcak Peri Işıkları", "lights", 1.8f, .05f, .3f, 2.1f, "stringLights"),
                // — Halı & Tekstil —
                F("rug", "Dokuma Halı", "textiles", 2.4f, 1.7f, .03f, "rug", x => { x.flat = true; x.blocksCat = false; x.colorable = true; }),
                F("cushion", "Yumuşak Kedi Yatağı", "textiles", .6f, .5f, .18f, "cushion", x => { x.anchor = AnchorKind.Bed; x.blocksCat = false; x.colorable = true; x.outdoorOk = true; }),
                F("bedThrow", "Katlı Yün Battaniye", "textiles", .8f, .5f, .08f, "bedThrow", x => { x.flat = true; x.blocksCat = false; x.colorable = true; }),
                // — Dekor —
                F("flowers", "Seramik Çiçeklik", "decor", .3f, .3f, .5f, "flowers", x => x.outdoorOk = true),
                F("catHouse", "Ahşap Kedi Evi", "decor", .7f, .7f, .6f, "catHouse", x => { x.anchor = AnchorKind.Bed; x.outdoorOk = true; }),
                F("basket", "Örgü Oyuncak Sepeti", "decor", .5f, .5f, .35f, "basket", x => { x.colorable = true; x.outdoorOk = true; }),
                F("scratchingPost", "Kedi Tırmalama Ağacı", "decor", .6f, .6f, 1.3f, "scratchingPost", x => { x.anchor = AnchorKind.Tree; x.outdoorOk = true; }),
                F("recordPlayer", "Plak Çalar", "decor", .5f, .4f, .35f, "recordPlayer"),
                F("artEasel", "Ressamın Şövalesi", "decor", .7f, .7f, 1.6f, "artEasel", x => { x.stretch = true; }),
                W("clock", "Duvar Saati", "decor", .4f, .05f, .4f, 1.9f, "clock"),
                W("spiceRack", "Baharat Rafı", "decor", 1f, .15f, .4f, 1.3f, "spiceRack", x => { x.tags = Kitchen; }),
                W("towelRail", "Havlu Askısı", "decor", .7f, .1f, .5f, 1.1f, "towelRail", x => { x.tags = Wet; }),
                W("corkboard", "Not Panosu", "decor", 1f, .05f, .7f, 1.2f, "corkboard", x => { x.stretch = true; }),
                W("wallShelf", "Ahşap Duvar Rafı", "decor", 1f, .25f, .3f, 1.4f, "wallShelf"),
                // — Tablolar —
                W("painting", "Çerçeveli Tablo", "art", .8f, .05f, .6f, 1.4f, "painting"),
                // — Oda Donanımı —
                W("window", "Perdeli Pencere", "fixtures", 1.57f, .16f, 2.5f, 0f, "window"),
                W("cabinet", "Asma Dolap", "fixtures", .9f, .35f, .7f, 1.4f, "cabinet"),
                W("mirror", "Duvar Aynası", "fixtures", .6f, .05f, .9f, 1f, "mirror"),
                W("towelShelf", "Katlı Havlu Rafı", "fixtures", .9f, .25f, .5f, 1.2f, "towelShelf", x => { x.tags = Wet; }),
                F("counter", "Mutfak Tezgâhı", "fixtures", 1.8f, .6f, .9f, "counter", x => { x.tags = Kitchen; }),
                F("fridge", "Buzdolabı", "fixtures", .7f, .7f, 1.8f, "fridge", x => { x.tags = Kitchen; }),
                F("vanity", "Lavabolu Dolap", "fixtures", 1f, .55f, .85f, "vanity", x => { x.tags = Wet; }),
                F("bath", "Küvet", "fixtures", 1.7f, .8f, .55f, "bath", x => { x.tags = Wet; x.tint = "#e9eeee"; }),
                F("food", "Mama Kabı", "fixtures", .3f, .3f, .08f, "food", x => { x.anchor = AnchorKind.Food; x.blocksCat = false; x.stretch = false; }),
                F("water", "Su Kabı", "fixtures", .3f, .3f, .08f, "water", x => { x.anchor = AnchorKind.Water; x.blocksCat = false; }),
                F("litter", "Kum Kabı", "fixtures", .6f, .45f, .45f, "litter", x => x.anchor = AnchorKind.Litter),
                F("kitchenIsland", "Hazırlık Adası", "fixtures", 1.3f, .7f, .9f, "kitchenIsland", x => { x.tags = Kitchen; }),
                F("kitchenBar", "Kahvaltı Barı", "fixtures", 1.4f, .5f, 1f, "kitchenBar", x => { x.tags = Kitchen; }),
                F("coffeeStation", "Kahve Köşesi", "fixtures", .6f, .5f, 1.2f, "coffeeStation", x => { x.tags = Kitchen; }),
                F("breakfastStation", "Çay ve Tost Köşesi", "fixtures", 1f, .5f, .9f, "breakfastStation", x => { x.tags = Kitchen; }),
                F("washer", "Çamaşır Makinesi", "fixtures", .6f, .6f, .85f, "washer", x => { x.tags = new[] { "laundry", "bath", "kitchen" }; x.tint = "#e7ecec"; }),
                F("roundShower", "Kavisli Duşakabin", "fixtures", .9f, .9f, 2.1f, "roundShower", x => { x.tags = Wet; x.tint = "#cfe0dc"; }),
                F("bathOrganizer", "Açık Banyo Rafı", "fixtures", .5f, .3f, 1.5f, "bathOrganizer", x => { x.tags = Wet; }),
            };

            // Mağaza varyantları (functions/shared/shopCatalog.js): temel ürünle aynı model, kilitli.
            Variant(list, "velvetSofa", "Kadife Kanepe", "sofa", "#8f5f8a", 160, 0);
            Variant(list, "moonLamp", "Ay Lambası", "starLamp", "#f1e3a4", 120, 0);
            Variant(list, "cloudRug", "Bulut Halı", "rug", "#dfe8f2", 90, 0);
            Variant(list, "catCastle", "Kedi Şatosu", "scratchingPost", "#c89b6d", 220, 150);
            var stock = StockCatalog.Load();
            if (stock != null) list.AddRange(stock.entries.Select(entry => entry.definition));
            return list;
        }

        private static void Variant(List<ItemDef> list, string id, string title, string baseId, string color, int price, int stars)
        {
            var b = list.First(d => d.id == baseId);
            var v = b.Clone();
            v.id = id;
            v.model = id;
            v.title = title;
            v.baseId = baseId;
            v.tint = color;
            v.price = price;
            v.stars = stars;
            list.Add(v);
        }
    }
}
