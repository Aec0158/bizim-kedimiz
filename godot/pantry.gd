extends Node3D
## Kiler storage: every pantry product lives in one place, the kitchen. Wet food
## and the cold treats sit in the fridge; dry food, water, litter and the dry
## treats sit on the shelves of a pantry cabinet (kiler dolabı) beside it.
##
## - The kitchen's fridge furniture item is the fridge (`attach_fridge` is called
##   from integrated.gd make_item). When the kitchen has none, the web sends a
##   spot and a fridge is drawn here as well. The cabinet spot also comes from the
##   web (src/pantryStorage.js), so this node never decides placement itself.
## - Products are MultiMesh instances (one draw call per product shape) with the
##   variety colour in INSTANCE_CUSTOM; amounts show as pack count and fill.
## - Doors swing on a hinge pivot (Tween) with a soft interior glow and light
##   while open. `pantry.open` ('fridge' | 'pantry' | '') is web state.
## - A tap on a drawn unit hits a collider of kind "storage" (id fridge/pantry);
##   integrated.gd forwards it like any other kind: {action:'storage', id}.
##
## Every mesh is an original low-poly mesh built here (no third-party assets).
## Meshes and materials are generated once and shared. `refresh` runs every
## frame but only rebuilds instances when the contents change; it never touches
## the room geometry, so stock changes never rebuild a room.

const LOW := 0.15
const OPEN_ANGLE := 1.9
const FRIDGE_SIZE := Vector3(0.7, 1.4, 0.65)
const PANTRY_SIZE := Vector3(1.3, 1.3, 0.5)
## Content shelves per unit: base y, free height, x range (local, nominal size).
const SHELVES := {
	"fridge": [Vector3(0.082, 0.28, 0.31), Vector3(0.378, 0.27, 0.31), Vector3(0.668, 0.26, 0.31)],
	"pantry": [Vector3(0.06, 0.32, 0.6), Vector3(0.4, 0.3, 0.6), Vector3(0.72, 0.26, 0.6), Vector3(1.0, 0.25, 0.6)],
}
## Which shelves a product type tries, in order.
const ACCEPT := {
	"fridge": {"wet":[0, 1, 2], "snack":[2, 1, 0]},
	"pantry": {"litter":[0, 1], "water":[1, 0, 2], "dry":[2, 3, 1, 0], "snack":[3, 2, 1]},
}
## Product shapes: footprint width and height (nominal, already scaled) and scale.
const SHAPES := {
	"bag": {"w":0.2, "scale":0.62}, "sack": {"w":0.26, "scale":0.68}, "bottle": {"w":0.165, "scale":0.6},
	"jar": {"w":0.19, "scale":0.95}, "cans": {"w":0.12, "scale":1.0}, "tub": {"w":0.12, "scale":1.2},
	"pot": {"w":0.13, "scale":1.2}, "slice": {"w":0.12, "scale":1.2},
}
const CAN_H := 0.063
const PIECES := [Vector3(-0.035,0.02,0.02), Vector3(0.035,0.02,-0.015), Vector3(0.0,0.02,-0.04), Vector3(-0.01,0.045,0.015), Vector3(0.03,0.07,0.02), Vector3(-0.03,0.09,-0.01)]

static var meshes := {}
static var materials := {}

var units := {}        # "pantry" / "fridge" (virtual) -> unit Node3D
var spot_key := ""
var elapsed := 0.0

func _init() -> void:
	name = "Pantry"

# ---------------------------------------------------------------- materials

static func shared_material(key: String) -> Material:
	if materials.has(key):
		return materials[key]
	var m: Material
	match key:
		"vc":
			var s := StandardMaterial3D.new()
			s.vertex_color_use_as_albedo = true
			s.roughness = 0.8
			m = s
		"glass":
			var s := StandardMaterial3D.new()
			s.albedo_color = Color(0.86, 0.95, 1.0, 0.3)
			s.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			s.roughness = 0.15
			s.render_priority = 1
			m = s
		"water":
			var s := StandardMaterial3D.new()
			s.albedo_color = Color(0.25, 0.62, 0.92, 0.7)
			s.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			s.roughness = 0.2
			m = s
		"instanced":
			# Vertex colour, with the parts whose vertex alpha is 0 tinted by the
			# instance's variety colour (MultiMesh custom data, linear).
			var shader := Shader.new()
			shader.code = "shader_type spatial;\nvarying vec3 tint;\nvoid vertex(){tint=INSTANCE_CUSTOM.rgb;}\nvoid fragment(){ALBEDO=mix(COLOR.rgb,COLOR.rgb*tint,1.0-COLOR.a);ROUGHNESS=0.75;}\n"
			var s := ShaderMaterial.new()
			s.shader = shader
			m = s
	materials[key] = m
	return m

## Same rule for a whole unit body: vertex alpha 0 takes the furniture colour.
static func painted(color: Color) -> Material:
	var key := "painted:" + color.to_html(false)
	if not materials.has(key):
		if not materials.has("painted_shader"):
			var shader := Shader.new()
			shader.code = "shader_type spatial;\nuniform vec4 paint:source_color=vec4(1.0);\nvoid fragment(){ALBEDO=mix(COLOR.rgb,COLOR.rgb*paint.rgb,1.0-COLOR.a);ROUGHNESS=0.6;}\n"
			materials["painted_shader"] = shader
		var m := ShaderMaterial.new()
		m.shader = materials["painted_shader"]
		m.set_shader_parameter("paint", color)
		materials[key] = m
	return materials[key]

