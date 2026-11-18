extends SceneTree
## godot --headless --path godot --script res://pantry_test.gd
## Feeds sample `pantry` payloads (full, low, empty, null, wet, missing) to the
## integrated house and checks the supply props update in place without ever
## rebuilding the room.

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

## Mirrors defaultRoomLayout() of src/roomCatalog.js for the rooms with care items.
func layout(room: String) -> Dictionary:
	var items := {}
	var list := [item("painting",1.2,-5.72,2.4,1.5,.12,{"y":3.55,"wall":"back"}), item("window",-5.72,-3.5,2.6,2.7,.25,{"y":2.7,"wall":"left"}), item("plant",4.8,-2.6,.7,1.5,.7)]
	if room == "feed":
		list.append_array([item("counter",-3.8,-5.1,3,1.8,1.3), item("cabinet",-3.8,-5.72,2.7,1,.55,{"y":3.1,"wall":"back"}), item("fridge",3.9,-5.1,1.4,2.8,1.3), item("food",-2.8,-3.5,.8,.3,.8), item("water",-4,-3.5,.8,.3,.8,{"color":"#a9c8db"})])
	if room == "home":
		list.append_array([item("rug",0,-.7,4,.05,3), item("sofa",-3.3,-4.5,3,1.6,1.4), item("table",-3.2,-2.5,1.5,.8,1.2), item("chair",3.5,3.5,1.6,1.6,1.6,{"rotation":180}), item("cushion",2.3,0,1.2,.25,1), item("food",4.6,.8,.8,.3,.8), item("water",4.6,1.9,.8,.3,.8)])
	if room == "bath":
		list.append_array([item("vanity",-3.8,-5,2,1.8,1), item("bath",3.6,-4.2,2.5,1.1,1.5), item("litter",-3.5,-3,1.4,.45,1,{"color":"#7d9d92"})])
	for i in range(list.size()):
		items[str(i)] = list[i]
	return {"items":items,"look":{"wallpaper":"panels","wall":"#f6efdb","floor":"stone","floorColor":"#e6d6b9","background":"#e8cbb0"}}

