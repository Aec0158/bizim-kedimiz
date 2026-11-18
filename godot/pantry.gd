extends Node3D
## Cat supply corner (kiler): food bag or wet-food cans, a water bottle, a litter
## sack and a treat jar, placed beside the bowls/litter box of the current room.
##
## Every prop is an original low-poly mesh built here (no third-party assets).
## Meshes and materials are generated once and shared by every room. The web
## posts `pantry` with each frame; `refresh` only moves/scales/shows these nodes
## and never touches the room geometry, so stock changes never rebuild a room.

const LOW := 0.15
## Camera looks from +x/+z; props turn their labelled front towards it.
const FACING := 0.73
## Footprint half sizes in room units (2 room units = 1 m).
## Props read at phone size: everything is drawn 1.35x real-world scale.
const PROP_SCALE := 1.35
const HALF := {"food":0.42, "treats":0.27, "water":0.36, "litter":0.5}
const ANCHOR := {"food":"food", "treats":"food", "water":"water", "litter":"litter"}

static var meshes := {}
static var materials := {}

var slots := {}        # slot name -> Node3D placed on the floor
var bodies := {}       # prop name -> Node3D scaled by fill / animation
var bubbles := {}      # slot name -> Label3D "!"
var fills := {}        # prop name -> last fill (absent = hidden)
var anims := {}        # prop name -> {"kind","t"}
var placement_key := ""
var last_frame := -100
var elapsed := 0.0
var cans: Array[MeshInstance3D] = []
var treat_pieces: Array[MeshInstance3D] = []
var water_level: MeshInstance3D

func _init() -> void:
	name = "Pantry"
	build()

# ---------------------------------------------------------------- materials

static func shared_material(key: String) -> Material:
	if materials.has(key):
		return materials[key]
	var m := StandardMaterial3D.new()
	m.roughness = 0.8
	match key:
		"vc":
			m.vertex_color_use_as_albedo = true
		"glass":
			m.albedo_color = Color(0.86, 0.95, 1.0, 0.3)
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			m.roughness = 0.15
			m.render_priority = 1
		"water":
			m.albedo_color = Color(0.25, 0.62, 0.92, 0.7)
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			m.roughness = 0.2
			m.render_priority = 0
	materials[key] = m
	return m

static func tint(hex: String, fallback: String) -> Material:
	var value := hex if Color.html_is_valid(hex) else fallback
	var key := "tint:" + Color.html(value).to_html(false)
	if not materials.has(key):
		var m := StandardMaterial3D.new()
		m.albedo_color = Color.html(value)
		m.roughness = 0.7
		materials[key] = m
	return materials[key]

# ---------------------------------------------------------------- geometry

static func tri(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3) -> void:
	st.add_vertex(a)
	st.add_vertex(b)
	st.add_vertex(c)

## a,b,c,d = top-left, top-right, bottom-right, bottom-left seen from outside.
static func quad(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, d: Vector3) -> void:
	tri(st, a, b, c)
	tri(st, a, c, d)

static func ring_point(r: float, y: float, a: float) -> Vector3:
	return Vector3(r*cos(a), y, r*sin(a))

## Surface of revolution; profile = [Vector2(radius, y)] from bottom to top.
static func lathe(st: SurfaceTool, profile: Array, seg: int, color: Color, cap_bottom := true, cap_top := true, offset := Vector3.ZERO) -> void:
	st.set_color(color)
	st.set_smooth_group(0)
	for i in range(profile.size()-1):
		var lo: Vector2 = profile[i]
		var hi: Vector2 = profile[i+1]
		for s in range(seg):
			var a0 := TAU*s/seg
			var a1 := TAU*(s+1)/seg
			quad(st, ring_point(hi.x,hi.y,a1)+offset, ring_point(hi.x,hi.y,a0)+offset, ring_point(lo.x,lo.y,a0)+offset, ring_point(lo.x,lo.y,a1)+offset)
	st.set_smooth_group(-1)
	for s in range(seg):
		var a0 := TAU*s/seg
		var a1 := TAU*(s+1)/seg
		if cap_top:
			var top: Vector2 = profile[-1]
			tri(st, Vector3(0,top.y,0)+offset, ring_point(top.x,top.y,a0)+offset, ring_point(top.x,top.y,a1)+offset)
		if cap_bottom:
			var bottom: Vector2 = profile[0]
			tri(st, Vector3(0,bottom.y,0)+offset, ring_point(bottom.x,bottom.y,a1)+offset, ring_point(bottom.x,bottom.y,a0)+offset)

