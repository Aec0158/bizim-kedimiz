extends SceneTree

func _initialize() -> void:
	call_deferred("run")

func check_meshes(node: Node) -> int:
	var triangles := 0
	if node is MeshInstance3D:
		assert(node.name == "cat_LOD1", "Only the mobile LOD may ship")
		for surface in range(node.mesh.get_surface_count()):
			triangles += node.mesh.surface_get_array_index_len(surface)/3
			var material := node.get_active_material(surface) as StandardMaterial3D
			for texture in [material.albedo_texture,material.roughness_texture,material.metallic_texture]:
				if texture:
					assert(texture.get_width()<=512 and texture.get_height()<=512)
	for child in node.get_children():
		triangles += check_meshes(child)
	return triangles

func run() -> void:
	for coat in ["peach","beyaz","kara","kiremit","sari","silver","cocoa","lavender","galaxy","futureCoat"]:
		var cat = load("res://animated_cat.gd").new()
		root.add_child(cat)
		cat.configure({"coat":coat,"accessory":"crown"})
		await process_frame
		var triangles := check_meshes(cat.get_child(0))
		# Shop coats swap the fur texture; a tint over the orange albedo turns the cat black.
		var fur := (cat.get_child(0).find_child("cat_LOD1",true,false) as MeshInstance3D).get_active_material(0) as StandardMaterial3D
		assert(fur.albedo_color == Color.WHITE,"Coat %s must not tint the fur texture" % coat)
		var skin: String = {"silver":"beyaz","cocoa":"kiremit","peach":"misket","futureCoat":"misket"}.get(coat,coat)
		var expected := "res://assets/generated/cat/%s_animal_cat_albedo.png" % skin
		assert(fur.albedo_texture.resource_path == expected,"Coat %s uses %s" % [coat,fur.albedo_texture.resource_path])
		assert(triangles==2452)
		assert(cat.head_bone>=0)
		assert(cat.clips.size()==9)
		assert(cat.player.get_animation_list().size()==9)
		var box: AABB = cat.bounds_of(cat.get_child(0))
		assert(absf(box.position.y)<.001)
		assert(absf(maxf(box.size.x,maxf(box.size.y,box.size.z))-.95)<.001)
		var head: Vector3 = cat.skeleton.to_global(cat.skeleton.get_bone_global_pose(cat.head_bone).origin)
		var body: Vector3 = cat.skeleton.to_global(cat.skeleton.get_bone_global_pose(cat.skeleton.find_bone("Spine")).origin)
		assert(head.z>body.z,"Cat must face movement's +Z axis")
		for mode in ["idle","eat","sleep","sit","groom","play","stretch"]:
			cat.animate({"route":[],"mode":mode},false)
			await process_frame
			assert(cat.player.current_animation == cat.clips[cat.current_clip])
			print("POSE ",coat," ",mode," clip=",cat.current_clip)
		print("PASS ",coat,": ",triangles," triangles; bounds ",box)
		cat.queue_free()
		await process_frame
	print("PASS: mobile CC0 cat variants, clips, floor, forward axis and accessories")
	quit()
