"""Blender 5.3: blender -b --python /absolute/kenney_convert.py -- /absolute/repo
Outputs live under HOME (Flatpak cannot write host /tmp). No mesh deformation.
"""
import bpy, sys, json, math, hashlib, shutil
from pathlib import Path
from mathutils import Vector
REPO=Path(sys.argv[sys.argv.index('--')+1]).resolve()
BASE=Path.home()/'Masaüstü/assets/kenney'
SOURCE=BASE/'furniture-kit/Models/GLTF format'
OUT=REPO/'godot/assets/generated'
MAPPING={
 'sofa':['loungeSofa'], 'chair':['loungeChair'], 'bed':['bedDouble'],
 'table':['tableCoffee'], 'dining':['tableRound'], 'shelf':['bookcaseOpen'],
 'nightstand':['cabinetBedDrawer'], 'desk':['desk'], 'plant':['pottedPlant'],
 'lamp':['lampRoundFloor'], 'tableLamp':['lampRoundTable'], 'rug':['rugRectangle'],
 'bench':['benchCushionLow'], 'pouf':['loungeSofaOttoman'], 'tv':['cabinetTelevision','televisionVintage'],
 'counter':['kitchenSink','kitchenStove'], 'cabinet':['kitchenCabinetUpperDouble'],
 'fridge':['kitchenFridge'], 'vanity':['kitchenSink'],
 'bath':['bathtub'], 'mirror':['bathroomMirror']}
# Semantic source material names map to sRGB colors, converted to scene-linear PBR.
COLORS={'carpet':'#c98a8a','carpetBlue':'#8fae9a','carpetDarker':'#8fae9a',
 'carpetWhite':'#efe3d3','wood':'#c8a27c','woodDark':'#a9805e',
 'metal':'#d9d4cc','metalLight':'#d9d4cc','metalMedium':'#d9d4cc',
 'metalDark':'#454b4d','glass':'#718b8d','lamp':'#efe3d3','plant':'#8fae9a',
 '_defaultMat':'#efe3d3','fur':'#efe3d3'}
manifest=json.loads((OUT/'manifest.json').read_text())
assets={a['id']:a for a in manifest['assets']}
def bounds(objs):
 pts=[o.matrix_world@Vector(c) for o in objs for c in o.bound_box]
 return Vector(tuple(min(p[i] for p in pts) for i in range(3))),Vector(tuple(max(p[i] for p in pts) for i in range(3)))
def load(name):
 before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=str(SOURCE/(name+'.glb')))
 objs=[o for o in set(bpy.data.objects)-before if o.type=='MESH']
 bpy.context.view_layer.update()
 transforms={o:o.matrix_world.copy() for o in objs}
 for o in objs:o.parent=None;o.matrix_world=transforms[o]
 bpy.context.view_layer.update()
 return objs
def linear(v): return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
def recolor(objs,id):
 cache={}
 for o in objs:
  for slot in o.material_slots:
   old=slot.material.name.split('.')[0];hex=COLORS.get(old,'#efe3d3')
   if old=='carpet' and id in ['chair','rug']:hex='#8fae9a' if id=='chair' else '#efe3d3'
   if old not in cache:
    m=bpy.data.materials.new('kenney_'+old);m.use_nodes=True
    rgb=tuple(linear(int(hex[i:i+2],16)/255) for i in (1,3,5))+(1,)
    m.diffuse_color=rgb;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=rgb;p.inputs['Roughness'].default_value=.7;p.inputs['Metallic'].default_value=0
    cache[old]=m
   slot.material=cache[old]
def translate(objs,offset):
 for o in objs:o.location+=Vector(offset)
 bpy.context.view_layer.update()
