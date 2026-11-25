extends SceneTree
## godot --headless --path godot --script cat_asset_test.gd
const Characters := preload("res://cat_characters.gd")
const Accessories := preload("res://cat_accessories.gd")
const Signatures := preload("res://cat_signatures.gd")
const Effects := preload("res://cat_effects.gd")
const BEHAVIOURS := ["Idle","Walk","Run","Sit","Sleep","Eat","Drink","Play","Happy","Sad","Angry","Attention","Pet","Groom","Signature"]

func _initialize() -> void:
	call_deferred("run")

func check_meshes(node: Node) -> int:
	var triangles := 0
	if node is MeshInstance3D:
		assert(node.name == "cat_LOD0", "Only the shared high-detail body may ship")
		for surface in range(node.mesh.get_surface_count()):
			triangles += node.mesh.surface_get_array_index_len(surface)/3
			var material: Material = node.get_active_material(surface)
			if material is StandardMaterial3D:
				for texture in [material.albedo_texture,material.roughness_texture,material.metallic_texture]:
					if texture:
						assert(texture.get_width()<=1024 and texture.get_height()<=1024)
	for child in node.get_children():
		if child is BoneAttachment3D or (child is MeshInstance3D and child.name != "cat_LOD0"):
			continue  # accessories and costume shells are checked separately
		triangles += check_meshes(child)
	return triangles

## Parses src/catCollections.js (the shared contract) into {id: entry}.
func contract() -> Dictionary:
	var text := FileAccess.get_file_as_string(ProjectSettings.globalize_path("res://").path_join("../src/catCollections.js"))
	assert(text != "","catCollections.js must be readable")
	var cats := {}
	var entry := RegEx.create_from_string("(special|ottoman)\\('([a-z_]+)'.*?\\{fur:'(#[0-9a-f]{6})',accent:'(#[0-9a-f]{6})',eyes:\\['(#[0-9a-f]{6})','(#[0-9a-f]{6})'\\]\\},\\[([^\\]]*)\\],\\{id:'([a-z_]+)'[^}]*\\}(?:,(null|'[a-z_]+'))?\\)")
	for m in entry.search_all(text.replace("\n","")):
		var accessories := []
		for part in m.get_string(7).split(","):
			if part.strip_edges() != "":
				accessories.append(part.strip_edges().trim_prefix("'").trim_suffix("'"))
		var effect := m.get_string(9).trim_prefix("'").trim_suffix("'")
		cats[m.get_string(2)] = {"collection":m.get_string(1),"fur":m.get_string(3),"accent":m.get_string(4),"eyes":[m.get_string(5),m.get_string(6)],
			"accessories":accessories,"signature":m.get_string(8),"effect":"" if effect in ["","null"] else effect}
	return cats

## New clips must move skinned joints, not merely exist in the file's metadata.
func check_authored(cat: Node3D) -> void:
	assert(cat.skeleton.get_bone_count() == 19)
	for semantic in {"Drink":"Head","Pet":"Head","Groom":"FrontUpperLeg_R"}:
		var bone: int = cat.skeleton.find_bone({"Drink":"Head","Pet":"Head","Groom":"FrontUpperLeg_R"}[semantic])
		var animation: Animation = cat.player.get_animation(cat.clips[semantic])
		assert(animation.length >= 2.0 and animation.length <= 3.1)
		assert(animation.loop_mode == Animation.LOOP_LINEAR)
		cat.player.play(cat.clips[semantic],0)
		cat.player.seek(0,true)
		var initial: Quaternion = cat.skeleton.get_bone_pose_rotation(bone)
		cat.player.seek(animation.length*.31,true)
		var changed: Quaternion = cat.skeleton.get_bone_pose_rotation(bone)
		assert(initial.angle_to(changed) > .015,"%s must animate a real joint" % semantic)
		cat.player.seek(animation.length-.001,true)
		assert(initial.angle_to(cat.skeleton.get_bone_pose_rotation(bone)) < .02,"%s loop must join smoothly" % semantic)
	cat.player.stop()
	cat.current_clip = ""

