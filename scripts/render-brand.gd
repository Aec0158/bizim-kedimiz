extends SceneTree
# Run with the project's real 3D cat: godot --path godot --script ../scripts/render-brand.gd
func _initialize():call_deferred("run")
func run():
 var world:=Node3D.new();root.add_child(world)
 var env:=WorldEnvironment.new();env.environment=Environment.new();env.environment.background_mode=Environment.BG_COLOR;env.environment.background_color=Color("f7f0e8");env.environment.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR;env.environment.ambient_light_color=Color.WHITE;env.environment.ambient_light_energy=.7;world.add_child(env)
 var light:=DirectionalLight3D.new();light.rotation_degrees=Vector3(-32,-30,0);light.light_energy=.95;world.add_child(light)
 var camera:=Camera3D.new();world.add_child(camera);camera.position=Vector3(.20,.58,2.5);camera.look_at(Vector3(0,.48,.05));camera.projection=Camera3D.PROJECTION_ORTHOGONAL;camera.size=1.25
 var cat=load("res://animated_cat.gd").new();world.add_child(cat);cat.configure({"character":"misket","toy":"yarn","effects":false});cat.toy_node.visible=false
 for frame in 8:
  cat.animate({"route":[],"mode":"idle"},false,.05);cat.toy_node.visible=false;await process_frame
 for spec in [[1024,"../mobile/assets/icon.png"],[512,"../public/pwa-512.png"],[192,"../public/pwa-192.png"],[180,"../public/apple-touch-icon.png"]]:
  root.size=Vector2i(spec[0],spec[0]);await process_frame;await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_png(str(spec[1]))
 root.transparent_bg=true;env.environment.background_mode=Environment.BG_CANVAS
 for spec in [[768,"../public/brand/misket.png"],[768,"../mobile/assets/misket.png"]]:
  root.size=Vector2i(spec[0],spec[0]);await process_frame;await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_png(str(spec[1]))
 camera.size=1.55;root.size=Vector2i(1024,1024);await process_frame;await RenderingServer.frame_post_draw
 root.get_texture().get_image().save_png("../mobile/assets/android-icon-foreground.png")
 quit()
