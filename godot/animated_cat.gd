extends Node3D
## Vuena / Popyca Cute Pets CC0 cat; only gentle authored clips are used.
## Premium characters (cat_characters.gd) reuse the same mesh and rig: a
## shader recolours misket's albedo, accessories are procedural meshes on
## BoneAttachment3D nodes, costumes are skinned shells of the torso, and a
## SkeletonModifier3D layers procedural behaviours and signatures over clips.
const Characters := preload("res://cat_characters.gd")
const Accessories := preload("res://cat_accessories.gd")
const Toys := preload("res://cat_toys.gd")
const Signatures := preload("res://cat_signatures.gd")
const Effects := preload("res://cat_effects.gd")
const PoseModifier := preload("res://cat_pose_modifier.gd")
const COAT_SHADER := preload("res://cat_coat.gdshader")
## Misket and the classic coats have no premium look but still own a signature.
const FREE_SIGNATURE := "misket_stretch"
const REGIONS_PATH := "res://assets/generated/cat/character_regions.png"
const PATTERNS_PATH := "res://assets/generated/cat/character_patterns.png"
const CLIP_MAP := {"Idle":"idle", "Walk":"walk", "Run":"run", "Idle_Eating":"eat", "Sleep":"sleep", "Sit":"sit", "Play":"jump", "Stretch":"idle_alt", "Call":"call", "Drink":"drink", "Pet":"pet", "Groom":"groom"}
## Classic coat texture aliases. All runtime cats share the original high-detail mesh.
const COAT_VARIANTS := {"beyaz":"beyaz","silver":"beyaz","kara":"kara","kiremit":"kiremit","cocoa":"kiremit","sari":"sari"}
## Shop coats reuse misket's mesh/rig and only swap its fur albedo
## (scripts/prepare-cat-coats.py). Never tint albedo_color over the texture:
## a dark tint multiplies the orange fur, eyes and ears into black.
const COAT_TEXTURES := {"beyaz":"res://assets/generated/cat/beyaz_animal_cat_albedo.png","silver":"res://assets/generated/cat/beyaz_animal_cat_albedo.png","kara":"res://assets/generated/cat/kara_animal_cat_albedo.png","kiremit":"res://assets/generated/cat/kiremit_animal_cat_albedo.png","cocoa":"res://assets/generated/cat/kiremit_animal_cat_albedo.png","sari":"res://assets/generated/cat/sari_animal_cat_albedo.png","lavender":"res://assets/generated/cat/lavender_animal_cat_albedo.png", "galaxy":"res://assets/generated/cat/galaxy_animal_cat_albedo.png", "golden":"res://assets/generated/cat/golden_animal_cat_albedo.png"}
## The 15 behaviours every cat supports, and their base clip.
const BEHAVIOUR_CLIPS := {"Idle":"Idle", "Walk":"Walk", "Run":"Run", "Sit":"Sit", "Sleep":"Sleep", "Eat":"Idle_Eating", "Drink":"Drink",
	"Play":"Play", "Happy":"Idle", "Sad":"Idle", "Angry":"Idle", "Attention":"Call", "Pet":"Pet", "Groom":"Groom", "Signature":"Idle", "Stretch":"Stretch"}
## Web catBehavior.js modes → behaviour (emotion refines idle, see behaviour_for).
const MODE_BEHAVIOUR := {"eat":"Eat", "drink":"Drink", "groom":"Groom", "sleep":"Sleep", "sit":"Sit", "play":"Play", "scratch":"Play",
	"excited":"Happy", "stretch":"Stretch", "pet":"Pet", "attention":"Attention", "curious":"Attention", "angry":"Angry", "sleepy":"Sad"}

static var coat_materials := {}
static var shared_animations: AnimationLibrary
static var shared_animation_root := NodePath("..")