## Rounded-rectangle (superellipse) ring; the first angle is offset so the
## front (+z) is a flat face that a decal can sit on.
static func section(w: float, d: float, y: float, a: float, p: float, jitter := 0.0, seed := 0) -> Vector3:
	var c := cos(a)
	var s := sin(a)
	var v := Vector3(w*0.5*signf(c)*pow(absf(c),2.0/p), y, d*0.5*signf(s)*pow(absf(s),2.0/p))
	if jitter > 0.0:
		var n := sin(a*7.31 + seed*3.17)*0.6 + sin(a*13.7 + seed*1.91)*0.4
		v.x += n*jitter
		v.z += cos(a*5.3 + seed*2.3)*jitter
		v.y += sin(a*3.1 + seed)*jitter*0.6
	return v

## levels = [Vector4(width, depth, y, jitter)]; quads of levels [from, to) go to st.
static func loft(st: SurfaceTool, levels: Array, from: int, to: int, seg: int, p: float, color: Color) -> void:
	st.set_color(color)
	st.set_smooth_group(0)
	var start := PI/seg
	for i in range(from, to):
		var lo: Vector4 = levels[i]
		var hi: Vector4 = levels[i+1]
		for s in range(seg):
			var a0 := start + TAU*s/seg
			var a1 := start + TAU*(s+1)/seg
			quad(st, section(hi.x,hi.y,hi.z,a1,p,hi.w,i+1), section(hi.x,hi.y,hi.z,a0,p,hi.w,i+1), section(lo.x,lo.y,lo.z,a0,p,lo.w,i), section(lo.x,lo.y,lo.z,a1,p,lo.w,i))

static func loft_cap(st: SurfaceTool, level: Vector4, index: int, seg: int, p: float, color: Color, up: bool) -> void:
	st.set_color(color)
	st.set_smooth_group(-1)
	var start := PI/seg
	var center := Vector3(0, level.z, 0)
	for s in range(seg):
		var a0 := start + TAU*s/seg
		var a1 := start + TAU*(s+1)/seg
		var v0 := section(level.x,level.y,level.z,a0,p,level.w,index)
		var v1 := section(level.x,level.y,level.z,a1,p,level.w,index)
		if up:
			tri(st, center, v0, v1)
		else:
			tri(st, center, v1, v0)

static func box(st: SurfaceTool, xf: Transform3D, size: Vector3, color: Color) -> void:
	st.set_color(color)
	st.set_smooth_group(-1)
	var h := size*0.5
	var p := func(x: float, y: float, z: float) -> Vector3: return xf*Vector3(x*h.x, y*h.y, z*h.z)
	quad(st, p.call(-1,1,1), p.call(1,1,1), p.call(1,-1,1), p.call(-1,-1,1))      # front +z
	quad(st, p.call(1,1,-1), p.call(-1,1,-1), p.call(-1,-1,-1), p.call(1,-1,-1))  # back
	quad(st, p.call(-1,1,-1), p.call(1,1,-1), p.call(1,1,1), p.call(-1,1,1))      # top
	quad(st, p.call(1,1,-1), p.call(1,1,1), p.call(1,-1,1), p.call(1,-1,-1))      # +x
	quad(st, p.call(-1,1,1), p.call(-1,1,-1), p.call(-1,-1,-1), p.call(-1,-1,1))  # -x

