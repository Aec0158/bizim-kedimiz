extends RefCounted
## One small procedural component per signature id in src/catCollections.js.
## Each one is a pure function of time on the shared rig: it fills a pose
## dictionary that animated_cat.gd layers over an authored base clip.
##   clip/speed      base clip (CLIP_MAP key) and playback speed
##   bones           bone -> Vector3 cat-space euler offset (see cat_pose_modifier.gd)
##   scale           bone -> float
##   lids / wink     both eyes closed / left eye wink (0..1)
##   turn / lift     whole-body yaw and height (pivot, never moves the paws apart)
##   glow            emission boost on eyes/patterns
##   props           prop name -> visible weight 0..1 (built by make_prop)
##   burst           [effect id, cat-space position] to fire once at `burst_at`
## Signature props are created on start and freed at the end.

const Sets := preload("res://cat_animation_sets.gd")
const Accessories := preload("res://cat_accessories.gd")

const DATA := {
	## Free misket (and the classic coats): "Gerinir ve mırlar" (src/catModel.js).
	"misket_stretch": {"length":3.4, "props":[]},
	"tail_show": {"length":3.2, "props":[]},
	"elegant_sit": {"length":3.4, "props":[]},
	"wink_twinkle": {"length":2.8, "props":["twinkle_star"]},
	"joy_hop": {"length":2.6, "props":[], "burst":["petals",Vector3(0,.7,0)], "burst_at":.5},
	"star_burst": {"length":3.2, "props":["orbit_stars"]},
	"proud_sit": {"length":3.2, "props":["paw_glow"]},
	"royal_greet": {"length":3.8, "props":["mini_throne"]},
	"sentry_salute": {"length":3.0, "props":[]},
	"read_scroll": {"length":3.8, "props":["open_scroll"]},
	"graceful_greet": {"length":3.2, "props":[]},
	"map_explore": {"length":3.8, "props":["map"]},
	"scout_watch": {"length":3.6, "props":[]},
	"draft_plan": {"length":3.8, "props":["blueprint"]},
	"spyglass_look": {"length":4.0, "props":["eye_spyglass"]},
	"playful_hop": {"length":2.8, "props":[]},
	"smell_flower": {"length":3.6, "props":["flower"]},
	"gentle_turn": {"length":6.0, "props":[]},
	"guard_stance": {"length":3.2, "props":["shield"]},
	"craft_work": {"length":3.6, "props":["work_piece"], "burst":["craft_sparks",Vector3(0,.06,.5)], "burst_at":1.2},
}

static func length(id: String) -> float:
	return float(Sets.PROFILES[id].length) if Sets.PROFILES.has(id) else (float(DATA[id].length) if DATA.has(id) else 0.0)

## Ease in over .4 s and out over the last .5 s.
static func envelope(t: float, total: float) -> float:
	return smoothstep(0.0,.4,t)*(1.0-smoothstep(total-.5,total,t))

## Smooth 0→1→0 bump between a and b.
static func bump(t: float, a: float, b: float) -> float:
	var r := .25*(b-a)
	return smoothstep(a,a+r,t)*(1.0-smoothstep(b-r,b,t))