## Per unit (not shared): the interior lining glows while the door is open.
static func liner_material() -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.roughness = 0.5
	m.emission_enabled = true
	m.emission = Color("fff4dc")
	m.emission_energy_multiplier = 0.0
	return m

const PAINT := Color(1, 1, 1, 0)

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


static func cached(key: String, build: Callable) -> ArrayMesh:
	if not meshes.has(key):
		var mesh := ArrayMesh.new()
		var st := new_tool()
		var material: Material = build.call(st)
		finish(st, mesh, material)
		meshes[key] = mesh
	return meshes[key]

# ---------------------------------------------------------------- products
# Origin at the bottom centre, labelled front towards +z. Vertex alpha 0 = tinted.

## Dry-food bag; the label band takes the variety colour.
static func bag_mesh(crumpled: bool) -> ArrayMesh:
	return cached("bag_crumpled" if crumpled else "bag", func(st: SurfaceTool) -> Material:
		var W := 0.3
		var D := 0.17
		var H := 0.24 if crumpled else 0.4
		var j := 0.012 if crumpled else 0.0
		var levels := [Vector4(0.92*W,0.78*D,0,0), Vector4(1.0*W,0.98*D,0.05*H,j*0.5), Vector4(1.03*W,1.04*D,0.3*H,j), Vector4(1.03*W,1.04*D,0.66*H,j), Vector4(0.98*W,(0.9 if crumpled else 0.62)*D,0.86*H,j*1.4), Vector4(0.95*W,(0.5 if crumpled else 0.16)*D,0.94*H,j)]
		var cream := Color("f1e3c8")
		loft(st, levels, 0, 2, 10, 4.0, cream)
		loft(st, levels, 2, 3, 10, 4.0, PAINT)
		loft(st, levels, 3, 5, 10, 4.0, cream)
		loft_cap(st, levels[0], 0, 10, 4.0, cream.darkened(0.2), false)
		loft_cap(st, levels[5], 5, 10, 4.0, cream.darkened(0.05), true)
		var flap := Transform3D(Basis(Vector3.RIGHT, -1.1 if crumpled else -0.55), Vector3(0, 0.95*H, 0.012))
		box(st, flap*Transform3D(Basis.IDENTITY, Vector3(0, 0.03, 0)), Vector3(0.93*W, 0.065, 0.022), cream.darkened(0.08))
		if not crumpled:
			var front := 1.04*D*0.5*pow(sin(PI/2 - PI/10), 2.0/4.0) + 0.002
			cat_face(st, Vector3(0, 0.48*H, front), 0.042)
		return shared_material("instanced"))

## Litter sack with a tied top; the sack takes the variety colour.
static func sack_mesh(crumpled: bool) -> ArrayMesh:
	return cached("sack_crumpled" if crumpled else "sack", func(st: SurfaceTool) -> Material:
		var W := 0.36
		var D := 0.24
		var H := 0.22 if crumpled else 0.4
		var j := 0.014 if crumpled else 0.0
		var levels := [Vector4(0.86*W,0.8*D,0,0), Vector4(1.0*W,0.96*D,0.05*H,j*0.5), Vector4(1.04*W,1.04*D,0.3*H,j), Vector4(1.04*W,1.04*D,0.62*H,j), Vector4(0.9*W,0.86*D,0.8*H,j), Vector4(0.34*W,0.3*D,0.9*H,j*0.5), Vector4(0.24*W,0.22*D,0.93*H,0), Vector4(0.5*W,0.42*D,1.0*H,j)]
		loft(st, levels, 0, 2, 10, 2.6, PAINT)
		loft(st, levels, 2, 3, 10, 2.6, Color("fbf6ec"))
		loft(st, levels, 3, 7, 10, 2.6, PAINT)
		loft_cap(st, levels[0], 0, 10, 2.6, Color(0.8,0.8,0.8,0), false)
		loft_cap(st, levels[7], 7, 10, 2.6, Color(0.85,0.85,0.85,0), true)
		lathe(st, [Vector2(0.135*W, 0.9*H), Vector2(0.125*W, 0.94*H)], 8, Color("6d5a4b"), false, false)
		if not crumpled:
			var front := 1.04*D*0.5*pow(sin(PI/2 - PI/10), 2.0/2.6) + 0.002
			paw(st, Vector3(0, 0.46*H, front), 0.045, Color("6d5a4b"))
		return shared_material("instanced"))

## Wet-food can; the label takes the variety colour.
static func can_mesh() -> ArrayMesh:
	return cached("can", func(st: SurfaceTool) -> Material:
		var metal := Color("c9ccd1")
		lathe(st, [Vector2(0.05,0), Vector2(0.056,0.006)], 10, metal, true, false)
		lathe(st, [Vector2(0.056,0.006), Vector2(0.056,0.056)], 10, PAINT, false, false)
		lathe(st, [Vector2(0.056,0.056), Vector2(0.054,0.062)], 10, metal, false, true)
		disc(st, Vector3(0, 0.03, 0.0565), Vector2(0.018, 0.014), 6, Color("fff7ea"))
		return shared_material("instanced"))

