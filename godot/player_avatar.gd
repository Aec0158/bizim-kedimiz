extends Node3D
## One modular chibi rig. Meshes are shared between players and outfits;
## animated joints are conventional pivots so WebGL needs no extra skin pass.
## Every look field (functions/world/appearance.js) maps to a piece, a shape or a material here;
## the first option of each field draws what the first version of the rig drew.

static var ellipsoid: SphereMesh
static var cone: CylinderMesh
static var hoop: TorusMesh
static var hair_meshes: Dictionary = {}
static var paints: Dictionary = {}
static var garment_meshes: Dictionary = {}
static var flare_meshes: Dictionary = {}
static var pattern_shader: Shader
static var ombre_shader: Shader
const THIGH := .259
const SHIN := .244
const ANKLE := .053
const REST_HIP := THIGH+SHIN+ANKLE
const CREAM := Color("eee4d0")
const GOLD := Color("d7b070")
## Scalp shapes: back length (latitude from the crown), forehead cut, volume and texture.
## `drop` lets long hair fall straight past the jaw instead of curling under the head.
const HAIR := {
	"sweep":{"length":1.76},"bob":{"length":1.86},"curls":{"length":1.76},"bun":{"length":1.86},
	"buzz":{"length":1.42,"lift":.975},"quiff":{"length":1.58},"braid":{"length":1.87},
	"ponytail":{"length":1.80,"cut":.86},"long":{"length":3.05,"cut":2.05,"drop":true},
	"wavy":{"length":2.9,"cut":1.95,"drop":true,"wave":.022},"afro":{"length":1.98,"cut":1.0,"volume":1.3,"bumps":.035},
	"pigtails":{"length":1.82,"cut":.88},"bangs":{"length":2.2,"cut":1.05,"drop":true},"messy":{"length":1.74,"bumps":.05},
	"pixie":{"length":1.55},"twinbuns":{"length":1.84},"sidepart":{"length":1.6},"undercut":{"length":1.5,"lift":.975},
	"manbun":{"length":1.66},"mohawk":{"length":1.42,"lift":.97},"spiky":{"length":1.56},"curtain":{"length":1.7,"cut":.92},
}
const TOP_VOLUME := ["bun","quiff","twinbuns","manbun","mohawk","spiky","undercut"]
var frame: Node3D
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
var rig_scale := 1.0
var hatted := false
var hair_reach := Vector3(.273,.261,.254)
## Colours of the lower arms for the first-person hands (first_person_arms.gd): skin, sleeve
## (the coat over the top, or the top), whether the sleeve stops above the elbow, and the wrist.
var arm_look: Dictionary = {}

func material_for(color: Color, double_sided := false) -> StandardMaterial3D:
	var key := color.to_html()+("2" if double_sided else "")
	if not paints.has(key):
		var paint := StandardMaterial3D.new()
		paint.albedo_color = color
		paint.roughness = .86
		if double_sided:
			paint.cull_mode = BaseMaterial3D.CULL_DISABLED
		paints[key] = paint
	return paints[key]

## Stripes, dots and gingham drawn from the garment's own model-space position (no UVs needed).
func cloth(color: Color, pattern: String, double_sided := false) -> Material:
	var kind: int = {"stripes":1,"dots":2,"check":3,"quilt":4}.get(pattern,0)
	if kind == 0:
		return material_for(color,double_sided)
	var key := "%s:%d:%s" % [color.to_html(),kind,double_sided]
	if not paints.has(key):
		if pattern_shader == null:
			pattern_shader = Shader.new()
			pattern_shader.code = """shader_type spatial;
render_mode cull_%s;
uniform vec4 base : source_color;
uniform vec4 mark : source_color;
uniform int kind = 1;
varying vec3 local;
void vertex() { local = VERTEX; }
void fragment() {
	float around = atan(local.x, local.z) * .16 * 19.0;
	float up = local.y * 19.0;
	float m = 0.0;
	if (kind == 1) { m = step(.58, fract(up)); }
	else if (kind == 2) { vec2 cell = fract(vec2(around + .5 * floor(up), up)) - .5; m = 1.0 - smoothstep(.17, .23, length(cell)); }
	else if (kind == 3) { m = (step(.5, fract(up)) + step(.5, fract(around))) * .5; }
	else { m = pow(abs(cos(up * 1.4)), 6.0) * .9; }
	ALBEDO = mix(base.rgb, mark.rgb, m);
	ROUGHNESS = .86;
}""" % "back"
		var shader := pattern_shader
		if double_sided:
			shader = Shader.new()
			shader.code = pattern_shader.code.replace("cull_back","cull_disabled")
		var paint := ShaderMaterial.new()
		paint.shader = shader
		paint.set_shader_parameter("base",color)
		paint.set_shader_parameter("mark",color.lightened(.5) if kind < 3 else color.darkened(.22))
		paint.set_shader_parameter("kind",kind)
		paints[key] = paint
	return paints[key]

## Hair with dyed ends: the scalp's vertex colour runs from 0 at the crown to 1 at the tips.
func hair_material(color: Color, accent) -> Material:
	if not accent is Color:
		return material_for(color,true)
	var key := "ombre:%s:%s" % [color.to_html(),accent.to_html()]
	if not paints.has(key):
		if ombre_shader == null:
			ombre_shader = Shader.new()
			ombre_shader.code = """shader_type spatial;
render_mode cull_disabled;
uniform vec4 base : source_color;
uniform vec4 tips : source_color;
void fragment() {
	ALBEDO = mix(base.rgb, tips.rgb, smoothstep(.42, .95, COLOR.r));
	ROUGHNESS = .86;
}"""
		var paint := ShaderMaterial.new()
		paint.shader = ombre_shader
		paint.set_shader_parameter("base",color)
		paint.set_shader_parameter("tips",accent)
		paints[key] = paint
	return paints[key]

func joint(parent: Node3D, center: Vector3) -> Node3D:
	var pivot := Node3D.new()
	parent.add_child(pivot)
	pivot.position = center
	return pivot

func piece(parent: Node3D, center: Vector3, size: Vector3, color, rotation_z := 0.0) -> MeshInstance3D:
	if ellipsoid == null:
		ellipsoid = SphereMesh.new()
		ellipsoid.radial_segments = 16
		ellipsoid.rings = 10
	var mesh := MeshInstance3D.new()
	mesh.mesh = ellipsoid
	mesh.material_override = color if color is Material else material_for(color)
	mesh.scale = size
	parent.add_child(mesh)
	mesh.position = center
	mesh.rotation.z = rotation_z
	return mesh

## A small cone pointing along `direction` (cat ears, spikes, crown points).
func spike(parent: Node3D, base: Vector3, direction: Vector3, length: float, radius: float, color: Color) -> MeshInstance3D:
	if cone == null:
		cone = CylinderMesh.new()
		cone.top_radius = 0.0
		cone.bottom_radius = .5
		cone.height = 1.0
		cone.radial_segments = 10
		cone.rings = 1
	var mesh := MeshInstance3D.new()
	mesh.mesh = cone
	mesh.material_override = material_for(color)
	parent.add_child(mesh)
	mesh.quaternion = Quaternion(Vector3.UP,direction.normalized())
	mesh.scale = Vector3(radius*2.0,length,radius*2.0)
	mesh.position = base+direction.normalized()*length*.5
	return mesh

