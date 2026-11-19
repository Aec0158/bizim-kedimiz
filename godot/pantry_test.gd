extends SceneTree
## godot --headless --path godot --script res://pantry_test.gd
## Feeds sample `pantry` payloads to the integrated house and checks the Kiler
## storage: the kitchen fridge (furniture item, or a drawn one when the kitchen
## has none) holds the cold products, the pantry cabinet holds everything else,
## doors open/close from web state, taps hit a "storage" collider, and stock or
## door changes never rebuild the room.

var house

var failed := false

func check(condition: bool, message := "") -> void:
	if not condition and not failed:
		failed = true
		push_error("FAIL pantry: " + message)
		print("FAIL pantry: ", message, "\n", get_stack())
		quit(1)

func _initialize() -> void:
	call_deferred("run")

func item(product: String, x: float, z: float, w: float, h: float, d: float, extra := {}) -> Dictionary:
	var v := {"product":product,"x":x,"z":z,"y":0,"rotation":0,"color":"#c69569","scale":1,"art":"prince-feed","wall":"floor","dimensions":{"w":w,"h":h,"d":d},"bounds":{"w":w,"d":d,"h":h}}
	v.merge(extra, true)
	return v

## Mirrors defaultRoomLayout() of src/roomCatalog.js.
func layout(room: String, fridge := true) -> Dictionary:
	var items := {}
	var list := [item("painting",1.2,-5.72,2.4,1.5,.12,{"y":3.55,"wall":"back"}), item("window",-5.72,-3.5,2.6,2.7,.25,{"y":2.7,"wall":"left"}), item("plant",4.8,-2.6,.7,1.5,.7)]
	if room == "feed":
		list.append_array([item("counter",-3.8,-5.1,3,1.8,1.3), item("cabinet",-3.8,-5.72,2.7,1,.55,{"y":3.1,"wall":"back"}), item("food",-2.8,-3.5,.8,.3,.8), item("water",-4,-3.5,.8,.3,.8,{"color":"#a9c8db"})])
		if fridge:
			list.append(item("fridge",3.9,-5.1,1.4,2.8,1.3,{"color":"#f0eadc"}))
	if room == "bath":
		list.append_array([item("vanity",-3.8,-5,2,1.8,1), item("bath",3.6,-4.2,2.5,1.1,1.5), item("litter",-3.5,-3,1.4,.45,1,{"color":"#7d9d92"})])
	for i in range(list.size()):
		items[str(i)] = list[i]
	return {"items":items,"look":{"wallpaper":"panels","wall":"#f6efdb","floor":"stone","floorColor":"#e6d6b9","background":"#e8cbb0"}}

## Shapes of src/pantryModel.js godotPantrySummary + src/pantryStorage.js spots.
func starter(open := "", spot = {"pantry":[1.4,-5.3,0],"fridge":null}) -> Dictionary:
	return {"food":{"fill":0.214,"color":"#e8b04a","kind":"dry","variety":"dryTavuk"},"water":{"fill":0.526,"variety":"waterKaynak"},"litter":{"fill":0.5,"color":"#cbbba0","variety":"litterBentonit"},"treats":7,
		"stores":{"pantry":[["dryTavuk","#e8b04a",1,0.5],["snackCubuk","#d4955b",5,0.17],["waterKaynak","#8cc8ea",2,1],["litterBentonit","#cbbba0",1,1]],
			"fridge":[["wetTavukPate","#f2c79a",6,1],["snackKek","#f29fb5",2,1]]},
		"alert":{"pantry":false,"fridge":false},"spot":spot,"open":open}

