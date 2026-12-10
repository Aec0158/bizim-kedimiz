using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace BizimKedimiz.Human
{
    /// <summary>
    /// Bir üyenin insan karakteri. avatars/{uid}/human altında saklanır; eski uygulamanın düz alanları
    /// (hair, top, skin…) yanında durur, böylece eski kayıtlar da bu modele çevrilebilir.
    /// </summary>
    [Serializable]
    public sealed class HumanLook
    {
        // Makrolar (0–1, MakeHuman ölçeği). Yaş 0 → 25, 1 → 64 yaş.
        public float Gender, Age = 0.1f, Muscle = 0.5f, Weight = 0.5f, Height = 0.5f, Proportions = 0.5f, Cup = 0.5f, Firmness = 0.5f;
        public float African = 0.15f, Asian = 0.15f, Caucasian = 0.7f;
        public string HeadShape = "none";
        public float HeadShapeAmount = 0.5f;
        public Dictionary<string, float> Sliders = new();

        public string Skin = "light";
        public string Eyes = "brown";
        public string Brows = "eyebrow010", Lashes = "eyelashes01";
        public string Hair = "toigo_blunt_bob", HairColor = "#4a2f27", BrowColor = "";
        public string Beard = "";
        public string Top = "joepal_crude_t_shirt_female", TopColor = "", Bottom = "punkduck_female_tight_jeans", BottomColor = "";
        public string Dress = "", DressColor = "", Shoes = "punkduck_comfortable_sneakers", ShoesColor = "";
        public string Hat = "", HatColor = "", Glasses = "";
        public string Expression = "smile";

        public bool Male => Gender >= 0.5f;
        public float Years => 25 + Age * 39;

        public HumanLook Clone() => FromJson(ToJson());

        // ---------- Cilt tonları: doku + renk çarpanı ----------
        public static readonly (string Id, string Name, string Texture, string Tint)[] Skins =
        {
            ("porcelain", "Porselen", "caucasian", "#fff4ee"), ("light", "Açık", "caucasian", "#ffffff"),
            ("peach", "Şeftali", "caucasian", "#f6dccb"), ("warm", "Sıcak bej", "asian", "#ffffff"),
            ("olive", "Zeytin", "asian", "#e2c7a6"), ("tan", "Bronz", "asian", "#c99a74"),
            ("caramel", "Karamel", "african", "#ffe0c4"), ("brown", "Kahve", "african", "#ffffff"),
            ("deep", "Kakao", "african", "#c9a089"),
        };

        public static readonly (string Id, string Name, string Hex)[] HairColors =
        {
            ("black", "Siyah", "#1d1a1c"), ("darkbrown", "Koyu kahve", "#3a261f"), ("chestnut", "Kestane", "#5b3a2e"),
            ("brown", "Kahve", "#6f4a33"), ("auburn", "Kızıl kahve", "#8a4630"), ("ginger", "Bakır", "#b5602f"),
            ("honey", "Bal", "#b98a52"), ("golden", "Altın", "#d2a66a"), ("blonde", "Sarı", "#e0c48e"),
            ("platinum", "Platin", "#ece2cf"), ("silver", "Gümüş", "#b8b4b3"), ("gray", "Kır", "#8d8985"),
            ("cherry", "Vişne", "#7a2638"), ("pink", "Pembe", "#e29bb4"), ("lavender", "Lavanta", "#9a85b5"),
            ("sky", "Mavi", "#86aed8"), ("mint", "Nane", "#93cbb5"), ("navy", "Gece mavisi", "#2f3c66"),
        };

        public static readonly (string Id, string Name, string Hex)[] ClothColors =
        {
            ("", "Kendi rengi", ""), ("#f4efe6", "Beyaz", "#f4efe6"), ("#1f1d22", "Siyah", "#1f1d22"), ("#5c5a62", "Füme", "#5c5a62"),
            ("#a4a2a8", "Gri", "#a4a2a8"), ("#e6d8be", "Krem", "#e6d8be"), ("#b7a18b", "Bej", "#b7a18b"), ("#7a5a43", "Kahve", "#7a5a43"),
            ("#af6976", "Gül kurusu", "#af6976"), ("#c7384a", "Kırmızı", "#c7384a"), ("#8b4a68", "Böğürtlen", "#8b4a68"),
            ("#e08a72", "Mercan", "#e08a72"), ("#efb898", "Şeftali", "#efb898"), ("#e3a6b4", "Pembe", "#e3a6b4"),
            ("#d2a24c", "Hardal", "#d2a24c"), ("#f1dc94", "Tereyağı", "#f1dc94"), ("#7d9b80", "Adaçayı", "#7d9b80"),
            ("#3f6b4f", "Zümrüt", "#3f6b4f"), ("#a6d4bf", "Nane", "#a6d4bf"), ("#88a9bf", "Gök mavisi", "#88a9bf"),
            ("#3f5f9e", "Kot mavisi", "#3f5f9e"), ("#2b3552", "Lacivert", "#2b3552"), ("#a994bd", "Leylak", "#a994bd"),
            ("#6a4a8a", "Mor", "#6a4a8a"),
        };

        public static readonly (string Id, string Name)[] Expressions =
        {
            ("smile", "Gülümseyen"), ("calm", "Sakin"), ("grin", "Kahkaha"), ("shy", "Utangaç"), ("curious", "Meraklı"),
            ("pout", "Dudak büzen"), ("serious", "Ciddi"), ("sleepy", "Uykulu"),
        };

        public static readonly string[] EyeColors = { "brown", "brownlight", "green", "bluegreen", "blue", "lightblue", "deepblue", "grey", "ice" };
        public static readonly string[] EyeNames = { "Kahve", "Ela", "Yeşil", "Deniz", "Mavi", "Açık mavi", "Koyu mavi", "Gri", "Buz" };

        public (string Texture, Color Tint) SkinMaterial()
        {
            var skin = Skins.FirstOrDefault(s => s.Id == Skin);
            if (skin.Id == null) skin = Skins[1];
            var texture = $"skin_young_{skin.Texture}_{(Male ? "male" : "female")}";
            return (texture, ParseColor(skin.Tint, Color.white));
        }

        public static Color ParseColor(string hex, Color fallback) =>
            !string.IsNullOrEmpty(hex) && ColorUtility.TryParseHtmlString(hex, out var c) ? c : fallback;

        // ---------- Hedef yığını ----------

        private static readonly Dictionary<string, (float Lowest, float Highest, string Low, string High)[]> Macro = new()
        {
            ["gender"] = new[] { (-0.01f, 1.01f, "female", "male") },
            ["age"] = new[] { (-0.01f, 0.1874998f, "baby", "child"), (0.1874999f, 0.49998f, "child", "young"), (0.49999f, 1.01f, "young", "old") },
            ["muscle"] = new[] { (-0.01f, 0.49998f, "minmuscle", "averagemuscle"), (0.49999f, 1.01f, "averagemuscle", "maxmuscle") },
            ["weight"] = new[] { (-0.01f, 0.49998f, "minweight", "averageweight"), (0.49999f, 1.01f, "averageweight", "maxweight") },
            ["proportions"] = new[] { (-0.01f, 0.4999f, "uncommonproportions", ""), (0.5f, 1.01f, "", "idealproportions") },
            ["height"] = new[] { (-0.01f, 0.49f, "minheight", ""), (0.51f, 1.01f, "", "maxheight") },
            ["cupsize"] = new[] { (-0.01f, 0.49998f, "mincup", "averagecup"), (0.49999f, 1.01f, "averagecup", "maxcup") },
            ["firmness"] = new[] { (-0.01f, 0.4998f, "minfirmness", "averagefirmness"), (0.4999f, 1.01f, "averagefirmness", "maxfirmness") },
        };

        private static List<(string Name, float Weight)> Components(string macro, float value)
        {
            var list = new List<(string, float)>();
            foreach (var (lowest, highest, low, high) in Macro[macro])
            {
                if (value <= lowest || value >= highest) continue;
                var t = (value - lowest) / (highest - lowest);
                if (low != "") list.Add((low, (float)Math.Round(1 - t, 4)));
                if (high != "") list.Add((high, (float)Math.Round(t, 4)));
            }
            return list;
        }

        /// <summary>MakeHuman'ın makro hedef hesabı (mpfb TargetService ile aynı).</summary>
        public List<(string Name, float Weight)> MacroTargets()
        {
            const float cutoff = 0.01f;
            var gender = Components("gender", Mathf.Clamp01(Gender));
            var age = Components("age", 0.5f + Mathf.Clamp01(Age) * 0.3f);
            var muscle = Components("muscle", Mathf.Clamp01(Muscle));
            var weight = Components("weight", Mathf.Clamp01(Weight));
            var proportions = Components("proportions", Mathf.Clamp01(Proportions));
            var height = Components("height", Mathf.Clamp01(Height));
            var cup = Components("cupsize", Mathf.Clamp01(Cup));
            var firm = Components("firmness", Mathf.Clamp01(Firmness));
            var result = new List<(string, float)>();
            var total = Mathf.Max(0.001f, African + Asian + Caucasian);
            foreach (var (race, share) in new[] { ("african", African / total), ("asian", Asian / total), ("caucasian", Caucasian / total) })
                if (share > 0.0001f)
                    foreach (var a in age) foreach (var g in gender)
                    {
                        var w = share * g.Weight * a.Weight;
                        if (w > cutoff) result.Add(($"macrodetails/{race}-{g.Name}-{a.Name}", w));
                    }
            foreach (var g in gender) foreach (var a in age) foreach (var m in muscle) foreach (var wt in weight)
            {
                var w = g.Weight * a.Weight * m.Weight * wt.Weight;
                if (w > cutoff) result.Add(($"macrodetails/universal-{g.Name}-{a.Name}-{m.Name}-{wt.Name}", w));
                foreach (var h in height)
                    if (w * h.Weight > cutoff) result.Add(($"macrodetails/height/{g.Name}-{a.Name}-{m.Name}-{wt.Name}-{h.Name}", w * h.Weight));
                foreach (var p in proportions)
                    if (w * p.Weight > cutoff) result.Add(($"macrodetails/proportions/{g.Name}-{a.Name}-{m.Name}-{wt.Name}-{p.Name}", w * p.Weight));
                if (g.Name != "female") continue;
                foreach (var c in cup) foreach (var f in firm)
                {
                    var bw = a.Weight * m.Weight * wt.Weight * c.Weight * f.Weight;  // MakeHuman: cinsiyet ağırlığı yok
                    var name = $"breast/female-{a.Name}-{m.Name}-{wt.Name}-{c.Name}-{f.Name}";
                    if (bw > cutoff && !name.Contains("averagecup-averagefirmness")) result.Add((name, bw));
                }
            }
            return result;
        }

        /// <summary>Kaydırıcılar, kafa şekli ve mimik dahil bütün hedefler.</summary>
        public List<(string Name, float Weight)> AllTargets(bool withExpression = true)
        {
            var list = MacroTargets();
            foreach (var slider in HumanData.Sliders)
            {
                if (!Sliders.TryGetValue(slider.Id, out var value) || Mathf.Abs(value) < 0.01f) continue;
                var target = value < 0 ? slider.Minus : slider.Plus;
                if (string.IsNullOrEmpty(target)) continue;
                list.Add((target, Mathf.Abs(value)));
                var file = target.Substring(target.LastIndexOf('/') + 1);
                if (file.StartsWith("l-")) list.Add((target.Substring(0, target.LastIndexOf('/') + 1) + "r-" + file.Substring(2), Mathf.Abs(value)));
            }
            if (!string.IsNullOrEmpty(HeadShape) && HeadShape != "none") list.Add(("head/" + HeadShape, HeadShapeAmount));
            if (withExpression) list.AddRange(ExpressionUnits(Expression));
            return list;
        }

        public static IEnumerable<(string, float)> ExpressionUnits(string expression)
        {
            const string u = "expression/units/caucasian/";
            switch (expression)
            {
                case "smile": return new[] { (u + "mouth-corner-puller", 0.55f), (u + "eye-left-slit", 0.12f), (u + "eye-right-slit", 0.12f) };
                case "grin": return new[] { (u + "mouth-corner-puller", 0.85f), (u + "mouth-upward-retraction", 0.35f), (u + "mouth-parling", 0.35f), (u + "eye-left-slit", 0.3f), (u + "eye-right-slit", 0.3f) };
                case "shy": return new[] { (u + "mouth-corner-puller", 0.3f), (u + "mouth-compression", 0.3f), (u + "eyebrows-left-inner-up", 0.4f), (u + "eyebrows-right-inner-up", 0.4f) };
                case "curious": return new[] { (u + "eyebrows-left-up", 0.6f), (u + "eyebrows-right-up", 0.25f), (u + "eye-left-opened-up", 0.3f), (u + "eye-right-opened-up", 0.3f), (u + "mouth-corner-puller", 0.2f) };
                case "pout": return new[] { (u + "mouth-pursing", 0.55f), (u + "mouth-protusion", 0.3f), (u + "eyebrows-left-inner-up", 0.25f), (u + "eyebrows-right-inner-up", 0.25f) };
                case "serious": return new[] { (u + "eyebrows-left-down", 0.3f), (u + "eyebrows-right-down", 0.3f), (u + "mouth-compression", 0.25f) };
                case "sleepy": return new[] { (u + "eye-left-closure", 0.45f), (u + "eye-right-closure", 0.45f), (u + "mouth-corner-puller", 0.15f) };
                default: return Array.Empty<(string, float)>();
            }
        }

        // ---------- Kayıt ----------

        private static string F(float v) => v.ToString("0.###", CultureInfo.InvariantCulture);

        public JObject ToJson()
        {
            var sliders = new JObject();
            foreach (var (k, v) in Sliders.Where(p => Mathf.Abs(p.Value) >= 0.01f).OrderBy(p => p.Key)) sliders[k] = Math.Round(v, 3);
            return new JObject
            {
                ["v"] = 2,
                ["gender"] = Math.Round(Gender, 3), ["age"] = Math.Round(Age, 3), ["muscle"] = Math.Round(Muscle, 3),
                ["weight"] = Math.Round(Weight, 3), ["height"] = Math.Round(Height, 3), ["proportions"] = Math.Round(Proportions, 3),
                ["cup"] = Math.Round(Cup, 3), ["firmness"] = Math.Round(Firmness, 3),
                ["african"] = Math.Round(African, 3), ["asian"] = Math.Round(Asian, 3), ["caucasian"] = Math.Round(Caucasian, 3),
                ["headShape"] = HeadShape, ["headShapeAmount"] = Math.Round(HeadShapeAmount, 3), ["sliders"] = sliders,
                ["skin"] = Skin, ["eyes"] = Eyes, ["brows"] = Brows, ["lashes"] = Lashes, ["hair"] = Hair ?? "",
                ["hairColor"] = HairColor ?? "", ["browColor"] = BrowColor ?? "", ["beard"] = Beard ?? "",
                ["top"] = Top ?? "", ["topColor"] = TopColor ?? "", ["bottom"] = Bottom ?? "", ["bottomColor"] = BottomColor ?? "",
                ["dress"] = Dress ?? "", ["dressColor"] = DressColor ?? "", ["shoes"] = Shoes ?? "", ["shoesColor"] = ShoesColor ?? "",
                ["hat"] = Hat ?? "", ["hatColor"] = HatColor ?? "", ["glasses"] = Glasses ?? "", ["expression"] = Expression ?? "smile",
            };
        }

        public static HumanLook FromJson(JToken j)
        {
            var look = new HumanLook();
            if (j is not JObject o) return look;
            float Num(string key, float fallback) => o[key]?.Type is JTokenType.Float or JTokenType.Integer ? (float)o[key] : fallback;
            string Txt(string key, string fallback) => o[key]?.Type == JTokenType.String ? (string)o[key] : fallback;
            look.Gender = Num("gender", look.Gender); look.Age = Num("age", look.Age); look.Muscle = Num("muscle", look.Muscle);
            look.Weight = Num("weight", look.Weight); look.Height = Num("height", look.Height); look.Proportions = Num("proportions", look.Proportions);
            look.Cup = Num("cup", look.Cup); look.Firmness = Num("firmness", look.Firmness);
            look.African = Num("african", look.African); look.Asian = Num("asian", look.Asian); look.Caucasian = Num("caucasian", look.Caucasian);
            look.HeadShape = Txt("headShape", look.HeadShape); look.HeadShapeAmount = Num("headShapeAmount", look.HeadShapeAmount);
            if (o["sliders"] is JObject s)
                foreach (var p in s.Properties())
                    if (p.Value.Type is JTokenType.Float or JTokenType.Integer) look.Sliders[p.Name] = Mathf.Clamp((float)p.Value, -1, 1);
            look.Skin = Txt("skin", look.Skin); look.Eyes = Txt("eyes", look.Eyes); look.Brows = Txt("brows", look.Brows);
            look.Lashes = Txt("lashes", look.Lashes); look.Hair = Txt("hair", look.Hair); look.HairColor = Txt("hairColor", look.HairColor);
            look.BrowColor = Txt("browColor", look.BrowColor); look.Beard = Txt("beard", look.Beard);
            look.Top = Txt("top", look.Top); look.TopColor = Txt("topColor", look.TopColor);
            look.Bottom = Txt("bottom", look.Bottom); look.BottomColor = Txt("bottomColor", look.BottomColor);
            look.Dress = Txt("dress", look.Dress); look.DressColor = Txt("dressColor", look.DressColor);
            look.Shoes = Txt("shoes", look.Shoes); look.ShoesColor = Txt("shoesColor", look.ShoesColor);
            look.Hat = Txt("hat", look.Hat); look.HatColor = Txt("hatColor", look.HatColor);
            look.Glasses = Txt("glasses", look.Glasses); look.Expression = Txt("expression", look.Expression);
            return look;
        }

        public static HumanLook Default(bool male)
        {
            var look = new HumanLook();
            if (!male) return look;
            look.Gender = 1; look.Hair = "short02"; look.HairColor = "#2a1f1b"; look.Brows = "eyebrow001"; look.Lashes = "eyelashes04";
            look.Top = "namuhekam_male_polo_shirt"; look.Bottom = "punkduck_male_classic_jeans"; look.Shoes = "culturalibre_sneakers";
            look.Muscle = 0.55f;
            return look;
        }

        // ---------- Eski uygulamanın düz kayıtları ----------

        private static readonly Dictionary<string, string> OldHair = new()
        {
            ["sweep"] = "elvs_maxwell_hair", ["bob"] = "toigo_blunt_bob", ["curls"] = "punkduck_alpha7_curly", ["bun"] = "rehmanpolanski_hair_bun_brown",
            ["buzz"] = "short03", ["quiff"] = "short02", ["braid"] = "elvs_lara_hair", ["ponytail"] = "ponytail01", ["long"] = "long01",
            ["wavy"] = "elvs_ashley_may_hair", ["afro"] = "afro01", ["pigtails"] = "elvs_double_mh_braid", ["bangs"] = "cortu_straight_bangs",
            ["messy"] = "sonntag78_junglebook_hair", ["pixie"] = "short04", ["twinbuns"] = "elvs_braid_bun", ["sidepart"] = "short01",
            ["undercut"] = "culturalibre_hair_02", ["manbun"] = "rehmanpolanski_hair_bun_brown", ["mohawk"] = "short03",
            ["spiky"] = "short03", ["curtain"] = "elvs_grump_hair", ["bald"] = "",
        };

        private static readonly Dictionary<string, string> OldTop = new()
        {
            ["knit"] = "mindfront_knitted_sweater_01", ["tee"] = "elvs_crude_t_shirt_male", ["hoodie"] = "elvs_hooded_sweat_jacket1",
            ["jacket"] = "mindfront_lusekofta", ["cardigan"] = "mindfront_cardigan_long_open_front", ["shirt"] = "elvs_male_shirt_untucked_bd1",
            ["overalls"] = "elvs_crude_t_shirt_male", ["turtleneck"] = "toigo_fisherman_sweater", ["blouse"] = "elvs_ruffle_sleeve_peasant_blouse_1",
            ["polo"] = "namuhekam_male_polo_shirt", ["vest"] = "elvs_male_tankshirt1",
        };

        private static readonly Dictionary<string, string> OldBottom = new()
        {
            ["denim"] = "elvs_jeans_straight_leg", ["linen"] = "mindfront_male_trousers_2", ["shorts"] = "cortu_jeans_shorts",
            ["cargo"] = "cortu_cargo_pants", ["skirt"] = "mtknife_pleated_mini_skirt", ["longskirt"] = "toigo_long_full_skirt",
            ["leggings"] = "elvs_disco_pants_skinny", ["wide"] = "elvs_gored_elephant_pants", ["joggers"] = "toigo_wool_pants",
            ["chinos"] = "mindfront_male_trousers_1", ["bermuda"] = "cortu_jeans_shorts",
        };

        private static readonly Dictionary<string, string> OldColors = new()
        {
            ["rose"] = "#af6976", ["sage"] = "#7d9b80", ["milk"] = "#e6d8be", ["sky"] = "#88a9bf", ["lilac"] = "#a994bd", ["mustard"] = "#d2a24c",
            ["coral"] = "#e08a72", ["navy"] = "#2b3552", ["charcoal"] = "#5c5a62", ["peach"] = "#efb898", ["mint"] = "#a6d4bf",
            ["berry"] = "#8b4a68", ["butter"] = "#f1dc94", ["white"] = "#f4efe6",
        };

        /// <summary>Eski düz kaydı (hair:"bob", topColor:"rose"…) yeni karaktere çevirir.</summary>
        public static HumanLook FromLegacy(JObject old)
        {
            var male = (string)old["gender"] == "male";
            var look = Default(male);
            string S(string k) => (string)old[k];
            if (S("hair") is { } hair && OldHair.TryGetValue(hair, out var h)) look.Hair = h;
            var hairHex = HairColors.FirstOrDefault(c => c.Id == S("hairColor")).Hex;
            if (hairHex != null) look.HairColor = hairHex;
            if (S("top") == "dress") { look.Dress = "toigo_shift_dress"; look.DressColor = OldColors.GetValueOrDefault(S("topColor") ?? "", ""); }
            else if (S("top") is { } top && OldTop.TryGetValue(top, out var t)) look.Top = t;
            look.TopColor = OldColors.GetValueOrDefault(S("topColor") ?? "", "");
            if (S("bottom") is { } bottom && OldBottom.TryGetValue(bottom, out var b)) look.Bottom = b;
            look.BottomColor = OldColors.GetValueOrDefault(S("bottomColor") ?? "", "");
            look.Skin = S("skin") switch
            {
                "porcelain" => "porcelain", "peach" => "peach", "gold" => "warm", "olive" => "olive", "bronze" => "tan",
                "caramel" => "caramel", "umber" => "brown", "deep" => "deep", _ => look.Skin
            };
            look.Eyes = S("eyes") switch
            {
                "green" => "green", "blue" => "blue", "gray" => "grey", "teal" => "bluegreen", "hazel" => "brownlight", "amber" => "brownlight",
                "violet" => "ice", "pink" => "ice", _ => "brown"
            };
            look.Glasses = S("glasses") is { } g && g != "none" ? g switch
            {
                "round" => "toigo_round_glasses_leopard", "square" => "spamrakuen_tbm_glasses_frames_01", "sun" => "spamrakuen_sagerfrogs_glasses_03",
                _ => "spamrakuen_sagerfrogs_glasses_01"
            } : "";
            look.Hat = S("hat") switch { "beanie" or "kitty" => "jujube_newsboy_cap", "cap" => "jujube_newsboy_cap", "bucket" or "sunhat" => "fedora01", "beret" => "aethelraed_unraed_cloche_hat", _ => "" };
            if (male) look.Beard = S("beard") switch
            {
                "stubble" or "short" => "wdg_scruffy_beard", "mustache" or "handlebar" => "rehmanpolanski_moustache_viking",
                "full" => "grinsegold_beard_sigmund_wip", "goatee" => "wdg_scruffy_beard", _ => ""
            };
            look.Weight = S("build") switch { "slim" => 0.3f, "sturdy" => 0.75f, _ => 0.5f };
            look.Height = S("height") switch { "short" => 0.25f, "tall" => 0.8f, _ => 0.5f };
            look.Expression = S("face") switch { "calm" => "calm", "grin" => "grin", "curious" => "curious", "shy" => "shy", _ => "smile" };
            return look;
        }

        /// <summary>avatars/{uid} kaydından karakter: yeni biçim varsa onu, yoksa eski alanları kullanır.</summary>
        public static HumanLook ParseRecord(string json) => FromRecord(JObject.Parse(json));
        public static HumanLook ParseLook(string json) => FromJson(JObject.Parse(json));
        public string ToJsonText() => ToJson().ToString();

        public static HumanLook FromRecord(JToken record)
        {
            if (record is not JObject o) return null;
            if (o["human"] is JObject human) return FromJson(human);
            return o.Count > 0 ? FromLegacy(o) : null;
        }
    }
}