static func motif_pose(id: String, t: float) -> Dictionary:
	var total: float = DATA[id].length
	var e := envelope(t,total)
	var p := {"clip":"Idle","speed":1.0,"bones":{},"scale":{},"lids":0.0,"wink":0.0,"turn":0.0,"lift":0.0,"glow":0.0,"props":{}}
	for prop in DATA.get(id,{}).get("props",[]):
		p.props[prop] = e
	var b: Dictionary = p.bones
	match id:
		"misket_stretch":
			# Long stretch on the authored clip, then a content purr: eyes
			# close, head tilts and the tail sways slowly.
			p.clip = "Stretch"
			var purr := smoothstep(1.6,2.1,t)*e
			b["Head"] = Vector3(-.22*e*(1.0-purr)+.12*purr,0,sin(t*1.8)*.16*purr)
			b["Tail_1"] = Vector3(.45*e,0,0)
			b["Tail_2"] = Vector3(0,sin(t*2.2)*.35*e,0)
			p.lids = .85*purr
		"tail_show":
			b["Tail_1"] = Vector3(.75*e,0,0)
			b["Tail_2"] = Vector3(.2*e,sin(t*3.2)*.45*e,0)
			b["Head"] = Vector3(-.1*e,0,sin(t*1.7)*.28*e)
		"elegant_sit":
			p.clip = "Sit"
			b["Head"] = Vector3(-.18*e,0,.08*e)
			b["Tail_1"] = Vector3(0,sin(t*.9)*.3*e,0)
			b["Tail_2"] = Vector3(0,sin(t*1.6)*.4*e,0)
			p.lids = .35*e
		"wink_twinkle":
			p.clip = "Sit"
			p.wink = bump(t,.7,1.9)
			b["Head"] = Vector3(0,0,.16*e)
			p.glow = .9*e
			p.props["twinkle_star"] = bump(t,.6,2.6)
		"joy_hop":
			p.clip = "Play"
			p.speed = 1.1
			p.lift = absf(sin(clampf(t-1.25,0,1.0)*PI))*.1
			b["Tail_1"] = Vector3(.5*e,0,0)
			b["Tail_2"] = Vector3(0,sin(t*7)*.3*e,0)
		"star_burst":
			p.clip = "Sit"
			b["Tail_2"] = Vector3(0,sin(t*4)*.35*e,0)
			b["Head"] = Vector3(-.15*e,0,0)
			p.glow = .6*e
		"proud_sit":
			p.clip = "Sit"
			b["Head"] = Vector3(-.28*e,0,0)
			b["Spine"] = Vector3(-.08*e,0,0)
			var paw := bump(t,.7,2.6)
			b["FrontUpperLeg_R"] = Vector3(-.95*paw,0,0)
			p.props["paw_glow"] = paw
		"royal_greet":
			p.clip = "Sit"
			p.lift = .08*smoothstep(0,.3,t)*(1.0-smoothstep(total-.3,total,t))
			var wave := bump(t,.9,2.7)
			b["FrontUpperLeg_R"] = Vector3(-1.1*wave,sin(t*6)*.25*wave,0)
			b["Head"] = Vector3(.22*bump(t,2.6,3.5)-.1*e,0,0)
			p.glow = .4*e
		"sentry_salute":
			b["Head"] = Vector3(-.2*e,0,0)
			b["Tail_1"] = Vector3(.3*e,0,0)
			var salute := bump(t,.8,2.6)
			b["FrontUpperLeg_R"] = Vector3(-1.45*salute,0,.25*salute)
		"read_scroll":
			p.clip = "Sit"
			b["Head"] = Vector3(.38*e,sin(t*1.3)*.22*e,.14*e)
		"graceful_greet":
			p.clip = "Sit"
			b["Head"] = Vector3(.3*bump(t,.8,2.4),0,.18*e)
			b["FrontUpperLeg_L"] = Vector3(-.5*bump(t,1.0,2.2),0,0)
			p.glow = .5*e
		"map_explore":
			var look_up := smoothstep(1.8,2.4,t)
			b["Head"] = Vector3((.38-.55*look_up)*e,sin(t*1.1)*.18*e,0)
			b["Tail_2"] = Vector3(0,sin(t*2)*.25*e,0)
		"scout_watch":
			b["Head"] = Vector3(-.1*e,sin(t*1.4)*.6*e,0)
			b["Tail_1"] = Vector3(-.25*e,0,0)
			b["Ear_L"] = Vector3(0,0,.15*e)
			b["Ear_R"] = Vector3(0,0,-.15*e)
		"draft_plan":
			p.clip = "Sit"
			b["Head"] = Vector3(.36*e,sin(t*.9)*.15*e,0)
			b["FrontUpperLeg_R"] = Vector3(-.45*maxf(0,sin(t*3.2))*e,0,0)
		"spyglass_look":
			p.clip = "Sit"
			var scan := 1.0-smoothstep(2.8,3.1,t)
			b["Head"] = Vector3(-.15*e,sin(t*.9)*.4*e*scan,0)
			b["FrontUpperLeg_R"] = Vector3(-1.2*bump(t,3.0,3.9),0,.2*bump(t,3.0,3.9))
			p.props["eye_spyglass"] = bump(t,.3,3.0)
		"playful_hop":
			p.clip = "Play"
			p.lift = absf(sin(clampf(t-1.3,0,.9)/.9*PI))*.08
			p.turn = TAU*smoothstep(1.3,2.2,t)
			b["Spine"] = Vector3(0,0,sin(t*14)*.08*bump(t,2.2,2.8))
		"smell_flower":
			p.clip = "Sit"
			b["Head"] = Vector3(.45*bump(t,.5,2.4),0,.2*smoothstep(2.2,2.8,t)*e)
			p.lids = .9*bump(t,1.0,3.4)
		"gentle_turn":
			p.clip = "Walk"
			p.speed = .45
			var s := clampf(t/total,0,1)
			p.turn = TAU*(s*s*(3-2*s))
			p.lids = .9*e
			b["Head"] = Vector3(.05*e,0,.12*e)
			b["Tail_2"] = Vector3(0,sin(t*1.2)*.15*e,0)
		"guard_stance":
			b["Head"] = Vector3(-.2*e,0,0)
			b["Spine"] = Vector3(-.07*e,0,0)
			b["Tail_1"] = Vector3(.2*e,0,0)
		"craft_work":
			p.clip = "Sit"
			b["Head"] = Vector3(.32*e,0,0)
			b["FrontUpperLeg_R"] = Vector3(-.5*maxf(0,sin(t*7))*e,0,0)
			b["FrontUpperLeg_L"] = Vector3(-.5*maxf(0,-sin(t*7))*e,0,0)
	return p

