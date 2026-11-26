extends Node3D
## One modular chibi rig. Meshes are shared between players and outfits;
## animated joints are conventional pivots so WebGL needs no extra skin pass.

static var ellipsoid: SphereMesh
static var skirt_mesh: CylinderMesh
static var hair_meshes: Dictionary = {}
static var paints: Dictionary = {}
static var garment_meshes: Dictionary = {}
const THIGH := .259
const SHIN := .244
const ANKLE := .053
const REST_HIP := THIGH+SHIN+ANKLE
var model: Node3D
var body: Node3D
var head: Node3D
var arms: Array[Node3D] = []
var elbows: Array[Node3D] = []
var thighs: Array[Node3D] = []
var knees: Array[Node3D] = []
var lids: Array[Node3D] = []
var feet: Array[Node3D] = []
var version := -1
var appearance: Dictionary = {}
var phase := 0.0
var gait_distance := 0.0
var support_height := 0.0
var face_camera_yaw := 0.0
var walk := 0.0
var posed := 0.0
var pose_kind := "idle"
var moved := false

func material_for(color: Color) -> StandardMaterial3D:
	var key := color.to_html()
	if not paints.has(key):
		var paint := StandardMaterial3D.new()
		paint.albedo_color = color
		paint.roughness = .86
		paints[key] = paint
	return paints[key]

func joint(parent: Node3D, center: Vector3) -> Node3D:
	var pivot := Node3D.new()
	parent.add_child(pivot)
	pivot.position = center
	return pivot

func piece(parent: Node3D, center: Vector3, size: Vector3, color: Color) -> MeshInstance3D:
	if ellipsoid == null:
		ellipsoid = SphereMesh.new()
		ellipsoid.radial_segments = 16
		ellipsoid.rings = 10
	var mesh := MeshInstance3D.new()
	mesh.mesh = ellipsoid
	mesh.material_override = material_for(color)
	mesh.scale = size
	parent.add_child(mesh)
	mesh.position = center
	return mesh

## Tapered garment sections keep the cloth silhouette continuous over a bent joint.
func garment(parent: Node3D, key: String, rings: Array, color: Color, offset := Vector3.ZERO) -> MeshInstance3D:
	if not garment_meshes.has(key):
		var surface := SurfaceTool.new()
		surface.begin(Mesh.PRIMITIVE_TRIANGLES)
		const SIDES := 16
		for row in range(rings.size()-1):
			for side in SIDES:
				var a := float(side)*TAU/SIDES
				var b := float(side+1)*TAU/SIDES
				for entry in [[row,a],[row,b],[row+1,a],[row,b],[row+1,b],[row+1,a]]:
					var ring: Vector3 = rings[int(entry[0])]
					var angle: float = entry[1]
					surface.add_vertex(Vector3(cos(angle)*ring.x,ring.y,sin(angle)*ring.z))
		surface.generate_normals()
		garment_meshes[key] = surface.commit()
	var node := MeshInstance3D.new()
	node.mesh = garment_meshes[key]
	node.material_override = material_for(color)
	parent.add_child(node)
	node.position = offset
	return node

func trace(parent: Node3D, a: Vector3, b: Vector3, width: float, color: Color) -> void:
	var line := piece(parent,(a+b)*.5,Vector3(width,a.distance_to(b)+width,width),color)
	line.quaternion = Quaternion(Vector3.UP,(b-a).normalized())

