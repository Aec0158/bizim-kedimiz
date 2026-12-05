using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace BizimKedimiz.Data
{
    public sealed class PantryType
    {
        public string Id, Title, Unit, Slot, PortionName;
        public int Portion;
    }

    public sealed class PantryVariety
    {
        public string Id, Type, Slot, Title, Color, Detail, PortionName;
        public int Portion, Capacity, Boost;
        /// <summary>Soğuk saklanan ürünler (yaş mama, kremalı ödüller) buzdolabında durur.</summary>
        public bool Fridge;
    }

    /// <summary>Web <c>functions/shared/pantryCatalog.js</c> ile aynı ürünler, Türkçe adlar ve paket boyutları.</summary>
    public static class PantryCatalog
    {
        public static readonly PantryType[] Types =
        {
            new() { Id = "dry", Title = "Kuru Mama", Unit = "g", Portion = 60, Slot = "food", PortionName = "öğün" },
            new() { Id = "wet", Title = "Yaş Mama", Unit = "g", Portion = 85, Slot = "food", PortionName = "öğün" },
            new() { Id = "snack", Title = "Özel Mamalar", Unit = "adet", Portion = 1, Slot = "treat", PortionName = "adet" },
            new() { Id = "water", Title = "Su", Unit = "ml", Portion = 500, Slot = "water", PortionName = "değişim" },
            new() { Id = "litter", Title = "Kum", Unit = "ml", Portion = 2500, Slot = "litter", PortionName = "değişim" }
        };

        private static readonly Dictionary<string, int> Largest = new()
        {
            ["dry"] = 7000, ["wet"] = 1020, ["snack"] = 30, ["water"] = 19000, ["litter"] = 20000
        };

        public static readonly PantryVariety[] Varieties =
        {
            V("dry", "dryTavuk", "Tavuklu", "#e8b04a", "Çıtır taneler, klasik tavuk tadı. Her gün için."),
            V("dry", "dryHindi", "Hindili", "#c98a5a", "Hafif ve doyurucu, hindi aromalı."),
            V("dry", "dryTon", "Ton Balıklı", "#6fa3c7", "Deniz kokulu taneler; burnu hemen havaya kalkar."),
            V("dry", "dryLight", "Light", "#8fc9b3", "Daha az yağ, aynı mutlu mırıltı."),
            V("dry", "drySomon", "Somonlu", "#f08a6c", "Somonlu, parlak tüy dostu taneler."),
            V("dry", "dryKisir", "Kısırlaştırılmış", "#9bb7a3", "Kısır kediler için dengeli tarif."),
            V("dry", "dryTuy", "Tüy Yumağı Kontrol", "#b9a3d6", "Lifli taneler; tüy yumağına güle güle."),
            V("dry", "dryKuzu", "Kuzulu", "#b06d5a", "Hassas mideler için yumuşak kuzu tadı."),
            V("dry", "dryYavru", "Yavru", "#f2a7b8", "Minik dişler için küçük, süt kokulu taneler."),
            V("dry", "dryOrdek", "Ördekli", "#7a8f4e", "Gurme seçki: ördekli, çıtır ve kokulu."),
            V("wet", "wetTavukPate", "Tavuklu Pate", "#f2c79a", "Yumuşacık pate, tek poşette tam öğün.", true),
            V("wet", "wetHindiJole", "Hindi Jöleli", "#d9a066", "Parıl parıl jöle içinde hindi parçaları.", true),
            V("wet", "wetSomon", "Somon Parçacıklı", "#f3967a", "Sulu somon parçacıkları; tabak yalanır.", true),
            V("wet", "wetKuzuSos", "Kuzu Soslu", "#a86a5c", "Koyu soslu kuzu, kış akşamı gibi.", true),
            V("wet", "wetTonKarides", "Ton & Karides", "#e98b8b", "Ton ve karides, bayram sofrası.", true),
            V("snack", "snackCubuk", "Ödül Çubuğu", "#d4955b", "Çiğnemesi keyifli, küçük bir ödül.", false, 6),
            V("snack", "snackTon", "Ton Balığı Gevreği", "#7fb2d4", "İncecik ton gevrekleri, avuçtan yenir.", false, 7),
            V("snack", "snackKrema", "Krema Ödül", "#f4e1c1", "Tüpten yalanan kremamsı ödül.", true, 8),
            V("snack", "snackTavuk", "Kurutulmuş Tavuk", "#c98b5e", "Fırınlanmış tavuk şeritleri.", false, 8),
            V("snack", "snackKediOtu", "Kedi Otu", "#86b86a", "Taze kedi otu; birkaç dakikalık çılgınlık.", true, 10),
            V("snack", "snackKek", "Doğum Günü Keki", "#f29fb5", "Özel günler için kedi dostu minik kek.", true, 15),
            V("water", "waterKaynak", "Kaynak Suyu", "#8cc8ea", "Dağdan gelmiş gibi serin ve taze."),
            V("water", "waterFiltre", "Filtrelenmiş Su", "#a9d8e8", "Süzülmüş, berrak, tadı yumuşak."),
            V("water", "waterMineral", "Mineralli Su", "#7fb7c9", "Hafif mineralli, kediler için dengeli."),
            V("litter", "litterBentonit", "Bentonit Topaklanan", "#cbbba0", "Sıkı topaklanır, kolay temizlenir."),
            V("litter", "litterCam", "Çam Pelet", "#b08a5a", "Çam kokulu doğal peletler."),
            V("litter", "litterTofu", "Tofu (bitkisel)", "#e3d4a6", "Bitkisel, tozsuz ve hafif."),
            V("litter", "litterSilika", "Silika Kristal", "#d6e4f0", "Koku hapseden şeffaf kristaller.")
        };

        private static PantryVariety V(string type, string id, string title, string color, string detail,
            bool fridge = false, int boost = 0)
        {
            var t = Types.First(x => x.Id == type);
            return new PantryVariety
            {
                Id = id, Type = type, Slot = t.Slot, Title = title, Color = color, Detail = detail,
                Portion = t.Portion, PortionName = t.PortionName, Capacity = type == "snack" ? 30 : Largest[type],
                Fridge = fridge, Boost = boost
            };
        }

        public static PantryVariety Find(string id) => Varieties.FirstOrDefault(v => v.Id == id);
        public static PantryType TypeOf(string id) => Types.FirstOrDefault(t => t.Id == id);
        public static IEnumerable<PantryVariety> InSlot(string slot) => Varieties.Where(v => v.Slot == slot);

        /// <summary>Alt çubukta görünen sıra: mama, ödül, su, kum.</summary>
        public static readonly string[] Slots = { "food", "treat", "water", "litter" };

        public static string SlotLabel(string slot) => slot switch
        {
            "food" => "Mama", "treat" => "Ödül", "water" => "Su", _ => "Kum"
        };

        public static string SlotEmpty(string slot) => slot switch
        {
            "food" => "Mama bitti! Kilere uğrayıp mama alalım.",
            "water" => "Su bitti! Kilerden su alalım.",
            "litter" => "Kum bitti! Kilerden kum alalım.",
            _ => "Ödül kalmadı. Kilerden alabilirsin."
        };

        private static string Number(double value) =>
            value.ToString("0.##", CultureInfo.InvariantCulture).Replace('.', ',');

        public static string FormatAmount(string type, int amount)
        {
            if (type == "snack") return amount + " adet";
            if (type is "water" or "litter")
                return amount >= 1000 ? Number(amount / 1000d) + " L" : amount + " ml";
            return amount >= 1000 ? Number(amount / 1000d) + " kg" : amount + " g";
        }
    }
}