## Tapered garment sections keep the cloth silhouette continuous over a bent joint.
## A positive `gap` leaves the front open (coats worn over the top); a negative one keeps only
## the front (an apron).
func garment(parent: Node3D, key: String, rings: Array, color, offset := Vector3.ZERO, gap := 0.0) -> MeshInstance3D:
	var mesh_key := key+":"+str(gap)
	if not garment_meshes.has(mesh_key):
		var surface := SurfaceTool.new()
		surface.begin(Mesh.PRIMITIVE_TRIANGLES)
		const SIDES := 16
		for row in range(rings.size()-1):
			for side in SIDES:
				var a := float(side)*TAU/SIDES
				var b := float(side+1)*TAU/SIDES
				var from_front := absf(wrapf((a+b)*.5-PI*.5,-PI,PI))
				if gap > 0.0 and from_front < gap or gap < 0.0 and from_front > -gap:
					continue
				for entry in [[row,a],[row,b],[row+1,a],[row,b],[row+1,b],[row+1,a]]:
					var ring: Vector3 = rings[int(entry[0])]
					var angle: float = entry[1]
					surface.add_vertex(Vector3(cos(angle)*ring.x,ring.y,sin(angle)*ring.z))
		surface.generate_normals()
		garment_meshes[mesh_key] = surface.commit()
	var node := MeshInstance3D.new()
	node.mesh = garment_meshes[mesh_key]
	node.material_override = color if color is Material else material_for(color)
	parent.add_child(node)
	node.position = offset
	return node

## A skirt-like cone: top radius, bottom radius and height.
func flare(parent: Node3D, top_radius: float, bottom_radius: float, height: float, y: float, paint: Material) -> MeshInstance3D:
	var key := "%.3f:%.3f:%.3f" % [top_radius,bottom_radius,height]
	if not flare_meshes.has(key):
		var mesh := CylinderMesh.new()
		mesh.top_radius = top_radius
		mesh.bottom_radius = bottom_radius
		mesh.height = height
		mesh.radial_segments = 16
		mesh.rings = 2
		flare_meshes[key] = mesh
	var fabric := MeshInstance3D.new()
	fabric.mesh = flare_meshes[key]
	fabric.material_override = paint
	parent.add_child(fabric)
	fabric.position.y = y
	return fabric

func trace(parent: Node3D, a: Vector3, b: Vector3, width: float, color) -> MeshInstance3D:
	var line := piece(parent,(a+b)*.5,Vector3(width,a.distance_to(b)+width,width),color)
	line.quaternion = Quaternion(Vector3.UP,(b-a).normalized())
	return line

func ring_of(parent: Node3D, center: Vector3, radius: Vector2, count: int, size: float, colors: Array, from := 0.0, to := TAU) -> void:
	for index in count:
		var angle := lerpf(from,to,(float(index)+.5)/count)
		piece(parent,center+Vector3(sin(angle)*radius.x,0,cos(angle)*radius.y),Vector3.ONE*size,colors[index%colors.size()])

func style_of(style: String) -> Dictionary:
	var shape: Dictionary = HAIR.get(style,HAIR.sweep).duplicate()
	if hatted:
		shape["volume"] = minf(float(shape.get("volume",1.0)),1.0)
		shape["bumps"] = 0.0
		shape["lift"] = minf(float(shape.get("lift",1.0)),.975)
	return shape

func scalp(style: String) -> ArrayMesh:
	var key := style+(":hat" if hatted else "")
	if hair_meshes.has(key):
		return hair_meshes[key]
	var shape := style_of(style)
	var paint := SurfaceTool.new()
	paint.begin(Mesh.PRIMITIVE_TRIANGLES)
	var points := PackedVector3Array()
	var shades := PackedFloat32Array()
	const SIDES := 24
	var levels := 14 if shape.get("drop",false) else 8
	const CAP := 1.62
	var length: float = shape.get("length",1.76)
	var cut: float = shape.get("cut",.80)
	var volume: float = shape.get("volume",1.0)
	var lift: float = shape.get("lift",1.0)
	var bumps: float = shape.get("bumps",0.0)
	var wave: float = shape.get("wave",0.0)
	for level in levels+1:
		for side in SIDES:
			var angle := float(side)*TAU/SIDES
			var front := maxf(cos(angle),0.0)
			var edge := length-front*cut
			edge += .13*sin(angle+1.3)*front if style == "sweep" else 0.0
			var latitude := .015+edge*float(level)/levels
			var fall := maxf(latitude-CAP,0.0) if shape.get("drop",false) else 0.0
			var bend := minf(latitude,CAP) if fall > 0.0 else latitude
			var strand := 1.0+.029*sin(angle*8.0)+bumps*sin(angle*7.0+level*1.9)*sin(bend*3.0)
			strand += wave*sin(fall*14.0+angle*2.0)+fall*.10
			strand *= volume*lift
			var center_y := .049+(volume-1.0)*.12
			points.append(Vector3(sin(angle)*sin(bend)*.273*strand,
				center_y+cos(bend)*.261*lerpf(1.0,volume*lift,.4)-fall*.30,cos(angle)*sin(bend)*.254*strand-.011))
			shades.append(float(level)/levels)
	for level in levels:
		for side in SIDES:
			var a := level*SIDES+side
			var b := level*SIDES+(side+1)%SIDES
			for index in [a,b,a+SIDES,b,b+SIDES,a+SIDES]:
				paint.set_color(Color(shades[index],shades[index],shades[index]))
				paint.add_vertex(points[index])
	paint.generate_normals()
	var mesh := paint.commit()
	hair_meshes[key] = mesh
	return mesh

func color_of(key: String, fallback: String) -> Color:
	return Color(str(appearance.get(key+"Paint",fallback)))

func optional_color(key: String):
	return Color(str(appearance[key+"Paint"])) if appearance.has(key+"Paint") else null

func option(key: String, fallback: String) -> String:
	return str(appearance.get(key,fallback))

