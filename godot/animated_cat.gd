extends Node3D
## Vuena / Popyca Cute Pets CC0 cat; only gentle authored clips are used.
const CLIP_MAP := {"Idle":"idle", "Walk":"walk", "Run":"run", "Idle_Eating":"eat", "Sleep":"sleep", "Sit":"sit", "Play":"jump", "Stretch":"idle_alt", "Groom":"call"}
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

func find_rig(node: Node) -> void:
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
				node.set_surface_override_material(surface,paint)
	for child in node.get_children():
		find_rig(child)

func configure(pet: Dictionary) -> void:
	var coat := str(pet.get("coat","peach"))
	var variant: String = {"beyaz":"beyaz","silver":"beyaz","kara":"kara","kiremit":"kiremit","cocoa":"kiremit","sari":"sari"}.get(coat,"misket")
	var cat_path := "res://assets/generated/cat/%s.glb" % variant
	if not ResourceLoader.exists(cat_path):
		cat_path = "res://assets/cat/quaternius-cat.glb"
	var rig := (load(cat_path) as PackedScene).instantiate() as Node3D
	var box := bounds_of(rig)
	add_child(rig)
	var factor := .95/maxf(box.size.x,maxf(box.size.y,box.size.z))
	rig.scale *= factor
	rig.position = -Vector3(box.get_center().x,box.position.y,box.get_center().z)*factor
	find_rig(rig)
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
