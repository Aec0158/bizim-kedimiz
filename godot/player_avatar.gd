extends Node3D
## One modular chibi rig. Meshes are shared between players and outfits;
## animated joints are conventional pivots so WebGL needs no extra skin pass.

static var ellipsoid: SphereMesh
static var skirt_mesh: CylinderMesh
static var hair_meshes: Dictionary = {}
static var paints: Dictionary = {}
var model: Node3D
var body: Node3D
var head: Node3D
var arms: Array[Node3D] = []
var elbows: Array[Node3D] = []
var thighs: Array[Node3D] = []
var knees: Array[Node3D] = []
var lids: Array[Node3D] = []
var version := -1
var appearance: Dictionary = {}
var phase := 0.0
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
	model = joint(self,Vector3.ZERO)
	body = joint(model,Vector3(0,.465,0))
	var skin := color_of("skin","f2c5a7")
	var shirt := color_of("topColor","af6976")
	var trousers := color_of("bottom","62738a")
	var shoes := color_of("shoes","ebe0cc")
	var pajamas := str(look.get("pajamas","none")) != "none"
	if pajamas:
		shirt = color_of("pajamas","aaa0c5")
		trousers = shirt.darkened(.10)
	var masculine: bool = look.get("gender") == "male"
	piece(body,Vector3(0,.243,0),Vector3(.48 if masculine else .435,.455,.283),shirt)
	piece(body,Vector3(0,.066,0),Vector3(.39,.173,.268),shirt.darkened(.075))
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
		var arm := joint(body,Vector3(side*(.222 if masculine else .198),.37,.008))
		piece(arm,Vector3(side*.028,-.067,0),Vector3(.173,.208,.174),shirt)
		piece(arm,Vector3(side*.042,-.148,0),Vector3(.122,.115,.122),skin if short_sleeves else shirt)
		var elbow := joint(arm,Vector3(side*.037,-.163,0))
		piece(elbow,Vector3(0,-.070,.009),Vector3(.110,.161,.115),skin if short_sleeves else shirt.lightened(.07))
		piece(elbow,Vector3(0,-.144,.014),Vector3(.116,.126,.110),skin)
		piece(elbow,Vector3(-side*.044,-.13,.041),Vector3(.041,.060,.042),skin)
		if side == -1 and look.get("accessory") == "watch":
			piece(elbow,Vector3(0,-.112,.010),Vector3(.127,.054,.130),Color("535865"))
			piece(elbow,Vector3(0,-.111,.075),Vector3(.069,.065,.026),Color("e3bd74"))
		arms.append(arm)
		elbows.append(elbow)
		var hip := joint(model,Vector3(side*.108,.493,0))
		piece(hip,Vector3(0,-.103,0),Vector3(.179,.267,.187),skin if skirt else trousers)
		if bottom == "cargo" and not pajamas:
			piece(hip,Vector3(side*.067,-.115,.058),Vector3(.083,.103,.101),trousers.darkened(.17))
		var knee := joint(hip,Vector3(0,-.224,0))
		piece(knee,Vector3(0,-.066,0),Vector3(.151,.183,.149),skin if shorts or skirt else trousers.lightened(.04))
		piece(knee,Vector3(0,-.173,.063),Vector3(.171,.146,.251),shoes)
		piece(knee,Vector3(0,-.215,.066),Vector3(.174,.062,.254),Color("ede2d0"))
		thighs.append(hip)
		knees.append(knee)
	head = joint(body,Vector3(0,.685,.015))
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

func update_pose(data: Dictionary, delta: float, motion: bool) -> void:
	if not is_instance_valid(model):
		return
	var mix_amount := minf(delta*10.0,1.0)
	walk = lerpf(walk,1.0 if data.get("moving",false) and motion else 0.0,mix_amount)
	var state := str(data.get("state","idle"))
	if state not in ["walking","turning","approaching","room_transition","waiting","blocked","idle"]:
		pose_kind = state
		posed = lerpf(posed,1.0,mix_amount)
	else:
		posed = lerpf(posed,0.0,mix_amount)
	phase += delta
	var t := float(data.get("poseTime",phase))
	var gait := sin(phase*10.2)*walk*.49
	var sitting: float = posed if pose_kind in ["sitting","kneeling","petting"] else 0.0
	var sleeping: float = posed if pose_kind == "sleeping" else 0.0
	var floor_seat: float = sitting if float(data.get("y",0))<.06 else 0.0
	model.rotation.x = -PI*.5*sleeping
	model.position.y = (.013*sin(phase*20.4)*walk if motion else 0.0)+.045*sleeping
	body.position.y = .465-.20*floor_seat-.025*sitting
	body.rotation.z = sin(t*4.0)*.14*posed if pose_kind == "dance" and motion else gait*.14
	head.rotation.x = .15*sitting+.09*sleeping
	head.rotation.z = sin(t*2.1)*.14*posed if pose_kind in ["photo","wave"] and motion else .025*gait
	if motion:
		# Standing still still breathes: a slow rise of the chest and a small head sway.
		var rest := (1.0-walk)*(1.0-posed)
		body.position.y += .006*sin(phase*2.3)*rest
		head.rotation.z += .035*sin(phase*.9)*rest
	var blink := 0.12 if sleeping>.4 else clampf(absf(fmod(phase+2.7,5.8)-5.64)*12.0,.17,1.0)
	for index in 2:
		var side := -1.0 if index == 0 else 1.0
		var stride := gait*side
		thighs[index].rotation.x = stride-1.28*sitting
		knees[index].rotation.x = maxf(stride*-.92,0.0)+1.22*sitting
		thighs[index].position.y = .493-.23*floor_seat-.052*sitting
		arms[index].rotation.x = -stride*.65
		arms[index].rotation.z = side*.127
		elbows[index].rotation.x = -.16-absf(stride)*.25
		if pose_kind == "wave" and index == 1:
			arms[index].rotation.z += (1.62+(sin(t*9.0)*.21 if motion else 0.0))*posed
			elbows[index].rotation.z = .5*posed
		else:
			elbows[index].rotation.z = 0.0
		match pose_kind:
			"hug","petting","reach","wash","kneeling":
				arms[index].rotation.x -= (.94+(.09*sin(t*7.0) if motion else 0.0))*posed
				elbows[index].rotation.x -= .47*posed
			"hands":
				if index == int(data.get("hand",1)):
					arms[index].rotation.z += side*.92*posed
			"dance":
				arms[index].rotation.z += side*(1.1+(.17*sin(t*4.0+index) if motion else 0.0))*posed
		lids[index].scale.y = blink
