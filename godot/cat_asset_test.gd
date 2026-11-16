extends SceneTree

func _initialize() -> void:
	call_deferred("run")

func visit(node: Node) -> void:
	if node is Skeleton3D:
		print("BONES: ",Array(range(node.get_bone_count())).map(func(i): return node.get_bone_name(i)))
	if node is AnimationPlayer:
		print("ANIMATIONS: ",node.get_animation_list())
		for required in ["Idle","Walk","Run","Idle_Eating"]:
			assert(Array(node.get_animation_list()).any(func(clip): return str(clip) == required or str(clip).ends_with("|"+required)))
	if node is MeshInstance3D:
		print("MESH: ",node.get_aabb()," transform ",node.global_transform)
	for child in node.get_children():
		visit(child)

func run() -> void:
	var cat = load("res://assets/generated/cat/misket.glb").instantiate()
	root.add_child(cat)
	await process_frame
	visit(cat)
	print("PASS: imported Blender Misket rig and required animation clips")
	quit()