## Classic coats share the exact bone hierarchy with misket. Ship the 32 clips
## once rather than copying them into four more mobile assets.
static func animation_library() -> AnimationLibrary:
	if shared_animations == null:
		var source := (load("res://assets/generated/cat/misket.glb") as PackedScene).instantiate()
		var source_player := source.find_children("*","AnimationPlayer",true,false)[0] as AnimationPlayer
		shared_animations = source_player.get_animation_library("")
		shared_animation_root = source_player.root_node
		source.free()
	return shared_animations


var player: AnimationPlayer
var skeleton: Skeleton3D
var head_bone := -1
var rig: Node3D
var pivot: Node3D
var modifier: SkeletonModifier3D
var clips: Dictionary = {}
var current_clip := ""
var character := "misket"
var look: Dictionary = {}
var behaviour := "Idle"
var behaviour_time := 0.0
var coat_material: ShaderMaterial
var attachments := {}
var accessory_nodes: Array[Node3D] = []
var effect_node: Node3D
var effects_enabled := true
var toy_node: Node3D
var toy_id := "yarn"
var toy_token := ""
var signature_id := ""
var active_signature_id := ""
var performance_seen := ""
var automatic_signature := false
var signature_active := false
var signature_time := 0.0
var signature_seen := -1.0
var signature_props: Array[Node] = []
var signature_burst_done := false
var smoothed := {}
var last_tick := -1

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
				if not look.is_empty():
					node.set_surface_override_material(surface,premium_coat(source.albedo_texture))
					continue
				var paint := source.duplicate() as StandardMaterial3D
				paint.roughness = .84
				if fur:
					paint.albedo_texture = fur
					paint.albedo_color = Color.WHITE
				node.set_surface_override_material(surface,paint)
	for child in node.get_children():
		find_rig(child,fur)

static func rgb(hex: String) -> Vector3:
	var c := Color(hex)
	return Vector3(c.r,c.g,c.b)

## One cached ShaderMaterial per character (19 at most) shared by every room.
func premium_coat(albedo: Texture2D) -> ShaderMaterial:
	if coat_materials.has(character):
		return coat_materials[character]
	var m := ShaderMaterial.new()
	m.shader = COAT_SHADER
	m.set_shader_parameter("albedo_tex",albedo)
	m.set_shader_parameter("regions_tex",load(REGIONS_PATH))
	m.set_shader_parameter("patterns_tex",load(PATTERNS_PATH))
	m.set_shader_parameter("fur",rgb(look.fur))
	m.set_shader_parameter("fur2",rgb(look.get("fur2",look.fur)))
	m.set_shader_parameter("drift",1.0 if look.has("fur2") else 0.0)
	m.set_shader_parameter("stripe",rgb(look.stripe))
	m.set_shader_parameter("stripes",look.stripes)
	m.set_shader_parameter("cream",rgb(look.cream))
	m.set_shader_parameter("eye_left",rgb(look.eyes[0]))
	m.set_shader_parameter("eye_right",rgb(look.eyes[1]))
	var pattern: String = look.pattern
	m.set_shader_parameter("van",rgb(look.accent))
	m.set_shader_parameter("van_amount",1.0 if pattern == "van" else 0.0)
	m.set_shader_parameter("star_colour",rgb(look.accent))
	m.set_shader_parameter("star_amount",1.0 if pattern == "star" else 0.0)
	m.set_shader_parameter("flower_colour",rgb("#fff8fa"))
	m.set_shader_parameter("flower_amount",1.0 if pattern == "flowers" else 0.0)
	m.set_shader_parameter("speck_colour",rgb("#fff6d0"))
	m.set_shader_parameter("speck_amount",1.0 if pattern == "galaxy" else 0.0)
	coat_materials[character] = m
	return m

