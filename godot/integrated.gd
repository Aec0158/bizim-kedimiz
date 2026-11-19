extends "res://room.gd"

var payload: Dictionary = {}
var layout_key := ""
var selected_id := ""
var drag_id := ""
var dragging := false
var press_position := Vector2.ZERO
var last_cat := Vector3.ZERO
var last_command := -1
var zoomed := false
var bubble: Label3D
var sun_light: DirectionalLight3D
var item_nodes: Dictionary = {}
var door_leaves: Dictionary = {}
var selection: MeshInstance3D
var snapshot_callback: JavaScriptObject
var capture_callback: JavaScriptObject
var capture_pending := false
var model_cache: Dictionary = {}
var room_cache: Dictionary = {}
var active_room := ""
var last_revision := ""
var scene_description: Dictionary = {}
var first_drawn := false
var prewarm_done := false
var prewarm_index := 0
var prewarm_memory := 0.0
var prewarm_video := 0.0
var prewarm_nodes := 0.0
const CameraView := preload("res://camera_view.gd")
const Signatures := preload("res://cat_signatures.gd")
## Pinch / wheel zoom (camera_view.gd). `touches` holds the active fingers by
## index; while two or more are down the emulated mouse (first finger) must
## not tap, walk or drag furniture.
var view := CameraView.new()
var touches: Dictionary = {}
var multi_touch := false
var camera_home := Vector3.ZERO
var reported_zoom := 1.0

## The pet fields that shape the built cat. `effects` and `signatureAt` are
## live fields applied every frame (animated_cat.update_live) and must never
## rebuild or invalidate a prepared room.
func pet_look(pet) -> Dictionary:
	var look: Dictionary = pet.duplicate() if pet is Dictionary else {}
	look.erase("effects")
	look.erase("signatureAt")
	return look

func remember_scene() -> void:
	scene_description = {"look":payload.layout.look,"items":payload.layout.items,"pet":pet_look(payload.pet),"care":payload.get("care",{})}

func item_shape(value: Dictionary) -> Dictionary:
	var shape := value.duplicate()
	for field in ["x","y","z","rotation","bounds"]:
		shape.erase(field)
	return shape

func patch_scene(key: String, notify: bool = true) -> bool:
	if active_room != str(payload.room) or scene_description.is_empty():
		return false
	if scene_description.look != payload.layout.look:
		return false
	var started := Time.get_ticks_usec()
	if scene_description.pet != pet_look(payload.pet) and is_instance_valid(cat):
		# Character/coat/accessory change: rebuild only the cat in place. The
		# old rig, mounts and effects are freed; collider and bubble stay.
		cat.configure(payload.get("pet",{}))
	var previous: Dictionary = scene_description.items
	var next: Dictionary = payload.layout.items
	var changed := 0
	for id in item_nodes.keys():
		if not next.has(id):
			item_nodes[id].free()
			item_nodes.erase(id)
			changed += 1
	# Filter freed item lights before adding replacements. The ceiling stays alive.
	lamps = lamps.filter(func(light): return is_instance_valid(light))
	for id in next:
		var value: Dictionary = next[id]
		var care_field: String = {"food":"food","water":"waterDue","litter":"litterDue"}.get(str(value.product),"")
		var care_changed: bool = care_field != "" and scene_description.care.get(care_field) != payload.get("care",{}).get(care_field)
		if previous.has(id) and previous[id] == value and not care_changed:
			continue
		changed += 1
		if not care_changed and previous.has(id) and item_nodes.has(id) and item_shape(previous[id]) == item_shape(value):
			var node: Node3D = item_nodes[id]
			node.position = Vector3(value.x,value.y,value.z)*.5
			node.rotation.y = PI/2 if value.wall == "left" else deg_to_rad(float(value.rotation))
		else:
			if item_nodes.has(id):
				item_nodes[id].free()
				item_nodes.erase(id)
			lamps = lamps.filter(func(light): return is_instance_valid(light))
			make_item(id,value)
	layout_key = key
	remember_scene()
	var notification := {"action":"sceneReady","room":active_room,"incremental":true,"changedItems":changed,"rootId":room_root.get_instance_id(),"cacheHit":false,"buildMs":(Time.get_ticks_usec()-started)/1000.0}
	notification["selectedInstance"] = item_nodes[str(payload.selected)].get_instance_id() if item_nodes.has(str(payload.selected)) else 0
	if notify:
		RenderingServer.frame_post_draw.connect(func():
			first_drawn = true
			emit_event(notification),CONNECT_ONE_SHOT)
	return true

