extends SceneTree
## Renders shop portraits with one fixed camera (needs a real GPU/display,
## not --headless):
##   godot --path godot --script cat_portraits.gd -- --out=../public/cats
## Options: --ids=a,b (default misket + all 19), --views=portrait|front|side|back|walk|...,
## --size=256, --format=webp|png, --behaviour=Idle|Sad|..., --signature=0..1 (time fraction).
const Characters := preload("res://cat_characters.gd")
const Signatures := preload("res://cat_signatures.gd")

func _initialize() -> void:
	call_deferred("run")

func arg(name: String, fallback: String) -> String:
	for value in OS.get_cmdline_user_args():
		if value.begins_with("--"+name+"="):
			return value.split("=",true,1)[1]
	return fallback

func run() -> void:
	var out := arg("out","../public/cats")
	var ids := ["misket"]+Characters.CATS.keys()
	if arg("ids","") != "":
		ids = arg("ids","").split(",")
	var size := int(arg("size","256"))
	var views := arg("views","portrait").split(",")
	if out.is_relative_path():
		out = ProjectSettings.globalize_path("res://").path_join(out).simplify_path()
	DirAccess.make_dir_recursive_absolute(out)
	var viewport := SubViewport.new()
	viewport.size = Vector2i(size*2,size*2)
	viewport.transparent_bg = true
	viewport.own_world_3d = true
	viewport.msaa_3d = Viewport.MSAA_4X
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(viewport)
	var world := Node3D.new()
	viewport.add_child(world)
	var environment := WorldEnvironment.new()
	environment.environment = Environment.new()
	environment.environment.background_mode = Environment.BG_CLEAR_COLOR
	environment.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.environment.ambient_light_color = Color("fff4e8")
	environment.environment.ambient_light_energy = .55
	world.add_child(environment)
	var key := DirectionalLight3D.new()
	key.light_color = Color("fff1dc")
	key.light_energy = 1.05
	key.rotation = Vector3(-.75,.55,0)
	world.add_child(key)
	var fill := DirectionalLight3D.new()
	fill.light_color = Color("dfe8ff")
	fill.light_energy = .35
	fill.rotation = Vector3(-.3,-2.3,0)
	world.add_child(fill)
	var camera := Camera3D.new()
	camera.fov = 26
	world.add_child(camera)
	for id in ids:
		for view in views:
			var cat = load("res://animated_cat.gd").new()
			world.add_child(cat)
			cat.configure({"character":id,"coat":arg("coat","peach"),"accessory":arg("accessory",""),"effects":arg("effects","1") == "1"})
			var angle: float = {"portrait":-.5,"front":0.0,"side":-PI/2,"back":PI,"left":PI/2}.get(view,-.5)
			cat.rotation.y = angle
			var state := {"route":[],"mode":"idle","emotion":"relaxed"}
			if view == "walk":
				state.route = [{"x":1,"z":1}]
				cat.rotation.y = -PI/2
			var behaviour := arg("behaviour","")
			if behaviour != "":
				state.mode = {"Sad":"sleepy","Angry":"angry","Happy":"excited","Pet":"pet","Attention":"attention","Groom":"groom","Drink":"drink","Eat":"eat","Sit":"sit","Sleep":"sleep","Play":"play"}.get(behaviour,"idle")
			var fraction := float(arg("signature","-1"))
			if fraction >= 0 and cat.signature_id != "":
				cat.start_signature()
			var target := Vector3(0,.56,0)
			camera.position = target+Vector3(0,.42,2.8)
			camera.look_at(target)
			for i in 40:
				if fraction >= 0 and cat.signature_active:
					cat.signature_time = Signatures.length(cat.signature_id)*fraction-.016
				cat.animate(state,true)
				if i == 0:
					cat.player.seek(.5,true)
				await process_frame
			# Optional deterministic clip sample for rig QA (no initial crossfade).
			var phase := float(arg("clip-phase","-1"))
			if phase >= 0:
				cat.player.play(cat.clips[cat.current_clip],0)
				cat.player.advance(0)
				cat.player.speed_scale = 0
				cat.player.seek(cat.player.current_animation_length*clampf(phase,0,.999),true)
				for settle in 3:
					await process_frame
			await RenderingServer.frame_post_draw
			var image := viewport.get_texture().get_image()
			image.resize(size,size,Image.INTERPOLATE_LANCZOS)
			var name: String = id if view == "portrait" and views.size() == 1 else "%s_%s" % [id,view]
			if arg("suffix","") != "":
				name += "_"+arg("suffix","")
			var path := out.path_join(name)
			if arg("format","webp") == "webp":
				image.save_webp(path+".webp",true,float(arg("quality",".82")))
			else:
				image.save_png(path+".png")
			print("PORTRAIT ",path," triangles=",cat.triangle_count())
			cat.free()
	quit()