static func bottle_shell_mesh() -> ArrayMesh:
	return cached("bottle", func(st: SurfaceTool) -> Material:
		lathe(st, [Vector2(0.11,0), Vector2(0.13,0.02), Vector2(0.13,0.08), Vector2(0.123,0.1), Vector2(0.13,0.12), Vector2(0.13,0.27), Vector2(0.123,0.29), Vector2(0.13,0.31), Vector2(0.128,0.34), Vector2(0.075,0.4), Vector2(0.045,0.42), Vector2(0.045,0.45)], 10, Color.WHITE, true, false)
		return shared_material("glass"))

## Cap and label band; the band takes the variety colour.
static func bottle_parts_mesh() -> ArrayMesh:
	return cached("bottle_parts", func(st: SurfaceTool) -> Material:
		lathe(st, [Vector2(0.052,0.44), Vector2(0.052,0.485)], 10, Color("2f7fc4"), false, true)
		lathe(st, [Vector2(0.1335,0.15), Vector2(0.1335,0.235)], 10, PAINT, false, false)
		lathe(st, [Vector2(0.1345,0.175), Vector2(0.1345,0.205)], 10, Color("2f86c8"), false, false)
		return shared_material("instanced"))

## Unit-height water column; scaled in Y by fill.
static func water_mesh() -> ArrayMesh:
	return cached("water", func(st: SurfaceTool) -> Material:
		lathe(st, [Vector2(0.118,0), Vector2(0.118,1)], 10, Color.WHITE, true, true)
		return shared_material("water"))

static func jar_mesh() -> ArrayMesh:
	return cached("jar", func(st: SurfaceTool) -> Material:
		lathe(st, [Vector2(0.085,0), Vector2(0.095,0.02), Vector2(0.095,0.17), Vector2(0.078,0.195), Vector2(0.072,0.205)], 10, Color.WHITE, true, false)
		return shared_material("glass"))

static func jar_lid_mesh() -> ArrayMesh:
	return cached("jar_lid", func(st: SurfaceTool) -> Material:
		lathe(st, [Vector2(0.08,0.2), Vector2(0.082,0.24)], 10, PAINT, true, true)
		lathe(st, [Vector2(0.025,0.24), Vector2(0.02,0.262)], 8, Color("f3d9b5"), false, true)
		return shared_material("instanced"))

## A fish-shaped treat piece in the variety colour.
static func treat_mesh() -> ArrayMesh:
	return cached("treat", func(st: SurfaceTool) -> Material:
		var body := Transform3D(Basis(Vector3.BACK, PI/2).scaled(Vector3(1, 1, 0.6)), Vector3.ZERO)
		var tmp := new_tool()
		lathe(tmp, [Vector2(0.0,-0.032), Vector2(0.016,-0.018), Vector2(0.02,0.0), Vector2(0.013,0.02), Vector2(0.0,0.03)], 6, PAINT, false, false)
		var arrays := tmp.commit_to_arrays()
		st.set_color(PAINT)
		st.set_smooth_group(0)
		for v in arrays[Mesh.ARRAY_VERTEX]:
			st.add_vertex(body*v)
		st.set_smooth_group(-1)
		st.set_color(Color(0.85, 0.85, 0.85, 0))
		var t := Vector3(-0.032, 0, 0)
		tri(st, t, t+Vector3(-0.02, 0.016, 0), t+Vector3(-0.02, -0.016, 0))
		tri(st, t, t+Vector3(-0.02, -0.016, 0), t+Vector3(-0.02, 0.016, 0))
		return shared_material("instanced"))

## Cream treat tub (Krema Ödül): white cup, tinted lid.
static func tub_mesh() -> ArrayMesh:
	return cached("tub", func(st: SurfaceTool) -> Material:
		lathe(st, [Vector2(0.036,0), Vector2(0.044,0.05)], 10, Color("fffaf0"), true, false)
		lathe(st, [Vector2(0.047,0.05), Vector2(0.047,0.064)], 10, PAINT, false, true)
		disc(st, Vector3(0, 0.026, 0.041), Vector2(0.018, 0.012), 6, Color("e48b8b"))
		return shared_material("instanced"))

## Fresh catnip in a small pot: terracotta pot, tinted leaves.
static func pot_mesh() -> ArrayMesh:
	return cached("pot", func(st: SurfaceTool) -> Material:
		lathe(st, [Vector2(0.034,0), Vector2(0.045,0.06), Vector2(0.049,0.064), Vector2(0.049,0.072)], 8, Color("c97a55"), true, true)
		for i in range(6):
			var a := TAU*i/6.0
			var leaf := Transform3D(Basis(Vector3.UP, a)*Basis(Vector3.RIGHT, -0.35), Vector3(cos(a)*0.012, 0.11, sin(a)*0.012))
			box(st, leaf, Vector3(0.03, 0.085, 0.006), PAINT)
		return shared_material("instanced"))