func check_signature_library(cat: Node3D) -> void:
	var seen := {}
	for id in Signatures.Sets.PROFILES:
		var clip: String = "sig_"+str(id)
		assert(cat.clips.has(clip))
		var animation: Animation = cat.player.get_animation(cat.clips[clip])
		assert(animation.loop_mode == Animation.LOOP_NONE)
		var data := []
		for track in animation.get_track_count():
			var keys := [animation.track_get_path(track),animation.track_get_type(track)]
			for key in animation.track_get_key_count(track):
				keys.append([animation.track_get_key_time(track,key),animation.track_get_key_value(track,key)])
			data.append(keys)
		var fingerprint := hash(data)
		assert(not seen.has(fingerprint),"Every signature has different bone keyframes: "+id)
		seen[fingerprint] = id
	assert(seen.size() == 60)
	var turn: Animation = cat.player.get_animation(cat.clips["sig_gentle_turn"])
	var bone: int = cat.skeleton.find_bone("Root")
	cat.player.play(cat.clips["sig_gentle_turn"],0)
	cat.player.seek(0,true)
	var first: Quaternion = cat.skeleton.get_bone_pose_rotation(bone)
	cat.player.seek(turn.length*.5,true)
	assert(first.angle_to(cat.skeleton.get_bone_pose_rotation(bone)) > 2.8,"Mevlevi turns halfway on the skeleton")
	cat.player.seek(turn.length-.001,true)
	assert(first.angle_to(cat.skeleton.get_bone_pose_rotation(bone)) < .05,"Mevlevi completes one full turn")
	cat.player.stop()
	cat.current_clip = ""
	print("PASS: 60 distinct Blender signature clips and single full-root turn")

