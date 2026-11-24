extends RefCounted
## Lightweight toys and a shared eight-second look / reach / contact / recover clock.
const IDS := ["yarn","ball","mouse","feather","laser"]
static func material(color: String) -> StandardMaterial3D:
 var m:=StandardMaterial3D.new();m.albedo_color=Color(color);m.roughness=.85;return m
static func part(parent: Node3D,mesh: Mesh,color: String,position: Vector3) -> MeshInstance3D:
 var node:=MeshInstance3D.new();node.mesh=mesh;node.material_override=material(color);node.position=position;parent.add_child(node);return node
static func sphere(parent: Node3D,color: String,radius: float,position:=Vector3.ZERO) -> MeshInstance3D:
 var mesh:=SphereMesh.new();mesh.radius=radius;mesh.height=radius*2;mesh.radial_segments=12;mesh.rings=6;return part(parent,mesh,color,position)
static func rod(parent: Node3D,color: String,a: Vector3,b: Vector3,width: float) -> MeshInstance3D:
 var mesh:=CylinderMesh.new();mesh.top_radius=width;mesh.bottom_radius=width;mesh.height=a.distance_to(b);mesh.radial_segments=6
 var node:=part(parent,mesh,color,(a+b)*.5)
 node.quaternion=Quaternion(Vector3.UP,(b-a).normalized())
 return node
static func make(id: String) -> Node3D:
 var node:=Node3D.new();node.name="CatToy_"+id;node.set_meta("cat_toy",true)
 match id:
  "yarn":
   sphere(node,"bb87aa",.085)
   for i in 3:
    var ring:=TorusMesh.new();ring.inner_radius=.077;ring.outer_radius=.086;ring.rings=12;ring.ring_segments=4
    part(node,ring,"f0d4df",Vector3.ZERO).rotation=Vector3(.5*i,.7*i,.4*i)
   rod(node,"bb87aa",Vector3(0,-.06,0),Vector3(.15,-.06,.08),.008)
  "ball":
   sphere(node,"d9b763",.085)
   for offset in [Vector3(0,0,.078),Vector3(.072,0,0),Vector3(0,.078,0)]:sphere(node,"f8eee0",.028,offset)
  "mouse":
   sphere(node,"9ba8ac",.065).scale=Vector3(.75,.75,1.5)
   sphere(node,"d09ba4",.022,Vector3(0,0,.10))
   for side in [-1,1]:
    sphere(node,"c4b5bc",.034,Vector3(side*.034,.045,.035))
    sphere(node,"303840",.009,Vector3(side*.03,.023,.076))
   rod(node,"c4b5bc",Vector3(0,0,-.07),Vector3(.08,0,-.20),.008)
  "feather":
   rod(node,"bd925b",Vector3(.65,.02,-.1),Vector3(.65,.70,-.15),.012)
   rod(node,"b7aaa0",Vector3(.65,.70,-.15),Vector3(0,.17,0),.003).name="ToyString"
   var feather:=Node3D.new();feather.name="FeatherTip";feather.position=Vector3(0,.17,0);node.add_child(feather)
   for i in 3:sphere(feather,["be82aa","e0bc86","a5c5b3"][i],.04,Vector3((i-1)*.025,0,0)).scale=Vector3(.6,2.6,.35)
  "laser":
   var dot:=sphere(node,"f43949",.024)
   var paint:=dot.material_override as StandardMaterial3D;paint.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
   dot.scale.y=.16
 node.position=Vector3(0,.085,.39) if id in ["yarn","ball"] else Vector3(0,.045,.39)
 return node
static func pulse(t: float,a: float,b: float) -> float:
 return sin(PI*clampf((t-a)/(b-a),0,1)) if t>a and t<b else 0.0
