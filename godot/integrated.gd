extends "res://room.gd"
## The whole house (Salon, Yatak odası, Mutfak, Banyo) is built once as one
## connected building on a plinth. The page sends every room's layout; the
## room it shows (`payload.room`) is only the camera focus. Switching rooms
## glides the camera, it never rebuilds. An edit patches only that room's items.
##
## Each room keeps its own orientation (back wall -z, left wall -x), so a
## focused room looks exactly as a single room did, and items keep their
## room-local coordinates. Interior walls in front of the focused room (and all
## interior walls in the overview) are cut down to a low stub, dollhouse style.

var payload: Dictionary = {}
## Scene key of the focused room (room, layout, pet look, care).
var layout_key := ""
var selected_id := ""
var drag_id := ""
var dragging := false
var press_position := Vector2.ZERO
var last_command := -1
var zoomed := false
var bubble: Label3D
var cat_contact: MeshInstance3D
var sun_light: DirectionalLight3D
var contact_plane := PlaneMesh.new()
var contact_materials: Dictionary = {}
## Aliases of the focused room's state (rooms[active_room]).
var item_nodes: Dictionary = {}
var scene_description: Dictionary = {}
var selection: MeshInstance3D
var snapshot_callback: JavaScriptObject
var capture_callback: JavaScriptObject
var capture_pending := false
var model_cache: Dictionary = {}
var active_room := ""
var last_revision := ""
var first_drawn := false
var prewarm_done := false
var next_background_at := 0
var prewarm_total := -1
var prewarm_built := 0
var prewarm_memory := 0.0
var prewarm_video := 0.0
var prewarm_nodes := 0.0
const MirrorReflection := preload("res://mirror_reflection.gd")
const CameraView := preload("res://camera_view.gd")
const Signatures := preload("res://cat_signatures.gd")
const SharedWorldView := preload("res://shared_world_view.gd")
var shared_view: Node3D
## Members' characters in the normal house frame the camera while "Karakterim" is open.
var framing := false
## Pinch / wheel zoom (camera_view.gd). `touches` holds the active fingers by
## index; while two or more are down the emulated mouse (first finger) must
## not tap, walk or drag furniture.
var view := CameraView.new()
var touches: Dictionary = {}
var multi_touch := false
var camera_home := Vector3.ZERO
var plan_basis := Basis.IDENTITY
var reported_zoom := 1.0
var reported_look := Vector2.ZERO
var reported_mode := ""
var inside := false
var inside_room := ""
var inside_layout_revision := ""
var inside_eye := Vector3.ZERO
## First person at your character's eyes ("Göz hizası", payload.firstPerson, inside view only).
var eye_view := false
var editor_eye := false
var editor_focus_token := -1
var editor_eye_position := Vector3.INF
var editor_eye_goal := Vector3.ZERO
var reported_view := ""

const PLAN_PATH := "res://house_plan.json"
var house_plan: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(PLAN_PATH))
var ROOM_IDS: Array = house_plan.rooms.keys()
var ROOM_OFFSETS: Dictionary = {}
var INTERIOR_WALLS: Dictionary = {}
const HOUSE_CENTER := Vector3(-3,0,-3)
## Cut-away wall height as a fraction of the full 2.3 m wall.
const CUT := .17
var house_root: Node3D
var ground_material: StandardMaterial3D
## id -> room geometry, interior door nodes/leaves keyed by side, layout and lights.
var rooms: Dictionary = {}
## Latest layout of every room as sent by the page (the focused room uses payload.layout).
var room_layouts: Dictionary = {}
var cat_look = null
var building := ""
var room_anchor := Vector3.INF
var anchor_room := ""
var overview := 0.0
var overview_center := Vector3.ZERO
var wall_materials: Dictionary = {}
var window_shader: Shader
var window_materials: Dictionary = {}
const WINDOW_COLORS := {
	"day":["9fc2d7","f9e5c1","70978c","fff5d8"],
	"sunset":["8d739d","f6b08a","686381","fff0bf"],
	"night":["1e2f51","506d93","374961","dfebf9"],
}
## Room-switch glide (camera_view.gd glide_*): the camera eases from `glide_from`
## to `glide_to` over `glide_length` seconds with a slight zoom-out arc. Its
## clock advances at most GLIDE_MAX_STEP per frame, so a slow frame pauses the
## glide instead of skipping it (that skip was the old "teleport").
var glide_from := Vector3.INF
var glide_to := Vector3.INF
var glide_t := 1.0
var glide_length := 0.0
var glide_arc := 0.0
## Reduced motion: a short dip to the background colour instead of a glide.
var dip := 0.0
var overlay: CanvasLayer
var veil: ColorRect
var dip_rect: ColorRect
## Roof-edge eaves over each back/left room ("room" -> MeshInstance3D).
var eaves: Dictionary = {}
var shaders_warmed := false
var warm_view: SubViewport
var warm_frames := 0
var fit_key := Vector2.ZERO
var fit_size := 8.8
var fit_shift := Vector3.ZERO
const WALL_FINISH := preload("res://home_wall.gdshader")
const FLOOR_FINISH := preload("res://home_floor.gdshader")
const FLOOR_CONTACT := preload("res://floor_contact.gdshader")
const WOVEN_RUG := preload("res://home_rug.gdshader")
const CONTACT_HEIGHT := .032

## The pet fields that shape the built cat. `effects` and `signatureAt` are
## live fields applied every frame (animated_cat.update_live) and must never
## rebuild or invalidate a prepared room.
func pet_look(pet) -> Dictionary:
	var look: Dictionary = pet.duplicate() if pet is Dictionary else {}
	look.erase("effects")
	look.erase("signatureAt")
	look.erase("signatureVariant")
	return look

func describe(layout: Dictionary) -> Dictionary:
	return {"look":layout.look,"items":layout.items,"care":payload.get("care",{})}

func item_shape(value: Dictionary) -> Dictionary:
	var shape := value.duplicate()
	for field in ["x","y","z","rotation","bounds"]:
		shape.erase(field)
	return shape

func room_offset(id: String) -> Vector3:
	return ROOM_OFFSETS.get(id,Vector3.ZERO)

## Points the room.gd globals (room_root, item_nodes, lamps, door_leaves) at a room.
func bind(id: String) -> void:
	if not rooms.has(id):
		return
	var state: Dictionary = rooms[id]
	room_root = state.root
	item_nodes = state.items
	lamps = state.lamps
	scene_description = state.description

func rebind_active() -> void:
	if rooms.has(active_room):
		bind(active_room)

## Desired layout of a room: the focused one from payload.layout, others from the page's list.
func desired_layout(id: String):
	if id == active_room and payload.has("layout"):
		return payload.layout
	return room_layouts.get(id)

## Brings a room in line with `layout`: builds it, rebuilds it (look changed)
## or patches only the changed items. Returns {rebuilt, changed}.
func sync_room(id: String, layout: Dictionary) -> Dictionary:
	if not rooms.has(id) or rooms[id].description.is_empty() or rooms[id].description.look != layout.look:
		build_room_state(id,layout)
		return {"rebuilt":true,"changed":layout.items.size()}
	var changed := patch_room(id,layout)
	rooms[id].erase("shown_applied")
	return {"rebuilt":false,"changed":changed}

func patch_room(id: String, layout: Dictionary) -> int:
	var state: Dictionary = rooms[id]
	var description: Dictionary = state.description
	var care: Dictionary = payload.get("care",{})
	if description.items == layout.items and description.care == care:
		return 0
	bind(id)
	building = id
	var previous: Dictionary = description.items
	var next: Dictionary = layout.items
	var changed := 0
	for item_id in item_nodes.keys():
		if not next.has(item_id):
			item_nodes[item_id].free()
			item_nodes.erase(item_id)
			changed += 1
	# Filter freed item lights before adding replacements. The ceiling stays alive.
	lamps = lamps.filter(func(light): return is_instance_valid(light))
	for item_id in next:
		var value: Dictionary = next[item_id]
		var care_field: String = {"food":"food","water":"waterDue","litter":"litterDue"}.get(str(value.product),"")
		var care_changed: bool = care_field != "" and description.care.get(care_field) != care.get(care_field)
		if previous.has(item_id) and previous[item_id] == value and not care_changed:
			continue
		changed += 1
		if not care_changed and previous.has(item_id) and item_nodes.has(item_id) and item_shape(previous[item_id]) == item_shape(value):
			var node: Node3D = item_nodes[item_id]
			node.position = Vector3(value.x,value.y,value.z)*.5
			node.rotation.y = item_rotation(value)
			var contact := node.get_node_or_null("FloorContact") as MeshInstance3D
			if contact:
				contact.position.y = CONTACT_HEIGHT-node.position.y
		else:
			if item_nodes.has(item_id):
				item_nodes[item_id].free()
				item_nodes.erase(item_id)
			lamps = lamps.filter(func(light): return is_instance_valid(light))
			make_item(item_id,value)
	state.lamps = lamps
	state.description = describe(layout)
	building = ""
	rebind_active()
	visual_state = []
	return changed

const GENERATED_MODELS := {
	"dining":"furniture/dining", "nightstand":"furniture/nightstand", "desk":"furniture/desk",
	"cactus":"plants/cactus", "flowers":"decor/flowers",
	"clock":"decor/clock", "tableLamp":"furniture/tableLamp", "stringLights":"decor/stringLights",
	"basket":"care/basket", "pouf":"furniture/pouf", "tv":"furniture/tv",
	"painting":"decor/painting", "mirror":"bath/mirror", "counter":"kitchen/counter", "vanity":"bath/vanity",
	"starLamp":"decor/starLamp", "cabinet":"kitchen/cabinet", "fridge":"kitchen/fridge", "bath":"bath/bath",
	"catHouse":"furniture/catHouse", "piano":"furniture/piano", "bench":"furniture/bench"
}

# Adapted geometry keeps its natural proportions inside the catalog placement bounds.
const KENNEY_PRODUCTS := ["dining", "nightstand", "desk", "cactus", "flowers", "tableLamp", "bench", "pouf", "tv", "counter", "cabinet", "fridge", "vanity", "bath", "mirror"]
const HOME_FINISHES := {
	"sofa":["home_upholstery",0], "chair":["home_upholstery",0], "bed":["home_upholstery",0],
	"table":["home_wood",1], "shelf":["home_wood",1], "lamp":["home_brass",2],
	"plant":["home_leaf",2], "palm":["home_leaf",2]
}

var avatar_preview_mode := false
var preview_actor: Node3D
var preview_angle := 0.0

func _ready() -> void:
	for id in ROOM_IDS:
		var origin: Array = house_plan.rooms[id]
		ROOM_OFFSETS[id] = Vector3(origin[0],0,origin[1])*.5
	for door in house_plan.doors:
		INTERIOR_WALLS[door.owner+":"+door.side] = door.neighbor
	Engine.max_fps = 30
	# Nothing simulates physics here (static colliders for taps, ray queries for cameras): one
	# physics step per 30 fps frame instead of two, and fewer catch-up steps after a slow frame.
	Engine.physics_ticks_per_second = 30
	contact_plane.size = Vector2.ONE
	setup_world()
	plan_basis = camera.basis
	# In plan view this depth offset keeps the garden in front of the clip plane.
	camera_home = camera.position+plan_basis.z*30
	camera.far = 200.0
	if not OS.has_feature("web") and DisplayServer.get_name() != "headless":
		build_room("Salon")
	for child in get_children():
		if child is CanvasLayer:
			child.queue_free()
		if child is DirectionalLight3D:
			sun_light = child
	if OS.has_feature("web"):
		snapshot_callback = JavaScriptBridge.create_callback(take_snapshot)
		JavaScriptBridge.get_interface("window").bizimReceive = snapshot_callback
		capture_callback = JavaScriptBridge.create_callback(capture_preview)
		JavaScriptBridge.get_interface("window").bizimCapture = capture_callback
		emit_event({"action":"ready"})
		pause_callback = JavaScriptBridge.create_callback(func(args):
			get_tree().paused = bool(args[0])
			RenderingServer.render_loop_enabled = not bool(args[0])
			if not bool(args[0]) and not active_room.is_empty():
				RenderingServer.frame_post_draw.connect(func(): emit_event({"action":"resumed","room":active_room}),CONNECT_ONE_SHOT))
		JavaScriptBridge.get_interface("window").bizimPause = pause_callback

var pause_callback: JavaScriptObject

func setup_avatar_preview() -> void:
	var world := get_node("WorldEnvironment") as WorldEnvironment
	world.environment.background_color = Color("e8d9c4")
	world.environment.ambient_light_color = Color("fff4e6")
	world.environment.ambient_light_energy = .65
	sun_light.rotation_degrees = Vector3(-34,-27,0)
	sun_light.light_energy = 1.15
	sun_light.shadow_enabled = false
	var stage := MeshInstance3D.new()
	var stand := CylinderMesh.new()
	stand.top_radius = .53
	stand.bottom_radius = .56
	stand.height = .10
	stand.radial_segments = 32
	stage.mesh = stand
	var finish := StandardMaterial3D.new()
	finish.albedo_color = Color("bd9a7c")
	stage.material_override = finish
	add_child(stage)
	stage.position.y = -.05
	preview_actor = preload("res://player_avatar.gd").new()
	add_child(preview_actor)
	camera.size = 1.72
	camera.position = Vector3(0,1.37,3.6)
	camera.look_at(Vector3(0,.70,0))

## `rooms` (every room's layout, sent only when one changes) and the older
## `prewarm` list are stored apart from the frame payload; `layout` (focused
## room) is kept when a frame omits it.
func take_snapshot(args: Array) -> void:
	if args.size() != 1:
		return
	var parsed = JSON.parse_string(str(args[0]))
	if parsed is Dictionary:
		if parsed.get("avatarPreview",false) and not avatar_preview_mode and payload.is_empty():
			avatar_preview_mode = true
			setup_avatar_preview()
		if avatar_preview_mode:
			if parsed.get("look") is Dictionary:
				var first := not is_instance_valid(preview_actor.model)
				preview_actor.dress(parsed.look,0)
				preview_angle = float(parsed.get("angle",0.0))
				if first:
					RenderingServer.frame_post_draw.connect(func(): emit_event({"action":"avatar-preview"}),CONNECT_ONE_SHOT)
			return
		if parsed.get("rooms") is Dictionary:
			for id in parsed.rooms:
				if parsed.rooms[id] is Dictionary and parsed.rooms[id].has("items"):
					room_layouts[str(id)] = parsed.rooms[id]
		parsed.erase("rooms")
		if parsed.get("prewarm") is Array:
			for entry in parsed.prewarm:
				if entry is Dictionary and entry.get("layout") is Dictionary:
					room_layouts[str(entry.room)] = entry.layout
		parsed.erase("prewarm")
		if not parsed.has("layout") and payload.has("layout"):
			parsed["layout"] = payload.layout
		payload = parsed

