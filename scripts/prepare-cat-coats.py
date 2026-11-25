"""Shop coat textures for the Cute Pets cat.

Run with: blender --background --python /absolute/path/to/this/file
Reads the repo's misket (orange tabby) albedo and writes one source-resolution albedo per
shop coat. Only orange fur pixels change; eyes, nose, pink ears/blush, cream
patches and the mouth keep their original colours. The runtime swaps these
textures onto misket's single fur material (albedo_color stays white), so no
extra GLB is shipped per coat.
"""
import bpy
import numpy as np
from pathlib import Path

CAT = Path(__file__).resolve().parents[1] / 'godot/assets/generated/cat'
source = bpy.data.images.load(str(CAT / 'misket_animal_cat_albedo.png'))
w, h = source.size
original = np.array(source.pixels[:], dtype=np.float32).reshape(h, w, 4)
r, g, b = original[..., 0], original[..., 1], original[..., 2]
# Same fur mask as prepare-cute-cat.py so every coat recolours the same pixels.
fur = (r > g * 1.18) & (g > b * 1.3) & (g > .12)
luma = .3 * r + .59 * g + .11 * b
base = float(np.median(luma[fur]))
# Stripes and baked shading: relative brightness against the plain fur tone.
shade = np.clip(luma / base, .35, 1.15)[..., None]

COATS = {
    # Soft pastel lilac; stripes get a slightly stronger curve to stay visible.
    # Blue-leaning so the warm room light does not push it towards pink.
    'lavender': {'colour': (.76, .69, .96), 'curve': 1.6},
    # Mid navy, brighter than the shop swatch so warm room light keeps it blue.
    'galaxy': {'colour': (.20, .27, .58), 'curve': 1.3, 'stars': True},
    # Pass-exclusive 'Altın Tekir': warm honey gold, deeper stripes than misket's orange.
    # Amber gold with pale glints so it reads differently from the plain yellow 'sari'.
    'golden': {'colour': (.93, .72, .22), 'curve': 2.3, 'stars': True, 'glints': True},
}

for name, coat in COATS.items():
    pixels = original.copy()
    tone = np.array(coat['colour'], dtype=np.float32) * shade ** coat['curve']
    pixels[..., :3] = np.where(fur[..., None], np.clip(tone, 0, 1), pixels[..., :3])
    if coat.get('stars'):
        rng = np.random.default_rng(20261118)
        # Small 3x3 specks, every fourth with plus-shaped twinkle arms. 2x2
        # specks vanished into the mipmaps at the phone camera distance.
        # Only placed fully inside fur, so the face and ears stay clean.
        scale = max(1,w//512)
        count = 0
        for _ in range(5000):
            if count >= (110 if coat.get('glints') else 170):
                break
            y, x = int(rng.integers(3*scale, h - 3*scale)), int(rng.integers(3*scale, w - 3*scale))
            cells = [(y+dy*scale+sy,x+dx*scale+sx) for dy in (-1,0,1) for dx in (-1,0,1) for sy in range(scale) for sx in range(scale)]
            if count % 4 == 0:
                cells += [(y+dy*scale+sy,x+dx*scale+sx) for dy,dx in [(-2,0),(2,0),(0,-2),(0,2)] for sy in range(scale) for sx in range(scale)]
            if not all(fur[cy, cx] for cy, cx in cells):
                continue
            star = (1.0, .93, .62) if coat.get('glints') else (1.0, .96, .78) if count % 3 else (.86, .92, 1.0)
            for cy, cx in cells:
                pixels[cy, cx, :3] = star
            count += 1
        print('STARS', count)
    image = bpy.data.images.new(f'{name}_animal_cat_albedo', w, h, alpha=True)
    image.pixels[:] = pixels.ravel()
    image.filepath_raw = str(CAT / f'{name}_animal_cat_albedo.png')
    image.file_format = 'PNG'
    image.save()
    print('WROTE', image.filepath_raw, int(fur.sum()), 'fur pixels')
