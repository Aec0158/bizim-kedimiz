"""Blender 5.3: author care clips and 60 individual signatures on the shared CC0 cat rig.

Run: blender --background --python "$PWD/scripts/animate-cat-rig.py"
Keeps skin weights, topology, materials, rest transforms and the nine source clips.
Outputs five runtime GLBs and an editable shared Blender source outside Godot.
"""
import bpy
import json
import math
from pathlib import Path
from mathutils import Quaternion, Vector

ROOT = Path(__file__).resolve().parents[1]
CATS = ROOT / 'godot/assets/generated/cat'
ART = ROOT / 'art/cats'
STAGE = ART / '.staging'
VARIANTS = ['misket', 'beyaz', 'kara', 'kiremit', 'sari']
AUTHORED = {'drink': ('eat', 48), 'pet': ('sit', 72), 'groom': ('sit', 72)}
STAGE.mkdir(parents=True, exist_ok=True)
CHOREOGRAPHY = json.loads((ART / 'signature-poses.json').read_text())
SIGNATURES = CHOREOGRAPHY['signatures']
assert len(SIGNATURES) == 60 and len(CHOREOGRAPHY['characters']) == 20
report = {'fps': 24, 'authored': list(AUTHORED) + ['sig_' + name for name in SIGNATURES], 'characters': CHOREOGRAPHY['characters'], 'variants': {}}


def bind_action(rig, action):
    rig.animation_data_create()
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]


def pose_at(rig, action, frame):
    for bone in rig.pose.bones:
        bone.matrix_basis.identity()
    bind_action(rig, action)
    whole = math.floor(frame)
    bpy.context.scene.frame_set(whole, subframe=frame-whole)
    bpy.context.view_layer.update()
    return {b.name: b.matrix_basis.copy() for b in rig.pose.bones}


def turn_world(rig, name, x=0, y=0, z=0):
    bone = rig.pose.bones[name]
    # Model coordinates: Blender +Z up, -Y forward. Rotate around the joint,
    # without translating it or changing the skin's bind/rest transforms.
    world = bone.matrix.to_quaternion()
    delta = Quaternion((1, 0, 0), x) @ Quaternion((0, 1, 0), y) @ Quaternion((0, 0, 1), z)
    bone.rotation_quaternion = bone.rotation_quaternion @ (world.inverted() @ delta @ world)
    bpy.context.view_layer.update()


def author(rig, name, base, closed_lids, duration):
    rig.animation_data.action = None
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data.action = action
    for b in rig.pose.bones:
        b.rotation_mode = 'QUATERNION'
    for frame in range(0, duration + 1, 2):
        bpy.context.scene.frame_set(frame)
        for bone in rig.pose.bones:
            bone.matrix_basis = base[bone.name]
        bpy.context.view_layer.update()
        phase = math.tau * frame / duration
        if name == 'drink':
            turn_world(rig, 'Head', x=.065 * math.sin(phase * 3))
            turn_world(rig, 'Jaw', x=.045 + .035 * math.sin(phase * 6))
            turn_world(rig, 'Tail_2', z=.08 * math.sin(phase))
        elif name == 'pet':
            turn_world(rig, 'Head', x=-.06 + .025 * math.cos(phase), y=.13 * math.sin(phase))
            turn_world(rig, 'Tail_2', z=.20 * math.sin(phase))
            turn_world(rig, 'Ear_L', y=.055 * math.sin(phase))
            turn_world(rig, 'Ear_R', y=-.055 * math.sin(phase))
            rig.pose.bones['Lids'].location = base['Lids'].to_translation().lerp(closed_lids, .9 + .05 * math.cos(phase))
        elif name == 'groom':
            turn_world(rig, 'FrontUpperLeg_R', x=-2.55 + .10 * math.sin(phase * 4), y=-.10)
            turn_world(rig, 'FrontLowerLeg_R', x=-.4)
            turn_world(rig, 'Head', x=.65 + .045 * math.sin(phase * 4), y=-.14)
            turn_world(rig, 'Jaw', x=.04 + .035 * math.sin(phase * 4))
            turn_world(rig, 'Tail_2', z=.08 * math.sin(phase))
            rig.pose.bones['Lids'].location = base['Lids'].to_translation().lerp(closed_lids, .65)
        for bone in rig.pose.bones:
            for channel in ['location', 'rotation_quaternion', 'scale']:
                bone.keyframe_insert(data_path=channel, frame=frame, group=bone.name)
    action.use_frame_range = True
    action.frame_start, action.frame_end = 0, duration
    # Each exported clip is periodic, including the endpoint. Linear sampling
    # avoids Bezier overshoot at the lifted paw and keeps mobile decoding cheap.
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for key in curve.keyframe_points:
                        key.interpolation = 'LINEAR'
    assert len(action.slots) == 1
    return action