## A slice of cat cake: sponge wedge, tinted frosting, cherry.
static func slice_mesh() -> ArrayMesh:
	return cached("slice", func(st: SurfaceTool) -> Material:
		var sponge := Color("f6dfb4")
		var a := Vector3(0, 0, -0.045)
		var b := Vector3(-0.045, 0, 0.04)
		var c := Vector3(0.045, 0, 0.04)
		var up := Vector3(0, 0.04, 0)
		var top := Vector3(0, 0.055, 0)
		st.set_color(sponge)
		quad(st, b+up, c+up, c, b)        # front
		quad(st, a+up, b+up, b, a)        # left
		quad(st, c+up, a+up, a, c)        # right
		st.set_color(PAINT)
		tri(st, a+top, c+top, b+top)
		quad(st, b+top, c+top, c+up, b+up)
		quad(st, a+top, b+top, b+up, a+up)
		quad(st, c+top, a+top, a+up, c+up)
		lathe(st, [Vector2(0.0,0.055), Vector2(0.012,0.062), Vector2(0.0,0.075)], 6, Color("d64553"), false, false, Vector3(0, 0, 0.01))
		return shared_material("instanced"))

static func triangles(mesh: Mesh) -> int:
	var count := 0
	for s in range(mesh.get_surface_count()):
		var n: int = mesh.surface_get_array_index_len(s)
		count += (n if n > 0 else mesh.surface_get_array_len(s))/3
	return count

static func prop_triangles() -> Dictionary:
	return {
		"bag":triangles(bag_mesh(false)), "bagLow":triangles(bag_mesh(true)), "sack":triangles(sack_mesh(false)), "sackLow":triangles(sack_mesh(true)),
		"can":triangles(can_mesh()), "bottle":triangles(bottle_shell_mesh())+triangles(bottle_parts_mesh())+triangles(water_mesh()),
		"jar":triangles(jar_mesh())+triangles(jar_lid_mesh())+triangles(treat_mesh())*PIECES.size(),
		"tub":triangles(tub_mesh()), "pot":triangles(pot_mesh()), "slice":triangles(slice_mesh()),
		"fridge":triangles(fridge_body_mesh())+triangles(fridge_door_mesh())+triangles(fridge_liner_mesh()),
		"cabinet":triangles(cabinet_body_mesh())+triangles(cabinet_door_mesh(false))*2+triangles(cabinet_liner_mesh()),
	}

# ---------------------------------------------------------------- furniture
# Nominal sizes (FRIDGE_SIZE, PANTRY_SIZE); origin at the bottom centre, front +z.

static func fridge_body_mesh() -> ArrayMesh:
	return cached("fridge_body", func(st: SurfaceTool) -> Material:
		var s := FRIDGE_SIZE
		var t := 0.03
		var I := Transform3D.IDENTITY
		box(st, I.translated(Vector3(-s.x/2+t/2, s.y/2, 0)), Vector3(t, s.y, s.z), PAINT)
		box(st, I.translated(Vector3(s.x/2-t/2, s.y/2, 0)), Vector3(t, s.y, s.z), PAINT)
		box(st, I.translated(Vector3(0, s.y-t/2, 0)), Vector3(s.x, t, s.z), PAINT)
		box(st, I.translated(Vector3(0, s.y/2, -s.z/2+t/2)), Vector3(s.x, s.y, t), PAINT)
		box(st, I.translated(Vector3(0, 0.035, -0.02)), Vector3(s.x-0.02, 0.07, s.z-0.04), Color("8d8a86"))
		box(st, I.translated(Vector3(0, 0.955, 0)), Vector3(s.x-2*t, 0.03, s.z-t), PAINT)
		# Closed freezer door with its handle, a paw magnet and a little note.
		box(st, I.translated(Vector3(0, 1.178, s.z/2+0.02)), Vector3(s.x-0.01, 0.425, 0.04), PAINT)
		box(st, I.translated(Vector3(s.x/2-0.07, 1.06, s.z/2+0.055)), Vector3(0.024, 0.15, 0.026), Color("c8ccd0"))
		paw(st, Vector3(-0.17, 1.24, s.z/2+0.041), 0.04, Color("e48b8b"))
		box(st, I.translated(Vector3(0.02, 1.2, s.z/2+0.041)), Vector3(0.12, 0.14, 0.002), Color("fff6c9"))
		return painted(Color.WHITE))

static func fridge_liner_mesh() -> ArrayMesh:
	return cached("fridge_liner", func(st: SurfaceTool) -> Material:
		var s := FRIDGE_SIZE
		var t := 0.03
		var I := Transform3D.IDENTITY
		var w := s.x-2*t
		box(st, I.translated(Vector3(0, 0.51, -s.z/2+t+0.004)), Vector3(w, 0.89, 0.008), Color.WHITE)
		box(st, I.translated(Vector3(0, 0.072, 0)), Vector3(w, 0.02, s.z-t), Color.WHITE)
		for y in [0.37, 0.66]:
			box(st, I.translated(Vector3(0, y, -0.01)), Vector3(w, 0.012, s.z-t-0.06), Color("dcecf2"))
		box(st, I.translated(Vector3(0, 0.925, 0)), Vector3(w, 0.03, s.z-t), Color.WHITE)
		return shared_material("vc"))