func everything() -> Dictionary:
	var data := starter()
	var shelf := []
	for v in ["dryTavuk","dryHindi","dryTon","dryLight","drySomon","dryKisir","dryTuy","dryKuzu","dryYavru","dryOrdek"]:
		shelf.append([v,"#e8b04a",2,0.4])
	for v in ["snackCubuk","snackTon","snackTavuk"]:
		shelf.append([v,"#d4955b",6,1])
	for v in ["waterKaynak","waterFiltre","waterMineral"]:
		shelf.append([v,"#8cc8ea",2,0.5])
	for v in ["litterBentonit","litterCam","litterTofu","litterSilika"]:
		shelf.append([v,"#cbbba0",1,0.1])
	var cold := []
	for v in ["wetTavukPate","wetHindiJole","wetSomon","wetKuzuSos","wetTonKarides"]:
		cold.append([v,"#f2c79a",6,1])
	for v in ["snackKrema","snackKediOtu","snackKek"]:
		cold.append([v,"#f4e1c1",3,1])
	data.stores = {"pantry":shelf,"fridge":cold}
	return data

func payload(room: String, pantry, revision: int, motion := false, fridge := true, editing := false) -> Dictionary:
	var data := {"room":room,"sceneRevision":revision,"layout":layout(room, fridge),"editing":editing,"selected":null,"issue":"",
		"cat":{"x":0,"z":2.4,"route":[],"mode":"idle","elapsed":0,"thought":"","emotion":"happy"},
		"lighting":{"mode":"day","sunColor":"#fff1d6","lampsOn":true,"background":"#fff3dd"},"pet":{"name":"Misket"},"care":{},"motion":motion,"quality":"balanced"}
	if not (pantry is String and pantry == "missing"):
		data["pantry"] = pantry
	return data

func send(data: Dictionary, frames := 2) -> void:
	house.take_snapshot([JSON.stringify(data)])
	for i in range(frames):
		await process_frame

func pantry_node() -> Node3D:
	return house.room_root.get_node_or_null("Pantry")

func item_fridge() -> Node3D:
	for id in house.item_nodes:
		var unit = house.item_nodes[id].get_node_or_null("Fridge")
		if unit:
			return unit
	return null

func cabinet() -> Node3D:
	return pantry_node().units.pantry

func room_identity() -> Array:
	var ids := [house.room_root.get_instance_id(), house.layout_key]
	for id in house.item_nodes:
		ids.append(house.item_nodes[id].get_instance_id())
	return ids

func counts(unit: Node3D) -> Dictionary:
	return pantry_node().instance_counts(unit)

func total(c: Dictionary, keys: Array) -> int:
	var n := 0
	for k in keys:
		n += int(c.get(k, 0))
	return n

## The cabinet stands on the floor and clear of every floor item.
func footprint_clear(room: String) -> void:
	var unit := cabinet()
	var size: Vector3 = pantry_node().PANTRY_SIZE*2
	var turned := absf(sin(unit.rotation.y)) > 0.5
	var w := size.z if turned else size.x
	var d := size.x if turned else size.z
	var at := Vector2(unit.position.x, unit.position.z)*2
	var rect := Rect2(at.x-w/2, at.y-d/2, w, d)
	check(absf(at.x)+w/2 <= 5.801 and absf(at.y)+d/2 <= 5.801, "cabinet stays on the floor")
	var items: Dictionary = layout(room).items
	for id in items:
		var v: Dictionary = items[id]
		if v.wall != "floor" or v.product == "rug":
			continue
		var other := Rect2(v.x-v.bounds.w/2, v.z-v.bounds.d/2, v.bounds.w, v.bounds.d)
		check(not rect.intersects(other), "cabinet must not overlap %s in %s" % [v.product, room])

func tap_hits(unit: Node3D, kind: String, id: String) -> void:
	var cam: Camera3D = house.camera
	var center := unit.global_transform*Vector3(0, 0.55, 0)
	var hit: Dictionary = house.pick(cam.unproject_position(center))
	check(not hit.is_empty(), "tap on %s hits something" % id)
	check(str(hit.collider.get_meta("kind","")) == kind and (id == "" or str(hit.collider.get_meta("id","")) == id), "tap on %s hits %s/%s, got %s/%s" % [id, kind, id, hit.collider.get_meta("kind",""), hit.collider.get_meta("id","")])

