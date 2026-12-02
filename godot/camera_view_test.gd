extends SceneTree
## Headless: godot --headless --path godot --script res://camera_view_test.gd
## Pinch/wheel zoom math (camera_view.gd) and its wiring in integrated.gd:
## clamps, anchored zoom, pan limits, the signature close-up, and that a
## two-finger gesture never taps/walks with the emulated mouse.
const CameraView := preload("res://camera_view.gd")

func _initialize() -> void:
	call_deferred("run")

var failures := 0

## assert() inside a coroutine does not stop a headless run, so count failures.
func check(condition: bool, message := "") -> void:
	if not condition:
		failures += 1
		push_error("FAIL camera view: "+message)
		print("FAIL camera view: ",message,"\n",get_stack())

func near(a: float, b: float, eps := .0001) -> bool:
	return absf(a-b) <= eps

func run() -> void:
	var vp := Vector2(400,400)
	var base := 8.8
	var v := CameraView.new()
	# Default view is exactly today's camera.
	check(v.zoom == 1.0 and v.pan == Vector2.ZERO)
	v.step(1.0/30,vp,base)
	check(v.shown_zoom == 1.0 and v.shown_pan == Vector2.ZERO)

	# Wheel/pinch about the centre zooms without panning.
	check(v.zoom_about(2.0,vp*.5,vp*.5,vp,base))
	check(near(v.zoom,2.0) and v.pan.length() < .0001)
	# Clamped to [MIN_ZOOM, MAX_ZOOM].
	v.zoom_about(100.0,vp*.5,vp*.5,vp,base)
	check(near(v.zoom,CameraView.MAX_ZOOM))
	v.zoom_about(.001,vp*.5,vp*.5,vp,base)
	check(near(v.zoom,CameraView.MIN_ZOOM) and v.pan.length() < .0001,"Fully zoomed out recentres the room")
	check(not v.zoom_about(0.0,vp*.5,vp*.5,vp,base) and not v.zoom_about(NAN,vp*.5,vp*.5,vp,base))

	# Anchored zoom: the room point under the fingers/cursor stays under them.
	var anchor := Vector2(300,140)
	var world_before := v.pan+CameraView.screen_offset(anchor,vp,base)/v.zoom
	v.zoom_about(1.5,anchor,anchor,vp,base)
	var world_after := v.pan+CameraView.screen_offset(anchor,vp,base)/v.zoom
	check(world_before.distance_to(world_after) < .0001,"Point under the pinch stays put")

	# Pan never leaves the zoom-1 frame, at any zoom.
	var half := CameraView.half_extent(vp,base)
	for i in 40:
		v.zoom_about(1.05,Vector2(390,10),Vector2(390,10),vp,base)
		var limit := half*(1.0-1.0/v.zoom)
		check(absf(v.pan.x) <= limit.x+.0001 and absf(v.pan.y) <= limit.y+.0001,"Pan stays inside the room frame")
	check(v.pan.x > 0 and v.pan.y > 0,"Zooming at the top-right corner moves towards it")

	# Two-finger pinch: spreading zooms in, pinching zooms out, tiny distances are ignored.
	v.reset()
	check(v.pinch(Vector2(150,200),Vector2(250,200),Vector2(100,200),Vector2(300,200),vp,base))
	check(near(v.zoom,2.0))
	v.pinch(Vector2(100,200),Vector2(300,200),Vector2(150,200),Vector2(250,200),vp,base)
	check(near(v.zoom,1.0))
	check(not v.pinch(Vector2(200,200),Vector2(202,200),Vector2(100,200),Vector2(300,200),vp,base))
	# Two-finger drag while zoomed pans along with the fingers.
	v.zoom_about(2.0,vp*.5,vp*.5,vp,base)
	var pan_before := v.pan
	v.pinch(Vector2(150,200),Vector2(250,200),Vector2(130,200),Vector2(230,200),vp,base)
	check(near(v.zoom,2.0) and v.pan.x > pan_before.x,"Dragging left reveals the right side")

	# Smooth: eases towards the target, snaps when immediate (reduced motion).
	v.reset()
	v.shown_zoom = 1.0
	v.shown_pan = Vector2.ZERO
	v.zoom_about(2.0,vp*.5,vp*.5,vp,base)
	v.step(1.0/30,vp,base)
	check(v.shown_zoom > 1.0 and v.shown_zoom < 2.0)
	for i in 120:
		v.step(1.0/30,vp,base)
	check(near(v.shown_zoom,2.0))
	v.reset()
	v.step(1.0/30,vp,base,true)
	check(v.shown_zoom == 1.0)

	# Signature close-up: zooms in on the cat, then returns to the user's view.
	v.reset()
	v.focus = Vector2(1.0,-.5)
	var goal := v.target(vp,base)
	check(near(goal[0],CameraView.SIGNATURE_ZOOM) and (goal[1] as Vector2).distance_to(Vector2(1.0,-.5)) < .0001)
	v.focus = Vector2(100,100)
	goal = v.target(vp,base)
	check((goal[1] as Vector2).x <= half.x*(1.0-1.0/CameraView.SIGNATURE_ZOOM)+.0001,"Close-up stays framed")
	v.zoom_about(2.4,vp*.5,vp*.5,vp,base)
	check(v.focus == null,"A user pinch cancels the close-up")
	v.focus = Vector2.ZERO
	check(near(v.target(vp,base)[0],2.4),"Close-up never zooms out a user who zoomed further")
	v.focus = null
	check(near(v.target(vp,base)[0],2.4))

	# Room-switch glide: eased (still at both ends), monotonic, 0.6–1 s, a small arc.
	check(near(CameraView.glide_ease(0.0),0.0) and near(CameraView.glide_ease(1.0),1.0) and near(CameraView.glide_ease(.5),.5),"Glide ease endpoints")
	check(CameraView.glide_ease(.05) < .01 and CameraView.glide_ease(.95) > .99,"Glide starts and ends gently")
	var last := -1.0
	for i in 21:
		var e := CameraView.glide_ease(i/20.0)
		check(e >= last,"Glide ease is monotonic")
		last = e
	check(CameraView.glide_length(6.0) >= .75 and CameraView.glide_length(6.0) <= .95 and CameraView.glide_length(8.5) <= 1.0,"Neighbour glide ≈0.85 s, diagonal ≤1 s")
	check(CameraView.glide_arc_amount(CameraView.glide_arc(6.0),.5) > .05 and CameraView.glide_arc_amount(.1,1.0) == 0.0,"Zoom-out arc mid-glide only")

	var portrait := Vector2(390,680)
	check(CameraView.inside_fov(portrait,1.0)>CameraView.inside_fov(Vector2(1200,680),1.0),"Portrait makes room for the scene horizontally")
	check(CameraView.inside_fov(portrait,1.5)<CameraView.inside_fov(portrait,1.0),"Indoor pinch narrows the lens")
	var seat := CameraView.inside_eye({})
	var occupied := {"cabinet":{"x":seat.x*2,"y":0,"z":seat.z*2,"bounds":{"w":2,"d":2,"h":3.2}}}
	check(CameraView.inside_eye(occupied)!=seat,"Moves the eye away from tall furniture")
	v.drag_inside(Vector2(1000,1000),portrait)
	check(v.inside_look==CameraView.INSIDE_LOOK_LIMIT,"Drag clamps yaw and pitch")
	v.zoom_inside(100.0)
	check(near(v.inside_zoom,CameraView.INSIDE_MAX_ZOOM),"Indoor zoom has a useful upper bound")
	v.reset_inside()
	v.aim_inside(seat,Vector3(0,.26,1.2))
	check(v.inside_look.y < 0.0,"Aiming at the cat looks down")
	eye_fov_checks()

	await integrated_checks()
	if failures:
		print("FAIL camera view: %d check(s) failed" % failures)
		quit(1)
		return
	print("PASS camera view: clamp, anchored pinch/wheel, framed pan, smoothing, signature close-up, two-finger gestures never tap")
	quit()

