using System.Collections.Generic;

namespace BizimKedimiz.Data
{
    public static partial class CatCatalog
    {
        public static readonly IReadOnlyList<CatOption> Characters = new CatOption[]
        {
            new("misket", "Misket"),
            new("cat_van", "Van Kedisi", Collection: "premium_special_collection"),
            new("cat_ankara", "Ankara Kedisi", Collection: "premium_special_collection"),
            new("cat_night_star", "Gece Yıldızı", Collection: "premium_special_collection"),
            new("cat_sakura", "Sakura", Collection: "premium_special_collection"),
            new("cat_galaxy", "Galaksi", Collection: "premium_special_collection"),
            new("cat_golden_paw", "Altın Pati", Collection: "premium_special_collection"),
            new("cat_ottoman_sultan", "Padişah Kedisi", Collection: "premium_ottoman_collection"),
            new("cat_ottoman_janissary", "Yeniçeri Kedisi", Collection: "premium_ottoman_collection"),
            new("cat_ottoman_lala", "Lala Kedisi", Collection: "premium_ottoman_collection"),
            new("cat_ottoman_palace_lady", "Saray Hanımı Kedisi", Collection: "premium_ottoman_collection"),
            new("cat_ottoman_traveler", "Seyyah Kedisi", Collection: "premium_ottoman_collection"),
            new("cat_ottoman_raider", "Akıncı Kedisi", Collection: "premium_ottoman_collection"),
            new("cat_ottoman_architect", "Mimar Kedisi", Collection: "premium_ottoman_collection"),
            new("cat_ottoman_captain", "Kaptan Kedisi", Collection: "premium_ottoman_collection"),
            new("cat_ottoman_prince", "Şehzade Kedisi", Collection: "premium_ottoman_collection"),
            new("cat_ottoman_hatun", "Hatun Kedisi", Collection: "premium_ottoman_collection"),
            new("cat_ottoman_mevlevi", "Mevlevi Kedisi", Collection: "premium_ottoman_collection"),
            new("cat_ottoman_palace_guard", "Saray Muhafızı", Collection: "premium_ottoman_collection"),
            new("cat_ottoman_guild_master", "Lonca Ustası", Collection: "premium_ottoman_collection"),
        };

