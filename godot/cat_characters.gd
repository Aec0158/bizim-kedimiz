extends RefCounted
## Godot mirror of src/catCollections.js (ids, palette, accessories, signature,
## effect). cat_asset_test.gd parses the JS file and fails if the two drift.
## Every character reuses misket's mesh, rig and albedo; cat_coat.gdshader
## recolours it from these values and the baked region/pattern masks.
##
## Derived look fields (not in the JS contract):
##   stripe/stripes  tabby stripe colour and strength (0 = solid coat)
##   cream           colour of misket's cream areas (muzzle, chest oval, paws)
##   pattern         van | star | flowers | galaxy | "" (see cat_coat.gdshader)
## When the accent is darker than the fur it becomes the stripe colour,
## otherwise it fills the cream areas.

const CATS := {
	"cat_van": {"collection":"special", "fur":"#fbf8f2", "accent":"#e8954a", "eyes":["#4f9be0","#e0a43a"],
		"accessories":["van_medallion"], "signature":"tail_show", "effect":"",
		"stripe":"#ece4d8", "stripes":.35, "cream":"#fbf8f2", "pattern":"van"},
	"cat_ankara": {"collection":"special", "fur":"#fdfdfb", "accent":"#efe9f3", "eyes":["#58b56a","#58b56a"],
		"accessories":["purple_bow"], "signature":"elegant_sit", "effect":"",
		"stripe":"#f1eef2", "stripes":.3, "cream":"#efe9f3", "pattern":""},
	"cat_night_star": {"collection":"special", "fur":"#2b2a33", "accent":"#f4f1ea", "eyes":["#f2c14e","#f2c14e"],
		"accessories":[], "signature":"wink_twinkle", "effect":"night_glow",
		"stripe":"#1f1e26", "stripes":.6, "cream":"#3d3c48", "pattern":"star"},
	"cat_sakura": {"collection":"special", "fur":"#f6bfd0", "accent":"#fff1e6", "eyes":["#e2566f","#e2566f"],
		"accessories":["forehead_blossom"], "signature":"joy_hop", "effect":"petals",
		"stripe":"#eaa6bc", "stripes":.45, "cream":"#fff1e6", "pattern":"flowers"},
	"cat_galaxy": {"collection":"special", "fur":"#6c63c9", "accent":"#b8a8f0", "eyes":["#3fd0c9","#3fd0c9"],
		"accessories":["forehead_moon"], "signature":"star_burst", "effect":"stars",
		"stripe":"#5148a8", "stripes":.35, "cream":"#b8a8f0", "pattern":"galaxy", "fur2":"#3f5fc2"},
	"cat_golden_paw": {"collection":"special", "fur":"#e4b04a", "accent":"#8a5a24", "eyes":["#5fb35a","#5fb35a"],
		"accessories":["forehead_crown"], "signature":"proud_sit", "effect":"gold_sparkle",
		"stripe":"#8a5a24", "stripes":1.0, "cream":"#fff1d2", "pattern":""},
	"cat_ottoman_sultan": {"collection":"ottoman", "fur":"#f5ead6", "accent":"#ffffff", "eyes":["#5fae62","#5fae62"],
		"accessories":["turban_large","kaftan_red_gold","royal_medallion","mini_throne"], "signature":"royal_greet", "effect":"royal_glow",
		"stripe":"#e6d6b8", "stripes":.4, "cream":"#ffffff", "pattern":""},
	"cat_ottoman_janissary": {"collection":"ottoman", "fur":"#9a6a43", "accent":"#f4ede2", "eyes":["#c99a3a","#c99a3a"],
		"accessories":["janissary_cap","vest_red_brown","leather_belt","deco_sword"], "signature":"sentry_salute", "effect":"",
		"stripe":"#6a4428", "stripes":1.0, "cream":"#f4ede2", "pattern":""},
	"cat_ottoman_lala": {"collection":"ottoman", "fur":"#a7a9ad", "accent":"#f2f2f0", "eyes":["#7aa6c9","#7aa6c9"],
		"accessories":["round_glasses","turban_small","kaftan_navy_gold","scroll"], "signature":"read_scroll", "effect":"",
		"stripe":"#84868b", "stripes":.6, "cream":"#f2f2f0", "pattern":""},
	"cat_ottoman_palace_lady": {"collection":"ottoman", "fur":"#f8f3ec", "accent":"#c49a74", "eyes":["#e48aa6","#e48aa6"],
		"accessories":["jeweled_headpiece","dress_purple_gold","ribbon"], "signature":"graceful_greet", "effect":"jewel_sparkle",
		"stripe":"#c49a74", "stripes":.85, "cream":"#fffaf3", "pattern":""},
	"cat_ottoman_traveler": {"collection":"ottoman", "fur":"#c79b6d", "accent":"#f1e2cc", "eyes":["#6aa86a","#6aa86a"],
		"accessories":["travel_cloak","backpack","lantern","compass"], "signature":"map_explore", "effect":"lantern_glow",
		"stripe":"#9f744a", "stripes":.7, "cream":"#f1e2cc", "pattern":""},
	"cat_ottoman_raider": {"collection":"ottoman", "fur":"#5e4330", "accent":"#efe1c8", "eyes":["#d6a640","#d6a640"],
		"accessories":["fur_hat","leather_vest","quiver","small_bow"], "signature":"scout_watch", "effect":"",
		"stripe":"#3f2b1d", "stripes":.8, "cream":"#efe1c8", "pattern":""},
	"cat_ottoman_architect": {"collection":"ottoman", "fur":"#8d8f94", "accent":"#5d5f66", "eyes":["#7fb26a","#7fb26a"],
		"accessories":["turban_white","kaftan_navy","blueprint_scroll","compass_tool"], "signature":"draft_plan", "effect":"blueprint_bubble",
		"stripe":"#5d5f66", "stripes":1.0, "cream":"#ededeb", "pattern":""},
	"cat_ottoman_captain": {"collection":"ottoman", "fur":"#26262b", "accent":"#f6f4ef", "eyes":["#e2b64a","#e2b64a"],
		"accessories":["captain_hat","coat_navy_gold","spyglass","anchor_badge"], "signature":"spyglass_look", "effect":"sea_waves",
		"stripe":"#1c1c20", "stripes":.4, "cream":"#f6f4ef", "pattern":""},
	"cat_ottoman_prince": {"collection":"ottoman", "fur":"#ecc777", "accent":"#fff3d6", "eyes":["#5d9fd6","#5d9fd6"],
		"accessories":["turban_jeweled_small","kaftan_blue_gold","ornate_belt"], "signature":"playful_hop", "effect":"",
		"stripe":"#cfa452", "stripes":.7, "cream":"#fff3d6", "pattern":""},
	"cat_ottoman_hatun": {"collection":"ottoman", "fur":"#f1f1ef", "accent":"#a3a6ab", "eyes":["#68b07a","#68b07a"],
		"accessories":["flower_headpiece","dress_green_gold","necklace"], "signature":"smell_flower", "effect":"",
		"stripe":"#a3a6ab", "stripes":.85, "cream":"#ffffff", "pattern":""},
	"cat_ottoman_mevlevi": {"collection":"ottoman", "fur":"#f6efe2", "accent":"#ffffff", "eyes":["#8d7a5a","#8d7a5a"],
		"accessories":["sikke_hat","tennure_skirt"], "signature":"gentle_turn", "effect":"",
		"stripe":"#e8dcc6", "stripes":.35, "cream":"#ffffff", "pattern":""},
	"cat_ottoman_palace_guard": {"collection":"ottoman", "fur":"#5a5c63", "accent":"#8c8f96", "eyes":["#e0b54c","#e0b54c"],
		"accessories":["guard_helmet","armor_gold","small_spear","dark_cape"], "signature":"guard_stance", "effect":"",
		"stripe":"#45474d", "stripes":.6, "cream":"#8c8f96", "pattern":""},
	"cat_ottoman_guild_master": {"collection":"ottoman", "fur":"#e08a3c", "accent":"#a85a22", "eyes":["#6bb05c","#6bb05c"],
		"accessories":["work_cap","leather_apron","tool_bag","small_lantern"], "signature":"craft_work", "effect":"craft_sparks",
		"stripe":"#a85a22", "stripes":1.0, "cream":"#fff1dc", "pattern":""},
}

## "" / "misket" / unknown ids all mean the free orange misket.
static func resolve(id) -> String:
	var value := str(id) if id != null else ""
	return value if CATS.has(value) else "misket"

static func get_look(id: String) -> Dictionary:
	return CATS.get(id,{})