func dress(look: Dictionary, revision: int) -> void:
	if version == revision and appearance == look:
		return
	version = revision
	appearance = look.duplicate()
	if is_instance_valid(frame):
		frame.free()
	arms.clear()
	elbows.clear()
	thighs.clear()
	knees.clear()
	lids.clear()
	feet.clear()
	rig_scale = {"short":.93,"tall":1.06}.get(option("height","medium"),1.0)
	frame = joint(self,Vector3.ZERO)
	frame.scale = Vector3.ONE*rig_scale
	model = joint(frame,Vector3.UP*REST_HIP)
	body = joint(model,Vector3.ZERO)
	var skin := color_of("skin","f2c5a7")
	var pajama_style := option("pajamas","none")
	var pajamas := pajama_style != "none"
	var shirt := color_of("topColor","af6976")
	var pattern := option("topPattern","plain")
	var trousers: Color = optional_color("bottomColor") if optional_color("bottomColor") != null else color_of("bottom","62738a")
	var shoes := color_of("shoes","ebe0cc")
	var top := option("top","knit")
	var bottom := option("bottom","denim")
	var outer := option("outer","none")
	if pajamas:
		shirt = color_of("pajamas","aaa0c5")
		trousers = shirt.darkened(.10)
		top = "pajamas"
		bottom = "pajamas"
		outer = "none"
		pattern = {"moon":"dots","stars":"dots","hearts":"dots","leaf":"stripes"}.get(pajama_style,"plain")
	var coat := color_of("outer","a8805f")
	var masculine: bool = look.get("gender") == "male"
	var build := option("build","average")
	var wide: float = {"slim":.9,"sturdy":1.13}.get(build,1.0)
	var deep: float = {"slim":.94,"sturdy":1.09}.get(build,1.0)
	var limb: float = {"slim":.92,"sturdy":1.1}.get(build,1.0)
	var fabric := cloth(shirt,pattern)
	var torso_rings := [
		Vector3(.02,-.04,.02),Vector3(.17,-.013,.105),Vector3(.194,.061,.134),
		Vector3(.174,.157,.124),Vector3(.195,.26,.139),Vector3(.202,.337,.126),
		Vector3(.174,.385,.109),Vector3(.091,.432,.079),Vector3(.015,.446,.015)]
	var torso := garment(body,"torso",torso_rings,fabric)
	torso.scale = Vector3((1.08 if masculine else 1.0)*wide,1,deep)
	piece(body,Vector3(0,.455,.008),Vector3(.208,.16,.185),skin)
	var front := .135*deep
	if top == "hoodie":
		piece(body,Vector3(0,.40,-.115),Vector3(.314,.238,.20),shirt.darkened(.088))
		for side in [-1,1]:
			trace(body,Vector3(side*.067,.39,front-.007),Vector3(side*.080,.282,front+.012),.019,CREAM)
	elif top in ["jacket","cardigan"]:
		trace(body,Vector3(0,.405,front-.004),Vector3(0,.104,front+.003),.026,shirt.darkened(.30))
		for side in [-1,1]:
			trace(body,Vector3(side*.097,.397,front-.015),Vector3(0,.289,front+.016),.043,shirt.lightened(.20))
		if top == "cardigan":
			for index in 3:
				piece(body,Vector3(.006,.257-index*.048,front+.016),Vector3(.024,.024,.015),CREAM)
	elif top in ["shirt","polo"]:
		for side in [-1,1]:
			piece(body,Vector3(side*.046,.405,front-.02),Vector3(.10,.045,.07),shirt.lightened(.32),side*.5)
		for index in (3 if top == "shirt" else 2):
			piece(body,Vector3(0,.33-index*.06,front+.012),Vector3(.02,.02,.012),shirt.darkened(.32))
		if top == "shirt":
			piece(body,Vector3(-.075,.27,front+.004),Vector3(.065,.06,.014),shirt.darkened(.06))
	elif top == "turtleneck":
		piece(body,Vector3(0,.448,.004),Vector3(.235,.12,.215),shirt.darkened(.05))
	elif top == "blouse":
		for side in [-1,1]:
			piece(body,Vector3(side*.045,.408,front-.022),Vector3(.105,.055,.045),CREAM,side*.35)
	elif top == "vest":
		piece(body,Vector3(0,.37,front-.004),Vector3(.105,.12,.02),CREAM)
		piece(body,Vector3(0,.355,front+.004),Vector3(.03,.07,.012),Color("8a4a58"))
	elif top == "overalls":
		piece(body,Vector3(0,.02,0),Vector3(.43*wide,.26,.31*deep),trousers)
		piece(body,Vector3(0,.18,front-.002),Vector3(.25*wide,.26,.05),trousers)
		for side in [-1,1]:
			trace(body,Vector3(side*.10,.29,front-.008),Vector3(side*.12,.41,.03),.03,trousers)
			piece(body,Vector3(side*.098,.285,front+.016),Vector3(.026,.026,.012),GOLD)
	elif top == "pajamas" or top == "knit":
		piece(body,Vector3(0,.351,.133),Vector3(.12,.099,.02),shirt.lightened(.24))
		piece(body,Vector3(-.009,.353,.148),Vector3(.045,.053,.012),shirt.lightened(.42))
	if top == "dress":
		flare(body,.17*wide,.30*wide,.32,-.11,fabric)
	var shell := outer in ["coat","puffer","raincoat","denim"]
	if shell:
		var scale_up: float = 1.14 if outer == "puffer" else 1.07
		var rings: Array = []
		for ring in torso_rings.slice(1,7):
			rings.append(Vector3(ring.x*scale_up,ring.y,ring.z*scale_up))
		rings.push_front(Vector3(.175*scale_up,-.04,.11*scale_up))
		if outer in ["coat","raincoat"]:
			rings.push_front(Vector3(.20,-.30 if outer == "coat" else -.17,.15))
		rings.push_back(Vector3(.12,.425,.09))
		var paint := cloth(coat,"quilt" if outer == "puffer" else "plain",true)
		var layer := garment(body,"outer-"+outer,rings,paint,Vector3.ZERO,0.0 if outer == "puffer" else .34)
		layer.scale = Vector3((1.08 if masculine else 1.0)*wide,1,deep)
		if outer == "raincoat":
			piece(body,Vector3(0,.40,-.12),Vector3(.32,.24,.20),coat.darkened(.08))
		if outer != "puffer":
			for side in [-1,1]:
				trace(body,Vector3(side*.085,.40,front+.01),Vector3(side*.05,.25,front+.03),.04,coat.darkened(.12))
	elif outer == "apron":
		var apron := color_of("outer","e9dcc6")
		var panel := garment(body,"apron",[Vector3(.19,-.25,.146),Vector3(.18,-.04,.142),Vector3(.2,.061,.148),
			Vector3(.18,.157,.136),Vector3(.17,.26,.15),Vector3(.12,.345,.134)],material_for(apron,true),Vector3.ZERO,-.95)
		panel.scale = Vector3((1.08 if masculine else 1.0)*wide,1,deep)
		piece(body,Vector3(0,.0,front+.03),Vector3(.15,.09,.014),apron.darkened(.08))
		for side in [-1,1]:
			trace(body,Vector3(side*.10,.33,front+.008),Vector3(side*.07,.44,.02),.016,apron)
	var short_sleeves := top in ["tee","polo","dress","blouse","overalls"] and not shell
	var sleeve_paint: Material = cloth(coat,"plain") if shell else (material_for(CREAM) if top == "vest" else fabric)
	var sleeve_plain: Color = coat if shell else (CREAM if top == "vest" else shirt)
	var shorts := bottom in ["shorts","bermuda"]
	var skirt := bottom in ["skirt","longskirt"]
	var bare_legs := skirt or (top == "dress" and bottom != "leggings")
	if skirt and top != "dress":
		if bottom == "longskirt":
			flare(body,.178*wide,.25*wide,.42,-.16,material_for(trousers))
		else:
			flare(body,.18*wide,.265*wide,.25,-.085,material_for(trousers))
	arm_look = {"skin":skin,"sleeve":sleeve_plain,"short":short_sleeves,"wrist":option("wrist","none"),"limb":limb,
		"puffer":outer == "puffer","version":revision,"key":hash([skin,sleeve_plain,short_sleeves,option("wrist","none"),limb,outer,rig_scale])}
	var arm_x := (.19 if masculine else .177)*(1.0+(wide-1.0)*.8)
	for side in [-1,1]:
		var arm := joint(body,Vector3(side*arm_x,.336,.008))
		var upper := garment(arm,"sleeve",[
			Vector3(.039,-.181,.040),Vector3(.053,-.164,.055),Vector3(.061,-.105,.063),
			Vector3(.069,-.038,.074),Vector3(.059,.006,.067),Vector3(.017,.047,.023)],sleeve_paint)
		upper.rotation.z = side*.085
		upper.scale = Vector3(limb,1,limb)*(1.12 if outer == "puffer" else 1.0)
		if top == "blouse" and not shell:
			piece(arm,Vector3(0,-.04,0),Vector3(.16,.15,.16),shirt)
		var elbow := joint(arm,Vector3(0,-.169,0))
		piece(elbow,Vector3.ZERO,Vector3(.099,.105,.103)*limb,skin if short_sleeves else sleeve_plain)
		var forearm := garment(elbow,"forearm",[
			Vector3(.034,-.146,.038),Vector3(.047,-.125,.045),Vector3(.050,-.054,.050),
			Vector3(.049,-.012,.052),Vector3(.021,.028,.022)],material_for(skin) if short_sleeves else sleeve_paint)
		forearm.scale = Vector3(limb,1,limb)
		piece(elbow,Vector3(0,-.151,.014),Vector3(.088,.108,.091),skin)
		piece(elbow,Vector3(-side*.044,-.13,.041),Vector3(.041,.060,.042),skin)
		var wrist := option("wrist","none")
		if side == -1 and wrist == "watch":
			piece(elbow,Vector3(0,-.112,.010),Vector3(.127,.054,.130),Color("535865"))
			piece(elbow,Vector3(0,-.111,.075),Vector3(.069,.065,.026),Color("e3bd74"))
		elif side == 1 and wrist == "bracelet":
			piece(elbow,Vector3(0,-.112,.010),Vector3(.122,.036,.125),GOLD)
		elif side == 1 and wrist == "beads":
			ring_of(elbow,Vector3(0,-.112,.010),Vector2(.054,.056),7,.03,[Color("e8a9b5"),Color("a6d4bf"),Color("f1dc94"),Color("94c2ec")])
		arms.append(arm)
		elbows.append(elbow)
		var hip := joint(model,Vector3(side*.099*(1.0+(wide-1.0)*.7),0,0))
		var leg_color := skin if bare_legs else trousers
		var thigh := garment(hip,"thigh",[
			Vector3(.046,-.289,.05),Vector3(.069,-.241,.069),Vector3(.078,-.123,.083),
			Vector3(.085,-.054,.088),Vector3(.078,.004,.083),Vector3(.012,.049,.012)],leg_color)
		thigh.scale = Vector3(limb,1,limb)*(.95 if bottom == "leggings" else 1.0)
		if bottom == "cargo":
			piece(hip,Vector3(side*.061,-.126,.027),Vector3(.056,.089,.097),trousers.darkened(.14))
		var knee := joint(hip,Vector3(0,-THIGH,0))
		var calf_color := skin if shorts or bare_legs else trousers
		var calf := garment(knee,"calf_wide" if bottom == "wide" else "calf",[
			Vector3(.035,-.253,.037),Vector3(.049 if bottom != "wide" else .078,-.218,.050 if bottom != "wide" else .08),
			Vector3(.064 if bottom != "wide" else .074,-.100,.066 if bottom != "wide" else .076),
			Vector3(.066,-.028,.068),Vector3(.052,.018,.055),Vector3(.017,.047,.020)],calf_color)
		calf.scale = Vector3(limb,1,limb)*(.95 if bottom == "leggings" else 1.0)
		if bottom == "bermuda":
			piece(knee,Vector3(0,-.02,0),Vector3(.15,.13,.15)*limb,trousers)
		elif bottom == "joggers":
			piece(knee,Vector3(0,-.225,0),Vector3(.115,.05,.118)*limb,trousers.darkened(.14))
		var foot := joint(knee,Vector3(0,-SHIN,0))
		make_shoe(foot,shoes,skin)
		thighs.append(hip)
		knees.append(knee)
		feet.append(foot)
	if pajama_style == "catsuit":
		piece(body,Vector3(0,.40,-.115),Vector3(.314,.238,.20),shirt.darkened(.06))
		piece(body,Vector3(0,.18,front+.004),Vector3(.20,.24,.03),shirt.lightened(.28))
		var tail := [Vector3(0,-.02,-.14),Vector3(0,-.05,-.19),Vector3(0,-.06,-.245),Vector3(.01,-.045,-.295),Vector3(.025,-.01,-.335),Vector3(.04,.04,-.36)]
		for index in tail.size():
			piece(model,tail[index],Vector3.ONE*(.09-index*.007),shirt.darkened(.03*index))
	make_extras(shirt)
	head = joint(body,Vector3(0,.630,.022))
	head.scale = Vector3.ONE*.91*({"oval":Vector3(.95,1.05,.98),"wide":Vector3(1.07,.95,1.02)}.get(option("head","round"),Vector3.ONE) as Vector3)
	make_face(skin,shirt)

