"""Region and pattern masks for the premium cat characters.

Run with: blender --background --python /absolute/path/to/this/file
Blender is only used for its bundled numpy and the glTF reader; nothing in the
source model is changed. The 19 premium cats share misket's mesh, rig and
albedo. Instead of one 512px albedo per cat (too large for the web pck), the
runtime shader (godot/cat_coat.gdshader) recolours misket's albedo using:

character_regions.png (512, lossless)
  R  orange fur (same mask as prepare-cat-coats.py)
  G  cream areas (muzzle, chest oval, paws)
  B  iris pixels (left/right are told apart by u < .5 in the shader)
  A  Van pattern: tail and two head caps with a white blaze between them

character_patterns.png (256, lossless)
  R  white chest star (Gece Yıldızı)
  G  back blossoms (Sakura)
  B  star specks (Galaxy)
  A  smooth 3D colour drift used for the galaxy gradient

The pattern masks are evaluated on the mesh's rest-pose 3D positions and
rasterised into UV space, so shapes stay continuous across UV seams and move
with the skinned surface.
"""
import bpy
import numpy as np
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CAT = ROOT / 'godot/assets/generated/cat'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(CAT / 'misket.glb'))
obj = bpy.data.objects.get('cat_LOD0') or bpy.data.objects['cat_LOD1']
mesh = obj.data
mesh.calc_loop_triangles()
uv_layer = mesh.uv_layers.active.data
names = {g.index: g.name for g in obj.vertex_groups}
co = np.array([v.co[:] for v in mesh.vertices], np.float32)
normals = np.array([v.normal[:] for v in mesh.vertices], np.float32)
BONES = ['Head', 'Ear_L', 'Ear_R', 'Jaw', 'Lids', 'Neck', 'Spine', 'Hips', 'Tail_1', 'Tail_2']


def dominant(vertices):
    weights = {}
    for index in vertices:
        for group in mesh.vertices[index].groups:
            name = names[group.group]
            weights[name] = weights.get(name, 0) + group.weight
    return max(weights, key=weights.get)


N = 512
position = np.zeros((N, N, 3), np.float32)
normal = np.zeros((N, N, 3), np.float32)
bone = np.full((N, N), -1, np.int16)
covered = np.zeros((N, N), bool)
for tri in mesh.loop_triangles:
    uv = np.array([uv_layer[loop].uv[:] for loop in tri.loops], np.float32) * N
    uv[:, 1] = N - uv[:, 1]  # image rows grow downwards
    P = co[list(tri.vertices)]
    Q = normals[list(tri.vertices)]
    name = dominant(tri.vertices)
    tag = BONES.index(name) if name in BONES else 99
    x0, y0 = np.floor(uv.min(0)).astype(int) - 1
    x1, y1 = np.ceil(uv.max(0)).astype(int) + 1
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
    a, b, c = uv
    den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(den) < 1e-9:
        continue
    w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den
    w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den
    w2 = 1 - w0 - w1
    # A small negative tolerance pads each island by about a texel.
    inside = (w0 >= -.04) & (w1 >= -.04) & (w2 >= -.04)
    X = xs[inside].astype(int)
    Y = ys[inside].astype(int)
    ok = (X >= 0) & (X < N) & (Y >= 0) & (Y < N)
    W = np.stack([w0[inside], w1[inside], w2[inside]], -1)[ok]
    X, Y = X[ok], Y[ok]
    position[Y, X] = W @ P
    normal[Y, X] = W @ Q
    bone[Y, X] = tag
    covered[Y, X] = True

x, y, z = position[..., 0], position[..., 1], position[..., 2]
ny, nz = normal[..., 1], normal[..., 2]
is_bone = lambda *items: np.isin(bone, [BONES.index(item) for item in items])
smooth = lambda e0, e1, v: np.clip((v - e0) / (e1 - e0), 0, 1) ** 2 * (3 - 2 * np.clip((v - e0) / (e1 - e0), 0, 1))

