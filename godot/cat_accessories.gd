extends RefCounted
## Original low-poly accessories and costumes for the premium cats, built in
## code from Godot primitives (no third-party models). Every piece is authored
## in "cat space": the animated_cat node's space at rest pose (+Z forward,
## +Y up, floor at 0, nose at z≈.47, ears at y≈.95, tail tip at z≈-.47).
## animated_cat.gd mounts rigid pieces on a BoneAttachment3D of their bone.
## Costumes (kaftan, dress, vest, armour, cape, apron, tennure, belts) are not
## rigid: they are offset shells of misket's own torso triangles that copy the
## body's bone weights, so they bend exactly with the body, never cover the
## legs or tail and cannot clip into the torso.
##
## Meshes are cached per id for the whole session and materials are shared,
## so switching characters never accumulates resources.

const GOLD := Color("e7b940")
const RED := Color("b8322c")
const WHITE := Color("f7f3ea")
const BROWN := Color("7a4f2c")
const LEATHER := Color("8b5a33")
const DARK := Color("3a2a22")
const STEEL := Color("9aa0a8")
const GLOW := Color("ffd27a")

## Center and radii of misket's head ellipsoid in cat space (from the mesh).
const HEAD_C := Vector3(0,.565,.226)
const HEAD_R := Vector3(.334,.268,.249)

## Costume shells: region, offset (cat units), hem flare, colours.
const COSTUMES := {
	"kaftan_red_gold": {"region":"robe", "main":"b3312c", "trim":"e7b940", "stripe":"e7b940", "offset":.022, "flare":.06},
	"kaftan_navy_gold": {"region":"robe", "main":"263a6b", "trim":"e7b940", "stripe":"e7b940", "offset":.022, "flare":.06},
	"kaftan_navy": {"region":"robe", "main":"2c3f6e", "trim":"dfe3ea", "offset":.022, "flare":.055},
	"kaftan_blue_gold": {"region":"robe", "main":"3f7fd0", "trim":"e7b940", "stripe":"e7b940", "offset":.022, "flare":.055},
	"coat_navy_gold": {"region":"robe", "main":"1f2c52", "trim":"e7b940", "offset":.022, "flare":.045},
	"dress_purple_gold": {"region":"robe", "main":"7d4bb0", "trim":"e7b940", "offset":.022, "flare":.075},
	"dress_green_gold": {"region":"robe", "main":"3f8a5a", "trim":"e7b940", "offset":.022, "flare":.075},
	"vest_red_brown": {"region":"vest", "main":"9c2f2a", "trim":"6b4226", "offset":.02, "flare":.0},
	"leather_vest": {"region":"vest", "main":"7a5034", "trim":"4a2f1e", "offset":.02, "flare":.0},
	"armor_gold": {"region":"armor", "main":"8f949c", "trim":"e7b940", "offset":.026, "flare":.0, "metal":true},
	"travel_cloak": {"region":"cape", "main":"6f5a3e", "trim":"4c3c28", "offset":.034, "flare":.07},
	"dark_cape": {"region":"cape", "main":"2b2633", "trim":"8a2a2a", "offset":.042, "flare":.08},
	"tennure_skirt": {"region":"skirt", "main":"fbf8f0", "trim":"e9dcc2", "offset":.022, "flare":.12},
	"leather_apron": {"region":"apron", "main":"8b5a33", "trim":"5e3b20", "offset":.02, "flare":.05},
	"leather_belt": {"region":"band", "main":"6b4226", "trim":"c9a04a", "offset":.03, "flare":.0, "z":-.02, "width":.035},
	"ornate_belt": {"region":"band", "main":"e7b940", "trim":"c0392b", "offset":.03, "flare":.0, "z":-.02, "width":.035, "metal":true},
}