## Main door; the hinge is at its left edge (x = 0). Inside: two door bins.
static func fridge_door_mesh() -> ArrayMesh:
	return cached("fridge_door", func(st: SurfaceTool) -> Material:
		var s := FRIDGE_SIZE
		var I := Transform3D.IDENTITY
		box(st, I.translated(Vector3(s.x/2, 0.505, 0.022)), Vector3(s.x, 0.89, 0.044), PAINT)
		box(st, I.translated(Vector3(s.x/2, 0.505, -0.004)), Vector3(s.x-0.04, 0.85, 0.008), Color("e7e3da"))
		box(st, I.translated(Vector3(s.x-0.07, 0.74, 0.058)), Vector3(0.024, 0.24, 0.026), Color("c8ccd0"))
		for y in [0.28, 0.58]:
			box(st, I.translated(Vector3(s.x/2, y, -0.035)), Vector3(s.x-0.12, 0.06, 0.05), Color("eef3f5"))
		lathe(st, [Vector2(0.02,0.6), Vector2(0.02,0.7), Vector2(0.01,0.72)], 6, Color("fffdf8"), false, true, Vector3(0.18, 0, -0.035))
		lathe(st, [Vector2(0.018,0.6), Vector2(0.018,0.68)], 6, Color("f7c66a"), false, true, Vector3(0.24, 0, -0.035))
		return painted(Color.WHITE))

static func cabinet_body_mesh() -> ArrayMesh:
	return cached("cabinet_body", func(st: SurfaceTool) -> Material:
		var s := PANTRY_SIZE
		var t := 0.03
		var I := Transform3D.IDENTITY
		var wood := Color("c49466")
		var light := Color("e2bd8d")
		box(st, I.translated(Vector3(-s.x/2+t/2, s.y/2, 0)), Vector3(t, s.y, s.z), wood)
		box(st, I.translated(Vector3(s.x/2-t/2, s.y/2, 0)), Vector3(t, s.y, s.z), wood)
		box(st, I.translated(Vector3(0, s.y-0.0125, 0.01)), Vector3(s.x+0.04, 0.025, s.z+0.03), light)
		box(st, I.translated(Vector3(0, 0.02, -0.01)), Vector3(s.x-0.02, 0.04, s.z-0.03), Color("8a6446"))
		for y in [0.06, 0.4, 0.72, 1.0]:
			box(st, I.translated(Vector3(0, y-0.01, 0)), Vector3(s.x-2*t, 0.02, s.z-t), light)
		return shared_material("vc"))

static func cabinet_liner_mesh() -> ArrayMesh:
	return cached("cabinet_liner", func(st: SurfaceTool) -> Material:
		var s := PANTRY_SIZE
		box(st, Transform3D.IDENTITY.translated(Vector3(0, s.y/2, -s.z/2+0.01)), Vector3(s.x-0.04, s.y-0.04, 0.02), Color("efdcc0"))
		return shared_material("vc"))

## One lattice door (frame and rails at the shelf lines); the hinge is at x = 0
## and the door extends towards +x (left door) or -x (right door).
static func cabinet_door_mesh(right: bool) -> ArrayMesh:
	return cached("cabinet_door_r" if right else "cabinet_door_l", func(st: SurfaceTool) -> Material:
		var s := PANTRY_SIZE
		var w := s.x/2 - 0.006
		var side := -1.0 if right else 1.0
		var h0 := 0.045
		var h1 := s.y - 0.03
		var wood := Color("b5825a")
		var I := Transform3D.IDENTITY
		var bar := 0.04
		for x in [bar/2, w-bar/2]:
			box(st, I.translated(Vector3(side*x, (h0+h1)/2, 0.016)), Vector3(bar, h1-h0, 0.03), wood)
		for y in [h0+bar/2, 0.4, 0.72, 1.0, h1-bar/2]:
			box(st, I.translated(Vector3(side*w/2, y, 0.016)), Vector3(w, 0.03 if y in [0.4, 0.72, 1.0] else bar, 0.026), wood)
		box(st, I.translated(Vector3(side*(w-0.06), 0.62, 0.04)), Vector3(0.03, 0.09, 0.025), Color("e0b45a"))
		return shared_material("vc"))

# ---------------------------------------------------------------- units

static func mesh_node(parent: Node3D, mesh: Mesh, node_name: String, shadow := true) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	node.name = node_name
	node.mesh = mesh
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(node)
	return node

