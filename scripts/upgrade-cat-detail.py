"""Use the original author's 7,188-triangle body on the animated 19-bone rig.
No subdivision guesswork: retain the original UVs, skin weights and silhouette.
Run Blender --background --python "$PWD/scripts/upgrade-cat-detail.py".
"""
import bpy,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SOURCE=Path.home()/'Masaüstü/assets/itch/cute-pets/pack/GLB/animal_cat.glb'
CAT=ROOT/'godot/assets/generated/cat/misket.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(CAT))
rig=next(o for o in bpy.data.objects if o.type=='ARMATURE')
body=next(o for o in bpy.data.objects if o.type=='MESH')
original_objects=set(bpy.data.objects)
original_actions=set(bpy.data.actions)
bpy.ops.import_scene.gltf(filepath=str(SOURCE))
added=set(bpy.data.objects)-original_objects
high=next(o for o in added if o.type=='MESH' and o.name.startswith('cat_LOD0'))
source_rig=next(o for o in added if o.type=='ARMATURE')
assert set(b.name for b in rig.data.bones)==set(b.name for b in source_rig.data.bones)
assert all((rig.data.bones[b.name].matrix_local-b.matrix_local).to_scale().length<1e-4 for b in source_rig.data.bones)
assert (body.matrix_world-high.matrix_world).to_scale().length<1e-4
# Recover the original 2048px painting and retain a true 1024px runtime texture.
original_albedo=next(n.image for m in high.data.materials for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and n.image and n.image.size[0]==2048)
albedo=original_albedo.copy();albedo.scale(1024,1024)
old_materials=list(body.data.materials)
for material in old_materials:
 for node in material.node_tree.nodes:
  if node.type=='TEX_IMAGE' and node.image and 'albedo' in node.image.name:node.image=albedo
for image in list(bpy.data.images):
 if image!=albedo and image.name=='animal_cat_albedo':image.name='discard_low_albedo'
albedo.name='animal_cat_albedo'
body.vertex_groups.clear()
for g in high.vertex_groups:body.vertex_groups.new(name=g.name)
body.data=high.data.copy()
body.data.materials.clear()
for m in old_materials:body.data.materials.append(m)
# The copied Mesh already contains deform weights indexed in the original group order.
assert sum(len(f.vertices)-2 for f in body.data.polygons)==7188
assert all(abs(sum(g.weight for g in v.groups)-1)<.001 for v in body.data.vertices)
for o in added:bpy.data.objects.remove(o,do_unlink=True)
body.name="cat_LOD0"
# Importing the source added nine duplicate actions. Export only the existing 72 actions.
for action in list(bpy.data.actions):
 if action not in original_actions:bpy.data.actions.remove(action)
bpy.ops.object.select_all(action='DESELECT')
for o in original_objects:o.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(CAT),export_format='GLB',use_selection=True,export_animations=True,export_rest_position_armature=True,export_animation_mode='ACTIONS',export_force_sampling=True)
# Preserve the same editable source with its full rig and all authored clips.
for image in bpy.data.images:
 if image.source=='FILE' and not image.packed_file:image.pack()
rig.show_in_front=True
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/cats/cat-rig.blend'))
report=json.loads((ROOT/'art/cats/rig-report.json').read_text())
report['variants']['misket']['triangles']=7188
report['variants']['misket']['vertices']=len(body.data.vertices)
# Classic coats use the same authored detail and image resolution in their source GLBs.
original=list(albedo.pixels[:])
for variant,target in {'beyaz':(.94,.93,.89),'kara':(.12,.13,.15),'kiremit':(.66,.27,.16),'sari':(1.0,.76,.30)}.items():
 pixels=original.copy()
 for i in range(0,len(pixels),4):
  r,g,b=pixels[i:i+3]
  if r>g*1.18 and g>b*1.3 and g>.12:
   shade=(r/.98)**.65;pixels[i:i+3]=[v*shade for v in target]
 albedo.pixels[:]=pixels;albedo.pack()
 bpy.ops.export_scene.gltf(filepath=str(CAT.parent/(variant+'.glb')),export_format='GLB',use_selection=True,export_animations=False,export_rest_position_armature=True)
 report['variants'][variant].update(vertices=len(body.data.vertices),triangles=7188)
report['quality']='Original CC0 LOD0, original 1024px albedo; all runtime coats share this mesh and its animation library.'
(ROOT/'art/cats/rig-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print('HIGH_DETAIL_CAT_OK',len(body.data.vertices),'vertices / 7188 triangles /',len(bpy.data.actions),'actions',flush=True)