func scalp(style: String) -> ArrayMesh:
	if hair_meshes.has(style):
		return hair_meshes[style]
	var paint := SurfaceTool.new()
	paint.begin(Mesh.PRIMITIVE_TRIANGLES)
	var points := PackedVector3Array()
	const SIDES := 24
	const LEVELS := 8
	for level in LEVELS+1:
		for side in SIDES:
			var angle := float(side)*TAU/SIDES
			var front := maxf(cos(angle),0.0)
			var length: float = {"bob":1.86,"bun":1.86,"braid":1.87,"buzz":1.42,"quiff":1.58}.get(style,1.76)
			var edge := length-front*.80
			edge += .13*sin(angle+1.3)*front if style == "sweep" else 0.0
			var latitude := .015+edge*float(level)/LEVELS
			var strand := 1.0+.029*sin(angle*8.0)
			points.append(Vector3(sin(angle)*sin(latitude)*.273*strand,
				.049+cos(latitude)*.261,cos(angle)*sin(latitude)*.254*strand-.011))
	for level in LEVELS:
		for side in SIDES:
			var a := level*SIDES+side
			var b := level*SIDES+(side+1)%SIDES
			for index in [a,b,a+SIDES,b,b+SIDES,a+SIDES]:
				paint.add_vertex(points[index])
	paint.generate_normals()
	var mesh := paint.commit()
	hair_meshes[style] = mesh
	return mesh

func color_of(key: String, fallback: String) -> Color:
	return Color(str(appearance.get(key+"Paint",fallback)))