static func frame(id: String,t: float) -> Dictionary:
 var e:=smoothstep(0,.6,t)*(1.0-smoothstep(6.8,8.0,t))
 var contact:=pulse(t,1.6,2.5)+pulse(t,3.6,4.5)+pulse(t,5.4,6.3)
 var sweep:=sin(t*2.5)*e
 var p={"clip":"Idle","bones":{},"scale":{},"lids":0.0,"speed":.7,"lift":0.0,"offset":Vector3.ZERO,"toy":Vector3(0,.085,.39),"turn":0.0,"contact":contact}
 p.bones={"Head":Vector3(.22*e,sweep*.20,0),"Tail_2":Vector3(0,sin(t*3)*.20*e,0),"Ear_L":Vector3(0,0,.10*e),"Ear_R":Vector3(0,0,-.10*e)}
 match id:
  "yarn","ball":
   p.bones["FrontUpperLeg_L"]=Vector3(-.65*contact,0,.12*contact)
   p.bones["FrontLowerLeg_L"]=Vector3(.35*contact,0,0)
   p.bones["Head"]+=Vector3(.12*contact,0,-.07*contact)
   p.toy=Vector3(sweep*.16,.085+(.10*absf(sin(t*4))*e if id=="ball" else 0.0),.32+.18*absf(sweep))
   p.turn=t*3*e
  "mouse":
   var crouch:=pulse(t,.8,2.2)+pulse(t,3.5,4.8)
   for leg in ["FrontUpperLeg_L","FrontUpperLeg_R"]:p.bones[leg]=Vector3(-.35*crouch-.5*contact,0,0)
   p.bones["Head"]+=Vector3(.22*crouch,0,0)
   p.lift=.10*(pulse(t,2.2,2.9)+pulse(t,4.8,5.5))
   p.offset=Vector3(0,0,.10*contact)
   p.toy=Vector3(.12*sweep,.045,.34+.09*absf(sweep))
  "feather":
   p.bones["FrontUpperLeg_R"]=Vector3(-1.5*contact,0,-.15*contact)
   p.bones["FrontLowerLeg_R"]=Vector3(.45*contact,0,0)
   p.bones["Head"]=Vector3(.18*e,.30*sweep,.08*contact)
   p.lift=.08*pulse(t,5.3,6.4)
   p.toy=Vector3(.11*sweep,.02,.52)
  "laser":
   p.bones["FrontUpperLeg_L"]=Vector3(-.7*contact,0,.12*sweep)
   p.bones["FrontUpperLeg_R"]=Vector3(-.7*pulse(t,2.6,3.5),0,-.1*sweep)
   p.bones["Head"]=Vector3(.35*e,sweep*.4,.1*sweep)
   p.offset=Vector3(.08*sweep,0,.08*contact)
   p.toy=Vector3(.28*sweep,.008,.32+.16*sin(t*4)*e)
 return p
static func update(node: Node3D,id: String,p: Dictionary,cat: Node3D,t: float) -> void:
 node.position=p.toy
 if id in ["yarn","ball"]:node.rotation=Vector3(t*2,0,p.turn)
 if p.contact>.85 and id in ["yarn","ball","mouse","laser"]:
  var bone: int = cat.skeleton.find_bone("FrontLowerLeg_L")
  var paw: Vector3=(cat.cat_from(cat.skeleton)*cat.skeleton.get_bone_global_pose(bone)).origin
  var floor_height := .085 if id in ["yarn","ball"] else (.045 if id=="mouse" else .008)
  var target:=Vector3(paw.x,maxf(floor_height,paw.y-.04),paw.z+.12)
  node.position=node.position.lerp(target,smoothstep(.85,1,p.contact))
 if id=="feather":
  var tip:=node.get_node("FeatherTip") as Node3D
  tip.position=Vector3(.04*sin(t*3),.17+.12*absf(sin(t*2.5)),.04*sin(t*2))
  tip.rotation.z=sin(t*4)*.3
  var cord:=node.get_node("ToyString") as MeshInstance3D
  var top:=Vector3(.65,.70,-.15)
  var vector:=tip.position-top
  cord.position=(top+tip.position)*.5
  cord.quaternion=Quaternion(Vector3.UP,vector.normalized())
  cord.scale.y=vector.length()/(cord.mesh as CylinderMesh).height
