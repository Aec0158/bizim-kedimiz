extends Node
## One small, throttled real-time planar view for mirrors in the focused room.
## Economy mode uses a reflective-looking glass finish without a second render.
static var active_owner: WeakRef
var surface: MeshInstance3D
var source_camera: Camera3D
var house: Node3D
var room := ""
var viewport: SubViewport
var reflection_camera: Camera3D
var paint: ShaderMaterial
var timer := 0.0
var local_normal := Vector3(0,0,1)
const GLASS_LAYER := 2
const WALL_LAYER := 4
const ENCLOSURE_LAYER := 8
func configure(glass: MeshInstance3D,camera: Camera3D,owner: Node3D,room_id: String) -> void:
 surface=glass;source_camera=camera;house=owner;room=room_id
 local_normal=surface.mesh.surface_get_arrays(0)[Mesh.ARRAY_NORMAL][0]
 for mesh in surface.get_parent().find_children("*","MeshInstance3D",true,false):mesh.layers=GLASS_LAYER
 var shader:=Shader.new()
 shader.code="""shader_type spatial;
render_mode unshaded,cull_disabled;
uniform sampler2D reflected_scene:filter_linear,repeat_disable;
uniform mat4 reflected_vp;
uniform bool live=false;
varying vec4 projected;
varying vec3 local_point;
void vertex(){projected=reflected_vp*MODEL_MATRIX*vec4(VERTEX,1.0);local_point=VERTEX;}
void fragment(){
 vec2 uv=projected.xy/max(abs(projected.w),.0001)*.5+.5;uv.y=1.0-uv.y;
 vec3 tint=mix(vec3(.56,.70,.71),vec3(.85,.91,.90),clamp(local_point.y+.5,0.0,1.0));
 float in_view=step(0.0,uv.x)*step(uv.x,1.0)*step(0.0,uv.y)*step(uv.y,1.0);
 vec3 view=texture(reflected_scene,clamp(uv,vec2(.001),vec2(.999))).rgb;
 ALBEDO=live?mix(tint,view*.96+.02,in_view*.93):tint;
}
"""
 paint=ShaderMaterial.new();paint.shader=shader;surface.material_override=paint
func ensure_viewport() -> void:
 if is_instance_valid(viewport):return
 viewport=SubViewport.new();viewport.name="MirrorView";viewport.size=Vector2i(256,256);viewport.world_3d=house.get_world_3d();viewport.render_target_update_mode=SubViewport.UPDATE_DISABLED;viewport.render_target_clear_mode=SubViewport.CLEAR_MODE_ALWAYS
 add_child(viewport)
 reflection_camera=Camera3D.new();reflection_camera.current=true;reflection_camera.cull_mask=source_camera.cull_mask & ~GLASS_LAYER & ~WALL_LAYER & ~ENCLOSURE_LAYER
 viewport.add_child(reflection_camera)
 paint.set_shader_parameter("reflected_scene",viewport.get_texture())
func _process(delta: float) -> void:
 if not is_instance_valid(surface) or not is_instance_valid(source_camera) or not is_instance_valid(house):return
 var data: Dictionary=house.get("payload")
 var enabled: bool=str(data.get("quality","balanced"))!="economy" and str(data.get("room",""))==room and house.is_processing()
 var normal: Vector3=(surface.global_transform.basis*local_normal).normalized()
 var center:=surface.global_transform*surface.mesh.get_aabb().get_center()
 enabled=enabled and normal.dot(source_camera.global_position-center)>.02 and source_camera.is_position_in_frustum(center)
 var current: Node=active_owner.get_ref() if active_owner else null
 if enabled and current!=null and current!=self and current.room==str(data.get("room","")):
  enabled=false
 if enabled:active_owner=weakref(self)
 elif current==self:active_owner=null
 paint.set_shader_parameter("live",enabled)
 if not enabled:return
 ensure_viewport()
 timer-=delta
 if timer>0:return
 timer=.10 if data.get("quality","")=="high" else .16
 var side:=512 if data.get("quality","")=="high" else 256
 if viewport.size.x!=side:viewport.size=Vector2i(side,side)
 var direction: Vector3=-source_camera.global_basis.z
 direction=(direction-2.0*normal.dot(direction)*normal).normalized()
 var up: Vector3=source_camera.global_basis.y
 up=(up-2.0*normal.dot(up)*normal).normalized()
 # Perspective mirrors use the reflected eye. In plan view the rays are parallel.
 var eye:=source_camera.global_position
 if source_camera.projection==Camera3D.PROJECTION_PERSPECTIVE:
  reflection_camera.global_position=eye-2.0*normal.dot(eye-center)*normal
 else:
  reflection_camera.global_position=center-direction*.08
 reflection_camera.look_at(reflection_camera.global_position+direction,up)
 reflection_camera.projection=source_camera.projection
 reflection_camera.size=maxf((surface.global_basis*surface.mesh.get_aabb().size).length()*1.6,.5)
 reflection_camera.fov=source_camera.fov
 reflection_camera.near=.02;reflection_camera.far=80
 var vp: Projection=reflection_camera.get_camera_projection()*Projection(reflection_camera.global_transform.affine_inverse())
 paint.set_shader_parameter("reflected_vp",vp)
 viewport.render_target_update_mode=SubViewport.UPDATE_ONCE
