extends SceneTree
## Headless: godot --headless --path godot --script res://first_person_test.gd
## "Göz hizası" (first person) at your own character's eyes in the inside view: eye height at
## chibi scale, looking where the character faces, your own body hidden (the partner and Misket
## stay), damped turns while walking, the seat's view when seated, a soft look up when asleep, the
## lens kept inside the room, and the other rooms' contents skipped while you are inside one.
## The lens is about 90 degrees across on a portrait phone, and your own forearms and hands (skin
## and sleeve colours from your look) sit in the lower corners, posed for walking, petting, sitting
## and sleeping.

const CameraView := preload("res://camera_view.gd")
var failures := 0
var house

func _initialize() -> void:
	call_deferred("run")

func check(condition: bool, message := "") -> void:
	if not condition:
		failures += 1
		push_error("FAIL first person: "+message)
		print("FAIL first person: ",message)

func layout(room: String, items := {}) -> Dictionary:
	return {"items":items,"look":{"wallpaper":"panels","wall":"#f6efdb","floor":"stone" if room in ["feed","bath"] else "oak","floorColor":"#e6d6b9","background":"#e8cbb0"}}

func look(hair: String) -> Dictionary:
	return {"skin":"peach","skinPaint":"#f2c5a7","eyes":"hazel","eyesPaint":"#7b5443","hair":hair,"hairColor":"auburn","hairColorPaint":"#985946",
		"brows":"soft","face":"smile","top":"hoodie","topColor":"sage","topColorPaint":"#7d9b80","bottom":"denim","bottomPaint":"#62738a",
		"shoes":"cream","shoesPaint":"#ebe0cc","pajamas":"none","glasses":"none","hat":"none","accessory":"none"}

func player(x: float, z: float, rotation: float, state := "idle", moving := false, room := "home") -> Dictionary:
	return {"look":look("curls"),"appearanceVersion":1,"room":room,"x":x,"z":z,"y":0,"rotation":rotation,"moving":moving,"state":state,"poseTime":.4}

var me := {}
var you := {}
func payload(mode := "inside", eye := true, quality := "balanced") -> Dictionary:
	var room := str(me.get("room","home"))
	var items := {"plant":{"product":"plant","x":3.5,"y":0,"z":-3.5,"rotation":0,"color":"#7d9b80","scale":1,"wall":"floor","dimensions":{"w":.6,"h":1.0,"d":.6},"bounds":{"w":.6,"h":1.0,"d":.6}}}
	return {"room":room,"sceneRevision":1,"layout":layout(room,items),"care":{},"quality":quality,"editing":false,"selected":null,"issue":"",
		"cat":{"x":2.0,"z":2.4,"route":[],"mode":"idle","thought":"","emotion":"happy","room":room},"cameraMode":mode,"firstPerson":eye,
		"lighting":{"mode":"day","sunColor":"#fff1d6","lampsOn":false,"background":"#fff3dd"},"pet":{"name":"Misket"},"motion":true,
		"life":{"uid":"me","players":{"me":me,"you":you},"doors":[],"marker":{},"photo":false}}

func send(data: Dictionary, frames := 3) -> void:
	house.take_snapshot([JSON.stringify(data)])
	for i in frames:
		await process_frame

func forward_yaw() -> float:
	var f: Vector3 = -house.camera.global_basis.z
	return atan2(f.x,f.z)