static func has(id: String) -> bool:
	return Sets.PROFILES.has(id) or DATA.has(id)

static func meta(id: String) -> Dictionary:
	var profile: Dictionary = Sets.PROFILES.get(id,{})
	var result: Dictionary = DATA.get(profile.get("motif",id),{}).duplicate(true)
	result["length"] = length(id)
	if not profile.get("props",true):
		result["props"] = []
		result.erase("burst")
	elif result.has("burst"):
		result["burst_at"] = length(id)*.29
	return result

static func add_bone(p: Dictionary, name: String, offset: Vector3) -> void:
	p.bones[name] = p.bones.get(name,Vector3.ZERO)+offset

static func hop(t: float, start: float, span: float, height: float) -> float:
	var u := clampf((t-start)/span,0,1)
	return sin(PI*u)*height

## Every set has anticipation, an articulated action and a soft recovery.
static func pose(id: String, t: float) -> Dictionary:
	if not Sets.PROFILES.has(id):
		return motif_pose(id,t)
	var profile: Dictionary = Sets.PROFILES[id]
	var total := length(id)
	var e := envelope(t,total)
	var motif: String = profile.motif
	var old_length: float = DATA[motif].length
	var primary: bool = profile.style == "primary"
	var p := motif_pose(motif,old_length*clampf(t/total,0,1) if primary else old_length*.5)
	p["base_time"] = t*p.speed
	p.props = {}
	for prop in meta(id).get("props",[]):p.props[prop] = e
	if not primary:
		p.clip = "Sit"
		p.speed = 1.0
		p.base_time = t
		p.turn = 0.0
		p.lift = 0.0
		for name in p.bones:p.bones[name] *= e*.45
		p.lids *= e*.5
	# A small listen/look before the main gesture, then a head/ear recovery.
	var prepare := bump(t,0,.9)
	var finish := bump(t,total-1.4,total)
	var side := 1.0 if int(profile.accent)%2 == 0 else -1.0
	add_bone(p,"Head",Vector3(-.08*prepare,side*.13*prepare,.08*side*finish))
	add_bone(p,"Ear_L",Vector3(0,0,.12*prepare+.06*sin(t*2.4)*e))
	add_bone(p,"Ear_R",Vector3(0,0,-.12*prepare-.06*sin(t*2.4)*e))
	add_bone(p,"Tail_2",Vector3(0,.12*sin(t*2.1+float(profile.accent)*.3)*e,0))
	if primary:
		add_bone(p,"Head",Vector3(.16*finish,0,0))
		if motif == "star_burst":add_bone(p,"Head",Vector3(0,sin(t*1.8)*.34*e,cos(t*1.8)*.10*e))
		if motif == "gentle_turn":
			p.turn = TAU*smoothstep(.8,total-.8,t)
			p.base_time = t*.55
			p.lids = .9*e
		if motif in ["joy_hop","playful_hop"]:
			var start := 1.1 if t < 3.1 else 3.1
			p.lift = hop(t,start,.9,.20 if motif == "joy_hop" else .17)
			p.base_time = maxf(0,t-start)*1.15
			add_bone(p,"FrontUpperLeg_L",Vector3(-.7*bump(t,.5,1.5),0,0))
			if motif == "playful_hop":p.turn = TAU*smoothstep(1.6,4.6,t)
		return p
	var act := bump(t,.7,total-1.0)
	match str(profile.style):
		"sniff":
			add_bone(p,"Head",Vector3(.38*act,sin(t*2.5)*.16*act,0))
			add_bone(p,"Jaw",Vector3(.04*maxf(0,sin(t*7))*act,0,0))
			p.lids = .55*act
		"listen","survey","stargaze":
			p.clip = "Idle"
			var sky := -.35 if profile.style == "stargaze" else -.12
			add_bone(p,"Head",Vector3(sky*act,sin(t*1.6)*.48*act,.12*side*act))
			add_bone(p,"Tail_1",Vector3(.25*act,0,0))
			add_bone(p,"FrontUpperLeg_R",Vector3(-.35*bump(t,2.1,3.2),0,0))
		"paw_wash","paw_polish","craft_greet":
			var paw := bump(t,.8,3.5)
			add_bone(p,"FrontUpperLeg_R",Vector3(-1.65*paw,0,.1*paw))
			add_bone(p,"Head",Vector3(.35*paw,0,-.13*paw))
			add_bone(p,"Jaw",Vector3(.08*maxf(0,sin(t*8))*paw,0,0))
			add_bone(p,"FrontUpperLeg_L",Vector3(-.5*finish,0,0))
			p.lids = .6*paw
		"think","teach","measure","draw":
			add_bone(p,"Head",Vector3(.3*act,sin(t*1.2)*.2*act,0))
			var rate := 4.8 if profile.style in ["measure","draw"] else 2.2
			add_bone(p,"FrontUpperLeg_R",Vector3(-.85*maxf(0,sin(t*rate))*act,0,0))
			if profile.style == "draw":add_bone(p,"FrontUpperLeg_L",Vector3(-.75*maxf(0,-sin(t*rate))*act,0,0))
			if profile.style == "teach":add_bone(p,"Head",Vector3(.12*sin(t*4)*act,0,0))
			p.lids = .35*act
		"pounce":
			p.clip = "Idle"
			add_bone(p,"Head",Vector3(.15*act,sin(t*1.5)*.3*act,0))
			for leg in ["FrontUpperLeg_R","FrontUpperLeg_L"]:add_bone(p,leg,Vector3(-.35*act,0,0))
			for leg in ["BackUpperLeg_R","BackUpperLeg_L"]:add_bone(p,leg,Vector3(.22*act,0,0))
			add_bone(p,"Tail_1",Vector3(-.3*act,0,0))
			add_bone(p,"Tail_2",Vector3(0,sin(t*7)*.28*act,0))
		"double_hop","star_hop","flower_catch","twirl_hop":
			p.clip = "Play"
			var start := 1.0 if t < 3.1 else 3.1
			p.base_time = maxf(0,t-start)*1.25
			p.lift = hop(t,start,.9,.21 if profile.style == "star_hop" else .16)
			add_bone(p,"Head",Vector3(-.2*bump(t,.4,1.4),side*.15*act,0))
			add_bone(p,"FrontUpperLeg_R",Vector3(-.75*bump(t,1,2),0,.15*act))
			if profile.style == "flower_catch":add_bone(p,"FrontUpperLeg_L",Vector3(-.7*bump(t,3,4),0,-.1*act))
			if profile.style == "twirl_hop":p.turn = TAU*smoothstep(1.4,4.5,t)
		"circle","orbit","bow_turn","explore","half_turn":
			p.clip = "Walk"
			p.speed = .55
			p.base_time = t*.55
			p.turn = TAU*smoothstep(.7,total-.9,t)
			if profile.style == "half_turn":p.turn = PI*smoothstep(.7,2.6,t)*(1.0-smoothstep(3.0,5.0,t))
			add_bone(p,"Head",Vector3(.3*finish,sin(t*1.5)*.22*act,side*.1*act))
			if profile.style == "orbit":p.lids = .5*act
		"royal_wave","march","sail":
			p.clip = "Walk" if profile.style == "march" else "Sit"
			p.speed = .65
			p.base_time = t*.65
			var salute := bump(t,1.0,3.6)
			add_bone(p,"FrontUpperLeg_R",Vector3(-1.3*salute,sin(t*6)*.25*salute,0))
			add_bone(p,"FrontUpperLeg_L",Vector3(-.8*bump(t,2.7,4.1),0,0))
			add_bone(p,"Head",Vector3(.23*finish,-.13*act,0))
		"warm_greet","meditate":
			add_bone(p,"Head",Vector3(-.10*act,0,sin(t*1.5)*.22*act))
			add_bone(p,"Spine",Vector3(.035*sin(t*2)*act,0,0))
			p.lids = .9*act
	return p

