extends SceneTree
## Renders the home-screen widget pose set for every cat from the real rig,
## with one fixed camera and light so all cats and poses match.
## Needs a real GPU/display (not --headless):
##   godot --path godot --script ../scripts/render-widget-poses.gd -- --out=../public/widget-cats/poses
## Options: --ids=a,b (default misket + all 19), --poses=normal,happy,... ,
## --size=320, --quality=.84. Output: <out>/<cat>/<pose>.webp (transparent).
## Lives outside godot/ so it never enters the exported pck (widget-only output).
const Characters := preload("res://cat_characters.gd")

## Each pose = authored clip + phase (0..1) + cat-space bone offsets + eyelids.
## Bones: Head, Jaw, Ear_L/R, Tail_1/2, FrontUpperLeg_L/R (same rig for all cats).
const POSES := {
	"normal": {"clip":"Sit","phase":.5,"bones":{},"lids":0.0},
	"happy": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(-.08,0,.1),"Ear_L":Vector3(0,0,.12),"Ear_R":Vector3(0,0,-.12),"Tail_1":Vector3(.45,0,0),"Jaw":Vector3(.12,0,0)},"lids":0.0},
	"joyful": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(-.24,0,-.1),"Ear_L":Vector3(0,0,.15),"Ear_R":Vector3(0,0,-.15),"Tail_1":Vector3(.55,0,0),"Jaw":Vector3(.35,0,0)},"lids":1.0},
	"celebrate": {"clip":"Play","phase":.08,"bones":{"Jaw":Vector3(.3,0,0)},"lids":0.0},
	"curious": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(-.15,0,.22),"Ear_L":Vector3(-.12,0,.05),"Ear_R":Vector3(-.12,0,-.05),"Tail_1":Vector3(.35,0,0)},"lids":0.0},
	"pawout": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(-.12,0,.08),"FrontUpperLeg_R":Vector3(-1.1,0,.1),"Tail_1":Vector3(.2,0,0)},"lids":0.0},
	"waiting": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(.1,0,-.06),"Ear_L":Vector3(0,0,-.15),"Ear_R":Vector3(0,0,.15),"Tail_1":Vector3(-.2,0,0)},"lids":0.0},
	"sad": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(.28,0,0),"Ear_L":Vector3(0,0,-.35),"Ear_R":Vector3(0,0,.35),"Tail_1":Vector3(-.35,0,0)},"lids":0.0},
	"hungry": {"clip":"Call","phase":.45,"bones":{"Head":Vector3(-.1,0,0)},"lids":0.0},
	"eating": {"clip":"Idle_Eating","phase":.3,"bones":{},"lids":0.0},
	"content": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(-.05,0,.08),"Tail_1":Vector3(.3,0,0)},"lids":1.0},
	"sleepy": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(.16,0,.06),"Ear_L":Vector3(0,0,-.14),"Ear_R":Vector3(0,0,.14)},"lids":1.0},
	"yawn": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(-.32,0,0),"Jaw":Vector3(.6,0,0),"Ear_L":Vector3(0,0,-.12),"Ear_R":Vector3(0,0,.12)},"lids":1.0},
	"dozing": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(.36,0,.14),"Ear_L":Vector3(0,0,-.22),"Ear_R":Vector3(0,0,.22),"Tail_1":Vector3(-.2,0,0)},"lids":1.0},
	"sleeping": {"clip":"Sleep","phase":.5,"bones":{"Head":Vector3(-.6,0,0)},"lids":1.0},
	"stretch": {"clip":"Stretch","phase":.85,"bones":{},"lids":1.0},
	"laugh": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(-.40,.06,.18),"Jaw":Vector3(.56,0,0),"Tail_1":Vector3(.38,0,0)},"lids":1.0},
	"paws_up": {"clip":"Play","phase":.19,"bones":{"FrontUpperLeg_L":Vector3(-.47,0,-.15),"FrontUpperLeg_R":Vector3(-.43,0,.10),"Head":Vector3(-.22,0,0)},"lids":0.0},
	"attention": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(-.15,0,-.18),"FrontUpperLeg_L":Vector3(-.64,0,-.16),"Ear_L":Vector3(.09,0,-.12)},"lids":0.0},
	"miss_you": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(.12,-.16,-.15),"FrontUpperLeg_L":Vector3(0,0,.15),"FrontUpperLeg_R":Vector3(0,0,-.18),"Tail_1":Vector3(-.48,0,0)},"lids":0.0},
	"hurt": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(.40,.14,.15),"Ear_L":Vector3(.18,0,-.38),"Ear_R":Vector3(.13,0,.37),"Tail_1":Vector3(-.40,0,0)},"lids":0.0},
	"blanket": {"clip":"Sleep","phase":.32,"bones":{"Head":Vector3(-.82,0,-.15),"Ear_L":Vector3(0,0,-.14),"Ear_R":Vector3(0,0,.11)},"lids":0.0},
	"pointing": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(.12,-.27,.12),"FrontUpperLeg_R":Vector3(-.68,-.1,.23),"Tail_1":Vector3(.18,0,0)},"lids":0.0},
	"very_hungry": {"clip":"Call","phase":.62,"bones":{"Head":Vector3(.10,-.08,0),"Jaw":Vector3(.37,0,0),"Ear_L":Vector3(0,0,-.20),"Ear_R":Vector3(0,0,.20)},"lids":0.0},
	"pillow": {"clip":"Sleep","phase":.28,"bones":{"Head":Vector3(-.70,.12,.14),"FrontUpperLeg_R":Vector3(-.32,0,.23),"FrontUpperLeg_L":Vector3(-.32,0,-.22)},"lids":1.0},
	"wake": {"clip":"Stretch","phase":.52,"bones":{"Head":Vector3(-.16,0,.05),"Ear_L":Vector3(0,0,.20),"Ear_R":Vector3(0,0,-.20)},"lids":0.0},
	"hungry_sleepy": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(-.18,-.22,.17),"Jaw":Vector3(.56,0,0),"FrontUpperLeg_L":Vector3(-.35,0,-.17)},"lids":1.0},
	"hungry_sad": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(.34,-.31,.03),"Ear_L":Vector3(0,0,-.30),"Ear_R":Vector3(0,0,.30),"FrontUpperLeg_R":Vector3(-.28,0,.14)},"lids":0.0},
	"happy_sleepy": {"clip":"Sleep","phase":.54,"bones":{"Head":Vector3(-.66,0,-.22),"Jaw":Vector3(.18,0,0),"Tail_1":Vector3(.11,0,0)},"lids":1.0},
	"welcome": {"clip":"Sit","phase":.5,"bones":{"Head":Vector3(-.23,0,-.11),"FrontUpperLeg_L":Vector3(-1.14,0,-.18),"Tail_1":Vector3(.38,0,0),"Jaw":Vector3(.21,0,0)},"lids":0.0},
}