const MODELS := {
	"sofa":"sofa", "chair":"armchair", "bed":"bed", "table":"coffee_table",
	"dining":"desk", "shelf":"bookshelf", "nightstand":"nightstand", "desk":"desk",
	"plant":"snake_plant", "palm":"potted_monstera", "cactus":"cactus", "flowers":"vase_flowers",
	"clock":"wall_clock", "lamp":"floor_lamp", "tableLamp":"table_lamp", "stringLights":"string_lights",
	"rug":"rug_round", "cushion":"cat_bed", "bench":"desk", "pouf":"ottoman", "tv":"tv_stand",
	"basket":"basket_storage", "starLamp":"table_lamp", "painting":"picture_frame", "mirror":"mirror_arch"
}

const GENERATED_MODELS := {
	"sofa":"furniture/sofa", "chair":"furniture/chair", "bed":"furniture/bed", "table":"furniture/table",
	"dining":"furniture/dining", "shelf":"furniture/shelf", "nightstand":"furniture/nightstand", "desk":"furniture/desk",
	"plant":"plants/plant", "palm":"plants/palm", "cactus":"plants/cactus", "flowers":"decor/flowers",
	"clock":"decor/clock", "lamp":"furniture/lamp", "tableLamp":"furniture/tableLamp", "stringLights":"decor/stringLights",
	"rug":"furniture/rug", "cushion":"care/cushion", "basket":"care/basket", "pouf":"furniture/pouf", "tv":"furniture/tv",
	"painting":"decor/painting", "mirror":"bath/mirror", "counter":"kitchen/counter", "vanity":"bath/vanity",
	"starLamp":"decor/starLamp", "cabinet":"kitchen/cabinet", "fridge":"kitchen/fridge", "bath":"bath/bath",
	"catHouse":"furniture/catHouse", "piano":"furniture/piano", "bench":"furniture/bench"
}

# Adapted geometry keeps its natural proportions inside the catalog placement bounds.
const KENNEY_PRODUCTS := ["sofa", "chair", "bed", "table", "dining", "shelf", "nightstand", "desk", "plant", "palm", "cactus", "flowers", "lamp", "tableLamp", "rug", "bench", "pouf", "tv", "counter", "cabinet", "fridge", "vanity", "bath", "mirror"]

func _ready() -> void:
	Engine.max_fps = 30
	setup_world()
	if not OS.has_feature("web"):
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

func take_snapshot(args: Array) -> void:
	if args.size() != 1:
		return
	var parsed = JSON.parse_string(str(args[0]))
	if parsed is Dictionary:
		if not parsed.has("layout") and payload.has("layout"):
			parsed["layout"] = payload.layout
		payload = parsed

func capture_preview(_args: Array) -> void:
	if capture_pending or payload.is_empty() or payload.get("editing",false):
		return
	capture_pending = true
	RenderingServer.frame_post_draw.connect(func():
		capture_pending = false
		if payload.is_empty() or payload.get("editing",false):
			return
		var image := get_viewport().get_texture().get_image()
		var factor := minf(720.0/maxf(image.get_width(),image.get_height()),1.0)
		if factor < 1:
			image.resize(maxi(1,int(image.get_width()*factor)),maxi(1,int(image.get_height()*factor)),Image.INTERPOLATE_BILINEAR)
		emit_event({"action":"preview","room":payload.room,"revision":payload.get("sceneRevision",0),"image":"data:image/webp;base64,"+Marshalls.raw_to_base64(image.save_webp_to_buffer(false,.72))})
	,CONNECT_ONE_SHOT)

func build_cat() -> void:
	cat = preload("res://animated_cat.gd").new()
	room_root.add_child(cat)
	cat.configure(payload.get("pet",{}))
	cat.position = Vector3(0,0,1.5)
	target = cat.position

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

func collect_bounds(node: Node3D, transform_acc := Transform3D.IDENTITY) -> AABB:
	var combined := AABB()
	var first := true
	var transform := transform_acc * node.transform
	if node is MeshInstance3D:
		combined = transform * node.get_aabb()
		first = false
	for child in node.get_children():
		if child is Node3D:
			var aabb := collect_bounds(child,transform)
			if aabb.size.length() > 0:
				combined = aabb if first else combined.merge(aabb)
				first = false
	return combined