func run() -> void:
	house = load("res://integrated.gd").new()
	root.add_child(house)
	await process_frame
	me = player(0,1.0,PI)
	you = player(2.2,-1.6,0)
	var first := payload()
	first["rooms"] = {"home":layout("home",first.layout.items),"sleep":layout("sleep",{"bed":{"product":"plant","x":0,"y":0,"z":0,"rotation":0,"color":"#7d9b80","scale":1,"wall":"floor","dimensions":{"w":.6,"h":1.0,"d":.6},"bounds":{"w":.6,"h":1.0,"d":.6}}}),"feed":layout("feed"),"bath":layout("bath")}
	await send(first,24)
	var view = house.shared_view
	check(is_instance_valid(view) and view.has_player(),"Your character is in the house")
	check(house.eye_view,"First person is on in the inside view")
	var avatar: Node3D = view.actors.me
	var partner: Node3D = view.actors.you
	check(not avatar.visible,"Your own head and body are not drawn at eye level")
	var tap_collider := avatar.find_children("*","StaticBody3D",false,false)[0] as StaticBody3D
	check(tap_collider.collision_layer == 0,"Taps at eye height pass through your own character")
	check(partner.visible and house.cat.visible,"The partner and Misket stay visible")
	var eye: Vector3 = house.camera.global_position
	var floor_y: float = house.room_offset("home").y
	check(eye.y-floor_y > 1.0 and eye.y-floor_y < 1.4,"Eye height suits the chibi (got %.2f)" % (eye.y-floor_y))
	check(Vector2(eye.x-avatar.position.x,eye.z-avatar.position.z).length() < .3,"The lens is at the character, not behind it")
	check(absf(wrapf(forward_yaw()-avatar.rotation.y,-PI,PI)) < .08,"It looks where the character faces (yaw %.2f vs %.2f)" % [forward_yaw(),avatar.rotation.y])
	check(house.camera.rotation.x < 0 and house.camera.rotation.x > -.4,"A slight downward look shows the floor ahead")
	var fov: float = house.camera.fov
	var screen: Vector2 = house.get_viewport().get_visible_rect().size
	var across: float = CameraView.across_of(fov,screen)
	check(absf(across-CameraView.eye_fov_across(1.0)) < 1.0 and across >= 88.0,"A wide lens, about 90 degrees across (got %.1f across, %.1f tall)" % [across,fov])
	check(house.camera.near <= .035,"The near plane is close so walls never cut into the wide lens")
	await check_arms(avatar)

	# Other rooms' furniture, floors and ceilings are skipped inside; the room you are in is drawn.
	check(house.rooms.home.items.plant.visible,"The room you are in keeps its furniture")
	check(not house.rooms.sleep.items.bed.visible and not house.rooms.sleep.enclosure.visible,"A room behind a closed door is not drawn")
	check(not house.garden.visible,"The garden is skipped indoors")

	var wardrobe := payload()
	wardrobe["avatars"] = {"focus":{"id":"me","top":.08,"bottom":.46}}
	await send(wardrobe,4)
	check(house.framing and avatar.visible,"The changing room shows your own character while editing the look")
	await send(payload(),4)
	check(house.eye_view and not avatar.visible,"The eye camera returns after the wardrobe closes")

	# Drag to look around; pinch narrows the lens within limits.
	var before := forward_yaw()
	house.view.drag_eye(Vector2(120,0),Vector2(390,844))
	await send(payload(),12)
	check(absf(wrapf(forward_yaw()-before,-PI,PI)) > .3,"A drag turns the view")
	house.view.zoom_eye(10.0)
	await send(payload(),20)
	check(house.camera.fov < fov and CameraView.across_of(house.camera.fov,screen) >= 74.5,"Pinch narrows the lens, within limits")
	house.view.zoom_eye(.01)
	await send(payload(),20)
	check(house.camera.fov > fov and CameraView.across_of(house.camera.fov,screen) <= 110.5,"Pinch widens the lens, within limits")
	house.view.zoom_eye(1.0/house.view.eye_zoom)

	# Walking: the view eases to the walking direction without a jerk in any frame.
	var largest := 0.0
	var last := forward_yaw()
	var last_position: Vector3 = house.camera.global_position
	var largest_step := 0.0
	for i in 40:
		me = player(-1.0+i*.05,1.0,PI*.5,"walking",true)
		await send(payload(),1)
		var yaw := forward_yaw()
		largest = maxf(largest,absf(wrapf(yaw-last,-PI,PI)))
		largest_step = maxf(largest_step,house.camera.global_position.distance_to(last_position))
		last = yaw
		last_position = house.camera.global_position
	check(absf(wrapf(forward_yaw()-PI*.5,-PI,PI)) < .35,"After walking the view faces the way you walked (%.2f)" % forward_yaw())
	check(largest < .2,"No turn jerks between frames (largest %.3f rad)" % largest)
	check(largest_step < .2,"No position jumps between frames (largest %.3f)" % largest_step)

	# A character facing a wall: the lens stays in the room, never in the wall.
	me = player(-5.4,0,-PI*.5)
	await send(payload(),40)
	var local: Vector3 = house.camera.global_position-(house.room_offset("home") as Vector3)
	check(local.x > -2.9 and absf(local.z) < 2.9,"The lens stays inside the room (%.2f, %.2f)" % [local.x,local.z])

	# Seated: the view stays at the seat, lower than standing.
	me = player(0,1.0,0,"idle")
	await send(payload(),30)
	var standing: float = house.camera.global_position.y
	me = player(0,1.0,0,"sitting")
	me["support"] = .8
	await send(payload(),40)
	check(house.camera.global_position.y < standing-.08,"Seated, the view is at the seat (%.2f < %.2f)" % [house.camera.global_position.y,standing])
	check(not avatar.visible,"Seated, your own body still does not fill the view")
	var arms: Node3D = view.arms
	var lap := screen_spot(arms,1)
	check(arms.visible and lap.y > .72 and absf(lap.x-.5) < .25,"Seated, the hands rest on the lap, low and together (%s)" % lap)
	check(absf(wrapf(forward_yaw()-avatar.rotation.y,-PI,PI)) < .1,"Seated, the view looks out from the seat (yaw %.2f vs %.2f)" % [forward_yaw(),avatar.rotation.y])

	# Asleep: a soft look up towards the ceiling.
	me = player(0,1.0,0,"sleeping")
	me["support"] = .9
	await send(payload(),90)
	check(house.camera.rotation.x > .18,"Asleep the view drifts up towards the ceiling (pitch %.2f)" % house.camera.rotation.x)
	check(house.camera.global_position.y < 2.2,"Below the ceiling")
	check(not view.arms.get_node("RightArm").visible,"Asleep the hands are tucked away")

	# Off again: the follow camera returns and your character is drawn.
	me = player(0,1.0,0)
	await send(payload("inside",false),8)
	check(not house.eye_view and avatar.visible,"The follow view shows your character again")
	check(not view.arms.visible and house.camera.near >= .05,"The follow view has no first-person hands and the usual near plane")
	# Plan view: every room is drawn again, with the garden.
	await send(payload("plan",true),8)
	check(not house.eye_view,"First person is only for the inside view")
	check(house.rooms.sleep.items.bed.visible and house.garden.visible,"The plan view draws the whole house")

	await check_eye_editor()
	await check_door_walk("plan",false)
	await check_door_walk("inside",false)
	await check_door_walk("inside",true)

	house.queue_free()
	await process_frame
	if failures == 0:
		print("PASS first person: eye height, own body hidden, damped walk, seat and sleep views, room bounds, unseen rooms skipped, eye-level editor")
	quit(1 if failures else 0)