func touch(index: int, pos: Vector2, pressed: bool) -> InputEventScreenTouch:
	var e := InputEventScreenTouch.new()
	e.index = index
	e.position = pos
	e.pressed = pressed
	return e

func drag(index: int, pos: Vector2) -> InputEventScreenDrag:
	var e := InputEventScreenDrag.new()
	e.index = index
	e.position = pos
	return e

func mouse(pos: Vector2, pressed: bool) -> InputEventMouseButton:
	var e := InputEventMouseButton.new()
	e.button_index = MOUSE_BUTTON_LEFT
	e.position = pos
	e.pressed = pressed
	return e

## integrated.gd: payload-driven house, as in the web build.
func integrated_checks() -> void:
	var house = load("res://integrated.gd").new()
	root.add_child(house)
	await process_frame
	house.payload = {"room":"home","sceneRevision":1,"layout":{"items":{},"look":{"wallpaper":"panels","wall":"#f6efdb","floor":"stone","floorColor":"#e6d6b9","background":"#e8cbb0"}},"care":{},"quality":"balanced","cat":{"x":0,"z":2.4,"route":[],"mode":"idle","thought":"","emotion":"happy"},
		"lighting":{"mode":"day","sunColor":"#fff1d6","lampsOn":false,"background":"#fff3dd"},"pet":{"name":"Misket","signatureAt":0},"motion":true,"selected":null,"editing":false}
	await process_frame
	await process_frame
	var size: Vector2 = house.get_viewport().get_visible_rect().size
	var base: float = house.base_camera_size()
	check(near(house.camera.size,base),"Unzoomed camera keeps today's framing")
	# Pinch with emulated-mouse events of the first finger in between.
	var c := size*.5
	house._input(touch(7,c-Vector2(40,0),true))
	house._unhandled_input(mouse(c-Vector2(40,0),true))
	house._input(touch(31,c+Vector2(40,0),true))
	check(house.multi_touch)
	house._input(drag(7,c-Vector2(90,0)))
	house._input(drag(31,c+Vector2(90,0)))
	check(house.view.zoom > 2.0,"Spreading two fingers zooms in (zoom %f)" % house.view.zoom)
	# The emulated mouse of finger 7 must not press/tap/walk during the pinch.
	var pressed_at: Vector2 = house.press_position
	house._unhandled_input(mouse(Vector2(5,5),true))
	check(house.press_position == pressed_at,"Mouse ignored while two fingers are down")
	house._input(touch(31,c+Vector2(90,0),false))
	house._input(touch(7,c-Vector2(90,0),false))
	house._unhandled_input(mouse(Vector2(6,6),true))
	check(house.multi_touch and house.press_position == pressed_at,"Still blocked during the same input flush")
	await process_frame
	check(not house.multi_touch,"A later single tap works again")
	for i in 30:
		await process_frame
	check(house.camera.size < base*.6,"Camera narrowed: %f vs %f" % [house.camera.size,base])
	# The editor's overview command resets the zoom.
	house.payload.command = {"id":1,"type":"overview"}
	for i in 3:
		await process_frame
	check(house.view.zoom == 1.0)
	# Signature request token: plays once, centres the camera, no wall clock.
	house.payload.pet = {"name":"Misket","signatureAt":1234567890123.0}
	await process_frame
	check(house.cat.signature_active and house.cat.signature_id == "misket_stretch","Misket signature plays in the house")
	check(house.view.focus is Vector2,"Close-up while the signature plays")
	house.cat.signature_time = 99.0
	await process_frame
	await process_frame
	check(not house.cat.signature_active and house.view.focus == null,"Close-up ends with the signature")
	# A try-on switches the cat and requests its signature in the same payload;
	# an old token (any age, any clock) still plays once on the rebuilt cat.
	house.payload.pet = {"name":"Misket","character":"cat_galaxy","signatureAt":1000.0}
	house.payload.sceneRevision = 2
	await process_frame
	check(house.cat.character == "cat_galaxy" and house.cat.signature_active and house.cat.signature_id == "star_burst","Rebuilt try-on cat plays its signature regardless of token age")
	house.payload.sceneRevision = 3
	house.payload.pet = {"name":"Misket","character":"cat_galaxy","signatureAt":1000.0,"accessory":"bow"}
	house.cat.end_signature()
	await process_frame
	check(not house.cat.signature_active,"A rebuild never replays an acknowledged token")
	house.payload.cameraMode = "inside"
	await process_frame
	check(house.camera.projection==Camera3D.PROJECTION_PERSPECTIVE,"Indoor view uses perspective")
	check(house.rooms.home.enclosure.visible and house.camera.position.z<3.0 and house.camera.position.y<2.3,"Eye is inside the enclosed room")
	house.payload.editing = true
	await process_frame
	check(house.camera.projection==Camera3D.PROJECTION_ORTHOGONAL and not house.rooms.home.enclosure.visible,"Editor keeps the unobstructed plan")
	house.payload.editing = false
	await process_frame
	check(house.camera.projection==Camera3D.PROJECTION_PERSPECTIVE,"Leaving the editor restores indoor view")
	house.queue_free()
	await process_frame