func capture_preview(args: Array) -> void:
	if capture_pending or payload.is_empty() or payload.get("editing",false):
		return
	var capture_id := str(args[0]).left(80) if not args.is_empty() else ""
	capture_pending = true
	RenderingServer.frame_post_draw.connect(func():
		capture_pending = false
		if payload.is_empty() or payload.get("editing",false):
			return
		var image := get_viewport().get_texture().get_image()
		var factor := minf(720.0/maxf(image.get_width(),image.get_height()),1.0)
		if factor < 1:
			image.resize(maxi(1,int(image.get_width()*factor)),maxi(1,int(image.get_height()*factor)),Image.INTERPOLATE_BILINEAR)
		emit_event({"action":"preview","captureId":capture_id,"room":payload.room,"revision":payload.get("sceneRevision",0),"image":"data:image/webp;base64,"+Marshalls.raw_to_base64(image.save_webp_to_buffer(false,.72))})
	,CONNECT_ONE_SHOT)

func build_house_cat() -> void:
	cat = preload("res://animated_cat.gd").new()
	house_root.add_child(cat)
	cat.configure(payload.get("pet",{}))
	cat_look = pet_look(payload.get("pet",{}))
	cat.position = room_offset(str(payload.get("room","home")))+Vector3(0,0,1.5)
	target = cat.position
	collider(cat,Vector3(.55,.8,.95),Vector3(0,.4,0),"cat","")
	cat_contact = add_contact(cat,Vector2(.96,1.16),"cat")
	bubble = Label3D.new()
	cat.add_child(bubble)
	bubble.position.y = 1.1
	bubble.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	bubble.font_size = 48
	bubble.pixel_size = .003
	selection = MeshInstance3D.new()
	house_root.add_child(selection)
	var outline := ImmediateMesh.new()
	outline.surface_begin(Mesh.PRIMITIVE_LINE_STRIP)
	for corner in [Vector3(-.5,0,-.5),Vector3(.5,0,-.5),Vector3(.5,0,.5),Vector3(-.5,0,.5),Vector3(-.5,0,-.5)]:
		outline.surface_add_vertex(corner)
	outline.surface_end()
	selection.mesh = outline
	var outline_paint := material(Color("5ea7a3"))
	outline_paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	selection.material_override = outline_paint
	selection.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	selection.visible = false

## A matte floor contact under the actual prop that stays put while the camera turns.
## The same mesh/materials serve all rooms and move with furniture during edits.
func add_contact(parent: Node3D, size: Vector2, kind: String) -> MeshInstance3D:
	if not contact_materials.has(kind):
		var paint := ShaderMaterial.new()
		paint.shader = FLOOR_CONTACT
		paint.set_shader_parameter("rounded",.2 if kind == "furniture" else 1.0)
		paint.set_shader_parameter("opacity",.54 if kind == "cat" else .44 if kind == "furniture" else .47)
		contact_materials[kind] = paint
	var contact := MeshInstance3D.new()
	contact.name = "FloorContact"
	contact.mesh = contact_plane
	contact.material_override = contact_materials[kind]
	contact.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	contact.scale = Vector3(size.x,1.0,size.y)
	contact.position.y = CONTACT_HEIGHT-parent.position.y
	contact.visible = inside
	parent.add_child(contact)
	return contact

## Built once: the building's plinth, the garden around it, roof-edge eaves
## over the outer walls, the cat and the selection ring.
func ensure_house() -> void:
	if is_instance_valid(house_root):
		return
	# The native editor's preview room (room.gd build_room) gives way to the house.
	if is_instance_valid(room_root):
		room_root.free()
	house_root = Node3D.new()
	house_root.name = "House"
	add_child(house_root)
	garden = Node3D.new()
	garden.name = "Garden"
	house_root.add_child(garden)
	# Garden lawn (fixed natural palette per time of day, see update_visuals).
	var lawn := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(140,140)
	lawn.mesh = plane
	ground_material = material(Color("cdd3a4"))
	ground_material.roughness = 1.0
	lawn.material_override = ground_material
	lawn.position = Vector3(-3,-.62,-3)
	lawn.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	garden.add_child(lawn)
	build_house_cat()

var decor_built := false
## Lawn, plinth and garden plants: nothing of them is visible from inside a room.
var garden: Node3D

## The plinth, eaves, hedges and garden plants: built after the focused room's
## first frame (background step) so they never delay the first paint.
func build_decor() -> void:
	decor_built = true
	var shell := SurfaceTool.new()
	shell.begin(Mesh.PRIMITIVE_TRIANGLES)
	shell.set_color(Color.WHITE)
	# Brick plinth with a lighter stone lip and a front step.
	add_box(shell,Vector3(-3,-.36,-3),Vector3(13.2,.5,13.2),Color("b07a62"))
	add_box(shell,Vector3(-3,-.125,-3),Vector3(13.4,.05,13.4),Color("e9d6bb"))
	add_box(shell,Vector3(0,-.47,3.95),Vector3(2.2,.3,.8),Color("d9c3a3"))
	add_box(shell,Vector3(3.95,-.47,-6),Vector3(.8,.3,2.2),Color("d9c3a3"))
	# Hedge boxes along the front of the plinth (a fresh sage that suits every theme).
	for spot in [Vector3(-7.6,-.32,4.1),Vector3(-5.2,-.32,4.15),Vector3(4.15,-.32,-8.2),Vector3(4.1,-.32,-2.6)]:
		add_box(shell,spot,Vector3(1.3,.55,.7) if absf(spot.z) > 4 and spot.x < 0 else Vector3(.7,.55,1.3),Color("86a77f"))
	var paint := StandardMaterial3D.new()
	paint.vertex_color_use_as_albedo = true
	paint.roughness = .9
	shell.generate_normals()
	var mesh := shell.commit()
	var node := MeshInstance3D.new()
	node.name = "Plinth"
	node.mesh = mesh
	node.material_override = paint
	garden.add_child(node)
	build_eaves(paint)
	# A few potted plants in the garden (the same CC0 catalogue models).
	for entry in [["home/palm",Vector3(4.6,-.6,1.8),Vector3(1.1,2.4,1.1)],["home/plant",Vector3(1.7,-.6,4.7),Vector3(.8,1.3,.8)],["plants/cactus",Vector3(-2.2,-.6,4.6),Vector3(.5,.9,.5)],["home/plant",Vector3(4.7,-.6,-4.3),Vector3(.8,1.4,.8)],["home/palm",Vector3(-10.4,-.6,3.2),Vector3(1.0,2.2,1.0)],["home/plant",Vector3(3.6,-.6,-10.2),Vector3(.8,1.3,.8)]]:
		var pot := Node3D.new()
		garden.add_child(pot)
		pot.position = entry[1]
		model(entry[0],pot,entry[2])

## Eaves on the outer back/left walls: a tiled roof edge leaning outwards and
## pale beams over the wall tops. One mesh per room (sleep/feed/bath) so the
## eaves over the focused room can be hidden: on a phone they would cover its
## back walls.
func build_eaves(paint: Material) -> void:
	var roof := Color("9c6650")
	var parts := {}
	for id in ["sleep","feed","bath"]:
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		parts[id] = st
	# Back edge (z = -9): x in [-9.5,-3) belongs to the bathroom, [-3,3.5] to the kitchen.
	for i in range(13):
		var along := -9.5+i
		var back: String = "bath" if along+.5 < -3 else "feed"
		var left: String = "bath" if along+.5 < -3 else "sleep"
		add_box(parts[back],Vector3(along+.5,2.52,-9.32),Vector3(1.02,.09,.78),roof.lightened(.06 if i%2 else 0.0),Vector3(-.42,0,0))
		add_box(parts[left],Vector3(-9.32,2.52,along+.5),Vector3(.78,.09,1.02),roof.lightened(0.0 if i%2 else .06),Vector3(0,0,.42))
	for i in range(9):
		var at := -8.25+i*1.5
		add_box(parts["bath" if at < -3 else "feed"],Vector3(at,2.42,-8.6),Vector3(.14,.14,1.6),Color("efe1c8"))
		add_box(parts["bath" if at < -3 else "sleep"],Vector3(-8.6,2.42,at),Vector3(1.6,.14,.14),Color("efe1c8"))
	add_box(parts.bath,Vector3(-6,2.38,-9.05),Vector3(6.2,.16,.2),Color("d8bfa0"))
	add_box(parts.feed,Vector3(.05,2.38,-9.05),Vector3(6.1,.16,.2),Color("d8bfa0"))
	add_box(parts.bath,Vector3(-9.05,2.38,-6),Vector3(.2,.16,6.2),Color("d8bfa0"))
	add_box(parts.sleep,Vector3(-9.05,2.38,.05),Vector3(.2,.16,6.1),Color("d8bfa0"))
	for id in parts:
		var st: SurfaceTool = parts[id]
		st.generate_normals()
		var node := MeshInstance3D.new()
		node.name = "Eaves_"+id
		node.mesh = st.commit()
		node.layers = MirrorReflection.WALL_LAYER
		node.material_override = paint
		house_root.add_child(node)
		eaves[id] = node

## Appends a box (optionally rotated, radians) with vertex colour.
func add_box(st: SurfaceTool, center: Vector3, size: Vector3, color: Color, euler := Vector3.ZERO) -> void:
	var mesh := BoxMesh.new()
	mesh.size = size
	var arrays := mesh.get_mesh_arrays()
	var basis := Basis.from_euler(euler)
	var vertices: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var indices: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
	st.set_color(color)
	for index in indices:
		st.add_vertex(center+basis*vertices[index])

func wall_material(color: Color, pattern: String) -> Material:
	var key := color.to_html(false)+pattern
	if wall_materials.has(key):
		return wall_materials[key]
	var paint := ShaderMaterial.new()
	paint.shader = WALL_FINISH
	paint.set_shader_parameter("base_color",color)
	paint.set_shader_parameter("pattern",["panels","dots","stars","bricks","hearts","waves","diamonds"].find(pattern))
	wall_materials[key] = paint
	return paint

## One wall side as merged geometry (one draw call for the paint, one for the
## trim). `segments` are [center, size] pairs in room-local metres.
func build_wall_surfaces(group: Node3D, segments: Array, look: Dictionary, enclosure := false) -> void:
	var paint := SurfaceTool.new()
	paint.begin(Mesh.PRIMITIVE_TRIANGLES)
	var trim := SurfaceTool.new()
	trim.begin(Mesh.PRIMITIVE_TRIANGLES)
	for segment in segments:
		var pos: Vector3 = segment[0]
		var size: Vector3 = segment[1]
		add_box(paint,pos,size,Color.WHITE)
		add_box(trim,Vector3(pos.x,2.31,pos.z),Vector3(size.x+.043,.070,size.z+.043),Color("e8d4ba"))
		add_box(trim,Vector3(pos.x,2.277,pos.z),Vector3(size.x+.062,.019,size.z+.062),Color("eedbc3"))
		if pos.y-size.y*.5 < .02:
			add_box(trim,Vector3(pos.x,.069,pos.z),Vector3(size.x+.040,.138,size.z+.040),Color("d5bea6"))
			add_box(trim,Vector3(pos.x,.139,pos.z),Vector3(size.x+.057,.016,size.z+.057),Color("eaddc7"))
	var trim_paint := material(Color.WHITE)
	trim_paint.vertex_color_use_as_albedo = true
	var plaster := wall_material(Color(str(look.wall)),str(look.get("wallpaper","plain")))
	for pair in [[paint,plaster],[trim,trim_paint]]:
		var st: SurfaceTool = pair[0]
		st.generate_normals()
		var node := MeshInstance3D.new()
		node.mesh = st.commit()
		node.layers = MirrorReflection.ENCLOSURE_LAYER if enclosure else MirrorReflection.WALL_LAYER
		node.material_override = pair[1]
		if enclosure:
			node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		group.add_child(node)

func build_wall(state: Dictionary, side: String, segments: Array, look: Dictionary) -> void:
	var group := Node3D.new()
	group.name = "Wall_"+side
	state.root.add_child(group)
	build_wall_surfaces(group,segments,look)
	# Taps on a wall stop there instead of reaching the room behind it.
	var body := StaticBody3D.new()
	body.set_meta("kind","wall")
	body.set_meta("id",side)
	state.root.add_child(body)
	for segment in segments:
		var shape := CollisionShape3D.new()
		var box_shape := BoxShape3D.new()
		box_shape.size = segment[1]
		shape.shape = box_shape
		shape.position = segment[0]
		body.add_child(shape)
	state.walls[side] = {"group":group,"body":body}
	state.cut[side] = 1.0

func wall_segment(side: String, start: float, end: float, y: float, height: float, skin := false) -> Array:
	var along := (start+end)*.5
	var span := end-start
	var edge := 2.92 if skin else 3.0
	var depth := .018 if skin else .1
	var at := -edge if side in ["left","back"] else edge
	if side in ["left","right"]:
		return [Vector3(at,y,along),Vector3(depth,height,span)]
	return [Vector3(along,y,at),Vector3(span,height,depth)]

func doorway_segments(side: String, center: float, skin := false) -> Array:
	return [wall_segment(side,-3,center-.6,1.15,2.3,skin),
		wall_segment(side,center+.6,3,1.15,2.3,skin),
		wall_segment(side,center-.6,center+.6,2.17,.26,skin)]

