"""Author named bathroom/kitchen parts in Blender, then batch them for mobile rendering.
Run blender --background --python "$PWD/scripts/build-detailed-fixtures.py".
"""
import bpy,math,json
from pathlib import Path
from mathutils import Vector
R=Path(__file__).resolve().parents[1];OUT=R/'godot/assets/generated';ART=R/'art/models/fixtures';ART.mkdir(parents=True,exist_ok=True)
report=[]
def mat(name,hex,rough=.6,metal=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF')
 rgb=[int(hex[i:i+2],16)/255 for i in (0,2,4)];p.inputs['Base Color'].default_value=tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb)+(1,);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal;return m

def setup():
 bpy.ops.wm.read_factory_settings(use_empty=True)
 global wood,ceramic,chrome,brass,dark,linen,glass,water
 wood=mat('kenney_wood','a9c8c0',.65);ceramic=mat('fixture_porcelain','f5eee3',.22);chrome=mat('fixture_chrome','cbd6d5',.22,.80);brass=mat('fixture_brass','b59a67',.28,.65);dark=mat('fixture_recess','4a5b59',.8);linen=mat('fixture_linen','c29492',.95);glass=mat('mirror_glass','b7d4d5',.08,.9);water=mat('fixture_water','acd2d0',.15,.05)
def finish(o,name,m,smooth=True):
 o.name=name;o.data.materials.append(m)
 for f in o.data.polygons:f.use_smooth=smooth
 return o
def box(name,loc,size,m,edge=.02):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.scale=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);finish(o,name,m)
 if edge:
  mod=o.modifiers.new('Rounded edges','BEVEL');mod.width=min(edge,min(size)*.30);mod.segments=3;bpy.ops.object.modifier_apply(modifier=mod.name)
  mod=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');mod.keep_sharp=True;bpy.ops.object.modifier_apply(modifier=mod.name)
 return o
def sphere(name,loc,scale,m,segments=16):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=8,radius=1,location=loc);o=bpy.context.object;o.scale=scale;return finish(o,name,m)
def tube(name,points,radius,m,closed=False):
 c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.resolution_u=2;c.bevel_depth=radius;c.bevel_resolution=2
 p=c.splines.new('POLY');p.points.add(len(points)-1)
 for v,co in zip(p.points,points):v.co=(*co,1)
 p.use_cyclic_u=closed;o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);o.data.materials.append(m);return o
def ellipse(name,center,rx,rz,depth,m):
 x,y,z=center;return tube(name,[(x+rx*math.cos(i*math.tau/64),y,z+rz*math.sin(i*math.tau/64)) for i in range(64)],depth,m,True)
def disk(name,center,rx,ry,m,vertical=False):
 x,y,z=center;verts=[(x+rx*math.cos(i*math.tau/64),y if vertical else y+ry*math.sin(i*math.tau/64),z+ry*math.sin(i*math.tau/64) if vertical else z) for i in range(64)]
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],[tuple(range(64))]);mesh.update();o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);return finish(o,name,m,False)
def contour(w,d,r):
 points=[]
 for cx,cy,a in [(w/2-r,d/2-r,0),(-w/2+r,d/2-r,90),(-w/2+r,-d/2+r,180),(w/2-r,-d/2+r,270)]:
  for i in range(12):
   t=math.radians(a+i*90/11);points.append((cx+r*math.cos(t),cy+r*math.sin(t)))
 return points
def vessel(name,center,profiles,m):
 x,y,z=center;verts=[]
 for w,d,r,height in profiles:verts +=[(x+vx,y+vy,z+height) for vx,vy in contour(w,d,r)]
 n=48;faces=[]
 for level in range(len(profiles)-1):
  for i in range(n):j=(i+1)%n;faces.append((level*n+i,level*n+j,(level+1)*n+j,(level+1)*n+i))
 faces +=[tuple(reversed(range(n))),tuple(range((len(profiles)-1)*n,len(profiles)*n))]
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update();o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);finish(o,name,m)
 return o
def faucet(x,y,z,height=.30,m=None):
 m=m or chrome
 pts=[(x,y,z),(x,y,z+height*.65)]+[(x,y-.08+.08*math.cos(t),z+height*.65+.08*math.sin(t)) for t in [i*math.pi/18 for i in range(19)]]+[(x,y-.16,z+height*.48)]
 tube('Curved faucet spout',pts,.018,m);sphere('Faucet foot',(x,y,z),(.055,.055,.025),m)
 tube('Faucet lever',[(x+.07,y,z+.035),(x+.07,y-.05,z+.09)],.012,m)
def drain(x,y,z):
 disk('Drain rim',(x,y,z),.036,.036,chrome)
 for angle in range(0,360,60):
  t=math.radians(angle);disk('Drain opening',(x+.018*math.cos(t),y+.018*math.sin(t),z+.001),.004,.007,dark)