## First person ("Göz hizası"): the lens is set by its width, so a portrait phone sees as much of
## the room across as a laptop does; the pinch stays within 75 to 110 degrees across.
func eye_fov_checks() -> void:
	var phone := Vector2(390,844)
	var across := CameraView.across_of(CameraView.eye_fov(phone,1.0),phone)
	check(across >= 88.0 and across <= 100.0,"A portrait phone sees about 90 degrees across (got %.1f)" % across)
	var tall := CameraView.eye_fov(phone,1.0)
	check(tall > 120.0 and tall <= CameraView.EYE_FOV_TALL,"Portrait height follows from the width, capped (got %.1f)" % tall)
	var wide := CameraView.across_of(CameraView.eye_fov(phone,CameraView.EYE_MIN_ZOOM),phone)
	var close := CameraView.across_of(CameraView.eye_fov(phone,CameraView.EYE_MAX_ZOOM),phone)
	check(wide > across+5.0 and wide <= 110.5,"Pinching out widens towards 110 degrees (got %.1f)" % wide)
	check(close < across and close >= 74.5 and close <= 78.0,"Pinching in narrows to about 75 degrees (got %.1f)" % close)
	check(is_equal_approx(CameraView.eye_fov(phone,100.0),CameraView.eye_fov(phone,CameraView.EYE_MAX_ZOOM)),"Zoom is clamped")
	for screen in [Vector2(1280,720),Vector2(1440,900),Vector2(844,390)]:
		var fov := CameraView.eye_fov(screen,1.0)
		var sideways := CameraView.across_of(fov,screen)
		check(fov >= 46.0 and fov <= 75.0 and absf(sideways-90.0) < 1.0,"Landscape %s keeps a natural lens (%.1f tall, %.1f across)" % [screen,fov,sideways])
	var tablet := Vector2(768,1024)
	check(absf(CameraView.across_of(CameraView.eye_fov(tablet,1.0),tablet)-90.0) < 1.0,"A portrait tablet sees 90 degrees across too")
	check(CameraView.EYE_NEAR <= .05 and CameraView.EYE_NEAR >= .02,"The eye lens has a close near plane")