## Frees everything configure() built (rig, mounts, effects, props) so a
## character switch at runtime keeps exactly one rig alive. Nodes other code
## added to this cat (collider, thought bubble) are kept.
func clear_look() -> void:
	end_signature()
	if is_instance_valid(pivot):
		pivot.free()
	for node in get_children():
		if node.has_meta("cat_toy"):
			node.free()
	toy_node = null
	pivot = null
	rig = null
	player = null
	skeleton = null
	modifier = null
	head_bone = -1
	clips.clear()
	attachments.clear()
	accessory_nodes.clear()
	effect_node = null
	smoothed.clear()
	current_clip = ""
	coat_material = null

func configure(pet: Dictionary) -> void:
	clear_look()
	character = Characters.resolve(pet.get("character"))
	look = Characters.get_look(character)
	signature_id = str(look.get("signature",FREE_SIGNATURE))
	var coat := str(pet.get("coat","peach"))
	# Unknown or future coats fall back to the untinted orange misket.
	var cat_path := "res://assets/generated/cat/misket.glb"
	if not ResourceLoader.exists(cat_path):
		cat_path = "res://assets/cat/quaternius-cat.glb"
	pivot = Node3D.new()
	pivot.name = "Pivot"
	add_child(pivot)
	rig = (load(cat_path) as PackedScene).instantiate() as Node3D
	var box := bounds_of(rig)
	pivot.add_child(rig)
	var factor := .95/maxf(box.size.x,maxf(box.size.y,box.size.z))
	rig.scale *= factor
	rig.position = -Vector3(box.get_center().x,box.position.y,box.get_center().z)*factor
	var fur: Texture2D = null
	if look.is_empty() and coat in COAT_TEXTURES and ResourceLoader.exists(COAT_TEXTURES[coat]):
		fur = load(COAT_TEXTURES[coat]) as Texture2D
	find_rig(rig,fur)
	if player == null:
		var library := animation_library()
		player = AnimationPlayer.new()
		player.name = "AnimationPlayer"
		player.root_node = shared_animation_root
		player.add_animation_library("",library)
		rig.add_child(player)
	player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	if not look.is_empty():
		coat_material = coat_materials.get(character)
	var body_bone := skeleton.find_bone("Spine")
	if body_bone<0:
		body_bone = skeleton.find_bone("Body")
	if body_bone>=0 and head_bone>=0 and skeleton.get_bone_global_rest(head_bone).origin.z<skeleton.get_bone_global_rest(body_bone).origin.z:
		rig.rotation.y = PI
		rig.position.x *= -1
		rig.position.z *= -1
	for clip in player.get_animation_list():
		var simple := str(clip).get_slice("|",str(clip).get_slice_count("|")-1)
		if simple.begins_with("sig_"):
			clips[simple] = clip
			player.get_animation(clip).loop_mode = Animation.LOOP_NONE
		for semantic in CLIP_MAP:
			if simple == CLIP_MAP[semantic] or simple == semantic:
				clips[semantic] = clip
				if semantic != "Play":
					player.get_animation(clip).loop_mode = Animation.LOOP_LINEAR
	modifier = PoseModifier.new()
	modifier.name = "CatPose"
	modifier.space = cat_from(skeleton).basis.orthonormalized()
	modifier.lids_bone = skeleton.find_bone("Lids")
	skeleton.add_child(modifier)
	var chosen_accessory := str(pet.get("accessory","none"))
	if not look.is_empty():
		for id in look.accessories:
			var made: Dictionary = Accessories.make(id)
			if chosen_accessory in ["bow","crown","flowerCrown"] and made.get("bone","") == "Head":
				continue
			mount_accessory(id)
	mount_shop_accessory(chosen_accessory)
	toy_id = str(pet.get("toy","yarn"))
	if toy_id not in Toys.IDS:toy_id = "yarn"
	toy_node = Toys.make(toy_id)
	add_child(toy_node)
	effects_enabled = pet.get("effects",true) != false
	update_effect()
	# signatureAt is not handled here: the web page sends a request token only
	# while the house is painted and visible, until this cat acknowledges it
	# (update_live). A rebuild keeps signature_seen, so it never replays.