## Flat disc facing +z.
static func disc(st: SurfaceTool, c: Vector3, r: Vector2, seg: int, color: Color) -> void:
	st.set_color(color)
	st.set_smooth_group(-1)
	for s in range(seg):
		var a0 := TAU*s/seg
		var a1 := TAU*(s+1)/seg
		tri(st, c, c+Vector3(cos(a1)*r.x, sin(a1)*r.y, 0), c+Vector3(cos(a0)*r.x, sin(a0)*r.y, 0))

static func cat_face(st: SurfaceTool, c: Vector3, r: float) -> void:
	var white := Color("fff7ea")
	var ink := Color("4a3328")
	st.set_color(white)
	st.set_smooth_group(-1)
	for x in [-1.0, 1.0]:  # ears, clockwise from the front
		var a := c + Vector3(x*r*0.95, r*0.35, 0)
		var b := c + Vector3(x*r*0.8, r*1.25, 0)
		var d := c + Vector3(x*r*0.2, r*0.8, 0)
		if x < 0:
			tri(st, a, b, d)
		else:
			tri(st, a, d, b)
	disc(st, c, Vector2(r, r*0.86), 10, white)
	var z := Vector3(0, 0, 0.001)
	for x in [-0.38, 0.38]:
		disc(st, c+Vector3(x*r, r*0.12, 0)+z, Vector2(r*0.13, r*0.17), 5, ink)
	st.set_color(Color("e48b8b"))
	tri(st, c+Vector3(-r*0.13, -r*0.12, 0)+z, c+Vector3(r*0.13, -r*0.12, 0)+z, c+Vector3(0, -r*0.27, 0)+z)

static func paw(st: SurfaceTool, c: Vector3, r: float, color: Color) -> void:
	disc(st, c+Vector3(0, -r*0.25, 0), Vector2(r*0.55, r*0.45), 8, color)
	for i in range(4):
		var a := deg_to_rad(150.0 - i*40.0)
		disc(st, c+Vector3(cos(a)*r*0.78, sin(a)*r*0.62+r*0.05, 0), Vector2(r*0.2, r*0.24), 5, color)

static func finish(st: SurfaceTool, mesh: ArrayMesh, material: Material) -> void:
	st.generate_normals()
	st.index()
	st.set_material(material)
	st.commit(mesh)
	st.clear()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

static func new_tool() -> SurfaceTool:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	return st

## Dry-food bag: surface 0 body/flap/decal (vertex colour), surface 1 label band.
static func bag_mesh(crumpled: bool) -> ArrayMesh:
	var key := "bag_crumpled" if crumpled else "bag"
	if meshes.has(key):
		return meshes[key]
	var W := 0.3
	var D := 0.17
	var H := 0.24 if crumpled else 0.4
	var j := 0.012 if crumpled else 0.0
	var levels := [Vector4(0.92*W,0.78*D,0,0), Vector4(1.0*W,0.98*D,0.05*H,j*0.5), Vector4(1.03*W,1.04*D,0.3*H,j), Vector4(1.03*W,1.04*D,0.66*H,j), Vector4(0.98*W,(0.9 if crumpled else 0.62)*D,0.86*H,j*1.4), Vector4(0.95*W,(0.5 if crumpled else 0.16)*D,0.94*H,j)]
	var mesh := ArrayMesh.new()
	var cream := Color("f1e3c8")
	var st := new_tool()
	loft(st, levels, 0, 2, 12, 4.0, cream)
	loft(st, levels, 3, 5, 12, 4.0, cream)
	loft_cap(st, levels[0], 0, 12, 4.0, cream.darkened(0.2), false)
	loft_cap(st, levels[5], 5, 12, 4.0, cream.darkened(0.05), true)
	# Folded top flap leaning towards the front.
	var flap := Transform3D(Basis(Vector3.RIGHT, -0.55 if not crumpled else -1.1).scaled(Vector3.ONE), Vector3(0, 0.95*H, 0.012))
	box(st, flap*Transform3D(Basis.IDENTITY, Vector3(0, 0.03, 0)), Vector3(0.93*W, 0.065, 0.022), cream.darkened(0.08))
	if not crumpled:
		var front := 1.04*D*0.5*pow(sin(PI/2 - PI/12), 2.0/4.0) + 0.002
		cat_face(st, Vector3(0, 0.48*H, front), 0.042)
	finish(st, mesh, shared_material("vc"))
	loft(st, levels, 2, 3, 12, 4.0, Color.WHITE)
	finish(st, mesh, shared_material("vc"))
	meshes[key] = mesh
	return mesh

