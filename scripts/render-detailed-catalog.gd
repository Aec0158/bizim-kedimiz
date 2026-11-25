extends SceneTree
func _initialize():call_deferred("run")
func run():
 var helper=load("res://integrated.gd").new()
 var world:=Node3D.new();root.add_child(world);root.transparent_bg=true
 var env:=WorldEnvironment.new();env.environment=Environment.new();env.environment.background_mode=Environment.BG_CANVAS;env.environment.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR;env.environment.ambient_light_color=Color.WHITE;env.environment.ambient_light_energy=.35;world.add_child(env)
 var light:=DirectionalLight3D.new();light.rotation_degrees=Vector3(-40,-25,0);light.light_energy=.45;world.add_child(light)
 var camera:=Camera3D.new();world.add_child(camera);camera.position=Vector3(1.4,1.1,1.5);camera.look_at(Vector3.ZERO);camera.projection=Camera3D.PROJECTION_ORTHOGONAL;camera.size=1.35
 root.msaa_3d=Viewport.MSAA_4X
 var report_path:=OS.get_environment("DETAIL_CATALOG_REPORT")
 if report_path=="":report_path="../art/models/quality-report.json"
 var report=JSON.parse_string(FileAccess.get_file_as_string(report_path))
 for item in report:
  var node=load("res://"+item.path.trim_prefix("godot/")).instantiate()
  world.add_child(node)
  var box: AABB=helper.collect_bounds(node)
  var scale=.95/maxf(box.size.x,maxf(box.size.y,box.size.z))
  node.scale*=scale;node.position=-(box.position+box.size*.5)*scale
  helper.refine_surfaces(node)
  for frame in 4:await process_frame
  await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_webp("../public/catalog-illustrated/"+item.id+".webp",true,.92)
  node.free()
 helper.free();print("DETAILED_CATALOG_OK ",report.size()," models");quit()