func model(id: String, parent: Node3D, size: Vector3) -> void:
	var node: Node3D
	var aabb: AABB
	if not model_cache.has(id):
		var generated_path := "res://assets/generated/" + id + ".glb"
		var legacy_path := "res://assets/private/" + id + ".glb"
		var path := generated_path if ResourceLoader.exists(generated_path) else legacy_path
		var resource := load(path) as PackedScene if ResourceLoader.exists(path) else null
		if resource == null:
			push_warning("Model bulunamadı: " + id)
			var placeholder := MeshInstance3D.new()
			placeholder.mesh = BoxMesh.new()
			placeholder.mesh.size = size
			placeholder.position.y = size.y / 2.0
			parent.add_child(placeholder)
			return
		node = resource.instantiate() as Node3D
		aabb = collect_bounds(node)
		model_cache[id] = {"scene":resource,"bounds":aabb}
	else:
		var scene: PackedScene = model_cache[id].scene
		node = scene.instantiate() as Node3D
		aabb = model_cache[id].bounds
	parent.add_child(node)
	var factor := Vector3(size.x/maxf(aabb.size.x,0.01),size.y/maxf(aabb.size.y,0.01),size.z/maxf(aabb.size.z,0.01))
	if id.get_file() in KENNEY_PRODUCTS:
		var uniform := minf(factor.x,factor.y) if id.get_file() in ["cabinet","mirror"] else minf(factor.x,minf(factor.y,factor.z))
		factor = Vector3.ONE*uniform
	node.scale = factor
	node.position = -Vector3(aabb.get_center().x,aabb.position.y,aabb.get_center().z)*factor
	if id.get_file() in ["cabinet","mirror"]:
		node.position.y += (size.y-aabb.size.y*factor.y)/2
		node.position.z += (aabb.size.z*factor.z-size.z)/2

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

func make_item(id: String, value: Dictionary) -> void:
	var root := Node3D.new()
	room_root.add_child(root)
	item_nodes[id] = root
	root.position = Vector3(value.x,value.y,value.z)*0.5
	root.rotation.y = deg_to_rad(float(value.rotation))
	if value.wall == "left":
		root.rotation.y = PI/2
	var dims: Dictionary = value.dimensions
	var size := Vector3(dims.w,dims.h,dims.d)*float(value.scale)*0.5
	var color := Color(str(value.color))
	var product: String = {"velvetSofa":"sofa","moonLamp":"starLamp","cloudRug":"rug","catCastle":"scratchingPost"}.get(str(value.product),str(value.product))
	if product == "fridge":
		# Kiler: the kitchen fridge opens and holds the cold products (pantry.gd).
		Pantry.attach_fridge(root,size,color)
	elif GENERATED_MODELS.has(product) or MODELS.has(product):
		model(GENERATED_MODELS.get(product,MODELS.get(product,"")),root,size)
		var palette := str({"sofa":"navy","chair":"mustard","bed":"blush","table":"oak","shelf":"oak","rug":"terracotta","cushion":"blush","basket":"linen","pouf":"linen","painting":"oak"}.get(product,""))
		if palette == "":
			palette = first_palette(root)
		if palette != "" and product not in KENNEY_PRODUCTS:
			tint_model(root,palette,color)
		if product in KENNEY_PRODUCTS:
			# Preserve the catalog color picker while keeping the adapted default palette.
			var defaults: Dictionary = {"sofa":["cb7c6e"],"chair":["7d9d92"],"bed":["bd8e89","ed9ba4"],"table":["c69569"],"shelf":["bc9a75","c69569"],"plant":["7d9d92"],"lamp":["dfc28e","edc76c"],"tableLamp":["dfc28e"],"rug":["e3d5b8","b2d970"],"fridge":["bc9a75","f0eadc"],"vanity":["bc9a75","a9c8db"],"bath":["bc9a75","f0eadc"]}
			if color.to_html(false) not in defaults.get(product,["bc9a75"]):
				var target := str({"sofa":"carpet","chair":"carpet","bed":"carpet","rug":"carpet","pouf":"carpet","bench":"carpet","plant":"plant","lamp":"metal","tableLamp":"metal","fridge":"metal","bath":"carpetWhite","mirror":"wood"}.get(product,"wood"))
				tint_model(root,"kenney_"+target,color)
	else:
		custom_product(root,product,size,color)
	if value.wall != "floor":
		for child in root.get_children():
			if child is Node3D:
				child.position.y -= size.y/2
	var center := Vector3(0,size.y/2,0) if value.wall == "floor" else Vector3.ZERO
	collider(root,size,center,"item",id)
	if product in ["lamp","tableLamp","starLamp","stringLights"]:
		var light := OmniLight3D.new()
		root.add_child(light)
		light.position.y = size.y*0.8
		light.light_color = Color("ffd1a0")
		light.omni_range = 3.0
		light.light_energy = 0
		lamps.append(light)
	if product == "painting":
		var art_id := str(value.get("art","prince-home"))
		var extension := ".webp" if art_id.begins_with("classic-") else ".png"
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