## Litter sack with gathered, tied top: surface 0 body (tinted), 1 label/paw/tie.
static func sack_mesh(crumpled: bool) -> ArrayMesh:
	var key := "sack_crumpled" if crumpled else "sack"
	if meshes.has(key):
		return meshes[key]
	var W := 0.36
	var D := 0.24
	var H := 0.22 if crumpled else 0.4
	var j := 0.014 if crumpled else 0.0
	var levels := [Vector4(0.86*W,0.8*D,0,0), Vector4(1.0*W,0.96*D,0.05*H,j*0.5), Vector4(1.04*W,1.04*D,0.3*H,j), Vector4(1.04*W,1.04*D,0.62*H,j), Vector4(0.9*W,0.86*D,0.8*H,j), Vector4(0.34*W,0.3*D,0.9*H,j*0.5), Vector4(0.24*W,0.22*D,0.93*H,0), Vector4(0.5*W,0.42*D,1.0*H,j)]
	var mesh := ArrayMesh.new()
	var st := new_tool()
	loft(st, levels, 0, 2, 12, 2.6, Color.WHITE)
	loft(st, levels, 3, 7, 12, 2.6, Color.WHITE)
	loft_cap(st, levels[0], 0, 12, 2.6, Color(0.8,0.8,0.8), false)
	loft_cap(st, levels[7], 7, 12, 2.6, Color(0.85,0.85,0.85), true)
	finish(st, mesh, shared_material("vc"))
	loft(st, levels, 2, 3, 12, 2.6, Color("fbf6ec"))
	lathe(st, [Vector2(0.135*W, 0.9*H), Vector2(0.125*W, 0.94*H)], 8, Color("6d5a4b"), false, false)
	if not crumpled:
		var front := 1.04*D*0.5*pow(sin(PI/2 - PI/12), 2.0/2.6) + 0.002
		paw(st, Vector3(0, 0.46*H, front), 0.045, Color("6d5a4b"))
	finish(st, mesh, shared_material("vc"))
	meshes[key] = mesh
	return mesh

## Wet-food can: surface 0 metal rims/lid, surface 1 label (tinted).
static func can_mesh() -> ArrayMesh:
	if meshes.has("can"):
		return meshes.can
	var mesh := ArrayMesh.new()
	var st := new_tool()
	var metal := Color("c9ccd1")
	lathe(st, [Vector2(0.05,0), Vector2(0.056,0.008)], 10, metal, true, false)
	lathe(st, [Vector2(0.056,0.062), Vector2(0.054,0.07)], 10, metal, false, true)
	st.set_color(metal.darkened(0.25))
	disc(st, Vector3(0.022,0.0702,0), Vector2(0.014,0.01), 6, metal.darkened(0.25))
	finish(st, mesh, shared_material("vc"))
	lathe(st, [Vector2(0.056,0.008), Vector2(0.056,0.062)], 10, Color.WHITE, false, false)
	finish(st, mesh, shared_material("vc"))
	meshes.can = mesh
	return mesh

static func bottle_shell_mesh() -> ArrayMesh:
	if meshes.has("bottle"):
		return meshes.bottle
	var mesh := ArrayMesh.new()
	var st := new_tool()
	lathe(st, [Vector2(0.11,0), Vector2(0.13,0.02), Vector2(0.13,0.08), Vector2(0.123,0.1), Vector2(0.13,0.12), Vector2(0.13,0.27), Vector2(0.123,0.29), Vector2(0.13,0.31), Vector2(0.128,0.34), Vector2(0.075,0.4), Vector2(0.045,0.42), Vector2(0.045,0.45)], 12, Color.WHITE, true, false)
	finish(st, mesh, shared_material("glass"))
	meshes.bottle = mesh
	return mesh

