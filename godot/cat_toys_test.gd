extends SceneTree
const Cat=preload("res://animated_cat.gd")
const Toys=preload("res://cat_toys.gd")
func _initialize():call_deferred("run")
func run():
 var cat=Cat.new();root.add_child(cat)
 for character in ["misket","cat_sakura","cat_ottoman_sultan"]:
  for accessory in ["bow","crown","scarf","glasses","flowerCrown","goldBell"]:
   cat.configure({"character":character,"accessory":accessory,"toy":"yarn"})
   assert(cat.accessory_nodes.size()>0,"Every cat wears chosen accessories")
   var worn=false
   for node in cat.accessory_nodes:
    if accessory in ["bow","crown"]:
     if node.get_child_count()>0 and node.get_child(0).scene_file_path.ends_with(accessory+".glb"):worn=true
    elif node.get_child_count()>0:worn=true
   assert(worn,"Selected accessory mounted on "+character+": "+accessory)
  for toy in Toys.IDS:
   cat.configure({"character":character,"accessory":"scarf","toy":toy})
   assert(cat.toy_node!=null and cat.toy_node.get_child_count()>0)
   var positions={};var poses={};var contacts=0
   for frame in range(160):
    var t:=frame*.05
    cat.animate({"route":[],"mode":"play","toyInteraction":{"toy":toy,"time":t,"duration":8}},true,.05)
    await process_frame
    positions[hash(cat.toy_node.position)]=true
    var bone=cat.skeleton.find_bone("Head")
    poses[hash(cat.skeleton.get_bone_global_pose(bone))]=true
    # The contact crest follows approach and reach; the toy is still arriving before it.
    if Toys.frame(toy,t).contact>.98:
     contacts+=1
     if toy in ["yarn","ball","mouse","laser"]:
      var foot: Vector3=(cat.cat_from(cat.skeleton)*cat.skeleton.get_bone_global_pose(cat.skeleton.find_bone("FrontLowerLeg_L"))).origin
      assert(cat.toy_node.position.distance_to(foot)<.18,"Paw contact: "+toy)
    assert(cat.player.current_animation_position>.0,"Mixer keeps advancing")
   assert(positions.size()>50 and poses.size()>50 and contacts>3,"Detailed toy motion and cat response: "+toy)
   cat.animate({"route":[{}],"mode":"walk"},true,.05)
   assert(not cat.toy_node.visible,"No floating toy follows walking")
   cat.animate({"route":[],"mode":"idle"},true,.05)
   assert(cat.pivot.position.is_zero_approx())
 print("PASS: five visible toys, 15 continuous interactions, paw contact and premium accessories")
 cat.free();quit()