func custom_product(root: Node3D, product: String, s: Vector3, color: Color) -> void:
	if product in ["food","water","litter","bath"]:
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
		var inside := sphere(root,Vector3(0,s.y,0),Vector3(s.x*.83,.03,s.z*.83),Color("80bfd0") if product == "water" else Color("b9a58b"))
		if product == "water" and payload.get("care",{}).get("waterDue",false):
			inside.material_override = material(Color("9ca98c"))
		if product == "litter" and payload.get("care",{}).get("litterDue",false):
			for i in range(3):
				sphere(root,Vector3((i-1)*s.x*.2,s.y+.02,s.z*.1),Vector3.ONE*.055,Color("79583d"))
		if product == "food" and payload.get("care",{}).get("food",false):
			for i in range(9):
				sphere(root,Vector3(sin(i*2.4)*s.x*.25,s.y+0.02,cos(i*2.4)*s.z*.25),Vector3.ONE*.045,Color("815132"))
	elif product == "window":
		box(root,Vector3(0,s.y/2,0),s,Color("f9edd8"))
		box(root,Vector3(0,s.y/2,s.z*.6),Vector3(s.x*.82,s.y*.82,.015),Color("a7c8d1"))
		for x in [-0.45,0.45]:
			var curtain := box(root,Vector3(x*s.x,s.y/2,s.z),Vector3(s.x*.18,s.y*1.08,.08),Color("b5c5a0"))
			curtain.name = "CurtainLeft" if x<0 else "CurtainRight"
		box(root,Vector3(0,s.y/2,s.z),Vector3(.035,s.y*.84,.035),Color("fff1dc"))
		box(root,Vector3(0,s.y/2,s.z),Vector3(s.x*.84,.035,.035),Color("fff1dc"))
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

func rebuild() -> void:
	if is_instance_valid(room_root):
		remove_child(room_root)
		room_root.queue_free()
	room_root = Node3D.new()
	add_child(room_root)
	lamps = []
	paws = []
	item_nodes = {}
	door_leaves = {}
	var look: Dictionary = payload.layout.look
	box(room_root,Vector3(0,-.12,0),Vector3(6,.22,6),Color("a37963"))
	var rows := 8 if look.floor == "stone" else 16
	var spacing := 6.0/rows
	var tiles := MultiMeshInstance3D.new()
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.use_colors = true
	var tile := BoxMesh.new()
	tile.size = Vector3(.986,.02,spacing-.015)
	var paint := StandardMaterial3D.new()
	paint.vertex_color_use_as_albedo = true
	paint.roughness = .85
	tile.material = paint
	batch.mesh = tile
	batch.instance_count = rows*6
	tiles.multimesh = batch
	room_root.add_child(tiles)
	for row in range(rows):
		for col in range(6):
			var color := Color(str(look.floorColor)).lightened(float((row+col)%3)*.04)
			if look.floor == "walnut":
				color = color.darkened(.25)
			batch.set_instance_transform(row*6+col,Transform3D(Basis.IDENTITY,Vector3(-2.5+col,0,-3+spacing/2+row*spacing)))
			batch.set_instance_color(row*6+col,color)
	# Actual openings, not door meshes painted onto an unbroken wall.
	wall_segment(Vector3(-3,1.15,-1.8),Vector3(.1,2.3,2.4),Color(str(look.wall)))
	wall_segment(Vector3(-3,1.15,1.8),Vector3(.1,2.3,2.4),Color(str(look.wall)))
	wall_segment(Vector3(-3,2.12,0),Vector3(.1,.36,1.2),Color(str(look.wall)))
	if payload.room == "home":
		wall_segment(Vector3(-1.8,1.15,-3),Vector3(2.4,2.3,.1),Color(str(look.wall)))
		wall_segment(Vector3(1,1.15,-3),Vector3(.8,2.3,.1),Color(str(look.wall)))
		wall_segment(Vector3(2.8,1.15,-3),Vector3(.4,2.3,.1),Color(str(look.wall)))
		for x in [0,2]:
			wall_segment(Vector3(x,2.12,-3),Vector3(1.2,.36,.1),Color(str(look.wall)))
	else:
		wall_segment(Vector3(0,1.15,-3),Vector3(6,2.3,.1),Color(str(look.wall)))
	for id in payload.layout.items:
		make_item(id,payload.layout.items[id])
	var ceiling := OmniLight3D.new()
	room_root.add_child(ceiling)
	ceiling.position = Vector3(0,2.25,0)
	ceiling.light_color = Color("ffe0bd")
	ceiling.omni_range = 6
	lamps.append(ceiling)
	make_door("sleep" if payload.room == "home" else "home",Vector3(-2.96,0,0),PI/2)
	if payload.room == "home":
		make_door("feed",Vector3(0,0,-2.96),0)
		make_door("bath",Vector3(2,0,-2.96),0)
	build_cat()
	collider(cat,Vector3(.55,.8,.95),Vector3(0,.4,0),"cat","")
	bubble = Label3D.new()
	cat.add_child(bubble)
	bubble.position.y = 1.1
	bubble.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	bubble.font_size = 48
	bubble.pixel_size = .003
	selection = MeshInstance3D.new()
	room_root.add_child(selection)
	var ring := TorusMesh.new()
	ring.inner_radius = .42
	ring.outer_radius = .46
	selection.mesh = ring
	selection.material_override = material(Color("5ea7a3"))