static func bottle_parts_mesh() -> ArrayMesh:
	if meshes.has("bottle_parts"):
		return meshes.bottle_parts
	var mesh := ArrayMesh.new()
	var st := new_tool()
	lathe(st, [Vector2(0.052,0.44), Vector2(0.052,0.485)], 12, Color("2f7fc4"), false, true)
	lathe(st, [Vector2(0.1335,0.15), Vector2(0.1335,0.235)], 12, Color("e3f2fb"), false, false)
	lathe(st, [Vector2(0.1345,0.175), Vector2(0.1345,0.205)], 12, Color("2f86c8"), false, false)
	finish(st, mesh, shared_material("vc"))
	meshes.bottle_parts = mesh
	return mesh

## Unit-height water column; scaled in Y by fill.
static func water_mesh() -> ArrayMesh:
	if meshes.has("water"):
		return meshes.water
	var mesh := ArrayMesh.new()
	var st := new_tool()
	lathe(st, [Vector2(0.118,0), Vector2(0.118,1)], 12, Color.WHITE, true, true)
	finish(st, mesh, shared_material("water"))
	meshes.water = mesh
	return mesh

static func jar_mesh() -> ArrayMesh:
	if meshes.has("jar"):
		return meshes.jar
	var mesh := ArrayMesh.new()
	var st := new_tool()
	lathe(st, [Vector2(0.085,0), Vector2(0.095,0.02), Vector2(0.095,0.17), Vector2(0.078,0.195), Vector2(0.072,0.205)], 10, Color.WHITE, true, false)
	finish(st, mesh, shared_material("glass"))
	meshes.jar = mesh
	return mesh

static func jar_lid_mesh() -> ArrayMesh:
	if meshes.has("jar_lid"):
		return meshes.jar_lid
	var mesh := ArrayMesh.new()
	var st := new_tool()
	lathe(st, [Vector2(0.08,0.2), Vector2(0.082,0.24)], 10, Color("d0645a"), true, true)
	lathe(st, [Vector2(0.025,0.24), Vector2(0.02,0.262)], 8, Color("f3d9b5"), false, true)
	finish(st, mesh, shared_material("vc"))
	meshes.jar_lid = mesh
	return mesh

## A fish-shaped treat: lathed body along x plus a tail.
static func treat_mesh() -> ArrayMesh:
	if meshes.has("treat"):
		return meshes.treat
	var mesh := ArrayMesh.new()
	var st := new_tool()
	var color := Color("e08a4c")
	var body := Transform3D(Basis(Vector3.BACK, PI/2).scaled(Vector3(1, 1, 0.6)), Vector3.ZERO)
	var tmp := new_tool()
	lathe(tmp, [Vector2(0.0,-0.032), Vector2(0.016,-0.018), Vector2(0.02,0.0), Vector2(0.013,0.02), Vector2(0.0,0.03)], 6, color, false, false)
	var arrays := tmp.commit_to_arrays()
	st.set_color(color)
	st.set_smooth_group(0)
	for v in arrays[Mesh.ARRAY_VERTEX]:
		st.add_vertex(body*v)
	st.set_smooth_group(-1)
	st.set_color(color.darkened(0.15))
	var t := Vector3(-0.032, 0, 0)
	tri(st, t, t+Vector3(-0.02, 0.016, 0), t+Vector3(-0.02, -0.016, 0))
	tri(st, t, t+Vector3(-0.02, -0.016, 0), t+Vector3(-0.02, 0.016, 0))
	finish(st, mesh, shared_material("vc"))
	meshes.treat = mesh
	return mesh

static func triangles(mesh: Mesh) -> int:
	var count := 0
	for s in range(mesh.get_surface_count()):
		var n: int = mesh.surface_get_array_index_len(s)
		count += (n if n > 0 else mesh.surface_get_array_len(s))/3
	return count

# ---------------------------------------------------------------- nodes

func instance(parent: Node3D, mesh: Mesh, node_name: String, shadow := true) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	node.name = node_name
	node.mesh = mesh
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(node)
	return node

