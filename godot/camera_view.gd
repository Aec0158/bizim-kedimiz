extends RefCounted
## Zoom and pan of the orthographic house camera (two-finger pinch, mouse
## wheel / trackpad pinch, and a gentle close-up while a signature plays).
## Pure math so camera_view_test.gd can check it headless.
##
## zoom 1 = the focused room exactly as before. Zooming in narrows the
## orthographic size; `pan` slides the camera in its own right/up plane (world
## units). The pan is clamped so the zoomed view never leaves the zoom-1
## frame: the room always stays framed and zooming back out recentres it.
## Below zoom 1 (down to `min_zoom`, set by the house to fit the whole
## building) the pan is zero: integrated.gd glides the camera from the room to
## the house centre as the zoom approaches `min_zoom` (overview).

## The room framing; also the floor while editing or before the house is known.
const MIN_ZOOM := 1.0
const MAX_ZOOM := 2.6
## Close-up while a signature plays (only when the user is zoomed out further).
const SIGNATURE_ZOOM := 1.7
const SMOOTHING := 12.0
const INSIDE_TARGET := Vector3(-.12,.37,-.85)
const INSIDE_SEATS := [
	Vector3(.4,1.42,2.82),
	Vector3(-.9,1.42,2.77),
	Vector3(2.76,1.42,1.7),
	Vector3(0,1.62,2.78),
]
const INSIDE_LOOK_LIMIT := Vector2(1.55,.32)
const INSIDE_LOOK_MIN := Vector2(-1.55,-.76)
const INSIDE_MAX_ZOOM := 1.55
const WALL_DIRECTIONS := {"back":Vector3.FORWARD,"front":Vector3.BACK,"left":Vector3.LEFT,"right":Vector3.RIGHT}

## Lowest zoom allowed right now (whole house); never above MIN_ZOOM.
var min_zoom := MIN_ZOOM
## What the user asked for (pinch/wheel). The camera eases towards it.
var zoom := 1.0
var pan := Vector2.ZERO
## What the camera currently shows.
var shown_zoom := 1.0
var shown_pan := Vector2.ZERO
## Signature close-up: camera-plane point to centre on, or null.
var focus = null
var inside_look := Vector2.ZERO
var shown_inside_look := Vector2.ZERO
var inside_zoom := 1.0
var shown_inside_zoom := 1.0

## First person ("Göz hizası"): the camera sits at the character's eyes. The yaw is absolute (the
## same convention as the avatar's rotation.y), so the body turning towards a tap never turns the
## view twice; while the character walks or turns, the view eases to its heading. Drags and
## pinches change the target, the shown view follows it with light damping (no jerks).
const EYE_PITCH := -.26
const EYE_PITCH_MIN := -.95
const EYE_PITCH_MAX := .62
## Asleep the view drifts up softly: over your feet to the top of the walls and the ceiling.
const EYE_SLEEP_PITCH := .26
## Kneeling at a bowl or petting Misket the view tips down to your hands and what they reach.
const EYE_KNEEL_PITCH := -.65
## Pinch range: 110 degrees across (zoomed out) to 75 degrees across (zoomed in), see eye_fov.
const EYE_MIN_ZOOM := .7
const EYE_MAX_ZOOM := 1.3
## About 90 degrees across at the default zoom, whatever the screen shape (a portrait phone gets
## the same width as a laptop, with a taller picture). The near plane is pulled in so a lens that
## stands close to a wall or a cupboard never cuts into it at this width.
const EYE_FOV_ACROSS := 90.0
const EYE_FOV_ACROSS_MIN := 75.0
const EYE_FOV_ACROSS_MAX := 110.0
## Caps on the vertical angle: very tall screens stop stretching the top and bottom edges and
## very wide ones keep enough floor and ceiling in view.
const EYE_FOV_TALL := 136.0
const EYE_FOV_FLAT := 46.0
const EYE_NEAR := .03
const EYE_FOLLOW := 2.6
const EYE_SMOOTHING := 9.0
var eye_yaw := 0.0
var eye_pitch := EYE_PITCH
var eye_zoom := 1.0
var shown_eye_yaw := 0.0
var shown_eye_pitch := EYE_PITCH
var shown_eye_zoom := 1.0
var eye_ready := false
## The user looked around (drag or keys) since the view was last reset.
var eye_moved := false
## Easing to the heading after a walk or a turn, until it has arrived (a drag stops it).
var eye_following := false