func make_shoe(foot: Node3D, shoes: Color, skin: Color) -> void:
	var style := option("shoeStyle","sneakers")
	match style:
		"boots":
			piece(foot,Vector3(0,-.012,.050),Vector3(.155,.078,.226),shoes)
			piece(foot,Vector3(0,.055,.0),Vector3(.145,.16,.15),shoes)
			piece(foot,Vector3(0,-.037,.056),Vector3(.157,.032,.23),shoes.darkened(.4))
		"slippers":
			piece(foot,Vector3(0,-.008,.052),Vector3(.172,.09,.24),shoes)
			piece(foot,Vector3(0,.03,.125),Vector3(.065,.06,.06),shoes.lightened(.4))
		"sandals":
			piece(foot,Vector3(0,-.04,.052),Vector3(.155,.026,.232),shoes.darkened(.2))
			piece(foot,Vector3(0,-.014,.05),Vector3(.12,.06,.205),skin)
			for z in [.0,.10]:
				piece(foot,Vector3(0,-.006,z),Vector3(.13,.035,.045),shoes)
		"loafers":
			piece(foot,Vector3(0,-.012,.050),Vector3(.148,.072,.224),shoes)
			piece(foot,Vector3(0,-.038,.056),Vector3(.15,.026,.226),shoes.darkened(.35))
			piece(foot,Vector3(0,.018,.11),Vector3(.06,.02,.03),shoes.darkened(.25))
		"flats":
			piece(foot,Vector3(0,-.02,.050),Vector3(.13,.058,.212),shoes)
			piece(foot,Vector3(0,.008,.12),Vector3(.05,.025,.02),shoes.darkened(.22))
		_:
			piece(foot,Vector3(0,-.012,.050),Vector3(.151,.076,.224),shoes)
			piece(foot,Vector3(0,-.037,.056),Vector3(.153,.032,.228),Color("ede2d0"))

