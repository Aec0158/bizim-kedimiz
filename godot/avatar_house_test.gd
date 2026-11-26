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
	await check_wardrobe()
	if failures == 0:
		print("PASS: members' characters stand, dress, wave, hide while editing and are framed by Karakterim; every wardrobe choice fits, hats cover hair and old looks draw as before")

func styled(change: Dictionary) -> Dictionary:
	var result := look("sweep","sage")
	result.merge(change,true)
	return result

func top_of(node: Node3D, color: String) -> float:
	var high := -INF
	for mesh in node.find_children("*","MeshInstance3D",true,false):
		var paint = mesh.material_override
		if paint is StandardMaterial3D and paint.albedo_color.to_html(false) == color:
			high = maxf(high,(mesh.global_transform*mesh.get_aabb()).end.y)
	return high

func signature(node: Node3D) -> String:
	var parts: Array[String] = []
	for mesh in node.find_children("*","MeshInstance3D",true,false):
		var box: AABB = mesh.global_transform*mesh.get_aabb()
		parts.append("%.3f,%.3f,%.3f" % [box.position.x,box.position.y,box.end.y])
	parts.sort()
	return ",".join(parts)

## The richer wardrobe: every body, hair, outfit and accessory choice dresses within the chibi
## bounds, a hat always covers the hair under it, and a look saved before these fields existed
## draws exactly like the same look with the new fields at their defaults.
func check_wardrobe() -> void:
	var probe: Node3D = load("res://player_avatar.gd").new()
	root.add_child(probe)
	var revision := 10
	var outfits := [
		{"height":"tall","build":"sturdy","hair":"afro","hat":"sunhat","outer":"puffer","shoeStyle":"boots","back":"backpack"},
		{"height":"short","build":"slim","hair":"pigtails","top":"dress","bottom":"leggings","shoeStyle":"flats","headband":"catears"},
		{"hair":"long","outer":"coat","bottom":"longskirt","neck":"pearls","ears":"hoops","glasses":"cateye","makeup":"lashes","lips":"berry"},
		{"gender":"male","beard":"handlebar","beardColor":"gray","hair":"mohawk","top":"overalls","bottom":"bermuda","wrist":"beads","back":"tote"},
		{"gender":"male","beard":"goatee","hair":"spiky","top":"polo","outer":"apron","bottom":"joggers","shoeStyle":"sandals","headband":"headphones"},
		{"hair":"wavy","hairAccent":"pink","hairAccentPaint":"#efa3bd","top":"blouse","topPattern":"dots","bottom":"skirt","pajamas":"catsuit","pajamasPaint":"#e9b67e"},
		{"head":"wide","faceShape":"chubby","eyeShape":"sparkle","eyeSize":"large","nose":"snub","face":"grin","freckles":"many","mole":"cheek","hat":"crown"},
		{"head":"oval","faceShape":"heart","eyeShape":"sleepy","eyeSize":"small","nose":"pointy","face":"cat","cheeks":"rosy","hair":"bald","glasses":"sun"},
	]
	for change in outfits:
		revision += 1
		probe.dress(styled(change),revision)
		probe.update_pose({},.1,false)
		var tall := height_of(probe)
		check(tall > 1.15 and tall < 1.75,"%s fits the house (%.2f m)" % [change,tall])
		check(tall < 2.0*.88,"%s fits under a door" % change)
	var hair_paint := "985946"
	for hat in ["beanie","cap","beret","bucket","sunhat","kitty"]:
		for hair in ["afro","bun","twinbuns","manbun","mohawk","spiky","quiff","undercut","messy","curls","bangs","sweep","pixie","curtain","sidepart"]:
			revision += 1
			probe.dress(styled({"hair":hair,"hat":hat,"hatColor":"navy","hatColorPaint":"#4d5d7e","headband":"flowers"}),revision)
			var hair_top := top_of(probe,hair_paint)
			var hat_top := top_of(probe,"4d5d7e")
			check(hair_top > -INF and hat_top > -INF,"Both %s hair and the %s are drawn" % [hair,hat])
			check(hair_top < hat_top-.005,"%s hair stays under the %s (hair %.3f, hat %.3f)" % [hair,hat,hair_top,hat_top])
			check(top_of(probe,"f4b5c4") == -INF,"The %s hides the flower crown" % hat)
	# Old records carry none of the new fields; they must draw as the explicit defaults do.
	var old := look("curls","sage")
	var defaults := {"build":"average","height":"medium","head":"round","faceShape":"soft","eyeShape":"round","eyeSize":"medium",
		"nose":"button","cheeks":"soft","freckles":"none","mole":"none","beard":"none","beardColor":"same","lips":"none","makeup":"none",
		"hairAccent":"none","topPattern":"plain","outer":"none","bottomColor":"auto","shoeStyle":"sneakers","hatColor":"auto",
		"headband":"none","ears":"none","neck":"none","wrist":"none","back":"none"}
	probe.dress(old,90)
	var before := signature(probe)
	var current := old.duplicate()
	current.merge(defaults,true)
	probe.dress(current,91)
	check(signature(probe) == before,"A first-version look draws exactly like its defaults")
	check_player_animation(probe)
	probe.queue_free()
	await process_frame
	quit(1 if failures else 0)

func check_player_animation(probe: Node3D) -> void:
	var walking := {"state":"walking","moving":true}
	for step in 12:
		probe.update_pose(walking,1.0/30.0,false,.04)
	var thigh: float = probe.thighs[0].rotation.x
	for step in 6:
		probe.update_pose(walking,1.0/30.0,false,.04)
	check(probe.walk > .9 and absf(probe.thighs[0].rotation.x-thigh) > .14,"Walking plants and lifts the feet with room motion disabled")
	for dance in ["dance","dance_step","dance_spin"]:
		probe.update_pose({"state":dance,"poseTime":.4},.5,false)
		var arm: Vector3 = probe.arms[1].rotation
		var body: float = probe.body.rotation.z
		var heading: float = probe.model.rotation.y
		probe.update_pose({"state":dance,"poseTime":1.2},.5,false)
		check(arm.distance_to(probe.arms[1].rotation) > .24 and absf(probe.body.rotation.z-body) > .20,"%s animates with room motion disabled" % dance)
		if dance == "dance_spin":
			check(absf(probe.model.rotation.y-heading) > .9,"The spin turns the rig as well as the arms")
	probe.update_pose({},1.0,false)
	check(absf(wrapf(probe.model.rotation.y,-PI,PI)) < .002,"The rig returns to its heading after a dance")