func dress(look: Dictionary, revision: int) -> void:
	if version == revision and appearance == look:
		return
	version = revision
	appearance = look.duplicate()
	if is_instance_valid(model):
		model.free()
	arms.clear()
	elbows.clear()
	thighs.clear()
	knees.clear()
	lids.clear()
	feet.clear()
	model = joint(self,Vector3.UP*REST_HIP)
	body = joint(model,Vector3.ZERO)
	var skin := color_of("skin","f2c5a7")
	var shirt := color_of("topColor","af6976")
	var trousers := color_of("bottom","62738a")
	var shoes := color_of("shoes","ebe0cc")
	var pajamas := str(look.get("pajamas","none")) != "none"
	if pajamas:
		shirt = color_of("pajamas","aaa0c5")
		trousers = shirt.darkened(.10)
	var masculine: bool = look.get("gender") == "male"
	var torso := garment(body,"torso",[
		Vector3(.02,-.04,.02),Vector3(.17,-.013,.105),Vector3(.194,.061,.134),
		Vector3(.174,.157,.124),Vector3(.195,.26,.139),Vector3(.202,.337,.126),
		Vector3(.174,.385,.109),Vector3(.091,.432,.079),Vector3(.015,.446,.015)],shirt)
	torso.scale.x = 1.08 if masculine else 1.0
	piece(body,Vector3(0,.455,.008),Vector3(.208,.16,.185),skin)
	var top := str(look.get("top","knit"))
	if top == "hoodie" and not pajamas:
		piece(body,Vector3(0,.40,-.115),Vector3(.314,.238,.20),shirt.darkened(.088))
		for side in [-1,1]:
			trace(body,Vector3(side*.067,.39,.128),Vector3(side*.080,.282,.147),.019,Color("eee4d0"))
	elif top in ["jacket","cardigan"] and not pajamas:
		trace(body,Vector3(0,.405,.131),Vector3(0,.104,.138),.026,shirt.darkened(.30))
		for side in [-1,1]:
			trace(body,Vector3(side*.097,.397,.120),Vector3(0,.289,.151),.043,shirt.lightened(.20))
		if top == "cardigan":
			for index in 3:
				piece(body,Vector3(.006,.257-index*.048,.151),Vector3(.024,.024,.015),Color("eee4d0"))
	elif pajamas or top == "knit":
		piece(body,Vector3(0,.351,.133),Vector3(.12,.099,.02),shirt.lightened(.24))
		piece(body,Vector3(-.009,.353,.148),Vector3(.045,.053,.012),shirt.lightened(.42))
	var short_sleeves := top == "tee" and not pajamas
	var shorts := str(look.get("bottom")) == "shorts" and not pajamas
	var bottom := str(look.get("bottom"))
	var skirt := bottom == "skirt" and not pajamas
	if skirt:
		if skirt_mesh == null:
			skirt_mesh = CylinderMesh.new()
			skirt_mesh.top_radius = .18
			skirt_mesh.bottom_radius = .265
			skirt_mesh.height = .25
			skirt_mesh.radial_segments = 12
		var fabric := MeshInstance3D.new()
		fabric.mesh = skirt_mesh
		fabric.material_override = material_for(trousers)
		body.add_child(fabric)
		fabric.position.y = -.085
	for side in [-1,1]:
		var arm := joint(body,Vector3(side*(.19 if masculine else .177),.336,.008))
		var upper := garment(arm,"sleeve",[
			Vector3(.039,-.181,.040),Vector3(.053,-.164,.055),Vector3(.061,-.105,.063),
			Vector3(.069,-.038,.074),Vector3(.059,.006,.067),Vector3(.017,.047,.023)],shirt)
		upper.rotation.z = side*.085
		var elbow := joint(arm,Vector3(0,-.169,0))
		piece(elbow,Vector3.ZERO,Vector3(.099,.105,.103),skin if short_sleeves else shirt)
		garment(elbow,"forearm",[
			Vector3(.034,-.146,.038),Vector3(.047,-.125,.045),Vector3(.050,-.054,.050),
			Vector3(.049,-.012,.052),Vector3(.021,.028,.022)],skin if short_sleeves else shirt)
		piece(elbow,Vector3(0,-.151,.014),Vector3(.088,.108,.091),skin)
		piece(elbow,Vector3(-side*.044,-.13,.041),Vector3(.041,.060,.042),skin)
		if side == -1 and look.get("accessory") == "watch":
			piece(elbow,Vector3(0,-.112,.010),Vector3(.127,.054,.130),Color("535865"))
			piece(elbow,Vector3(0,-.111,.075),Vector3(.069,.065,.026),Color("e3bd74"))
		arms.append(arm)
		elbows.append(elbow)
		var hip := joint(model,Vector3(side*.099,0,0))
		var leg_color := skin if skirt else trousers
		garment(hip,"thigh",[
			Vector3(.046,-.289,.05),Vector3(.069,-.241,.069),Vector3(.078,-.123,.083),
			Vector3(.085,-.054,.088),Vector3(.078,.004,.083),Vector3(.012,.049,.012)],leg_color)
		if bottom == "cargo" and not pajamas:
			piece(hip,Vector3(side*.061,-.126,.027),Vector3(.056,.089,.097),trousers.darkened(.14))
		var knee := joint(hip,Vector3(0,-THIGH,0))
		var calf_color := skin if shorts or skirt else trousers
		garment(knee,"calf",[
			Vector3(.035,-.253,.037),Vector3(.049,-.218,.050),Vector3(.064,-.100,.066),
			Vector3(.066,-.028,.068),Vector3(.052,.018,.055),Vector3(.017,.047,.020)],calf_color)
		var foot := joint(knee,Vector3(0,-SHIN,0))
		piece(foot,Vector3(0,-.012,.050),Vector3(.151,.076,.224),shoes)
		piece(foot,Vector3(0,-.037,.056),Vector3(.153,.032,.228),Color("ede2d0"))
		thighs.append(hip)
		knees.append(knee)
		feet.append(foot)
	head = joint(body,Vector3(0,.630,.022))
	head.scale = Vector3.ONE*.91
	make_face(skin,shirt)