def author_signature(rig, mesh, name, profile, originals, closed_lids):
    # Sample each base action first, then bake the additional joint choreography.
    # This makes actual independent Blender actions, not shader-only motion.
    bases = []
    for sample in profile['samples']:
        action = originals[sample['base']]
        start, end = action.frame_range
        frame = sample.get('base_time', sample['time'] * sample['speed']) * 24
        frame = min(frame, end) if sample['base'] == 'jump' else start + frame % max(1, end-start)
        bases.append(pose_at(rig, action, frame))
    rig.animation_data.action = None
    action = bpy.data.actions.new('sig_' + name)
    action.use_fake_user = True
    action['signature_id'] = name
    action['duration_seconds'] = profile['length']
    action['cat_id'] = next(cat for cat, items in CHOREOGRAPHY['sets'].items() if any(item['id'] == name for item in items))
    rig.animation_data.action = action
    vertices = [mesh.matrix_world @ v.co for v in mesh.data.vertices]
    size = max(max(v[i] for v in vertices)-min(v[i] for v in vertices) for i in range(3))
    game_scale = .95 / size
    for sample, base in zip(profile['samples'], bases):
        bpy.context.scene.frame_set(sample['frame'])
        for bone in rig.pose.bones:
            bone.matrix_basis = base[bone.name]
        bpy.context.view_layer.update()
        # Godot (x, up, forward) -> Blender (x, -forward, up).
        for name_bone, (x, y, z, w) in sample['bones'].items():
            bone = rig.pose.bones[name_bone]
            orientation = bone.matrix.to_quaternion()
            delta = Quaternion((w, x, -z, y))
            bone.rotation_quaternion = bone.rotation_quaternion @ (orientation.inverted() @ delta @ orientation)
            bpy.context.view_layer.update()
        for name_bone, amount in sample['scale'].items():
            rig.pose.bones[name_bone].scale *= amount
        lids = rig.pose.bones['Lids']
        lids.location = base['Lids'].to_translation().lerp(closed_lids, sample['lids'])
        turn_world(rig, 'Root', z=sample['turn'])
        root = rig.pose.bones['Root']
        transform = root.matrix.copy()
        transform.translation += Vector((0, 0, sample['lift']/game_scale))
        root.matrix = transform
        for bone in rig.pose.bones:
            for channel in ['location', 'rotation_quaternion', 'scale']:
                bone.keyframe_insert(data_path=channel, frame=sample['frame'], group=bone.name)
    action.use_frame_range = True
    action.frame_start, action.frame_end = 0, profile['frames']
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for key in curve.keyframe_points:
                        key.interpolation = 'LINEAR'
    return action