static var _meshes := {}
class Kit:
	## Collects transformed primitives into one ArrayMesh, one surface per material kind.
	var buckets := {}

	func _bucket(kind: String) -> Array:
		if not buckets.has(kind):
			buckets[kind] = [PackedVector3Array(),PackedVector3Array(),PackedColorArray(),PackedInt32Array()]
		return buckets[kind]

	func add(mesh: PrimitiveMesh, xf: Transform3D, colour: Color, kind := "matte") -> Kit:
		var arrays := mesh.get_mesh_arrays()
		append(arrays[Mesh.ARRAY_VERTEX],arrays[Mesh.ARRAY_NORMAL],arrays[Mesh.ARRAY_INDEX],xf,colour,kind)
		return self

	func append(verts: PackedVector3Array, normals: PackedVector3Array, indices: PackedInt32Array, xf: Transform3D, colour: Color, kind: String) -> void:
		var b := _bucket(kind)
		var start: int = b[0].size()
		var nb := xf.basis.inverse().transposed()
		for i in verts.size():
			b[0].append(xf*verts[i])
			b[1].append((nb*normals[i]).normalized())
			b[2].append(colour)
		if indices.is_empty():
			for i in verts.size():
				b[3].append(start+i)
		else:
			for i in indices:
				b[3].append(start+i)

	## Flat polygon (XY plane, centred on z=0) extruded to `depth` along Z.
	func slab(points: PackedVector2Array, depth: float, xf: Transform3D, colour: Color, kind := "matte") -> Kit:
		var tris := Geometry2D.triangulate_polygon(points)
		var verts := PackedVector3Array()
		var normals := PackedVector3Array()
		var indices := PackedInt32Array()
		for side in [1.0,-1.0]:
			var base := verts.size()
			for p in points:
				verts.append(Vector3(p.x,p.y,side*depth*.5))
				normals.append(Vector3(0,0,side))
			for i in range(0,tris.size(),3):
				if side > 0:
					indices.append_array([base+tris[i],base+tris[i+2],base+tris[i+1]])
				else:
					indices.append_array([base+tris[i],base+tris[i+1],base+tris[i+2]])
		var count := points.size()
		for i in count:
			var a := points[i]
			var c := points[(i+1)%count]
			var n := Vector3(c.y-a.y,a.x-c.x,0).normalized()
			var base := verts.size()
			verts.append_array([Vector3(a.x,a.y,depth*.5),Vector3(c.x,c.y,depth*.5),Vector3(c.x,c.y,-depth*.5),Vector3(a.x,a.y,-depth*.5)])
			normals.append_array([n,n,n,n])
			indices.append_array([base,base+1,base+2,base,base+2,base+3])
		append(verts,normals,indices,xf,colour,kind)
		return self

	static var _materials := {}

	static func material(kind: String) -> StandardMaterial3D:
		if not _materials.has(kind):
			var m := StandardMaterial3D.new()
			m.vertex_color_use_as_albedo = true
			m.vertex_color_is_srgb = true
			m.cull_mode = BaseMaterial3D.CULL_DISABLED
			m.roughness = .78
			if kind == "metal" or kind == "cloth_metal":
				m.metallic = .55
				m.roughness = .35
			elif kind == "glow":
				m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			elif kind == "gem":
				m.metallic = .2
				m.roughness = .15
			_materials[kind] = m
		return _materials[kind]

	func build() -> ArrayMesh:
		var mesh := ArrayMesh.new()
		for kind in buckets:
			var b: Array = buckets[kind]
			var arrays := []
			arrays.resize(Mesh.ARRAY_MAX)
			arrays[Mesh.ARRAY_VERTEX] = b[0]
			arrays[Mesh.ARRAY_NORMAL] = b[1]
			arrays[Mesh.ARRAY_COLOR] = b[2]
			arrays[Mesh.ARRAY_INDEX] = b[3]
			mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
			mesh.surface_set_material(mesh.get_surface_count()-1,material(kind))
		return mesh

static func material(kind: String) -> StandardMaterial3D:
	return Kit.material(kind)

# ---------- primitive helpers ----------
static func at(pos: Vector3, rot := Vector3.ZERO, scale := Vector3.ONE) -> Transform3D:
	return Transform3D(Basis.from_euler(rot)*Basis.from_scale(scale),pos)

static func sphere(r: float, seg := 10, rings := 6) -> SphereMesh:
	var m := SphereMesh.new()
	m.radius = r
	m.height = r*2
	m.radial_segments = seg
	m.rings = rings
	return m

static func dome(r: float, seg := 12, rings := 4) -> SphereMesh:
	var m := sphere(r,seg,rings)
	m.is_hemisphere = true
	m.height = r
	return m

static func cyl(top: float, bottom: float, h: float, seg := 10) -> CylinderMesh:
	var m := CylinderMesh.new()
	m.top_radius = top
	m.bottom_radius = bottom
	m.height = h
	m.radial_segments = seg
	m.rings = 1
	return m

static func torus(inner: float, outer: float, rings := 16, seg := 6) -> TorusMesh:
	var m := TorusMesh.new()
	m.inner_radius = inner
	m.outer_radius = outer
	m.rings = rings
	m.ring_segments = seg
	return m

static func box(size: Vector3) -> BoxMesh:
	var m := BoxMesh.new()
	m.size = size
	return m

static func star_points(r: float, inner := .45, points := 5) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in points*2:
		var a := PI/2 + i*PI/points
		out.append(Vector2(cos(a),sin(a))*(r if i%2 == 0 else r*inner))
	return out

static func flower_points(r: float, petals := 5) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in 40:
		var a := i*TAU/40
		out.append(Vector2(cos(a),sin(a))*r*pow(.55+.45*absf(cos(a*petals*.5)),.7))
	return out

