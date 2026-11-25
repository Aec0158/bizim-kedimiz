"""Run with Blender --background --python /absolute/path/to/this/file."""
import bpy, os
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SOURCE=Path.home()/'Masaüstü/assets/itch/cute-pets/pack'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(SOURCE/'GLB/animal_cat.glb'))
for obj in list(bpy.data.objects):
    if obj.type=='MESH':
        print('MESH',obj.name,sum(len(p.vertices)-2 for p in obj.data.polygons))
        if obj.name=='cat_LOD1': bpy.data.objects.remove(obj,do_unlink=True)
for obj in bpy.data.objects:
    if obj.type=='ARMATURE': print('RIG',obj.name,[b.name for b in obj.data.bones])
for image in bpy.data.images:
    print('IMAGE',image.name,tuple(image.size))
    if image.size[0]>1024 or image.size[1]>1024:
        image.scale(1024,1024)
        image.pack()
for action in list(bpy.data.actions):
    print('ACTION',action.name)
    if action.name in ['attack','hit','death']: bpy.data.actions.remove(action)
# Keep authored names; runtime explicitly maps semantic game clips.
bpy.ops.export_scene.gltf(filepath=str(ROOT/'godot/assets/generated/cat/misket.glb'),export_format='GLB',export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=True)
# Recolour only orange fur; keep eyes, mouth, pink ears and cream patches intact.
import colorsys
albedo=bpy.data.images.get('animal_cat_albedo')
original=list(albedo.pixels[:])
for name,target in {'beyaz':(.94,.93,.89),'kara':(.12,.13,.15),'kiremit':(.66,.27,.16),'sari':(1.0,.76,.30)}.items():
    pixels=original.copy()
    for i in range(0,len(pixels),4):
        r,g,b=pixels[i:i+3]
        if r>g*1.18 and g>b*1.3 and g>.12:
            # Preserve the source stripes and baked shading in each coat.
            shade=(r/.98)**.65
            pixels[i:i+3]=[v*shade for v in target]
    albedo.pixels[:]=pixels
    albedo.pack()
    bpy.ops.export_scene.gltf(filepath=str(ROOT/f'godot/assets/generated/cat/{name}.glb'),export_format='GLB',export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=True)

# Keep the runtime's authored Drink/Pet/Groom clips when regenerating from CC0 source.
import runpy
runpy.run_path(str(ROOT/'scripts/animate-cat-rig.py'), run_name='__main__')