func reset_eye(heading: float) -> void:
	eye_yaw = heading
	shown_eye_yaw = heading
	eye_pitch = EYE_PITCH
	shown_eye_pitch = EYE_PITCH
	eye_zoom = 1.0
	shown_eye_zoom = 1.0
	eye_ready = true
	eye_moved = false
	eye_following = false

## Grab-the-world drag: the room moves with the finger.
func drag_eye(distance: Vector2, viewport: Vector2) -> void:
	turn_eye(distance/maxf(minf(viewport.x,viewport.y),1.0)*Vector2(2.1,1.6))

func turn_eye(amount: Vector2) -> void:
	eye_yaw = wrapf(eye_yaw+amount.x,-PI,PI)
	eye_pitch = clampf(eye_pitch+amount.y,EYE_PITCH_MIN,EYE_PITCH_MAX)
	eye_moved = true
	eye_following = false

func zoom_eye(factor: float) -> void:
	if is_finite(factor) and factor > 0.0:
		eye_zoom = clampf(eye_zoom*factor,EYE_MIN_ZOOM,EYE_MAX_ZOOM)

## Walking or turning: ease the view to where the character faces (and back to the resting pitch).
## `pitch` is the resting pitch for the pose (asleep: up to the ceiling).
func follow_heading(heading: float, delta: float, pitch := EYE_PITCH, rate := EYE_FOLLOW) -> void:
	var k := 1.0-exp(-maxf(delta,0.0)*rate)
	eye_yaw = lerp_angle(eye_yaw,heading,k)
	eye_pitch = lerpf(eye_pitch,pitch,k)

func step_eye(delta: float, immediate: bool) -> void:
	var k := 1.0 if immediate else 1.0-exp(-maxf(delta,0.0)*EYE_SMOOTHING)
	shown_eye_yaw = lerp_angle(shown_eye_yaw,eye_yaw,k)
	shown_eye_pitch = lerpf(shown_eye_pitch,eye_pitch,k)
	shown_eye_zoom = lerpf(shown_eye_zoom,eye_zoom,k)

## Horizontal field of view at eye height (degrees): about 90 across at zoom 1, 110 to 75 over the
## pinch range.
static func eye_fov_across(magnification: float) -> float:
	var half := tan(deg_to_rad(EYE_FOV_ACROSS*.5))/clampf(magnification,EYE_MIN_ZOOM,EYE_MAX_ZOOM)
	return clampf(rad_to_deg(2.0*atan(half)),EYE_FOV_ACROSS_MIN,EYE_FOV_ACROSS_MAX)

## Camera3D.fov (vertical, Godot keeps the height) that shows eye_fov_across() across the screen.
static func eye_fov(viewport: Vector2, magnification: float) -> float:
	var aspect := clampf(viewport.x/maxf(viewport.y,1.0),.2,5.0)
	var half := tan(deg_to_rad(eye_fov_across(magnification)*.5))/aspect
	return clampf(rad_to_deg(2.0*atan(half)),EYE_FOV_FLAT,EYE_FOV_TALL)

## The horizontal angle a vertical Camera3D.fov shows on this screen.
static func across_of(fov: float, viewport: Vector2) -> float:
	var aspect := viewport.x/maxf(viewport.y,1.0)
	return rad_to_deg(2.0*atan(tan(deg_to_rad(fov)*.5)*aspect))

## Choose a clear spot at eye height even when a player has moved tall furniture.
static func inside_eye(items: Dictionary) -> Vector3:
	for eye: Vector3 in INSIDE_SEATS:
		if clear_eye(eye,items):
			return eye
	return INSIDE_SEATS.back()

static func clear_eye(eye: Vector3, items: Dictionary) -> bool:
	for item in items.values():
		if item.get("wall","floor") != "floor":
			continue
		var footprint: Dictionary = item.get("bounds",{})
		if (float(item.get("y",0))+float(footprint.get("h",0)))*.5 < eye.y-.12:
			continue
		if absf(float(item.x)*.5-eye.x) < float(footprint.get("w",0))*.25+.14 and absf(float(item.z)*.5-eye.z) < float(footprint.get("d",0))*.25+.14:
			return false
	return true