def render(objs,path):
 scene=bpy.context.scene;lo,hi=bounds(objs);center=(lo+hi)/2
 bpy.ops.object.camera_add();cam=bpy.context.object;scene.camera=cam
 direction=Vector((6,-8,6)).normalized();cam.location=center+direction*10
 cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO'
 bpy.context.view_layer.update();inv=cam.matrix_world.inverted();pts=[inv@(o.matrix_world@Vector(c)) for o in objs for c in o.bound_box]
 cam.data.ortho_scale=max(max(p.x for p in pts)-min(p.x for p in pts),max(p.y for p in pts)-min(p.y for p in pts))/.88
 # Center projected bounds, which need not coincide with the 3D AABB center.
 delta=Vector(((max(p.x for p in pts)+min(p.x for p in pts))/2,(max(p.y for p in pts)+min(p.y for p in pts))/2,0))
 cam.location+=cam.rotation_euler.to_matrix()@delta
 scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=True
 scene.render.resolution_x=192;scene.render.resolution_y=192;scene.render.resolution_percentage=100
 scene.render.film_transparent=True;scene.world=bpy.data.worlds.new('Warm studio');scene.world.color=(.3,.3,.3)
 for loc,power,size in [((3,-4,7),650,5),((-4,-1,4),350,5),((1,4,5),450,4)]:
  bpy.ops.object.light_add(type='AREA',location=center+Vector(loc));light=bpy.context.object;light.data.energy=power;light.data.shape='DISK';light.data.size=size;light.data.color=(1,.90,.79);light.rotation_euler=(center-light.location).to_track_quat('-Z','Y').to_euler()
 scene.view_settings.view_transform='AgX';scene.render.image_settings.file_format='PNG';scene.render.filepath=str(path);bpy.ops.render.render(write_still=True)
report=[]
for id,a in assets.items():
 if id not in MAPPING and id not in ['palm','cactus','flowers','catHouse','clock','stringLights','cushion','basket','scratchingPost','starLamp','painting','window','piano','food','water','litter']:continue
 bpy.ops.wm.read_factory_settings(use_empty=True)
 if id in MAPPING:
  objs=[]
  for index,name in enumerate(MAPPING[id]):
   part=load(name)
   if index:
    lo,hi=bounds(objs);pl,ph=bounds(part)
    if id=='counter':translate(part,(hi.x-pl.x,0,-pl.z))
    else:translate(part,((lo.x+hi.x-pl.x-ph.x)/2,(lo.y+hi.y-pl.y-ph.y)/2,hi.z-pl.z))
   objs+=part
  recolor(objs,id)
  lo,hi=bounds(objs);wall=a['origin']=='wall';offset=Vector((-(lo.x+hi.x)/2,-(lo.y+hi.y)/2,-(lo.z+hi.z)/2 if wall else -lo.z));translate(objs,offset)
  # Apply transforms and join to one object; retain only used material slots.
  bpy.ops.object.select_all(action='DESELECT')
  for o in objs:o.select_set(True)
  bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.convert(target='MESH');bpy.ops.object.join();obj=bpy.context.object
  bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);objs=[obj]
  lo,hi=bounds(objs);dim=hi-lo;natural=[dim.x,dim.z,dim.y];catalog=a['room_dimensions'];ratios=[catalog[i]/max(natural[i],.001) for i in range(3)];distortion=max(ratios)/min(ratios)
  path=OUT/a['group']/(id+'.glb')
  bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_extras=False)
  a.update(source='Kenney Furniture Kit 2.0 / CC0',kenney_models=MAPPING[id],natural_dimensions=[round(x,4) for x in natural],catalog_stretch=round(distortion,2),bytes=path.stat().st_size)
  report.append({'id':id,'models':MAPPING[id],'natural':list(natural),'stretch':distortion})
 else:
  bpy.ops.import_scene.gltf(filepath=str(OUT/a['group']/(id+'.glb')));objs=[o for o in bpy.context.scene.objects if o.type=='MESH']
 render(objs,BASE/'renders'/(id+'.png'))
 print('DONE',id,flush=True)
(BASE/'conversion.json').write_text(json.dumps(report,indent=2))
manifest['project']='Bizim Kedimiz — Kenney Furniture Kit 2.0 + korunan özgün modeller'
for a in manifest['assets']:
 p=OUT/a['group']/(a['id']+'.glb')
 if p.exists():
  key='models/'+a['group']+'/'+a['id']+'.glb'
  manifest['files_sha256'][key]=hashlib.sha256(p.read_bytes()).hexdigest()
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
