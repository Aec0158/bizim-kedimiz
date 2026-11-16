extends Node3D
## Real 3D staging scene. Shared account data remains owned by the web application.

var camera: Camera3D
var room_root: Node3D
var cat: Node3D
var paws: Array[Node3D] = []
var obstacles: Array[Rect2] = []
var target := Vector3(0, 0, 1)
var elapsed := 0.0
var idle_time := 0.0
var night := false
var lamps: Array[OmniLight3D] = []
var current_room := "Salon"
var status: Label
var rng := RandomNumberGenerator.new()
var cat_fur := Color("c98b4d")
var cat_head: Node3D
var eyes: Array[MeshInstance3D] = []

func material(color: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = 0.85
	return m

func box(parent: Node3D, pos: Vector3, size: Vector3, color: Color) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	node.mesh = mesh
	node.material_override = material(color)
	parent.add_child(node)
	node.position = pos
	return node

func sphere(parent: Node3D, pos: Vector3, size: Vector3, color: Color) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	node.mesh = SphereMesh.new()
	node.material_override = material(color)
	parent.add_child(node)
	node.position = pos
	node.scale = size
	return node

func prop(id: String, pos: Vector3, angle := 0.0, solid := true) -> void:
	var path := "res://assets/generated/furniture/" + id + ".glb"
	if not ResourceLoader.exists(path):
		path = "res://assets/private/" + id + ".glb"
	if not ResourceLoader.exists(path):
		push_error("Eksik 3D model: " + path)
		return
	var node := (load(path) as PackedScene).instantiate() as Node3D
	room_root.add_child(node)
	node.position = pos
	node.rotation.y = angle
	if solid:
		var extent := Vector2(0.55, 0.55)
		if id == "sofa" or id == "bed":
			extent = Vector2(1.0, 0.85)
		obstacles.append(Rect2(Vector2(pos.x, pos.z) - extent, extent * 2))

func _ready() -> void:
	setup_world()
	build_room("Salon")
	build_ui()

func setup_world() -> void:
	rng.seed = 42
	var env := WorldEnvironment.new()
	env.name = "WorldEnvironment"
	var settings := Environment.new()
	settings.background_mode = Environment.BG_COLOR
	settings.background_color = Color("c59b91")
	settings.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	settings.ambient_light_color = Color("ffe4d0")
	settings.ambient_light_energy = 0.35
	settings.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.environment = settings
	add_child(env)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-48, -25, 0)
	sun.light_color = Color("ffe6c7")
	sun.light_energy = 0.65
	sun.shadow_enabled = true
	add_child(sun)
	camera = Camera3D.new()
	add_child(camera)
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 9.6
	camera.position = Vector3(9, 8, 10)
	camera.look_at(Vector3(0, 0.9, 0))

func build_room(title: String) -> void:
	if is_instance_valid(room_root):
		remove_child(room_root)
		room_root.queue_free()
	room_root = Node3D.new()
	add_child(room_root)
	obstacles.clear()
	lamps.clear()
	paws.clear()
	current_room = title
	box(room_root, Vector3(0,-0.16,0), Vector3(6.2,0.3,6.2), Color("a87962"))
	for row in range(16):
		for col in range(6):
			var shade := 0.90 + rng.randf() * 0.15
			box(room_root, Vector3(-2.5+col,0.005,-2.81+row*0.375), Vector3(0.985,0.025,0.36), Color("ba8868") * shade)
	box(room_root, Vector3(-3.05,1.65,0), Vector3(0.12,3.3,6.2), Color("ede1d1"))
	box(room_root, Vector3(0,1.65,-3.05), Vector3(6.2,3.3,0.12), Color("dfcbd4"))
	box(room_root, Vector3(-2.96,0.13,0), Vector3(0.08,0.22,6), Color("f9eedf"))
	box(room_root, Vector3(0,0.13,-2.96), Vector3(6,0.22,0.08), Color("f9eedf"))
	# A recessed, framed window and two curtains catch the warm key light.
	box(room_root, Vector3(-2.96,2.0,-0.8), Vector3(0.09,1.9,1.8), Color("fff1da"))
	box(room_root, Vector3(-2.90,2.0,-0.8), Vector3(0.03,1.65,1.55), Color("b9d9d7"))
	for z in [-1.72,0.12]:
		box(room_root, Vector3(-2.8,1.95,z), Vector3(0.16,2.15,0.28), Color("b9c5a3"))
	box(room_root, Vector3(-2.84,2,-0.8), Vector3(0.05,1.7,0.05), Color("fff1da"))
	box(room_root, Vector3(-2.84,2,-0.8), Vector3(0.05,0.05,1.6), Color("fff1da"))
	prop("rug_round", Vector3(0,0.03,0.4), 0, false)
	prop("bookshelf", Vector3(-2.5,0,1.8))
	prop("potted_monstera", Vector3(-2.3,0,-2.3))
	prop("snake_plant", Vector3(2.4,0,2.1))
	prop("cat_bed", Vector3(1.9,0,1.3))
	if title == "Yatak Odası":
		prop("bed",Vector3(1.4,0,-1.6))
		prop("nightstand",Vector3(2.5,0,-1.9))
		prop("table_lamp",Vector3(2.5,0.55,-1.9),0,false)
		prop("desk",Vector3(-1.5,0,-2.5))
	elif title == "Mutfak":
		prop("desk",Vector3(0,0,-2.5))
		prop("tea_tray",Vector3(0,0.8,-2.5),0,false)
		prop("side_table",Vector3(1.5,0,-1.8))
		prop("basket_storage",Vector3(2.4,0,-2.4))
	elif title == "Banyo":
		prop("laundry_basket",Vector3(2.1,0,-2.2))
		prop("dresser",Vector3(0,0,-2.5))
		prop("mirror_arch",Vector3(0,1.4,-2.9),0,false)
	else:
		prop("sofa",Vector3(0.7,0,-2.4))
		prop("coffee_table",Vector3(0.5,0,-0.9))
		prop("books_stack",Vector3(0.5,0.44,-0.9),0,false)
		prop("armchair",Vector3(-1.5,0,0.7),0.6)
	prop("floor_lamp",Vector3(2.2,0,-1.8))
	for i in range(11):
		var x := -2.6 + i * 0.5
		var y := 2.85 - sin(float(i)/10 * PI) * 0.35
		var bulb := sphere(room_root,Vector3(x,y,-2.88),Vector3(0.09,0.12,0.09),Color("ffcf7b"))
		var emissive := material(Color("ffda9e"))
		emissive.emission_enabled = true
		emissive.emission = Color("ffb661")
		bulb.material_override = emissive
	var light := OmniLight3D.new()
	room_root.add_child(light)
	light.position = Vector3(1.8,2.3,-1.8)
	light.light_color = Color("ffc183")
	light.light_energy = 0.7 if night else 0.15
	light.omni_range = 6
	lamps.append(light)
	build_cat()

