extends Node3D
## First person ("Göz hizası"): your own forearms and hands in the lower corners of the eye lens,
## like a cozy first-person game. A child of the camera, built from the same soft ellipsoids and
## colours as player_avatar.gd (skin, the top's or the coat's sleeve, the watch or bracelet). The
## pieces skip the depth test and are drawn after the room, so a hand never cuts into a wall or a
## cupboard; close to a wall they also draw back a little.
##
## The pose follows the avatar it mirrors: a gentle breath at rest, a bob and counter-swing in step
## with the walk (avatar.gait_distance), a reach down to pat Misket or fill a bowl, both hands out
## for the fridge, the window or the tub, a wave, hands on the lap when seated, tucked away asleep.
## With reduced motion the hands still change pose but never sway, bob or pat.

static var ellipsoid: SphereMesh
static var tube: CylinderMesh
static var paints: Dictionary = {}
## Drawn after the room: fingers and thumb, then the palm, the wrist, the sleeve and its cuff.
const LAYER := 100
## Poses are given on the screen, so the hands keep their place on any screen shape: x and y are
## fractions of the half width and half height (the right hand; the left one is mirrored), z is the
## distance ahead of the lens in metres. The rest pose: the wrist, and the elbow the forearm runs
## to, off the bottom corner of the picture.
const REST_HAND := Vector3(.46,-.40,.31)
const REST_ELBOW := Vector3(1.7,-1.5,.14)
## The chibi hand drawn a little larger than life, so it reads at phone size.
const HAND_SCALE := 1.15
const POSES := {
	"petting":Vector3(.27,-.30,.43),"pet":Vector3(.27,-.30,.43),"kneeling":Vector3(.31,-.30,.42),
	"reach":Vector3(.27,-.12,.45),"wash":Vector3(.23,-.18,.43),"hug":Vector3(.37,-.15,.40),
	"sitting":Vector3(.44,-.50,.33),
}
const REACH := .45

var look_key := 0
var arms: Array[Node3D] = []
var wrists: Array[Node3D] = []
var sleeves: Array[MeshInstance3D] = []
var shown_hands: Array[Vector3] = []
var shown_elbows: Array[Vector3] = []
var time := 0.0
var clearance := 1.0
var tucked := 0.0
var ray_time := 0.0

static func paint(color: Color, layer: int) -> StandardMaterial3D:
	var key := "%s:%d" % [color.to_html(),layer]
	if not paints.has(key):
		var material := StandardMaterial3D.new()
		material.albedo_color = color
		material.roughness = .86
		material.no_depth_test = true
		material.render_priority = LAYER+layer
		paints[key] = material
	return paints[key]

func blob(parent: Node3D, center: Vector3, size: Vector3, color: Color, layer: int, roll := 0.0) -> MeshInstance3D:
	if ellipsoid == null:
		ellipsoid = SphereMesh.new()
		ellipsoid.radial_segments = 14
		ellipsoid.rings = 8
	var mesh := MeshInstance3D.new()
	mesh.mesh = ellipsoid
	mesh.material_override = paint(color,layer)
	mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mesh.scale = size
	mesh.position = center
	mesh.rotation.z = roll
	parent.add_child(mesh)
	return mesh