## Neck, back and bag slots (the wrist slot is dressed with the arms).
func make_extras(shirt: Color) -> void:
	var front := .135*float({"slim":.94,"sturdy":1.09}.get(option("build","average"),1.0))
	match option("neck","none"):
		"scarf":
			piece(body,Vector3(0,.433,0),Vector3(.309,.130,.259),shirt.lightened(.32))
			piece(body,Vector3(.101,.339,.10),Vector3(.091,.224,.074),shirt.lightened(.26),-.29)
		"pendant":
			for side in [-1,1]:
				trace(body,Vector3(side*.091,.428,.111),Vector3(0,.325,front+.013),.015,Color("c6a172"))
			piece(body,Vector3(0,.312,front+.019),Vector3(.047,.066,.027),Color("e5bd6f"))
		"pearls":
			for index in 9:
				var a := lerpf(-1.15,1.15,index/8.0)
				piece(body,Vector3(sin(a)*.105,.405-cos(a)*.03+absf(a)*.025,cos(a)*.105+.01),Vector3.ONE*.03,Color("fbf6ec"))
		"bandana":
			piece(body,Vector3(0,.325,front+.006),Vector3(.12,.12,.03),Color("c96f6f"),PI*.25)
			piece(body,Vector3(0,.395,.006),Vector3(.235,.05,.198),Color("c96f6f"))
			for spot in [Vector3(-.025,.34,front+.022),Vector3(.022,.322,front+.022)]:
				piece(body,spot,Vector3(.016,.016,.006),Color.WHITE)
		"bowtie":
			for side in [-1,1]:
				piece(body,Vector3(side*.036,.41,front-.012),Vector3(.065,.048,.035),Color("a8495d"),side*.4)
			piece(body,Vector3(0,.41,front-.004),Vector3(.026,.03,.03),Color("8a3a4c"))
	var bag := option("back","none")
	if bag in ["backpack","catpack"]:
		var tone := Color("e9a56f") if bag == "catpack" else Color("7f8f86")
		piece(body,Vector3(0,.23,-.20),Vector3(.30,.33,.17),tone)
		piece(body,Vector3(0,.31,-.15),Vector3(.24,.13,.11),tone.darkened(.1))
		for side in [-1,1]:
			trace(body,Vector3(side*.09,.40,-.08),Vector3(side*.10,.38,front-.03),.032,tone.darkened(.15))
			trace(body,Vector3(side*.10,.38,front-.03),Vector3(side*.11,.15,front-.005),.032,tone.darkened(.15))
		if bag == "catpack":
			for side in [-1,1]:
				spike(body,Vector3(side*.09,.37,-.21),Vector3(side*.35,1,0),.09,.04,tone)
				piece(body,Vector3(side*.05,.25,-.288),Vector3(.03,.04,.012),Color("34272c"))
			piece(body,Vector3(0,.22,-.29),Vector3(.03,.022,.012),Color("d98f86"))
	elif bag == "tote":
		trace(body,Vector3(-.13,.40,.02),Vector3(.15,.12,front+.02),.026,Color("cdb894"))
		trace(body,Vector3(-.13,.40,.02),Vector3(.20,.12,-.06),.026,Color("cdb894"))
		piece(body,Vector3(.235,.02,-.01),Vector3(.07,.22,.22),Color("e3d3b2"))

func make_face(skin: Color, shirt: Color) -> void:
	var masculine: bool = appearance.get("gender") == "male"
	piece(head,Vector3.ZERO,Vector3(.540 if masculine else .524,.490,.468),skin)
	match option("faceShape","soft"):
		"heart":
			piece(head,Vector3(0,-.155,.075),Vector3(.22,.20,.22),skin)
		"square":
			piece(head,Vector3(0,-.12,.035),Vector3(.47,.27,.40),skin)
		"chubby":
			for side in [-1,1]:
				piece(head,Vector3(side*.14,-.085,.11),Vector3(.26,.22,.24),skin)
	var hat := option("hat","none")
	hatted = hat != "none" and hat != "crown"
	var hair_color := color_of("hairColor","5b3d37")
	var accent = optional_color("hairAccent")
	var hair_style := option("hair","sweep")
	if hair_style == "afro" and accent is Color:
		accent = hair_color.lerp(accent,.42)
	var tip := func(t: float) -> Color: return hair_color.lerp(accent,t) if accent is Color else hair_color
	var shape := style_of(hair_style)
	var volume: float = shape.get("volume",1.0)
	hair_reach = Vector3(.273,.261,.254)*volume*float(shape.get("lift",1.0))
	if hair_style == "bald":
		hair_reach = Vector3(.262,.245,.234)
	else:
		var hair := MeshInstance3D.new()
		hair.mesh = scalp(hair_style)
		hair.material_override = hair_material(hair_color,accent)
		head.add_child(hair)
	match hair_style:
		"curls":
			for index in 8:
				var angle := -.95+index*.27
				piece(head,Vector3(.224*sin(angle),.143+.044*cos(angle),.172*cos(angle)),Vector3(.145,.176,.149),hair_color.lightened(.046*(index%3)))
		"bun":
			if not hatted:
				piece(head,Vector3(0,.233,-.143),Vector3(.240,.224,.242),hair_color)
				piece(head,Vector3(0,.181,-.144),Vector3(.21,.051,.208),shirt.lightened(.23))
		"sweep":
			if not hatted:
				piece(head,Vector3(-.111,.156,.165),Vector3(.248,.156,.174),hair_color.lightened(.038),.29)
		"quiff":
			if not hatted:
				piece(head,Vector3(-.065,.236,.122),Vector3(.33,.177,.222),hair_color,.24)
		"braid":
			for index in 5:
				piece(head,Vector3(.212+index*.011,.005-index*.053,-.106),Vector3(.131-index*.010,.086,.123-index*.010),tip.call(index/4.0).lightened(.04*(index%2)))
			piece(head,Vector3(.26,-.227,-.106),Vector3(.078,.034,.073),shirt.lightened(.27))
		"bob":
			for side in [-1,1]:
				piece(head,Vector3(side*.220,-.027,-.068),Vector3(.131,.277,.243),tip.call(.6))
		"ponytail":
			piece(head,Vector3(0,.12,-.255),Vector3(.09,.08,.07),shirt.lightened(.25))
			var tail := [Vector3(0,.10,-.30),Vector3(0,.02,-.33),Vector3(0,-.08,-.34),Vector3(0,-.18,-.33),Vector3(0,-.27,-.30)]
			for index in tail.size():
				piece(head,tail[index],Vector3(.15,.16,.14)*(1.0-index*.1),tip.call(index/4.0))
		"pigtails":
			for side in [-1,1]:
				piece(head,Vector3(side*.255,.03,-.07),Vector3(.07,.07,.07),shirt.lightened(.25))
				for index in 3:
					piece(head,Vector3(side*(.285+index*.014),-.06-index*.095,-.07+index*.01),Vector3(.13,.2,.13)*(1.0-index*.14),tip.call(index/2.0))
		"afro":
			if hatted:
				for side in [-1,1]:
					piece(head,Vector3(side*.245,-.01,-.05),Vector3(.20,.26,.24),hair_color)
		"bangs":
			if not hatted:
				piece(head,Vector3(0,.177,.165),Vector3(.44,.12,.17),hair_color)
		"messy":
			if not hatted:
				for index in 5:
					var a := -.6+index*.3
					piece(head,Vector3(sin(a)*.17,.26-absf(a)*.05,.06+cos(a)*.06),Vector3(.12,.16,.1),hair_color.lightened(.03*(index%2)),a*.8+(.4 if index%2 else -.3))
		"pixie":
			if not hatted:
				piece(head,Vector3(-.09,.16,.17),Vector3(.25,.12,.15),hair_color.lightened(.04),.32)
		"twinbuns":
			if not hatted:
				for side in [-1,1]:
					piece(head,Vector3(side*.165,.25,-.04),Vector3(.18,.17,.18),hair_color)
					piece(head,Vector3(side*.16,.2,-.04),Vector3(.15,.04,.15),shirt.lightened(.25))
		"sidepart":
			if not hatted:
				piece(head,Vector3(.065,.185,.155),Vector3(.30,.14,.19),hair_color.lightened(.03),-.22)
		"undercut":
			if not hatted:
				piece(head,Vector3(0,.215,.035),Vector3(.43,.20,.44),hair_color)
				piece(head,Vector3(.05,.25,.12),Vector3(.28,.12,.2),hair_color.lightened(.04),-.18)
		"manbun":
			if not hatted:
				piece(head,Vector3(0,.25,-.185),Vector3(.135,.125,.135),hair_color)
				piece(head,Vector3(0,.215,-.17),Vector3(.11,.035,.11),hair_color.darkened(.3))
		"mohawk":
			if not hatted:
				for index in 5:
					var a := -.55+index*.34
					piece(head,Vector3(0,.07+cos(a)*.25,sin(a)*.24),Vector3(.075,.15,.11),tip.call(.15*index),-0.0).rotation.x = -a
		"spiky":
			if not hatted:
				for index in 7:
					var a := -1.0+index*.333
					var direction := Vector3(sin(a)*.8,1.0,.35-absf(a)*.2)
					spike(head,Vector3(sin(a)*.15,.22,.03-absf(a)*.04),direction,.13,.055,hair_color.lightened(.03*(index%2)))
		"curtain":
			if not hatted:
				for side in [-1,1]:
					piece(head,Vector3(side*.095,.165,.17),Vector3(.21,.14,.15),hair_color,side*-.38)
	make_eyes(skin,hair_color,masculine)
	var beard := option("beard","none")
	var beard_paint: Color = optional_color("beardColor") if optional_color("beardColor") != null else hair_color
	if masculine and beard == "stubble":
		piece(head,Vector3(0,-.151,.155),Vector3(.277,.112,.118),skin.lerp(beard_paint,.48))
	if masculine and beard in ["full","short"]:
		var size := Vector3(.306,.112,.138) if beard == "full" else Vector3(.273,.084,.112)
		piece(head,Vector3(0,-.192,.149),size,beard_paint)
		if beard == "full":
			for side in [-1,1]:
				trace(head,Vector3(side*.193,-.052,.138),Vector3(side*.111,-.173,.185),.061,beard_paint)
	if masculine and beard == "goatee":
		piece(head,Vector3(0,-.192,.182),Vector3(.108,.086,.065),beard_paint)
	if masculine and beard in ["mustache","full","goatee","short","handlebar"]:
		for side in [-1,1]:
			trace(head,Vector3(0,-.068,.229),Vector3(side*.064,-.082,.225),.024,beard_paint)
			if beard == "handlebar":
				trace(head,Vector3(side*.064,-.088,.225),Vector3(side*.092,-.058,.214),.022,beard_paint)
	make_mouth(skin)
	make_head_wear(hat,shirt,hair_color)
	make_glasses()
	match option("ears","none"):
		"studs":
			for side in [-1,1]:
				piece(head,Vector3(side*.278,-.081,.015),Vector3(.046,.062,.045),GOLD)
		"pearls":
			for side in [-1,1]:
				piece(head,Vector3(side*.28,-.09,.015),Vector3.ONE*.05,Color("fbf6ec"))
		"stars":
			for side in [-1,1]:
				for turn in [0.0,PI*.4,PI*.8]:
					piece(head,Vector3(side*.282,-.095,.015),Vector3(.016,.06,.012),Color("f0c95e"),turn).rotation.y = side*PI*.5
		"hoops":
			if hoop == null:
				hoop = TorusMesh.new()
				hoop.inner_radius = .026
				hoop.outer_radius = .036
				hoop.rings = 12
				hoop.ring_segments = 6
			for side in [-1,1]:
				var ring := MeshInstance3D.new()
				ring.mesh = hoop
				ring.material_override = material_for(GOLD)
				head.add_child(ring)
				ring.position = Vector3(side*.282,-.115,.015)
				ring.rotation.z = PI*.5