func build_room_wall(state: Dictionary, side: String, look: Dictionary) -> void:
	for door in house_plan.doors:
		if door.owner != state.id or door.side != side:
			continue
		var center := float(door.center)*.5
		build_wall(state,side,doorway_segments(side,center),look)
		var position := Vector3(-3,0,center) if side == "left" else Vector3(center,0,-3)
		make_door(door.neighbor,position,PI/2 if side == "left" else 0.0,side)
		return
	build_wall(state,side,[wall_segment(side,-3,3,1.15,2.3)],look)

## Finish the ceiling and both near walls with this room's own paint. A shared
## wall keeps its structural wall and door in the neighbouring room.
func build_room_enclosure(root: Node3D, id: String, look: Dictionary) -> Node3D:
	var enclosure := Node3D.new()
	enclosure.name = "InteriorEnclosure"
	root.add_child(enclosure)
	var ceiling := box(enclosure,Vector3(0,2.38,0),Vector3(6.1,.10,6.1),Color("ede0ce"))
	ceiling.layers = MirrorReflection.ENCLOSURE_LAYER
	ceiling.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var sides: Array = []
	for side in ["right","front"]:
		var opposite := "left" if side == "right" else "back"
		var segments := [wall_segment(side,-3,3,1.15,2.3,true)]
		for door in house_plan.doors:
			if door.neighbor == id and door.side == opposite:
				segments = doorway_segments(side,float(door.center)*.5,true)
				break
		sides.append_array(segments)
	build_wall_surfaces(enclosure,sides,look,true)
	enclosure.visible = inside
	return enclosure

func build_room_state(id: String, layout: Dictionary) -> void:
	if rooms.has(id) and is_instance_valid(rooms[id].root):
		rooms[id].root.free()
	var root := Node3D.new()
	root.name = "Room_"+id
	house_root.add_child(root)
	root.position = room_offset(id)
	var lamp_list: Array[OmniLight3D] = []
	var state := {"id":id,"root":root,"items":{},"lamps":lamp_list,"doors":{},"door_nodes":{},"walls":{},"cut":{},"applied":{},"description":{}}
	rooms[id] = state
	bind(id)
	building = id
	var look: Dictionary = layout.look
	var floor_color := Color(str(look.floorColor))
	var slab := box(root,Vector3(0,-.109,0),Vector3(6,.218,6),floor_color.darkened(.17))
	slab.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var boards := MeshInstance3D.new()
	var board_mesh := PlaneMesh.new()
	board_mesh.size = Vector2(6,6)
	boards.mesh = board_mesh
	boards.position.y = .003
	boards.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(boards)
	var floor_paint := ShaderMaterial.new()
	floor_paint.shader = FLOOR_FINISH
	floor_paint.set_shader_parameter("base_color",floor_color.lightened(.11 if look.floor == "walnut" else .04))
	floor_paint.set_shader_parameter("stone",look.floor == "stone")
	boards.material_override = floor_paint
	state.floor_nodes = [slab,boards]
	build_room_wall(state,"left",look)
	build_room_wall(state,"back",look)
	state.enclosure = build_room_enclosure(root,id,look)
	for item_id in layout.items:
		make_item(item_id,layout.items[item_id])
	var ceiling := OmniLight3D.new()
	root.add_child(ceiling)
	ceiling.position = Vector3(.25,2.2,.55)
	ceiling.light_color = Color("ffd4a4")
	ceiling.light_specular = .20
	ceiling.omni_range = 5.4
	ceiling.omni_attenuation = 1.25
	state.ceiling = ceiling
	var window_fill := SpotLight3D.new()
	root.add_child(window_fill)
	window_fill.spot_range = 5.6
	window_fill.spot_attenuation = 1.19
	window_fill.spot_angle = 54.0
	window_fill.spot_angle_attenuation = .65
	window_fill.light_specular = .16
	# The window lights the floor and loose objects. The walls get diffuse fill.
	window_fill.light_cull_mask = 1
	window_fill.shadow_caster_mask = 1
	window_fill.shadow_opacity = .5
	window_fill.shadow_blur = 1.55
	window_fill.shadow_bias = .07
	window_fill.shadow_normal_bias = .86
	window_fill.hide()
	state.window_fill = window_fill
	state.floor_paint = floor_paint
	lamps.push_front(ceiling)
	state.lamps = lamps
	state.description = describe(layout)
	building = ""
	rebind_active()
	visual_state = []

func make_door(id: String, pos: Vector3, angle: float, side: String) -> void:
	var node := Node3D.new()
	room_root.add_child(node)
	node.position = pos
	node.rotation.y = angle
	var leaf := Node3D.new()
	node.add_child(leaf)
	var hinge := 1.0 if side == "left" else -1.0
	leaf.position.x = .575*hinge
	rooms[building].doors[side] = leaf
	rooms[building].door_nodes[side] = node
	var center := -.575*hinge
	var panels := SurfaceTool.new()
	panels.begin(Mesh.PRIMITIVE_TRIANGLES)
	add_box(panels,Vector3(center,1,0),Vector3(1.15,2,.061),Color("ba9477"))
	for face in [-1,1]:
		var front := float(face)
		for x in [-.512,.512]:
			add_box(panels,Vector3(center+x,1,.033*front),Vector3(.125,2,.025),Color("b58e71"))
		for y in [.074,.854,1.924]:
			add_box(panels,Vector3(center,y,.034*front),Vector3(.93,.148,.025),Color("be9777"))
		for panel in [[.46,.63],[1.39,.86]]:
			var y: float = panel[0]
			var height: float = panel[1]
			add_box(panels,Vector3(center,y,.033*front),Vector3(.835,height,.018),Color("a98468"))
			add_box(panels,Vector3(center,y,.043*front),Vector3(.774,height-.056,.012),Color("c29e7f"))
		add_box(panels,Vector3(-.98*hinge,.97,.049*front),Vector3(.075,.148,.019),Color("967a53"))
		var handle := sphere(leaf,Vector3(-.983*hinge,1.0,.078*front),Vector3(.057,.047,.069),Color("ba9b5b"))
		handle.material_override.roughness = .42
	panels.generate_normals()
	var skin := MeshInstance3D.new()
	skin.mesh = panels.commit()
	var wood := material(Color.WHITE)
	wood.vertex_color_use_as_albedo = true
	skin.material_override = wood
	leaf.add_child(skin)
	for x in [-.62,.62]:
		box(node,Vector3(x,1,0),Vector3(.099,2.1,.145),Color("e6d5bb"))
		box(node,Vector3(x,1,.061),Vector3(.045,2.1,.039),Color("eee1cf"))
	box(node,Vector3(0,2.048,0),Vector3(1.34,.104,.155),Color("e6d5bb"))
	collider(node,Vector3(1.2,2,.2),Vector3(0,1,0),"door",id)
	var label := Label3D.new()
	node.add_child(label)
	label.name = "Label"
	label.position = Vector3(0,2.2,.07)
	label.text = {"home":"Salon","sleep":"Yatak Odası","feed":"Mutfak","bath":"Banyo"}[id]
	label.font_size = 36
	label.outline_size = 0
	label.pixel_size = .003
	label.modulate = Color("5b4537")
	for mesh in node.find_children("*","MeshInstance3D",true,false):
		mesh.layers = MirrorReflection.WALL_LAYER

## Which room a collider belongs to ("" = the cat or the house itself).
func room_of(node: Node) -> String:
	for id in rooms:
		if is_instance_valid(rooms[id].root) and rooms[id].root.is_ancestor_of(node):
			return id
	return ""

## Which room's floor a world point is on, or "".
func room_at(point: Vector3) -> String:
	for id in rooms:
		var local := point-room_offset(id)
		if absf(local.x) <= 3.0 and absf(local.z) <= 3.0:
			return id
	return ""

func emit_event(event: Dictionary) -> void:
	if not OS.has_feature("web"):
		return
	event["type"] = "bizim-3d"
	JavaScriptBridge.eval("parent.postMessage(" + JSON.stringify(event) + ",location.origin)")

func collider(parent: Node3D, size: Vector3, center: Vector3, kind: String, id: String) -> void:
	var body := StaticBody3D.new()
	body.set_meta("kind",kind)
	body.set_meta("id",id)
	parent.add_child(body)
	var shape := CollisionShape3D.new()
	var volume := BoxShape3D.new()
	volume.size = size.max(Vector3.ONE * 0.06)
	shape.shape = volume
	body.add_child(shape)
	shape.position = center

func collect_bounds(node: Node3D, transform_acc := Transform3D.IDENTITY, precise := false) -> AABB:
	var combined := AABB()
	var first := true
	var transform := transform_acc * node.transform
	if node is MeshInstance3D:
		combined = transform * node.get_aabb()
		if precise:
			# The upholstered models can carry a rotated Blender origin. Transform
			# their vertices so empty corners of the local box don't lift the legs.
			var vertices: PackedVector3Array = node.mesh.get_faces()
			if not vertices.is_empty():
				combined = AABB(transform*vertices[0],Vector3.ZERO)
				for vertex in vertices:
					combined = combined.expand(transform*vertex)
		first = false
	for child in node.get_children():
		if child is Node3D:
			var aabb := collect_bounds(child,transform,precise)
			if aabb.size.length() > 0:
				combined = aabb if first else combined.merge(aabb)
				first = false
	return combined

func model(id: String, parent: Node3D, size: Vector3) -> void:
	var node: Node3D
	var aabb: AABB
	var authored := id.begins_with("home/")
	if not model_cache.has(id):
		var generated_path := "res://assets/" + ("" if authored else "generated/") + id + ".glb"
		var resource := load(generated_path) as PackedScene if ResourceLoader.exists(generated_path) else null
		if resource == null:
			push_warning("Model bulunamadı: " + id)
			var placeholder := MeshInstance3D.new()
			placeholder.mesh = BoxMesh.new()
			placeholder.mesh.size = size
			placeholder.position.y = size.y / 2.0
			parent.add_child(placeholder)
			return
		node = resource.instantiate() as Node3D
		aabb = collect_bounds(node,Transform3D.IDENTITY,id in ["home/sofa","home/chair","home/bed"])
		model_cache[id] = {"scene":resource,"bounds":aabb}
	else:
		var scene: PackedScene = model_cache[id].scene
		node = scene.instantiate() as Node3D
		aabb = model_cache[id].bounds
	parent.add_child(node)
	refine_surfaces(node)
	var factor := Vector3(size.x/maxf(aabb.size.x,0.01),size.y/maxf(aabb.size.y,0.01),size.z/maxf(aabb.size.z,0.01))
	if not authored and id.get_file() in KENNEY_PRODUCTS:
		var uniform := minf(factor.x,factor.y) if id.get_file() in ["cabinet","mirror"] else minf(factor.x,minf(factor.y,factor.z))
		factor = Vector3.ONE*uniform
	node.scale = factor
	node.position = -Vector3(aabb.get_center().x,aabb.position.y,aabb.get_center().z)*factor
	if id.get_file() in ["cabinet","mirror"]:
		node.position.y += (size.y-aabb.size.y*factor.y)/2
		node.position.z += (aabb.size.z*factor.z-size.z)/2

## Shared geometry keeps the original palette; cloth and timber now respond to light.
func refine_surfaces(node: Node) -> void:
	if node is MeshInstance3D:
		for surface in node.mesh.get_surface_count():
			var original := node.get_active_material(surface) as StandardMaterial3D
			if original == null:continue
			var name := original.resource_name.to_lower()
			var kind := -1
			if name != "mat_linen" and ("carpet" in name or "linen" in name or "home_fabric" in name):
				kind = 0
			elif "wood" in name or name == "home_oak":
				kind = 1
			if kind >= 0:
				var detailed := shaded_paint(original.albedo_color,kind)
				detailed.resource_name = original.resource_name
				node.set_surface_override_material(surface,detailed)
	for child in node.get_children():refine_surfaces(child)

func tint_model(node: Node, palette: String, color: Color) -> void:
	if node is MeshInstance3D:
		for surface in range(node.mesh.get_surface_count()):
			var source := node.get_active_material(surface) as StandardMaterial3D
			if source and source.resource_name.ends_with(palette):
				var tinted := source.duplicate() as StandardMaterial3D
				tinted.albedo_color = color
				node.set_surface_override_material(surface,tinted)
	for child in node.get_children():
		tint_model(child,palette,color)

## The colour picker's colour, softened so a saturated pick (e.g. #edc76c on a
## sofa) reads as a cosy fabric or paint instead of a glowing flat block.
static func soft_color(color: Color) -> Color:
	if color.s < .25:
		return color
	return Color.from_hsv(color.h,minf(color.s,.42),minf(color.v,.82))

static var paint_shader: Shader

## Recolours the surfaces whose material name ends with `palette` with a shaded
## material: kind 0 fabric (fine weave, soft sheen, darker seams near the
## floor), 1 painted wood (soft grain), 2 plain (softened flat colour).
func paint_model(node: Node, palette: String, color: Color, kind: int) -> void:
	if kind == 2:
		tint_model(node,palette,soft_color(color))
		return
	apply_paint(node,palette,shaded_paint(color,kind))

func shaded_paint(color: Color, kind: int) -> ShaderMaterial:
	if paint_shader == null:
		paint_shader = Shader.new()
		paint_shader.code = """shader_type spatial;
uniform vec4 base_color:source_color;
uniform int kind = 0;
varying vec3 local_pos;
void vertex(){local_pos = VERTEX;}
void fragment(){
 vec3 c = base_color.rgb;
 if(kind == 0){
  vec3 p = local_pos*170.0;
  float weave = sin(p.x+p.y)*sin(p.z-p.y)*.5+.5;
  float footprint = max(length(dFdx(p)),length(dFdy(p)));
  float detail = 1.0-smoothstep(.8,2.0,footprint);
  c *= mix(1.0,.94+.08*weave,detail);
  float rim = 1.0-clamp(dot(NORMAL,VIEW),0.0,1.0);
  c = mix(c,min(c*1.2+.05,vec3(1.0)),rim*rim*.22);
  c *= mix(.91,1.0,smoothstep(.0,.14,local_pos.y));
  ROUGHNESS = .95;
 } else {
  float grain = sin(local_pos.z*116.0+local_pos.y*113.0+sin(local_pos.x*12.0)*2.0)*.5+.5;
  float detail = 1.0-smoothstep(.7,2.0,length(fwidth(local_pos*116.0)));
  c *= mix(.99,.966+.050*grain,detail);
  ROUGHNESS = .60+.10*grain;
 }
 SPECULAR = kind == 0 ? .22 : .36;
 ALBEDO = c;
}"""
	var shaded := ShaderMaterial.new()
	shaded.shader = paint_shader
	shaded.set_shader_parameter("base_color",soft_color(color))
	shaded.set_shader_parameter("kind",kind)
	return shaded