for variant in VARIANTS:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Use one common rig; classic GLBs contain only skin/geometry at runtime.
    bpy.ops.import_scene.gltf(filepath=str(CATS / 'misket.glb'))
    if variant != 'misket':
        fur = bpy.data.images.get('animal_cat_albedo')
        assert fur is not None
        color = bpy.data.images.load(str(CATS / f'{variant}_animal_cat_albedo.png'), check_existing=False)
        assert tuple(fur.size) == tuple(color.size)
        fur.pixels[:] = color.pixels[:]
        fur.pack()
        bpy.data.images.remove(color)
    rig = next(obj for obj in bpy.data.objects if obj.type == 'ARMATURE')
    meshes = [obj for obj in bpy.data.objects if obj.type == 'MESH' and any(mod.type == 'ARMATURE' and mod.object == rig for mod in obj.modifiers)]
    assert len(rig.data.bones) == 19
    print('MESH_REPORT',variant,[(o.name,len(o.data.vertices)) for o in meshes],flush=True)
    assert len(meshes) == 1 and meshes[0].name.startswith(('cat_LOD0','cat_LOD1'))
    mesh = meshes[0]
    assert any(mod.type == 'ARMATURE' and mod.object == rig for mod in mesh.modifiers)
    assert all(abs(sum(g.weight for g in v.groups) - 1) < .001 for v in mesh.data.vertices)
    # Reruns start from the same nine source actions, not previously authored clips.
    for track in list(rig.animation_data.nla_tracks):
        if any(strip.action and (strip.action.name in AUTHORED or strip.action.name.startswith('sig_')) for strip in track.strips):
            rig.animation_data.nla_tracks.remove(track)
    for action in list(bpy.data.actions):
        if action.name in AUTHORED or action.name.startswith('sig_'):
            bpy.data.actions.remove(action)
    originals = {a.name: a for a in bpy.data.actions}
    assert len(originals) == 9, list(originals)
    bases = {name: pose_at(rig, originals[source], 24) for name, (source, _) in AUTHORED.items()}
    sleep = pose_at(rig, originals['sleep'], 36)
    closed_lids = sleep['Lids'].to_translation()
    rig.animation_data.use_nla = False
    bpy.context.scene.render.fps = 24
    if variant == 'misket':
        for name, (_, length) in AUTHORED.items():
            author(rig, name, bases[name], closed_lids, length)
        for signature, profile in SIGNATURES.items():
            author_signature(rig, mesh, signature, profile, originals, closed_lids)
    # Export all actions, not a flattened scene timeline. All variants and premium
    # shader looks therefore use exactly the same animation names and bone order.
    for action in bpy.data.actions:
        action.use_fake_user = True
    bind_action(rig, bpy.data.actions['idle'])
    bpy.context.scene.frame_set(0)
    bpy.ops.export_scene.gltf(filepath=str(STAGE / f'{variant}.glb'), export_format='GLB',
        export_animations=variant == 'misket', export_rest_position_armature=True, export_animation_mode='ACTIONS', export_force_sampling=True)
    report['variants'][variant] = {'bones': len(rig.data.bones), 'vertices': len(mesh.data.vertices),
        'triangles': sum(len(p.vertices)-2 for p in mesh.data.polygons),
        'clips': sorted(a.name for a in bpy.data.actions) if variant == 'misket' else [], 'shared_animation_source': 'misket.glb'}
    if variant == 'misket':
        rig.show_in_front = True
        rig.data.display_type = 'OCTAHEDRAL'
        rig['rig_notes'] = 'Shared skinned rig for Misket, classic coats and 19 premium looks. 32 clips: 12 general and 20 character signatures. Select a clip in Dope Sheet > Action Editor.'
        text = bpy.data.texts.new('START HERE — Kedi iskeleti')
        text.write('19 kemik ve korunmuş deri ağırlıkları. 72 klip (60 sig_ klibi + 12 genel klip): idle, walk, run, eat, sleep, sit, jump, idle_alt, call, drink, pet, groom.\nDrink/Pet/Groom projeye özel Blender kemik animasyonlarıdır.\nBlender kaynak dosyası oyuna paketlenmez. GLB dosyalarını animate-cat-rig.py üretir.\n')
        rig.select_set(True)
        bpy.context.view_layer.objects.active = rig
        bpy.context.scene.frame_start, bpy.context.scene.frame_end = 0, max(round(a.frame_range[1]) for a in bpy.data.actions)
        for image in bpy.data.images:
            if image.source == 'FILE' and not image.packed_file:
                image.pack()
        # Open the editable source framed on the cat, with its skeleton visible.
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type == 'VIEW_3D':
                    space = area.spaces.active
                    space.region_3d.view_location = Vector((0, 0, .22))
                    space.region_3d.view_distance = 1.1
                    space.region_3d.view_rotation = Vector((1.2, -2, 1)).to_track_quat('Z', 'Y')
                    space.region_3d.view_perspective = 'ORTHO'
                    space.shading.color_type = 'TEXTURE'
        for bone in rig.pose.bones:
            bone.custom_shape = None
        bpy.ops.object.mode_set(mode='POSE')
        bpy.ops.pose.select_all(action='SELECT')
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(ART / 'cat-rig.blend'))
        bpy.ops.object.mode_set(mode='OBJECT')

# Publish only after every coat exported successfully.
for variant in VARIANTS:
    (STAGE / f'{variant}.glb').replace(CATS / f'{variant}.glb')
(ART / 'rig-report.json').write_text(json.dumps(report, indent=2) + '\n')
print('CAT_RIG_EXPORT_OK', json.dumps(report))