func _initialize() -> void:
	call_deferred("run")

func arg(name: String, fallback: String) -> String:
	for value in OS.get_cmdline_user_args():
		if value.begins_with("--"+name+"="):
			return value.split("=",true,1)[1]
	return fallback

func run() -> void:
	var out := arg("out","../public/widget-cats/poses")
	var ids := ["misket"]+Characters.CATS.keys()
	if arg("ids","") != "":
		ids = arg("ids","").split(",")
	var names: Array = POSES.keys()
	if arg("poses","") != "":
		names = arg("poses","").split(",")
	var size := int(arg("size","320"))
	if out.is_relative_path():
		out = ProjectSettings.globalize_path("res://").path_join(out).simplify_path()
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
	environment.environment.ambient_light_energy = .6
	world.add_child(environment)
	var key := DirectionalLight3D.new()
	key.light_color = Color("fff1dc")
	key.light_energy = 1.05
	key.rotation = Vector3(-.75,.45,0)
	world.add_child(key)
	var fill := DirectionalLight3D.new()
	fill.light_color = Color("e6e0ff")
	fill.light_energy = .4
	fill.rotation = Vector3(-.3,-2.3,0)
	world.add_child(fill)
	var camera := Camera3D.new()
	camera.fov = 26
	world.add_child(camera)
	var target := Vector3(0,.5,0)
	camera.position = target+Vector3(0,.38,2.9)
	camera.look_at(target)
	for id in ids:
		DirAccess.make_dir_recursive_absolute(out.path_join(id))
		for pose_name in names:
			var spec: Dictionary = POSES[pose_name]
			var cat = load("res://animated_cat.gd").new()
			world.add_child(cat)
			cat.configure({"character":id,"coat":"peach","accessory":"","effects":false})
			if is_instance_valid(cat.toy_node):
				cat.toy_node.visible = false
			# Facing the viewer with a slight three-quarter turn, as in the shop portrait.
			cat.rotation.y = -.28
			var clip: String = spec.clip
			if not cat.clips.has(clip):
				clip = "Sit" if cat.clips.has("Sit") else "Idle"
			var pose := {"bones":spec.bones,"scale":{},"lids":spec.lids,"speed":0.0}
			for i in 6:
				cat.player.play(cat.clips[clip],0)
				cat.player.speed_scale = 0
				cat.player.seek(cat.player.current_animation_length*clampf(float(spec.phase),0,.999),true)
				cat.player.advance(0)
				cat.apply_pose(pose,0.0,false)
				await process_frame
			await RenderingServer.frame_post_draw
			var image := viewport.get_texture().get_image()
			image.resize(size,size,Image.INTERPOLATE_LANCZOS)
			var path := out.path_join(id).path_join(pose_name+".webp")
			image.save_webp(path,true,float(arg("quality",".84")))
			print("POSE ",path)
			cat.free()
	quit()