func apply_paint(node: Node, palette: String, shaded: Material) -> void:
	if node is MeshInstance3D:
		for surface in range(node.mesh.get_surface_count()):
			var source: Material = node.get_active_material(surface)
			if source and source.resource_name.ends_with(palette):
				node.set_surface_override_material(surface,shaded)
	for child in node.get_children():
		apply_paint(child,palette,shaded)

func first_palette(node: Node) -> String:
	if node is MeshInstance3D and node.mesh.get_surface_count()>0:
		var source: Material = node.get_active_material(0)
		if source:
			return source.resource_name
	for child in node.get_children():
		var found := first_palette(child)
		if found != "":
			return found
	return ""

func item_rotation(value: Dictionary) -> float:
	return float({"back":0.0,"left":PI/2,"front":PI,"right":-PI/2}.get(value.wall,deg_to_rad(float(value.rotation))))

func make_item(id: String, value: Dictionary) -> void:
	var root := Node3D.new()
	room_root.add_child(root)
	item_nodes[id] = root
	root.position = Vector3(value.x,value.y,value.z)*0.5
	root.rotation.y = item_rotation(value)
	var dims: Dictionary = value.dimensions
	var size := Vector3(dims.w,dims.h,dims.d)*float(value.scale)*0.5
	var color := Color(str(value.color))
	var product: String = {"velvetSofa":"sofa","moonLamp":"starLamp","cloudRug":"rug","catCastle":"scratchingPost"}.get(str(value.product),str(value.product))
	if product == "fridge":
		# Kiler: the kitchen fridge opens and holds the cold products (pantry.gd).
		Pantry.attach_fridge(root,size,color)
	elif HOME_FINISHES.has(product):
		model("home/"+product,root,size)
		var finish: Array = HOME_FINISHES[product]
		paint_model(root,finish[0],color,finish[1])
	elif product in ["food","water"]:
		pet_bowl(root,size,color,product)
	elif product == "rug":
		woven_rug(root,size,color)
	elif product == "cushion":
		cat_bed(root,size,color)
	elif product == "scratchingPost":
		cat_tree(root,size,color,str(value.product) == "catCastle")
	elif dims.has("model"):
		model(str(dims.model),root,size)
		if color != Color(str(dims.color)):
			paint_model(root,"catalog_accent",color,2)
	elif GENERATED_MODELS.has(product):
		model(GENERATED_MODELS[product],root,size)
		var palette := str({"basket":"linen","pouf":"linen","painting":"oak"}.get(product,""))
		if palette == "":
			palette = first_palette(root)
		if palette != "" and product not in KENNEY_PRODUCTS:
			paint_model(root,palette,color,0 if product in ["basket","pouf"] else 2)
		if product in KENNEY_PRODUCTS:
			# Preserve the catalog color picker while keeping the adapted default palette.
			var defaults: Dictionary = {"tableLamp":["dfc28e"],"vanity":["bc9a75","a9c8db"],"bath":["bc9a75","f0eadc"]}
			if color.to_html(false) not in defaults.get(product,["bc9a75"]):
				var target := str({"pouf":"carpet","bench":"carpet","tableLamp":"metal","bath":"carpetWhite","mirror":"wood"}.get(product,"wood"))
				paint_model(root,"kenney_"+target,color,{"carpet":0,"wood":1}.get(target,2))
	else:
		custom_product(root,product,size,color)
	if value.wall != "floor":
		for child in root.get_children():
			if child is Node3D:
				child.position.y -= size.y/2
	elif product != "rug":
		var rounded := product in ["food","water","lamp","tableLamp","cushion","table","pouf","plant","palm","cactus","flowers"]
		var margin := .25 if rounded else .34
		add_contact(root,Vector2(size.x,size.z)+Vector2.ONE*margin,"round" if rounded else "furniture")
	if product == "mirror":
		var glass := root.find_child("MirrorGlass",true,false) as MeshInstance3D
		if glass:
			var reflection := MirrorReflection.new()
			root.add_child(reflection)
			reflection.configure(glass,camera,self,building if building != "" else active_room)
	var center := Vector3(0,size.y/2,0) if value.wall == "floor" else Vector3.ZERO
	collider(root,size,center,"item",id)
	if product in ["lamp","tableLamp","starLamp","stringLights"]:
		var light := OmniLight3D.new()
		root.add_child(light)
		light.position.y = size.y*.8 if value.wall == "floor" else 0.0
		light.light_color = Color("ffd1a0")
		light.omni_range = 3.0
		light.light_energy = 0
		light.hide()
		light.set_meta("glow",lamp_shades(root,product))
		lamps.append(light)
	if product == "painting":
		var art_id := str(value.get("art","prince-home"))
		var extension := ".png" if art_id.begins_with("prince-") else ".webp"
		var path := "res://assets/art/"+art_id+extension
		if ResourceLoader.exists(path):
			var picture := MeshInstance3D.new()
			var quad := QuadMesh.new()
			quad.size = Vector2(size.x*.84,size.y*.84)
			picture.mesh = quad
			var ink := material(Color.WHITE)
			ink.albedo_texture = load(path)
			ink.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			picture.material_override = ink
			root.add_child(picture)
			picture.position = Vector3(0,0,size.z*.6)
	if product == "basket":
		var detail := sphere(root,Vector3(0,size.y,0),Vector3.ONE*.15,Color("db9d8b"))
		detail.name = "InteractiveDetail"

## Copy only the bulb/shade surfaces so changing one room can never change a
## shared PackedScene material in another room.
func lamp_shades(root: Node3D, product: String) -> Array[StandardMaterial3D]:
	var materials: Array[StandardMaterial3D] = []
	var visible_surfaces: Array = {
		"lamp":["mat_linen"],"tableLamp":["pastel_0"],
		"starLamp":["mat_warm_glow"],"stringLights":["mat_warm_glow"]
	}[product]
	for mesh in root.find_children("*","MeshInstance3D",true,false):
		for surface in mesh.mesh.get_surface_count():
			var original := mesh.mesh.surface_get_material(surface) as StandardMaterial3D
			if original == null or original.resource_name not in visible_surfaces:
				continue
			var shade := original.duplicate() as StandardMaterial3D
			shade.emission_enabled = false
			shade.emission = Color("ffd0a0")
			shade.emission_energy_multiplier = .75
			mesh.set_surface_override_material(surface,shade)
			materials.append(shade)
	return materials

func cylinder(parent: Node3D, pos: Vector3, radius: float, height: float, paint: Material, top := -1.0, sides := 20) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	var mesh := CylinderMesh.new()
	mesh.top_radius = radius if top < 0 else top
	mesh.bottom_radius = radius
	mesh.height = height
	mesh.radial_segments = sides
	mesh.rings = 1
	node.mesh = mesh
	node.material_override = paint
	parent.add_child(node)
	node.position = pos
	return node

func woven_rug(root: Node3D, size: Vector3, color: Color) -> void:
	var plane := PlaneMesh.new()
	plane.size = Vector2(size.x,size.z)
	var weave := ShaderMaterial.new()
	weave.shader = WOVEN_RUG
	weave.set_shader_parameter("yarn",soft_color(color).lerp(Color("989781"),.19))
	var rug := MeshInstance3D.new()
	rug.mesh = plane
	rug.material_override = weave
	rug.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	rug.position.y = .013
	root.add_child(rug)

## Round cat bed: a plump fabric rim around a soft inner cushion.
func cat_bed(root: Node3D, s: Vector3, color: Color) -> void:
	var rim := MeshInstance3D.new()
	var ring := TorusMesh.new()
	ring.inner_radius = .58
	ring.outer_radius = 1.0
	ring.rings = 24
	ring.ring_segments = 10
	rim.mesh = ring
	rim.material_override = shaded_paint(color,0)
	root.add_child(rim)
	rim.scale = Vector3(s.x*.5,s.y/.42,s.z*.5)
	rim.position.y = s.y*.5
	var pad := cylinder(root,Vector3(0,s.y*.2,0),1.0,1.0,shaded_paint(soft_color(color).lightened(.35),0),-1.0,24)
	pad.scale = Vector3(s.x*.34,s.y*.36,s.z*.34)

## Cat tree (and the shop's Kedi Şatosu): a base, a sisal-wrapped post, a
## platform with a dangling pompom and a cushioned lookout on top; the castle
## adds a cubby with a round door and a turret roof with a flag.
func cat_tree(root: Node3D, s: Vector3, color: Color, castle: bool) -> void:
	var wood := shaded_paint(color,1)
	var cloth := shaded_paint(soft_color(color).lightened(.3),0)
	var sisal := material(Color("d9c4a0"))
	var cord := material(Color("b49a70"))
	var top := s.y*(.7 if castle else .84)
	box(root,Vector3(0,.03,0),Vector3(s.x,.06,s.z),soft_color(color).darkened(.1)).material_override = wood
	var r := s.x*.12
	cylinder(root,Vector3(-s.x*.12,top*.5+.03,-s.z*.12),r,top-.03,sisal)
	for i in 5:
		cylinder(root,Vector3(-s.x*.12,.12+i*(top-.2)/4.0,-s.z*.12),r*1.06,.014,cord)
	# Middle platform with a pompom toy.
	var mid := top*.48
	cylinder(root,Vector3(s.x*.08,mid,s.z*.08),s.x*.36,.04,wood)
	cylinder(root,Vector3(s.x*.38,mid-.11,s.z*.2),.004,.2,cord,-1.0,4)
	sphere(root,Vector3(s.x*.38,mid-.22,s.z*.2),Vector3.ONE*.07,Color("e48d8a"))
	# Cushioned lookout.
	cylinder(root,Vector3(0,top,0),s.x*.47,.05,wood)
	var lip := MeshInstance3D.new()
	var ring := TorusMesh.new()
	ring.inner_radius = .78
	ring.outer_radius = 1.0
	ring.ring_segments = 8
	lip.mesh = ring
	lip.material_override = cloth
	root.add_child(lip)
	lip.scale = Vector3(s.x*.44,.35,s.z*.44)
	lip.position.y = top+.05
	cylinder(root,Vector3(0,top+.04,0),s.x*.36,.035,cloth)
	if castle:
		# Cubby on the base with a dark round doorway, turret roof and flag.
		box(root,Vector3(s.x*.18,s.y*.17+.06,s.z*.18),Vector3(s.x*.58,s.y*.34,s.z*.58),Color.WHITE).material_override = wood
		var door := cylinder(root,Vector3(s.x*.18,s.y*.14+.06,s.z*.475),s.x*.14,.02,material(Color("4a3428")))
		door.rotation.x = PI/2
		cylinder(root,Vector3(0,top+.06+(s.y-top-.12)*.5,0),s.x*.5,s.y-top-.12,material(soft_color(color).darkened(.25)),0.0,10)
		cylinder(root,Vector3(0,s.y-.02,0),.006,.12,cord,-1.0,4)
		box(root,Vector3(.04,s.y+.02,0),Vector3(.08,.05,.01),Color("d9695f"))

## A small unlit view outside, shared by the window panes for each time of day.
func window_material(mode: String) -> ShaderMaterial:
	if window_materials.has(mode):
		return window_materials[mode]
	if window_shader == null:
		window_shader = Shader.new()
		window_shader.code = """shader_type spatial;
render_mode unshaded;
uniform vec4 sky : source_color;
uniform vec4 horizon : source_color;
uniform vec4 hills : source_color;
uniform vec4 light_disc : source_color;
uniform float light_height = 0.28;
void fragment() {
	vec3 color = mix(sky.rgb,horizon.rgb,smoothstep(0.05,0.88,UV.y));
	float disc = 1.0-smoothstep(0.064,0.085,length((UV-vec2(0.67,light_height))*vec2(1.0,1.03)));
	color = mix(color,light_disc.rgb,disc*0.92);
	float ridge = 0.74+0.07*sin(UV.x*9.0-1.0)+0.035*sin(UV.x*17.0);
	color = mix(color,hills.rgb,smoothstep(ridge-0.015,ridge+0.012,UV.y));
	ALBEDO = color;
}"""
	var colors: Array = WINDOW_COLORS.get(mode,WINDOW_COLORS.day)
	var paint := ShaderMaterial.new()
	paint.shader = window_shader
	paint.set_shader_parameter("sky",Color(colors[0]))
	paint.set_shader_parameter("horizon",Color(colors[1]))
	paint.set_shader_parameter("hills",Color(colors[2]))
	paint.set_shader_parameter("light_disc",Color(colors[3]))
	paint.set_shader_parameter("light_height",.52 if mode == "sunset" else .29)
	window_materials[mode] = paint
	return paint

func pet_bowl(root: Node3D, size: Vector3, color: Color, product: String) -> void:
	model("home/bowl",root,size)
	tint_model(root,"home_bowl",soft_color(color))
	var care: Dictionary = payload.get("care",{})
	if product == "water":
		var water := material(Color("8ea696") if care.get("waterDue",false) else Color("8abcc4"))
		water.roughness = .27
		var fill := cylinder(root,Vector3(0,size.y*.66,0),size.x*.42,.006,water,-1.0,40)
		fill.scale.z = size.z/size.x
	elif care.get("food",false):
		var feed_mesh := SphereMesh.new()
		feed_mesh.radius = .020
		feed_mesh.height = .026
		feed_mesh.radial_segments = 8
		feed_mesh.rings = 4
		var feed_paint := material(Color.WHITE)
		feed_paint.vertex_color_use_as_albedo = true
		feed_mesh.material = feed_paint
		var kibble := MultiMeshInstance3D.new()
		var batch := MultiMesh.new()
		batch.transform_format = MultiMesh.TRANSFORM_3D
		batch.use_colors = true
		batch.mesh = feed_mesh
		batch.instance_count = 23
		kibble.multimesh = batch
		root.add_child(kibble)
		for i in batch.instance_count:
			var spread := sqrt(float(i)/batch.instance_count)*.28
			var point := size*Vector3(cos(i*2.4)*spread,.45+.07*cos(i*1.5),sin(i*2.4)*spread)
			var shape := Basis.from_scale(Vector3.ONE*(.82+(i%3)*.15)*size.x/.4)
			batch.set_instance_transform(i,Transform3D(shape,point))
			batch.set_instance_color(i,[Color("965f3b"),Color("b17a50"),Color("a5744c")][i%3])

