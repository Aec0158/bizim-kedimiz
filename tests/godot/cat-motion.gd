extends SceneTree
func _initialize():
 call_deferred('verify')
func verify():
 var cat=load('res://animated_cat.gd').new()
 root.add_child(cat)
 cat.configure({})
 cat.animate({'route':[{'x':1,'z':1}],'mode':'walk'},false)
 cat.player.advance(.1)
 var bone=cat.skeleton.find_bone('FrontLeg.L')
 var before=cat.skeleton.get_bone_pose_rotation(bone)
 cat.player.advance(.2)
 var after=cat.skeleton.get_bone_pose_rotation(bone)
 assert(not before.is_equal_approx(after),'Walking must animate legs with reduced decorative motion')
 cat.animate({'route':[],'mode':'idle'},false)
 assert(cat.player.speed_scale==0,'Reduced idle motion must stay disabled')
 print('PASS: walking bones move; reduced idle remains stopped')
 quit()
