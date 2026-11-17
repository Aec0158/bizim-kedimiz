"""Blender: -b --python /absolute/scripts/furniture_round2.py -- /absolute/repo.
Palette textures are sampled per face into untextured pastel materials (no texture redistribution).
Restricted sources remain outside public/; only adapted game resources are exported.
"""
import bpy,sys,json,math,hashlib,colorsys
from pathlib import Path
from mathutils import Vector
REPO=Path(sys.argv[sys.argv.index('--')+1]).resolve()
BASE=Path.home()/'Masaüstü/assets/kenney';OUT=REPO/'godot/assets/generated'
# Share the first-pass framing/pivot utilities, without running its conversion loop.
exec((REPO/'scripts/kenney_convert.py').read_text().split('report=[]')[0])
ITCH=Path.home()/'Masaüstü/assets/itch'
PLANTS=ITCH/'house-plants/pack/Tiny_Treats_House_Plants_1.0_FREE/Assets/gltf'
MEGA=ITCH/'megakit/pack/LowPoly_Interiors_MegaKit/Models/GLB'
KEN=BASE/'furniture-kit/Models/GLTF format'
SOURCES={'plant':PLANTS/'monstera_plant_medium_potted.gltf','palm':PLANTS/'yucca_plant_large_potted.gltf','cactus':PLANTS/'cacti_plant_pot_small.gltf','flowers':PLANTS/'succulent_plant_pot_small.gltf','shelf':MEGA/'Library/Library_Shelf_Tall.glb','cabinet':MEGA/'Kitchen/Cabinet_Base.glb','dining':KEN/'tableCloth.glb','lamp':KEN/'lampSquareFloor.glb','tableLamp':KEN/'lampSquareTable.glb'}
RESTORE=['pouf','cushion','basket','mirror']
PALETTE=['c98a8a','8fae9a','efe3d3','a9805e','c8a27c','d9d4cc']
def pastel(rgb):
 h,s,v=colorsys.rgb_to_hsv(*rgb)
 if v<.20:return (.27,.29,.28)
 if s<.16:return tuple(int('d9d4cc'[i:i+2],16)/255 for i in (0,2,4))
 if .18<h<.48:hex='8fae9a'
 elif .48<h<.76:hex='a6bcc1'
 elif h>.87 or h<.05:hex='c98a8a'
 elif v<.6:hex='a9805e'
 elif s>.50:hex='c8a27c'
 else:hex='efe3d3'
 return tuple(int(hex[i:i+2],16)/255 for i in (0,2,4))
def flatten_palette(objs):
 cache={};pixels={}
 for o in objs:
  originals=list(o.data.materials);assign=[]
  for face in o.data.polygons:
   mat=originals[face.material_index] if originals else None
   p=mat.node_tree.nodes.get('Principled BSDF') if mat and mat.use_nodes else None
   rgb=tuple(p.inputs['Base Color'].default_value[:3]) if p else (.8,.7,.6)
   textures=[n for n in mat.node_tree.nodes if n.type=='TEX_IMAGE' and n.image and n.outputs['Color'].is_linked and any(l.to_socket==p.inputs['Base Color'] for l in n.outputs['Color'].links)] if p else []
   if textures and o.data.uv_layers.active:
    im=textures[0].image;w,h=im.size
    if im.name not in pixels:pixels[im.name]=list(im.pixels)
    uv=sum((o.data.uv_layers.active.data[i].uv for i in face.loop_indices),Vector((0,0)))/len(face.loop_indices)
    x=min(w-1,max(0,int(uv.x*w)));y=min(h-1,max(0,int(uv.y*h)));rgb=pixels[im.name][4*(y*w+x):4*(y*w+x)+3]
   color=pastel(rgb);key=tuple(color)
   if key not in cache:
    m=bpy.data.materials.new('pastel_'+str(len(cache)));m.use_nodes=True;pr=m.node_tree.nodes.get('Principled BSDF');pr.inputs['Base Color'].default_value=tuple(linear(c) for c in color)+(1,);pr.inputs['Roughness'].default_value=.72;pr.inputs['Metallic'].default_value=0;cache[key]=m
   assign.append(cache[key])
  o.data.materials.clear()
  used=list(dict.fromkeys(assign))
  for m in used:o.data.materials.append(m)
  for f,m in zip(o.data.polygons,assign):f.material_index=used.index(m)