func hand_spot(arms: Node3D, index: int) -> Vector3:
	return (arms.get_child(index) as Node3D).position

## Where a wrist is on the screen, as fractions of the width and height.
func screen_spot(arms: Node3D, index: int) -> Vector2:
	var arm := arms.get_child(index) as Node3D
	return house.camera.unproject_position(arm.global_position)/house.get_viewport().get_visible_rect().size

## Your forearms and hands: children of the lens, in the lower corners, dressed in your look.
func check_arms(avatar: Node3D) -> void:
	var arms: Node3D = house.shared_view.arms
	check(is_instance_valid(arms) and arms.visible and arms.get_parent() == house.camera,"Your own hands are drawn with the eye lens")
	if not is_instance_valid(arms):
		return
	var left := screen_spot(arms,0)
	var right := screen_spot(arms,1)
	check(left.x < .35 and right.x > .65 and left.y > .6 and right.y > .6 and left.y < .9 and hand_spot(arms,0).z < -.2,"The hands sit in the lower corners, ahead of the lens (%s, %s)" % [left,right])
	for index in 2:
		check(house.camera.is_position_in_frustum((arms.get_child(index) as Node3D).global_position),"Each hand is in view")
	var palm := (arms.get_child(1).get_node("Hand").get_child(2) as MeshInstance3D).material_override as StandardMaterial3D
	var sleeve := (arms.get_child(1).get_node("Sleeve") as MeshInstance3D).material_override as StandardMaterial3D
	check(palm.albedo_color.is_equal_approx(Color("#f2c5a7")) and sleeve.albedo_color.is_equal_approx(Color("#7d9b80")),"Skin and the hoodie's sleeve colour come from your look")
	check(palm.no_depth_test and sleeve.no_depth_test,"The hands are drawn over the room so they never cut into a wall")
	var pieces := arms.find_children("*","MeshInstance3D",true,false)
	check(pieces.size() <= 14,"A handful of low-poly pieces (%d)" % pieces.size())
	# A jacket over the top: the sleeves take the coat colour; a tee shows bare forearms.
	var dressed := me.duplicate(true)
	dressed.look.merge({"outer":"coat","outerPaint":"#a8805f"},true)
	dressed.appearanceVersion = 2
	me = dressed
	await send(payload(),2)
	sleeve = (arms.get_child(1).get_node("Sleeve") as MeshInstance3D).material_override as StandardMaterial3D
	check(sleeve.albedo_color.is_equal_approx(Color("#a8805f")),"A coat's sleeve covers the forearm")
	dressed.look.erase("outer")
	dressed.look.erase("outerPaint")
	dressed.look.top = "tee"
	dressed.appearanceVersion = 3
	me = dressed
	await send(payload(),2)
	sleeve = (arms.get_child(1).get_node("Sleeve") as MeshInstance3D).material_override as StandardMaterial3D
	check(sleeve.albedo_color.is_equal_approx(Color("#f2c5a7")),"Short sleeves leave the forearm bare")
	# Walking bobs the hands in step; reduced motion keeps them still.
	var rest := hand_spot(arms,1)
	var lowest := INF
	var highest := -INF
	for i in 16:
		var stepping := me.duplicate(true)
		stepping.merge({"x":me.x+.06,"state":"walking","moving":true},true)
		me = stepping
		await send(payload(),1)
		lowest = minf(lowest,hand_spot(arms,1).z)
		highest = maxf(highest,hand_spot(arms,1).z)
	check(highest-lowest > .01,"The hands swing with the stride (%.3f)" % (highest-lowest))
	# Petting Misket: the hands reach forward and down.
	var petting := me.duplicate(true)
	petting.merge({"state":"petting","moving":false},true)
	me = petting
	await send(payload(),40)
	var pat := hand_spot(arms,1)
	check(pat.z < rest.z-.05,"Petting reaches forward (%s vs %s)" % [pat,rest])
	check(house.camera.rotation.x < -.4,"Petting tips the view down to the hands (pitch %.2f)" % house.camera.rotation.x)
	var still := payload()
	still["motion"] = false
	await send(still,30)
	var b := hand_spot(arms,1)
	await send(still,5)
	check(b.distance_to(hand_spot(arms,1)) < .002,"Reduced motion holds the hands still")
	var idle := me.duplicate(true)
	idle.merge({"state":"idle","x":0,"z":1.0,"rotation":PI},true)
	idle.look = look("curls")
	idle.appearanceVersion = 1
	me = idle
	await send(payload(),40)

