extends SceneTree
## Headless: godot --headless --path godot --script res://house_test.gd
## The whole house is built once: switching rooms only moves the camera, edits
## patch one room, interior walls in front of the focused room are cut away and
## the pinch zoom reaches the whole-house overview (not while editing).

var failures := 0
var house

func _initialize() -> void:
	call_deferred("run")

func check(condition: bool, message := "") -> void:
	if not condition:
		failures += 1
		push_error("FAIL house: "+message)
		print("FAIL house: ",message)

func plant(x: float, z: float) -> Dictionary:
	return {"product":"plant","x":x,"y":0,"z":z,"rotation":0,"color":"#7d9d92","scale":1,"art":"prince-home","wall":"floor","dimensions":{"w":.7,"h":1.5,"d":.7},"bounds":{"w":.7,"h":1.5,"d":.7}}

func layout(room: String) -> Dictionary:
	return {"items":{"0":plant(3,-3),"1":plant(-2,2)},"look":{"wallpaper":"panels","wall":"#f6efdb","floor":"stone" if room in ["feed","bath"] else "oak","floorColor":"#e6d6b9","background":"#e8cbb0"}}

func payload(room: String, revision: int, editing := false) -> Dictionary:
	return {"room":room,"sceneRevision":revision,"layout":layout(room),"care":{},"quality":"balanced","editing":editing,"selected":null,"issue":"",
		"cat":{"x":0,"z":2.4,"route":[],"mode":"idle","thought":"","emotion":"happy"},
		"lighting":{"mode":"day","sunColor":"#fff1d6","lampsOn":true,"background":"#fff3dd"},"pet":{"name":"Misket"},"motion":true}

func send(data: Dictionary, frames := 3) -> void:
	house.take_snapshot([JSON.stringify(data)])
	for i in frames:
		await process_frame

func roots() -> Dictionary:
	var ids := {}
	for id in house.rooms:
		ids[id] = house.rooms[id].root.get_instance_id()
	return ids

func run() -> void:
	house = load("res://integrated.gd").new()
	root.add_child(house)
	await process_frame
	var first := payload("home",1)
	first["rooms"] = {"home":layout("home"),"sleep":layout("sleep"),"feed":layout("feed"),"bath":layout("bath")}
	await send(first,8)
	check(house.rooms.size() == 4,"All four rooms are built at startup (got %d)" % house.rooms.size())
	for id in house.rooms:
		check(house.rooms[id].root.is_inside_tree(),"%s stays in the scene" % id)
		check(house.rooms[id].root.position == house.ROOM_OFFSETS[id],"%s sits at its place in the building" % id)
	var built := roots()
	var items_before: int = house.rooms.feed.items["0"].get_instance_id()

	# Switching rooms never rebuilds: same roots, same item nodes; the camera glides.
	var camera_before: Vector3 = house.camera.position
	for step in [["feed",2],["home",3],["sleep",4],["home",5],["bath",6]]:
		await send(payload(step[0],step[1]),2)
		check(house.active_room == step[0] and house.room_root == house.rooms[step[0]].root,"Focused %s" % step[0])
		check(roots() == built,"Switching to %s must not rebuild any room" % step[0])
	check(house.rooms.feed.items["0"].get_instance_id() == items_before,"Kitchen items survive room switches")
	# Kitchen focus: only the Salon's back wall (in front of the kitchen) is cut.
	await send(payload("feed",20),40)
	check(house.rooms.home.cut.back < .3 and house.rooms.home.cut.left == 1.0 and house.rooms.sleep.cut.back == 1.0,"Kitchen focus cuts only the wall in front of it")
	await send(payload("bath",21),2)
	for i in 60:
		await process_frame
	var expected: Vector3 = house.camera_home+house.ROOM_OFFSETS.bath
	check(house.camera.position.distance_to(expected) < .05,"Camera centred on the bathroom: %s vs %s" % [house.camera.position,expected])
	check(house.camera.position.distance_to(camera_before) > 5,"Camera moved across the house")

	# Interior walls in front of the focused room are cut, the room's own walls stay.
	check(house.rooms.sleep.cut.back < .3 and house.rooms.feed.cut.left < .3,"Walls in front of the bathroom are cut away")
	check(house.rooms.bath.cut.left == 1.0 and house.rooms.bath.cut.back == 1.0,"The bathroom's own walls stand")
	check(house.rooms.home.cut.left < .3 and house.rooms.home.cut.back < .3,"The Salon's walls in front of the back corner are cut too")
	check((house.rooms.feed.walls.left.body as StaticBody3D).collision_layer == 0,"A cut wall does not block taps")

	# An edit in one room patches only that room.
	var edited := payload("bath",7)
	edited.layout.items["0"].x = 2.0
	await send(edited)
	check(roots() == built,"Moving an item rebuilds no room")
	check(is_equal_approx(house.rooms.bath.items["0"].position.x,1.0),"The moved item follows")

	# A partner's change in another room patches that room in the background.
	var partner := payload("bath",8)
	partner["rooms"] = {"sleep":layout("sleep")}
	partner.rooms.sleep.items["2"] = plant(0,0)
	await send(partner,4)
	check(house.rooms.sleep.items.has("2") and roots() == built,"Background room patched in place")

	# Pinch out past the room: the whole house (overview) with all interior walls cut.
	check(house.view.min_zoom < .8,"The house can be zoomed out to (min %f)" % house.view.min_zoom)
	house.view.zoom = house.view.min_zoom
	for i in 60:
		await process_frame
	check(house.overview > .95,"Overview reached (%f)" % house.overview)
	for key in house.INTERIOR_WALLS:
		var parts: PackedStringArray = key.split(":")
		check(house.rooms[parts[0]].cut[parts[1]] < .3,"%s cut in the overview" % key)
	check(house.camera.size > house.base_camera_size()*1.2,"Wider view in the overview")
	# The house command toggles back to the room.
	house.payload.command = {"id":1,"type":"house"}
	await process_frame
	check(house.view.zoom == 1.0,"House command returns to the room")
	house.payload.command = {"id":2,"type":"house"}
	await process_frame
	check(house.view.zoom < .999,"House command shows the whole house")

	# Editing locks the camera on the room.
	await send(payload("bath",9,true),2)
	check(house.view.min_zoom == 1.0 and house.view.zoom >= 1.0,"Editing keeps the camera on the room")
	await send(payload("bath",10,false),2)

	house.queue_free()
	await process_frame
	if failures:
		print("FAIL house: %d check(s) failed" % failures)
		quit(1)
		return
	print("PASS house: four rooms built once, room switches move the camera only, cutaway walls, per-room patches, whole-house zoom")
	quit()
