extends Node3D
## Quaternius CC0 cat. Existing game state selects only gentle animation clips.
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

func find_rig(node: Node, coat: String) -> void:
	if node is AnimationPlayer:
		player = node
	if node is Skeleton3D:
		skeleton = node
		head_bone = node.find_bone("Head")
	if node is MeshInstance3D:
		for surface in range(node.mesh.get_surface_count()):
			var source := node.get_active_material(surface) as StandardMaterial3D
			if source and source.albedo_texture:
				var shader := Shader.new()
				shader.code = """shader_type spatial;
uniform sampler2D atlas:source_color;
uniform int coat=0;
void fragment(){vec3 c=texture(atlas,UV).rgb;float lightness=dot(c,vec3(.299,.587,.114));
 if(max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b))<.16 && lightness>.12 && lightness<.65){
  if(coat==0){c*=vec3(1.4,.9,.5);}
  if(coat==1){c=vec3(lightness);}
  if(coat==2){c*=vec3(.85,.6,.42);}
 }
 ALBEDO=c;ROUGHNESS=.9;
}"""
				var paint := ShaderMaterial.new()
				paint.shader = shader
				paint.set_shader_parameter("atlas",source.albedo_texture)
				paint.set_shader_parameter("coat",1 if coat == "silver" else 2 if coat == "cocoa" else 0)
				node.set_surface_override_material(surface,paint)
	for child in node.get_children():
		find_rig(child,coat)

func configure(pet: Dictionary) -> void:
	var cat_path := "res://assets/generated/cat/misket.glb"
	if not ResourceLoader.exists(cat_path):
		cat_path = "res://assets/cat/quaternius-cat.glb"
	var rig := (load(cat_path) as PackedScene).instantiate() as Node3D
	var box := bounds_of(rig)
	add_child(rig)
	var factor := .95/maxf(box.size.x,maxf(box.size.y,box.size.z))
	rig.scale *= factor
	rig.position = -Vector3(box.get_center().x,box.position.y,box.get_center().z)*factor
	find_rig(rig,str(pet.get("coat","")))
	var body_bone := skeleton.find_bone("Body")
	if body_bone>=0 and skeleton.to_global(skeleton.get_bone_global_pose(head_bone).origin).z<skeleton.to_global(skeleton.get_bone_global_pose(body_bone).origin).z:
		rig.rotation.y = PI
		rig.position.x *= -1
		rig.position.z *= -1
	for clip in player.get_animation_list():
		var simple := str(clip).get_slice("|",str(clip).get_slice_count("|")-1)
		clips[simple] = clip
		if simple in ["Idle","Walk","Run","Idle_Eating"]:
			player.get_animation(clip).loop_mode = Animation.LOOP_LINEAR
	accessory_root = Node3D.new()
	add_child(accessory_root)
	var accessory := str(pet.get("accessory",""))
	if accessory in ["bow","crown"]:
		for i in range(3):
			var piece := MeshInstance3D.new()
			var mesh := SphereMesh.new()
			mesh.radial_segments = 8
			mesh.rings = 4
			piece.mesh = mesh
			var paint := StandardMaterial3D.new()
			paint.albedo_color = Color("cc7b8b") if accessory == "bow" else Color("e0bd62")
			piece.material_override = paint
			accessory_root.add_child(piece)
			piece.scale = Vector3(.08,.05,.04) if accessory == "bow" else Vector3(.045,.09,.045)
			piece.position = Vector3((i-1)*.055,.07,.03)

func animate(state: Dictionary, motion: bool) -> void:
	var walking: bool = not state.route.is_empty()
	var clip := "Run" if walking and state.get("journey") is Dictionary else "Walk" if walking else "Idle_Eating" if state.mode in ["eat","drink","groom"] else "Idle"
	if clip != current_clip:
		current_clip = clip
		player.play(clips.get(clip,clips.get("Idle")),.12 if motion else 0)
	# Gait conveys actual movement, even with decorative motion disabled.
	player.speed_scale = (1.3 if clip == "Run" else 1.0) if walking else (.12 if state.mode == "sleep" else 1.0) if motion else 0.0
	if skeleton and head_bone>=0:
		accessory_root.position = to_local(skeleton.to_global(skeleton.get_bone_global_pose(head_bone).origin))