## Builds the two arms for this look once; the same look keeps its meshes.
func dress(look: Dictionary) -> void:
	var key: int = look.get("key",0)
	if key == look_key and arms.size() == 2:
		return
	look_key = key
	for arm in arms:
		arm.free()
	arms.clear()
	wrists.clear()
	sleeves.clear()
	if tube == null:
		tube = CylinderMesh.new()
		tube.top_radius = .05
		tube.bottom_radius = .043
		tube.height = 1.0
		tube.radial_segments = 12
		tube.rings = 1
	var skin: Color = look.get("skin",Color("f2c5a7"))
	var sleeve: Color = look.get("sleeve",Color("af6976"))
	var bare: bool = look.get("short",false)
	var limb: float = float(look.get("limb",1.0))*(1.12 if look.get("puffer",false) else 1.0)
	var wrist_item := str(look.get("wrist","none"))
	for index in 2:
		var side := -1.0 if index == 0 else 1.0
		var arm := Node3D.new()
		arm.name = "LeftArm" if index == 0 else "RightArm"
		add_child(arm)
		var forearm := MeshInstance3D.new()
		forearm.name = "Sleeve"
		forearm.mesh = tube
		forearm.material_override = paint(skin if bare else sleeve,4)
		forearm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		arm.add_child(forearm)
		forearm.scale = Vector3(limb,.3,limb)
		if not bare:
			blob(arm,Vector3(0,.012,0),Vector3(.096,.032,.094)*limb,sleeve.darkened(.1),5).name = "Cuff"
		# The hand: palm, curled fingers and the thumb on the inner side, back of the hand up.
		var hand := Node3D.new()
		hand.name = "Hand"
		arm.add_child(hand)
		hand.scale = Vector3.ONE*HAND_SCALE
		blob(hand,Vector3(0,-.104,-.012),Vector3(.084,.05,.058),skin.darkened(.03),0)
		blob(hand,Vector3(side*.043,-.047,-.014),Vector3(.036,.064,.042),skin,1,side*.45)
		blob(hand,Vector3(0,-.054,0),Vector3(.094,.104,.066),skin,2)
		var wrist := wrist_item if (index == 0 and wrist_item == "watch") or (index == 1 and wrist_item in ["bracelet","beads"]) else ""
		if wrist == "watch":
			blob(hand,Vector3(0,-.006,.004),Vector3(.106,.03,.078),Color("535865"),3)
			blob(hand,Vector3(0,-.006,.04),Vector3(.046,.04,.02),Color("e3bd74"),3)
		elif wrist != "":
			blob(hand,Vector3(0,-.004,0),Vector3(.104,.024,.076),GOLD if wrist == "bracelet" else Color("e8a9b5"),3)
		arms.append(arm)
		wrists.append(hand)
		sleeves.append(forearm)
	shown_hands.clear()
	shown_elbows.clear()

const GOLD := Color("d7b070")

## Screen pose → camera space for this lens.
static func on_screen(spot: Vector3, lens: Vector2) -> Vector3:
	return Vector3(spot.x*spot.z*lens.x,spot.y*spot.z*lens.y,-spot.z)

## Where each wrist and elbow should be now (camera space) for the avatar's pose. `lens` holds the
## tangents of the half field of view across and up.
func targets(avatar: Node3D, motion: bool, lens: Vector2) -> Array:
	var walk: float = clampf(avatar.walk,0.0,1.0)
	var posed: float = clampf(avatar.posed,0.0,1.0)
	var kind: String = avatar.pose_kind
	var stride := fposmod(float(avatar.gait_distance)/.54,1.0)
	var sway := sin(stride*TAU)*walk
	var hands: Array[Vector3] = []
	var elbows: Array[Vector3] = []
	for index in 2:
		var side := -1.0 if index == 0 else 1.0
		var mirror := Vector3(side,1,1)
		var hand := REST_HAND*mirror
		var elbow := REST_ELBOW*mirror
		var goal = POSES.get(kind)
		if goal is Vector3:
			var spot: Vector3 = goal*mirror
			if kind in ["petting","pet"] and index == 0:
				# One hand strokes Misket, the other rests a little behind.
				spot += Vector3(-.12,-.06,-.07)
			hand = hand.lerp(spot,posed)
			if kind == "sitting":
				elbow = elbow.lerp(Vector3(side*1.6,-1.7,.12),posed)
		elif kind == "wave" and index == 1:
			hand = hand.lerp(Vector3(.56,.05,.34),posed)
			elbow = elbow.lerp(Vector3(1.5,-.75,.2),posed)
		elif kind == "hands" and index == 1:
			hand = hand.lerp(Vector3(.37,-.05,.40),posed)
		elif kind.begins_with("dance"):
			hand = hand.lerp(Vector3(side*.47,-.1,.36),posed)
		hand = on_screen(hand,lens)
		elbow = on_screen(elbow,lens)
		if motion:
			var t: float = avatar.phase
			# A slow breath at rest; a bob in step with the hips and an arm swing against the stride.
			hand.y += .0055*sin(t*1.7)*(1.0-walk)*(1.0-posed)
			hand.x += side*.0025*sin(t*.9+index)*(1.0-walk)*(1.0-posed)
			hand.y += (.009*cos(stride*TAU*2.0)-.004)*walk
			hand.z += .05*sway*side
			hand.x -= .012*absf(sway)*side
			if kind in ["petting","pet","kneeling"]:
				var pat := sin(t*5.5)
				hand.y += (.022 if index == 1 else .008)*pat*posed
				hand.z += (.02 if index == 1 else 0.0)*cos(t*5.5)*posed
			elif kind == "wave" and index == 1:
				hand.x += .03*sin(t*8.0)*posed
			elif kind in ["wash","reach"]:
				hand.x += side*.012*sin(t*4.0+index*PI)*posed
			elif kind.begins_with("dance"):
				hand.y += .04*sin(t*TAU/1.6+index*PI)*posed
		hands.append(hand)
		elbows.append(elbow)
	return [hands,elbows]