## Transform from `node`'s space to this cat's space (works outside the tree).
func cat_from(node: Node3D) -> Transform3D:
	var t := Transform3D.IDENTITY
	var n: Node = node
	while n != null and n != self:
		if n is Node3D:
			t = (n as Node3D).transform*t
		n = n.get_parent()
	return t

func attachment(bone: String) -> BoneAttachment3D:
	if not attachments.has(bone):
		var a := BoneAttachment3D.new()
		a.name = "Mount_"+bone
		a.bone_name = bone
		skeleton.add_child(a)
		attachments[bone] = a
	return attachments[bone]

## Mounts a node authored in rest-pose cat space so it follows `bone`.
func mount(bone: String, node: Node3D, cat_xf := Transform3D.IDENTITY) -> Node3D:
	var index := skeleton.find_bone(bone)
	var rest := cat_from(skeleton)*skeleton.get_bone_global_rest(index)
	node.transform = rest.affine_inverse()*cat_xf
	attachment(bone).add_child(node)
	accessory_nodes.append(node)
	return node

func mount_accessory(id: String) -> void:
	var made := Accessories.make(id)
	if made.is_empty():
		return
	if made.has("costume"):
		var source := rig.find_child("cat_LOD0",true,false) as MeshInstance3D
		var shell := MeshInstance3D.new()
		shell.name = "Costume_"+id
		shell.mesh = Accessories.costume_mesh(id,source.mesh,source.skin,cat_from(source))
		shell.skin = source.skin
		source.get_parent().add_child(shell)
		shell.skeleton = shell.get_path_to(skeleton)
		accessory_nodes.append(shell)
		return
	if made.has("prop"):
		return  # e.g. mini_throne: only appears during the signature
	var piece := MeshInstance3D.new()
	piece.name = "Accessory_"+id
	piece.mesh = made.mesh
	piece.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mount(made.bone,piece)

