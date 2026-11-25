"""Blender: restore each baseline, bevel solid parts, retain the palette and footprint.
Originals are retained outside the runtime pack; reruns never bevel an already bevelled mesh.
"""
import bpy,bmesh,json,shutil,math
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
ASSETS=ROOT/'godot/assets/generated'
BASELINE=ROOT/'art/models/baseline'
BASELINE.mkdir(parents=True,exist_ok=True)
TARGETS={'furniture':['sofa','chair','bed','table','desk','nightstand','bench','pouf','dining','rug','tv'],'kitchen':['counter','cabinet'],'bath':['bath','vanity','mirror']}
report=[]
existing_report=json.loads((ROOT/'art/models/quality-report.json').read_text()) if (ROOT/'art/models/quality-report.json').exists() else []
authored={row['id']:row for row in existing_report if row.get('detail_pipeline')=='scripts/build-detailed-fixtures.py'}
def triangles(objs):return sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in objs)
def bounds(objs):
 pts=[o.matrix_world@Vector(c) for o in objs for c in o.bound_box]
 return [min(p[i] for p in pts) for i in range(3)]+[max(p[i] for p in pts) for i in range(3)]
for group,names in TARGETS.items():
 for name in names:
  if name in authored:
   report.append(authored[name]);continue
  path=ASSETS/group/(name+'.glb');baseline=BASELINE/group/(name+'.glb');baseline.parent.mkdir(parents=True,exist_ok=True)
  if not baseline.exists():shutil.copy2(path,baseline)
  bpy.ops.wm.read_factory_settings(use_empty=True)
  bpy.ops.import_scene.gltf(filepath=str(baseline))
  meshes=[o for o in bpy.data.objects if o.type=='MESH'];before=triangles(meshes);old_bounds=bounds(meshes)
  for obj in meshes:
   bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
   # Weld coincident GLTF split normals before finding connected solid parts.
   bm=bmesh.new();bm.from_mesh(obj.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00001);bm.to_mesh(obj.data);bm.free()
   bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.separate(type='LOOSE');bpy.ops.object.mode_set(mode='OBJECT')
  pieces=[o for o in bpy.data.objects if o.type=='MESH']
  for obj in pieces:
   bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
   bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
   dims=obj.dimensions
   if min(dims)>.006:
    mod=obj.modifiers.new('Soft manufactured edge','BEVEL');mod.width=min(min(dims)*.16,max(dims)*.025);mod.segments=3;mod.limit_method='ANGLE';mod.angle_limit=math.radians(35);mod.harden_normals=True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for face in obj.data.polygons:face.use_smooth=True
    mod=obj.modifiers.new('Weighted surface normals','WEIGHTED_NORMAL');mod.keep_sharp=True;mod.weight=50
    bpy.ops.object.modifier_apply(modifier=mod.name)
  # Rejoin after shaping: retain one primitive per material, not a draw call per leg.
  bpy.ops.object.select_all(action='DESELECT')
  for obj in pieces:obj.select_set(True)
  bpy.context.view_layer.objects.active=pieces[0];bpy.ops.object.join();obj=bpy.context.object
  bpy.context.view_layer.update();after=triangles([obj]);new_bounds=bounds([obj])
  assert max(abs(a-b) for a,b in zip(old_bounds,new_bounds))<.05*max(1,max(old_bounds)-min(old_bounds)),name
  bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_animations=False)
  report.append({'id':name,'path':str(path.relative_to(ROOT)),'before':before,'after':after,'boundsBefore':old_bounds,'boundsAfter':new_bounds})
  print('REFINED',name,before,'->',after,flush=True)
(ROOT/'art/models/quality-report.json').write_text(json.dumps(report,indent=2)+'\n')