## Lays a forearm from its elbow to its wrist, the back of the hand up and a little outwards.
func place(index: int, hand: Vector3, elbow: Vector3) -> void:
	var side := -1.0 if index == 0 else 1.0
	var arm := arms[index]
	var along := elbow-hand
	var length := maxf(along.length(),.05)
	var y := along/length
	var hint := Vector3(side*.45,1.0,.15)
	var z := (hint-y*hint.dot(y)).normalized()
	arm.transform = Transform3D(Basis(y.cross(z),y,z),hand)
	sleeves[index].position = Vector3(0,length*.5+.01,0)
	sleeves[index].scale.y = length
	# A soft bend at the wrist: fingers drop a little at rest, rise with a wave.
	wrists[index].rotation.x = .32

func update_arms(avatar: Node3D, delta: float, motion: bool) -> void:
	dress(avatar.arm_look)
	if arms.size() != 2:
		return
	time += delta
	var sleeping: float = avatar.posed if avatar.pose_kind == "sleeping" else 0.0
	tucked = lerpf(tucked,1.0 if sleeping > .3 else 0.0,1.0-exp(-delta*5.0))
	update_clearance(delta)
	var lens := Vector2(1,1)
	var camera := get_parent() as Camera3D
	if camera != null:
		var screen := get_viewport().get_visible_rect().size
		lens.y = tan(deg_to_rad(camera.fov)*.5)
		lens.x = lens.y*screen.x/maxf(screen.y,1.0)
	var goal := targets(avatar,motion,lens)
	var k := 1.0-exp(-delta*(9.0 if motion else 14.0))
	for index in 2:
		var hand: Vector3 = goal[0][index]
		var elbow: Vector3 = goal[1][index]
		# Close to a wall the hands draw back towards the body instead of reaching through it.
		var back := 1.0-clearance
		hand += Vector3(0,-.13,.05)*back
		# Asleep (or falling asleep) the arms slide down out of the picture.
		hand.y -= .42*tucked
		elbow.y -= .42*tucked
		if shown_hands.size() < 2:
			shown_hands.append(hand)
			shown_elbows.append(elbow)
		shown_hands[index] = shown_hands[index].lerp(hand,k)
		shown_elbows[index] = shown_elbows[index].lerp(elbow,k)
		place(index,shown_hands[index],shown_elbows[index])
		arms[index].visible = tucked < .97

## How free the space just in front of the lens is (1 = open room, 0 = a wall at the lens).
func update_clearance(delta: float) -> void:
	ray_time -= delta
	if ray_time > 0.0 or not is_inside_tree():
		return
	ray_time = .1
	var camera := get_parent() as Node3D
	if camera == null:
		return
	var from := camera.global_position
	var to := from-camera.global_basis.z*REACH+camera.global_basis.y*-.12
	var query := PhysicsRayQueryParameters3D.create(from,to)
	var excluded: Array[RID] = []
	var distance := REACH
	for i in 3:
		query.exclude = excluded
		var hit := get_world_3d().direct_space_state.intersect_ray(query)
		if hit.is_empty():
			break
		if hit.collider.get_meta("kind","") in ["cat","player"]:
			excluded.append(hit.rid)
			continue
		distance = from.distance_to(hit.position)
		break
	clearance = clampf((distance-.12)/(REACH-.12),0.0,1.0)
