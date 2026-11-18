extends SkeletonModifier3D
## Procedural layer applied after the authored clip every frame.
## Rotations are given in cat space (x: nose/tail pitch, + = nose down /
## tail up; y: yaw; z: roll) and rotate each bone about its own origin.
## The skeleton restores the animated pose before the next frame, so these
## offsets never accumulate.

var rotations := {}   # bone index -> Vector3 (smoothed in animated_cat.gd)
var scales := {}      # bone index -> float
var lids := 0.0       # 0 open .. 1 closed (moves misket's Lids bone like the sleep clip)
var lids_bone := -1
const LIDS_CLOSED := Vector3(0,.045518,.02069)
var space := Basis()  # cat space -> skeleton space rotation

func _process_modification_with_delta(_delta: float) -> void:
	var skeleton := get_skeleton()
	if skeleton == null:
		return
	var inverse := space.inverse()
	for bone in rotations:
		var euler: Vector3 = rotations[bone]
		if euler.length_squared() < 1e-6:
			continue
		var turn := inverse*Basis.from_euler(euler)*space
		var parent := skeleton.get_bone_parent(bone)
		var p := skeleton.get_bone_global_pose(parent).basis.orthonormalized() if parent >= 0 else Basis()
		var local := Basis(skeleton.get_bone_pose_rotation(bone))
		skeleton.set_bone_pose_rotation(bone,(p.inverse()*turn*p*local).get_rotation_quaternion())
	for bone in scales:
		var amount: float = scales[bone]
		if absf(amount-1.0) > .001:
			skeleton.set_bone_pose_scale(bone,skeleton.get_bone_pose_scale(bone)*amount)
	if lids_bone >= 0 and lids > .001:
		skeleton.set_bone_pose_position(lids_bone,skeleton.get_bone_pose_position(lids_bone).lerp(LIDS_CLOSED,clampf(lids,0,1)))