## Builds one signature prop. Returns {"node": Node3D, "bone": "" or bone name}.
static func make_prop(name: String) -> Dictionary:
	var k := Accessories.Kit.new()
	var bone := ""
	match name:
		"twinkle_star":
			k.slab(Accessories.star_points(.07),.015,Accessories.at(Vector3(0,1.12,.2)),Color("fff3b0"),"glow")
		"orbit_stars":
			for i in 5:
				var a := i*TAU/5
				k.slab(Accessories.star_points(.035),.01,Accessories.at(Vector3(cos(a)*.3,.5+.06*sin(a*2),sin(a)*.3-.3)),Color("fff1a8"),"glow")
		"paw_glow":
			bone = "FrontLowerLeg_R"
			k.add(Accessories.sphere(.045,10,5),Accessories.at(Vector3(-.098,.03,.24)),Color("ffd86a"),"glow")
		"mini_throne":
			var node := MeshInstance3D.new()
			node.mesh = Accessories.throne()
			return {"node":node, "bone":""}
		"open_scroll", "map", "blueprint":
			var paper: Color = {"open_scroll":Color("efe2c0"),"map":Color("e9d9b0"),"blueprint":Color("2f5fa8")}[name]
			k.add(Accessories.box(Vector3(.3,.006,.2)),Accessories.at(Vector3(0,.006,.56)),paper)
			for x in [-.15,.15]:
				k.add(Accessories.cyl(.018,.018,.2,8),Accessories.at(Vector3(x,.018,.56),Vector3(PI/2,0,0)),Color("6b4226") if name != "blueprint" else Color("e8eef8"))
			var ink := Color("6b4226") if name != "blueprint" else Color("e8eef8")
			for i in 3:
				k.add(Accessories.box(Vector3(.18-i*.03,.002,.008)),Accessories.at(Vector3(0,.011,.5+i*.05)),ink)
			if name == "map":
				k.add(Accessories.sphere(.012,6,3),Accessories.at(Vector3(.06,.014,.6)),Color("c0392b"))
			if name == "blueprint":
				for side in [-1.0,1.0]:
					k.add(Accessories.cyl(.004,.003,.12,5),Accessories.at(Vector3(.05+side*.02,.06,.58),Vector3(0,0,side*.35)),Accessories.STEEL,"metal")
		"eye_spyglass":
			bone = "Head"
			k.add(Accessories.cyl(.026,.03,.13,10),Accessories.at(Vector3(-.14,.53,.53),Vector3(PI/2,0,0)),Color("b98b3e"),"metal")
			k.add(Accessories.cyl(.034,.034,.03,10),Accessories.at(Vector3(-.14,.53,.6),Vector3(PI/2,0,0)),Color("3a2a22"),"metal")
		"flower":
			k.add(Accessories.cyl(.006,.006,.12,5),Accessories.at(Vector3(0,.06,.55)),Color("4e8a4f"))
			k.slab(Accessories.flower_points(.04),.01,Accessories.at(Vector3(0,.125,.55),Vector3(-PI/3,0,0)),Color("f6a5c0"))
			k.add(Accessories.sphere(.012,6,3),Accessories.at(Vector3(0,.13,.556)),Color("f2c04a"))
		"shield":
			k.add(Accessories.cyl(.11,.11,.025,16),Accessories.at(Vector3(.3,.16,.08),Vector3(0,0,PI/2)),Color("8f949c"),"metal")
			k.add(Accessories.torus(.1,.118,16,4),Accessories.at(Vector3(.3,.16,.08),Vector3(0,0,PI/2)),Accessories.GOLD,"metal")
			k.add(Accessories.sphere(.03,8,4),Accessories.at(Vector3(.315,.16,.08)),Accessories.GOLD,"metal")
		"work_piece":
			k.add(Accessories.box(Vector3(.14,.05,.1)),Accessories.at(Vector3(0,.025,.53)),Color("a57b4a"))
			k.add(Accessories.cyl(.006,.006,.1,5),Accessories.at(Vector3(.11,.01,.5),Vector3(0,.5,PI/2)),Color("6b4226"))
			k.add(Accessories.box(Vector3(.025,.025,.045)),Accessories.at(Vector3(.155,.012,.47)),Accessories.STEEL,"metal")
	var mesh := MeshInstance3D.new()
	mesh.mesh = k.build()
	return {"node":mesh, "bone":bone}