func make_slot(slot: String) -> Node3D:
	var node := Node3D.new()
	node.name = slot.capitalize()
	node.visible = false
	node.scale = Vector3.ONE*PROP_SCALE
	add_child(node)
	slots[slot] = node
	var bubble := Label3D.new()
	bubble.name = "Low"
	bubble.text = "!"
	bubble.font_size = 80
	bubble.pixel_size = 0.0034
	bubble.outline_size = 22
	bubble.modulate = Color("e46f35")
	bubble.outline_modulate = Color("fff6e8")
	bubble.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	bubble.visible = false
	node.add_child(bubble)
	bubbles[slot] = bubble
	return node

func make_body(slot: Node3D, prop: String) -> Node3D:
	var body := Node3D.new()
	body.name = prop.capitalize()
	body.visible = false
	slot.add_child(body)
	bodies[prop] = body
	return body

func build() -> void:
	var food := make_slot("food")
	instance(make_body(food, "dry"), bag_mesh(false), "Bag")
	var wet := make_body(food, "wet")
	var spots := [Vector3(-0.115,0,0.01), Vector3(0,0,-0.02), Vector3(0.115,0,0.01), Vector3(-0.0575,0.07,0), Vector3(0.0575,0.07,-0.01), Vector3(0,0.14,0)]
	for i in range(spots.size()):
		var can := instance(wet, can_mesh(), "Can%d" % i)
		can.position = spots[i]
		can.rotation.y = i*0.9
		cans.append(can)
	var water := make_slot("water")
	var bottle := make_body(water, "water")
	water_level = instance(bottle, water_mesh(), "Level", false)
	water_level.position.y = 0.012
	instance(bottle, bottle_shell_mesh(), "Shell", false)
	instance(bottle, bottle_parts_mesh(), "Parts")
	var litter := make_slot("litter")
	instance(make_body(litter, "litter"), sack_mesh(false), "Sack")
	var treats := make_slot("treats")
	var jar := make_body(treats, "treats")
	var pieces := [Vector3(-0.035,0.02,0.02), Vector3(0.035,0.02,-0.015), Vector3(0.0,0.02,-0.04), Vector3(-0.01,0.045,0.015), Vector3(0.03,0.07,0.02)]
	for i in range(pieces.size()):
		var piece := instance(jar, treat_mesh(), "Treat%d" % i, false)
		piece.position = pieces[i]
		piece.rotation = Vector3(0.3*i, 1.3*i, 0.2*i)
		treat_pieces.append(piece)
	instance(jar, jar_mesh(), "Jar", false)
	instance(jar, jar_lid_mesh(), "Lid")

func prop_triangles() -> Dictionary:
	return {
		"dryBag":triangles(bag_mesh(false)), "dryBagCrumpled":triangles(bag_mesh(true)),
		"wetStack":triangles(can_mesh())*cans.size(),
		"waterBottle":triangles(bottle_shell_mesh())+triangles(bottle_parts_mesh())+triangles(water_mesh()),
		"litterSack":triangles(sack_mesh(false)), "litterSackCrumpled":triangles(sack_mesh(true)),
		"treatJar":triangles(jar_mesh())+triangles(jar_lid_mesh())+triangles(treat_mesh())*treat_pieces.size(),
	}

# ---------------------------------------------------------------- placement

static func overlaps(a: Rect2, b: Rect2, padding: float) -> bool:
	return a.grow(padding).intersects(b)

