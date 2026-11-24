extends SceneTree
const Actor = preload("res://animated_cat.gd")
const Sets = preload("res://cat_animation_sets.gd")
func _initialize():call_deferred("run")
func run():
 var cat=Actor.new()
 root.add_child(cat)
 var count:=0
 for character in Sets.SETS:
  cat.configure({"character":character,"effects":false})
  for profile in Sets.SETS[character]:
   # The same state packet sent by normal home behaviour, no preview request.
   var state={"route":[],"mode":"signature","performance":{"id":profile.id,"token":str(count+1),"character":character}}
   var samples=[]
   var heights=[]
   var turns=[]
   var root_bone=cat.skeleton.find_bone("Root")
   for frame in range(1,121):
    cat.animate(state,true,.05)
    await process_frame
    if frame%10==0:
     var values=[]
     for bone in cat.skeleton.get_bone_count():values.append(cat.skeleton.get_bone_global_pose(bone))
     samples.append(hash(values))
     var pose=cat.cat_from(cat.skeleton)*cat.skeleton.get_bone_global_pose(root_bone)
     heights.append(pose.origin.y)
     turns.append(pose.basis.get_rotation_quaternion())
   assert(cat.current_clip.begins_with("sig_") or not cat.signature_active)
   assert(samples.duplicate().size()>3)
   var unique={}
   for sample in samples:unique[sample]=true
   assert(unique.size()>6,"Continuous mixer must move throughout "+str(profile.id))
   if profile.style in ["double_hop","star_hop","flower_catch","twirl_hop"] or profile.motif in ["joy_hop","playful_hop"] and profile.style=="primary":
    assert(heights.max()-heights.min()>.1,"Jump raises the actual root: "+str(profile.id))
   if profile.style in ["circle","orbit","bow_turn","explore","twirl_hop"] or profile.id=="gentle_turn":
    var maximum=0.0
    for turn in turns:maximum=maxf(maximum,turns[0].angle_to(turn))
    assert(maximum>2.4,"Turn rotates the actual root: "+str(profile.id))
   # Same packet cannot replay after completion; user interaction cancels it.
   cat.animate({"route":[{"x":1,"z":1}],"mode":"walk"},true,.05)
   assert(not cat.signature_active)
   count+=1
 cat.configure({"character":"cat_sakura","effects":false})
 for index in 3:
  assert(cat.update_live({"signatureAt":100+index,"signatureVariant":index}))
  assert(cat.active_signature_id==Sets.SETS.cat_sakura[index].id)
  cat.animate({"mode":"signature","route":[]},true,.05)
  assert(cat.player.current_animation_position<.1)
  cat.animate({"mode":"signature","route":[]},true,.05)
 assert(cat.update_live({"signatureAt":200,"signatureVariant":2}))
 cat.animate({"mode":"signature","route":[]},true,.05)
 assert(cat.player.current_animation_position<.1,"Same-clip replay restarts")
 print("PASS LIVE PLAYBACK: ",count," autonomous signatures; actual frame mixing, root jumps, root turns and interruption")
 cat.free()
 quit()