def cabinet_body(w,d,height,z0=0,doors=2):
 box('Cabinet base',(0,0,z0+.035),(w,d,.07),wood)
 box('Cabinet back',(0,d/2-.025,z0+height/2),(w,.05,height),wood)
 for side in [-1,1]:box('Cabinet side',(side*(w/2-.025),0,z0+height/2),(.05,d,height),wood)
 box('Front top rail',(0,-d/2,z0+height-.035),(w,.06,.07),wood)
 for i in range(doors):
  span=w/doors;x=-w/2+span*(i+.5)
  box('Door frame',(x,-d/2-.014,z0+height*.49),(span-.025,.035,height*.89),wood,.015)
  box('Recessed door panel',(x,-d/2-.035,z0+height*.49),(span-.13,.018,height*.72),wood,.012)
  # Raised rails make a visible routed perimeter rather than a flat rectangle.
  for side in [-1,1]:box('Door side rail',(x+side*(span/2-.045),-d/2-.056,z0+height*.49),(.025,.025,height*.80),wood,.007)
  for side in [-1,1]:box('Door horizontal rail',(x,-d/2-.056,z0+height*.49+side*height*.39),(span-.075,.025,.026),wood,.007)
  tube('Brass pull',[(x-.07,-d/2-.07,z0+height*.80),(x-.07,-d/2-.105,z0+height*.80),(x+.07,-d/2-.105,z0+height*.80),(x+.07,-d/2-.07,z0+height*.80)],.009,brass)
def towel(x,y,z):
 box('Folded towel',(x,y,z),(.23,.22,.035),linen,.014)
 for i in range(3):box('Towel hem',(x,y-.12,z-.04-i*.025),(.23,.025,.025),linen,.007)
def mirror():
 # A genuinely thin wall fixture. Front faces Blender -Y / Godot +Z.
 disk('Mirror backing',(0,.018,0),.55,.70,dark,True)
 disk('MirrorGlass',(0,-.022,0),.515,.665,glass,True)
 ellipse('Outer rounded frame',(0,0,0),.56,.71,.027,wood)
 ellipse('Brass inner bezel',(0,-.026,0),.532,.686,.009,brass)
 ellipse('Outer frame moulding',(0,-.013,0),.582,.732,.009,wood)
 for i in range(28):
  t=i*math.tau/28;sphere('Bezel stud',(.561*math.cos(t),-.028,.711*math.sin(t)),(.009,.006,.009),brass,8)
 for x in [-.35,.35]:box('Wall fixing',(x,.035,.43),(.06,.025,.09),dark,.008)
 box('Lower ledge',(0,-.04,-.76),(.76,.14,.045),wood,.015)
def vanity():
 cabinet_body(1.75,.82,1.04,.14)
 for x in [-.76,.76]:
  for y in [-.30,.30]:box('Raised cabinet foot',(x,y,.09),(.07,.07,.18),brass,.012)
 box('Stone countertop',(0,0,1.22),(1.88,.96,.10),ceramic,.035)
 vessel('Ceramic wash basin',(0,-.04,1.25),[(.61,.39,.12,0),(.77,.52,.16,.17),(.70,.45,.14,.18),(.60,.35,.11,.07),(.46,.24,.08,.025)],ceramic)
 drain(0,-.04,1.279);faucet(0,.30,1.28,.36)
 box('Soap tray',(-.63,-.13,1.29),(.22,.15,.025),brass,.015);sphere('Hand soap',(-.63,-.13,1.325),(.09,.055,.04),linen)
 tube('Side towel rail',[(.90,-.20,1.06),(.98,-.20,1.06),(.98,.15,1.06),(.90,.15,1.06)],.012,brass)
 towel(.98,-.04,1.10)
def bath():
 vessel('Hollow bathtub',(0,0,0),[(1.98,.94,.30,.10),(2.19,1.15,.36,.34),(2.30,1.24,.40,.68),(2.17,1.11,.35,.70),(2.12,1.06,.33,.61),(1.76,.75,.25,.18)],ceramic)
 disk('Bath water',(0,0,.27),.88,.37,water)
 drain(-.64,0,.185)
 for x in [-.72,.72]:
  for y in [-.30,.30]:sphere('Bath foot',(x,y,.08),(.10,.065,.08),brass)
 faucet(.78,.47,.64,.28,brass);towel(-.70,-.49,.70)
 box('Bath tray',(-.24,0,.715),(.22,1.30,.035),wood,.012)
 sphere('Bath bottle',(-.25,.23,.80),(.052,.052,.085),linen);box('Bottle lid',(-.25,.23,.89),(.04,.04,.025),brass,.007)
