extends SceneTree

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	var scene = load("res://main.tscn").instantiate()
	root.add_child(scene)
	for title in ["Salon", "Yatak Odası", "Mutfak", "Banyo"]:
		scene.build_room(title)
		assert(scene.current_room == title)
		assert(is_instance_valid(scene.cat))
		assert(scene.lamps.size() == 1)
		assert(not scene.accessible(Vector3(4,0,0)))
		for obstacle in scene.obstacles:
			assert(not scene.accessible(Vector3(obstacle.get_center().x,0,obstacle.get_center().y)))
		await process_frame
	print("PASS: four 3D rooms, cat, lamps, room boundaries and furniture obstacles")
	quit()