func make_eyes(skin: Color, hair_color: Color, masculine: bool) -> void:
	var blush := skin.lerp(Color("d7867d"),.18 if masculine else .39)
	var cheeks := option("cheeks","soft")
	var rosy := cheeks == "rosy" or option("face","smile") == "shy"
	if rosy:
		blush = skin.lerp(Color("df7f80"),.62)
	var shape := option("eyeShape","round")
	var size: float = {"small":.86,"large":1.16}.get(option("eyeSize","medium"),1.0)
	var makeup := option("makeup","none")
	var brows := option("brows","soft")
	var freckles: int = {"light":3,"many":6}.get(option("freckles","none"),0)
	for side in [-1,1]:
		piece(head,Vector3(side*.263,-.018,-.008),Vector3(.113,.157,.108),skin)
		if cheeks != "none":
			piece(head,Vector3(side*.286,-.017,.034),Vector3(.055,.082,.030),blush)
			piece(head,Vector3(side*.149,-.044,.194),Vector3(.094,.051,.034)*(1.25 if rosy else 1.0),blush)
		for index in freckles:
			var spot := Vector2([-.03,.0,.03,-.015,.015,.04][index],[.0,.012,.0,-.022,-.02,-.012][index])
			piece(head,Vector3(side*(.15+spot.x),-.02+spot.y,.198-absf(spot.x)*.2),Vector3(.016,.016,.01),skin.darkened(.28))
		if makeup in ["shadow","glitter"]:
			piece(head,Vector3(side*.092,.05,.198),Vector3(.12,.07,.03),skin.lerp(Color("b9a6dc") if makeup == "glitter" else Color("e5a0a6"),.55))
		var root := joint(head,Vector3(side*.092,.018,.214))
		root.scale = Vector3(size,size,1)
		if shape == "almond":
			root.rotation.z = side*-.14
		var eye := joint(root,Vector3.ZERO)
		var white := Vector3(.105,.084,.035) if shape == "almond" else Vector3(.095,.104,.035)
		piece(eye,Vector3.ZERO,white,Color("fff7eb"))
		piece(eye,Vector3(0,.004,.014),Vector3(.063,.072 if shape == "almond" else .083,.026),color_of("eyes","7b5443"))
		piece(eye,Vector3(0,.004,.025),Vector3(.034,.05 if shape == "almond" else .062,.013),Color("34272c"))
		piece(eye,Vector3(-.014,.027,.032),Vector3.ONE*(.027 if shape == "sparkle" else .02)*Vector3(1,1.1,.45),Color.WHITE)
		if shape == "sparkle":
			piece(eye,Vector3(.016,-.02,.031),Vector3(.012,.012,.006),Color.WHITE)
			for turn in [0.0,PI*.5]:
				piece(eye,Vector3(side*.062,.05,.02),Vector3(.008,.04,.006),Color("fff6c8"),turn)
		elif shape == "sleepy":
			piece(eye,Vector3(0,.036,.012),Vector3(.112,.07,.036),skin)
			trace(eye,Vector3(-.048,.012,.03),Vector3(.048,.012,.03),.011,Color("4a3438"))
		if makeup == "liner":
			trace(eye,Vector3(-side*.04,.042,.022),Vector3(side*.045,.032,.024),.012,Color("2d2328"))
			trace(eye,Vector3(side*.045,.032,.024),Vector3(side*.066,.05,.018),.01,Color("2d2328"))
		elif makeup == "lashes":
			for index in 3:
				trace(eye,Vector3(side*(.022+index*.012),.042-index*.008,.022),Vector3(side*(.035+index*.014),.058-index*.006,.02),.008,Color("2d2328"))
		elif makeup == "glitter":
			piece(head,Vector3(side*.07,.07,.212),Vector3.ONE*.012,Color.WHITE)
		lids.append(eye)
		var brow_size: Vector3 = {"thick":Vector3(.095,.042,.034),"thin":Vector3(.085,.018,.028)}.get(brows,Vector3(.089,.029,.031))
		var brow := piece(head,Vector3(side*.095,.088+(.022 if brows == "raised" else 0.0),.207),brow_size,hair_color.darkened(.18))
		brow.rotation.z = side*({"soft":-.15,"arched":-.29,"straight":0.0,"thick":-.12,"thin":-.2,"raised":-.33}.get(brows,0.0))
	match option("mole","none"):
		"cheek":
			piece(head,Vector3(.17,-.085,.18),Vector3.ONE*.016,Color("5a3b35"))
		"lip":
			piece(head,Vector3(.055,-.088,.222),Vector3.ONE*.015,Color("5a3b35"))
		"eye":
			piece(head,Vector3(.135,-.035,.198),Vector3.ONE*.015,Color("5a3b35"))
	match option("nose","button"):
		"tiny":
			piece(head,Vector3(0,-.042,.236),Vector3(.04,.032,.04),skin.darkened(.04))
		"pointy":
			var tip := piece(head,Vector3(0,-.036,.238),Vector3(.046,.072,.075),skin.lightened(.03))
			tip.rotation.x = -.35
		"snub":
			piece(head,Vector3(0,-.04,.235),Vector3(.075,.047,.052),skin.lightened(.05))
			for side in [-1,1]:
				piece(head,Vector3(side*.014,-.05,.257),Vector3(.01,.008,.006),skin.darkened(.32))
		_:
			piece(head,Vector3(0,-.040,.238),Vector3(.063,.050,.057),skin.lightened(.05))

