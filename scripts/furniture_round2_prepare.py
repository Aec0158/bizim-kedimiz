"""Prepare immutable local render inputs. Run before the Blender round-2 script."""
from pathlib import Path
import subprocess,json
R=Path(__file__).resolve().parents[1];B=Path.home()/'Masaüstü/assets/kenney'
for directory in ['round1-previews','round2-renders','round2-originals','old-previews']:(B/directory).mkdir(parents=True,exist_ok=True)
m=json.loads((R/'godot/assets/generated/manifest.json').read_text())
def version(rev,path):return subprocess.check_output(['git','show',f'{rev}:{path}'],cwd=R)
for a in m['assets']:
 id=a['id'];preview=f'public/catalog-illustrated/{id}.webp'
 if not (R/preview).exists():continue
 (B/'round1-previews'/f'{id}.webp').write_bytes(version('508660b',preview))
 # Some original catalog entries did not have thumbnails; unchanged entries
 # fall back to their identical first-pass render in the contact sheet.
 if not (B/'old-previews'/f'{id}.webp').exists():
  try:(B/'old-previews'/f'{id}.webp').write_bytes(version('c4b7d60',preview))
  except subprocess.CalledProcessError:pass
 if id in ['pouf','cushion','basket','mirror']:
  (B/'round2-originals'/f'{id}.glb').write_bytes(version('c4b7d60',f"godot/assets/generated/{a['group']}/{id}.glb"))
(B/'round2-originals'/'basket-candidate.glb').write_bytes(version('c4b7d60','godot/assets/generated/decor/basket.glb'))