def counter():
 cabinet_body(2.7,1.02,1.18,.10,3)
 # Four countertop slabs leave a real opening for the inset sink.
 box('Counter rear',(0,.41,1.32),(2.80,.24,.09),ceramic)
 box('Counter front',(0,-.46,1.32),(2.80,.17,.09),ceramic)
 box('Counter left',(-1.22,-.025,1.32),(.36,.70,.09),ceramic)
 box('Counter right',(.58,-.025,1.32),(1.64,.70,.09),ceramic)
 vessel('Inset steel sink',(-.65,-.03,1.04),[(.73,.48,.10,0),(.94,.65,.13,.30),(.85,.56,.12,.31),(.76,.48,.10,.06),(.60,.32,.09,.025)],chrome)
 drain(-.65,-.03,1.069);faucet(-.65,.31,1.36,.32)
 box('Stove glass',(.65,-.04,1.39),(.90,.74,.024),dark,.025)
 for x in [.40,.88]:
  for y in [-.23,.18]:
   ellipse_points=[(x+.13*math.cos(t),y+.13*math.sin(t),1.414) for t in [i*math.tau/24 for i in range(24)]]
   tube('Burner ring',ellipse_points,.012,chrome,True)
   disk('Burner centre',(x,y,1.416),.083,.083,dark)
   for side in [-1,1]:box('Hob grate',(x+side*.12,y,1.435),(.025,.27,.022),dark,.006)
 for i in range(4):
  x=.35+i*.19;sphere('Stove control',(x,-.55,1.13),(.035,.025,.035),chrome)
 box('Oven window',(.73,-.539,.61),(.61,.025,.40),dark,.025)
 tube('Oven handle',[(.45,-.58,.89),(.45,-.62,.89),(1.01,-.62,.89),(1.01,-.58,.89)],.015,chrome)
def cabinet():
 cabinet_body(2.70,.46,.77,.23,3)
 box('Open lower shelf',(0,0,.17),(2.70,.50,.045),wood)
 for x in [-1.32,1.32]:box('Shelf side',(x,0,.12),(.055,.48,.23),wood)
 for i in range(3):
  vessel('Stacked bowl',(-.75,0,.20+i*.065),[(.27,.27,.13,0),(.36,.36,.175,.07),(.32,.32,.155,.075),(.23,.23,.11,.025)],ceramic)
 for i in range(2):
  sphere('Stored jar',(.45+i*.32,0,.33),(.10,.10,.14),linen);disk('Jar cap',(.45+i*.32,0,.47),.10,.10,brass)

def export(name,group,builder):
 setup();builder();objects=[o for o in bpy.data.objects if o.type in ['MESH','CURVE']];names=[o.name for o in objects]
 bpy.ops.object.select_all(action='SELECT');bpy.context.view_layer.objects.active=objects[0]
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(ART/(name+'.blend')))
 bpy.ops.object.convert(target='MESH')
 solids=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.name!='MirrorGlass']
 bpy.ops.object.select_all(action='DESELECT')
 for o in solids:o.select_set(True)
 bpy.context.view_layer.objects.active=solids[0];bpy.ops.object.join();bpy.context.object.name='FixtureBody'
 bpy.ops.object.select_all(action='SELECT')
 path=OUT/group/(name+'.glb');bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_animations=False)
 triangles=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type=='MESH')
 report.append({'id':name,'path':str(path.relative_to(R)),'parts':names,'triangles':triangles});print('DETAILED_FIXTURE',name,len(names),'parts',triangles,'triangles',flush=True)
for name,group,builder in [('mirror','bath',mirror),('vanity','bath',vanity),('bath','bath',bath),('counter','kitchen',counter),('cabinet','kitchen',cabinet)]:export(name,group,builder)
(ART/'report.json').write_text(json.dumps(report,indent=2)+'\n')
# Keep runtime provenance and the shared quality inventory aligned with the actual exports.
import struct
mp=OUT/'manifest.json';manifest=json.loads(mp.read_text())
qp=R/'art/models/quality-report.json';quality=json.loads(qp.read_text())
for row in report:
 raw=(R/row['path']).read_bytes();length=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+length]);accessors=doc['accessors']
 entry=next(v for v in manifest['assets'] if v['id']==row['id'])
 entry.update(vertices=sum(accessors[p['attributes']['POSITION']]['count'] for m in doc['meshes'] for p in m['primitives']),triangles=row['triangles'],parts=len(doc['meshes']),materials=len(doc.get('materials',[])),bytes=len(raw),detail_pipeline='scripts/build-detailed-fixtures.py',authored_parts=len(row['parts']),source='Bizim Kedimiz original Blender fixture model')
 entry.pop('kenney_models',None)
 qr=next(v for v in quality if v['id']==row['id']);qr.update(after=row['triangles'],detail_pipeline='scripts/build-detailed-fixtures.py',authored_parts=len(row['parts']))
manifest['totals']['static_triangles']=sum(v['triangles'] for v in manifest['assets']);manifest['totals']['static_bytes']=sum(v['bytes'] for v in manifest['assets']);manifest['totals']['total_glb_bytes']=sum(f.stat().st_size for f in OUT.rglob('*.glb'))
manifest['validation']['authored_fixtures']=[row['id'] for row in report]
mp.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n');qp.write_text(json.dumps(quality,indent=2)+'\n')