func make_mouth(_skin: Color) -> void:
	var lips = optional_color("lips")
	var mouth: Color = lips if lips is Color else Color("965363")
	var width := .023 if lips is Color else .018
	match option("face","smile"):
		"curious":
			piece(head,Vector3(0,-.095,.221),Vector3(.039,.063,.018),lips if lips is Color else Color("9b5960"))
		"smile":
			for side in [-1,1]:
				trace(head,Vector3(0,-.105,.220),Vector3(side*.048,-.089,.225),width,mouth)
		"grin":
			piece(head,Vector3(0,-.101,.217),Vector3(.10,.062,.026),mouth.darkened(.2))
			piece(head,Vector3(0,-.084,.224),Vector3(.076,.018,.012),Color.WHITE)
			piece(head,Vector3(0,-.116,.223),Vector3(.05,.022,.012),Color("e58a95"))
		"cat":
			for side in [-1,1]:
				trace(head,Vector3(0,-.092,.222),Vector3(side*.025,-.106,.222),width*.9,mouth)
				trace(head,Vector3(side*.025,-.106,.222),Vector3(side*.05,-.088,.218),width*.9,mouth)
		"tongue":
			for side in [-1,1]:
				trace(head,Vector3(0,-.105,.220),Vector3(side*.048,-.089,.225),width,mouth)
			piece(head,Vector3(.008,-.122,.222),Vector3(.036,.046,.016),Color("e58a95"))
		"shy":
			for side in [-1,1]:
				trace(head,Vector3(0,-.104,.221),Vector3(side*.03,-.096,.223),width*.85,mouth)
		"calm", _:
			piece(head,Vector3(0,-.103,.222),Vector3(.061,.017,.016),lips if lips is Color else Color("9b5960"))

func make_head_wear(hat: String, shirt: Color, hair_color: Color) -> void:
	var picked = optional_color("hatColor")
	var shade: Color = picked if picked is Color else shirt.darkened(.14)
	var top_y := .049+hair_reach.y
	match hat:
		"beanie","kitty":
			piece(head,Vector3(0,.172,-.029),Vector3(.559,.346,.527),shade)
			if hat == "beanie":
				piece(head,Vector3(0,.307,-.022),Vector3(.118,.12,.114),shade.lightened(.23))
			else:
				for side in [-1,1]:
					spike(head,Vector3(side*.17,.27,-.03),Vector3(side*.55,1,-.05),.15,.075,shade)
					spike(head,Vector3(side*.172,.275,.006),Vector3(side*.55,1,-.05),.1,.042,Color("f1b9c3"))
			piece(head,Vector3(0,.115,-.024),Vector3(.575,.09,.545),shade.lightened(.1))
		"cap":
			piece(head,Vector3(0,.172,-.029),Vector3(.559,.346,.527),shade)
			piece(head,Vector3(0,.154,.187),Vector3(.459,.052,.290),shade.lightened(.15))
		"beret":
			piece(head,Vector3(-.03,.255,-.02),Vector3(.62,.17,.58),shade,.16)
			piece(head,Vector3(0,.19,-.02),Vector3(.55,.08,.52),shade.darkened(.1))
			piece(head,Vector3(-.045,.345,-.02),Vector3(.03,.05,.03),shade.darkened(.15))
		"bucket":
			piece(head,Vector3(0,.20,-.025),Vector3(.53,.33,.51),shade)
			flare(head,.27,.36,.065,.125,material_for(shade.lightened(.1),true))
		"sunhat":
			var straw: Color = picked if picked is Color else Color("e2c48c")
			piece(head,Vector3(0,.19,-.02),Vector3(.50,.30,.48),straw)
			flare(head,.42,.46,.02,.155,material_for(straw.darkened(.04),true))
			flare(head,.252,.258,.05,.19,material_for(Color("d98f86") if not picked is Color else shirt.lightened(.2)))
		"crown":
			var gold := Color("e3bd6a")
			flare(head,.10,.10,.07,top_y-.005,material_for(gold,true))
			for index in 5:
				var a := float(index)*TAU/5
				spike(head,Vector3(sin(a)*.1,top_y+.025,cos(a)*.1),Vector3(sin(a)*.2,1,cos(a)*.2),.07,.026,gold)
			piece(head,Vector3(0,top_y+.01,.1),Vector3.ONE*.03,Color("d98f86"))
	if hatted:
		return
	var reach := hair_reach+Vector3(.012,.012,.012)
	var arc := func(color: Color, width: float, depth: float) -> void:
		for index in 8:
			var a := lerpf(-1.42,1.42,index/8.0)
			var b := lerpf(-1.42,1.42,(index+1)/8.0)
			trace(head,Vector3(sin(a)*reach.x,.049+cos(a)*reach.y,depth),Vector3(sin(b)*reach.x,.049+cos(b)*reach.y,depth),width,color)
	match option("headband","none"):
		"ribbon":
			var accent := shirt.lightened(.36)
			for side in [-1,1]:
				piece(head,Vector3(-.164+side*.042,.206,.170),Vector3(.095,.058,.043),accent,side*.35)
			piece(head,Vector3(-.164,.206,.194),Vector3(.042,.044,.033),accent.darkened(.14))
		"catears":
			arc.call(Color("4f4450"),.026,.03)
			for side in [-1,1]:
				var base := Vector3(side*sin(.62)*reach.x,.049+cos(.62)*reach.y,.03)
				spike(head,base-Vector3(side*.01,.02,0),Vector3(side*.45,1,.05),.15,.075,Color("4f4450"))
				spike(head,base+Vector3(0,-.005,.03),Vector3(side*.45,1,.05),.1,.042,Color("f1b9c3"))
		"flowers":
			var petals := [Color("f4b5c4"),Color("fff1b0"),Color("c7e3f2")]
			for index in 9:
				var a := lerpf(-1.3,1.3,index/8.0)
				var spot := Vector3(sin(a)*reach.x*.96,.049+cos(a)*.62*reach.y+.03,.06+cos(a)*.11)
				piece(head,spot,Vector3.ONE*.075,petals[index%3])
				piece(head,spot+Vector3(0,0,.03),Vector3.ONE*.03,Color("e7b150"))
		"headphones":
			arc.call(Color("5f6070"),.04,-.01)
			for side in [-1,1]:
				piece(head,Vector3(side*.29,-.01,-.01),Vector3(.08,.17,.15),Color("e58f8f"))
				piece(head,Vector3(side*.31,-.01,-.01),Vector3(.04,.12,.11),Color("5f6070"))
		"clip":
			for turn in [0.0,PI*.4,PI*.8]:
				piece(head,Vector3(-.16,.17,.205),Vector3(.022,.08,.02),Color("f0c95e"),turn)
	if option("pajamas","none") == "catsuit":
		for side in [-1,1]:
			spike(head,Vector3(side*sin(.7)*reach.x,.049+cos(.7)*reach.y,-.02),Vector3(side*.5,1,-.05),.15,.075,color_of("pajamas","e9b67e").darkened(.06))