func make_face(skin: Color, shirt: Color) -> void:
	var masculine: bool = appearance.get("gender") == "male"
	piece(head,Vector3.ZERO,Vector3(.540 if masculine else .524,.490,.468),skin)
	var hair_color := color_of("hairColor","5b3d37")
	var hair_style := str(appearance.get("hair","sweep"))
	var hair := MeshInstance3D.new()
	hair.mesh = scalp(hair_style)
	hair.material_override = material_for(hair_color)
	head.add_child(hair)
	if hair_style == "curls":
		for index in 8:
			var angle := -.95+index*.27
			piece(head,Vector3(.224*sin(angle),.143+.044*cos(angle),.172*cos(angle)),Vector3(.145,.176,.149),hair_color.lightened(.046*(index%3)))
	elif hair_style == "bun":
		piece(head,Vector3(0,.233,-.143),Vector3(.240,.224,.242),hair_color)
		piece(head,Vector3(0,.181,-.144),Vector3(.21,.051,.208),shirt.lightened(.23))
	elif hair_style == "sweep":
		var fringe := piece(head,Vector3(-.111,.156,.165),Vector3(.248,.156,.174),hair_color.lightened(.038))
		fringe.rotation.z = .29
	elif hair_style == "quiff":
		var tuft := piece(head,Vector3(-.065,.236,.122),Vector3(.33,.177,.222),hair_color)
		tuft.rotation.z = .24
	elif hair_style == "braid":
		for index in 5:
			piece(head,Vector3(.212+index*.011,.005-index*.053,-.106),Vector3(.131-index*.010,.086,.123-index*.010),hair_color.lightened(.04*(index%2)))
		piece(head,Vector3(.26,-.227,-.106),Vector3(.078,.034,.073),shirt.lightened(.27))
	elif hair_style == "bob":
		for side in [-1,1]:
			piece(head,Vector3(side*.220,-.027,-.068),Vector3(.131,.277,.243),hair_color)
	if appearance.get("accessory") == "ribbon":
		var accent := shirt.lightened(.36)
		for side in [-1,1]:
			var ribbon := piece(head,Vector3(-.164+side*.042,.206,.170),Vector3(.095,.058,.043),accent)
			ribbon.rotation.z = side*.35
		piece(head,Vector3(-.164,.206,.194),Vector3(.042,.044,.033),accent.darkened(.14))
	var blush := skin.lerp(Color("d7867d"),.18 if masculine else .39)
	var face := str(appearance.get("face","smile"))
	for side in [-1,1]:
		piece(head,Vector3(side*.263,-.018,-.008),Vector3(.113,.157,.108),skin)
		piece(head,Vector3(side*.286,-.017,.034),Vector3(.055,.082,.030),blush)
		piece(head,Vector3(side*.149,-.044,.194),Vector3(.094,.051,.034),blush)
		var eye := joint(head,Vector3(side*.092,.018,.214))
		piece(eye,Vector3.ZERO,Vector3(.095,.104,.035),Color("fff7eb"))
		piece(eye,Vector3(0,.004,.014),Vector3(.063,.083,.026),color_of("eyes","7b5443"))
		piece(eye,Vector3(0,.004,.025),Vector3(.034,.062,.013),Color("34272c"))
		piece(eye,Vector3(-.014,.027,.032),Vector3(.019,.021,.009),Color.WHITE)
		lids.append(eye)
		var brow := piece(head,Vector3(side*.095,.088,.207),Vector3(.089,.029,.031),hair_color.darkened(.18))
		brow.rotation.z = side*({"soft":-.15,"arched":-.29,"straight":0.0}.get(str(appearance.get("brows","soft")),0.0))
		if str(appearance.get("accessory")) == "earrings":
			piece(head,Vector3(side*.278,-.081,.015),Vector3(.046,.062,.045),Color("d7b070"))
	piece(head,Vector3(0,-.040,.238),Vector3(.063,.050,.057),skin.lightened(.05))
	var beard := str(appearance.get("beard","none"))
	if masculine and beard in ["stubble","full"]:
		var beard_paint := skin.lerp(hair_color,.48) if beard == "stubble" else hair_color
		var beard_size := Vector3(.307,.148,.146) if beard == "full" else Vector3(.277,.112,.118)
		piece(head,Vector3(0,-.151,.155),beard_size,beard_paint)
		if beard == "full":
			for side in [-1,1]:
				trace(head,Vector3(side*.193,-.052,.138),Vector3(side*.102,-.160,.188),.067,beard_paint)
	if masculine and beard in ["mustache","full"]:
		for side in [-1,1]:
			trace(head,Vector3(0,-.072,.229),Vector3(side*.064,-.088,.225),.029,hair_color)
	if face == "curious":
		piece(head,Vector3(0,-.095,.221),Vector3(.039,.063,.018),Color("9b5960"))
	elif face == "smile":
		for side in [-1,1]:
			trace(head,Vector3(0,-.105,.220),Vector3(side*.048,-.089,.225),.018,Color("965363"))
	else:
		piece(head,Vector3(0,-.103,.222),Vector3(.061,.017,.016),Color("9b5960"))
	var hat := str(appearance.get("hat","none"))
	if hat != "none":
		var shade := shirt.darkened(.14)
		piece(head,Vector3(0,.172,-.029),Vector3(.559,.346,.527),shade)
		if hat == "beanie":
			piece(head,Vector3(0,.307,-.022),Vector3(.118,.12,.114),shade.lightened(.23))
		else:
			piece(head,Vector3(0,.154,.187),Vector3(.459,.052,.290),shade.lightened(.15))
	var glasses := str(appearance.get("glasses","none"))
	if glasses != "none":
		var wire := Color("7b5960")
		for side in [-1,1]:
			var center := Vector3(side*.091,.025,.251)
			var height := .065 if glasses == "round" else .046
			for i in 12:
				var a := float(i)*TAU/12.0
				var b := float(i+1)*TAU/12.0
				trace(head,center+Vector3(.064*cos(a),height*sin(a),0),center+Vector3(.064*cos(b),height*sin(b),0),.017,wire)
		trace(head,Vector3(-.027,.025,.251),Vector3(.027,.025,.251),.017,wire)
	var accessory := str(appearance.get("accessory","none"))
	if accessory == "scarf":
		piece(body,Vector3(0,.433,0),Vector3(.309,.130,.259),shirt.lightened(.32))
		var fold := piece(body,Vector3(.101,.339,.10),Vector3(.091,.224,.074),shirt.lightened(.26))
		fold.rotation.z = -.29
	elif accessory == "pendant":
		for side in [-1,1]:
			trace(body,Vector3(side*.091,.428,.111),Vector3(0,.325,.148),.015,Color("c6a172"))
		piece(body,Vector3(0,.312,.154),Vector3(.047,.066,.027),Color("e5bd6f"))