## Legacy shop accessories for misket and the classic coats.
func mount_shop_accessory(accessory: String) -> void:
	if head_bone < 0 or accessory in ["","none"]:
		return
	var head_origin := (cat_from(skeleton)*skeleton.get_bone_global_rest(head_bone)).origin
	if accessory in ["bow","crown"]:
		var piece := (load("res://assets/generated/accessories/%s.glb" % accessory) as PackedScene).instantiate() as Node3D
		# Upright rest-space mount that follows the animated Head. Vuena's
		# bone Y points diagonally forward, so raw XYZ offsets hit the face.
		var offset := Vector3(.20,.29,.02) if accessory == "bow" else Vector3(0,.44,0)
		var holder := Node3D.new()
		holder.add_child(piece)
		mount("Head",holder,Transform3D(Basis.IDENTITY,head_origin+offset))
		return
	var piece := Node3D.new()
	var paint := StandardMaterial3D.new()
	if accessory == "goldBell":
		# Pass-exclusive collar: a thin gold ring with a small bell under the chin.
		paint.albedo_color = Color("e7b940")
		paint.metallic = .7
		paint.roughness = .3
		var ring := TorusMesh.new()
		ring.inner_radius = .135
		ring.outer_radius = .17
		shop_piece(piece,ring,paint,Vector3.ZERO)
		var bell := SphereMesh.new()
		bell.radius = .06
		bell.height = .12
		shop_piece(piece,bell,paint,Vector3(0,-.05,.19))
		mount("Head",piece,Transform3D(Basis.IDENTITY,head_origin+Vector3(0,-.09,0)))
	elif accessory == "glasses":
		# Lenses sit in front of the eyes (eye centres ±.139, .519, .421 in cat
		# space). The old mount used -Z, which put them inside the head.
		paint.albedo_color = Color("343c4c")
		for side in [-1.0,1.0]:
			var lens := TorusMesh.new()
			lens.inner_radius = .056
			lens.outer_radius = .07
			lens.rings = 16
			lens.ring_segments = 5
			var ring := shop_piece(piece,lens,paint,Vector3(side*.14,.52,.462))
			ring.rotation = Vector3(PI/2,side*.24,0)
		var bridge := CylinderMesh.new()
		bridge.top_radius = .007
		bridge.bottom_radius = .007
		bridge.height = .07
		bridge.radial_segments = 6
		shop_piece(piece,bridge,paint,Vector3(0,.535,.475)).rotation.z = PI/2
		mount("Head",piece)
	elif accessory == "scarf":
		# Soft knitted wrap under the chin with a knot and two short ends.
		paint.albedo_color = Color("bd7199")
		var wrap := TorusMesh.new()
		wrap.inner_radius = .13
		wrap.outer_radius = .2
		wrap.rings = 18
		wrap.ring_segments = 6
		shop_piece(piece,wrap,paint,Vector3(0,.3,.21)).rotation.x = -.32
		var knot := SphereMesh.new()
		knot.radius = .045
		knot.height = .08
		knot.radial_segments = 10
		knot.rings = 5
		shop_piece(piece,knot,paint,Vector3(.07,.27,.37))
		for i in 2:
			var end := BoxMesh.new()
			end.size = Vector3(.05,.12,.025)
			var tail := shop_piece(piece,end,paint,Vector3(.06+i*.05,.2,.37))
			tail.rotation = Vector3(-.3,0,.15-i*.3)
		mount("Head",piece)
	elif accessory == "flowerCrown":
		# Follows the head's top curve (ellipsoid centre .565, radii .334/.268).
		paint.albedo_color = Color("bd7199")
		for x in [-.16,-.08,0,.08,.16]:
			var mesh := SphereMesh.new()
			mesh.radius = .045
			mesh.height = .09
			mesh.radial_segments = 10
			mesh.rings = 5
			var y := .565+.268*sqrt(1.0-pow(x/.334,2))*.97
			shop_piece(piece,mesh,paint,Vector3(x,y+.02,.226))
		mount("Head",piece)

func shop_piece(parent: Node3D, mesh: Mesh, paint: Material, pos: Vector3) -> MeshInstance3D:
	var piece := MeshInstance3D.new()
	piece.mesh = mesh
	piece.material_override = paint
	piece.position = pos
	parent.add_child(piece)
	return piece

func update_effect() -> void:
	var id := str(look.get("effect",""))
	var wanted := effects_enabled and id != ""
	if wanted and not is_instance_valid(effect_node):
		effect_node = Effects.build(id)
		if effect_node:
			pivot.add_child(effect_node)
	elif not wanted and is_instance_valid(effect_node):
		effect_node.free()
		effect_node = null
	if coat_material:
		coat_material.set_shader_parameter("glow",.55 if wanted and id == "night_glow" else 0.0)

## Per-frame live fields from the web pet dict (they never rebuild the room).
## `signatureAt` is an opaque request token (0 = none). A new token plays the
## signature once, however long ago it was made: no wall-clock comparison, so
## a slow tab switch or room rebuild can no longer swallow it. Returns true when
## a new token was consumed (the caller acknowledges it to the web page).
func update_live(pet: Dictionary) -> bool:
	var enabled: bool = pet.get("effects",true) != false
	if enabled != effects_enabled:
		effects_enabled = enabled
		update_effect()
	var at = pet.get("signatureAt")
	if at == null or float(at) <= 0.0 or float(at) == signature_seen:
		return false
	signature_seen = float(at)
	var choices: Array = Signatures.Sets.SETS.get(character,Signatures.Sets.SETS.misket)
	start_signature(str(choices[clampi(int(pet.get("signatureVariant",0)),0,2)].id))
	return true