func make_glasses() -> void:
	var glasses := option("glasses","none")
	if glasses == "none":
		return
	var wire := Color("c45d78") if glasses == "heart" else Color("7b5960")
	for side in [-1,1]:
		var center := Vector3(side*.091,.025,.251)
		match glasses:
			"square","sun":
				var w := .064
				var h := .05
				if glasses == "sun":
					piece(head,center+Vector3(0,0,-.004),Vector3(.13,.1,.012),Color("3a3440"))
					piece(head,center+Vector3(-.02,.022,.004),Vector3(.03,.012,.004),Color("ffffff"))
				for edge in [[Vector3(-w,h,0),Vector3(w,h,0)],[Vector3(w,h,0),Vector3(w,-h,0)],[Vector3(w,-h,0),Vector3(-w,-h,0)],[Vector3(-w,-h,0),Vector3(-w,h,0)]]:
					trace(head,center+edge[0],center+edge[1],.017,wire)
			"heart":
				for dx in [-.026,.026]:
					piece(head,center+Vector3(dx,.014,0),Vector3(.065,.06,.012),Color("f2a7b7"))
				piece(head,center+Vector3(0,-.022,0),Vector3(.07,.07,.012),Color("f2a7b7"),PI*.25)
			_:
				var height := .065 if glasses == "round" else .046
				for i in 12:
					var a := float(i)*TAU/12.0
					var b := float(i+1)*TAU/12.0
					trace(head,center+Vector3(.064*cos(a),height*sin(a),0),center+Vector3(.064*cos(b),height*sin(b),0),.017,wire)
				if glasses == "cateye":
					trace(head,center+Vector3(side*.05,.035,0),Vector3(side*.165,.078,.236),.019,wire)
		trace(head,center+Vector3(side*.066,.01,-.01),Vector3(side*.255,.035,.06),.013,wire)
	trace(head,Vector3(-.027,.025,.251),Vector3(.027,.025,.251),.017,wire)

func view_target_height() -> float:
	return (model.position.y+lerpf(.27,.045,resting_horizontal()))*rig_scale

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
	# Walking and selected dances are player actions. The motion preference controls idle flourishes.
	walk = lerpf(walk,1.0 if moving else 0.0,step)
	var state := str(data.get("state","idle"))
	if state not in ["walking","turning","approaching","room_transition","waiting","blocked","idle"]:
		pose_kind = state
		posed = lerpf(posed,1.0,step)
	else:
		posed = lerpf(posed,0.0,step)
	if state in ["sitting","sleeping"]:
		support_height = float(data.get("support",0.0))*.5/rig_scale
	phase += delta
	if moving:
		gait_distance += meters/rig_scale
	var t := float(data.get("poseTime",phase))
	var stride_phase := fposmod(gait_distance/.54,1.0)
	var sway := sin(stride_phase*TAU)*walk
	var sitting: float = posed if pose_kind == "sitting" else 0.0
	var kneeling: float = posed if pose_kind in ["kneeling","petting"] else 0.0
	var sleeping: float = posed if pose_kind == "sleeping" else 0.0
	var dancing: float = posed if pose_kind in ["dance","dance_step","dance_spin"] else 0.0
	var beat := t*TAU/1.6
	var stepping := dancing if pose_kind == "dance_step" else 0.0
	var rock := sin(beat)
	var bounce := .5+.5*cos(beat*2.0)
	var seat_height := support_height+.033 if support_height>.03 else .18
	# Rise over the planted foot at mid-stride and lower slightly as weight changes feet.
	var hip := REST_HIP-(.017+.015*cos(stride_phase*TAU*2.0))*walk
	hip = lerpf(hip,seat_height,sitting)
	hip = lerpf(hip,.272,kneeling)
	hip = lerpf(hip,support_height+.146,sleeping)
	model.position.y = hip-dancing*.042*bounce
	model.position.x = rock*(.042*dancing+.047*stepping)
	model.rotation.x = -PI*.5*sleeping
	if state == "dance_spin":
		model.rotation.y = smoothstep(.12,.9,fposmod(t,3.2)/3.2)*TAU
	else:
		model.rotation.y = lerp_angle(model.rotation.y,0.0,step)
	body.rotation.x = .31*kneeling+.095*sitting+.023*walk
	body.rotation.z = -.045*sway+rock*(.15*dancing+.06*stepping)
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
		# One stance covers .57 of the stride, keeping the sole in place on the floor.
		var forward := lerpf(.154,-.154,cycle/.57) if planted else lerpf(-.154,.154,smoothstep(0,1,swing))
		var reach := lerpf(forward*walk,.28,sitting)
		reach = lerpf(reach,.16 if index==0 else -.20,kneeling)
		var dance_step := maxf(0.0,side*rock)
		plant_leg(index,reach+dance_step*(.05*dancing+.08*stepping),sin(swing*PI)*.076*walk+dance_step*(.035*dancing+.045*stepping))
		if sleeping>.001:
			thighs[index].rotation.x = lerpf(thighs[index].rotation.x,.11+index*.045,sleeping)
			knees[index].rotation.x = lerpf(knees[index].rotation.x,.078,sleeping)
			feet[index].rotation.x = lerpf(feet[index].rotation.x,.14,sleeping)
		arms[index].rotation = Vector3(.42*sway*side-.29*sitting,0,side*(.12-.048*kneeling))
		elbows[index].rotation = Vector3(-.14-.12*absf(sway)-.64*sitting,0,0)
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
				arms[index].rotation.z += side*(.82+.25*sin(beat+index))*dancing
				elbows[index].rotation.x -= (.55+.22*cos(beat+index))*dancing
			"dance_step":
				arms[index].rotation.z += side*(.65+.42*sin(beat+index*PI))*dancing
				arms[index].rotation.x -= .36*cos(beat+index*PI)*dancing
				elbows[index].rotation.x -= .72*dancing
			"dance_spin":
				arms[index].rotation.z += side*(1.35+.25*sin(beat))*dancing
				elbows[index].rotation.x -= .38*dancing
		lids[index].scale.y = blink