        public static readonly IReadOnlyDictionary<string, CatCharacter> Looks = new Dictionary<string, CatCharacter>
        {
            ["cat_van"] = new("#fbf8f2", "#fbf8f2", "#ece4d8", 0.35f, "#fbf8f2", "#4f9be0", "#e0a43a", "#e8954a", "van", "tail_show", "",
                new[] { "van_medallion" }),
            ["cat_ankara"] = new("#fdfdfb", "#fdfdfb", "#f1eef2", 0.3f, "#efe9f3", "#58b56a", "#58b56a", "#efe9f3", "", "elegant_sit", "",
                new[] { "purple_bow" }),
            ["cat_night_star"] = new("#2b2a33", "#2b2a33", "#1f1e26", 0.6f, "#3d3c48", "#f2c14e", "#f2c14e", "#f4f1ea", "star", "wink_twinkle", "night_glow",
                System.Array.Empty<string>()),
            ["cat_sakura"] = new("#f6bfd0", "#f6bfd0", "#eaa6bc", 0.45f, "#fff1e6", "#e2566f", "#e2566f", "#fff1e6", "flowers", "joy_hop", "petals",
                new[] { "forehead_blossom" }),
            ["cat_galaxy"] = new("#6c63c9", "#3f5fc2", "#5148a8", 0.35f, "#b8a8f0", "#3fd0c9", "#3fd0c9", "#b8a8f0", "galaxy", "star_burst", "stars",
                new[] { "forehead_moon" }),
            ["cat_golden_paw"] = new("#e4b04a", "#e4b04a", "#8a5a24", 1.0f, "#fff1d2", "#5fb35a", "#5fb35a", "#8a5a24", "", "proud_sit", "gold_sparkle",
                new[] { "forehead_crown" }),
            ["cat_ottoman_sultan"] = new("#f5ead6", "#f5ead6", "#e6d6b8", 0.4f, "#ffffff", "#5fae62", "#5fae62", "#ffffff", "", "royal_greet", "royal_glow",
                new[] { "turban_large", "kaftan_red_gold", "royal_medallion", "mini_throne" }),
            ["cat_ottoman_janissary"] = new("#9a6a43", "#9a6a43", "#6a4428", 1.0f, "#f4ede2", "#c99a3a", "#c99a3a", "#f4ede2", "", "sentry_salute", "",
                new[] { "janissary_cap", "vest_red_brown", "leather_belt", "deco_sword" }),
            ["cat_ottoman_lala"] = new("#a7a9ad", "#a7a9ad", "#84868b", 0.6f, "#f2f2f0", "#7aa6c9", "#7aa6c9", "#f2f2f0", "", "read_scroll", "",
                new[] { "round_glasses", "turban_small", "kaftan_navy_gold", "scroll" }),
            ["cat_ottoman_palace_lady"] = new("#f8f3ec", "#f8f3ec", "#c49a74", 0.85f, "#fffaf3", "#e48aa6", "#e48aa6", "#c49a74", "", "graceful_greet", "jewel_sparkle",
                new[] { "jeweled_headpiece", "dress_purple_gold", "ribbon" }),
            ["cat_ottoman_traveler"] = new("#c79b6d", "#c79b6d", "#9f744a", 0.7f, "#f1e2cc", "#6aa86a", "#6aa86a", "#f1e2cc", "", "map_explore", "lantern_glow",
                new[] { "travel_cloak", "backpack", "lantern", "compass" }),
            ["cat_ottoman_raider"] = new("#5e4330", "#5e4330", "#3f2b1d", 0.8f, "#efe1c8", "#d6a640", "#d6a640", "#efe1c8", "", "scout_watch", "",
                new[] { "fur_hat", "leather_vest", "quiver", "small_bow" }),
            ["cat_ottoman_architect"] = new("#8d8f94", "#8d8f94", "#5d5f66", 1.0f, "#ededeb", "#7fb26a", "#7fb26a", "#5d5f66", "", "draft_plan", "blueprint_bubble",
                new[] { "turban_white", "kaftan_navy", "blueprint_scroll", "compass_tool" }),
            ["cat_ottoman_captain"] = new("#26262b", "#26262b", "#1c1c20", 0.4f, "#f6f4ef", "#e2b64a", "#e2b64a", "#f6f4ef", "", "spyglass_look", "sea_waves",
                new[] { "captain_hat", "coat_navy_gold", "spyglass", "anchor_badge" }),
            ["cat_ottoman_prince"] = new("#ecc777", "#ecc777", "#cfa452", 0.7f, "#fff3d6", "#5d9fd6", "#5d9fd6", "#fff3d6", "", "playful_hop", "",
                new[] { "turban_jeweled_small", "kaftan_blue_gold", "ornate_belt" }),
            ["cat_ottoman_hatun"] = new("#f1f1ef", "#f1f1ef", "#a3a6ab", 0.85f, "#ffffff", "#68b07a", "#68b07a", "#a3a6ab", "", "smell_flower", "",
                new[] { "flower_headpiece", "dress_green_gold", "necklace" }),
            ["cat_ottoman_mevlevi"] = new("#f6efe2", "#f6efe2", "#e8dcc6", 0.35f, "#ffffff", "#8d7a5a", "#8d7a5a", "#ffffff", "", "gentle_turn", "",
                new[] { "sikke_hat", "tennure_skirt" }),
            ["cat_ottoman_palace_guard"] = new("#5a5c63", "#5a5c63", "#45474d", 0.6f, "#8c8f96", "#e0b54c", "#e0b54c", "#8c8f96", "", "guard_stance", "",
                new[] { "guard_helmet", "armor_gold", "small_spear", "dark_cape" }),
            ["cat_ottoman_guild_master"] = new("#e08a3c", "#e08a3c", "#a85a22", 1.0f, "#fff1dc", "#6bb05c", "#6bb05c", "#a85a22", "", "craft_work", "craft_sparks",
                new[] { "work_cap", "leather_apron", "tool_bag", "small_lantern" }),
        };
    }
}