func wall_segment(pos: Vector3, size: Vector3, color: Color) -> void:
	var wall := box(room_root,pos,size,color)
	var pattern := str(payload.layout.look.get("wallpaper","plain"))
	if pattern != "plain":
		var shader := Shader.new()
		shader.code = """shader_type spatial;
uniform vec4 base_color:source_color;
uniform int pattern=0;
varying vec3 world_position;
varying vec3 world_normal;
void vertex(){world_position=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;world_normal=normalize((MODEL_MATRIX*vec4(NORMAL,0.0)).xyz);}
void fragment(){
 vec2 p=vec2(abs(world_normal.z)>.5?world_position.x:world_position.z,world_position.y);
 vec2 cell=fract(p*3.0);float ink=0.0;
 if(pattern==0){ink=step(.98,cell.x);}
 if(pattern==1){ink=1.0-step(.065,length(cell-.5));}
 if(pattern==2){vec2 d=abs(cell-.5);ink=(1.0-step(.026,min(d.x,d.y)))*(1.0-step(.12,max(d.x,d.y)));}
 if(pattern==3){ink=max(1.0-step(.025,fract(p.y*5.0)),1.0-step(.025,fract(p.x*3.0+floor(p.y*5.0)*.5)));}
 if(pattern==4){vec2 h=(cell-.5)*2.0;h.y=-h.y+.25;float a=h.x*h.x+h.y*h.y-.18;ink=1.0-step(0.0,a*a*a-h.x*h.x*h.y*h.y*h.y);}
 if(pattern==5){ink=1.0-step(.035,abs(cell.y-.5-.18*sin(p.x*9.0)));}
 if(pattern==6){vec2 d=abs(cell-.5);ink=(1.0-step(.3,d.x*1.6+d.y))*.9;}
 ALBEDO=base_color.rgb*(1.0-ink*.14);ROUGHNESS=.9;
}"""
		var paint := ShaderMaterial.new()
		paint.shader = shader
		paint.set_shader_parameter("base_color",color)
		paint.set_shader_parameter("pattern",["panels","dots","stars","bricks","hearts","waves","diamonds"].find(pattern))
		wall.material_override = paint
	box(room_root,Vector3(pos.x,2.32,pos.z),Vector3(size.x+.03,.07,size.z+.03),Color("fff0d9"))

func make_door(id: String, pos: Vector3, angle: float) -> void:
	var node := Node3D.new()
	room_root.add_child(node)
	node.position = pos
	node.rotation.y = angle
	var leaf := Node3D.new()
	node.add_child(leaf)
	leaf.position.x = -.575
	door_leaves[id] = leaf
	box(leaf,Vector3(.575,1,0),Vector3(1.15,2,.08),Color("c89e73"))
	for x in [-.62,.62]:
		box(node,Vector3(x,1,0),Vector3(.08,2.1,.12),Color("f9ebd5"))
	box(node,Vector3(0,2.05,0),Vector3(1.3,.08,.12),Color("f9ebd5"))
	sphere(leaf,Vector3(.98,1,.1),Vector3.ONE*.07,Color("b58b42"))
	collider(node,Vector3(1.2,2,.2),Vector3(0,1,0),"door",id)
	var label := Label3D.new()
	node.add_child(label)
	label.position = Vector3(0,2.2,.07)
	label.text = {"home":"Salon","sleep":"Yatak Odası","feed":"Mutfak","bath":"Banyo"}[id]
	label.font_size = 36
	label.pixel_size = .003
	label.modulate = Color("5b4537")