## Finds floor spots beside each anchor: away from the room centre first, then
## along the wall, never over furniture, other bowls, door openings or the edge.
func place(items: Dictionary, room: String) -> void:
	var anchors := {}
	var blocked: Array[Rect2] = []
	for id in items:
		var v: Dictionary = items[id]
		if str(v.get("wall","floor")) != "floor":
			continue
		var product := str(v.get("product",""))
		var b: Dictionary = v.get("bounds",{})
		var w := float(b.get("w",1.0))
		var d := float(b.get("d",1.0))
		if product in ["food","water","litter"] and not anchors.has(product):
			anchors[product] = {"x":float(v.x), "z":float(v.z), "y":float(v.get("y",0)), "w":w, "d":d}
		if product != "rug":
			blocked.append(Rect2(float(v.x)-w/2, float(v.z)-d/2, w, d))
	blocked.append(Rect2(-6.2, -1.5, 1.6, 3.0))
	if room == "home":
		blocked.append(Rect2(-1.5, -6.2, 3.0, 1.6))
		blocked.append(Rect2(2.5, -6.2, 3.0, 1.6))
	for slot in ["litter", "water", "food", "treats"]:
		var node: Node3D = slots[slot]
		var anchor = anchors.get(ANCHOR[slot])
		if anchor == null and slot == "treats":
			anchor = anchors.get("water")
		node.set_meta("placed", false)
		if anchor == null:
			continue
		var h: float = HALF[slot]
		var outward := Vector2(signf(anchor.x) if absf(anchor.x) >= absf(anchor.z) else 0.0, 0.0 if absf(anchor.x) >= absf(anchor.z) else signf(anchor.z))
		if outward == Vector2.ZERO:
			outward = Vector2.RIGHT
		var side := Vector2(outward.y, outward.x)
		var along: float = (anchor.w if outward.x != 0 else anchor.d)*0.5
		var across: float = (anchor.d if outward.x != 0 else anchor.w)*0.5
		var center := Vector2(anchor.x, anchor.z)
		var candidates: Array[Vector2] = []
		for shift in [0.0, -0.5, 0.5, -0.9, 0.9]:
			candidates.append(center + outward*(along+h+0.06) + side*shift)
		var sides := [center + side*(across+h+0.06), center - side*(across+h+0.06)]
		sides.sort_custom(func(a, b): return a.length() > b.length())
		candidates.append_array(sides)
		for shift in [0.0, -0.6, 0.6]:
			candidates.append(center + outward*(along+h*3+0.12) + side*shift)
		for raw in candidates:
			# Near the open floor edge, slide the prop inwards rather than drop it.
			var limit := 5.8 - h
			var spot := Vector2(clampf(raw.x, -limit, limit), clampf(raw.y, -limit, limit))
			var rect := Rect2(spot.x-h, spot.y-h, h*2, h*2)
			if blocked.any(func(other): return overlaps(rect, other, 0.04)):
				continue
			blocked.append(rect)
			node.position = Vector3(spot.x, anchor.y, spot.y)*0.5
			node.rotation.y = FACING + {"food":-0.12, "treats":0.25, "water":0.1, "litter":-0.05}[slot]
			node.set_meta("placed", true)
			break

# ---------------------------------------------------------------- live update

static func fill_of(entry) -> float:
	if entry is Dictionary:
		return clampf(float(entry.get("fill",0.0)), 0.0, 1.0)
	return -1.0

