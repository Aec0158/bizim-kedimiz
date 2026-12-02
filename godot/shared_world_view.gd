extends Node3D
## Rendering and camera for the shared world. Authority and routes remain in
## the parent application. The engine receives only sampled poses and visuals.

const Avatar := preload("res://player_avatar.gd")
const CameraView := preload("res://camera_view.gd")
const FirstPersonArms := preload("res://first_person_arms.gd")
const FRONT_DISTANCE := 2.86
# Half the visible height at the character: the whole body plus the floor and furniture around it.
const FRAME_HALF_HEIGHT := 1.78
var house: Node3D
var actors: Dictionary = {}
var uid := ""
var follow_angle := INF
var follow_eye := Vector3.INF
var looking_at_cat := false
var photo_pose := false
var marker: MeshInstance3D
var marker_paint: StandardMaterial3D
var marker_id := ""
var marker_time := 1.0
var marker_room := ""
var projection_time := 0.0
var peer_point := Vector2.INF
var peer_camera := ""
var dressed := ""
var dressed_stamp := 0
var frame_position := Vector3.INF
## First person ("Göz hizası"): set by the house each frame. Your own body is not drawn then.
var eye_view := false
var eye_position := Vector3.INF
var eye_heading := INF
var eye_asleep := false
var eye_kneeling := false
var eye_moving := false
## Your own forearms and hands at eye level (a child of the camera), shown on frames that ran eye_camera().
var arms: Node3D
var arms_frame := -1

func setup(owner: Node3D) -> void:
	house = owner
	marker = MeshInstance3D.new()
	var ring := TorusMesh.new()
	ring.inner_radius = .19
	ring.outer_radius = .211
	ring.rings = 28
	ring.ring_segments = 6
	marker.mesh = ring
	marker.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	marker_paint = StandardMaterial3D.new()
	marker_paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	marker_paint.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	marker.material_override = marker_paint
	marker.hide()
	add_child(marker)

func update_world(frame: Dictionary, delta: float, motion: bool, inside: bool, editing: bool) -> void:
	uid = str(frame.get("uid",""))
	photo_pose = bool(frame.get("photo",false))
	var players: Dictionary = frame.get("players",{})
	for id in actors.keys():
		if not players.has(id):
			actors[id].free()
			actors.erase(id)
	for id in players:
		var state: Dictionary = players[id]
		var avatar: Node3D = actors.get(id)
		if not is_instance_valid(avatar):
			avatar = Avatar.new()
			avatar.name = "Player"
			add_child(avatar)
			actors[id] = avatar
			house.collider(avatar,Vector3(.56,1.50,.43),Vector3(0,.75,0),"player",str(id))
			house.add_contact(avatar,Vector2(.82,.78),"round")
		avatar.dress(state.get("look",{}),int(state.get("appearanceVersion",1)))
		avatar.set_meta("area",str(state.room))
		if str(id) == uid:
			avatar.set_meta("door",str(state.get("door","")))
		var elevation := 0.0 if state.has("support") else float(state.get("y",0))
		var target: Vector3 = house.room_offset(str(state.room))+Vector3(float(state.x),elevation,float(state.z))*.5
		var previous_position: Vector3 = avatar.position
		var stride := 0.0
		if not avatar.moved or avatar.position.distance_squared_to(target)>1.4:
			avatar.position = target
			avatar.rotation.y = float(state.rotation)
			avatar.moved = true
		else:
			avatar.position = avatar.position.lerp(target,minf(delta*18.0,1.0))
			avatar.rotation.y = lerp_angle(avatar.rotation.y,float(state.rotation),minf(delta*11.0,1.0))
			stride = Vector2(avatar.position.x-previous_position.x,avatar.position.z-previous_position.z).length()
		if not inside or str(id)!=uid:
			avatar.face_camera_yaw = 0.0
		# At eye level your own head and body would fill the lens: only the others are drawn.
		avatar.visible = not editing and not (eye_view and str(id) == uid)
		house.set_collision(avatar,avatar.visible)
		var contact := avatar.get_node("FloorContact") as MeshInstance3D
		contact.visible = inside and avatar.position.y < .2
		contact.position.y = .032-avatar.position.y
		avatar.update_pose(state,delta,motion,minf(stride,delta*1.9))
	update_marker(frame.get("marker",{}),delta,editing)
	report_dressed()