## A storage unit at nominal size: body, glowing liner, hinged door(s), product
## instances, an interior light and a low-stock "!". kind: "fridge" | "pantry".
static func make_unit(kind: String, color := Color("f0eadc")) -> Node3D:
	var unit := Node3D.new()
	unit.name = "Fridge" if kind == "fridge" else "Cabinet"
	unit.set_meta("kind", kind)
	unit.set_meta("open", false)
	var size: Vector3 = FRIDGE_SIZE if kind == "fridge" else PANTRY_SIZE
	var hinges: Array[Node3D] = []
	if kind == "fridge":
		var body := mesh_node(unit, fridge_body_mesh(), "Body")
		body.material_override = painted(color)
		var liner := mesh_node(unit, fridge_liner_mesh(), "Liner", false)
		liner.material_override = liner_material()
		var hinge := Node3D.new()
		hinge.name = "Hinge"
		hinge.position = Vector3(-size.x/2, 0, size.z/2)
		unit.add_child(hinge)
		var door := mesh_node(hinge, fridge_door_mesh(), "Door")
		door.material_override = painted(color)
		hinges.append(hinge)
	else:
		mesh_node(unit, cabinet_body_mesh(), "Body")
		var liner := mesh_node(unit, cabinet_liner_mesh(), "Liner", false)
		liner.material_override = liner_material()
		for right in [false, true]:
			var hinge := Node3D.new()
			hinge.name = "HingeR" if right else "HingeL"
			hinge.position = Vector3((1 if right else -1)*size.x/2, 0, size.z/2)
			unit.add_child(hinge)
			mesh_node(hinge, cabinet_door_mesh(right), "Door")
			hinges.append(hinge)
		var label := Label3D.new()
		label.name = "Sign"
		label.text = "Kiler"
		label.font_size = 40
		label.pixel_size = 0.003
		label.outline_size = 10
		label.modulate = Color("5b4537")
		label.outline_modulate = Color("fff3e0")
		label.position = Vector3(0, size.y + 0.07, size.z/2)
		unit.add_child(label)
	unit.set_meta("hinges", hinges)
	var contents := Node3D.new()
	contents.name = "Contents"
	unit.add_child(contents)
	var light := OmniLight3D.new()
	light.name = "Light"
	light.position = Vector3(0, size.y*(0.62 if kind == "fridge" else 0.75), 0.05)
	light.light_color = Color("fff1d8")
	light.omni_range = 0.9 if kind == "fridge" else 1.1
	light.light_energy = 0.0
	light.shadow_enabled = false
	light.visible = false
	unit.add_child(light)
	var bubble := Label3D.new()
	bubble.name = "Low"
	bubble.text = "!"
	bubble.font_size = 80
	bubble.pixel_size = 0.0034
	bubble.outline_size = 22
	bubble.modulate = Color("e46f35")
	bubble.outline_modulate = Color("fff6e8")
	bubble.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	bubble.position = Vector3(size.x*0.3, size.y + 0.2, 0)
	bubble.visible = false
	unit.add_child(bubble)
	return unit

## Called by integrated.gd make_item for the fridge furniture item.
static func attach_fridge(root: Node3D, size: Vector3, color: Color) -> Node3D:
	var unit := make_unit("fridge", color)
	unit.scale = Vector3(size.x/FRIDGE_SIZE.x, size.y/FRIDGE_SIZE.y, size.z/FRIDGE_SIZE.z)
	root.add_child(unit)
	return unit

static func door_targets(unit: Node3D, open: bool) -> Array:
	if unit.get_meta("kind") == "fridge":
		return [-OPEN_ANGLE if open else 0.0]
	return [-OPEN_ANGLE*0.92 if open else 0.0, OPEN_ANGLE*0.92 if open else 0.0]

## Opens or closes the door(s): a Tween with a small overshoot on the hinge,
## the liner glow and the light together. Without motion it snaps.
static func set_open(unit: Node3D, open: bool, motion: bool) -> void:
	if bool(unit.get_meta("open", false)) == open:
		return
	unit.set_meta("open", open)
	var hinges: Array = unit.get_meta("hinges")
	var targets := door_targets(unit, open)
	var light: OmniLight3D = unit.get_node("Light")
	var liner: StandardMaterial3D = unit.get_node("Liner").material_override
	var energy := 0.45 if open else 0.0
	var glow := 0.22 if open else 0.0
	var previous = unit.get_meta("tween") if unit.has_meta("tween") else null
	if previous is Tween and previous.is_valid():
		previous.kill()
	if open:
		light.visible = true
	if not motion or not unit.is_inside_tree():
		for i in range(hinges.size()):
			hinges[i].rotation.y = targets[i]
		light.light_energy = energy
		light.visible = open
		liner.emission_energy_multiplier = glow
		return
	var tween := unit.create_tween().set_parallel(true)
	var duration := 0.5 if open else 0.32
	for i in range(hinges.size()):
		tween.tween_property(hinges[i], "rotation:y", targets[i], duration).set_trans(Tween.TRANS_BACK if open else Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT if open else Tween.EASE_IN_OUT)
	tween.tween_property(light, "light_energy", energy, duration*0.8)
	tween.tween_property(liner, "emission_energy_multiplier", glow, duration*0.8)
	if not open:
		tween.chain().tween_callback(func(): light.visible = false)
	unit.set_meta("tween", tween)

static func is_open(unit: Node3D) -> bool:
	return bool(unit.get_meta("open", false))

static func door_angle(unit: Node3D) -> float:
	return (unit.get_meta("hinges") as Array)[0].rotation.y

# ---------------------------------------------------------------- contents

static func type_of(variety: String) -> String:
	for t in ["dry", "wet", "snack", "water", "litter"]:
		if variety.begins_with(t):
			return t
	return ""

static func shape_of(kind: String, variety: String) -> String:
	match type_of(variety):
		"dry": return "bag"
		"wet": return "cans"
		"water": return "bottle"
		"litter": return "sack"
		"snack":
			if kind == "pantry":
				return "jar"
			return {"snackKediOtu":"pot", "snackKek":"slice"}.get(variety, "tub")
	return ""

