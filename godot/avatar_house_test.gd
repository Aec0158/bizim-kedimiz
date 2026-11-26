extends SceneTree
## Headless: godot --headless --path godot --script res://avatar_house_test.gd
## The normal (non-shared) house draws the members' own characters from payload.avatars: they
## stand where the page puts them, are dressed in their looks, fit under the doors, hide while
## the room is edited, never take over the camera, and "Karakterim" frames your own character
## in the band of the screen the editor leaves visible.

var failures := 0
var house

func _initialize() -> void:
	call_deferred("run")

func check(condition: bool, message := "") -> void:
	if not condition:
		failures += 1
		push_error("FAIL avatars: "+message)
		print("FAIL avatars: ",message)

func layout(room: String) -> Dictionary:
	return {"items":{},"look":{"wallpaper":"panels","wall":"#f6efdb","floor":"stone" if room in ["feed","bath"] else "oak","floorColor":"#e6d6b9","background":"#e8cbb0"}}

func look(hair: String, top: String) -> Dictionary:
	return {"skin":"peach","skinPaint":"#f2c5a7","eyes":"hazel","eyesPaint":"#7b5443","hair":hair,"hairColor":"auburn","hairColorPaint":"#985946",
		"brows":"soft","face":"smile","top":"hoodie","topColor":top,"topColorPaint":"#7d9b80","bottom":"denim","bottomPaint":"#62738a",
		"shoes":"cream","shoesPaint":"#ebe0cc","pajamas":"none","glasses":"round","hat":"none","accessory":"scarf"}

func player(hair: String, x: float, version := 1, state := "idle") -> Dictionary:
	return {"look":look(hair,"sage"),"appearanceVersion":version,"room":"home","x":x,"z":.6,"y":0,"rotation":0.0,"moving":false,"state":state,"poseTime":.4}

func payload(avatars, editing := false, mode := "plan") -> Dictionary:
	var data := {"room":"home","sceneRevision":1,"layout":layout("home"),"care":{},"quality":"balanced","editing":editing,"selected":null,"issue":"",
		"cat":{"x":3.5,"z":-3,"route":[],"mode":"idle","thought":"","emotion":"happy"},"cameraMode":mode,
		"lighting":{"mode":"day","sunColor":"#fff1d6","lampsOn":false,"background":"#fff3dd"},"pet":{"name":"Misket"},"motion":true,"life":null}
	data["avatars"] = avatars
	return data

func send(data: Dictionary, frames := 3) -> void:
	house.take_snapshot([JSON.stringify(data)])
	for i in frames:
		await process_frame

func height_of(node: Node3D) -> float:
	var low := INF
	var high := -INF
	for mesh in node.find_children("*","MeshInstance3D",true,false):
		if mesh.name == "FloorContact":
			continue
		var box: AABB = mesh.global_transform*mesh.get_aabb()
		low = minf(low,box.position.y)
		high = maxf(high,box.end.y)
	return high-low

func run() -> void:
	house = load("res://integrated.gd").new()
	root.add_child(house)
	await process_frame
	var first := payload(null)
	first["rooms"] = {"home":layout("home"),"sleep":layout("sleep"),"feed":layout("feed"),"bath":layout("bath")}
	await send(first,8)
	check(not is_instance_valid(house.shared_view),"No characters, no character view")

	var both := {"players":{"me":player("curls",-1.5),"you":player("bun",1.4)},"focus":null}
	await send(payload(both),4)
	var view = house.shared_view
	check(is_instance_valid(view),"Saved characters create the view")
	check(view.actors.size() == 2,"Both members stand in the house (got %d)" % view.actors.size())
	check(not view.has_player(),"The characters never take over the camera or taps")
	var me: Node3D = view.actors.get("me")
	var you: Node3D = view.actors.get("you")
	check(me.position.is_equal_approx(house.room_offset("home")+Vector3(-.75,0,.3)),"Characters stand at the page's floor spot (got %s)" % me.position)
	check(me.position.distance_to(you.position) > 1.2,"The two characters do not overlap")
	check(me.visible and you.visible,"Characters are visible outside the editor")
	check(me.appearance.get("hair") == "curls" and you.appearance.get("hair") == "bun","Each character wears its own look")
	check(view.dressed == "me:1:curls,you:1:bun","The dressed looks are reported (got %s)" % view.dressed)
	var tall := height_of(me)
	check(tall > 1.25 and tall < 1.7,"Chibi height suits the furniture (got %.2f)" % tall)
	check(tall < 2.0*.85,"Characters fit comfortably under a 2 m door (got %.2f)" % tall)

	var changed := {"players":{"me":player("sweep",-1.5,2,"wave"),"you":player("bun",1.4)},"focus":null}
	await send(payload(changed),4)
	check(view.actors.me.appearance.get("hair") == "sweep" and view.actors.me.version == 2,"A new version re-dresses the character")
	check(view.actors.me.pose_kind == "wave","A fresh save waves")

	await send(payload(changed,true),3)
	check(not view.actors.me.visible and not view.actors.you.visible,"Characters step aside while the room is edited")
	await send(payload(changed),3)
	check(view.actors.me.visible,"Characters return after editing")

	# Karakterim open: a portrait camera on your own character inside the visible band.
	var plan_projection: int = house.camera.projection
	var framed := {"players":changed.players,"focus":{"id":"me","top":.08,"bottom":.46}}
	await send(payload(framed),6)
	check(house.framing,"The editor frames your character")
	check(house.camera.projection == Camera3D.PROJECTION_FRUSTUM,"The portrait camera uses a shifted lens")
	var size: Vector2 = house.get_viewport().get_visible_rect().size
	var head: Vector2 = house.camera.unproject_position(view.actors.me.position+Vector3.UP*1.35)
	var feet: Vector2 = house.camera.unproject_position(view.actors.me.position+Vector3.UP*.05)
	check(head.y/size.y > .06 and feet.y/size.y < .48,"The whole character sits in the visible band (head %.2f, feet %.2f)" % [head.y/size.y,feet.y/size.y])
	check((feet.y-head.y)/size.y > .22,"The character fills the band (%.2f)" % ((feet.y-head.y)/size.y))
	check(not house.camera.is_position_behind(view.actors.me.position),"The camera looks at the character")
	await send(payload(changed),4)
	check(not house.framing and house.camera.projection == plan_projection,"Closing the editor restores the house view")

	await send(payload({"players":{"me":player("sweep",-1.5,2)},"focus":null}),3)
	check(view.actors.size() == 1 and not view.actors.has("you"),"A member without a character is not drawn")
	await send(payload(null),3)
	check(view.actors.is_empty(),"No avatars clears the characters")

	house.queue_free()
	await process_frame
	if failures == 0:
		print("PASS: members' characters stand, dress, wave, hide while editing and are framed by Karakterim")
	quit(1 if failures else 0)