func build_cat() -> void:
	cat = Node3D.new()
	room_root.add_child(cat)
	cat.position = Vector3(0,0,1.5)
	target = cat.position
	var fur := cat_fur
	eyes.clear()
	cat_head = Node3D.new()
	cat.add_child(cat_head)
	sphere(cat,Vector3(0,0.35,0),Vector3(0.45,0.5,0.7),fur)
	sphere(cat_head,Vector3(0,0.65,0.28),Vector3(0.48,0.43,0.42),fur)
	for x in [-0.16,0.16]:
		var ear := MeshInstance3D.new()
		var cone := CylinderMesh.new()
		cone.top_radius = 0
		cone.bottom_radius = .12
		cone.height = .25
		cone.radial_segments = 3
		ear.mesh = cone
		ear.material_override = material(fur)
		cat_head.add_child(ear)
		ear.position = Vector3(x,.9,.26)
		ear.rotation.z = -x
		eyes.append(sphere(cat_head,Vector3(x*0.7,0.7,0.47),Vector3(0.055,0.07,0.025),Color("263b31")))
		sphere(cat_head,Vector3(x*0.35,0.57,0.47),Vector3(0.13,0.1,0.07),Color("fff0da"))
		for z in [-0.21,0.22]:
			var paw := sphere(cat,Vector3(x,0.12,z),Vector3(0.13,0.2,0.15),Color("fff0da"))
			paws.append(paw)
	sphere(cat_head,Vector3(0,0.62,0.51),Vector3(0.055,0.035,0.025),Color("ba6f73"))
	var tail := sphere(cat,Vector3(0,0.48,-0.43),Vector3(0.11,0.5,0.13),fur)
	tail.rotation.x = -0.5
	tail.name = "Tail"

func accessible(point: Vector3) -> bool:
	if absf(point.x) > 2.65 or absf(point.z) > 2.65:
		return false
	for obstacle in obstacles:
		if obstacle.grow(0.25).has_point(Vector2(point.x,point.z)):
			return false
	return true

func _process(delta: float) -> void:
	elapsed += delta
	if not is_instance_valid(cat):
		return
	var direction := target - cat.position
	if direction.length() > 0.08:
		var next := cat.position + direction.normalized() * minf(delta*0.8,direction.length())
		if accessible(next):
			cat.position = next
			cat.rotation.y = lerp_angle(cat.rotation.y,atan2(direction.x,direction.z),delta*8)
			for i in range(paws.size()):
				paws[i].position.y = 0.12 + sin(elapsed*12+i*PI/2)*0.035
		else:
			target = cat.position
	else:
		idle_time += delta
		cat.scale.y = 1 + sin(elapsed*2)*0.012
		if idle_time > 3:
			idle_time = 0
			var candidate := Vector3(rng.randf_range(-2.4,2.4),0,rng.randf_range(-1.6,2.4))
			if accessible(candidate):
				target = candidate

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		var origin := camera.project_ray_origin(event.position)
		var direction := camera.project_ray_normal(event.position)
		var point = Plane(Vector3.UP,0).intersects_ray(origin,direction)
		if point != null and accessible(point):
			target = point
	if event is InputEventMouseButton and event.pressed:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP:
			camera.size = maxf(7,camera.size-0.4)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			camera.size = minf(12,camera.size+0.4)

func build_ui() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	var margin := MarginContainer.new()
	layer.add_child(margin)
	margin.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	margin.add_theme_constant_override("margin_left",20)
	margin.add_theme_constant_override("margin_top",16)
	var column := VBoxContainer.new()
	margin.add_child(column)
	status = Label.new()
	status.text = "Bizim Kedimiz · 3D geliştirme sahnesi"
	status.add_theme_font_size_override("font_size",22)
	column.add_child(status)
	var row := HBoxContainer.new()
	column.add_child(row)
	for title in ["Salon","Yatak Odası","Mutfak","Banyo"]:
		var button := Button.new()
		button.text = title
		button.custom_minimum_size.y = 48
		row.add_child(button)
		button.pressed.connect(func(): build_room(title))
	var toggle := Button.new()
	toggle.text = "Sıcak ışığı değiştir"
	toggle.custom_minimum_size.y = 48
	column.add_child(toggle)
	toggle.pressed.connect(func():
		night = not night
		for light in lamps:
			light.light_energy = 0.7 if night else 0.05
	)
	var help := Label.new()
	help.text = "Yere dokun: Misket yürüsün · Tekerlek: yakınlaştır\nYerel önizleme; ortak hesaba henüz bağlı değil."
	column.add_child(help)