static func linear(hex: String) -> Color:
	var c := Color.html(hex) if Color.html_is_valid(hex) else Color("d9825b")
	return c.srgb_to_linear()

## entries: [[variety, color, count, fill], ...] -> list of packs placed on shelves.
## Every variety gets its first pack before any variety gets a second one.
static func layout_packs(kind: String, entries: Array) -> Array:
	var shelves: Array = SHELVES[kind]
	var used := []
	for s in shelves:
		used.append(0.0)
	var placed := []   # {entry, k, shelf, shape, tint, fill, cans}
	var wanted := []
	for e in entries:
		if not (e is Array) or e.size() < 4:
			wanted.append(0)
			continue
		var shape := shape_of(kind, str(e[0]))
		var count := clampi(int(e[2]), 0, 6)
		wanted.append(0 if shape == "" else (ceili(count/3.0) if shape == "cans" else (1 if shape == "jar" else count)))
	var pass_index := 0
	var progress := true
	while progress:
		progress = false
		for i in range(entries.size()):
			if pass_index >= wanted[i]:
				continue
			var e: Array = entries[i]
			var variety := str(e[0])
			var shape := shape_of(kind, variety)
			var width: float = SHAPES[shape].w
			var accept: Array = ACCEPT[kind].get(type_of(variety), [])
			for s in accept:
				var shelf: Vector3 = shelves[s]
				if used[s] + width <= shelf.z*2 + 0.001:
					used[s] += width
					var count := clampi(int(e[2]), 0, 6)
					var cans := clampi(count - pass_index*3, 0, 3) if shape == "cans" else 0
					placed.append({"entry":i, "k":pass_index, "shelf":s, "shape":shape, "tint":linear(str(e[1])), "fill":clampf(float(e[3]), 0.0, 1.0), "count":count, "cans":cans, "last":pass_index == wanted[i]-1})
					progress = true
					break
		pass_index += 1
	# Left to right per shelf in catalogue order; extra packs stay beside their first.
	placed.sort_custom(func(a, b): return a.entry < b.entry or (a.entry == b.entry and a.k < b.k))
	var cursor := []
	for s in shelves:
		cursor.append(0.0)
	for p in placed:
		var shelf: Vector3 = shelves[p.shelf]
		var slack: float = shelf.z*2 - used[p.shelf]
		var width: float = SHAPES[p.shape].w
		p["x"] = -shelf.z + slack/2 + cursor[p.shelf] + width/2
		p["y"] = shelf.x
		cursor[p.shelf] += width
	return placed

## Rebuilds the product instances of a unit when its entries change.
static func fill(unit: Node3D, entries: Array) -> void:
	if unit.has_meta("entries") and unit.get_meta("entries") == entries:
		return
	unit.set_meta("entries", entries.duplicate(true))
	var kind: String = unit.get_meta("kind")
	var batches := {}  # key -> [mesh, [Transform3D], [Color]]
	var add := func(key: String, mesh: Mesh, xf: Transform3D, tint: Color) -> void:
		if not batches.has(key):
			batches[key] = [mesh, [], []]
		batches[key][1].append(xf)
		batches[key][2].append(tint)
	var z := 0.04 if kind == "fridge" else 0.0
	var index := 0
	for p in layout_packs(kind, entries):
		index += 1
		var sc: float = SHAPES[p.shape].scale
		var f: float = p.fill if p.last else 1.0
		var low: bool = f < LOW
		var turn := Basis(Vector3.UP, sin(index*2.3)*0.12)
		var at := Vector3(p.x, p.y, z + sin(index*1.7)*0.012)
		match p.shape:
			"bag":
				var grow := Vector3.ONE if low else Vector3(lerpf(0.86,1.0,f), lerpf(0.62,1.0,f), lerpf(0.72,1.06,f))
				add.call("bag_low" if low else "bag", bag_mesh(low), Transform3D(turn.scaled(grow*sc), at), p.tint)
			"sack":
				var grow := Vector3.ONE if low else Vector3(lerpf(0.86,1.0,f), lerpf(0.58,1.0,f), lerpf(0.82,1.04,f))
				add.call("sack_low" if low else "sack", sack_mesh(low), Transform3D(turn.scaled(grow*sc), at), p.tint)
			"bottle":
				var xf := Transform3D(turn.scaled(Vector3.ONE*sc), at)
				add.call("bottle_glass", bottle_shell_mesh(), xf, Color.WHITE)
				add.call("bottle_parts", bottle_parts_mesh(), xf, p.tint)
				if f > 0.01:
					add.call("water", water_mesh(), xf*Transform3D(Basis.from_scale(Vector3(1, maxf(f*0.32, 0.001), 1)), Vector3(0, 0.012, 0)), Color.WHITE)
			"jar":
				var xf := Transform3D(turn.scaled(Vector3.ONE*sc), at)
				add.call("jar_glass", jar_mesh(), xf, Color.WHITE)
				add.call("jar_lid", jar_lid_mesh(), xf, p.tint)
				for i in range(mini(p.count, PIECES.size())):
					add.call("piece", treat_mesh(), xf*Transform3D(Basis.from_euler(Vector3(0.3*i, 1.3*i, 0.2*i)), PIECES[i]), p.tint)
			"cans":
				for i in range(p.cans):
					var column := Transform3D(Basis(Vector3.UP, i*0.9 + index).scaled(Vector3.ONE*sc), at + Vector3(0, i*CAN_H*sc, 0))
					add.call("can", can_mesh(), column, p.tint)
			"tub":
				add.call("tub", tub_mesh(), Transform3D(turn.scaled(Vector3.ONE*sc), at), p.tint)
			"pot":
				add.call("pot", pot_mesh(), Transform3D(turn.scaled(Vector3.ONE*sc), at), p.tint)
			"slice":
				add.call("slice", slice_mesh(), Transform3D(turn.scaled(Vector3.ONE*sc), at), p.tint)
	var contents: Node3D = unit.get_node("Contents")
	for child in contents.get_children():
		if not batches.has(str(child.name)):
			(child as MultiMeshInstance3D).multimesh.instance_count = 0
			child.visible = false
	for key in batches:
		var node := contents.get_node_or_null(key) as MultiMeshInstance3D
		var batch: Array = batches[key]
		if node == null:
			node = MultiMeshInstance3D.new()
			node.name = key
			node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.use_custom_data = true
			# Some renderers multiply the vertex colour by the instance colour: keep it white.
			mm.use_colors = true
			mm.mesh = batch[0]
			node.multimesh = mm
			contents.add_child(node)
		var mm := node.multimesh
		mm.instance_count = batch[1].size()
		for i in range(batch[1].size()):
			mm.set_instance_transform(i, batch[1][i])
			mm.set_instance_custom_data(i, batch[2][i])
			mm.set_instance_color(i, Color.WHITE)
		node.visible = true