## Which looks are built (id:version:hair), for the page's diagnostics and end-to-end tests.
func report_dressed() -> void:
	var stamp := 0
	for id in actors:
		stamp = hash([stamp,id,actors[id].version,str(actors[id].appearance.get("hair",""))])
	if stamp == dressed_stamp:
		return
	dressed_stamp = stamp
	var parts: Array[String] = []
	for id in actors:
		var avatar: Node3D = actors[id]
		parts.append("%s:%d:%s" % [id,avatar.version,str(avatar.appearance.get("hair",""))])
	parts.sort()
	var signature := ",".join(parts)
	if signature != dressed:
		dressed = signature
		house.emit_event({"action":"avatars","dressed":signature})

## Portrait camera for the character editor: a three-quarter view of one character, centred in the
## vertical band of the screen (top/bottom fractions) that the editor sheet leaves visible. An
## off-axis frustum keeps the lens natural instead of widening it to reach the band.
func frame_avatar(camera: Camera3D, id: String, band: Vector2, delta: float, immediate: bool) -> void:
	var avatar: Node3D = actors[id]
	var top := clampf(band.x,0.0,.9)
	var bottom := clampf(band.y,top+.1,1.0)
	var center := avatar.position+Vector3.UP*.74
	var room_center: Vector3 = house.room_offset(str(avatar.get_meta("area","")))
	# Swing towards the nearer side wall, away from the middle of the room where Misket plays.
	var turn := avatar.rotation.y+(.42 if avatar.position.x >= room_center.x else -.42)
	var desired := center+Vector3(sin(turn),.12,cos(turn))*2.3
	desired = room_bounds(desired,room_center)
	desired = clear_camera(center,desired)
	if frame_position == Vector3.INF or immediate or camera.projection != Camera3D.PROJECTION_FRUSTUM:
		frame_position = desired
	else:
		frame_position = frame_position.lerp(desired,minf(delta*6.0,1.0))
	camera.projection = Camera3D.PROJECTION_FRUSTUM
	camera.near = .05
	camera.position = frame_position
	camera.look_at(center)
	# Height of the whole picture at the near plane, so the 1.5 m figure fills ~80% of the band.
	var distance := maxf(frame_position.distance_to(center),.6)
	var band_height := 1.82/distance*camera.near
	var full := band_height/(bottom-top)
	camera.size = full
	camera.frustum_offset = Vector2(0,((top+bottom)*.5-.5)*full)


func update_marker(data: Dictionary, delta: float, editing: bool) -> void:
	if str(data.get("id","")) != "" and str(data.id) != marker_id:
		marker_id = str(data.id)
		marker_time = 0.0
		marker_room = str(data.room)
		marker.position = house.room_offset(marker_room)+Vector3(float(data.x)*.5,.037,float(data.z)*.5)
		marker_paint.albedo_color = Color("c7867e") if data.get("blocked",false) else Color("fff2e2")
	marker_time += delta
	marker.visible = not editing and marker_room == house.anchor_room and marker_time < .58 and not uid.is_empty()
	if marker.visible:
		var k := marker_time/.58
		marker.scale = Vector3.ONE*lerpf(.63,1.27,smoothstep(0.0,1.0,k))
		var color := marker_paint.albedo_color
		color.a = (1.0-k)*.72
		marker_paint.albedo_color = color

func has_player() -> bool:
	return actors.has(uid)

func reset_follow() -> void:
	follow_angle = INF
	follow_eye = Vector3.INF
	looking_at_cat = false

func set_eye_view(active: bool, editing: bool) -> void:
	if is_instance_valid(arms):
		arms.visible = active and not editing and arms_frame == Engine.get_process_frames()
	if active == eye_view:
		return
	eye_view = active
	if has_player():
		var avatar: Node3D = actors[uid]
		avatar.visible = not editing and not active
		house.set_collision(avatar,avatar.visible)

