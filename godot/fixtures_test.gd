extends SceneTree
var house
func _initialize():call_deferred("run")
func layout(items: Dictionary={}) -> Dictionary:return {"items":items,"look":{"wallpaper":"panels","wall":"#f6efdb","floor":"stone","floorColor":"#a9c8db","background":"#e8cbb0"}}
func mirror(x: float) -> Dictionary:return {"product":"mirror","x":x,"y":2.7,"z":-5.7,"rotation":0,"color":"#bc9a75","scale":1,"wall":"back","dimensions":{"w":1.5,"h":1.5,"d":.1},"bounds":{"w":1.5,"h":1.5,"d":.1}}
func frames(count: int):
 for i in count:await process_frame
func mirrors() -> Array:
 return house.find_children("*","Node",true,false).filter(func(n):return n.get_script()==load("res://mirror_reflection.gd"))
func run():
 house=load("res://integrated.gd").new();root.add_child(house);await process_frame
 var model=load("res://assets/generated/bath/mirror.glb").instantiate()
 var bounds: AABB=house.collect_bounds(model)
 assert(bounds.size.z<.16,"Mirror must have a wall-sized depth, not a bulky sculpture")
 assert(model.find_child("MirrorGlass",true,false)!=null)
 model.free()
 var data={"room":"bath","sceneRevision":1,"layout":layout({"a":mirror(-1.5),"b":mirror(1.5)}),"rooms":{"home":layout(),"sleep":layout(),"feed":layout()},"care":{},"quality":"high","editing":false,"selected":null,"issue":"","cat":{"x":0,"z":0,"route":[],"mode":"idle","thought":"","emotion":"happy"},"lighting":{"mode":"day","sunColor":"#fff1d6","lampsOn":true,"background":"#fff3dd"},"pet":{"name":"Misket","effects":false},"motion":true,"furniture":{}}
 house.take_snapshot([JSON.stringify(data)]);await frames(30)
 var reflections=mirrors();assert(reflections.size()==2)
 var live=reflections.filter(func(n):return n.paint.get_shader_parameter("live"))
 assert(live.size()==1,"Only one reflection capture may run, even with multiple mirrors")
 assert(live[0].viewport.size==Vector2i(512,512))
 assert(live[0].reflection_camera.cull_mask & 2 == 0,"Reflection cannot capture its own frame or glass")
 var root_id=house.rooms.bath.root.get_instance_id()
 data.quality="economy";house.take_snapshot([JSON.stringify(data)]);await frames(5)
 for reflection in reflections:assert(not reflection.paint.get_shader_parameter("live"),"Economy mode performs no extra capture")
 assert(house.rooms.bath.root.get_instance_id()==root_id,"Quality change does not rebuild furniture")
 data.quality="balanced";house.take_snapshot([JSON.stringify(data)]);await frames(5)
 live=reflections.filter(func(n):return n.paint.get_shader_parameter("live"))
 assert(live.size()==1 and live[0].viewport.size==Vector2i(256,256))
 data.layout=layout();data.sceneRevision=2;house.take_snapshot([JSON.stringify(data)]);await frames(3)
 assert(mirrors().is_empty(),"Removing furniture frees its viewport and reflection nodes")
 print("PASS fixtures: thin mirror, live capture, single-view budget, quality switching and cleanup")
 house.free();quit()