func change_scene(key: String, notify: bool = true) -> void:
	var started := Time.get_ticks_usec()
	if active_room != "" and is_instance_valid(room_root):
		room_cache[active_room] = {"key":layout_key,"root":room_root,"lamps":lamps,"items":item_nodes,"doors":door_leaves,"cat":cat,"bubble":bubble,"selection":selection,"description":scene_description}
		remove_child(room_root)
		room_root = null
	active_room = str(payload.room)
	var cached: Dictionary = room_cache.get(active_room,{})
	var description: Dictionary = cached.get("description",{})
	# Care changes affect bowl/litter contents, not the prepared room geometry.
	var hit: bool = not description.is_empty() and description.look == payload.layout.look and description.items == payload.layout.items and description.pet == pet_look(payload.pet)
	room_cache.erase(active_room)
	if hit:
		room_root = cached.root
		add_child(room_root)
		lamps = cached.lamps
		item_nodes = cached.items
		door_leaves = cached.doors
		cat = cached.cat
		bubble = cached.bubble
		selection = cached.selection
		scene_description = description
		patch_scene(key,false)
	else:
		if cached.has("root"):
			cached.root.free()
		rebuild()
	layout_key = key
	remember_scene()
	var notification := {"action":"sceneReady","room":active_room,"incremental":false,"rootId":room_root.get_instance_id(),"cacheHit":hit,"buildMs":(Time.get_ticks_usec()-started)/1000.0}
	notification["selectedInstance"] = item_nodes[str(payload.selected)].get_instance_id() if item_nodes.has(str(payload.selected)) else 0
	if notify:
		RenderingServer.frame_post_draw.connect(func():
			first_drawn = true
			emit_event(notification),CONNECT_ONE_SHOT)

func _exit_tree() -> void:
	for saved in room_cache.values():
		saved.root.free()
	room_cache.clear()

func _process(delta: float) -> void:
	if payload.is_empty():
		return
	var revision := str(payload.sceneRevision) if payload.has("sceneRevision") else JSON.stringify([payload.room,payload.layout,pet_look(payload.pet),payload.get("care",{})])
	if revision != last_revision:
		last_revision = revision
		var key := JSON.stringify([payload.room,payload.layout,pet_look(payload.pet),payload.get("care",{})])
		if key != layout_key:
			if not patch_scene(key):
				change_scene(key)
	# Build one cached room per frame, restoring the selected room BEFORE drawing.
	# The first room stays visible and interactive throughout background preparation.
	if first_drawn and not prewarm_done and payload.has("prewarm") and not active_room.is_empty():
		var rooms: Array = payload.prewarm
		if prewarm_index == 0:
			prewarm_memory = Performance.get_monitor(Performance.MEMORY_STATIC)
			prewarm_video = Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED)
			prewarm_nodes = Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
		if prewarm_index < rooms.size():
			var live := payload
			payload = live.duplicate()
			payload.room = rooms[prewarm_index].room
			payload.layout = rooms[prewarm_index].layout
			change_scene(JSON.stringify([payload.room,payload.layout,pet_look(payload.pet),payload.get("care",{})]),false)
			payload = live
			change_scene(layout_key_for_payload(),false)
			prewarm_index += 1
			var done := prewarm_index
			RenderingServer.frame_post_draw.connect(func(): emit_event({"action":"prewarmProgress","done":done,"total":rooms.size()}),CONNECT_ONE_SHOT)
		else:
			change_scene(layout_key_for_payload(),false)
			prewarm_done = true
			RenderingServer.frame_post_draw.connect(func(): emit_event({"action":"prewarmReady","rooms":room_cache.size(),"staticBytes":Performance.get_monitor(Performance.MEMORY_STATIC)-prewarm_memory,"videoBytes":Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED),"videoDeltaBytes":Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED)-prewarm_video,"nodeDelta":Performance.get_monitor(Performance.OBJECT_NODE_COUNT)-prewarm_nodes,"nodes":Performance.get_monitor(Performance.OBJECT_NODE_COUNT)}),CONNECT_ONE_SHOT)
	var state: Dictionary = payload.cat
	var visible_size := get_viewport().get_visible_rect().size
	var base_size := (7.0 if zoomed else 8.8)/minf(visible_size.x/maxf(visible_size.y,1),1)
	if camera_home == Vector3.ZERO:
		camera_home = camera.position
	# The signature close-up (set when it starts, below) ends with it; the
	# camera then eases back to the user's own view.
	if not cat.signature_active:
		view.focus = null
	view.step(delta,visible_size,base_size,touches.size() >= 2 or not payload.motion)
	camera.size = base_size/view.shown_zoom
	if not is_equal_approx(view.zoom,reported_zoom):
		reported_zoom = view.zoom
		emit_event({"action":"camera","zoom":snappedf(view.zoom,.01)})
	camera.position = camera_home+camera.basis.x*view.shown_pan.x+camera.basis.y*view.shown_pan.y
	for id in door_leaves:
		var journey = state.get("journey")
		var angle := -1.3 if journey is Dictionary and journey.get("door") == id else 0.0
		var leaf: Node3D = door_leaves[id]
		leaf.rotation.y = lerp_angle(leaf.rotation.y,angle,minf(delta*6,1)) if payload.motion else angle
	var point := Vector3(state.x,0,state.z)*.5
	var direction := point-cat.position
	if direction.length() > .001 and not state.route.is_empty():
		cat.rotation.y = lerp_angle(cat.rotation.y,atan2(direction.x,direction.z),minf(delta*10,1))
	elif cat.signature_active or state.mode in ["idle","sit","pet","attention","play","excited","signature"]:
		cat.rotation.y = lerp_angle(cat.rotation.y,.65,minf(delta*3,1))
	cat.position = point
	var sleeping: bool = state.mode == "sleep"
	# Authored clips include their own posture and vertical motion.
	cat.rotation.z = 0.0
	cat.scale = Vector3.ONE
	var pet: Dictionary = payload.get("pet",{})
	if cat.update_live(pet):
		# Acknowledge the request token so the page stops sending it; `length`
		# lets the page hold the cat still while the signature plays.
		emit_event({"action":"signature","at":String.num_int64(int(float(pet.signatureAt))),"id":cat.signature_id,"character":cat.character,"played":cat.signature_active,"length":Signatures.length(cat.signature_id)})
		if cat.signature_active and not payload.editing:
			view.focus = camera_plane(cat.position+Vector3(0,.35,0))
	cat.animate(state,payload.motion)
	bubble.text = "Zzz" if sleeping else str(state.thought)
	update_visuals()
	update_pantry(delta)
	selected_id = str(payload.selected) if payload.selected != null else ""
	selection.visible = payload.editing and item_nodes.has(selected_id)
	(selection.material_override as StandardMaterial3D).albedo_color = Color("c45e54") if payload.get("issue","") != "" else Color("5ea7a3")
	if selection.visible:
		var item: Node3D = item_nodes[selected_id]
		selection.position = item.position + Vector3(0,.03,0)
		var screen := camera.unproject_position(item.position+Vector3(0,.4,0))
		var viewport_size := get_viewport().get_visible_rect().size
		emit_event({"action":"projection","point":[screen.x/viewport_size.x,screen.y/viewport_size.y]})
	var cmd = payload.get("command")
	if cmd is Dictionary and int(cmd.id) != last_command:
		last_command = int(cmd.id)
		if cmd.type == "follow":
			zoomed = not zoomed
		if cmd.type == "overview":
			zoomed = false
			view.reset()

