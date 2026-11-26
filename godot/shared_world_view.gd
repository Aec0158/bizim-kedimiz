extends Node3D
## Rendering and camera for the shared world. Authority and routes remain in
## the parent application. The engine receives only sampled poses and visuals.

const Avatar := preload("res://player_avatar.gd")
var house: Node3D
var actors: Dictionary = {}
var uid := ""
var focus_position := Vector3.INF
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
var frame_position := Vector3.INF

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
			house.collider(avatar,Vector3(.57,1.54,.45),Vector3(0,.77,0),"player",str(id))
			house.add_contact(avatar,Vector2(.82,.78),"round")
		avatar.dress(state.get("look",{}),int(state.get("appearanceVersion",1)))
		avatar.set_meta("area",str(state.room))
		var target: Vector3 = house.room_offset(str(state.room))+Vector3(float(state.x),float(state.get("y",0)),float(state.z))*.5
		if not avatar.moved or avatar.position.distance_squared_to(target)>1.4:
			avatar.position = target
			avatar.rotation.y = float(state.rotation)
			avatar.moved = true
		else:
			avatar.position = avatar.position.lerp(target,minf(delta*18.0,1.0))
			avatar.rotation.y = lerp_angle(avatar.rotation.y,float(state.rotation),minf(delta*11.0,1.0))
		avatar.visible = not editing
		house.set_collision(avatar,not editing)
		var contact := avatar.get_node("FloorContact") as MeshInstance3D
		contact.visible = inside and avatar.position.y < .2
		contact.position.y = .032-avatar.position.y
		avatar.update_pose(state,delta,motion)
	update_marker(frame.get("marker",{}),delta,editing)
	report_dressed()

## Which looks are built (id:version:hair), for the page's diagnostics and end-to-end tests.
func report_dressed() -> void:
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
	focus_position = Vector3.INF
	looking_at_cat = false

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

func follow_camera(camera: Camera3D, room: String, look: Vector2, delta: float, immediate: bool) -> void:
	if not has_player():
		return
	var avatar: Node3D = actors[uid]
	var center: Vector3 = house.room_offset(room)
	var aim := avatar.position+Vector3.UP*(.78 if avatar.position.y<.30 else .62)
	var yaw := .37+look.x
	if photo_pose:
		for id in actors:
			if id != uid and actors[id].position.distance_squared_to(avatar.position)<2.0:
				aim = aim.lerp(actors[id].position+Vector3.UP*.78,.5)
				yaw = avatar.rotation.y+look.x
	var elevation := clampf(.49-look.y*.75,.23,.86)
	var boom := Vector3(sin(yaw)*cos(elevation),sin(elevation),cos(yaw)*cos(elevation))*2.25
	var desired := aim+boom
	desired = room_bounds(desired,center)
	# A position close to the wall behind the player may leave no shoulder
	# room. Pull the camera toward the middle before clipping it to geometry.
	if Vector2(desired.x-aim.x,desired.z-aim.z).length()<.58:
		var inward := Vector2(center.x-aim.x,center.z-aim.z)
		if inward.length()>.1:
			inward = inward.normalized()*.85
			desired = room_bounds(desired+Vector3(inward.x,0,inward.y),center)
	desired = clear_camera(aim,desired)
	if focus_position == Vector3.INF or immediate:
		focus_position = desired
	else:
		focus_position = room_bounds(focus_position.lerp(desired,minf(delta*8.0,1.0)),center)
	focus_position = clear_camera(aim,focus_position)
	camera.position = focus_position
	if looking_at_cat and house.camera_room(house.payload.cat) == room and str(house.payload.cat.get("room","")) == room:
		var cat_aim: Vector3 = house.cat.position+Vector3.UP*.24
		if aim.distance_squared_to(cat_aim)<7.5:
			aim = aim.lerp(cat_aim,.24)
	if camera.position.distance_squared_to(aim)>.01:
		camera.look_at(aim)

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