func window_curtain(root: Node3D, size: Vector3, side: int, color: Color) -> void:
	const COLUMNS := 24
	const ROWS := 8
	var points := PackedVector3Array()
	for row in ROWS+1:
		var height := float(row)/ROWS
		var gather := 1.0-.36*exp(-pow((height-.42)*4.8,2.0))
		for col in COLUMNS+1:
			var along := float(col)/COLUMNS
			var fold := sin(along*TAU*5.0+.54*sin(height*PI))
			points.append(Vector3((along-.5)*size.x*.31*gather+side*.029*sin(height*PI),
				(height-.5)*size.y*1.035+fold*.006*(1.0-height),.023*fold*gather+.025*height))
	var fabric := SurfaceTool.new()
	fabric.begin(Mesh.PRIMITIVE_TRIANGLES)
	for row in ROWS:
		for col in COLUMNS:
			var a := row*(COLUMNS+1)+col
			var b := a+COLUMNS+1
			for vertex in [a,b,a+1,a+1,b,b+1]:
				fabric.add_vertex(points[vertex])
	fabric.generate_normals()
	var curtain := MeshInstance3D.new()
	curtain.name = "CurtainLeft" if side < 0 else "CurtainRight"
	curtain.position = Vector3(side*size.x*.442,size.y*.5,size.z*.91)
	curtain.mesh = fabric.commit()
	curtain.material_override = shaded_paint(color,0)
	root.add_child(curtain)

func custom_product(root: Node3D, product: String, s: Vector3, color: Color) -> void:
	if product == "litter":
		var rim := CylinderMesh.new()
		rim.top_radius = 0.5
		rim.bottom_radius = 0.43
		rim.height = 1
		var bowl := MeshInstance3D.new()
		bowl.mesh = rim
		bowl.material_override = material(color)
		root.add_child(bowl)
		bowl.scale = s
		bowl.position.y = s.y/2
		sphere(root,Vector3(0,s.y,0),Vector3(s.x*.83,.03,s.z*.83),Color("b9a58b"))
		if payload.get("care",{}).get("litterDue",false):
			for i in range(3):
				sphere(root,Vector3((i-1)*s.x*.2,s.y+.02,s.z*.1),Vector3.ONE*.055,Color("79583d"))
	elif product == "window":
		var oak := Color("d6bb9e")
		var frame := Color("e8d7bc")
		box(root,Vector3(0,s.y*.5,-s.z*.16),Vector3(s.x,s.y,s.z*.59),oak)
		var pane := MeshInstance3D.new()
		pane.name = "WindowPane"
		var glass := QuadMesh.new()
		glass.size = Vector2(s.x,s.y)*.82
		pane.mesh = glass
		pane.position = Vector3(0,s.y/2,s.z*.38)
		pane.material_override = window_material(str(payload.get("lighting",{}).get("mode","day")))
		pane.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(pane)
		for side in [-1,1]:
			box(root,Vector3(side*s.x*.442,s.y*.5,s.z*.38),Vector3(s.x*.067,s.y*.965,s.z*.61),frame)
			box(root,Vector3(0,s.y*(.5+side*.44),s.z*.38),Vector3(s.x*.95,s.y*.067,s.z*.61),frame)
			window_curtain(root,s,side,color)
		box(root,Vector3(0,s.y*.028,s.z*.44),Vector3(s.x*1.06,s.y*.042,s.z*1.37),oak)
		box(root,Vector3(0,s.y*.5,s.z*.55),Vector3(.025,s.y*.86,.034),frame)
		box(root,Vector3(0,s.y*.5,s.z*.55),Vector3(s.x*.86,.024,.034),frame)
		var rail := cylinder(root,Vector3(0,s.y*1.04,s.z*.86),.016,s.x*1.24,material(Color("90775b")),-1.0,12)
		rail.rotation.z = PI/2
	elif product in ["sideboard","dresser","kitchenIsland","linenTower"]:
		var rows := 3 if product == "dresser" else 2 if product == "linenTower" else 1
		var columns := 2 if product == "sideboard" or product == "kitchenIsland" else 1
		var wood := Color("947050")
		for x in [-.39,.39]:
			for z in [-.35,.35]:
				box(root,Vector3(x*s.x,.07*s.y,z*s.z),s*Vector3(.09,.14,.12),wood)
		box(root,Vector3(0,.54*s.y,0),s*Vector3(.95,.84,.93),color)
		box(root,Vector3(0,.97*s.y,0),s*Vector3(1,.06,1),Color("eee0c7"))
		for row in rows:
			for column in columns:
				var x := ((column+.5)/columns-.5)*s.x*.88
				var y := (.16+(row+.5)*.75/rows)*s.y
				var face := Vector3(x,y,s.z*.48)
				box(root,face,Vector3(s.x*.83/columns,s.y*.71/rows,.022),color.lightened(.12))
				if product == "sideboard":
					var arch := cylinder(root,face+Vector3(0,s.y*.10,.017),s.x*.12,.016,material(wood.lightened(.27)),-1,24)
					arch.rotation.x = PI/2
				box(root,face+Vector3(0,.04*s.y,.027),Vector3(s.x*.16,.026,.026),Color("b38647"))
		if product == "kitchenIsland":
			box(root,Vector3(.20*s.x,s.y+.024,0),s*Vector3(.36,.04,.57),wood)
		elif product == "linenTower":
			for y in [.28,.34,.40]:
				box(root,Vector3(0,s.y*y,s.z*.51),s*Vector3(.53,.045,.12),Color("d9d0b9"))
	elif product == "recordPlayer":
		box(root,Vector3(0,s.y*.22,0),s*Vector3(1,.44,1),color)
		cylinder(root,Vector3(-s.x*.1,s.y*.45,0),s.x*.29,.025,material(Color("323039")),-1,32)
		cylinder(root,Vector3(-s.x*.1,s.y*.54,0),s.x*.095,.009,material(Color("d9a46d")),-1,20)
		box(root,Vector3(s.x*.32,s.y*.58,-s.z*.12),s*Vector3(.045,.06,.54),Color("d6cebe"))
	elif product == "bedThrow":
		for layer in 3:
			var cloth := box(root,Vector3(0,s.y*(layer+.5)/3,0),s*Vector3(1,.31,1-layer*.08),color.lightened(layer*.08))
			cloth.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			box(root,Vector3(0,s.y*(layer+.5)/3,s.z*(.51-layer*.04)),s*Vector3(.90,.08,.025),Color("ecdfc4"))
	elif product == "spiceRack":
		box(root,Vector3(0,.10*s.y,0),s*Vector3(1,.20,1),color)
		for index in 4:
			var x := (index-1.5)*s.x*.21
			var jar := Color(["b9834d","9eac75","cc8266","d6b575"][index])
			cylinder(root,Vector3(x,.49*s.y,.05),s.x*.069,s.y*.58,material(jar),-1,12)
			cylinder(root,Vector3(x,.82*s.y,.05),s.x*.076,s.y*.12,material(Color("dfc8a3")),-1,12)
	elif product == "towelRail":
		box(root,Vector3(0,.87*s.y,.07),Vector3(s.x,.035,.045),Color("a38a65"))
		for x in [-.41,.41]:
			box(root,Vector3(x*s.x,.87*s.y,.035),Vector3(.035,.045,.12),Color("a38a65"))
		box(root,Vector3(-.09*s.x,.45*s.y,.085),s*Vector3(.68,.77,.33),color)
		box(root,Vector3(-.09*s.x,.16*s.y,.10),s*Vector3(.69,.11,.10),Color("dcd9c9"))
	elif product == "scratchingPost" or product == "catHouse":
		box(root,Vector3(0,.05,0),Vector3(s.x,.1,s.z),color)
		box(root,Vector3(0,s.y/2,0),Vector3(s.x*.25,s.y,s.z*.25),Color("bba780"))
		box(root,Vector3(0,s.y,0),Vector3(s.x,.1,s.z),color)
	else:
		# Cabinet-style furniture gets inset doors, feet, handles and functional tops.
		box(root,Vector3(0,s.y*.5,0),s*Vector3(1,.88,1),color)
		box(root,Vector3(0,s.y,0),Vector3(s.x*1.04,.06,s.z*1.04),Color("fff0db"))
		for x in [-.25,.25]:
			box(root,Vector3(x*s.x,s.y*.5,s.z*.505),Vector3(s.x*.45,s.y*.72,.025),color.lightened(.1))
			sphere(root,Vector3(x*s.x,s.y*.55,s.z*.55),Vector3.ONE*.035,Color("816b50"))
		if product in ["counter","vanity"]:
			sphere(root,Vector3(s.x*.22,s.y+.015,0),Vector3(s.x*.35,.04,s.z*.65),Color("657c7e"))
			box(root,Vector3(s.x*.22,s.y+.15,-s.z*.3),Vector3(.04,.3,.04),Color("cbd0cf"))
		if product == "counter":
			for x in [-.33,-.1]:
				for z in [-.2,.2]:
					sphere(root,Vector3(s.x*x,s.y+.015,s.z*z),Vector3.ONE*Vector3(.14,.02,.14),Color("3b4141"))

func layout_key_for_payload() -> String:
	return JSON.stringify([payload.room,payload.layout,pet_look(payload.get("pet",{})),payload.get("care",{})])

## The focused room follows payload.room/layout. Switching to a built room only
## moves the camera (cacheHit); an edit patches only the changed items.
func sync_active() -> void:
	var key := layout_key_for_payload()
	var room := str(payload.room)
	if key == layout_key and room == active_room:
		return
	var started := Time.get_ticks_usec()
	var switched := room != active_room
	var existed := rooms.has(room)
	var look := pet_look(payload.get("pet",{}))
	if cat_look != look and is_instance_valid(cat):
		# Character/coat/accessory change: rebuild only the cat in place.
		cat.configure(payload.get("pet",{}))
		cat_look = look
	active_room = room
	var result := sync_room(room,payload.layout)
	bind(room)
	layout_key = key
	if switched:
		anchor_room = room
	var notification := {"action":"sceneReady","room":room,"incremental":not switched and not result.rebuilt,"changedItems":result.changed,"rootId":room_root.get_instance_id(),"cacheHit":switched and existed and not result.rebuilt,"buildMs":(Time.get_ticks_usec()-started)/1000.0}
	notification["selectedInstance"] = item_nodes[str(payload.selected)].get_instance_id() if item_nodes.has(str(payload.selected)) else 0
	RenderingServer.frame_post_draw.connect(func():
		first_drawn = true
		emit_event(notification),CONNECT_ONE_SHOT)

## After the first frame: build (then keep in step) the other rooms, one per frame.
func sync_background() -> void:
	var web := OS.has_feature("web")
	var now := Time.get_ticks_msec()
	if web and now < next_background_at:
		return
	if not decor_built:
		build_decor()
		next_background_at = now + 160
		return
	if prewarm_total < 0 and not room_layouts.is_empty():
		prewarm_total = 0
		for id in room_layouts:
			if id != active_room and not rooms.has(id):
				prewarm_total += 1
		prewarm_memory = Performance.get_monitor(Performance.MEMORY_STATIC)
		prewarm_video = Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED)
		prewarm_nodes = Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
	for id in ROOM_IDS:
		if id == active_room or not room_layouts.has(id):
			continue
		var layout: Dictionary = room_layouts[id]
		var state = rooms.get(id)
		if state != null and state.description.look == layout.look and state.description.items == layout.items and state.description.care == payload.get("care",{}):
			continue
		var fresh := state == null
		sync_room(id,layout)
		if fresh:
			next_background_at = now + 160
		if fresh and not prewarm_done:
			prewarm_built += 1
			var done := prewarm_built
			var total := maxi(prewarm_total,done)
			RenderingServer.frame_post_draw.connect(func(): emit_event({"action":"prewarmProgress","done":done,"total":total}),CONNECT_ONE_SHOT)
		return
	if prewarm_done and not shaders_warmed and camera_home != Vector3.ZERO and payload.get("quality","balanced") != "economy" and payload.cat.get("journey") == null:
		warm_shaders()
		return
	if not prewarm_done and prewarm_total >= 0:
		prewarm_done = true
		RenderingServer.frame_post_draw.connect(func(): emit_event({"action":"prewarmReady","rooms":rooms.size(),"staticBytes":Performance.get_monitor(Performance.MEMORY_STATIC)-prewarm_memory,"videoBytes":Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED),"videoDeltaBytes":Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED)-prewarm_video,"nodeDelta":Performance.get_monitor(Performance.OBJECT_NODE_COUNT)-prewarm_nodes,"nodes":Performance.get_monitor(Performance.OBJECT_NODE_COUNT)}),CONNECT_ONE_SHOT)

## Zoom that fits the whole building in the view, and the overview's centre.
func house_fit_zoom(visible_size: Vector2, base_size: float) -> float:
	var lo := Vector2(INF,INF)
	var hi := Vector2(-INF,-INF)
	var origin := HOUSE_CENTER+Vector3(0,.9,0)
	for x in [-9.7,3.7]:
		for z in [-9.7,3.7]:
			for y in [-.6,2.7]:
				var p := Vector3(x,y,z)-origin
				var q := Vector2(p.dot(plan_basis.x),p.dot(plan_basis.y))
				lo = lo.min(q)
				hi = hi.max(q)
	var mid := (lo+hi)*.5
	overview_center = HOUSE_CENTER+plan_basis.x*mid.x+plan_basis.y*mid.y
	var half := CameraView.half_extent(visible_size,base_size)
	var extent := (hi-lo)*.5
	return clampf(minf(half.x/maxf(extent.x,.1),half.y/maxf(extent.y,.1))*.97,.1,1.0)

