extends Node3D
## Vuena / Popyca Cute Pets CC0 cat; only gentle authored clips are used.
const CLIP_MAP := {"Idle":"idle", "Walk":"walk", "Run":"run", "Idle_Eating":"eat", "Sleep":"sleep", "Sit":"sit", "Play":"jump", "Stretch":"idle_alt", "Groom":"call"}
## Coats with their own GLB (recoloured by scripts/prepare-cute-cat.py).
const COAT_VARIANTS := {"beyaz":"beyaz","silver":"beyaz","kara":"kara","kiremit":"kiremit","cocoa":"kiremit","sari":"sari"}
## Shop coats reuse misket's mesh/rig and only swap its fur albedo
## (scripts/prepare-cat-coats.py). Never tint albedo_color over the texture:
## a dark tint multiplies the orange fur, eyes and ears into black.
const COAT_TEXTURES := {"lavender":"res://assets/generated/cat/lavender_animal_cat_albedo.png", "galaxy":"res://assets/generated/cat/galaxy_animal_cat_albedo.png", "golden":"res://assets/generated/cat/golden_animal_cat_albedo.png"}
var player: AnimationPlayer
var skeleton: Skeleton3D
var head_bone := -1
var accessory_root: Node3D
var clips: Dictionary = {}
var current_clip := ""

func bounds_of(node: Node3D, parent_transform := Transform3D.IDENTITY) -> AABB:
	var transform := parent_transform*node.transform
	var result := AABB()
	var first := true
	if node is MeshInstance3D:
		result = transform*node.get_aabb()
		first = false
	for child in node.get_children():
		if child is Node3D:
			var box := bounds_of(child,transform)
			if box.size.length()>0:
				result = box if first else result.merge(box)
				first = false
	return result

func find_rig(node: Node, fur: Texture2D = null) -> void:
	if node is AnimationPlayer:
		player = node
	if node is Skeleton3D:
		skeleton = node
		head_bone = node.find_bone("Head")
	if node is MeshInstance3D:
		for surface in range(node.mesh.get_surface_count()):
			var source := node.get_active_material(surface) as StandardMaterial3D
			if source:
				var paint := source.duplicate() as StandardMaterial3D
				paint.roughness = .9
				if fur:
					paint.albedo_texture = fur
					paint.albedo_color = Color.WHITE
				node.set_surface_override_material(surface,paint)
	for child in node.get_children():
		find_rig(child,fur)

