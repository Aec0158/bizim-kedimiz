using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace BizimKedimiz.Decor
{
    /// <summary>Bir odanın yüzeyleri (eski uygulamanın roomLayouts/{oda}/look şeması).</summary>
    [Serializable]
    public sealed class RoomLook
    {
        public string wallpaper = "plain", wall = "#f6efdb", floor = "oak", floorColor = "#c69569", background = "#e8cbb0";

        public RoomLook Clone() => (RoomLook)MemberwiseClone();

        public bool SameAs(RoomLook other) => other != null && wallpaper == other.wallpaper &&
            string.Equals(wall, other.wall, StringComparison.OrdinalIgnoreCase) && floor == other.floor &&
            string.Equals(floorColor, other.floorColor, StringComparison.OrdinalIgnoreCase) &&
            string.Equals(background, other.background, StringComparison.OrdinalIgnoreCase);

        /// <summary>Bilinmeyen alanları güvenli değerlere çeker; tamamen bozuksa null döner.</summary>
        public static RoomLook Sanitize(string wallpaper, string wall, string floor, string floorColor, string background)
        {
            if (!DecorCatalog.IsColor(wall) && !DecorCatalog.IsColor(floorColor)) return null;
            var defaults = new RoomLook();
            return new RoomLook
            {
                wallpaper = DecorCatalog.Wallpaper(wallpaper) != null ? wallpaper : "plain",
                wall = DecorCatalog.IsColor(wall) ? wall.ToLowerInvariant() : defaults.wall,
                floor = DecorCatalog.Floors.Any(f => f.Id == floor) ? floor : defaults.floor,
                floorColor = DecorCatalog.IsColor(floorColor) ? floorColor.ToLowerInvariant() : defaults.floorColor,
                background = DecorCatalog.IsColor(background) ? background.ToLowerInvariant() : defaults.background
            };
        }
    }

    public sealed class WallpaperDef
    {
        public string Id, Title, ShopId;
        public int Price, Stars;
        public bool Free => ShopId == null;
    }

    public sealed class FloorDef { public string Id, Title; }

    /// <summary>Mağazada Pati Parası ile satılan görünüm ürünleri (functions/shared/shopCatalog.js).</summary>
    public sealed class DecorOffer
    {
        public string Id, Title, Detail, Kind, Value, Color;
        public int Price, Stars;
    }

    public sealed class Artwork
    {
        public string Id, Title, Artist, Collection, Credit, Source;
        /// <summary>Genişlik / yükseklik.</summary>
        public float Aspect;
    }

    public sealed class RoomCollection
    {
        public string Id, Title, Icon, Wall, Floor, FloorColor, Background, Fabric, Plant, Wallpaper;
        public int Stars;
        public string[] Extras;
        /// <summary>Odaya göre önerilen tablo; boşsa tablo önerilmez.</summary>
        public Func<string, int, string> ArtFor;

        public RoomLook Look => new()
        {
            wallpaper = Wallpaper, wall = Wall, floor = Floor, floorColor = FloorColor, background = Background
        };
    }

    public static class DecorCatalog
    {
        private static readonly Regex Hex = new(@"\A#[0-9a-fA-F]{6}\z");
        public static bool IsColor(string value) => value != null && Hex.IsMatch(value);

        /// <summary>Duvar, zemin ve dış fon için ortak renk paleti (eski uygulamanın COLORS listesi).</summary>
        public static readonly string[] Colors =
        {
            "#f6efdb", "#f0eadc", "#f5dbb8", "#e1edc9", "#a9c8db", "#c4d5e5", "#b79bc9", "#ed9ba4",
            "#edc76c", "#b2d970", "#7d9d92", "#cb7c6e", "#c69569", "#76523e", "#343c4c", "#e8cbb0"
        };

        public const string ThemeBackground = "#e8cbb0";

        public static readonly IReadOnlyList<WallpaperDef> Wallpapers = new[]
        {
            new WallpaperDef { Id = "plain", Title = "Sade" },
            new WallpaperDef { Id = "panels", Title = "Keten çizgiler" },
            new WallpaperDef { Id = "dots", Title = "Puantiyeler" },
            new WallpaperDef { Id = "stars", Title = "Yıldızlar" },
            new WallpaperDef { Id = "bricks", Title = "Tuğla" },
            new WallpaperDef { Id = "hearts", Title = "Kalpli Duvar Kâğıdı", ShopId = "wallHearts", Price = 80 },
            new WallpaperDef { Id = "waves", Title = "Dalgalı Duvar Kâğıdı", ShopId = "wallWaves", Price = 80, Stars = 80 },
        };

        public static WallpaperDef Wallpaper(string id) => Wallpapers.FirstOrDefault(w => w.Id == id);

        public static readonly IReadOnlyList<FloorDef> Floors = new[]
        {
            new FloorDef { Id = "oak", Title = "Açık parke" },
            new FloorDef { Id = "walnut", Title = "Ceviz parke" },
            new FloorDef { Id = "stone", Title = "Karo" },
        };

        public static readonly IReadOnlyList<DecorOffer> Offers = new[]
        {
            new DecorOffer { Id = "coatLavender", Kind = "coat", Value = "lavender", Title = "Lavanta Tüy", Price = 150, Color = "#b9a3d6",
                Detail = "Masalsı açık mor tüy rengi." },
            new DecorOffer { Id = "coatGalaxy", Kind = "coat", Value = "galaxy", Title = "Yıldızlı Gece Tüyü", Price = 250, Stars = 200, Color = "#2f3a63",
                Detail = "Koyu lacivert, üstünde minik yıldızlar." },
            new DecorOffer { Id = "wallHearts", Kind = "wallpaper", Value = "hearts", Title = "Kalpli Duvar Kâğıdı", Price = 80, Color = "#ed9ba4",
                Detail = "Bütün odalarda seçilebilir yeni desen." },
            new DecorOffer { Id = "wallWaves", Kind = "wallpaper", Value = "waves", Title = "Dalgalı Duvar Kâğıdı", Price = 80, Stars = 80, Color = "#a9c8db",
                Detail = "Sakin, deniz kenarı havası." },
        };

        public static DecorOffer Offer(string id) => Offers.FirstOrDefault(o => o.Id == id);

        private static readonly string[] PrinceScenes = { "journey", "comet", "garden", "baobab" };

        public static readonly IReadOnlyList<Artwork> Artworks = new[]
        {
            Prince("home", "Tilkiyle Dostluk"), Prince("sleep", "B-612 ve Yıldızlar"), Prince("feed", "Biricik Gül"),
            Prince("bath", "Gün Batımı"), Prince("journey", "Yıldızlara Yolculuk"), Prince("garden", "Güller Bahçesi"),
            Prince("comet", "Kayan Yıldız"), Prince("baobab", "Baobab ve Gezegen"),
            new Artwork { Id = "classic-mona", Title = "Mona Lisa", Artist = "Leonardo da Vinci", Collection = "Klasikler",
                Aspect = 1692f / 2560, Credit = "Kamu malı · Wikimedia Commons / Louvre",
                Source = "https://commons.wikimedia.org/wiki/File:Mona_Lisa.jpg" },
            new Artwork { Id = "classic-pearl", Title = "İnci Küpeli Kız", Artist = "Johannes Vermeer", Collection = "Klasikler",
                Aspect = 2187f / 2560, Credit = "Kamu malı · Wikimedia Commons / Mauritshuis",
                Source = "https://commons.wikimedia.org/wiki/File:Meisje_met_de_parel.jpg" },
            new Artwork { Id = "classic-wave", Title = "Kanagawa Açıklarında Büyük Dalga", Artist = "Hokusai’den reprodüksiyon",
                Collection = "Klasikler", Aspect = 2560f / 1766, Credit = "Kamu malı · Wikimedia Commons",
                Source = "https://commons.wikimedia.org/wiki/File:The_Great_Wave_off_Kanagawa.jpg" },
            new Artwork { Id = "poly-silhouette", Title = "Mavi Siluet", Artist = "CreativeTrio", Collection = "Poly Pizza",
                Aspect = 272f / 382, Credit = "CC0 1.0 · Poly Pizza", Source = "https://poly.pizza/m/Pi6oReAizt" },
            Home("terrace", "Akşam Terası"), Home("moon", "Ayın Sessizliği"), Home("citrus", "Limonlu Natürmort"),
            Home("tide", "Kıyının Buluşması"),
        };

        private static Artwork Prince(string scene, string title) => new()
        {
            Id = "prince-" + scene, Title = title, Collection = "Küçük Prens", Aspect = 1.6f,
            Credit = "Bizim Kedimiz için özgün Küçük Prens esinli çizim"
        };

        private static Artwork Home(string id, string title) => new()
        {
            Id = "home-" + id, Title = title, Collection = "Evden Manzaralar", Aspect = 1.6f,
            Credit = "Bizim Kedimiz için özgün çizim"
        };

        public static Artwork Art(string id) => Artworks.FirstOrDefault(a => a.Id == id);

        /// <summary>Kayıtlı eseri olmayan tablo için kimliğinden kararlı bir eser seçer.</summary>
        public static Artwork ArtFor(string art, string itemId)
        {
            var known = Art(art);
            if (known != null) return known;
            unchecked
            {
                uint hash = 2166136261;
                foreach (var c in itemId ?? "")
                    hash = (hash ^ c) * 16777619;
                return Artworks[(int)(hash % (uint)Artworks.Count)];
            }
        }

        public static string NextArt(string current)
        {
            var index = Artworks.ToList().FindIndex(a => a.Id == current);
            return Artworks[(index + 1) % Artworks.Count].Id;
        }

        /// <summary>Eski dört odanın web karşılığı; diğer villa odaları sıraya göre eşlenir.</summary>
        private static string LegacyRoomKey(string room, int index) => room switch
        {
            "home" or "sleep" or "feed" or "bath" => room,
            _ => new[] { "home", "sleep", "feed", "bath" }[Math.Abs(index) % 4]
        };

        public static readonly IReadOnlyList<RoomCollection> Collections = new[]
        {
            new RoomCollection { Id = "cozy", Title = "Sıcak Keten", Icon = "heart", Stars = 0, Wall = "#f6efdb", Floor = "oak",
                FloorColor = "#c69569", Background = "#df7c83", Fabric = "#ed9ba4", Plant = "#b2d970", Wallpaper = "panels",
                Extras = new[] { "basket", "pouf" } },
            new RoomCollection { Id = "sage", Title = "Botanik Ev", Icon = "sparkle", Stars = 30, Wall = "#e1edc9", Floor = "oak",
                FloorColor = "#c69569", Background = "#7d9d92", Fabric = "#7d9d92", Plant = "#b2d970", Wallpaper = "dots",
                Extras = new[] { "bench", "basket" } },
            new RoomCollection { Id = "prince", Title = "B-612 Gecesi", Icon = "moon", Stars = 80, Wall = "#a9c8db", Floor = "walnut",
                FloorColor = "#76523e", Background = "#343c4c", Fabric = "#edc76c", Plant = "#7d9d92", Wallpaper = "stars",
                Extras = new[] { "starLamp", "scratchingPost" },
                ArtFor = (room, index) => "prince-" + (room switch
                {
                    "home" => "journey", "sleep" => "comet", "feed" => "garden", "bath" => "baobab",
                    _ => PrinceScenes[Math.Abs(index) % PrinceScenes.Length]
                }) },
            new RoomCollection { Id = "gallery", Title = "Klasik Galeri", Icon = "images", Stars = 140, Wall = "#f0eadc", Floor = "walnut",
                FloorColor = "#76523e", Background = "#76523e", Fabric = "#b79bc9", Plant = "#7d9d92", Wallpaper = "plain",
                Extras = new[] { "bench", "tv" },
                ArtFor = (room, index) => LegacyRoomKey(room, index) switch
                {
                    "sleep" => "classic-pearl", "feed" => "classic-mona", _ => "classic-wave"
                } },
            new RoomCollection { Id = "autumn", Title = "Sonbahar Akşamı", Icon = "star", Stars = 220, Wall = "#f5dbb8", Floor = "walnut",
                FloorColor = "#76523e", Background = "#cb7c6e", Fabric = "#cb7c6e", Plant = "#edc76c", Wallpaper = "bricks",
                Extras = new[] { "pouf", "basket" } },
            new RoomCollection { Id = "winter", Title = "Kış Masalı", Icon = "cloud", Stars = 320, Wall = "#f0eadc", Floor = "stone",
                FloorColor = "#a9c8db", Background = "#a9c8db", Fabric = "#a9c8db", Plant = "#7d9d92", Wallpaper = "stars",
                Extras = new[] { "starLamp", "basket" } },
        };

        public static RoomCollection Collection(string id) => Collections.FirstOrDefault(c => c.Id == id);

        /// <summary>Koleksiyonda kumaş rengi alan ürünler (homeExperience.js collectionLayout).</summary>
        public static readonly string[] FabricProducts = { "sofa", "chair", "bed", "rug", "cushion", "lamp", "pouf", "singleBed", "bedThrow", "rockingChair", "velvetSofa", "cloudRug" };
        public static readonly string[] PlantProducts = { "plant", "palm", "cactus" };

        /// <summary>Eski dört odanın web varsayılanı (LegacyLayoutDefaults ile aynı). Diğer odaların varsayılanı yok.</summary>
        public static RoomLook LegacyDefault(string room) => room switch
        {
            "home" or "sleep" => new RoomLook { wallpaper = "panels", wall = "#f6efdb", floor = "oak", floorColor = "#c69569", background = ThemeBackground },
            "feed" => new RoomLook { wallpaper = "panels", wall = "#f6efdb", floor = "stone", floorColor = "#e6d6b9", background = ThemeBackground },
            "bath" => new RoomLook { wallpaper = "panels", wall = "#f6efdb", floor = "stone", floorColor = "#a9c8db", background = ThemeBackground },
            _ => null
        };

        private static bool Same(string a, string b) => string.Equals(a, b, StringComparison.OrdinalIgnoreCase);

        /// <summary>
        /// Hangi yüzeyler villanın kendi kaplamasından farklı çizilecek. Başlangıç değerine (eski odalarda web
        /// varsayılanı) eşit kalan yüzey evin kendi 3B kaplamasıyla görünür; böylece taşınan eski odalar kendiliğinden değişmez.
        /// </summary>
        public static (bool Wall, bool Floor, bool Background) Custom(string room, RoomLook look)
        {
            if (look == null) return (false, false, false);
            var baseline = Starting(room, null);
            return (look.wallpaper != baseline.wallpaper || !Same(look.wall, baseline.wall),
                look.floor != baseline.floor || !Same(look.floorColor, baseline.floorColor),
                !Same(look.background, baseline.background));
        }

        /// <summary>Duvarı evin kendi kaplamasına döndürür (diğer yüzeyler korunur).</summary>
        public static RoomLook OriginalWall(string room, RoomLook look)
        {
            var next = (look ?? Starting(room, null)).Clone();
            var baseline = Starting(room, null);
            next.wallpaper = baseline.wallpaper;
            next.wall = baseline.wall;
            return next;
        }

        public static RoomLook OriginalFloor(string room, RoomLook look)
        {
            var next = (look ?? Starting(room, null)).Clone();
            var baseline = Starting(room, null);
            next.floor = baseline.floor;
            next.floorColor = baseline.floorColor;
            return next;
        }

        /// <summary>Kaplama sıfırlanınca yazılacak değer: eski odalar için web varsayılanı, diğerleri için kayıt silinir.</summary>
        public static RoomLook ResetValue(string room) => LegacyDefault(room);

        /// <summary>Düzenleyicide başlangıç değeri: kayıtlı kaplama ya da evin kendi kaplamasına yakın bir öneri.</summary>
        public static RoomLook Starting(string room, RoomLook saved) =>
            saved?.Clone() ?? LegacyDefault(room) ?? new RoomLook();
    }
}