## First person: the lens at your character's eyes (chibi scale) looking where they face. The
## position and heading are damped (the walk bob is filtered out of the height) so walking never
## jerks the view. Seated, the view stays at the seat; asleep it drifts softly up to the ceiling.
## The eye stays inside the room box (except in a doorway) and never inside walls or furniture.
func eye_camera(camera: Camera3D, room: String, view, delta: float, immediate: bool) -> void:
	if not has_player():
		return
	delta = minf(delta,CameraView.GLIDE_MAX_STEP)
	var avatar: Node3D = actors[uid]
	var heading: float = avatar.rotation.y
	if not view.eye_ready or not is_finite(eye_heading):
		view.reset_eye(heading)
		eye_heading = heading
		eye_position = Vector3.INF
		eye_asleep = false
		eye_kneeling = false
		eye_moving = false
	var turning := absf(wrapf(heading-eye_heading,-PI,PI)) > .002
	eye_heading = heading
	var asleep: float = avatar.posed if avatar.pose_kind == "sleeping" else 0.0
	# Falling asleep lifts the view once; a look around after that is kept.
	if (asleep > .5) != eye_asleep:
		eye_asleep = asleep > .5
		if eye_asleep:
			view.eye_moved = false
		else:
			view.eye_following = true
	# Kneeling at a bowl or petting Misket tips the view down to the hands once, like falling asleep.
	var kneel: float = avatar.posed if avatar.pose_kind in ["kneeling","petting","pet"] else 0.0
	if (kneel > .5) != eye_kneeling:
		eye_kneeling = kneel > .5
		if eye_kneeling:
			view.eye_moved = false
		else:
			view.eye_following = true
	# Walking or turning (to sit, to lie down): ease to the heading and keep easing until the view
	# has arrived, so a seated character looks out from the seat.
	var moving: bool = avatar.walk > .08 or turning
	if moving and not eye_moving:
		view.eye_following = true
	eye_moving = moving
	var rest: float = CameraView.EYE_KNEEL_PITCH if kneel > .5 else CameraView.EYE_PITCH
	if view.eye_following:
		view.follow_heading(heading,delta,rest)
		if not moving and absf(wrapf(view.eye_yaw-heading,-PI,PI)) < .01 and absf(view.eye_pitch-rest) < .01:
			view.eye_following = false
	elif asleep > .5 and not view.eye_moved:
		view.follow_heading(heading,delta,CameraView.EYE_SLEEP_PITCH,1.1)
	elif kneel > .5 and not view.eye_moved:
		view.follow_heading(heading,delta,CameraView.EYE_KNEEL_PITCH,3.2)
	view.step_eye(delta,immediate or eye_position == Vector3.INF)
	var yaw: float = view.shown_eye_yaw
	var forward := Vector3(sin(yaw),0,cos(yaw))
	var head: Vector3 = avatar.head.global_position if is_instance_valid(avatar.head) else avatar.position+Vector3.UP*1.2
	# The eyes sit at the front of the head; lying down they look up off the pillow.
	var target := head+forward*.12*(1.0-asleep)+Vector3.UP*(.02+.1*asleep)
	target = clear_eye(avatar,head,target,room)
	if eye_position == Vector3.INF:
		eye_position = target
	else:
		var across := 1.0-exp(-delta*15.0)
		var up := 1.0-exp(-delta*6.0)
		var eased := Vector3(lerpf(eye_position.x,target.x,across),lerpf(eye_position.y,target.y,up),lerpf(eye_position.z,target.z,across))
		eye_position = eye_position.move_toward(eased,3.8*delta)
	if camera.projection != Camera3D.PROJECTION_PERSPECTIVE:
		camera.projection = Camera3D.PROJECTION_PERSPECTIVE
	camera.position = eye_position
	camera.rotation = Vector3(view.shown_eye_pitch,yaw+PI,0)
	camera.fov = CameraView.eye_fov(get_viewport().get_visible_rect().size,view.shown_eye_zoom)
	camera.near = CameraView.EYE_NEAR
	avatar.face_camera_yaw = 0.0
	if not is_instance_valid(arms):
		arms = FirstPersonArms.new()
		arms.name = "FirstPersonArms"
		camera.add_child(arms)
	arms_frame = Engine.get_process_frames()
	arms.visible = true
	arms.update_arms(avatar,delta,bool(house.payload.get("motion",false)))