func view_target_height() -> float:
	return model.position.y+lerpf(.27,.045,resting_horizontal())

func resting_horizontal() -> float:
	return clampf(-model.rotation.x/(PI*.5),0.0,1.0)

func plant_leg(index: int, forward: float, lift: float) -> void:
	var drop := maxf(.04,model.position.y-ANKLE-lift)
	var distance := clampf(Vector2(forward,drop).length(),.065,THIGH+SHIN-.001)
	var knee_angle := acos(clampf((distance*distance-THIGH*THIGH-SHIN*SHIN)/(2.0*THIGH*SHIN),-1,1))
	var thigh_angle := -atan2(forward,drop)-atan2(SHIN*sin(knee_angle),THIGH+SHIN*cos(knee_angle))
	thighs[index].rotation.x = thigh_angle
	knees[index].rotation.x = knee_angle
	feet[index].rotation.x = -thigh_angle-knee_angle

func update_pose(data: Dictionary, delta: float, motion: bool, meters := 0.0) -> void:
	if not is_instance_valid(model):
		return
	var step := 1.0-exp(-delta*9.0)
	var moving: bool = data.get("moving",false)
	walk = lerpf(walk,1.0 if moving and motion else 0.0,step)
	var state := str(data.get("state","idle"))
	if state not in ["walking","turning","approaching","room_transition","waiting","blocked","idle"]:
		pose_kind = state
		posed = lerpf(posed,1.0,step)
	else:
		posed = lerpf(posed,0.0,step)
	if state in ["sitting","sleeping"]:
		support_height = float(data.get("support",0.0))*.5
	phase += delta
	if moving and motion:
		gait_distance += meters
	var t := float(data.get("poseTime",phase))
	var stride_phase := fposmod(gait_distance/.65,1.0)
	var sway := sin(stride_phase*TAU)*walk
	var sitting: float = posed if pose_kind == "sitting" else 0.0
	var kneeling: float = posed if pose_kind in ["kneeling","petting"] else 0.0
	var sleeping: float = posed if pose_kind == "sleeping" else 0.0
	var seat_height := support_height+.033 if support_height>.03 else .18
	var hip := REST_HIP-.043*walk+.012*walk*cos(stride_phase*TAU*2.0)
	hip = lerpf(hip,seat_height,sitting)
	hip = lerpf(hip,.272,kneeling)
	hip = lerpf(hip,support_height+.146,sleeping)
	model.position.y = hip
	model.rotation.x = -PI*.5*sleeping
	body.rotation.x = .31*kneeling+.095*sitting+.045*walk
	body.rotation.z = -.045*sway if pose_kind!="dance" else sin(t*4.0)*.12*posed
	head.rotation.x = .16*kneeling+.09*sitting-.08*sleeping
	head.rotation.y = lerp_angle(head.rotation.y,face_camera_yaw,step)
	head.rotation.z = -.016*sway
	head.position.z = .022+.109*sleeping
	if motion:
		body.position.y = .004*sin(phase*2.3)*(1.0-walk)*(1.0-posed)
		head.rotation.z += .023*sin(phase*1.25)*(1.0-posed)
	var blink := .13 if sleeping>.5 else 1.0-.86*smoothstep(.0,1.0,1.0-absf(fposmod(phase,5.3)-5.15)*13.0)
	for index in 2:
		var side := -1.0 if index == 0 else 1.0
		var cycle := fposmod(stride_phase+float(index)*.5,1.0)
		var planted := cycle<.57
		var swing := clampf((cycle-.57)/.43,0.0,1.0)
		var forward := lerpf(.177,-.177,cycle/.57) if planted else lerpf(-.177,.177,smoothstep(0,1,swing))
		var reach := lerpf(forward*walk,.28,sitting)
		reach = lerpf(reach,.16 if index==0 else -.20,kneeling)
		plant_leg(index,reach,sin(swing*PI)*.105*walk)
		if sleeping>.001:
			thighs[index].rotation.x = lerpf(thighs[index].rotation.x,.11+index*.045,sleeping)
			knees[index].rotation.x = lerpf(knees[index].rotation.x,.078,sleeping)
			feet[index].rotation.x = lerpf(feet[index].rotation.x,.14,sleeping)
		arms[index].rotation = Vector3(.25*sway*side-.29*sitting,0,side*(.12-.048*kneeling))
		elbows[index].rotation = Vector3(-.14-.20*absf(sway)-.64*sitting,0,0)
		if pose_kind == "wave" and index == 1:
			arms[index].rotation.z += (1.44+(sin(t*8.0)*.16 if motion else 0.0))*posed
			elbows[index].rotation.z = .64*posed
		match pose_kind:
			"petting","kneeling":
				arms[index].rotation.x -= (.56+(.14*sin(t*5.5) if motion else 0.0))*kneeling
				elbows[index].rotation.x -= .57*kneeling
			"reach","wash","hug":
				arms[index].rotation.x -= .83*posed
				elbows[index].rotation.x -= .41*posed
				arms[index].rotation.y += side*.14*posed
			"hands":
				if index == int(data.get("hand",1)):
					arms[index].rotation.z += side*.83*posed
			"dance":
				arms[index].rotation.z += side*(.95+(.19*sin(t*4.0+index) if motion else 0.0))*posed
		lids[index].scale.y = blink