func start_signature(requested: String = "") -> bool:
	var selected := requested if requested != "" else signature_id
	if not Signatures.has(selected) or skeleton == null:
		return false
	end_signature()
	active_signature_id = selected
	current_clip = ""
	signature_active = true
	signature_time = 0.0
	signature_burst_done = false
	for name in Signatures.meta(active_signature_id).get("props",[]):
		var made := Signatures.make_prop(name)
		var node: Node3D = made.node
		node.visible = false
		if made.bone != "":
			mount(made.bone,node)
			accessory_nodes.erase(node)
		else:
			add_child(node)
		node.set_meta("prop",name)
		signature_props.append(node)
	return true

func end_signature() -> void:
	for node in signature_props:
		if is_instance_valid(node):
			node.free()
	signature_props.clear()
	signature_active = false
	automatic_signature = false
	if is_instance_valid(pivot):
		pivot.rotation = Vector3.ZERO
		pivot.position = Vector3.ZERO
	if coat_material:
		coat_material.set_shader_parameter("wink",0.0)

func behaviour_for(state: Dictionary) -> String:
	if not state.get("route",[]).is_empty():
		return "Run" if state.get("journey") is Dictionary else "Walk"
	var mode := str(state.get("mode","idle"))
	if MODE_BEHAVIOUR.has(mode):
		return MODE_BEHAVIOUR[mode]
	match str(state.get("emotion","")):
		"happy": return "Happy"
		"hungry","bored","sleepy": return "Sad"
		"irritated": return "Angry"
	return "Idle"

## Cat-space bone offsets for each procedural behaviour layered on its clip.
func behaviour_pose(name: String, t: float) -> Dictionary:
	var p := {"bones":{},"scale":{},"lids":0.0,"speed":1.0}
	var b: Dictionary = p.bones
	match name:
		"Sad":
			b["Head"] = Vector3(.28,0,0)
			b["Ear_L"] = Vector3(0,0,-.35)
			b["Ear_R"] = Vector3(0,0,.35)
			b["Tail_1"] = Vector3(-.35,0,0)
			p.lids = .35
			p.speed = .6
		"Angry":
			var hiss := 1.0-smoothstep(.7,1.0,t)
			b["Ear_L"] = Vector3(-.3,0,-.75)
			b["Ear_R"] = Vector3(-.3,0,.75)
			b["Tail_1"] = Vector3(.55,0,0)
			b["Tail_2"] = Vector3(.25,0,0)
			b["Head"] = Vector3(.12*hiss,0,0)
			b["Jaw"] = Vector3(.38*hiss,0,0)
			p.scale["Tail_1"] = 1.35
			p.speed = 1.2
		"Happy":
			b["Tail_1"] = Vector3(.45,0,0)
			b["Tail_2"] = Vector3(0,sin(t*6)*.35,0)
			b["Head"] = Vector3(0,0,sin(t*3)*.08)
			b["Ear_L"] = Vector3(0,0,.12)
			b["Ear_R"] = Vector3(0,0,-.12)
		"Pet":
			if clips.has("Pet"):
				return p  # Blender-authored clip already moves these bones.
			b["Head"] = Vector3(-.1,0,sin(t*1.5)*.18)
			b["Tail_2"] = Vector3(0,sin(t*1.2)*.25,0)
			p.lids = .75
		"Attention":
			b["Head"] = Vector3(-.15,0,.16)
			b["Tail_1"] = Vector3(.35,0,0)
		"Groom":
			if clips.has("Groom"):
				return p  # Blender-authored clip already moves these bones.
			b["FrontUpperLeg_R"] = Vector3(-1.15,0,.15)
			b["Head"] = Vector3(.32+sin(t*8)*.07,0,-.18)
			b["Jaw"] = Vector3(.08+.06*sin(t*8),0,0)
			p.lids = .5
		"Drink":
			if clips.has("Drink"):
				return p  # Blender-authored clip already moves these bones.
			b["Head"] = Vector3(.1,0,0)
			p.speed = .7
		"Play":
			b["Tail_2"] = Vector3(0,sin(t*7)*.35,0)
	return p