## data: payload.pantry (Dictionary, may be empty). Called every frame; only
## updates these nodes in place.
func refresh(data: Dictionary, items: Dictionary, room: String, key: String, motion: bool, delta: float) -> void:
	visible = true
	elapsed += delta
	var frame := Engine.get_process_frames()
	var continuous := frame - last_frame <= 3
	last_frame = frame
	if key != placement_key:
		placement_key = key
		place(items, room)
	var food = data.get("food")
	var wet: bool = food is Dictionary and str(food.get("kind","dry")) == "wet"
	var values := {
		"dry": fill_of(food) if not wet else -1.0,
		"wet": fill_of(food) if wet else -1.0,
		"water": fill_of(data.get("water")),
		"litter": fill_of(data.get("litter")),
		"treats": maxf(float(data.get("treats",0)) if (data.get("treats") is float or data.get("treats") is int) else 0.0, 0.0),
	}
	# Treats count only while some pantry exists; an empty jar is still a jar.
	var slot_of := {"dry":"food", "wet":"food", "water":"water", "litter":"litter", "treats":"treats"}
	for prop in values:
		var value: float = values[prop]
		var shown: bool = value >= 0.0 and (prop != "treats" or data.has("treats"))
		var body: Node3D = bodies[prop]
		var previous: float = fills.get(prop, -1.0)
		if not shown:
			fills.erase(prop)
			body.visible = false
			anims.erase(prop)
			continue
		if continuous and motion:
			if previous < 0.0 or value > previous + 0.004:
				anims[prop] = {"kind":"pop", "t":0.0}
			elif value < previous - 0.004:
				anims[prop] = {"kind":"settle", "t":0.0}
		if not motion:
			anims.erase(prop)
		fills[prop] = value
		body.visible = true
		apply_fill(prop, body, value, data)
		animate(prop, body, delta)
	for slot in slots:
		var node: Node3D = slots[slot]
		var any := false
		var low := false
		for prop in slot_of:
			if slot_of[prop] == slot and bodies[prop].visible:
				any = true
				low = low or (prop != "treats" and values[prop] < LOW)
		node.visible = any and bool(node.get_meta("placed", false))
		var bubble: Label3D = bubbles[slot]
		bubble.visible = node.visible and low
		var top: float = {"food":0.34 if bodies.wet.visible else 0.58, "water":0.66, "litter":0.56, "treats":0.4}[slot]
		if low and slot in ["food","litter"] and not bodies.wet.visible:
			top = 0.42  # crumpled bag sits low; keep the "!" just above it
		bubble.position.y = top
		var pulse := 1.0 + 0.12*sin(elapsed*4.0) if motion else 1.0
		bubble.scale = Vector3.ONE*pulse

func apply_fill(prop: String, body: Node3D, f: float, data: Dictionary) -> void:
	var low := f < LOW
	match prop:
		"dry":
			var bag: MeshInstance3D = body.get_node("Bag")
			bag.mesh = bag_mesh(low)
			bag.set_surface_override_material(1, tint(str(data.food.get("color","")), "#d9825b"))
			body.set_meta("base", Vector3.ONE if low else Vector3(lerpf(0.86,1.0,f), lerpf(0.62,1.0,f), lerpf(0.72,1.06,f)))
		"wet":
			var count := clampi(ceili(f*6.0), 1, 6)
			var label := tint(str(data.food.get("color","")), "#d9825b")
			for i in range(cans.size()):
				cans[i].visible = i < count
				cans[i].set_surface_override_material(1, label)
			body.set_meta("base", Vector3.ONE)
		"water":
			water_level.visible = f > 0.01
			water_level.scale.y = maxf(f*0.32, 0.001)
			body.set_meta("base", Vector3.ONE)
		"litter":
			var sack: MeshInstance3D = body.get_node("Sack")
			sack.mesh = sack_mesh(low)
			sack.set_surface_override_material(0, tint(str(data.litter.get("color","")), "#9bb7a4"))
			body.set_meta("base", Vector3.ONE if low else Vector3(lerpf(0.86,1.0,f), lerpf(0.58,1.0,f), lerpf(0.82,1.04,f)))
		"treats":
			var count := clampi(int(f), 0, treat_pieces.size())
			for i in range(treat_pieces.size()):
				treat_pieces[i].visible = i < count
			body.set_meta("base", Vector3.ONE)

func animate(prop: String, body: Node3D, delta: float) -> void:
	var base: Vector3 = body.get_meta("base", Vector3.ONE)
	body.position = Vector3.ZERO
	if not anims.has(prop):
		body.scale = base
		return
	var anim: Dictionary = anims[prop]
	anim.t += delta
	var duration := 0.45 if anim.kind == "pop" else 0.35
	var k := clampf(anim.t/duration, 0.0, 1.0)
	var wave := sin(k*PI)
	if anim.kind == "pop":
		var grow := lerpf(0.55, 1.0, minf(k*2.5, 1.0))
		body.scale = base*(grow + 0.16*wave*(1.0-k))
		body.position.y = 0.06*wave*(1.0-k)
	else:
		body.scale = base*Vector3(1.0+0.05*wave, 1.0-0.09*wave, 1.0+0.05*wave)
	if k >= 1.0:
		anims.erase(prop)
		body.scale = base
		body.position = Vector3.ZERO