## Height (fraction) a wall should have now.
func wall_target(owner: String, side: String) -> float:
	if inside or framing:
		return 1.0
	var key := owner+":"+side
	if not INTERIOR_WALLS.has(key):
		return 1.0
	# Cut when the room behind the wall is the focused one or lies in front of
	# it towards the camera (+x/+z): for the back corner room that is every
	# interior wall.
	var behind := room_offset(INTERIOR_WALLS[key])
	var focused := room_offset(anchor_room)
	var focus := CUT if behind.x >= focused.x-.01 and behind.z >= focused.z-.01 else 1.0
	return lerpf(focus,CUT,smoothstep(.1,.55,overview))

## Inside a room nothing of the other rooms is visible but what an open door shows, and
## gl_compatibility has no occlusion culling: a room behind a wall would still cost all its
## draw calls and vertices. Their furniture, floors and ceilings are skipped (walls stay: they
## are shared), and so is the garden. A door that opens (a journey, a member walking through)
## brings the room behind it back before it is seen.
func update_room_content() -> void:
	var indoors := inside and not framing and not inside_room.is_empty()
	for id in rooms:
		var state: Dictionary = rooms[id]
		var shown: bool = not indoors or id == inside_room or door_open_between(id,inside_room)
		state.shown = shown
		var visibility := [shown,inside,framing]
		if state.get("shown_applied") == visibility:
			continue
		state.shown_applied = visibility
		var items: Dictionary = state.description.get("items",{})
		for item_id in state.items:
			var side := str(items[item_id].get("wall","floor")) if items.has(item_id) else "floor"
			var whole: bool = side == "floor" or float(state.cut.get(side,1.0)) > .9
			var node: Node3D = state.items[item_id]
			var near_wall := side in ["front","right"]
			node.visible = shown and whole and (not near_wall or inside or framing)
			set_collision(node,node.visible)
		for node in state.get("floor_nodes",[]):
			node.visible = shown
		state.enclosure.visible = (inside or framing) and shown
	garden.visible = not indoors

func door_open_between(a: String, b: String) -> bool:
	for door in house_plan.doors:
		if not ((door.owner == a and door.neighbor == b) or (door.owner == b and door.neighbor == a)):
			continue
		var owner: Dictionary = rooms.get(str(door.owner),{})
		var leaf = owner.get("doors",{}).get(str(door.side))
		if leaf is Node3D and absf(leaf.rotation.y) > .02:
			return true
	return false

func update_walls(delta: float) -> void:
	var k := minf(delta*7,1.0) if payload.get("motion",false) else 1.0
	for id in rooms:
		var state: Dictionary = rooms[id]
		var enclosed: bool = (inside or framing) and state.get("shown",true)
		if state.enclosure.visible != enclosed:
			state.enclosure.visible = enclosed
		for side in state.walls:
			var goal := wall_target(id,side)
			var now: float = state.cut[side]
			now = goal if absf(goal-now) < .002 else lerpf(now,goal,k)
			state.cut[side] = now
			var whole := now > .9
			if state.applied.get(side) == [now,whole]:
				continue
			state.applied[side] = [now,whole]
			state.walls[side].group.scale.y = now
			(state.walls[side].body as StaticBody3D).collision_layer = 1 if whole else 0
			# Items and doors on a cut wall are hidden (and untappable) with it.
			var items: Dictionary = state.description.get("items",{})
			for item_id in state.items:
				if items.has(item_id) and str(items[item_id].get("wall","floor")) == side:
					var node: Node3D = state.items[item_id]
					node.visible = whole and state.get("shown",true)
					set_collision(node,node.visible)
			if state.door_nodes.has(side):
				var door: Node3D = state.door_nodes[side]
				door.get_node("Label").visible = whole

func set_collision(node: Node, enabled: bool) -> void:
	for child in node.get_children():
		if child is StaticBody3D:
			child.collision_layer = 1 if enabled else 0

func avatar_focus() -> Dictionary:
	if payload.get("editing",false) or not is_instance_valid(shared_view):
		return {}
	var avatars = payload.get("avatars")
	if not avatars is Dictionary or not avatars.get("focus") is Dictionary:
		return {}
	var focus: Dictionary = avatars.focus
	return focus if shared_view.actors.has(str(focus.get("id",""))) else {}

func update_editor_eye(delta: float, viewport: Vector2, immediate: bool) -> void:
	var focus: Dictionary = payload.editorTarget if payload.get("editorTarget") is Dictionary else {}
	var token := int(focus.get("token",0))
	if token != editor_focus_token or not view.eye_ready:
		editor_focus_token = token
		var items: Dictionary = payload.layout.get("items",{})
		var pose := CameraView.editor_pose(items,str(focus.get("wall","")),str(focus.get("item","")))
		editor_eye_goal = room_offset(active_room)+pose[0]
		var angles := CameraView.inside_angles(pose[1]-pose[0])
		if not view.eye_ready:
			view.reset_eye(angles.x)
			view.shown_eye_pitch = angles.y
		view.eye_yaw = angles.x
		view.eye_pitch = angles.y
		view.eye_zoom = 1.0
		view.eye_moved = false
	editor_eye_position = editor_eye_goal if immediate else CameraView.follow_position(editor_eye_position,editor_eye_goal,delta,13.0,15.0)
	view.step_eye(delta,immediate)
	camera.position = editor_eye_position
	camera.rotation = Vector3(view.shown_eye_pitch,view.shown_eye_yaw,0)
	camera.fov = CameraView.eye_fov(viewport,view.shown_eye_zoom)

func update_camera(delta: float, state: Dictionary, journey) -> void:
	var viewport := get_viewport().get_visible_rect().size
	var editing: bool = payload.get("editing",false)
	var next_editor_eye: bool = editing and payload.get("editorEye",false)
	if next_editor_eye != editor_eye:
		var keep_angle: bool = next_editor_eye and eye_view and view.eye_ready and inside_room == active_room and payload.get("editorTarget") == null
		editor_eye = next_editor_eye
		cat.visible = not editor_eye
		set_collision(cat,cat.visible)
		if keep_angle:
			editor_eye_position = camera.position
			editor_eye_goal = camera.position
			editor_focus_token = 0
			# The avatar's forward direction is +Z, while the editor lens faces -Z.
			view.eye_yaw = camera.rotation.y
			view.shown_eye_yaw = view.eye_yaw
			view.eye_pitch = camera.rotation.x
			view.shown_eye_pitch = view.eye_pitch
		else:
			editor_eye_position = Vector3.INF
			view.eye_ready = false
		if is_instance_valid(shared_view):
			shared_view.reset_follow()
	# "Karakterim" open: a portrait camera on the member's own character, in the band of the house
	# the editor sheet leaves visible. Leaving it restores the chosen view with a short fade.
	var focus := avatar_focus()
	if not focus.is_empty():
		eye_view = false
		shared_view.set_eye_view(false,editing)
		if not framing:
			framing = true
			if payload.get("motion",false):
				dip = 1.0
		shared_view.frame_avatar(camera,str(focus.id),Vector2(float(focus.get("top",0)),float(focus.get("bottom",1))),delta,not payload.get("motion",false))
		update_overlay(delta,viewport)
		return
	if framing:
		framing = false
		if payload.get("motion",false):
			dip = 1.0
		camera.projection = Camera3D.PROJECTION_PERSPECTIVE if inside else Camera3D.PROJECTION_ORTHOGONAL
		camera.basis = plan_basis
		room_anchor = Vector3.INF
		inside_room = ""
	var requested: bool = editor_eye or (payload.get("cameraMode","plan") == "inside" and not editing)
	if requested != inside:
		inside = requested
		camera.projection = Camera3D.PROJECTION_PERSPECTIVE if inside else Camera3D.PROJECTION_ORTHOGONAL
		camera.far = 48.0 if inside else 200.0
		camera.basis = plan_basis
		room_anchor = Vector3.INF
		inside_room = ""
	var immediate: bool = touches.size() >= 2 or not payload.motion
	var following_player: bool = is_instance_valid(shared_view) and shared_view.has_player() and not editing
	if inside:
		anchor_room = camera_room(state)
		if inside_room != anchor_room:
			# The player lens travels with the actor through the doorway. Only the fixed
			# room camera has to be re-framed when it changes rooms.
			if inside_room.is_empty() or not following_player:
				if not inside_room.is_empty() and payload.get("travelMotion",payload.motion):
					dip = 1.0
				view.reset_inside()
				view.eye_ready = false
				if is_instance_valid(shared_view):
					shared_view.reset_follow()
			inside_room = anchor_room
			inside_layout_revision = ""
		if not editor_eye and inside_layout_revision != last_revision:
			inside_layout_revision = last_revision
			var room_state: Dictionary = rooms.get(inside_room,{})
			inside_eye = CameraView.inside_eye(room_state.get("description",{}).get("items",{}))
		overview = 0.0
		view.step_inside(delta,immediate)
		var eye := editor_eye or eye_requested()
		if eye != eye_view:
			eye_view = eye
			view.eye_ready = false
			if is_instance_valid(shared_view):
				shared_view.reset_follow()
			if payload.get("motion",false):
				dip = 1.0
		if editor_eye:
			update_editor_eye(delta,viewport,immediate)
		elif eye:
			shared_view.eye_camera(camera,inside_room,view,delta,touches.size() >= 2)
		elif following_player:
			shared_view.follow_camera(camera,inside_room,view.shown_inside_look,view.shown_inside_zoom,delta,touches.size() >= 2)
		else:
			var angles := CameraView.inside_angles(CameraView.INSIDE_TARGET-inside_eye)+view.shown_inside_look
			camera.position = room_offset(inside_room)+inside_eye
			camera.rotation = Vector3(angles.y,angles.x,0)
			camera.fov = CameraView.inside_fov(viewport,view.shown_inside_zoom)
	else:
		var base_size := base_camera_size()
		view.set_min_zoom(1.0 if editing else house_fit_zoom(viewport,base_size))
		if not cat.signature_active:
			view.focus = null
		if journey is Dictionary and not was_traveling:
			view.reset()
			zoomed = false
		view.step(delta,viewport,base_size,immediate)
		overview = CameraView.overview_amount(view.shown_zoom,view.min_zoom)
		update_glide(delta,state,following_player)
		camera.size = base_size/view.shown_zoom*(1.0+CameraView.glide_arc_amount(glide_arc,glide_t))
		camera.position = camera_home+room_anchor.lerp(overview_center,overview)+plan_basis.x*view.shown_pan.x+plan_basis.y*view.shown_pan.y
	if not inside and eye_view:
		eye_view = false
	if is_instance_valid(shared_view):
		shared_view.set_eye_view(eye_view,editing)
	was_traveling = journey is Dictionary
	var mode := "inside" if inside else "plan"
	var zoom := view.inside_zoom if inside else view.zoom
	var look := view.inside_look if inside else Vector2.ZERO
	if eye_view:
		zoom = snappedf(view.eye_zoom,.01)
		look = Vector2(1.0 if view.eye_moved else 0.0,0.0)
	var lens := "edit-eye" if editor_eye else "eye" if eye_view else "follow" if inside and is_instance_valid(shared_view) and shared_view.has_player() else "room" if inside else "plan"
	if mode != reported_mode or lens != reported_view or not is_equal_approx(zoom,reported_zoom) or not look.is_equal_approx(reported_look):
		reported_mode = mode
		reported_view = lens
		reported_zoom = zoom
		reported_look = look
		emit_event({"action":"camera","zoom":snappedf(zoom,.01),"overview":not inside and zoom < .999,"mode":mode,"view":lens,"yaw":snappedf(look.x,.01),"pitch":snappedf(look.y,.01)})
	update_overlay(delta,viewport)

## First person needs the inside view and a character of your own in this house.
func eye_requested() -> bool:
	return inside and not framing and bool(payload.get("firstPerson",false)) and is_instance_valid(shared_view) and shared_view.has_player()

func _exit_tree() -> void:
	rooms.clear()