func animate(state: Dictionary, motion: bool, frame_delta: float = -1.0) -> void:
	var tick := Time.get_ticks_usec()
	var delta := minf(frame_delta,.1) if frame_delta >= 0.0 else (0.0 if last_tick < 0 else minf((tick-last_tick)/1000000.0,.1))
	last_tick = tick
	var performance: Dictionary = state.get("performance",{}) if state.get("performance") is Dictionary else {}
	var token := str(performance.get("token",""))
	var interrupted: bool = not state.get("route",[]).is_empty() or state.get("mode","") != "signature"
	if automatic_signature and (interrupted or performance.is_empty() or not motion):
		end_signature()
	if motion and not interrupted and token != "" and token != performance_seen and performance.get("character","") == character:
		performance_seen = token
		if start_signature(str(performance.get("id",""))):
			automatic_signature = true
	var walking: bool = not state.get("route",[]).is_empty()
	var next := behaviour_for(state)
	var pose: Dictionary
	var clip := ""
	var speed := 1.0
	if signature_active and not automatic_signature and signature_time > .12 and (walking or state.get("mode","") in ["pet","eat","drink","sleep","play","excited"]):
		end_signature()
	if signature_active:
		signature_time += delta
		var total := Signatures.length(active_signature_id)
		if signature_time >= total:
			end_signature()
	if signature_active:
		next = "Signature"
		# Reduced motion: hold the signature's mid pose instead of animating it.
		var t := signature_time if motion else Signatures.length(active_signature_id)*.5
		pose = Signatures.pose(active_signature_id,t)
		clip = pose.clip
		speed = pose.speed
		var authored := "sig_"+active_signature_id
		if clips.has(authored):
			var root_turn: float = pose.turn
			clip = authored
			speed = 1.0
			# Joint, eyelid and root motion are already baked by Blender.
			# Keep the per-character wink, particles and prop visibility live.
			pose.bones = {}
			if not motion and absf(root_turn) > .001:
				pose.bones["Root"] = Vector3(0,-root_turn,0)
			pose.scale = {}
			pose.lids = 0.0
			pose.turn = 0.0
			pose.lift = 0.0
		pivot.rotation.y = pose.turn if motion else 0.0
		pivot.position.y = pose.lift
		if coat_material:
			coat_material.set_shader_parameter("wink",pose.wink)
		for node in signature_props:
			node.visible = pose.props.get(node.get_meta("prop"),0.0) > .05
			if node.visible and node.get_meta("prop") == "orbit_stars":
				node.rotation.y = signature_time*2.4
		var burst = Signatures.meta(active_signature_id).get("burst")
		if burst and effects_enabled and not signature_burst_done and signature_time >= Signatures.meta(active_signature_id).burst_at:
			signature_burst_done = true
			var p := Effects.burst(burst[0],burst[1])
			if p:
				add_child(p)
				signature_props.append(p)
				p.set_meta("prop","burst")
	if next != behaviour:
		behaviour = next
		behaviour_time = 0.0
	else:
		behaviour_time += delta
	if not signature_active:
		pose = behaviour_pose(behaviour,behaviour_time if motion else .4)
		clip = BEHAVIOUR_CLIPS.get(behaviour,"Idle")
		speed = pose.speed
	if walking and not signature_active:
		clip = "Run" if behaviour == "Run" else "Walk"
	if state.get("shared",false) and motion and not signature_active and not walking:
		behaviour_time = float(state.get("elapsed",0.0))
	var interaction: Dictionary = state.get("toyInteraction",{}) if state.get("toyInteraction") is Dictionary else {}
	var toy_playing: bool = not interaction.is_empty() and not walking and motion and not signature_active
	var toy_pose: Dictionary = {}
	var toy_time := float(interaction.get("time",0.0))
	if toy_playing:
		toy_pose = Toys.frame(toy_id,toy_time)
		pose = toy_pose
		clip = toy_pose.clip
		speed = toy_pose.speed
		pivot.position = toy_pose.offset+Vector3(0,toy_pose.lift,0)
	elif not signature_active:
		pivot.position = Vector3.ZERO
		pivot.rotation = Vector3.ZERO
	if is_instance_valid(toy_node):
		toy_node.visible = not walking and not signature_active
		if not toy_playing:
			toy_node.position = Vector3(0,.085,.39) if toy_id in ["yarn","ball"] else Vector3(0,.045,.39)
			toy_node.rotation = Vector3.ZERO
	if not clips.has(clip):
		clip = {"Drink":"Idle_Eating","Pet":"Sit","Groom":"Sit"}.get(clip,"Idle")
	if clip != current_clip:
		var blend := .24 if clip.begins_with("sig_") or current_clip.begins_with("sig_") or clip in ["Drink","Pet","Groom"] or current_clip in ["Drink","Pet","Groom"] else .12
		current_clip = clip
		player.play(clips.get(clip,clips.get("Idle")),blend if motion else 0)
		if clip.begins_with("sig_"):
			player.seek(0,false)  # Restart a repeated request once; advance blends every frame.
		elif state.get("shared",false) and motion and player.current_animation_length>.01:
			player.seek(fmod(float(state.get("elapsed",0.0))*speed,player.current_animation_length),true)
		# Frozen decorative motion still shows the requested posture.
		if not motion and not walking:
			player.seek(minf(.6,player.current_animation_length),true)
	if signature_active and clip.begins_with("sig_"):
		var signature_phase := (signature_time if motion else Signatures.length(active_signature_id)*.5)/Signatures.length(active_signature_id)
		if not motion:
			player.seek(minf(signature_phase*player.current_animation_length,player.current_animation_length-.001),true)
		player.speed_scale = player.current_animation_length/Signatures.length(active_signature_id) if motion else 0.0
	else:
		player.speed_scale = ((1.3 if clip == "Run" else 1.0)*speed) if walking or motion else 0.0
	# Advance the mixer and its blend using the same bounded clock as the choreography.
	player.advance(delta)
	apply_pose(pose,delta,motion)
	if toy_playing and is_instance_valid(toy_node):
		Toys.update(toy_node,toy_id,toy_pose,self,toy_time)

