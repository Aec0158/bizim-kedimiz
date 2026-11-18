extends RefCounted
## Small cosmetic effects for premium cats. CPUParticles3D only (works on the
## web Compatibility renderer), ≤24 particles each, local coordinates so they
## follow the cat, and a VisibleOnScreenEnabler3D so they stop processing when
## the cat is off screen. animated_cat.gd never builds them when the pet's
## `effects` flag is false.

const MAX_PARTICLES := 24
## id: amount, lifetime, colour, size, emitter origin, shape, extents, gravity, speed, blend
const EFFECTS := {
	"night_glow": {"amount":8, "life":3.0, "colour":"c7d8ff", "size":.045, "at":Vector3(0,.55,0), "shape":"sphere", "extent":.48, "gravity":Vector3(0,.02,0), "speed":.03, "add":true},
	"petals": {"amount":10, "life":3.6, "colour":"ffc4d6", "size":.05, "at":Vector3(0,1.0,0), "shape":"box", "extent":.42, "gravity":Vector3(0,-.12,0), "speed":.04, "add":false},
	"stars": {"amount":12, "life":2.4, "colour":"fff3c4", "size":.04, "at":Vector3(0,.55,0), "shape":"sphere", "extent":.58, "gravity":Vector3.ZERO, "speed":.02, "add":true},
	"gold_sparkle": {"amount":10, "life":1.6, "colour":"ffd25e", "size":.035, "at":Vector3(0,.04,.05), "shape":"box", "extent":.28, "gravity":Vector3(0,.25,0), "speed":.04, "add":true},
	"royal_glow": {"amount":12, "life":3.0, "colour":"ffcf6a", "size":.035, "at":Vector3(0,.08,0), "shape":"box", "extent":.38, "gravity":Vector3(0,.14,0), "speed":.02, "add":true},
	"jewel_sparkle": {"amount":8, "life":1.6, "colour":"f2a6ff", "size":.035, "at":Vector3(0,.82,.22), "shape":"sphere", "extent":.22, "gravity":Vector3.ZERO, "speed":.02, "add":true},
	"lantern_glow": {"amount":8, "life":2.0, "colour":"ffc86b", "size":.03, "at":Vector3(.125,.45,-.115), "shape":"sphere", "extent":.05, "gravity":Vector3(0,.08,0), "speed":.03, "add":true, "halo":.22},
	"blueprint_bubble": {"amount":6, "life":3.0, "colour":"8fc3ff", "size":.06, "at":Vector3(0,.95,.1), "shape":"sphere", "extent":.16, "gravity":Vector3(0,.1,0), "speed":.02, "add":false},
	"sea_waves": {"amount":14, "life":2.2, "colour":"bfe6ff", "size":.04, "at":Vector3(0,.03,0), "shape":"ring", "extent":.48, "gravity":Vector3(0,.05,0), "speed":.02, "add":true},
	"craft_sparks": {"amount":10, "life":.8, "colour":"ffb347", "size":.025, "at":Vector3(0,.08,.42), "shape":"sphere", "extent":.04, "gravity":Vector3(0,-1.2,0), "speed":.55, "add":true, "burst":.5},
}

static var _dot: Texture2D
static var _materials := {}

static func dot() -> Texture2D:
	if _dot == null:
		var gradient := Gradient.new()
		gradient.set_color(0,Color(1,1,1,1))
		gradient.set_color(1,Color(1,1,1,0))
		var texture := GradientTexture2D.new()
		texture.gradient = gradient
		texture.fill = GradientTexture2D.FILL_RADIAL
		texture.fill_from = Vector2(.5,.5)
		texture.fill_to = Vector2(1,.5)
		texture.width = 32
		texture.height = 32
		_dot = texture
	return _dot

static func material(add: bool) -> StandardMaterial3D:
	if not _materials.has(add):
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD if add else BaseMaterial3D.BLEND_MODE_MIX
		m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
		m.vertex_color_use_as_albedo = true
		m.albedo_texture = dot()
		m.no_depth_test = false
		_materials[add] = m
	return _materials[add]

static func particles(spec: Dictionary, one_shot := false) -> CPUParticles3D:
	var p := CPUParticles3D.new()
	p.amount = mini(int(spec.amount),MAX_PARTICLES)
	p.lifetime = spec.life
	p.one_shot = one_shot
	p.explosiveness = 1.0 if one_shot else spec.get("burst",0.0)
	p.local_coords = true
	p.position = spec.at
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE*spec.size
	quad.material = material(spec.add)
	p.mesh = quad
	match spec.shape:
		"sphere":
			p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
			p.emission_sphere_radius = spec.extent
		"box":
			p.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
			p.emission_box_extents = Vector3(spec.extent,.04,spec.extent)
		"ring":
			p.emission_shape = CPUParticles3D.EMISSION_SHAPE_RING
			p.emission_ring_axis = Vector3.UP
			p.emission_ring_radius = spec.extent
			p.emission_ring_inner_radius = spec.extent*.8
			p.emission_ring_height = .01
	p.direction = Vector3.UP
	p.spread = 180.0 if spec.speed < .1 else 45.0
	p.initial_velocity_min = spec.speed*.5
	p.initial_velocity_max = spec.speed
	p.gravity = spec.gravity
	p.scale_amount_min = .6
	p.scale_amount_max = 1.0
	var ramp := Gradient.new()
	var colour := Color(spec.colour)
	ramp.set_color(0,Color(colour,0))
	ramp.add_point(.25,colour)
	ramp.add_point(.7,colour)
	ramp.set_color(ramp.get_point_count()-1,Color(colour,0))
	p.color_ramp = ramp
	return p

## Continuous effect for a character; null for unknown/empty ids.
static func build(id: String) -> Node3D:
	if not EFFECTS.has(id):
		return null
	var spec: Dictionary = EFFECTS[id]
	var root := Node3D.new()
	root.name = "Effect_"+id
	root.add_child(particles(spec))
	if spec.has("halo"):
		var halo := MeshInstance3D.new()
		var quad := QuadMesh.new()
		quad.size = Vector2.ONE*spec.halo
		halo.mesh = quad
		var m := material(true).duplicate() as StandardMaterial3D
		m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
		m.albedo_color = Color(1,.8,.45,.55)
		m.vertex_color_use_as_albedo = false
		halo.material_override = m
		halo.position = spec.at
		halo.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(halo)
	var enabler := VisibleOnScreenEnabler3D.new()
	enabler.aabb = AABB(Vector3(-.7,0,-.7),Vector3(1.4,1.3,1.4))
	enabler.enable_node_path = NodePath("..")
	root.add_child(enabler)
	return root

## One-shot burst used by signatures (also suppressed when effects are off).
static func burst(id: String, at: Vector3) -> CPUParticles3D:
	if not EFFECTS.has(id):
		return null
	var spec: Dictionary = EFFECTS[id].duplicate()
	spec.at = at
	spec.amount = 16
	spec.speed = maxf(spec.speed,.35)
	var p := particles(spec,true)
	p.emitting = true
	return p
