extends SceneTree
## Offline choreography input for Blender; never runs in the game.
const Signatures := preload("res://cat_signatures.gd")
const Characters := preload("res://cat_characters.gd")
const Sets := preload("res://cat_animation_sets.gd")
const Cat := preload("res://animated_cat.gd")
func _initialize() -> void:
 var characters := {"misket":"misket_stretch"}
 for id in Characters.CATS:
  characters[id] = Characters.CATS[id].signature
 assert(characters.size() == 20)
 var signatures := {}
 for id in Sets.PROFILES:
  var total: float = Signatures.length(id)
  var count := roundi(total*24)
  var frames: Array[int] = []
  for frame in range(0,count,2):frames.append(frame)
  frames.append(count)
  var samples := []
  for frame in frames:
   var t := total*frame/count
   var pose: Dictionary = Signatures.pose(id,t)
   var bones := {}
   for bone in pose.bones:
    var q := Basis.from_euler(pose.bones[bone]).get_rotation_quaternion()
    bones[bone] = [q.x,q.y,q.z,q.w]
   samples.append({"frame":frame,"time":t,"base":Cat.CLIP_MAP[pose.clip],"speed":pose.speed,"base_time":pose.get("base_time",t*pose.speed),
    "bones":bones,"scale":pose.scale,"lids":pose.lids,"turn":pose.turn,"lift":pose.lift})
  signatures[id] = {"length":total,"frames":count,"samples":samples}
 var data := {"fps":24,"characters":characters,"signatures":signatures,"sets":Sets.SETS}
 var path := ProjectSettings.globalize_path("res://../art/cats/signature-poses.json")
 var file := FileAccess.open(path,FileAccess.WRITE)
 assert(file != null)
 file.store_string(JSON.stringify(data)+"\n");file.close()
 print("SIGNATURE_CHOREOGRAPHY_OK ",characters.size()," cats / ",signatures.size()," unique signatures")
 quit()
