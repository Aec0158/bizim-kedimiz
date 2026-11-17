"""Host Python/Pillow: finish Blender thumbnails, audit metadata and contact sheet."""
import json, math, shutil, struct, hashlib
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
REPO=Path(__file__).resolve().parents[1];BASE=Path.home()/'Masaüstü/assets/kenney';OUT=REPO/'godot/assets/generated'
report=json.loads((BASE/'conversion.json').read_text());converted={a['id']:a for a in report}
m=json.loads((OUT/'manifest.json').read_text());assets={a['id']:a for a in m['assets']}
reasons={'palm':'Kitte palmiye yok; pottedPlant yapraklı saksıda kullanıldı.', 'cactus':'Kitte kaktüs yok.', 'flowers':'Kitte çiçekli vazo yok.', 'catHouse':'Kitte kedi evi yok.', 'clock':'Kitte saat yok.', 'stringLights':'Kitte peri ışığı yok.', 'cushion':'Kitte kenarlı kedi yatağı yok; pillow sıradan yastık.', 'basket':'Kitte örgü sepet yok; cardboardBox uygun değil.', 'scratchingPost':'Kitte tırmalama ağacı yok.', 'starLamp':'Kitte yıldız lamba yok.', 'painting':'Kitte tablo çerçevesi yok; değişen sanat görselleri korunuyor.', 'window':'wallWindow duvar parçası; perdeli pencere karşılığı yok.', 'piano':'Kitte piyano yok.', 'food':'Kitte kedi mama kabı yok; dinamik mama durumu korunuyor.', 'water':'Kitte kedi su kabı yok; dinamik su durumu korunuyor.', 'litter':'Kitte kum kabı yok; dinamik temizlik durumu korunuyor.'}
rows=['# Kenney Furniture Kit 2.0 eşlemesi','', 'Kaynak: `furniture-kit/Models/GLTF format/`, Kenney, CC0. Boyutlar metre (X/Y/Z = genişlik/yükseklik/derinlik).', '', '21 ürün Kenney ile yenilendi; 16 ürünün özgün modeli korundu. Her birleşimde kaynakların doğal ölçeği korunur. TV ünite üstüne, mutfak modülleri yan yana konur; vanity bütünleşik lavabolu dolaptır (kitchenSink).', '', 'Godot Kenney modellerini katalog hacmine tek katsayıyla sığdırır; üç eksende germez. Duvar parçaları genişlik/yüksekliğe göre sığdırılıp merkezlenir; derinlikleri korunarak arka yüzleri duvara hizalanır. Katalog ölçüleri yerleşim/çarpışma hacmi olarak kalır; yüksek oran farklarında görsel hacim daha küçük olabilir.', '', '| Ürün | Kenney GLB / koruma nedeni | Doğal G×Y×D | Katalog G×Y×D | Eski eksen gerilme farkı |','|---|---|---|---|---|']
ids=[p.stem for p in (BASE/'renders').glob('*.png')]
# Follow catalog order from existing manifest rather than filesystem iteration.
ids=[id for id in assets if id in ids]
for id in ids:
 a=assets[id];r=converted.get(id);dims=' × '.join(f'{v:.2f}' for v in a['room_dimensions'])
 if r:
  natural=' × '.join(f'{v:.2f}' for v in r['natural']);source=' + '.join(x+'.glb' for x in r['models']);stretch=f"{r['stretch']:.2f}×"+(' ⚠ >1.5×' if r['stretch']>1.5 else '')
 else:natural='—';source='KORUNDU: '+reasons[id];stretch='—'
 rows.append(f'| {id} | {source} | {natural} | {dims} | {stretch} |')
 image=Image.open(BASE/'renders'/(id+'.png')).convert('RGBA');image.save(REPO/'public/catalog-illustrated'/(id+'.webp'),format='WEBP',lossless=True)
 if r:
  p=OUT/a['group']/(id+'.glb');b=p.read_bytes();g=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
  primitives=[p for mesh in g['meshes'] for p in mesh['primitives']]
  a.update(vertices=sum(g['accessors'][p['attributes']['POSITION']]['count'] for p in primitives),triangles=sum(g['accessors'][p['indices']]['count']//3 for p in primitives),parts=len(g['meshes']),materials=len(g.get('materials',[])),textures=len(g.get('textures',[])))
  m['files_sha256']['models/'+a['group']+'/'+id+'.glb']=hashlib.sha256(b).hexdigest()
rows+=['', '## Korunan ürünlerin çalışma zamanı', '', 'food/water/litter, scratchingPost ve window mevcut Godot prosedürel/dinamik çizimini kullanmaya devam eder; korunmuş GLB dosyaları önizlemelerde kullanılır. Diğer korunan modellerin GLB kaynakları değişmez.', '', 'Not: painting/stringLights için eski katalog WebP bulunmadığından değişmeyen özgün GLB aynı Blender kamerasıyla eski sütununa çizildi.', '', '## Üretim', '', '`scripts/kenney_convert.py` Blender 5.3 ile GLB ve şeffaf PNG üretir. `python3 scripts/kenney_catalog.py` kayıpsız WebP, bu eşleme ve karşılaştırmayı üretir. Kamera (6, -8, 6), 192×192, %6 kenar payı, sıcak alan ışıkları. Kenney malzemeleri dokusuz, roughness 0.7; koyu ekranlar ve yeşil yapraklar anlamsal renklerini korur.']
text='\n'.join(rows)+'\n';(BASE/'ESLEME.md').write_text(text);(OUT/'KENNEY_MAPPING.md').write_text(text)
license=(BASE/'furniture-kit/License.txt').read_text();(OUT/'KENNEY_LICENSE.txt').write_text(license+'\n\nAdapted models and source mapping: KENNEY_MAPPING.md. Original non-Kenney assets retain their existing provenance.\n')
m['totals']['static_triangles']=sum(a['triangles'] for a in m['assets'])
m['totals']['static_bytes']=sum(a['bytes'] for a in m['assets'])
m['totals']['total_glb_bytes']=sum(p.stat().st_size for p in OUT.rglob('*.glb'))
m['validation']={'kenney_conversion':{'models':len(converted),'textures':0,'roughness':0.7,'natural_proportions':True},'note':'Legacy validation counts removed after source replacement; runtime validation is recorded in the delivery report.'}
(OUT/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',14)
canvas=Image.new('RGB',(4*400,math.ceil(len(ids)/4)*232),'#f4eee6');draw=ImageDraw.Draw(canvas)
for i,id in enumerate(ids):
 x=(i%4)*400;y=(i//4)*232;draw.text((x+8,y+4),id+' — ESKİ / YENİ',font=font,fill='#493e36')
 for j,path in enumerate([BASE/'old-previews'/(id+'.webp'),REPO/'public/catalog-illustrated'/(id+'.webp')]):
  im=Image.open(path if path.exists() else BASE/'renders'/(id+'.png')).convert('RGBA');im.thumbnail((192,192));canvas.paste(im,(x+j*200+4,y+30),im)
canvas.save(BASE/'karsilastirma.png')
print(f'{len(converted)} replacements, {len(ids)-len(converted)} preserved; contact {canvas.size}')
