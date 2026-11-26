"""Build the original house furniture with Blender, one mesh per prop.

Run blender --background --python "$PWD/scripts/build-home-furniture.py".
The front of each prop faces Blender -Y (Godot +Z). Godot fits the result to
the existing catalog dimensions, including for previously saved layouts.
"""

from math import cos, pi, radians, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector


OUTPUT = Path(__file__).resolve().parents[1] / "godot" / "assets" / "home"


def finish(name, color, roughness, metallic=0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    surface = material.node_tree.nodes["Principled BSDF"]
    rgb = [int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    surface.inputs["Base Color"].default_value = tuple(
        v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in rgb
    ) + (1,)
    surface.inputs["Roughness"].default_value = roughness
    surface.inputs["Metallic"].default_value = metallic
    return material


def mesh(name, vertices, faces, material, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(material)
    for face in data.polygons:
        face.use_smooth = smooth
    return obj


def block(name, center, size, radius, material, rotation=(0, 0, 0), padding=False):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler = rotation
    obj.data.materials.append(material)
    for face in obj.data.polygons:
        face.use_smooth = True
    bevel = obj.modifiers.new("Rounded edges", "BEVEL")
    bevel.width = radius
    bevel.segments = 4 if padding else 2
    bevel.harden_normals = True
    normals = obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
    normals.keep_sharp = True
    return obj


def lathe(name, profile, material, center=(0, 0, 0), sides=32, depth=1, pleats=0, ring=False):
    x, y, z = center
    vertices = []
    for radius, height in profile:
        for i in range(sides):
            angle = tau * i / sides
            r = radius + pleats * cos(angle * (sides // 3))
            vertices.append((x + r * cos(angle), y + r * depth * sin(angle), z + height))
    faces = []
    for level in range(len(profile) if ring else len(profile) - 1):
        for i in range(sides):
            a, b = level * sides + i, level * sides + (i + 1) % sides
            faces.append((a, b, (b + sides) % len(vertices), (a + sides) % len(vertices)))
    if not ring:
        faces += [tuple(reversed(range(sides))), tuple(range(len(vertices) - sides, len(vertices)))]
    obj = mesh(name, vertices, faces, material)
    if not ring:
        obj.data.polygons[-2].use_smooth = False
        obj.data.polygons[-1].use_smooth = False
    return obj


def cord(name, points, radius, material, closed=False):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.bevel_resolution = 0
    data.bevel_depth = radius
    spline = data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, co in zip(spline.points, points):
        point.co = (*co, 1)
    spline.use_cyclic_u = closed
    data.materials.append(material)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)


def piping(center, width, depth, corner, material):
    x, y, z = center
    points = []
    for side_x, side_y, start in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(5):
            angle = radians(start + i * 22.5)
            points.append((x + side_x * (width / 2 - corner) + corner * cos(angle),
                           y + side_y * (depth / 2 - corner) + corner * sin(angle), z))
    cord("Stitched piping", points, .004, material, closed=True)


def leg(bottom, top, radius, material):
    direction = Vector(top) - Vector(bottom)
    bpy.ops.mesh.primitive_cone_add(
        vertices=10, radius1=radius * .68, radius2=radius, depth=direction.length,
        location=(Vector(top) + Vector(bottom)) / 2
    )
    obj = bpy.context.object
    obj.name = "Tapered leg"
    obj.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    obj.data.materials.append(material)
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4


def seating(width, color, cushions):
    fabric = finish("home_upholstery", color, .92)
    seam = finish("home_fabric_piping", "ae8c7c" if cushions == 2 else "7c8f80", .91)
    linen = finish("home_fabric_cushion", "cfc0a8", .94)
    accent = finish("home_fabric_accent", "b58c69", .93)
    wood = finish("home_oak", "996f53", .60)
    for x in (-1, 1):
        for y in (-1, 1):
            leg((x * (width / 2 - .085), y * .263, 0),
                (x * (width / 2 - .115), y * .235, .155), .026, wood)
    block("Oak reveal", (0, 0, .133), (width - .046, .66, .043), .019, wood)
    block("Upholstered base", (0, 0, .234), (width, .70, .205), .086, fabric, padding=True)
    for x in (-1, 1):
        block("Soft rolled arm", (x * (width / 2 - .079), -.016, .352),
              (.163, .645, .347), .079, fabric, (radians(4), 0, 0), padding=True)
    block("Back shell", (0, .262, .503), (width - .037, .16, .536), .077, fabric,
          (radians(-9), 0, 0), padding=True)
    seat = (width - .345) / cushions
    for i in range(cushions):
        x = (i - (cushions - 1) / 2) * seat
        block("Seat cushion", (x, -.080, .346), (seat - .008, .476, .137),
              .066, fabric, padding=True)
        piping((x, -.080, .352), seat - .011, .47, .063, seam)
        block("Back cushion", (x, .128, .533), (seat - .008, .139, .345),
              .064, fabric, (radians(-13), 0, 0), padding=True)
    cushion_x = width / 2 - .248
    block("Loose linen cushion", (-cushion_x, .047, .487), (.222, .112, .225),
          .054, linen, (radians(-19), radians(-18), radians(-8)), padding=True)
    if cushions == 2:
        block("Lumbar cushion", (cushion_x, .025, .444), (.235, .100, .148),
              .046, accent, (radians(-11), radians(13), radians(7)), padding=True)


def coffee_table():
    oak = finish("home_wood", "bd926a", .62)
    edge = finish("home_oak", "96745a", .69)
    lathe("Oval oak top", [(.315, .292), (.360, .306), (.376, .321), (.376, .357),
                          (.367, .367), (.344, .372), (.275, .372)], oak, depth=.78, sides=48)
    lathe("Apron", [(.257, .26), (.273, .268), (.274, .305)], edge, depth=.78)
    for angle in (.16, .16 + tau / 3, .16 + tau * 2 / 3):
        x, y = cos(angle), sin(angle)
        leg((x * .283, y * .221, 0), (x * .219, y * .172, .29), .033, oak)


def floor_lamp():
    brass = finish("home_brass", "b59968", .32, .32)
    base = finish("home_lamp_base", "74614e", .56)
    linen = finish("mat_linen", "e8d6b3", .89)
    lip = finish("home_lamp_binding", "c1a880", .85)
    lathe("Weighted base", [(.110, 0), (.136, .008), (.140, .019), (.129, .038),
                            (.108, .047), (.028, .048)], base)
    lathe("Brass stem", [(.027, .047), (.019, .075), (.012, .14), (.012, .89),
                         (.021, .91), (.021, 1.04)], brass, sides=16)
    # The profile folds back into the shade and leaves an open underside.
    lathe("Pleated linen", [(.146, .929), (.153, .932), (.100, 1.207), (.095, 1.215),
                            (.079, 1.215), (.094, 1.195), (.139, .940), (.143, .929)],
          linen, sides=48, pleats=.006, ring=True)
    for r, z in ((.151, .925), (.098, 1.214)):
        lathe("Shade binding", [(r - .005, z), (r + .004, z + .003), (r, z + .010),
                                (r - .014, z + .008), (r - .012, z)], lip, sides=48, pleats=.006, ring=True)


def bookcase():
    oak = finish("home_wood", "b48b66", .64)
    backing = finish("home_case_back", "896a53", .84)
    brass = finish("home_case_brass", "b79b64", .37, .26)
    paper = finish("home_pages", "dfceb0", .90)
    covers = [finish("Book " + name, color, .88) for name, color in
              (("sage", "789981"), ("rose", "a55f59"), ("ochre", "bd955c"), ("ink", "65798e"))]
    for x in (-.282, .282):
        block("Case upright", (x, .014, .743), (.056, .495, 1.302), .018, oak)
        for y in (-.16, .19):
            leg((x, y, 0), (x * .95, y, .14), .028, oak)
    block("Inset backing", (0, .245, .744), (.535, .038, 1.25), .008, backing)
    for z in (.114, .462, .758, 1.046, 1.4):
        block("Rounded shelf", (0, 0, z), (.638, .545, .042), .017, oak)
    for x in (-.123, .123):
        block("Lower cabinet panel", (x, -.254, .288), (.235, .058, .301), .025, oak)
        block("Recessed drawer", (x, -.284, .288), (.173, .014, .236), .007, backing)
        block("Drawer pull", (x, -.304, .351), (.076, .026, .012), .005, brass)
    for shelf, height in enumerate((.483, .779, 1.067)):
        for i in range(5 - shelf):
            x = -.216 + i * .075
            h = .147 + .023 * ((i * 3 + shelf) % 4)
            width = .065 + .006 * (i % 2)
            block("Book jacket", (x, -.062, height + h / 2), (width, .213, h),
                  .009, covers[(i + shelf) % len(covers)])
            block("Page block", (x, -.045, height + h - .006), (width - .015, .178, .013),
                  .003, paper)
            block("Spine foil", (x, -.169, height + h * .71), (width * .52, .003, .02),
                  .001, paper)
    lathe("Shelf pottery", [(.057, 0), (.075, .03), (.076, .092), (.059, .127),
                           (.038, .149), (.041, .160), (.032, .163), (.030, .128)],
          covers[0], center=(.152, -.058, 1.067), sides=20)


def bed():
    wood = finish("home_oak", "a87a59", .64)
    quilt = finish("home_upholstery", "bd8e89", .92)
    linen = finish("home_fabric_linen", "d1c7b7", .94)
    binding = finish("home_fabric_binding", "ad7f76", .93)
    for x in (-.66, .66):
        for y in (-.92, .92):
            leg((x, y, 0), (x * .96, y * .96, .18), .038, wood)
    block("Rounded timber platform", (0, 0, .202), (1.59, 2.16, .135), .056, wood)
    block("Upholstered headboard", (0, .957, .454), (1.58, .207, .758), .102, quilt, padding=True)
    block("Mattress with linen", (0, -.018, .345), (1.485, 2.04, .190), .084, linen, padding=True)
    block("Quilt", (0, -.289, .452), (1.516, 1.54, .138), .064, quilt, padding=True)
    piping((0, -.289, .419), 1.51, 1.535, .068, binding)
    block("Folded cotton edge", (0, .408, .505), (1.49, .194, .064), .030, linen)
    for x, tilt in ((-.369, -7), (.369, 8)):
        block("Linen pillow", (x, .719, .494), (.651, .417, .174), .083, linen,
              (radians(-17), 0, radians(tilt)), padding=True)


def plant(tall):
    clay = finish("home_planter", "bd8b6c", .77)
    foot = finish("home_planter_band", "9e725b", .76)
    soil = finish("home_soil", "5d493b", .98)
    greens = (finish("home_leaf", "6b8863", .78), finish("home_leaf_light", "91a47a", .75),
              finish("home_leaf_shade", "506e59", .80))
    stem = finish("home_stem", "75815e", .87)
    lathe("Ceramic pot", [(.104, 0), (.110, .008), (.125, .038), (.141, .143),
                         (.151, .159), (.153, .181), (.145, .189), (.132, .189),
                         (.128, .161), (.117, .121)], clay)
    lathe("Unglazed foot", [(.106, .006), (.115, .017), (.115, .026)], foot)
    lathe("Potting soil", [(.113, .130), (.130, .153), (.126, .161)], soil)
    leaf_count = 12 if tall else 8
    for i in range(leaf_count):
        angle = i * 2.39996
        across = Vector((-sin(angle), cos(angle), 0))
        outward = Vector((cos(angle), sin(angle), 0))
        rise = .20 + (.069 if tall else .051) * (i % 7)
        spread = (.28 if tall else .19) * (1 - (i % 5) * .09)
        base = outward * .025 + Vector((0, 0, .15 + rise))
        cord("Curved stem", [(outward.x * t * .040, outward.y * t * .040, .155 + t * rise)
                             for t in (0, .33, .66, 1)], .005, stem)
        width = (.066 if tall else .081) * (1 - (i % 3) * .12)
        vertices = []
        for row in range(9):
            t = row / 8
            point = base + outward * (spread * t) + Vector((0, 0, .125 * sin(t * pi / 1.45) - .101 * t ** 3))
            blade = max(.02, sin(t * pi) ** .8) * width
            for side in (-1, 0, 1):
                vertices.append(point + across * (blade * side) + Vector((0, 0, -.032 * abs(side) * sin(t * pi))))
        faces = [(3 * row + side, 3 * row + side + 3, 3 * row + side + 4, 3 * row + side + 1)
                 for row in range(8) for side in (0, 1)]
        mesh("Veined leaf", vertices, faces, greens[i % 3])


def pet_bowl():
    glaze = finish("home_bowl", "a9bdc0", .34)
    lip = finish("home_bowl_lip", "e5d5ba", .37)
    foot = finish("home_bowl_foot", "a99984", .74)
    lathe("Hollow glazed bowl", [(.142, .006), (.158, .018), (.176, .042), (.194, .105),
                               (.200, .130), (.195, .143), (.182, .145), (.171, .130),
                               (.160, .084), (.140, .054), (.109, .047), (.044, .047)], glaze, sides=40)
    lathe("Glazed lip", [(.199, .122), (.200, .133), (.194, .143), (.184, .145),
                        (.175, .136), (.173, .127)], lip, sides=40, ring=True)
    lathe("Unglazed base ring", [(.134, 0), (.149, .004), (.152, .014), (.144, .021)], foot)


def export(name, build):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build()
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = next(iter(bpy.context.selected_objects))
    bpy.ops.object.convert(target="MESH")
    if len(bpy.context.selected_objects) > 1:
        bpy.ops.object.join()
    prop = bpy.context.object
    prop.name = name
    triangles = sum(len(face.vertices) - 2 for face in prop.data.polygons)
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT / (name + ".glb")), export_format="GLB",
                              use_selection=True, export_animations=False, export_texcoords=False,
                              export_yup=True)
    print(f"{name}: {triangles} triangles, {len(prop.data.materials)} materials", flush=True)


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, build in (("sofa", lambda: seating(1.5, "cb7c6e", 2)),
                        ("chair", lambda: seating(.81, "7d9d92", 1)),
                        ("table", coffee_table), ("shelf", bookcase), ("lamp", floor_lamp),
                        ("bed", bed), ("plant", lambda: plant(False)), ("palm", lambda: plant(True)),
                        ("bowl", pet_bowl)):
        export(name, build)