## A stationary editor lens faces the chosen wall or item from a clear spot.
static func editor_pose(items: Dictionary, wall: String, item_id: String) -> Array[Vector3]:
	var eye := inside_eye(items)
	var target := INSIDE_TARGET
	var outward: Vector3 = WALL_DIRECTIONS.get(wall,Vector3.ZERO)
	if not outward.is_zero_approx():
		target = outward*2.86+Vector3.UP*1.15
	var item: Dictionary = items.get(item_id,{})
	if not item.is_empty():
		target = Vector3(item.x,item.y,item.z)*.5
		if item.wall == "floor":
			target.y += float(item.bounds.h)*.25
			if Vector2(eye.x-target.x,eye.z-target.z).length() < 2.0:
				outward = Vector3(target.x,0,target.z).normalized()
	if not outward.is_zero_approx():
		var lateral := outward.cross(Vector3.UP)
		var opposite := -outward*2.57+Vector3.UP*1.42
		for shift in [0.0,.8,-.8,1.55,-1.55]:
			var candidate := (opposite+lateral*float(shift)).clamp(Vector3(-2.67,1.42,-2.67),Vector3(2.67,1.42,2.67))
			if clear_eye(candidate,items):
				return [candidate,target]
	return [eye,target]

## Maintain a useful horizontal view in a portrait viewport.
static func inside_fov(viewport: Vector2, magnification: float) -> float:
	var aspect := viewport.x/maxf(viewport.y,1.0)
	var half_angle := maxf(tan(deg_to_rad(28.0)),tan(deg_to_rad(26.0))/maxf(aspect,.25))
	return rad_to_deg(2.0*atan(minf(half_angle,tan(deg_to_rad(43.0)))/maxf(magnification,1.0)))

static func inside_angles(direction: Vector3) -> Vector2:
	var unit := direction.normalized()
	return Vector2(atan2(-unit.x,-unit.z),asin(unit.y))

func turn_inside(amount: Vector2) -> void:
	inside_look = (inside_look+amount).clamp(INSIDE_LOOK_MIN,INSIDE_LOOK_LIMIT)

func drag_inside(distance: Vector2, viewport: Vector2) -> void:
	turn_inside(distance/maxf(viewport.x,1.0)*1.9)

func zoom_inside(factor: float) -> void:
	if is_finite(factor) and factor > 0.0:
		inside_zoom = clampf(inside_zoom*factor,MIN_ZOOM,INSIDE_MAX_ZOOM)

func aim_inside(eye: Vector3, point: Vector3) -> void:
	var offset := inside_angles(point-eye)-inside_angles(INSIDE_TARGET-eye)
	offset.x = wrapf(offset.x,-PI,PI)
	inside_look = offset.clamp(INSIDE_LOOK_MIN,INSIDE_LOOK_LIMIT)
	inside_zoom = 1.0

func reset_inside() -> void:
	inside_look = Vector2.ZERO
	shown_inside_look = Vector2.ZERO
	inside_zoom = 1.0
	shown_inside_zoom = 1.0

func step_inside(delta: float, immediate: bool) -> void:
	var k := 1.0 if immediate else 1.0-exp(-maxf(delta,0.0)*SMOOTHING)
	shown_inside_look = shown_inside_look.lerp(inside_look,k)
	shown_inside_zoom = lerpf(shown_inside_zoom,inside_zoom,k)

## Half width/height (world units) of the zoom-1 view.
static func half_extent(viewport: Vector2, base_size: float) -> Vector2:
	return Vector2(base_size*viewport.x/maxf(viewport.y,1.0),base_size)*.5

static func clamp_pan(value: Vector2, at_zoom: float, half: Vector2) -> Vector2:
	var limit := half*maxf(0.0,1.0-1.0/maxf(at_zoom,.001))
	return Vector2(clampf(value.x,-limit.x,limit.x),clampf(value.y,-limit.y,limit.y))

## Screen pixel → camera-plane offset from the view centre at zoom 1 (y up).
static func screen_offset(point: Vector2, viewport: Vector2, base_size: float) -> Vector2:
	var per_pixel := base_size/maxf(viewport.y,1.0)
	return Vector2(point.x-viewport.x*.5,viewport.y*.5-point.y)*per_pixel