var visual_state: Array = []
const Pantry := preload("res://pantry.gd")

## Kiler storage (fridge and pantry cabinet). `pantry` is a live field like the
## cat state: it is not part of the scene key, so stock changes and door state
## only update these nodes in place. An old web build that sends no `pantry`
## keeps the room as before (fridge closed and empty).
func update_pantry(delta: float) -> void:
	var node := room_root.get_node_or_null("Pantry")
	if not payload.has("pantry"):
		if node:
			node.visible = false
			node.close_all(payload.layout.items,item_nodes)
		return
	if node == null:
		node = Pantry.new()
		room_root.add_child(node)
	var data = payload.pantry
	node.refresh(data if data is Dictionary else {},payload.layout.items,item_nodes,bool(payload.get("editing",false)),bool(payload.get("motion",false)),delta)

func update_visuals() -> void:
	var next := [payload.lighting,payload.get("furniture",{}),payload.get("quality","balanced"),last_revision,room_root.get_instance_id()]
	if next == visual_state:
		return
	visual_state = next.duplicate(true)
	var lighting: Dictionary = payload.lighting
	sun_light.light_energy = .3 if lighting.mode == "day" else .18 if lighting.mode == "sunset" else .025
	sun_light.light_color = Color(str(lighting.sunColor))
	sun_light.shadow_enabled = payload.get("quality","balanced") != "economy"
	get_viewport().msaa_3d = Viewport.MSAA_DISABLED if payload.get("quality","balanced") == "economy" else Viewport.MSAA_2X
	for light in lamps:
		light.light_energy = .18 if lighting.lampsOn else 0
	for id in item_nodes:
		var root: Node3D = item_nodes[id]
		var active: bool = payload.get("furniture",{}).get(str(payload.room)+":"+str(id),false)
		var detail := root.get_node_or_null("InteractiveDetail")
		if detail:
			detail.visible = active
		if str(payload.layout.items[id].product) == "tv":
			tint_model(root,"kenney_metalDark",Color("82bdc4") if active else Color("454b4d"))
		for curtain_name in ["CurtainLeft","CurtainRight"]:
			var curtain := root.get_node_or_null(curtain_name)
			if curtain:
				curtain.scale.x = .35 if active else 1.0
	var environment := get_node_or_null("WorldEnvironment") as WorldEnvironment
	if environment:
		environment.environment.background_color = Color(str(payload.layout.look.background)) if lighting.mode == "day" else Color(str(lighting.background))
		environment.environment.ambient_light_energy = .32 if lighting.mode == "day" else .18 if lighting.mode == "sunset" else .055