for id in list(SOURCES)+RESTORE:
 bpy.ops.wm.read_factory_settings(use_empty=True);a=assets[id];path=OUT/a['group']/(id+'.glb')
 src=SOURCES.get(id,BASE/'round2-originals'/('basket-candidate.glb' if id=='basket' else id+'.glb'))
 bpy.ops.import_scene.gltf(filepath=str(src));objs=[o for o in bpy.context.scene.objects if o.type=='MESH'];bpy.context.view_layer.update();trans={o:o.matrix_world.copy() for o in objs}
 for o in objs:o.parent=None;o.matrix_world=trans[o]
 bpy.context.view_layer.update()
 if id in SOURCES:
  flatten_palette(objs)
  if id=='cabinet':
   lo,hi=bounds(objs);width=hi.x-lo.x;original=list(objs)
   for index in [1,2]:
    for source in original:
     copy=source.copy();copy.data=source.data.copy();bpy.context.collection.objects.link(copy);copy.location.x+=width*index;objs.append(copy)
   bpy.context.view_layer.update()
  if id=='flowers':
   # Pink succulent blossoms; leaves/pot remain Tiny Treats geometry.
   lo,hi=bounds(objs);size=hi-lo
   for x,y,z in [(-.20,0,.85),(.18,.08,.95),(0,-.14,1.04)]:
    center=Vector((x*size.x,y*size.y,z*size.z))
    for n in range(5):
     ang=n*math.tau/5;bpy.ops.mesh.primitive_uv_sphere_add(segments=8,ring_count=4,radius=1,location=center+Vector((math.cos(ang)*size.x*.065,math.sin(ang)*size.y*.065,0)))
     petal=bpy.context.object;petal.scale=(size.x*.08,size.y*.06,size.z*.025);petal.data.materials.append(next(iter(objs[0].data.materials)))
     pink=bpy.data.materials.get('blossom')
     if not pink:
      pink=bpy.data.materials.new('blossom');pink.use_nodes=True;pr=pink.node_tree.nodes.get('Principled BSDF');pr.inputs['Base Color'].default_value=tuple(linear(int('c98a8a'[i:i+2],16)/255) for i in (0,2,4))+(1,);pr.inputs['Roughness'].default_value=.72
     petal.data.materials.clear();petal.data.materials.append(pink);objs.append(petal)
  lo,hi=bounds(objs);translate(objs,(-(lo.x+hi.x)/2,-(lo.y+hi.y)/2,-(lo.z+hi.z)/2 if a['origin']=='wall' else -lo.z))
  bpy.ops.object.select_all(action='DESELECT')
  for o in objs:o.select_set(True)
  bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.convert(target='MESH');bpy.ops.object.join();obj=bpy.context.object;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);objs=[obj]
  bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_animations=False)
  a['source']=str(src.relative_to(ITCH)) if src.is_relative_to(ITCH) else 'Kenney Furniture Kit 2.0 / CC0 / '+src.name
 else:
  a['source']='Original project model restored from c4b7d60'+(' (decor/basket → care/basket)' if id=='basket' else '')
  if id=='cushion':
   lo,hi=bounds(objs);dim=hi-lo
   bpy.ops.mesh.primitive_torus_add(major_segments=48,minor_segments=10,location=(0,0,hi.z),major_radius=1,minor_radius=.20)
   rim=bpy.context.object;rim.scale=(dim.x/2/1.2,dim.y/2/1.2,dim.z*1.2);rim.data.materials.append(objs[0].data.materials[0]);objs.append(rim)
   for face in rim.data.polygons:face.use_smooth=True
   bpy.ops.object.select_all(action='DESELECT')
   for o in objs:o.select_set(True)
   bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_animations=False)
   a['source']+='; original pad adapted with soft raised oval bed rim'

 lo,hi=bounds(objs);a['natural_dimensions']=[round(v,4) for v in [(hi-lo).x,(hi-lo).z,(hi-lo).y]];a['bytes']=path.stat().st_size
 for key in ['kenney_models','catalog_stretch']:a.pop(key,None)
 render(objs,BASE/'round2-renders'/(id+'.png'));print('DONE',id,flush=True)
manifest['project']='Bizim Kedimiz — pastel furniture round 2'
for a in manifest['assets']:
 p=OUT/a['group']/(a['id']+'.glb')
 if p.exists():manifest['files_sha256']['models/'+a['group']+'/'+a['id']+'.glb']=hashlib.sha256(p.read_bytes()).hexdigest()
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