static func crescent_points(r: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in 13:
		var a := lerpf(-2.3,2.3,i/12.0)
		out.append(Vector2(cos(a),sin(a))*r)
	for i in 13:
		var a := lerpf(1.95,-1.95,i/12.0)
		out.append(Vector2(cos(a)*.78+.42,sin(a)*.78)*r)
	return out

## Point on the head surface above (x, y) on the front half, with its normal.
static func head_front(x: float, y: float, lift := .0) -> Transform3D:
	var q := Vector2(x/HEAD_R.x,(y-HEAD_C.y)/HEAD_R.y)
	var z := HEAD_C.z + HEAD_R.z*sqrt(maxf(0,1-q.length_squared()))
	var p := Vector3(x,y,z)
	var n := Vector3((p.x-HEAD_C.x)/(HEAD_R.x*HEAD_R.x),(p.y-HEAD_C.y)/(HEAD_R.y*HEAD_R.y),(p.z-HEAD_C.z)/(HEAD_R.z*HEAD_R.z)).normalized()
	var basis := Basis.looking_at(-n,Vector3.UP)  # local +Z = outward normal
	return Transform3D(basis,p+n*lift)

static func turban(k: Kit, r: float, cloth: Color, band: Color, jewel: bool, plume: bool, y := .79, z := .19) -> void:
	var base := at(Vector3(0,y,z),Vector3(-.18,0,0))
	k.add(torus(r*.62,r,16,6),base*at(Vector3.ZERO,Vector3.ZERO,Vector3(1,.85,1)),cloth)
	k.add(torus(r*.55,r*.9,16,6),base*at(Vector3(0,r*.32,0),Vector3(0,.5,0),Vector3(1,.85,1)),band)
	k.add(torus(r*.45,r*.75,14,6),base*at(Vector3(0,r*.6,0),Vector3(0,1.0,0),Vector3(1,.85,1)),cloth)
	k.add(sphere(r*.62,12,6),base*at(Vector3(0,r*.55,0),Vector3.ZERO,Vector3(1,.95,1)),cloth)
	if jewel:
		k.add(cyl(r*.2,r*.2,.012,10),base*at(Vector3(0,r*.42,r*.86),Vector3(PI/2,0,0)),GOLD,"metal")
		k.add(sphere(r*.13,8,4),base*at(Vector3(0,r*.42,r*.9)),Color("d0263f"),"gem")
	if plume:
		k.add(cyl(.004,r*.11,r*.75,6),base*at(Vector3(0,r*.95,r*.72),Vector3(.35,0,0)),WHITE)

static func collar(k: Kit, colour: Color, kind := "matte") -> void:
	k.add(torus(.142,.168,18,5),at(Vector3(0,.302,.212),Vector3(-.32,0,0)),colour,kind)

static func lantern_parts(k: Kit, pos: Vector3, s: float) -> void:
	k.add(cyl(.028*s,.035*s,.012*s,8),at(pos+Vector3(0,.04*s,0)),DARK,"metal")
	k.add(cyl(.03*s,.03*s,.06*s,8),at(pos),GLOW,"glow")
	k.add(cyl(.035*s,.035*s,.01*s,8),at(pos-Vector3(0,.035*s,0)),DARK,"metal")
	k.add(torus(.012*s,.018*s,8,4),at(pos+Vector3(0,.06*s,0),Vector3(PI/2,0,0)),DARK,"metal")

## Returns {"bone": name, "mesh": ArrayMesh} for rigid pieces,
## {"costume": spec} for skinned shells, or {"prop": true, ...} for the
## signature-only throne. Unknown ids return {}.
static func make(id: String) -> Dictionary:
	if COSTUMES.has(id):
		return {"costume":COSTUMES[id]}
	var bone := "Head"
	var k := Kit.new()
	match id:
		"van_medallion":
			bone = "Head"  # under the chin: follows the head so it never floats free
			collar(k,Color("c0392b"))
			k.add(cyl(.045,.045,.014,14),at(Vector3(0,.252,.345),Vector3(PI/2-.35,0,0)),GOLD,"metal")
			k.add(sphere(.018,8,4),at(Vector3(0,.255,.355),Vector3.ZERO,Vector3(1,1,.6)),Color("3d8fd6"),"gem")
		"purple_bow":
			bone = "Head"  # under the chin: follows the head so it never floats free
			collar(k,Color("8a4fc0"))
			for side in [-1.0,1.0]:
				k.add(sphere(.05,10,5),at(Vector3(side*.05,.282,.345),Vector3(0,0,side*.35),Vector3(1.2,.75,.45)),Color("8a4fc0"))
				k.add(box(Vector3(.022,.07,.012)),at(Vector3(side*.022,.225,.34),Vector3(-.3,0,side*.3)),Color("7a40ad"))
			k.add(sphere(.024,8,4),at(Vector3(0,.282,.36)),Color("e3c4ff"),"gem")
		"forehead_blossom":
			var xf := head_front(0,.69,.004)
			k.slab(flower_points(.05),.01,xf,Color("ffd6e4"))
			k.add(sphere(.014,8,4),xf*at(Vector3(0,0,.006)),Color("f6c445"))
		"forehead_moon":
			k.slab(crescent_points(.05),.01,head_front(0,.69,.004)*at(Vector3.ZERO,Vector3(0,0,-.5)),Color("fff1a8"),"glow")
		"forehead_crown":
			var crown := PackedVector2Array([Vector2(-.05,-.025),Vector2(.05,-.025),Vector2(.055,.03),Vector2(.028,.008),Vector2(0,.042),Vector2(-.028,.008),Vector2(-.055,.03)])
			var xf := head_front(0,.69,.004)
			k.slab(crown,.01,xf,GOLD,"metal")
			k.add(sphere(.011,8,4),xf*at(Vector3(0,-.005,.006)),Color("2fa36b"),"gem")
		"turban_large":
			turban(k,.19,WHITE,Color("e9dfcc"),true,true,.79,.19)
		"turban_small":
			turban(k,.14,WHITE,Color("3b5ea8"),false,false,.8,.2)
		"turban_white":
			turban(k,.16,WHITE,Color("ece6da"),false,false,.795,.2)
		"turban_jeweled_small":
			turban(k,.14,Color("f4f0ff"),Color("3f7fd0"),true,true,.8,.2)
		"janissary_cap":
			k.add(cyl(.11,.13,.2,12),at(Vector3(0,.9,.17),Vector3(-.12,0,0)),WHITE)
			k.add(sphere(.11,12,4),at(Vector3(0,1.0,.158),Vector3(-.12,0,0),Vector3(1,.3,1)),WHITE)
			k.add(torus(.118,.145,16,5),at(Vector3(0,.81,.18),Vector3(-.12,0,0)),GOLD,"metal")
			k.add(box(Vector3(.15,.17,.018)),at(Vector3(0,.92,.035),Vector3(.45,0,0)),Color("efe9dc"))
			k.add(box(Vector3(.035,.06,.012)),at(Vector3(0,.87,.305),Vector3(-.12,0,0)),GOLD,"metal")
		"round_glasses":
			for side in [-1.0,1.0]:
				var lens := Vector3(side*.14,.52,.462)
				k.add(torus(.056,.068,16,4),at(lens,Vector3(PI/2,side*.24,0)),Color("6b4a2b"),"metal")
				k.add(cyl(.006,.006,.12,5),at(Vector3(side*.232,.535,.38),Vector3(PI/2,side*.62,0)),Color("6b4a2b"),"metal")
			k.add(cyl(.006,.006,.07,5),at(Vector3(0,.535,.475),Vector3(0,0,PI/2)),Color("6b4a2b"),"metal")
		"jeweled_headpiece":
			k.add(torus(.225,.24,24,4),at(Vector3(0,.76,.24),Vector3(.22,0,0),Vector3(1.0,1,.74)),GOLD,"metal")
			var drop := head_front(0,.70,.006)
			k.add(sphere(.022,8,5),drop*at(Vector3.ZERO,Vector3.ZERO,Vector3(1,1.35,.6)),Color("b04ad6"),"gem")
			for side in [-1.0,1.0]:
				k.add(sphere(.014,8,4),head_front(side*.1,.735,.006),Color("e94f8a"),"gem")
		"fur_hat":
			k.add(sphere(.165,14,6),at(Vector3(0,.86,.19),Vector3(-.1,0,0),Vector3(1,.62,1)),Color("4a3427"))
			k.add(sphere(.07,10,4),at(Vector3(0,.95,.18),Vector3(-.1,0,0),Vector3(1,.35,1)),Color("a3342b"))
			k.add(torus(.14,.185,16,6),at(Vector3(0,.81,.196),Vector3(-.1,0,0),Vector3(1,.85,1)),Color("6a4a35"))
		"captain_hat":
			k.add(cyl(.165,.14,.1,14),at(Vector3(0,.85,.19),Vector3(-.08,0,0)),Color("1d2440"))
			k.add(torus(.135,.152,16,4),at(Vector3(0,.818,.19),Vector3(-.08,0,0)),GOLD,"metal")
			k.add(cyl(.11,.11,.012,12),at(Vector3(0,.81,.34),Vector3(.25,0,0),Vector3(1,1,.55)),Color("15192e"))
			var anchor := PackedVector2Array([Vector2(-.006,.03),Vector2(.006,.03),Vector2(.006,-.012),Vector2(.025,-.004),Vector2(.018,-.024),Vector2(0,-.03),Vector2(-.018,-.024),Vector2(-.025,-.004),Vector2(-.006,-.012)])
			k.slab(anchor,.008,at(Vector3(0,.86,.355),Vector3(-.08,0,0)),GOLD,"metal")
		"flower_headpiece":
			k.add(torus(.226,.236,24,4),at(Vector3(0,.76,.24),Vector3(.22,0,0),Vector3(1.0,1,.74)),Color("4e8a4f"))
			for i in 5:
				var x := (i-2)*.085
				var xf := head_front(x,.745-absf(i-2)*.018,.012)
				k.add(sphere(.03,8,4),xf*at(Vector3.ZERO,Vector3.ZERO,Vector3(1,1,.5)),Color("fbe3ee") if i%2 == 0 else Color("f6b5c9"))
				k.add(sphere(.012,6,3),xf*at(Vector3(0,0,.012)),Color("f2c04a"))
		"necklace":
			bone = "Head"  # under the chin: follows the head so it never floats free
			for i in 9:
				var a := lerpf(-1.25,1.25,i/8.0)
				k.add(sphere(.016,8,4),at(Vector3(sin(a)*.17,.30-cos(a)*.035,.2+cos(a)*.15)),Color("f4efe6"),"gem")
			k.add(sphere(.022,8,5),at(Vector3(0,.245,.345),Vector3.ZERO,Vector3(1,1.3,.7)),Color("3f9a63"),"gem")
		"sikke_hat":
			k.add(cyl(.1,.122,.25,14),at(Vector3(0,.92,.18),Vector3(-.1,0,0)),Color("8a6a4a"))
			k.add(sphere(.1,12,3),at(Vector3(0,1.045,.167),Vector3(-.1,0,0),Vector3(1,.22,1)),Color("8a6a4a"))
		"guard_helmet":
			k.add(dome(.17,14,4),at(Vector3(0,.79,.2),Vector3(-.08,0,0),Vector3(1,1.05,1.05)),STEEL,"metal")
			k.add(torus(.158,.18,18,5),at(Vector3(0,.795,.2),Vector3(-.08,0,0),Vector3(1,.7,1.05)),GOLD,"metal")
			k.add(cyl(.0,.03,.09,8),at(Vector3(0,1.0,.185)),GOLD,"metal")
			k.add(sphere(.02,8,4),at(Vector3(0,.955,.188)),GOLD,"metal")
		"work_cap":
			k.add(sphere(.17,14,6),at(Vector3(.02,.84,.2),Vector3(-.12,0,.12),Vector3(1,.42,1)),Color("7b5a3a"))
			k.add(torus(.14,.16,16,4),at(Vector3(.015,.815,.205),Vector3(-.12,0,.12)),Color("5c4128"))
			k.add(sphere(.022,6,3),at(Vector3(.035,.915,.19)),Color("5c4128"))
		"royal_medallion":
			bone = "Head"  # under the chin: follows the head so it never floats free
			collar(k,GOLD,"metal")
			k.add(cyl(.058,.058,.016,16),at(Vector3(0,.248,.348),Vector3(PI/2-.35,0,0)),GOLD,"metal")
			k.add(sphere(.026,8,4),at(Vector3(0,.252,.36),Vector3.ZERO,Vector3(1,1,.6)),Color("c8102e"),"gem")
		"compass":
			bone = "Head"  # under the chin: follows the head so it never floats free
			collar(k,Color("5c3b22"))
			k.add(cyl(.046,.046,.016,14),at(Vector3(0,.25,.345),Vector3(PI/2-.35,0,0)),Color("b98b3e"),"metal")
			k.add(cyl(.036,.036,.004,14),at(Vector3(0,.252,.354),Vector3(PI/2-.35,0,0)),Color("f4ecd8"))
			k.add(box(Vector3(.008,.05,.004)),at(Vector3(0,.253,.358),Vector3(-.35,0,.6)),Color("c0392b"))
		"anchor_badge":
			bone = "Head"  # under the chin: follows the head so it never floats free
			var anchor := PackedVector2Array([Vector2(-.008,.04),Vector2(.008,.04),Vector2(.008,-.016),Vector2(.034,-.006),Vector2(.025,-.032),Vector2(0,-.04),Vector2(-.025,-.032),Vector2(-.034,-.006),Vector2(-.008,-.016)])
			k.slab(anchor,.01,at(Vector3(0,.25,.35),Vector3(-.35,0,0)),GOLD,"metal")
			k.add(torus(.008,.016,8,4),at(Vector3(0,.297,.333),Vector3(PI/2-.35,0,0)),GOLD,"metal")
		"backpack":
			bone = "Spine"
			k.add(box(Vector3(.2,.12,.17)),at(Vector3(0,.46,-.03)),Color("7a5232"))
			k.add(box(Vector3(.205,.035,.09)),at(Vector3(0,.52,.03),Vector3(-.25,0,0)),Color("63412a"))
			k.add(cyl(.04,.04,.24,10),at(Vector3(0,.555,-.06),Vector3(0,0,PI/2)),Color("d8c7a5"))
			for x in [-.06,.06]:
				k.add(box(Vector3(.018,.006,.02)),at(Vector3(x,.506,.083),Vector3(-.25,0,0)),GOLD,"metal")
		"lantern":
			bone = "Spine"
			lantern_parts(k,Vector3(.125,.45,-.115),1.0)
		"small_lantern":
			bone = "Hips"
			lantern_parts(k,Vector3(-.225,.27,-.05),.85)
		"quiver":
			bone = "Spine"
			var q := at(Vector3(.07,.5,-.08),Vector3(-1.05,0,-.35))
			k.add(cyl(.045,.04,.3,10),q,Color("6b4226"))
			k.add(torus(.04,.05,10,4),q*at(Vector3(0,.15,0)),GOLD,"metal")
			for i in 3:
				k.add(cyl(.004,.004,.08,4),q*at(Vector3((i-1)*.022,.19,0)),Color("d8c7a5"))
				k.add(box(Vector3(.004,.04,.022)),q*at(Vector3((i-1)*.022,.215,0)),Color("c0392b"))
		"small_bow":
			bone = "Spine"
			var b := at(Vector3(-.04,.47,-.04),Vector3(-.15,.0,1.0))
			for i in 6:
				var a0 := lerpf(-1.0,1.0,i/6.0)
				var a1 := lerpf(-1.0,1.0,(i+1)/6.0)
				var p0 := Vector3(sin(a0)*.2,0,cos(a0)*.2-.2)
				var p1 := Vector3(sin(a1)*.2,0,cos(a1)*.2-.2)
				var mid := (p0+p1)*.5
				k.add(cyl(.009,.009,p0.distance_to(p1),5),b*Transform3D(Basis.looking_at(p1-p0,Vector3.UP)*Basis.from_euler(Vector3(PI/2,0,0)),mid),Color("6b4226"))
			k.add(cyl(.002,.002,.34,3),b*at(Vector3(0,0,cos(1.0)*.2-.2),Vector3(0,0,PI/2)),Color("efe1c8"))
		"scroll":
			bone = "Spine"
			k.add(cyl(.034,.034,.2,10),at(Vector3(0,.45,-.07),Vector3(0,0,PI/2)),Color("efe2c0"))
			for x in [-.11,.11]:
				k.add(sphere(.022,8,4),at(Vector3(x,.45,-.07)),Color("6b4226"))
			k.add(torus(.033,.042,12,4),at(Vector3(0,.45,-.07),Vector3(0,0,PI/2)),Color("c0392b"))
		"blueprint_scroll":
			bone = "Spine"
			k.add(cyl(.038,.038,.24,10),at(Vector3(0,.455,-.07),Vector3(0,0,PI/2)),Color("2f5fa8"))
			for x in [-.06,.06]:
				k.add(torus(.037,.045,12,4),at(Vector3(x,.455,-.07),Vector3(0,0,PI/2)),Color("e8eef8"))
		"compass_tool":
			bone = "Spine"
			var c := at(Vector3(.218,.31,.02),Vector3(0,0,-.08))
			for side in [-1.0,1.0]:
				k.add(cyl(.006,.004,.15,5),c*at(Vector3(0,0,side*.025),Vector3(side*.33,0,0)),STEEL,"metal")
			k.add(sphere(.014,8,4),c*at(Vector3(0,.072,0)),GOLD,"metal")
		"deco_sword":
			bone = "Hips"
			var s := at(Vector3(.222,.27,-.02),Vector3(-.18,0,0))
			for i in 4:
				var z0 := .1-i*.07
				k.add(cyl(.013,.016,.075,8),s*at(Vector3(0,-i*i*.004,z0-.035),Vector3(PI/2-.06*i,0,0)),Color("8f2a26"))
			k.add(cyl(.018,.018,.012,8),s*at(Vector3(0,-.04,-.195),Vector3(PI/2,0,0)),GOLD,"metal")
			k.add(box(Vector3(.012,.07,.014)),s*at(Vector3(0,0,.14)),GOLD,"metal")
			k.add(cyl(.009,.009,.06,6),s*at(Vector3(0,.0,.18),Vector3(PI/2,0,0)),DARK)
			k.add(sphere(.014,6,3),s*at(Vector3(0,.0,.215)),GOLD,"metal")
		"spyglass":
			bone = "Spine"
			k.add(cyl(.026,.026,.15,10),at(Vector3(-.222,.31,.0),Vector3(PI/2,0,0)),Color("b98b3e"),"metal")
			k.add(cyl(.02,.02,.09,10),at(Vector3(-.222,.31,.11),Vector3(PI/2,0,0)),Color("d4a64c"),"metal")
			k.add(torus(.024,.031,10,4),at(Vector3(-.222,.31,-.07),Vector3(PI/2,0,0)),DARK,"metal")
		"small_spear":
			bone = "Spine"
			var sp := at(Vector3(-.07,.53,-.04),Vector3(-1.0,0,.3))
			k.add(cyl(.009,.009,.62,6),sp,Color("6b4226"))
			k.add(sphere(.028,8,4),sp*at(Vector3(0,.34,0),Vector3.ZERO,Vector3(.6,1.8,.25)),STEEL,"metal")
			k.add(torus(.008,.016,8,4),sp*at(Vector3(0,.3,0)),GOLD,"metal")
			k.add(cyl(.002,.02,.05,6),sp*at(Vector3(0,.27,0)),Color("b8322c"))
		"tool_bag":
			bone = "Hips"
			k.add(box(Vector3(.07,.1,.15)),at(Vector3(.235,.27,-.06)),Color("6e4426"))
			k.add(box(Vector3(.075,.03,.155)),at(Vector3(.236,.315,-.06)),Color("573520"))
			k.add(torus(.04,.05,10,4),at(Vector3(.235,.33,-.06),Vector3(0,PI/2,PI/2),Vector3(1,1,1)),Color("573520"))
			k.add(cyl(.007,.007,.1,5),at(Vector3(.235,.36,-.11),Vector3(.2,0,0)),Color("a57b4a"))
			k.add(box(Vector3(.03,.022,.05)),at(Vector3(.235,.41,-.1)),STEEL,"metal")
		"ribbon":
			bone = "Tail_1"
			for side in [-1.0,1.0]:
				k.add(sphere(.04,10,5),at(Vector3(side*.04,.38,-.25),Vector3(0,0,side*.4),Vector3(1.15,.7,.5)),Color("b04ad6"))
				k.add(box(Vector3(.018,.06,.01)),at(Vector3(side*.018,.335,-.26),Vector3(.3,0,side*.3)),Color("9a3cc0"))
			k.add(sphere(.019,8,4),at(Vector3(0,.38,-.25)),Color("e7b940"),"metal")
		"mini_throne":
			return {"prop":true, "mesh":throne()}
		"scarf","glasses","flowerCrown","bow","crown","goldBell":
			return {}
		_:
			return {}
	return {"bone":bone, "mesh":_cached(id,k)}

static func _cached(id: String, k: Kit) -> ArrayMesh:
	if not _meshes.has(id):
		_meshes[id] = k.build()
	return _meshes[id]

static func throne() -> ArrayMesh:
	if _meshes.has("mini_throne"):
		return _meshes["mini_throne"]
	var k := Kit.new()
	k.add(box(Vector3(.62,.08,.66)),at(Vector3(0,.04,-.02)),Color("8f1f2a"))
	k.add(box(Vector3(.66,.025,.7)),at(Vector3(0,.0125,-.02)),GOLD,"metal")
	k.add(box(Vector3(.62,.5,.06)),at(Vector3(0,.33,-.37)),Color("8f1f2a"))
	k.add(cyl(.0,.06,.06,4),at(Vector3(0,.61,-.37),Vector3(0,PI/4,0)),GOLD,"metal")
	k.add(sphere(.035,8,4),at(Vector3(0,.66,-.37)),Color("c8102e"),"gem")
	for x in [-.33,.33]:
		k.add(cyl(.025,.025,.6,8),at(Vector3(x,.3,-.37)),GOLD,"metal")
		k.add(sphere(.035,8,4),at(Vector3(x,.62,-.37)),GOLD,"metal")
		k.add(box(Vector3(.05,.06,.5)),at(Vector3(x,.14,-.08)),GOLD,"metal")
	return _cached("mini_throne",k)

# ---------- skinned costume shells ----------

static func costume_mesh(id: String, source: Mesh, skin: Skin, to_cat: Transform3D) -> ArrayMesh:
	var key := id
	if _meshes.has(key):
		return _meshes[key]
	var spec: Dictionary = COSTUMES[id]
	var a := source.surface_get_arrays(0)
	var V: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var N: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
	var B: PackedInt32Array = a[Mesh.ARRAY_BONES]
	var W: PackedFloat32Array = a[Mesh.ARRAY_WEIGHTS]
	var I: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	var k := B.size()/V.size()
	var names := {}
	for bind in skin.get_bind_count():
		names[bind] = skin.get_bind_name(bind)
	var to_mesh := to_cat.affine_inverse()
	var scale := to_cat.basis.get_scale().x
	# Per-vertex cat-space position/normal and dominant bone.
	var P := PackedVector3Array()
	var Q := PackedVector3Array()
	var dom := PackedStringArray()
	for i in V.size():
		P.append(to_cat*V[i])
		Q.append((to_cat.basis*N[i]).normalized())
		var best := 0
		for j in k:
			if W[i*k+j] > W[i*k+best]:
				best = j
		dom.append(str(names.get(B[i*k+best],"")))
	var region: String = spec.region
	var selected := PackedInt32Array()
	for t in range(0,I.size(),3):
		var ok := true
		for c in 3:
			if not _in_region(region,spec,P[I[t+c]],Q[I[t+c]],dom[I[t+c]]):
				ok = false
				break
		if ok:
			selected.append_array([I[t],I[t+1],I[t+2]])
	# Boundary edges on welded positions (UV seams split vertices).
	var edge_count := {}
	var keyof := func(i: int) -> Vector3i: return Vector3i((V[i]*4000).round())
	for t in range(0,selected.size(),3):
		for c in 3:
			var e0: Vector3i = keyof.call(selected[t+c])
			var e1: Vector3i = keyof.call(selected[t+(c+1)%3])
			var ek := "%s|%s" % ([e0,e1] if str(e0) < str(e1) else [e1,e0])
			edge_count[ek] = edge_count.get(ek,0)+1
	var rim := {}
	for ek in edge_count:
		if edge_count[ek] == 1:
			for part in ek.split("|"):
				rim[part] = true
	var main := Color(spec.main)
	var trim := Color(spec.trim)
	var stripe: Color = Color(spec.stripe) if spec.has("stripe") else main
	var out_v := PackedVector3Array()
	var out_n := PackedVector3Array()
	var out_c := PackedColorArray()
	var out_b := PackedInt32Array()
	var out_w := PackedFloat32Array()
	var out_i := PackedInt32Array()
	var remap := {}
	var offset: float = spec.offset/scale
	for t in selected.size():
		var i := selected[t]
		if not remap.has(i):
			remap[i] = out_v.size()
			out_v.append(V[i]+N[i]*offset)
			out_n.append(N[i])
			var colour := main
			if absf(P[i].x) < .03 and Q[i].y > .5:
				colour = stripe
			if rim.has(str(keyof.call(i))):
				colour = trim
			out_c.append(colour)
			for j in k:
				out_b.append(B[i*k+j])
				out_w.append(W[i*k+j])
		out_i.append(remap[i])
	# Hem flare: extrude lower rim edges outwards and down.
	var flare: float = spec.flare
	if flare > 0:
		for t in range(0,selected.size(),3):
			for c in 3:
				var ia := selected[t+c]
				var ib := selected[t+(c+1)%3]
				var e0: Vector3i = keyof.call(ia)
				var e1: Vector3i = keyof.call(ib)
				var ek := "%s|%s" % ([e0,e1] if str(e0) < str(e1) else [e1,e0])
				if edge_count[ek] != 1 or (P[ia].y+P[ib].y)*.5 > .25:
					continue
				var base := out_v.size()
				for i in [ia,ib]:
					var n: Vector3 = Q[i]
					var dir := (Vector3(n.x,0,n.z).normalized()*.55+Vector3(0,-.85,0)).normalized()
					var tip: Vector3 = P[i]+n*spec.offset+dir*flare
					tip.y = maxf(tip.y,.05)
					out_v.append(to_mesh*tip)
					out_n.append(N[i])
					out_c.append(trim)
					for j in k:
						out_b.append(B[i*k+j])
						out_w.append(W[i*k+j])
				out_i.append_array([remap[ia],remap[ib],base+1,remap[ia],base+1,base])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = out_v
	arrays[Mesh.ARRAY_NORMAL] = out_n
	arrays[Mesh.ARRAY_COLOR] = out_c
	arrays[Mesh.ARRAY_BONES] = out_b
	arrays[Mesh.ARRAY_WEIGHTS] = out_w
	arrays[Mesh.ARRAY_INDEX] = out_i
	var mesh := ArrayMesh.new()
	var flags := Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS if k == 8 else 0
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays,[],{},flags)
	mesh.surface_set_material(0,material("cloth_metal" if spec.get("metal",false) else "cloth"))
	_meshes[key] = mesh
	return mesh

static func _in_region(region: String, spec: Dictionary, p: Vector3, n: Vector3, bone: String) -> bool:
	var torso := bone in ["Spine","Hips"]
	# Upper-leg tops show above the hem line; a shell of them (skinned to the
	# leg) hides them without stopping the stride.
	var shoulder := bone.begins_with("FrontUpperLeg") and p.y > .165
	var haunch := bone.begins_with("BackUpperLeg") and p.y > .165
	match region:
		"robe":
			return (torso and n.y > -.4 and p.y > .2) or shoulder or haunch
		"skirt":
			return (torso and n.y > -.35 and p.y > .2) or shoulder or haunch
		"vest":
			return (torso and n.y > -.3 and p.z > -.12 and p.y > .2) or shoulder
		"armor":
			return (torso and n.y > -.25 and p.z > -.1 and p.y > .2) or shoulder
		"cape":
			return (torso or bone == "Neck") and n.y > .05 and p.z > -.19
		"apron":
			return bone == "Spine" and (n.z > .25 or n.y < -.5) and p.z > .02
		"band":
			return torso and absf(p.z-spec.z) < spec.width
	return false