func pick(point: Vector2) -> Dictionary:
	var from := camera.project_ray_origin(point)
	var to := from+camera.project_ray_normal(point)*100
	return get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(from,to))

func place_at(point: Vector2, id: String) -> void:
	if not payload.layout.items.has(id):
		return
	var value: Dictionary = payload.layout.items[id]
	var plane := Plane(Vector3.UP,float(value.y)*.5)
	if value.wall == "back":
		plane = Plane(Vector3.BACK,-2.86)
	elif value.wall == "left":
		plane = Plane(Vector3.RIGHT,-2.86)
	var result = plane.intersects_ray(camera.project_ray_origin(point),camera.project_ray_normal(point))
	if result != null:
		var pos: Vector3 = result*2
		if value.wall == "floor":
			pos.y = value.y
		emit_event({"action":"place","id":id,"point":{"x":snappedf(pos.x,.1),"y":snappedf(pos.y,.1),"z":snappedf(pos.z,.1)}})

## Camera-plane (right, up) offset of a world point from the point the
## zoom-1 camera looks at (room.gd: look_at(0, .9, 0)).
func camera_plane(point: Vector3) -> Vector2:
	var offset := point-Vector3(0,.9,0)
	return Vector2(offset.dot(camera.basis.x),offset.dot(camera.basis.y))

func base_camera_size() -> float:
	var size := get_viewport().get_visible_rect().size
	return (7.0 if zoomed else 8.8)/minf(size.x/maxf(size.y,1),1)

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
			view.pinch(before[0],before[1],touches[keys[0]],touches[keys[1]],get_viewport().get_visible_rect().size,base_camera_size())
			get_viewport().set_input_as_handled()
		else:
			touches[event.index] = event.position
	elif event is InputEventMagnifyGesture and not payload.is_empty():
		view.zoom_about(event.factor,event.position,event.position,get_viewport().get_visible_rect().size,base_camera_size())
		get_viewport().set_input_as_handled()

func _unhandled_input(event: InputEvent) -> void:
	if payload.is_empty():
		return
	if event is InputEventMouseButton and event.pressed and event.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
		# Mouse wheel and Chrome's trackpad pinch (ctrl+wheel) zoom at the cursor.
		var steps: float = event.factor if event.factor > 0.0 else 1.0
		var factor := pow(1.12,steps if event.button_index == MOUSE_BUTTON_WHEEL_UP else -steps)
		view.zoom_about(factor,event.position,event.position,get_viewport().get_visible_rect().size,base_camera_size())
		return
	if multi_touch and (event is InputEventMouseButton or event is InputEventMouseMotion):
		return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			press_position = event.position
			dragging = false
			var hit := pick(event.position)
			drag_id = ""
			if payload.editing and not hit.is_empty() and hit.collider.get_meta("kind","") == "item":
				drag_id = str(hit.collider.get_meta("id"))
				emit_event({"action":"select","id":drag_id})
		else:
			if dragging:
				drag_id = ""
				return
			var hit := pick(event.position)
			if payload.editing:
				if not hit.is_empty() and hit.collider.get_meta("kind","") == "item":
					emit_event({"action":"select","id":str(hit.collider.get_meta("id"))})
				elif selected_id != "":
					place_at(event.position,selected_id)
			elif not hit.is_empty():
				emit_event({"action":str(hit.collider.get_meta("kind","")),"id":str(hit.collider.get_meta("id",""))})
			else:
				var point = Plane(Vector3.UP,0).intersects_ray(camera.project_ray_origin(event.position),camera.project_ray_normal(event.position))
				if point != null and absf(point.x)<=2.7 and absf(point.z)<=2.7:
					emit_event({"action":"walk","point":{"x":point.x*2,"z":point.z*2}})
	if event is InputEventMouseMotion and drag_id != "" and event.button_mask & MOUSE_BUTTON_MASK_LEFT:
		if event.position.distance_to(press_position)>5:
			dragging = true
			place_at(event.position,drag_id)

func layout_key_for_payload() -> String:
	return JSON.stringify([payload.room,payload.layout,pet_look(payload.pet),payload.get("care",{})])