func run() -> void:
	# --- legacy coats and shop accessories (misket rig) ---
	for coat in ["peach","beyaz","kara","kiremit","sari","silver","cocoa","lavender","galaxy","futureCoat"]:
		var cat = load("res://animated_cat.gd").new()
		root.add_child(cat)
		cat.configure({"coat":coat,"accessory":"crown"})
		await process_frame
		var triangles := check_meshes(cat.rig)
		# Shop coats swap the fur texture; a tint over the orange albedo turns the cat black.
		var fur := (cat.rig.find_child("cat_LOD0",true,false) as MeshInstance3D).get_active_material(0) as StandardMaterial3D
		assert(fur.albedo_color == Color.WHITE,"Coat %s must not tint the fur texture" % coat)
		var skin: String = {"silver":"beyaz","cocoa":"kiremit","peach":"misket","futureCoat":"misket"}.get(coat,coat)
		var expected := "res://assets/generated/cat/%s_animal_cat_albedo.png" % skin
		assert(fur.albedo_texture.resource_path == expected,"Coat %s uses %s" % [coat,fur.albedo_texture.resource_path])
		assert(triangles==7188)
		assert(cat.head_bone>=0)
		check_authored(cat)
		if coat == "peach":
			check_signature_library(cat)
		assert(cat.clips.size()==72)
		assert(cat.player.get_animation_list().size()==72)
		var box: AABB = cat.bounds_of(cat.rig)
		assert(absf(box.position.y)<.001)
		assert(absf(maxf(box.size.x,maxf(box.size.y,box.size.z))-.95)<.001)
		var head: Vector3 = cat.skeleton.to_global(cat.skeleton.get_bone_global_pose(cat.head_bone).origin)
		var body: Vector3 = cat.skeleton.to_global(cat.skeleton.get_bone_global_pose(cat.skeleton.find_bone("Spine")).origin)
		assert(head.z>body.z,"Cat must face movement's +Z axis")
		for mode in ["idle","eat","sleep","sit","groom","play","stretch"]:
			cat.animate({"route":[],"mode":mode},false)
			await process_frame
			assert(cat.player.current_animation == cat.clips[cat.current_clip])
			print("POSE ",coat," ",mode," clip=",cat.current_clip," behaviour=",cat.behaviour)
		print("PASS ",coat,": ",triangles," triangles; bounds ",box)
		cat.queue_free()
		await process_frame

	# --- every legacy shop accessory still mounts on the Head; glasses in front of the eyes ---
	for accessory in ["bow","crown","goldBell","scarf","glasses","flowerCrown"]:
		var cat = load("res://animated_cat.gd").new()
		root.add_child(cat)
		cat.configure({"coat":"peach","accessory":accessory})
		await process_frame
		assert(cat.accessory_nodes.size() == 1,"Shop accessory %s mounted" % accessory)
		var mount: Node3D = cat.accessory_nodes[0]
		assert(mount.get_parent() is BoneAttachment3D and mount.get_parent().bone_name == "Head")
		var piece_box: AABB = cat.global_transform.affine_inverse()*(mount.get_parent() as Node3D).global_transform*cat.bounds_of(mount)
		if accessory == "glasses":
			# Eye surface is at z≈.42 in cat space; the lenses must be in front of it.
			assert(piece_box.position.z+piece_box.size.z > .47 and piece_box.get_center().z > .42,"Glasses sit in front of the eyes: %s" % piece_box)
			assert(absf(piece_box.get_center().y-.52) < .06)
		print("PASS shop accessory ",accessory," at ",piece_box)
		cat.queue_free()
		await process_frame

	# --- premium characters mirror the JS contract ---
	var cats := contract()
	assert(cats.size() == 19,"catCollections.js lists 19 premium cats, parsed %d" % cats.size())
	for id in cats:
		assert(Characters.CATS.has(id),"Godot look missing for "+id)
		var mine: Dictionary = Characters.CATS[id]
		var theirs: Dictionary = cats[id]
		for field in ["collection","fur","accent","eyes","accessories","signature","effect"]:
			assert(str(mine[field]) == str(theirs[field]),"%s.%s drifted: %s vs %s" % [id,field,mine[field],theirs[field]])
		assert(Signatures.DATA.has(theirs.signature),"Signature component for "+theirs.signature)
		if theirs.effect != "":
			assert(Effects.EFFECTS.has(theirs.effect),"Effect for "+theirs.effect)
			assert(Effects.EFFECTS[theirs.effect].amount <= 24)
		for accessory in theirs.accessories:
			assert(not Accessories.make(accessory).is_empty(),"Accessory mesh for "+accessory)
	assert(Characters.CATS.size() == 19)

	var cat = load("res://animated_cat.gd").new()
	root.add_child(cat)
	var ids: Array = ["misket"]+cats.keys()+["cat_future_unknown",""]
	var report := []
	var token := 1000
	for round in 2:
		for id in ids:
			cat.configure({"character":id,"coat":"lavender","accessory":"crown","effects":true,"signatureAt":0})
			await process_frame
			var resolved := Characters.resolve(id)
			assert(cat.character == resolved)
			var body := cat.rig.find_child("cat_LOD0",true,false) as MeshInstance3D
			assert(body.mesh.get_faces().size()/3 == 7188,"Shared misket mesh")
			assert(cat.clips.size() == 72)
			check_authored(cat)
			assert(cat.rig.get_parent() == cat.pivot and cat.pivot.get_parent() == cat)
			var triangles: int = cat.triangle_count()
			assert(triangles < 20000,"%s has %d triangles" % [id,triangles])
			if resolved == "misket":
				# Missing/unknown ids keep today's behaviour: coat and accessory still apply.
				assert(body.get_active_material(0) is StandardMaterial3D)
				assert((body.get_active_material(0) as StandardMaterial3D).albedo_texture.resource_path.ends_with("lavender_animal_cat_albedo.png"))
				assert(cat.accessory_nodes.size() == 1)
				assert(cat.effect_node == null)
				# Misket and the classic coats play "Gerinir ve mırlar" too.
				token += 1
				assert(cat.signature_id == "misket_stretch" and Signatures.DATA.has(cat.signature_id))
				assert(cat.update_live({"signatureAt":token}) and cat.signature_active,"Misket signature starts for '%s'" % id)
				cat.animate({"route":[],"mode":"idle"},true)
				assert(cat.behaviour == "Signature" and cat.current_clip == "sig_misket_stretch")
				cat.end_signature()
				continue
			var look: Dictionary = Characters.CATS[resolved]
			assert(body.get_active_material(0) is ShaderMaterial,"Premium coat shader for "+id)
			var shader := body.get_active_material(0) as ShaderMaterial
			assert(shader.get_shader_parameter("regions_tex") != null and shader.get_shader_parameter("patterns_tex") != null)
			var expected := 1 # Selected crown replaces built-in head pieces, retains the costume.
			for accessory in look.accessories:
				var made: Dictionary = Accessories.make(accessory)
				if not made.has("prop") and made.get("bone","") != "Head":
					expected += 1
			assert(cat.accessory_nodes.size() == expected,"%s mounts %d/%d accessories" % [id,cat.accessory_nodes.size(),expected])
			for node in cat.accessory_nodes:
				if node.name.begins_with("Costume_"):
					var shell := node as MeshInstance3D
					assert(shell.skin == body.skin and shell.get_node(shell.skeleton) == cat.skeleton,"Costume skinned to the cat rig")
					var format: int = shell.mesh.surface_get_format(0)
					assert(format & Mesh.ARRAY_FORMAT_BONES and format & Mesh.ARRAY_FORMAT_WEIGHTS)
				else:
					assert(node.get_parent() is BoneAttachment3D)
			assert((cat.effect_node != null) == (look.effect != ""),"Effect presence for "+id)
			if cat.effect_node:
				for child in cat.effect_node.get_children():
					if child is CPUParticles3D:
						assert(child.amount <= 24)
			# effects=false removes particles and glow at runtime, true restores them.
			cat.update_live({"effects":false})
			assert(cat.effect_node == null)
			cat.update_live({"effects":true})
			assert((cat.effect_node != null) == (look.effect != ""))
			# All 15 behaviours run on every cat.
			var seen := {}
			for state in [{"mode":"idle","emotion":"relaxed"},{"mode":"walk","route":[{"x":1,"z":1}]},{"mode":"walk","route":[{"x":1,"z":1}],"journey":{}},
					{"mode":"sit"},{"mode":"sleep"},{"mode":"eat"},{"mode":"drink"},{"mode":"play"},{"mode":"idle","emotion":"happy"},
					{"mode":"idle","emotion":"hungry"},{"mode":"angry"},{"mode":"attention"},{"mode":"pet"},{"mode":"groom"}]:
				if not state.has("route"):
					state.route = []
				for i in 3:
					cat.animate(state,true)
					await process_frame
				seen[cat.behaviour] = true
				assert(cat.player.current_animation == cat.clips[cat.current_clip])
			# signatureAt: a newer value plays the signature once, an equal one does not.
			token += 1
			assert(cat.update_live({"signatureAt":token}),"New token is consumed for "+id)
			assert(cat.signature_active,"Signature starts for "+id)
			assert(cat.clips.has("sig_"+cat.signature_id),"Each cat owns an authored signature")
			var props: Array = cat.signature_props.duplicate()
			cat.animate({"route":[],"mode":"idle"},true)
			await process_frame
			seen[cat.behaviour] = true
			assert(cat.behaviour == "Signature")
			cat.signature_time = Signatures.length(cat.signature_id)+.1
			cat.animate({"route":[],"mode":"idle"},true)
			await process_frame
			assert(not cat.signature_active and cat.signature_props.is_empty())
			for prop in props:
				assert(not is_instance_valid(prop),"Signature props freed")
			assert(not cat.update_live({"signatureAt":token}),"Same token is not consumed twice")
			assert(not cat.signature_active,"Same timestamp must not replay")
			# A rebuild of the same cat (configure) keeps the token: no replay.
			cat.configure({"character":id,"effects":true,"signatureAt":token})
			assert(not cat.update_live({"signatureAt":token}) and not cat.signature_active,"Rebuild must not replay "+id)
			assert(not cat.update_live({"signatureAt":0}),"0 means no request")
			for behaviour in BEHAVIOURS:
				assert(seen.has(behaviour),"%s missing behaviour %s (saw %s)" % [id,behaviour,seen.keys()])
			if round == 0:
				report.append("%s=%d" % [id,triangles])
		if round == 0:
			await process_frame
			var nodes := Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
			var objects := Performance.get_monitor(Performance.OBJECT_COUNT)
			set_meta("baseline",[nodes,objects])
		else:
			await process_frame
			var baseline: Array = get_meta("baseline")
			var nodes := Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
			var objects := Performance.get_monitor(Performance.OBJECT_COUNT)
			print("SWITCH nodes ",baseline[0],"->",nodes," objects ",baseline[1],"->",objects)
			assert(nodes == baseline[0],"Character switching must not leak nodes")
			assert(objects <= baseline[1]+8,"Character switching must not leak resources")
	assert(cat.coat_materials.size() <= 19)
	print("TRIANGLES ",", ".join(report))
	cat.queue_free()
	await process_frame
	print("PASS: mobile CC0 cat variants, clips, floor, forward axis and accessories")
	print("PASS: 19 premium characters, accessories, costumes, effects, 15 behaviours, signatures")
	quit()