func check_eye_editor() -> void:
	me = player(-1.2,-.8,.7)
	var playing := payload()
	playing["motion"] = false
	await send(playing,8)
	var position: Vector3 = house.camera.position
	var heading := forward_yaw()
	var editing := playing.duplicate(true)
	editing.merge({"editing":true,"editorEye":true,"cameraMode":"plan","firstPerson":false},true)
	await send(editing)
	check(house.editor_eye and not house.cat.visible,"Editing at eye level keeps the room visible and leaves the foreground clear")
	check(house.camera.position.is_equal_approx(position) and is_equal_approx(forward_yaw(),heading),"Opening the editor keeps the player's eye position and heading")

	editing["life"] = {}
	var directions := {"front":Vector3.BACK,"left":Vector3.LEFT,"back":Vector3.FORWARD,"right":Vector3.RIGHT}
	var token := 0
	for wall in directions:
		token += 1
		editing["editorTarget"] = {"wall":wall,"token":token}
		await send(editing)
		var direction: Vector3 = directions[wall]
		var forward: Vector3 = -house.camera.global_basis.z
		check(house.editor_eye and absf(house.camera.position.y-1.42)<.01 and forward.dot(direction)>.96,"The editor can frame the %s wall at eye height without a player" % wall)

	await send(playing,8)
	check(not house.editor_eye and house.eye_view and house.cat.visible,"Leaving the editor restores first person and the cat")

func check_door_walk(mode: String, eye: bool) -> void:
	me = player(-3.8,0,-PI*.5)
	var route := payload(mode,eye)
	route["motion"] = false
	route["travelMotion"] = true
	await send(route,34)
	if mode == "inside":
		if eye:
			house.view.zoom_eye(1.2)
		else:
			house.view.zoom_inside(1.2)
	var start: Vector3 = house.camera.position
	var last := start
	var largest_step := 0.0
	var distance_in_first_room := 0.0
	var fade := 0.0
	for frame in 64:
		var x := -3.8-float(frame)*.078
		var room := "home" if x >= -6.0 else "sleep"
		me = player(x if room == "home" else x+12,0,-PI*.5,"room_transition",true,room)
		me["door"] = "home:left"
		route = payload(mode,eye)
		route["motion"] = false
		route["travelMotion"] = true
		route.life.doors = ["home:left"]
		await send(route,1)
		var current: Vector3 = house.camera.position
		if room == "home":
			distance_in_first_room = maxf(distance_in_first_room,current.distance_to(start))
		largest_step = maxf(largest_step,current.distance_to(last))
		fade = maxf(fade,house.dip)
		last = current
	var label := mode+" eye" if eye else mode
	check(distance_in_first_room > .42,"%s follows while walking within a room (%.3f m)" % [label,distance_in_first_room])
	check(house.anchor_room == "sleep" and last.x < start.x-1.65,"%s travels into the next room" % label)
	check(largest_step < .42 and fade < .01,"%s crosses the doorway without a jump or fade (%.3f m, fade %.3f)" % [label,largest_step,fade])
	if mode == "inside":
		var zoom: float = house.view.eye_zoom if eye else house.view.inside_zoom
		check(is_equal_approx(zoom,1.2),"%s keeps the zoom while crossing a doorway" % label)
