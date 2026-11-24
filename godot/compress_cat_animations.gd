@tool
extends EditorScenePostImport
# Sample at the authored 24 fps; compact transforms once during asset import.
# All coats share this one library, so mobile clients download it only once.
func _post_import(scene: Node) -> Object:
 for player in scene.find_children("*","AnimationPlayer",true,false):
  for name in player.get_animation_list():
   var animation: Animation = player.get_animation(name)
   animation.compress(8192,24,4.0)
 # All classic coats use the same packed roughness/metallic/occlusion map.
 # Keep a single texture resource in the mobile pack.
 var shared_orm = load("res://assets/generated/cat/misket_animal_cat_orm.png")
 for mesh in scene.find_children("*","MeshInstance3D",true,false):
  for surface in mesh.mesh.get_surface_count():
   var material = mesh.mesh.surface_get_material(surface)
   if material is StandardMaterial3D:
    for channel in ["roughness_texture","metallic_texture","ao_texture"]:
     if material.get(channel) != null:material.set(channel,shared_orm)
 return scene