func clear_eye(avatar: Node3D, head: Vector3, target: Vector3, room: String) -> Vector3:
	var center: Vector3 = house.room_offset(room)
	var local := avatar.position-center
	if absf(local.x) < 2.86 and absf(local.z) < 2.86:
		target = target.clamp(center+Vector3(-2.76,.25,-2.76),center+Vector3(2.76,2.2,2.76))
	else:
		target.y = clampf(target.y,.25,2.2)
	var from := Vector3(avatar.position.x,head.y,avatar.position.z)
	var delta := target-from
	if delta.length_squared() < .0001:
		return target
	var query := PhysicsRayQueryParameters3D.create(from,target)
	var excluded: Array[RID] = []
	for i in 4:
		query.exclude = excluded
		var hit := get_world_3d().direct_space_state.intersect_ray(query)
		if hit.is_empty():
			return target
		if hit.collider.get_meta("kind","") in ["cat","player"]:
			excluded.append(hit.rid)
			continue
		return from+delta.normalized()*maxf(0.0,from.distance_to(hit.position)-.09)
	return target

func report_peer(camera: Camera3D, room: String, delta: float) -> void:
	projection_time -= delta
	if projection_time>0:
		return
	projection_time = .14
	var mode := "inside" if house.inside else "plan"
	var point := Vector2.INF
	for id in actors:
		if id == uid or actors[id].get_meta("area","") != room:
			continue
		var marker_world: Vector3 = actors[id].position+Vector3.UP*.87
		if camera.is_position_in_frustum(marker_world):
			point = camera.unproject_position(marker_world)/get_viewport().get_visible_rect().size
	if mode == peer_camera and (point == peer_point or (point.is_finite() and peer_point.is_finite() and point.distance_to(peer_point)<.003)):
		return
	peer_point = point
	peer_camera = mode
	house.emit_event({"action":"peerProjection","mode":mode,"point":[point.x,point.y] if point.is_finite() else []})

func follow_camera(camera: Camera3D, room: String, look: Vector2, zoom: float, delta: float, immediate: bool) -> void:
	if not has_player():
		return
	var avatar: Node3D = actors[uid]
	var center: Vector3 = house.room_offset(room)
	var heading: float = avatar.rotation.y
	var forward := Vector3(sin(heading),0,cos(heading))
	var lying: float = avatar.resting_horizontal()
	var aim: Vector3 = avatar.position+Vector3.UP*avatar.view_target_height()-forward*.42*lying
	if photo_pose:
		for id in actors:
			if id != uid and actors[id].position.distance_squared_to(avatar.position)<2.0:
				aim = aim.lerp(actors[id].position+Vector3.UP*.73,.5)
	# Seated characters read better from a three-quarter view: the lap and the cushion stay visible.
	var seated: float = avatar.posed if avatar.pose_kind == "sitting" else 0.0
	# Asleep, the face rests on the pillow: look down from beside the bed, not from the feet.
	var asleep: float = avatar.posed if avatar.pose_kind == "sleeping" else 0.0
	var offset := look.x*.36+.62*seated+1.05*asleep
	var height := 1.12-look.y*.43+.78*lying
	var best := Vector3.ZERO
	var best_score := -INF
	var chosen := heading + offset
	for extra in [0.0,-.44,.44,-.87,.87,-1.14,1.14]:
		var angle := heading + clampf(offset+float(extra),-1.17,1.17)
		var candidate := front_position(aim,center,angle,height)
		var flat := candidate-aim
		flat.y = 0.0
		if flat.dot(forward) <= .12:
			continue
		var score := flat.length()+flat.normalized().dot(forward)*.48-absf(float(extra))*.75
		if score>best_score:
			best_score = score
			best = candidate
			chosen = angle
		if float(extra)==0.0 and flat.length()>=2.23:
			break
	if best_score == -INF:
		# A character facing a wall still gets a front view from above the nearby floor.
		best = aim+forward*.21+Vector3.UP*1.16
	var response := 1.0-exp(-minf(delta,CameraView.GLIDE_MAX_STEP)*9.0)
	follow_angle = lerp_angle(follow_angle,chosen,response) if is_finite(follow_angle) else chosen
	var desired := front_position(aim,center,follow_angle,height)
	if desired.distance_squared_to(aim) < .75:
		desired = best
	desired = doorway_camera(avatar,aim,desired,forward)
	var first := follow_eye == Vector3.INF
	follow_eye = CameraView.follow_position(follow_eye,desired,delta,13.0,6.0)
	camera.position = follow_eye
	camera.near = .05
	var lens := clampf(rad_to_deg(2.0*atan2(FRAME_HALF_HEIGHT/zoom,maxf(follow_eye.distance_to(aim),.25))),33.0,105.0)
	camera.fov = lens if first or immediate else lerpf(camera.fov,lens,response)
	var view := follow_eye-aim
	if view.length_squared()>.01:
		if looking_at_cat and str(house.payload.cat.get("room","")) == room:
			var cat_aim: Vector3 = house.cat.position+Vector3.UP*.24
			if aim.distance_squared_to(cat_aim)<7.5:
				aim = aim.lerp(cat_aim,.16)
		camera.look_at(aim)
	avatar.face_camera_yaw = clampf(wrapf(atan2(view.x,view.z)-heading,-PI,PI),-.73,.73)*(1.0-lying)