func _process(delta: float) -> void:
	if avatar_preview_mode:
		preview_actor.rotation.y = lerp_angle(preview_actor.rotation.y,preview_angle,minf(delta*10,1))
		preview_actor.update_pose({},delta,true)
		return
	if payload.is_empty() or not payload.has("layout"):
		return
	ensure_house()
	var revision := str(payload.sceneRevision) if payload.has("sceneRevision") else layout_key_for_payload()
	if revision != last_revision or not rooms.has(str(payload.room)):
		last_revision = revision
		sync_active()
	# The web build waits for the focused room's first drawn frame; headless
	# tests (no frame_post_draw) start once that room exists.
	if first_drawn or (not OS.has_feature("web") and rooms.has(active_room)):
		sync_background()
	var state: Dictionary = payload.cat
	var journey = state.get("journey")
	var life: Dictionary = payload.get("life",{}) if payload.get("life") is Dictionary else {}
	var avatar_data: Dictionary = payload.get("avatars",{}) if payload.get("avatars") is Dictionary else {}
	# Spectators use the same actor view without a local player to control the camera or taps.
	# The page still sends a partner's live pose and can frame a character being created.
	var world := life
	if life.is_empty():
		var standing: Dictionary = avatar_data.get("players",{}) if avatar_data.get("players") is Dictionary else {}
		if not standing.is_empty():
			world = {"uid":"","players":standing}
	if not world.is_empty() and not is_instance_valid(shared_view):
		shared_view = SharedWorldView.new()
		house_root.add_child(shared_view)
		shared_view.setup(self)
	if is_instance_valid(shared_view):
		shared_view.update_world(world,delta,bool(payload.get("motion",false)),inside,bool(payload.get("editing",false)))
	update_camera(delta,state,journey)
	if is_instance_valid(shared_view):
		shared_view.report_peer(camera,anchor_room,delta)
	elapsed += delta
	update_walls(delta)
	for id in eaves:
		# Eaves over the room being looked at would hide its back walls on a phone.
		eaves[id].visible = not inside and (id != anchor_room or overview > .5)
	for id in rooms:
		for side in rooms[id].doors:
			var key: String = id+":"+side
			var angle := 0.0
			if journey is Dictionary and journey.stage != "approach" and journey.get("door") == key:
				var swing := -1.45 if side == "left" else 1.45
				angle = swing if journey.to == INTERIOR_WALLS[key] else -swing
			if key in life.get("doors",avatar_data.get("doors",[])):
				angle = -1.45 if side == "left" else 1.45
			var leaf: Node3D = rooms[id].doors[side]
			leaf.rotation.y = lerp_angle(leaf.rotation.y,angle,minf(delta*12,1)) if (payload.motion or journey is Dictionary or not life.is_empty()) else angle
	update_room_content()
	var cat_room := str(state.get("room",active_room))
	var point := room_offset(cat_room)+Vector3(state.x,float(state.get("y",0)),state.z)*.5
	var direction := point-cat.position
	if state.get("shared",false):
		cat.rotation.y = lerp_angle(cat.rotation.y,float(state.get("rotation",0.0)),minf(delta*10.0,1.0))
		cat.scale = Vector3.ONE*.84
	elif direction.length() > .001 and not state.route.is_empty():
		cat.rotation.y = lerp_angle(cat.rotation.y,atan2(direction.x,direction.z),minf(delta*10,1))
	elif cat.signature_active or state.mode in ["idle","sit","pet","attention","play","excited","signature"]:
		var facing := .65
		if inside and anchor_room == cat_room and not cat.signature_active and state.mode in ["idle","sit","pet","attention"]:
			var viewer := camera.position-point
			if Vector2(viewer.x,viewer.z).length_squared() > .04:
				facing = atan2(viewer.x,viewer.z)
		cat.rotation.y = lerp_angle(cat.rotation.y,facing,minf(delta*3,1))
	cat.position = cat.position.lerp(point, minf(delta * 18.0, 1.0)) if direction.length() < 1.5 else point
	if not state.get("shared",false):
		cat.scale = Vector3.ONE
	var sleeping: bool = state.mode == "sleep"
	# Authored clips include their own posture and vertical motion.
	cat.rotation.z = 0.0
	var pet: Dictionary = payload.get("pet",{})
	if payload.editing:
		cat.end_signature()
	if cat.update_live(pet):
		if payload.editing:
			cat.end_signature()
		# Acknowledge the request token so the page stops sending it; `length`
		# lets the page hold the cat still while the signature plays.
		emit_event({"action":"signature","at":String.num_int64(int(float(pet.signatureAt))),"id":cat.active_signature_id,"character":cat.character,"played":cat.signature_active,"length":Signatures.length(cat.active_signature_id)})
		if cat.signature_active and not payload.editing and not inside:
			view.focus = camera_plane(cat.position+Vector3(0,.35,0))
	cat.animate(state,journey is Dictionary or bool(payload.get("catMotion",payload.motion)),delta)
	bubble.text = "Zzz" if sleeping else str(state.thought)
	update_visuals()
	update_pantry(delta)
	selected_id = str(payload.selected) if payload.selected != null else ""
	selection.visible = payload.editing and item_nodes.has(selected_id) and item_nodes[selected_id].visible
	(selection.material_override as StandardMaterial3D).albedo_color = Color("c45e54") if payload.get("issue","") != "" else Color("5ea7a3")
	if selection.visible:
		var item: Node3D = item_nodes[selected_id]
		var value: Dictionary = payload.layout.items[selected_id]
		var dims: Dictionary = value.dimensions
		var size := Vector3(dims.w,dims.h,dims.d)*float(value.scale)*.5
		var floor: bool = value.wall == "floor"
		selection.rotation = Vector3(0 if floor else PI/2,item.rotation.y,0)
		selection.scale = Vector3(size.x+.06,1,(size.z if floor else size.y)+.06)
		selection.global_position = item.global_position + (Vector3.UP*.028 if floor else item.basis.z*(size.z*.5+.024))
		var projection := item.global_position+Vector3.UP*(size.y*.5 if floor else 0.0)
		var screen := camera.unproject_position(projection)
		var viewport_size := get_viewport().get_visible_rect().size
		emit_event({"action":"projection","point":[screen.x/viewport_size.x,screen.y/viewport_size.y]})
	var cmd = payload.get("command")
	if cmd is Dictionary and int(cmd.id) != last_command:
		last_command = int(cmd.id)
		if cmd.type == "follow":
			if inside:
				if is_instance_valid(shared_view) and shared_view.has_player():
					shared_view.looking_at_cat = not shared_view.looking_at_cat
				else:
					view.aim_inside(inside_eye,cat.position-room_offset(inside_room)+Vector3(0,.26,0))
			else:
				zoomed = not zoomed
		if cmd.type == "overview":
			zoomed = false
			view.reset()
			view.reset_inside()
			view.eye_ready = false
		if cmd.type in ["house","whole-house"]:
			# Toggle between the focused room and the whole house.
			if view.zoom < .999 and cmd.type == "house":
				view.reset()
			else:
				view.reset()
				view.zoom = view.min_zoom

var visual_state: Array = []
const Pantry := preload("res://pantry.gd")

## Kiler storage (fridge and pantry cabinet) lives in the kitchen, whichever
## room is focused. `pantry` is a live field like the cat state: it is not part
## of the scene key, so stock changes and door state only update these nodes in
## place. An old web build that sends no `pantry` keeps the kitchen as before.
func update_pantry(delta: float) -> void:
	if not rooms.has("feed"):
		return
	var kitchen: Dictionary = rooms.feed
	var node = kitchen.root.get_node_or_null("Pantry")
	if node and not kitchen.get("shown",true):
		node.visible = false
		return
	var items: Dictionary = kitchen.description.get("items",{})
	if not payload.has("pantry"):
		if node:
			node.visible = false
			node.close_all(items,kitchen.items)
		return
	if node == null:
		node = Pantry.new()
		kitchen.root.add_child(node)
	var data = payload.pantry
	node.refresh(data if data is Dictionary else {},items,kitchen.items,bool(payload.get("editing",false)),bool(payload.get("motion",false)),delta)

func update_visuals() -> void:
	var whole_house := overview > .15
	var next := [payload.lighting,payload.get("furniture",{}),payload.get("quality","balanced"),last_revision,anchor_room,rooms.size(),whole_house,inside,int(payload.get("perfLevel",0))]
	if next == visual_state:
		return
	visual_state = next.duplicate(true)
	var lighting: Dictionary = payload.lighting
	var mode := str(lighting.mode)
	var daylight := mode == "day"
	var dusk := mode == "sunset"
	var quality := str(payload.get("quality","balanced"))
	# The garden sun belongs to the cutaway. Inside, apertures and lamps
	# give local fill and the soft contacts keep the furniture on the floor.
	sun_light.visible = not inside
	sun_light.light_energy = .3 if daylight else .18 if dusk else .025
	sun_light.light_color = Color(str(lighting.sunColor))
	sun_light.shadow_enabled = not inside and quality != "economy"
	cat_contact.visible = inside
	get_viewport().msaa_3d = Viewport.MSAA_DISABLED if quality == "economy" else Viewport.MSAA_4X if quality == "high" else Viewport.MSAA_2X
	get_viewport().positional_shadow_atlas_size = 1024 if inside and quality == "high" else 0
	RenderingServer.directional_shadow_atlas_set_size(2048 if quality == "high" else 1024,false)
	for id in rooms:
		var state: Dictionary = rooms[id]
		var focused: bool = id == anchor_room
		var indoors := inside and focused
		var lit: bool = lighting.lampsOn and (whole_house or focused)
		var budget := 1 if quality == "economy" else 4 if quality == "high" else 2
		if whole_house:
			budget = 0 if quality == "economy" else 1
		for i in state.lamps.size():
			var light: OmniLight3D = state.lamps[i]
			light.visible = lit and i < budget
			light.light_energy = (.43 if i == 0 else .29) if light.visible else 0.0
			if indoors and i == 0:
				light.light_color = Color("ffd8ae") if lit else Color("fff0e1")
				light.light_energy = (.36 if daylight else .20 if dusk else .045)+(.23 if lit else 0.0)
				light.visible = true
			elif i == 0:
				light.light_color = Color("ffd4a4")
			if light.has_meta("glow"):
				for shade in light.get_meta("glow"):
					shade.emission_enabled = lit
		var floor_paint: ShaderMaterial = state.floor_paint
		var floor_fill := .035 if quality == "economy" else .020
		floor_paint.set_shader_parameter("lamp_fill",floor_fill if lit and not daylight else 0.0)
		var items: Dictionary = state.description.get("items",{})
		var primary_window: Node3D
		var open_curtains := false
		for item_id in state.items:
			var root: Node3D = state.items[item_id]
			var active: bool = payload.get("furniture",{}).get(id+":"+str(item_id),false)
			var contact := root.get_node_or_null("FloorContact") as MeshInstance3D
			if contact:
				contact.visible = inside
			var detail := root.get_node_or_null("InteractiveDetail")
			if detail:
				detail.visible = active
			if items.has(item_id) and str(items[item_id].product) == "tv":
				tint_model(root,"kenney_metalDark",Color("82bdc4") if active else Color("454b4d"))
			for curtain_name in ["CurtainLeft","CurtainRight"]:
				var curtain := root.get_node_or_null(curtain_name)
				if curtain:
					curtain.scale.x = .35 if active else 1.0
			var pane := root.get_node_or_null("WindowPane") as MeshInstance3D
			if pane:
				pane.material_override = window_material(mode)
				if primary_window == null or (active and not open_curtains):
					primary_window = root
					open_curtains = active
		var window_fill: SpotLight3D = state.window_fill
		window_fill.visible = indoors and is_instance_valid(primary_window) and int(payload.get("perfLevel",0)) < 2
		window_fill.shadow_enabled = window_fill.visible and quality == "high" and (daylight or dusk)
		if window_fill.visible:
			var inward := primary_window.basis.z
			window_fill.position = primary_window.position+inward*.42+Vector3.UP*.29
			window_fill.look_at(window_fill.global_position+inward+Vector3.DOWN*.61)
			window_fill.light_color = Color("fff3de") if daylight else Color("ffd0a1") if dusk else Color("afc9fa")
			window_fill.light_energy = (.66 if daylight else .47 if dusk else .20)*(1.0 if open_curtains else .77)
	var exterior := Color(str(payload.layout.look.background)) if daylight else Color(str(lighting.background))
	if ground_material:
		# A fixed, natural garden palette (no theme tint: an olive lawn clashed
		# with the purple themes); dimmer at dusk, deep green at night/dark themes.
		ground_material.albedo_color = {"day":Color("8fb08a"),"sunset":Color("86a07f")}.get(mode,Color("3c5044"))
	var environment := get_node_or_null("WorldEnvironment") as WorldEnvironment
	if environment:
		environment.environment.background_color = exterior
		if inside:
			var night_color := Color("e3d3c4") if lighting.lampsOn else Color("b9c6e7")
			environment.environment.ambient_light_color = Color("fff5e8") if daylight else Color("f4ded1") if dusk else night_color
			var night_fill := .35 if lighting.lampsOn else .22
			environment.environment.ambient_light_energy = .54 if daylight else .43 if dusk else night_fill
		else:
			var night_fill := .1 if whole_house and lighting.lampsOn else .055
			environment.environment.ambient_light_color = Color("ffe4d0")
			environment.environment.ambient_light_energy = .32 if daylight else .18 if dusk else night_fill

## First collider under a screen point. With `only_active`, colliders of the
## other rooms are skipped (editing).
func pick(point: Vector2, only_active := false) -> Dictionary:
	var from := camera.project_ray_origin(point)
	var query := PhysicsRayQueryParameters3D.create(from,from+camera.project_ray_normal(point)*200)
	var exclude: Array[RID] = []
	for attempt in 8:
		query.exclude = exclude
		var hit := get_world_3d().direct_space_state.intersect_ray(query)
		if hit.is_empty() or not only_active:
			return hit
		var room := room_of(hit.collider)
		if room == "" or room == active_room:
			return hit
		exclude.append(hit.rid)
	return {}

func place_at(point: Vector2, id: String, drag := false) -> void:
	if not payload.layout.items.has(id):
		return
	var value: Dictionary = payload.layout.items[id]
	if not editor_eye and value.wall in ["front","right"]:
		return
	var offset := room_offset(active_room)
	var plane := Plane(Vector3.UP,float(value.y)*.5)
	if CameraView.WALL_DIRECTIONS.has(value.wall):
		var normal: Vector3 = CameraView.WALL_DIRECTIONS[value.wall]
		plane = Plane(normal,offset.dot(normal)+2.86)
	var result = plane.intersects_ray(camera.project_ray_origin(point),camera.project_ray_normal(point))
	if result != null:
		var pos: Vector3 = (result-offset)*2
		if editor_eye and (absf(pos.x)>5.8 or absf(pos.z)>5.8 or pos.y<-.01 or pos.y>4.6):
			return
		var step := .25 if editor_eye else .1
		var y := float(value.y) if value.wall == "floor" else snappedf(pos.y,step)
		emit_event({"action":"place","id":id,"drag":drag,"point":{"x":snappedf(pos.x,step),"y":y,"z":snappedf(pos.z,step)}})

## Camera-plane (right, up) offset of a world point from the point the zoom-1
## camera looks at in the focused room (room.gd: look_at(0, .9, 0) + offset).
func camera_plane(point: Vector3) -> Vector2:
	var offset := point-(room_offset(active_room)+Vector3(0,.9,0)+fit_shift)
	return Vector2(offset.dot(plan_basis.x),offset.dot(plan_basis.y))

## Zoom-1 framing: the focused room (floor and its walls) fills the view.
func base_camera_size() -> float:
	update_fit(get_viewport().get_visible_rect().size)
	return fit_size*(.8 if zoomed else 1.0)