func run() -> void:
	house = load("res://integrated.gd").new()
	root.add_child(house)
	await process_frame

	# Missing pantry (old web build): no storage node, the fridge item is a closed, empty fridge.
	await send(payload("feed","missing",1))
	check(pantry_node() == null, "No pantry field must not create storage")
	var fridge := item_fridge()
	check(fridge != null, "The kitchen fridge item is an interactive fridge")
	check(not fridge.get_node("Contents").get_children().any(func(n): return n.visible))
	var identity := room_identity()

	# Starter kit: cold products in the fridge, the rest in the cabinet beside it.
	await send(payload("feed",starter(),1))
	var pantry := pantry_node()
	check(pantry != null and pantry.visible)
	check(room_identity() == identity, "Adding pantry must not rebuild the room")
	var tris: Dictionary = pantry.prop_triangles()
	for prop in tris:
		check(tris[prop] > 0 and tris[prop] < (1200 if prop in ["fridge","cabinet"] else 600), "%s has %d triangles" % [prop, tris[prop]])
	print("TRIANGLES ", tris)
	check(cabinet().visible and not pantry.units.fridge.visible, "Cabinet drawn; the item fridge is the fridge")
	check(cabinet().position.is_equal_approx(Vector3(0.7, 0, -2.65)), "Cabinet at the web spot: %s" % cabinet().position)
	footprint_clear("feed")
	var cold := counts(fridge)
	check(cold.get("can",0) == 6 and cold.get("slice",0) == 2, "Fridge: 6 cans + 2 cake slices, got %s" % cold)
	var shelf := counts(cabinet())
	check(shelf.get("bag",0) == 1 and shelf.get("piece",0) == 5 and shelf.get("jar_glass",0) == 1 and shelf.get("bottle_glass",0) == 2 and shelf.get("water",0) == 2 and shelf.get("sack",0) == 1, "Cabinet contents %s" % shelf)
	check(not shelf.has("can") and not cold.has("bag"), "Each product lives in one storage")
	check(not pantry.is_open(fridge) and is_zero_approx(pantry.door_angle(fridge)))
	check(not fridge.get_node("Low").visible)

	# Every owned variety is visible, the extra packs only when there is room.
	await send(payload("feed",everything(),1))
	shelf = counts(cabinet())
	cold = counts(fridge)
	check(total(shelf, ["bag","bag_low"]) >= 10, "All 10 dry varieties on the shelves: %s" % shelf)
	check(shelf.get("bottle_glass",0) >= 3 and total(shelf, ["sack","sack_low"]) >= 4 and shelf.get("jar_glass",0) == 3, "All waters, litters, jars: %s" % shelf)
	check(shelf.get("sack_low",0) >= 4, "Low litter shows crumpled sacks")
	check(cold.get("can",0) >= 15 and cold.get("tub",0) >= 1 and cold.get("pot",0) >= 1 and cold.get("slice",0) >= 1, "All cold varieties: %s" % cold)
	print("CONTENTS cabinet ", shelf, " fridge ", cold)
	var packs: Array = pantry.layout_packs("pantry", everything().stores.pantry)
	for p in packs:
		var s: Vector3 = pantry.SHELVES.pantry[p.shelf]
		var w: float = pantry.SHAPES[p.shape].w
		check(p.x - w/2 >= -s.z - 0.001 and p.x + w/2 <= s.z + 0.001, "%s pack fits its shelf" % p.shape)
	check(room_identity() == identity, "Stock changes never rebuild the room")

	# Door state comes from the web: fridge, then cabinet, then closed.
	await send(payload("feed",starter("fridge"),1))
	check(pantry.is_open(fridge) and is_equal_approx(pantry.door_angle(fridge), -pantry.OPEN_ANGLE), "Fridge door open")
	check(fridge.get_node("Light").visible and fridge.get_node("Light").light_energy > 0.3, "Interior light on")
	check((fridge.get_node("Liner").material_override as StandardMaterial3D).emission_energy_multiplier > 0.1, "Liner glows")
	check(not pantry.is_open(cabinet()))
	await send(payload("feed",starter("pantry"),1))
	check(not pantry.is_open(fridge) and is_zero_approx(pantry.door_angle(fridge)) and not fridge.get_node("Light").visible, "Fridge closed")
	var hinges: Array = cabinet().get_meta("hinges")
	check(pantry.is_open(cabinet()) and hinges[0].rotation.y < -1.5 and hinges[1].rotation.y > 1.5, "Both cabinet doors swing out")
	await send(payload("feed",starter("pantry"),1,false,true,true))
	check(not pantry.is_open(cabinet()), "Editing closes the doors")
	await send(payload("feed",starter(""),1))
	check(not pantry.is_open(cabinet()) and not pantry.is_open(fridge))
	check(room_identity() == identity, "Doors never rebuild the room")

	# With motion the door swings on a Tween and settles at the open angle.
	await send(payload("feed",starter("fridge"),1,true),2)
	var mid: float = pantry.door_angle(fridge)
	check(mid < -0.01 and mid > -pantry.OPEN_ANGLE + 0.01, "Door mid-swing: %f" % mid)
	await create_timer(0.8).timeout
	check(absf(pantry.door_angle(fridge) + pantry.OPEN_ANGLE) < 0.01, "Door settles open")
	await send(payload("feed",starter("",{"pantry":[1.4,-5.3,0],"fridge":null}),1,true),2)
	await create_timer(0.6).timeout
	check(absf(pantry.door_angle(fridge)) < 0.01 and not fridge.get_node("Light").visible, "Door settles closed, light off")

	# Low stock: "!" over the storage holding the product in use.
	var low := starter()
	low.alert = {"pantry":true,"fridge":false}
	await send(payload("feed",low,1))
	check(cabinet().get_node("Low").visible and not fridge.get_node("Low").visible)

	# Taps: the cabinet answers as storage/pantry, the fridge as its furniture item.
	for i in range(3):
		await physics_frame
	tap_hits(cabinet(), "storage", "pantry")
	tap_hits(fridge, "item", "")

	# A kitchen without a fridge item: the web sends a fridge spot and it is drawn.
	await send(payload("feed",starter("fridge",{"pantry":[2.6,-5.3,0],"fridge":[5.1,-5.15,0]}),2,false,false),3)
	check(item_fridge() == null)
	var drawn: Node3D = pantry_node().units.fridge
	check(drawn.visible and pantry_node().is_open(drawn), "Drawn fridge visible and open")
	check(counts(drawn).get("can",0) == 6)
	for i in range(3):
		await physics_frame
	tap_hits(drawn, "storage", "fridge")

	# Other rooms have no storage spot: nothing drawn and nothing to tap.
	# The whole house stays built: focusing the bathroom keeps the kitchen (and
	# its Pantry node) in place; storage never appears in another room.
	var kitchen_pantry := pantry_node()
	await send(payload("bath",starter("pantry",null),3),3)
	check(pantry_node() == null, "No storage outside the kitchen")
	check(house.rooms.feed.root.get_node_or_null("Pantry") == kitchen_pantry, "The kitchen's storage stays built while another room is focused")
	check(not kitchen_pantry.units.pantry.visible and not kitchen_pantry.units.fridge.visible, "A null spot hides the drawn storage")
	check((kitchen_pantry.units.pantry.get_node("Tap") as StaticBody3D).collision_layer == 0)

	# pantry dropped (old web build): storage hidden, fridge doors shut.
	await send(payload("feed",starter("fridge"),1),2)
	await send(payload("feed","missing",1),2)
	check(not pantry_node().visible and not pantry_node().is_open(item_fridge()))
	print("PASS pantry: fridge + cabinet storage, every variety shown, doors open/close in place, taps, no rebuilds")
	quit()