## Smoothly blends the behaviour/signature layer into the modifier.
func apply_pose(pose: Dictionary, delta: float, motion: bool) -> void:
	if modifier == null:
		return
	var k := 1.0 if not motion or delta <= 0.0 else 1.0-exp(-delta*9.0)
	var wanted: Dictionary = pose.bones
	for name in wanted.keys()+smoothed.keys():
		var target: Vector3 = wanted.get(name,Vector3.ZERO)
		smoothed[name] = (smoothed.get(name,Vector3.ZERO) as Vector3).lerp(target,k)
	var rotations := {}
	var order := []
	for name in smoothed:
		var index := skeleton.find_bone(name)
		if index >= 0:
			order.append(index)
			rotations[index] = smoothed[name]
	order.sort()
	modifier.rotations = {}
	for index in order:
		modifier.rotations[index] = rotations[index]
	var scales := {}
	for name in pose.scale:
		scales[skeleton.find_bone(name)] = pose.scale[name]
	modifier.scales = scales
	modifier.lids = lerpf(modifier.lids,pose.lids,k)

## Triangles of every mesh this cat draws (body, costumes, accessories, props).
func triangle_count(node: Node = self) -> int:
	var total := 0
	if node is MeshInstance3D and node.mesh:
		total += node.mesh.get_faces().size()/3
	elif node is CPUParticles3D and node.mesh:
		total += node.amount*node.mesh.get_faces().size()/3
	for child in node.get_children():
		total += triangle_count(child)
	return total