## Orthographic size and centre shift that fit one room in a viewport (all rooms
## share size and orientation, so one fit serves every room).
func update_fit(visible_size: Vector2) -> void:
	if visible_size == fit_key or not is_instance_valid(camera):
		return
	fit_key = visible_size
	var lo := Vector2(INF,INF)
	var hi := Vector2(-INF,-INF)
	var origin := Vector3(0,.9,0)
	for p in [Vector3(-3,-.15,-3),Vector3(3,-.15,-3),Vector3(-3,-.15,3),Vector3(3,-.15,3),Vector3(-3,2.36,-3),Vector3(3,2.36,-3),Vector3(-3,2.36,3)]:
		var q := Vector2((p-origin).dot(plan_basis.x),(p-origin).dot(plan_basis.y))
		lo = lo.min(q)
		hi = hi.max(q)
	var mid := (lo+hi)*.5
	fit_shift = plan_basis.x*mid.x+plan_basis.y*mid.y
	var aspect := visible_size.x/maxf(visible_size.y,1.0)
	fit_size = maxf(hi.y-lo.y,(hi.x-lo.x)/maxf(aspect,.1))*FIT_MARGIN

const FIT_MARGIN := 1.05
const VEIL_STRENGTH := .42

## The current hop leads the camera while the cat approaches the threshold.
var was_traveling := false

func camera_room(state: Dictionary) -> String:
	if payload.get("editing",false):
		return active_room
	var life: Dictionary = payload.get("life",{}) if payload.get("life") is Dictionary else {}
	var player: Dictionary = life.get("players",{}).get(life.get("uid",""),{})
	if not player.is_empty():
		return str(player.get("room",active_room))
	return str(state.get("room",active_room))

func update_glide(delta: float, state: Dictionary, following_player := false) -> void:
	anchor_room = camera_room(state)
	if following_player:
		var avatar: Node3D = shared_view.actors[shared_view.uid]
		var floor := Vector3(avatar.position.x,0.0,avatar.position.z)
		room_anchor = CameraView.follow_position(room_anchor,floor+fit_shift,delta,10.0,3.8)
		glide_to = room_anchor
		glide_t = 1.0
		return
	var goal := room_offset(anchor_room)+fit_shift
	if room_anchor == Vector3.INF:
		room_anchor = goal
		glide_to = goal
		glide_t = 1.0
	elif not goal.is_equal_approx(glide_to):
		var distance := room_anchor.distance_to(goal)
		if not payload.get("travelMotion",payload.get("motion",false)):
			# Reduced motion: no travel, a short fade in from the background.
			room_anchor = goal
			glide_t = 1.0
			if distance > 1.0:
				dip = 1.0
		elif distance < .3:
			room_anchor = goal
			glide_t = 1.0
		else:
			glide_from = room_anchor
			glide_length = CameraView.glide_length(distance)
			glide_arc = CameraView.glide_arc(distance)
			glide_t = 0.0
		glide_to = goal
	if glide_t < 1.0:
		glide_t = minf(1.0,glide_t+minf(delta,CameraView.GLIDE_MAX_STEP)/maxf(glide_length,.01))
		room_anchor = glide_from.lerp(glide_to,CameraView.glide_ease(glide_t))
		# Progress for the page's diagnostics (data-glide) and the e2e glide test.
		emit_event({"action":"glide","t":snappedf(glide_t,.001),"room":anchor_room})
	else:
		room_anchor = glide_to

## Screen overlay: a soft veil over everything outside the room being looked at
## (neighbouring rooms recede, the focused one reads at a glance), and the
## reduced-motion fade.
func ensure_overlay() -> void:
	if is_instance_valid(overlay):
		return
	overlay = CanvasLayer.new()
	overlay.name = "FocusOverlay"
	add_child(overlay)
	veil = ColorRect.new()
	veil.set_anchors_preset(Control.PRESET_FULL_RECT)
	veil.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var shader := Shader.new()
	shader.code = """shader_type canvas_item;
uniform vec4 edges[8];
uniform int count = 0;
uniform vec4 tint : source_color = vec4(1.0);
uniform float strength = 0.0;
uniform float soft = 20.0;
uniform vec2 size = vec2(1.0);
void fragment(){
 vec2 p = UV*size;
 float d = -100000.0;
 for(int i = 0; i < 8; i++){ if(i >= count){ break; } d = max(d, dot(p-edges[i].xy, edges[i].zw)); }
 COLOR = vec4(tint.rgb, count > 2 ? strength*smoothstep(0.0, soft, d) : 0.0);
}"""
	var paint := ShaderMaterial.new()
	paint.shader = shader
	veil.material = paint
	overlay.add_child(veil)
	dip_rect = ColorRect.new()
	dip_rect.set_anchors_preset(Control.PRESET_FULL_RECT)
	dip_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	dip_rect.color = Color(1,1,1,0)
	overlay.add_child(dip_rect)

func update_overlay(delta: float, visible_size: Vector2) -> void:
	ensure_overlay()
	var lighting: Dictionary = payload.get("lighting",{})
	# A neutral haze (warm white by day, deep blue at night) so it never tints the garden or furniture.
	var tint := Color("1d2433") if lighting.get("mode","day") == "night" else Color("f6f1ea")
	dip = maxf(0.0,dip-delta/.28)
	dip_rect.color = Color(tint,dip*.9)
	var paint := veil.material as ShaderMaterial
	var strength := VEIL_STRENGTH*(1.0-smoothstep(.05,.6,overview))
	veil.visible = not inside and not framing and strength > .01
	if not veil.visible:
		return
	# Silhouette of the framed room's box, from the camera's current anchor, so
	# the clear window glides along with the camera.
	var center := room_anchor-fit_shift
	var points := PackedVector2Array()
	for x in [-3.1,3.1]:
		for z in [-3.1,3.1]:
			for y in [-.2,2.38]:
				points.append(camera.unproject_position(center+Vector3(x,y,z)))
	var hull := Geometry2D.convex_hull(points)
	var middle := Vector2.ZERO
	for i in hull.size()-1:
		middle += hull[i]
	middle /= maxf(hull.size()-1,1)
	var edges: Array[Vector4] = []
	for i in mini(hull.size()-1,8):
		var a := hull[i]
		var b := hull[i+1]
		var normal := Vector2(b.y-a.y,a.x-b.x).normalized()
		if normal.dot(middle-a) > 0:
			normal = -normal
		edges.append(Vector4(a.x,a.y,normal.x,normal.y))
	while edges.size() < 8:
		edges.append(Vector4.ZERO)
	paint.set_shader_parameter("edges",edges)
	paint.set_shader_parameter("count",mini(hull.size()-1,8))
	paint.set_shader_parameter("tint",tint)
	paint.set_shader_parameter("strength",strength)
	paint.set_shader_parameter("soft",visible_size.y*.04)
	paint.set_shader_parameter("size",visible_size)

## Compiles every room's materials before the first switch: on a phone the
## first look at a room otherwise stalls the glide for a second while WebGL
## links shaders. A tiny off-screen view renders one room
## every WARM_GAP frames, so the page stays responsive between the steps.
const WARM_GAP := 12

func warm_shaders() -> void:
	if not is_instance_valid(warm_view):
		warm_view = SubViewport.new()
		warm_view.size = Vector2i(96,96)
		warm_view.render_target_update_mode = SubViewport.UPDATE_DISABLED
		var eye := Camera3D.new()
		eye.projection = Camera3D.PROJECTION_ORTHOGONAL
		eye.size = 9.0
		eye.far = 200
		eye.cull_mask = camera.cull_mask & ~MirrorReflection.ENCLOSURE_LAYER
		warm_view.add_child(eye)
		add_child(warm_view)
		eye.current = true
	var step := warm_frames/WARM_GAP
	var phase := warm_frames%WARM_GAP
	warm_frames += 1
	if step >= ROOM_IDS.size():
		warm_view.queue_free()
		shaders_warmed = true
		visual_state = []
		return
	if phase == 0:
		var eye := warm_view.get_child(0) as Camera3D
		eye.transform = Transform3D(plan_basis,camera_home+room_offset(ROOM_IDS[step])+fit_shift)
		warm_view.render_target_update_mode = SubViewport.UPDATE_ONCE

## Ask the page to start a journey after a tap on another room.
func request_room(id: String) -> void:
	if id == "" or id == active_room or payload.get("editing",false):
		return
	emit_event({"action":"room","id":id})

## Touches are tracked before the GUI/unhandled pass so a pinch is known
## before the emulated mouse events of its first finger are handled.
func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		if event.pressed:
			touches[event.index] = event.position
		else:
			touches.erase(event.index)
		if touches.size() >= 2:
			multi_touch = true
			drag_id = ""
			dragging = true
		elif touches.is_empty() and multi_touch:
			# The first finger's emulated mouse release is handled in this same
			# input flush; only afterwards may a new single tap act again.
			set_deferred("multi_touch",false)
	elif event is InputEventScreenDrag and touches.has(event.index):
		if touches.size() >= 2 and not payload.is_empty():
			var keys := touches.keys()
			var before := [touches[keys[0]],touches[keys[1]]]
			touches[event.index] = event.position
			var viewport := get_viewport().get_visible_rect().size
			var first: Vector2 = touches[keys[0]]
			var second: Vector2 = touches[keys[1]]
			if eye_view:
				var distance: float = before[0].distance_to(before[1])
				var next_distance := first.distance_to(second)
				if distance >= 8.0 and next_distance >= 8.0:
					# Spreading the fingers narrows the lens (closer look); the pair also turns the view.
					view.zoom_eye(next_distance/distance)
					view.drag_eye((first+second-before[0]-before[1])*.5,viewport)
			elif inside:
				var distance: float = before[0].distance_to(before[1])
				var next_distance := first.distance_to(second)
				if distance >= 8.0 and next_distance >= 8.0:
					view.zoom_inside(next_distance/distance)
					view.drag_inside((first+second-before[0]-before[1])*.5,viewport)
			else:
				view.pinch(before[0],before[1],first,second,viewport,base_camera_size())
			get_viewport().set_input_as_handled()
		else:
			touches[event.index] = event.position
	elif event is InputEventMagnifyGesture and not payload.is_empty():
		if eye_view:
			view.zoom_eye(event.factor)
		elif inside:
			view.zoom_inside(event.factor)
		else:
			view.zoom_about(event.factor,event.position,event.position,get_viewport().get_visible_rect().size,base_camera_size())
		get_viewport().set_input_as_handled()

func _unhandled_input(event: InputEvent) -> void:
	if payload.is_empty():
		return
	if inside and event is InputEventKey and event.pressed:
		var turn := Vector2.ZERO
		match event.keycode:
			KEY_LEFT: turn.x = .12
			KEY_RIGHT: turn.x = -.12
			KEY_UP: turn.y = .08
			KEY_DOWN: turn.y = -.08
		if not turn.is_zero_approx():
			if eye_view:
				view.turn_eye(turn)
			else:
				view.turn_inside(turn)
			get_viewport().set_input_as_handled()
			return
	if event is InputEventMouseButton and event.pressed and event.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
		# Mouse wheel and Chrome's trackpad pinch (ctrl+wheel) zoom at the cursor.
		var steps: float = event.factor if event.factor > 0.0 else 1.0
		var factor := pow(1.12,steps if event.button_index == MOUSE_BUTTON_WHEEL_UP else -steps)
		if eye_view:
			view.zoom_eye(factor)
		elif inside:
			view.zoom_inside(factor)
		else:
			view.zoom_about(factor,event.position,event.position,get_viewport().get_visible_rect().size,base_camera_size())
		return
	if multi_touch and (event is InputEventMouseButton or event is InputEventMouseMotion):
		return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			press_position = event.position
			dragging = false
			drag_id = ""
			if payload.editing and not editor_eye:
				var hit := pick(event.position,true)
				if not hit.is_empty() and hit.collider.get_meta("kind","") == "item":
					drag_id = str(hit.collider.get_meta("id"))
					emit_event({"action":"select","id":drag_id})
		else:
			if dragging:
				drag_id = ""
				return
			if payload.editing:
				var hit := pick(event.position,true)
				if not hit.is_empty() and hit.collider.get_meta("kind","") == "item":
					emit_event({"action":"select","id":str(hit.collider.get_meta("id"))})
				elif selected_id != "":
					place_at(event.position,selected_id)
				return
			var hit := pick(event.position)
			if not hit.is_empty():
				var room := room_of(hit.collider)
				var kind := str(hit.collider.get_meta("kind",""))
				if kind == "door":
					var neighbor := str(hit.collider.get_meta("id"))
					if room == active_room or neighbor == active_room:
						emit_event({"action":"door","id":neighbor if room == active_room else room})
					else:
						request_room(room)
					return
				if room != "" and room != active_room:
					# A tap on another room (its furniture or its doors) focuses it.
					if kind != "wall":
						request_room(room)
				elif kind == "item":
					# Rugs, plants and other plain items: the page can walk the character next to them.
					var event_data := {"action":"item","id":str(hit.collider.get_meta("id",""))}
					var floor = Plane(Vector3.UP,0).intersects_ray(camera.project_ray_origin(event.position),camera.project_ray_normal(event.position))
					if floor != null:
						var floor_local: Vector3 = floor-room_offset(active_room)
						if absf(floor_local.x)<=2.7 and absf(floor_local.z)<=2.7:
							event_data["point"] = {"x":floor_local.x*2,"z":floor_local.z*2}
					emit_event(event_data)
				elif kind != "wall":
					emit_event({"action":kind,"id":str(hit.collider.get_meta("id",""))})
				elif is_instance_valid(shared_view) and shared_view.has_player():
					emit_event({"action":"blocked"})
				return
			var point = Plane(Vector3.UP,0).intersects_ray(camera.project_ray_origin(event.position),camera.project_ray_normal(event.position))
			if point == null:
				return
			var room := room_at(point)
			if room != "" and room != active_room:
				request_room(room)
				return
			var local: Vector3 = point-room_offset(active_room)
			if absf(local.x)<=2.7 and absf(local.z)<=2.7:
				emit_event({"action":"walk","point":{"x":local.x*2,"z":local.z*2}})
	if event is InputEventMouseMotion and event.button_mask & MOUSE_BUTTON_MASK_LEFT:
		var distance: Vector2 = event.position-press_position
		if inside and (dragging or distance.length()>5):
			if eye_view:
				view.drag_eye(event.relative if dragging else distance,get_viewport().get_visible_rect().size)
			else:
				view.drag_inside(event.relative if dragging else distance,get_viewport().get_visible_rect().size)
			dragging = true
		elif drag_id != "" and distance.length()>5:
			dragging = true
			place_at(event.position,drag_id,true)