## Scales the zoom by `factor` keeping the room point under `anchor` still,
## then moves it to `moved_to` (a two-finger pan). Returns true if it changed.
func zoom_about(factor: float, anchor: Vector2, moved_to: Vector2, viewport: Vector2, base_size: float) -> bool:
	if not is_finite(factor) or factor <= 0.0 or viewport.x < 1.0 or viewport.y < 1.0:
		return false
	var world := pan+screen_offset(anchor,viewport,base_size)/zoom
	var next_zoom := clampf(zoom*factor,minf(min_zoom,MIN_ZOOM),MAX_ZOOM)
	var next_pan := clamp_pan(world-screen_offset(moved_to,viewport,base_size)/next_zoom,next_zoom,half_extent(viewport,base_size))
	var changed := not is_equal_approx(next_zoom,zoom) or not next_pan.is_equal_approx(pan)
	zoom = next_zoom
	pan = next_pan
	focus = null  # the user's own gesture wins over a signature close-up
	return changed

## Two touches moved from (a0,b0) to (a1,b1): pinch distance ratio zooms, the
## midpoint drags the room along.
func pinch(a0: Vector2, b0: Vector2, a1: Vector2, b1: Vector2, viewport: Vector2, base_size: float) -> bool:
	var before := a0.distance_to(b0)
	var after := a1.distance_to(b1)
	if before < 8.0 or after < 8.0:
		return false
	return zoom_about(after/before,(a0+b0)*.5,(a1+b1)*.5,viewport,base_size)

func reset() -> void:
	zoom = 1.0
	pan = Vector2.ZERO
	focus = null

func is_zoomed() -> bool:
	return zoom > MIN_ZOOM+.001

## 0 at the room framing (zoom >= 1), 1 at the whole-house overview.
static func overview_amount(at_zoom: float, lowest: float) -> float:
	if lowest >= MIN_ZOOM-.001:
		return 0.0
	return clampf((MIN_ZOOM-at_zoom)/(MIN_ZOOM-lowest),0.0,1.0)

## Raises the floor (editing locks the camera on the room) or lowers it again.
func set_min_zoom(value: float) -> void:
	min_zoom = clampf(value,.05,MIN_ZOOM)
	zoom = maxf(zoom,min_zoom)

## Target the camera eases towards: the user's view, or the signature close-up.
func target(viewport: Vector2, base_size: float) -> Array:
	if focus is Vector2:
		var z := maxf(zoom,SIGNATURE_ZOOM)
		return [z,clamp_pan(focus,z,half_extent(viewport,base_size))]
	return [zoom,clamp_pan(pan,zoom,half_extent(viewport,base_size))]

## Advances the shown view. `immediate` snaps (reduced motion, live pinch).
func step(delta: float, viewport: Vector2, base_size: float, immediate := false) -> void:
	var goal := target(viewport,base_size)
	var k := 1.0 if immediate else 1.0-exp(-maxf(delta,0.0)*SMOOTHING)
	shown_zoom = lerpf(shown_zoom,goal[0],k)
	shown_pan = clamp_pan(shown_pan.lerp(goal[1],k),shown_zoom,half_extent(viewport,base_size))
	if absf(shown_zoom-goal[0]) < .0005 and shown_pan.distance_to(goal[1]) < .0005:
		shown_zoom = goal[0]
		shown_pan = goal[1]

## Room-switch glide (integrated.gd update_glide). Neighbouring rooms are 6 m
## apart: about 0.85 s. Multi-hop journeys glide once per shared doorway.
const GLIDE_MIN := .6
const GLIDE_MAX := 1.0
## Largest clock step per frame: a slow (shader / layout) frame pauses the
## glide; it never jumps to the end.
const GLIDE_MAX_STEP := 1.0/15.0

## Follow the continuous world position with a bounded step, including after a slow frame.
static func follow_position(current: Vector3, target: Vector3, delta: float, rate: float, speed: float) -> Vector3:
	if current == Vector3.INF:
		return target
	var dt := minf(delta,GLIDE_MAX_STEP)
	return current.move_toward(current.lerp(target,1.0-exp(-dt*rate)),speed*dt)

static func glide_length(distance: float) -> float:
	return clampf(.45+distance*.07,GLIDE_MIN,GLIDE_MAX)

## Peak extra orthographic size mid-glide (a gentle zoom-out arc).
static func glide_arc(distance: float) -> float:
	return clampf(distance*.018,0.0,.16)

static func glide_arc_amount(arc: float, t: float) -> float:
	return arc*sin(PI*clampf(t,0.0,1.0)) if t < 1.0 else 0.0

## Ease-in-out (smootherstep): zero speed at both ends.
static func glide_ease(t: float) -> float:
	var x := clampf(t,0.0,1.0)
	return x*x*x*(x*(x*6.0-15.0)+10.0)