## Visible product instances per batch key (tests and diagnostics).
static func instance_counts(unit: Node3D) -> Dictionary:
	var out := {}
	for child in unit.get_node("Contents").get_children():
		if child.visible:
			out[str(child.name)] = (child as MultiMeshInstance3D).multimesh.instance_count
	return out

# ---------------------------------------------------------------- live update

func virtual_unit(kind: String) -> Node3D:
	if not units.has(kind):
		var unit := make_unit(kind)
		add_child(unit)
		var body := StaticBody3D.new()
		body.name = "Tap"
		body.set_meta("kind", "storage")
		body.set_meta("id", kind)
		var shape := CollisionShape3D.new()
		var box_shape := BoxShape3D.new()
		var size: Vector3 = FRIDGE_SIZE if kind == "fridge" else PANTRY_SIZE
		box_shape.size = size
		shape.shape = box_shape
		shape.position.y = size.y/2
		body.add_child(shape)
		unit.add_child(body)
		units[kind] = unit
	return units[kind]

## The fridges of this room: furniture fridges plus the drawn one, if any.
func fridges(items: Dictionary, item_nodes: Dictionary) -> Array[Node3D]:
	var list: Array[Node3D] = []
	for id in items:
		if str(items[id].get("product","")) == "fridge" and item_nodes.has(id) and is_instance_valid(item_nodes[id]):
			var unit: Node3D = item_nodes[id].get_node_or_null("Fridge")
			if unit:
				list.append(unit)
	if units.has("fridge") and units.fridge.visible:
		list.append(units.fridge)
	return list

static func place_unit(unit: Node3D, spot) -> void:
	if spot is Array and spot.size() >= 3:
		unit.visible = true
		unit.position = Vector3(float(spot[0]), 0, float(spot[1]))*0.5
		unit.rotation.y = deg_to_rad(float(spot[2]))
		(unit.get_node("Tap") as StaticBody3D).collision_layer = 1
	else:
		unit.visible = false
		(unit.get_node("Tap") as StaticBody3D).collision_layer = 0

## data: payload.pantry (Dictionary, may be empty). Called every frame; only
## updates these nodes and the fridge items' contents and doors in place.
func refresh(data: Dictionary, items: Dictionary, item_nodes: Dictionary, editing: bool, motion: bool, delta: float) -> void:
	visible = true
	elapsed += delta
	var spot = data.get("spot")
	var key := str(spot)
	if key != spot_key:
		spot_key = key
		place_unit(virtual_unit("pantry"), spot.get("pantry") if spot is Dictionary else null)
		place_unit(virtual_unit("fridge"), spot.get("fridge") if spot is Dictionary else null)
	var stores = data.get("stores")
	var alert = data.get("alert")
	var open := "" if editing else str(data.get("open", ""))
	var pulse := 1.0 + 0.12*sin(elapsed*4.0) if motion else 1.0
	var list := fridges(items, item_nodes)
	if units.pantry.visible:
		list.append(units.pantry)
	for unit in list:
		var kind: String = unit.get_meta("kind")
		var entries = stores.get(kind) if stores is Dictionary else null
		fill(unit, entries if entries is Array else [])
		set_open(unit, open == kind, motion)
		var bubble: Label3D = unit.get_node("Low")
		bubble.visible = alert is Dictionary and bool(alert.get(kind, false))
		bubble.scale = Vector3.ONE*pulse

## Doors snap shut when the pantry field disappears (old web build).
func close_all(items: Dictionary, item_nodes: Dictionary) -> void:
	for unit in fridges(items, item_nodes):
		set_open(unit, false, false)