func configure(pet: Dictionary) -> void:
	var coat := str(pet.get("coat","peach"))
	# Unknown or future coats fall back to the untinted orange misket.
	var variant: String = COAT_VARIANTS.get(coat,"misket")
	var cat_path := "res://assets/generated/cat/%s.glb" % variant
	if not ResourceLoader.exists(cat_path):
		cat_path = "res://assets/cat/quaternius-cat.glb"
	var rig := (load(cat_path) as PackedScene).instantiate() as Node3D
	var box := bounds_of(rig)
	add_child(rig)
	var factor := .95/maxf(box.size.x,maxf(box.size.y,box.size.z))
	rig.scale *= factor
	rig.position = -Vector3(box.get_center().x,box.position.y,box.get_center().z)*factor
	var fur: Texture2D = null
	if coat in COAT_TEXTURES and ResourceLoader.exists(COAT_TEXTURES[coat]):
		fur = load(COAT_TEXTURES[coat]) as Texture2D
	find_rig(rig,fur)
	var body_bone := skeleton.find_bone("Spine")
	if body_bone<0:
		body_bone = skeleton.find_bone("Body")
	if body_bone>=0 and head_bone>=0 and skeleton.to_global(skeleton.get_bone_global_pose(head_bone).origin).z<skeleton.to_global(skeleton.get_bone_global_pose(body_bone).origin).z:
		rig.rotation.y = PI
		rig.position.x *= -1
		rig.position.z *= -1
	for clip in player.get_animation_list():
		var simple := str(clip).get_slice("|",str(clip).get_slice_count("|")-1)
		for semantic in CLIP_MAP:
			if simple == CLIP_MAP[semantic] or simple == semantic:
				clips[semantic] = clip
				if semantic != "Play":
					player.get_animation(clip).loop_mode = Animation.LOOP_LINEAR
	accessory_root = Node3D.new()
	add_child(accessory_root)
	var accessory := str(pet.get("accessory",""))
	if accessory in ["bow","crown"]:
		var piece := (load("res://assets/generated/accessories/%s.glb" % accessory) as PackedScene).instantiate() as Node3D
		accessory_root.add_child(piece)
		# Build an upright rest-space mount, then follow the animated Head basis.
		# Vuena's bone Y points diagonally forward, so raw XYZ offsets hit the face.
		var rest_head := global_transform.affine_inverse() * skeleton.global_transform * skeleton.get_bone_global_pose(head_bone)
		var offset := Vector3(.20,.29,.02) if accessory == "bow" else Vector3(0,.38,0)
		var mount := Transform3D(Basis.IDENTITY.scaled(rest_head.basis.get_scale()),rest_head.origin+offset)
		piece.transform = rest_head.affine_inverse() * mount

	if accessory == "goldBell":
		# Pass-exclusive collar: a thin gold ring with a small bell under the chin.
		var piece := Node3D.new()
		accessory_root.add_child(piece)
		var gold := StandardMaterial3D.new()
		gold.albedo_color = Color("e7b940")
		gold.metallic = .7
		gold.roughness = .3
		var ring := TorusMesh.new()
		ring.inner_radius = .135
		ring.outer_radius = .17
		shop_piece(piece,ring,gold,Vector3.ZERO)
		var bell := SphereMesh.new()
		bell.radius = .06
		bell.height = .12
		shop_piece(piece,bell,gold,Vector3(0,-.05,.19))
		var rest_head := global_transform.affine_inverse() * skeleton.global_transform * skeleton.get_bone_global_pose(head_bone)
		piece.transform = rest_head.affine_inverse() * Transform3D(Basis.IDENTITY,rest_head.origin+Vector3(0,-.09,0))

	if accessory in ["scarf","glasses","flowerCrown"]:
		var piece := Node3D.new()
		accessory_root.add_child(piece)
		var paint := StandardMaterial3D.new()
		paint.albedo_color = Color("bd7199") if accessory != "glasses" else Color("343c4c")
		if accessory == "scarf":
			var mesh := BoxMesh.new()
			mesh.size = Vector3(.35,.09,.25)
			shop_piece(piece,mesh,paint,Vector3.ZERO)
		elif accessory == "glasses":
			for x in [-.1,.1]:
				var mesh := TorusMesh.new()
				mesh.inner_radius = .065
				mesh.outer_radius = .08
				var lens := shop_piece(piece,mesh,paint,Vector3(x,0,-.08))
				lens.rotation.x = PI/2
		else:
			for x in [-.16,-.08,0,.08,.16]:
				var mesh := SphereMesh.new()
				mesh.radius = .045
				mesh.height = .09
				shop_piece(piece,mesh,paint,Vector3(x,0,0))
		var rest_head := global_transform.affine_inverse() * skeleton.global_transform * skeleton.get_bone_global_pose(head_bone)
		var offset := Vector3(0,.38,0) if accessory == "flowerCrown" else Vector3(0,-.07,0) if accessory == "scarf" else Vector3(0,.07,-.08)
		piece.transform = rest_head.affine_inverse() * Transform3D(Basis.IDENTITY,rest_head.origin+offset)

	if str(pet.get("toy","")) in ["feather","laser"]:
		var toy := MeshInstance3D.new()
		var mesh := SphereMesh.new()
		mesh.radius = .055
		mesh.height = .11
		toy.mesh = mesh
		var paint := StandardMaterial3D.new()
		paint.albedo_color = Color("ff244a") if pet.toy == "laser" else Color("b9a3d6")
		toy.material_override = paint
		toy.position = Vector3(.65,.08,0)
		add_child(toy)

func shop_piece(parent: Node3D, mesh: Mesh, paint: Material, pos: Vector3) -> MeshInstance3D:
	var piece := MeshInstance3D.new()
	piece.mesh = mesh
	piece.material_override = paint
	piece.position = pos
	parent.add_child(piece)
	return piece

func animate(state: Dictionary, motion: bool) -> void:
	var walking: bool = not state.route.is_empty()
	var clip := "Idle"
	if walking:
		clip = "Run" if state.get("journey") is Dictionary else "Walk"
	else:
		clip = {"eat":"Idle_Eating","drink":"Idle_Eating","groom":"Groom","sleep":"Sleep","sit":"Sit","play":"Play","excited":"Play","stretch":"Stretch"}.get(state.mode,"Idle")
	if clip != current_clip:
		current_clip = clip
		player.play(clips.get(clip,clips.get("Idle")),.12 if motion else 0)
		# Frozen decorative motion still shows the requested posture.
		if not motion and not walking:
			player.seek(minf(.6,player.current_animation_length),true)
	player.speed_scale = (1.3 if clip == "Run" else 1.0) if walking or motion else 0.0
	if skeleton and head_bone>=0:
		var head := skeleton.global_transform * skeleton.get_bone_global_pose(head_bone)
		accessory_root.transform = global_transform.affine_inverse() * head