func payload(room: String, pantry, revision: int, motion := false) -> Dictionary:
	var data := {"room":room,"sceneRevision":revision,"layout":layout(room),"editing":false,"selected":null,"issue":"",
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

func slot(name: String) -> Node3D:
	return pantry_node().get_node(name)

func full(kind := "dry") -> Dictionary:
	return {"food":{"fill":1.0,"color":"#e07b5a","kind":kind,"variety":"somon"},"water":{"fill":1.0,"variety":"kaynak"},"litter":{"fill":1.0,"color":"#8fb3c9","variety":"bentonit"},"treats":3}

func room_identity() -> Array:
	var ids := [house.room_root.get_instance_id(), house.layout_key]
	for id in house.item_nodes:
		ids.append(house.item_nodes[id].get_instance_id())
	return ids

func footprint_clear(room: String) -> void:
	var items: Dictionary = layout(room).items
	var pantry := pantry_node()
	for child in pantry.get_children():
		if not child.visible:
			continue
		var h: float = pantry.HALF[child.name.to_lower()]
		var spot := Vector2(child.position.x, child.position.z)*2
		var rect := Rect2(spot.x-h, spot.y-h, h*2, h*2)
		check(absf(spot.x)+h <= 5.801 and absf(spot.y)+h <= 5.801, "%s stays on the floor" % child.name)
		for id in items:
			var v: Dictionary = items[id]
			if v.wall != "floor" or v.product == "rug":
				continue
			var other := Rect2(v.x-v.bounds.w/2, v.z-v.bounds.d/2, v.bounds.w, v.bounds.d)
			check(not rect.intersects(other), "%s must not overlap %s in %s" % [child.name, v.product, room])

func run() -> void:
	house = load("res://integrated.gd").new()
	root.add_child(house)
	await process_frame

	# Missing pantry (old web build): nothing new is created.
	await send(payload("feed","missing",1))
	check(pantry_node() == null, "No pantry field must not create props")
	var identity := room_identity()

	# Full stock: dry bag, water bottle and treat jar beside the feed-room bowls.
	await send(payload("feed",full(),1))
	var pantry := pantry_node()
	check(pantry != null and pantry.visible)
	check(room_identity() == identity, "Adding pantry must not rebuild the room")
	var tris: Dictionary = pantry.prop_triangles()
	for prop in tris:
		check(tris[prop] > 0 and tris[prop] < 600, "%s has %d triangles" % [prop, tris[prop]])
	print("TRIANGLES ", tris)
	check(slot("Food").visible and slot("Water").visible and slot("Treats").visible)
	check(not slot("Litter").visible, "Feed room has no litter box to stand beside")
	var bag: Node3D = slot("Food").get_node("Dry")
	check(bag.visible and not slot("Food").get_node("Wet").visible)
	check(is_equal_approx(bag.scale.y, 1.0))
	check(bag.get_node("Bag").mesh == pantry.bag_mesh(false))
	var level: MeshInstance3D = slot("Water").get_node("Water/Level")
	check(absf(level.scale.y-0.32) < 0.001)
	var treats := slot("Treats").get_node("Treats").get_children().filter(func(n): return n.name.begins_with("Treat") and n.visible)
	check(treats.size() == 3, "3 treats visible")
	check(not slot("Food").get_node("Low").visible)
	footprint_clear("feed")
	var food_position: Vector3 = slot("Food").position

	# Half stock scales the bag and water level in place.
	var half := full()
	half.food.fill = 0.5
	half.water.fill = 0.5
	half.treats = 9
	await send(payload("feed",half,1))
	check(bag.scale.y < 0.9 and bag.scale.y > 0.7, "Bag height follows fill: %f" % bag.scale.y)
	check(absf(level.scale.y-0.16) < 0.001)
	check(slot("Treats").get_node("Treats").get_children().filter(func(n): return n.name.begins_with("Treat") and n.visible).size() == 5, "At most 5 treat pieces")
	check(slot("Food").position == food_position)

	# Low stock: crumpled bag and a "!" bubble.
	var low := full()
	low.food.fill = 0.08
	low.water.fill = 0.1
	await send(payload("feed",low,1))
	check(bag.get_node("Bag").mesh == pantry.bag_mesh(true), "Low food shows the crumpled bag")
	check(slot("Food").get_node("Low").visible and slot("Water").get_node("Low").visible)

	# Empty (null) food hides the bag; treats 0 leaves an empty jar.
	var empty := full()
	empty.food = null
	empty.treats = 0
	await send(payload("feed",empty,1))
	check(not slot("Food").visible)
	check(slot("Treats").visible)
	check(slot("Treats").get_node("Treats").get_children().filter(func(n): return n.name.begins_with("Treat") and n.visible).is_empty())

	# Wet food: a stack of cans whose count follows fill.
	var wet := full("wet")
	wet.food.fill = 0.5
	await send(payload("feed",wet,1))
	var stack: Node3D = slot("Food").get_node("Wet")
	check(stack.visible and not bag.visible)
	check(stack.get_children().filter(func(n): return n.visible).size() == 3)
	wet.food.fill = 1.0
	await send(payload("feed",wet,1))
	check(stack.get_children().filter(func(n): return n.visible).size() == 6)

	# Motion: buying pops, using settles; reduced motion snaps.
	var animated := full()
	animated.food.fill = 0.4
	await send(payload("feed",animated,1,true),1)
	animated.food.fill = 0.9
	await send(payload("feed",animated,1,true),1)
	check(pantry.anims.has("dry") and pantry.anims.dry.kind == "pop", "Fill increase pops")
	for i in range(30):
		await process_frame
	check(not pantry.anims.has("dry"))
	animated.food.fill = 0.7
	await send(payload("feed",animated,1,true),1)
	check(pantry.anims.dry.kind == "settle", "Fill decrease settles")
	animated.food.fill = 1.0
	await send(payload("feed",animated,1,false),1)
	check(not pantry.anims.has("dry"), "Reduced motion skips the bounce")

	# pantry:null hides everything; dropping the field hides the corner.
	await send(payload("feed",null,1))
	for child in pantry.get_children():
		check(not child.visible, "%s hidden for null pantry" % child.name)
	await send(payload("feed","missing",1))
	check(not pantry.visible)
	check(room_identity() == identity, "Pantry updates never rebuild the feed room")
	check(pantry_node() == pantry, "The same pantry node is reused")

	# Litter sack beside the bath litter box; home bowls sit at the open front edge.
	await send(payload("bath",full(),2))
	check(pantry_node().get_node("Litter").visible)
	check(not pantry_node().get_node("Food").visible)
	footprint_clear("bath")
	await send(payload("home",full(),3))
	check(pantry_node().get_node("Food").visible and pantry_node().get_node("Water").visible and pantry_node().get_node("Treats").visible)
	footprint_clear("home")
	var home := room_identity()
	var used := full()
	used.water.fill = 0.3
	used.litter.fill = 0.6
	await send(payload("home",used,3))
	check(room_identity() == home)
	print("PASS pantry: full/low/empty/null/wet/missing update in place; room root and items kept")
	quit()
