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

func lamp_layout(room: String) -> Dictionary:
	var furnished := layout(room)
	var lamp := plant(-4,0)
	var size := {"w":3.2,"h":.55,"d":.1}
	lamp.merge({"product":"stringLights","wall":"left","x":-5.72,"z":2.8,"y":4,"dimensions":size,"bounds":size},true)
	furnished.items["lamp"] = lamp
	return furnished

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
	for door in house.house_plan.doors:
		var owner: Dictionary = house.rooms[door.owner]
		var node: Node3D = owner.door_nodes[door.side]
		var shapes: Array = owner.walls[door.side].body.get_children()
		var center := float(door.center)*.5
		var threshold := Vector3(-3,0,center) if door.side == "left" else Vector3(center,0,-3)
		check(node.position.is_equal_approx(threshold),"Door is centered on the physical threshold")
		check(shapes.size() == 3,"The wall has side segments and a lintel")
		for shape in shapes:
			var volume := AABB(shape.position-shape.shape.size*.5,shape.shape.size)
			check(not volume.has_point(threshold+Vector3(0,.4,0)),"Door threshold clears the wall collision")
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
	# The switch is a visible eased glide: intermediate positions, no jump.
	var start: Vector3 = house.camera.position
	await send(payload("bath",21),1)
	var samples: Array[float] = []
	for i in 60:
		await process_frame
		samples.append(house.camera.position.distance_to(start))
	var total: float = samples[-1]
	var mid := 0
	for value in samples:
		if value > total*.1 and value < total*.9:
			mid += 1
	check(mid >= 8,"Glide shows intermediate frames (%d mid-way samples)" % mid)
	var biggest := 0.0
	for i in range(1,samples.size()):
		biggest = maxf(biggest,samples[i]-samples[i-1])
	check(biggest < total*.2,"No frame jumps more than a fifth of the way (%f of %f)" % [biggest,total])
	var expected: Vector3 = house.camera_home+house.ROOM_OFFSETS.bath+house.fit_shift
	check(house.camera.position.distance_to(expected) < .05,"Camera centred on the bathroom: %s vs %s" % [house.camera.position,expected])
	check(house.camera.position.distance_to(camera_before) > 5,"Camera moved across the house")

	# Interior walls in front of the focused room are cut, the room's own walls stay.
	check(house.rooms.sleep.cut.back < .3 and house.rooms.feed.cut.left < .3,"Walls in front of the bathroom are cut away")
	check(house.rooms.bath.cut.left == 1.0 and house.rooms.bath.cut.back == 1.0,"The bathroom's own walls stand")
	check(house.rooms.home.cut.left < .3 and house.rooms.home.cut.back < .3,"The Salon's walls in front of the back corner are cut too")
	check((house.rooms.feed.walls.left.body as StaticBody3D).collision_layer == 0,"A cut wall does not block taps")

	# A slow frame (shader compile on a phone) pauses the glide instead of skipping it.
	house.update_glide(0.0,{})
	var before_t: float = house.glide_t
	await send(payload("feed",22),1)
	house.update_glide(1.5,{})
	check(house.glide_t < .2,"A 1.5 s frame advances the glide by one step only (t=%f)" % house.glide_t)
	# Reduced motion: no glide, a short fade from the background colour.
	var still := payload("home",23)
	still.motion = false
	await send(still,2)
	check(house.glide_t == 1.0 and house.room_anchor.is_equal_approx(house.ROOM_OFFSETS.home+house.fit_shift),"Reduced motion switches without a glide")
	check(house.dip > .5 or house.dip_rect.color.a > 0,"Reduced motion fades the new room in")
	await send(payload("bath",24),70)
	# Eaves over the focused room are hidden; the neighbours keep theirs.
	check(not house.eaves.bath.visible and house.eaves.feed.visible and house.eaves.sleep.visible,"Eaves over the focused bathroom hidden")
	check(house.veil.visible and float((house.veil.material as ShaderMaterial).get_shader_parameter("strength")) > .3,"Neighbouring rooms are veiled")
	check(house.shaders_warmed,"Every room's materials were warmed up before switches")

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

	# Furniture: a coloured sofa keeps its shape (shaded fabric, softened colour), the cat
	# bed and cat tree are real shapes, not boxes.
	var furnished := payload("home",30)
	var sofa := plant(0,0)
	sofa.merge({"product":"sofa","color":"#edc76c","dimensions":{"w":3,"h":1.6,"d":1.4},"bounds":{"w":3,"h":1.6,"d":1.4}},true)
	var bed := plant(3,3)
	bed.merge({"product":"cushion","color":"#cb7c6e","dimensions":{"w":1.2,"h":.25,"d":1},"bounds":{"w":1.2,"h":.25,"d":1}},true)
	var tree := plant(-3,3)
	tree.merge({"product":"catCastle","color":"#c89b6d","dimensions":{"w":.9,"h":1.8,"d":.9},"bounds":{"w":.9,"h":1.8,"d":.9}},true)
	furnished.layout.items = {"s":sofa,"b":bed,"t":tree}
	await send(furnished,3)
	var shaded := 0
	for mesh in house.rooms.home.items.s.find_children("*","MeshInstance3D",true,false):
		for i in mesh.mesh.get_surface_count():
			var m = mesh.get_surface_override_material(i)
			if m is ShaderMaterial:
				shaded += 1
				var c: Color = m.get_shader_parameter("base_color")
				check(c.s <= .43 and c.v <= .83,"Picked fabric colour is softened (%s)" % c.to_html())
	check(shaded > 0,"Coloured sofa uses the shaded fabric material")
	check(house.rooms.home.items.b.find_children("*","MeshInstance3D",true,false).any(func(m): return m.mesh is TorusMesh),"Cat bed has a round rim")
	check(house.rooms.home.items.t.find_children("*","MeshInstance3D",true,false).size() >= 12,"Cat tree is built from posts, platforms and a lookout")

	# High quality indoors uses the window and contact shadows instead of the garden sun.
	var indoor := furnished.duplicate(true)
	var window_item := plant(-5.72,-3.5)
	var window_size := {"w":2.6,"h":2.7,"d":.25}
	window_item.merge({"product":"window","y":2.7,"wall":"left","dimensions":window_size,"bounds":window_size},true)
	indoor.layout.items["window"] = window_item
	indoor.sceneRevision = 31
	indoor.cameraMode = "inside"
	indoor.quality = "high"
	indoor.motion = false
	await send(indoor,3)
	var home: Dictionary = house.rooms.home
	var light: SpotLight3D = home.window_fill
	check(not house.sun_light.visible and not house.sun_light.shadow_enabled,"Outdoor sun cannot cast through the interior walls")
	check(light.visible and light.shadow_enabled and (light.shadow_caster_mask & house.MirrorReflection.WALL_LAYER) == 0,"The window casts shadows from objects in high quality")
	check(house.cat_contact.visible and home.items.s.get_node("FloorContact").visible,"Cat and furnishings both keep their floor contact")
	indoor.quality = "economy"
	await send(indoor,2)
	check(light.visible and not light.shadow_enabled and house.cat_contact.visible,"Economy keeps the window and contact shading")

	# Night and dusk illuminate all four rooms in overview, with one real
	# light per room on balanced/high and emissive materials on every quality.
	var evening := payload("home",32)
	evening.layout = lamp_layout("home")
	evening.rooms = {"sleep":lamp_layout("sleep"),"feed":lamp_layout("feed"),"bath":lamp_layout("bath")}
	evening.motion = false
	house.view.zoom = house.view.min_zoom
	for mode in ["sunset","night"]:
		evening.lighting.mode = mode
		for quality in ["economy","balanced","high"]:
			evening.quality = quality
			await send(evening,5)
			check(house.overview > .95,"Evening lights tested in overview")
			for id in house.rooms:
				var room: Dictionary = house.rooms[id]
				var lamp: OmniLight3D = room.lamps[1]
				var glows: Array = lamp.get_meta("glow")
				check(not glows.is_empty() and glows.all(func(shade): return shade.emission_enabled),"%s bulbs glow at %s/%s" % [id,mode,quality])
				check(room.floor_paint.get_shader_parameter("lamp_fill") > 0.0,"%s has warm floor fill" % id)
				check(room.ceiling.visible == (quality != "economy") and not lamp.visible,"%s respects the overview light budget" % id)
	evening.lighting.lampsOn = false
	await send(evening)
	for id in house.rooms:
		var room: Dictionary = house.rooms[id]
		check(room.lamps.all(func(light): return not light.visible) and room.floor_paint.get_shader_parameter("lamp_fill") == 0.0,"Overview follows the lamp toggle")
		check(room.lamps[1].get_meta("glow").all(func(shade): return not shade.emission_enabled),"The bulb emission switches off")

	# Front and right decorations are cut away in plan view and face the room indoors.
	var extra := payload("home",45)
	var frame := plant(1,5.72)
	var frame_size := {"w":2.4,"h":1.5,"d":.12}
	frame.merge({"product":"painting","wall":"front","y":2.5,"art":"home-terrace","dimensions":frame_size,"bounds":frame_size},true)
	var rack := plant(5.72,1)
	var rack_size := {"w":1.65,"h":.78,"d":.28}
	rack.merge({"product":"spiceRack","wall":"right","y":2.5,"dimensions":rack_size,"bounds":rack_size},true)
	extra.layout.items = {"art":frame,"rack":rack}
	await send(extra,3)
	var painting: Node3D = house.rooms.home.items.art
	var shelf: Node3D = house.rooms.home.items.rack
	check(not painting.visible and not shelf.visible,"The two near sides stay cut away in plan view")
	extra.cameraMode = "inside"
	await send(extra,3)
	check(painting.visible and shelf.visible,"Both new wall mounts appear from inside")
	check((painting.basis.z as Vector3).is_equal_approx(Vector3.FORWARD) and (shelf.basis.z as Vector3).is_equal_approx(Vector3.LEFT),"Both decorated faces face into the room")
	check(painting.find_children("*","MeshInstance3D",true,false).any(func(mesh):
		return mesh.mesh is QuadMesh and mesh.material_override.albedo_texture.resource_path.ends_with("home-terrace.webp")
	),"The new collection's texture is loaded in the 3D frame")

	house.queue_free()
	await process_frame
	if failures:
		print("FAIL house: %d check(s) failed" % failures)
		quit(1)
		return
	print("PASS house: four rooms built once, room switches move the camera only, cutaway walls, per-room patches, shared doorway openings, night overview lighting")
	quit()