## Bring the boom in line with the opening as the actor crosses the shared wall.
func doorway_camera(avatar: Node3D, aim: Vector3, desired: Vector3, forward: Vector3) -> Vector3:
	var key := str(avatar.get_meta("door",""))
	if key.is_empty():
		return desired
	for door in house.house_plan.doors:
		if key != str(door.owner)+":"+str(door.side):
			continue
		var left: bool = door.side == "left"
		var across := Vector3.RIGHT if left else Vector3.BACK
		var heading := forward.dot(across)
		var center: Vector3 = house.room_offset(str(door.owner))
		center += Vector3(-3,0,float(door.center)*.5) if left else Vector3(float(door.center)*.5,0,-3)
		var distance := Vector2(avatar.position.x-center.x,avatar.position.z-center.z).length()
		var blend := (1.0-smoothstep(.32,1.45,distance))*smoothstep(.4,.85,absf(heading))
		if blend <= 0.0:
			break
		var through := aim+across*signf(heading)*.95+Vector3.UP*.87
		return clear_camera(aim,desired.lerp(through,blend))
	return desired

func front_position(aim: Vector3, center: Vector3, angle: float, height: float) -> Vector3:
	var desired := room_bounds(aim+Vector3(sin(angle)*FRONT_DISTANCE,height,cos(angle)*FRONT_DISTANCE),center)
	# Obstructions at chest level should shorten the boom, but never put the lens in the model.
	return clear_camera(aim,desired)

func room_bounds(point: Vector3, center: Vector3) -> Vector3:
	return point.clamp(center+Vector3(-2.82,.54,-2.82),center+Vector3(2.82,2.23,2.82))

func clear_camera(aim: Vector3, desired: Vector3) -> Vector3:
	var delta := desired-aim
	if delta.length_squared()<.02:
		return desired
	var query := PhysicsRayQueryParameters3D.create(aim,desired)
	var excluded: Array[RID] = []
	for i in 6:
		query.exclude = excluded
		var hit := get_world_3d().direct_space_state.intersect_ray(query)
		if hit.is_empty():
			return desired
		if hit.collider.get_meta("kind","") in ["cat","player"]:
			excluded.append(hit.rid)
		else:
			var hit_position: Vector3 = hit.position
			return aim+delta.normalized()*maxf(.17,aim.distance_to(hit_position)-.13)
	return desired