# --- colour classes from the misket albedo (row 0 = top) ---
image = bpy.data.images.load(str(CAT / 'misket_animal_cat_albedo.png'))
image.scale(N,N)  # Region masks stay 512px; the source albedo can be 1024px.
albedo = np.array(image.pixels[:], np.float32).reshape(N, N, 4)[::-1]
r, g, b = albedo[..., 0], albedo[..., 1], albedo[..., 2]
luma = .3 * r + .59 * g + .11 * b
fur = (r > g * 1.18) & (g > b * 1.3) & (g > .12)
rows, cols = np.mgrid[0:N, 0:N] + .5
eyes = np.zeros((N, N), bool)
for cx in (217.5, 294.5):
    eyes |= ((cols - cx) / 21) ** 2 + ((rows - 116) / 29) ** 2 <= 1
iris = eyes & ~fur & (luma < .8)
cream = (r > .85) & (g > .78) & (b > .65) & ~fur & ~eyes
# The grey filler between islands is never sampled; keep it out of every mask.
print('fur base luma', float(np.median(luma[fur])))

# --- Van: orange tail and two head caps with a white blaze ---
caps = is_bone('Head', 'Ear_L', 'Ear_R') * smooth(.385, .425, z) * smooth(.028, .06, np.abs(x))
van = np.maximum(is_bone('Tail_1', 'Tail_2').astype(np.float32), caps)

# --- chest star: 5 points, one pointing up, on the front of the chest ---
body = is_bone('Spine', 'Neck', 'Hips', 'Head')
sx, sz = x, z - .118
angle = np.arctan2(sx, sz)
radius = np.hypot(sx, sz)
star_r = .05 * (.42 + .58 * np.abs(np.cos(2.5 * angle)) ** 3)
star = body * smooth(-.15, -.45, ny) * (y < -.05) * smooth(star_r + .004, star_r - .004, radius)

# --- back blossoms: five-petal flowers seen from above ---
flowers = np.zeros((N, N), np.float32)
back = is_bone('Spine', 'Hips', 'Neck') * smooth(.15, .45, nz)
for fx, fy, size, turn in [(0, -.02, .034, .2), (.055, .07, .028, 1.1), (-.05, .045, .03, .5),
                           (.02, .135, .026, .8), (-.07, -.06, .024, 1.4), (.075, -.045, .022, .1)]:
    dx, dy = x - fx, y - fy
    a = np.arctan2(dy, dx) + turn
    petal = size * (.62 + .38 * np.cos(5 * a)) ** .6
    d = np.hypot(dx, dy)
    flower = smooth(petal + .003, petal - .003, d) * (1 - .45 * smooth(size * .3, size * .18, d))
    flowers = np.maximum(flowers, back * flower)

# --- galaxy specks: small round specks at seeded 3D points on fur ---
rng = np.random.default_rng(20261118)
candidates = np.argwhere(fur & covered & ~is_bone('Lids', 'Jaw') & ~((bone == 0) & (ny < -.35) & (z > .26) & (z < .43)))
specks = np.zeros((N, N), np.float32)
for row, col in candidates[rng.choice(len(candidates), 90, replace=False)]:
    centre = position[row, col]
    size = rng.choice([.0055, .0075, .01], p=[.5, .35, .15])
    d = np.linalg.norm(position - centre, axis=-1)
    specks = np.maximum(specks, smooth(size, size * .45, d) * covered)

drift = .5 + .5 * np.sin(9 * x + 5.5 * y + 1.3) * np.cos(7 * z - 4 * y)


def write(name, channels, size):
    data = np.stack(channels, -1).astype(np.float32)
    if size != N:
        k = N // size
        data = data.reshape(size, k, size, k, 4).mean((1, 3))
    out = bpy.data.images.new(name, size, size, alpha=True)
    out.colorspace_settings.name = 'Non-Color'
    out.alpha_mode = 'CHANNEL_PACKED'
    out.pixels[:] = np.clip(data[::-1], 0, 1).ravel()
    out.filepath_raw = str(CAT / f'{name}.png')
    out.file_format = 'PNG'
    out.save()
    print('WROTE', out.filepath_raw)


write('character_regions', [fur * 1., cream * 1., iris * 1., van * fur], N)
write('character_patterns', [star * covered, flowers * covered, specks * fur, drift * covered], 256)
