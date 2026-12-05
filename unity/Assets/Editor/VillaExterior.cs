using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace BizimKedimiz.Editor
{
    public static partial class RoomAuthoring
    {
        private sealed partial class VillaBuilder
        {
            private void BuildExterior()
            {
                var exterior = plan["exterior"];
                BuildRoof(exterior["roof"]);
                BuildGarden(plan["site"], exterior["boundary"]);
                foreach (var canopy in exterior["canopies"])
                {
                    var bounds = BoundsOf(Polygon(canopy["polygon"]));
                    var entry = (string)canopy["over"] == "d_entry";
                    var owner = Group(roof, entry ? "Kanopi giriş" : "Kanopi oyun");
                    PlaceKit(owner, entry ? "canopy_entry" : "canopy_play",
                        new(bounds.center.x, (float)canopy["height"], entry ? bounds.yMin : bounds.yMax),
                        entry ? 0 : 180);
                }

                foreach (var railing in exterior["railings"].Where(r => r["edges"] != null))
                {
                    var room = rooms.Single(r => r.id == (string)railing["on"]);
                    var owner = room.transform.parent.parent;
                    var y = (float)railing["baseZ"];
                    var height = (float)railing["height"];
                    foreach (var edge in railing["edges"])
                    {
                        var a = Point(edge[0]);
                        var b = Point(edge[1]);
                        var parapet = (float?)railing["parapetHeight"] ?? 0;
                        if (parapet > 0)
                        {
                            LineBox(owner, a, b, y + parapet * .5f, .15f, parapet, Get("plaster_cream"), true);
                            KitAlong(owner, "railing_parapet_bars_1m", a, b, y + parapet, height - parapet);
                        }
                        else
                        {
                            BoundaryCollider(owner, a, b, y, height, .04f);
                            KitAlong(owner, "railing_glass_1m", a, b, y, height);
                        }
                    }
                }

                var pergola = exterior["pergola"];
                var p = BoundsOf(Polygon(pergola["polygon"]));
                var frame = BlenderKitV2.Size("pergola_frame");
                var terrace = rooms.Single(room => room.id == "terrace");
                var pergolaOwner = Stock(terrace, "pergola_frame", "Pergola", World(p.center, 0),
                    blocks: false, converted: true, flat: true);
                PlaceKit(pergolaOwner, "pergola_frame", World(p.center, 0), 0,
                    new(p.width / frame.x, (float)pergola["height"] / frame.y, p.height / frame.z));
                var dining = Stock(terrace, "pergola_dining", "Pergola yemek takımı", World(p.center, 0));
                PlaceKit(dining, "pergola_dining", World(p.center, 0), 0);

                var lamps = Group(root, "Dış aydınlatma");
                var budget = (int)exterior["lightBudget"]["bakedLights"];
                var frontyard = rooms.Single(room => room.id == "frontyard");
                foreach (var item in exterior["exteriorLights"])
                {
                    var id = (string)item["id"];
                    var type = (string)item["type"];
                    var pos = item["pos"];
                    var point = World(Point(pos), (float)pos[2]);
                    var metal = Get("frame_alu");
                    var glass = Get("lamp_glow", "FFD7A2");
                    switch (type)
                    {
                        case "bollard":
                            var ground = new Vector3(point.x, .012f, point.z);
                            PlaceKit(Stock(frontyard, id, "Yol lambası", ground, blocks: false, converted: true),
                                "garden_bollard", ground, 0);
                            break;
                        case "wall":
                            var outward = point.y > 3 ? Vector3.forward : Vector3.back;
                            var wall = new Vector3(point.x, point.y, point.y > 3 ? 15.72f : 9f);
                            Solid(roof, "Duvar aplik gövdesi", wall + outward * .035f, new(.13f, .22f, .075f), metal);
                            RoundFixture(roof, wall + outward * .066f, .042f, .16f, glass);
                            break;
                        case "downlight":
                            var underside = id == "balcony_soffit" ? 2.77f : id == "play_canopy_dl" ? 2.50f : 2.447f;
                            var face = new Vector3(point.x, underside - .009f, point.z);
                            RoundFixture(roof, face, .074f, .027f, metal);
                            RoundFixture(roof, face - Vector3.up * .015f, .051f, .008f, glass);
                            break;
                        case "string":
                            var run = p.width - .24f;
                            var z = p.center.y + .33f;
                            var y = (float)pergola["height"] - .14f;
                            Solid(pergolaOwner, "Pergola ışık kablosu", new(p.center.x, y, z), new(run, .012f, .012f), metal);
                            for (var i = 0; i < 9; i++)
                            {
                                var x = p.xMin + .2f + i * (p.width - .4f) / 8;
                                RoundFixture(pergolaOwner, new(x, y - .026f, z), .024f, .052f, glass);
                            }
                            break;
                    }
                    if ((bool)item["light"] && budget-- > 0)
                    {
                        var light = Group(lamps, id).gameObject.AddComponent<Light>();
                        light.transform.position = point;
                        light.type = LightType.Point;
                        light.color = ColorOf(((string)item["color"]).TrimStart('#'));
                        light.range = 4;
                        light.intensity = .65f;
                        light.lightmapBakeType = LightmapBakeType.Baked;
                        light.enabled = false;
                    }
                }
            }

            private void RoundFixture(Transform owner, Vector3 center, float radius, float height, Material material)
            {
                var cylinder = Resources.GetBuiltinResource<Mesh>("Cylinder.fbx");
                AddMesh(owner, material, cylinder, Matrix4x4.TRS(center, Quaternion.identity,
                    new Vector3(2 * radius, height * .5f, 2 * radius)));
            }

            private sealed class RoofSlope
            {
                public Rect bounds;
                public Func<Vector2, float> Height;
            }

            private void BuildRoof(JToken data)
            {
                var slopes = new List<RoofSlope>();
                foreach (var volume in data["volumes"])
                {
                    var bounds = BoundsOf(Polygon(volume["eavePolygon"]));
                    var ridge = Point(volume["ridge"][0]);
                    var alongX = (string)volume["ridgeAxis"] == "x";
                    var peak = (float)volume["ridgeZ"];
                    var pitch = Mathf.Tan((float)volume["pitchDeg"] * Mathf.Deg2Rad);
                    foreach (var sign in new[] { -1, 1 })
                    {
                        var side = bounds;
                        if (alongX)
                        {
                            if (sign < 0) side.yMax = ridge.y;
                            else side.yMin = ridge.y;
                        }
                        else
                        {
                            if (sign < 0) side.xMax = ridge.x;
                            else side.xMin = ridge.x;
                        }
                        slopes.Add(new RoofSlope { bounds = side,
                            Height = p => peak - sign * ((alongX ? p.y - ridge.y : p.x - ridge.x)) * pitch });
                    }

                    foreach (var end in volume["gableEnds"])
                    {
                        var side = (string)end;
                        var center = alongX ? new Vector2(side == "W" ? bounds.xMin + .35f : bounds.xMax - .35f, ridge.y) :
                            new Vector2(ridge.x, bounds.yMax - .35f);
                        var span = alongX ? Vector2.up : Vector2.right;
                        var half = (alongX ? bounds.height : bounds.width) * .5f - .6f;
                        Surface(roof, Get("plaster_cream"), new[]
                        {
                            World(center - span * half, (float)data["eaveHeight"]),
                            World(center + span * half, (float)data["eaveHeight"]),
                            World(center, peak)
                        }, true);
                    }
                }

                var xs = slopes.SelectMany(s => new[] { s.bounds.xMin, s.bounds.xMax }).Append(5.15f).Distinct().OrderBy(v => v).ToArray();
                var zs = slopes.SelectMany(s => new[] { s.bounds.yMin, s.bounds.yMax }).Append(15.72f).Distinct().OrderBy(v => v).ToArray();
                var pitchMaterial = Get((string)data["material"]);
                var thickness = (float)data["thickness"];
                for (var x = 1; x < xs.Length; x++)
                for (var z = 1; z < zs.Length; z++)
                {
                    var cell = Rect.MinMaxRect(xs[x - 1], zs[z - 1], xs[x], zs[z]);
                    var active = slopes.Where(s => s.bounds.Contains(cell.center)).ToArray();
                    if (cell.center.x < 5.15f && cell.center.y < 15.72f)
                        continue;
                    foreach (var slope in active)
                    {
                        var polygon = new List<Vector2> { new(cell.xMin, cell.yMin), new(cell.xMax, cell.yMin),
                            new(cell.xMax, cell.yMax), new(cell.xMin, cell.yMax) };
                        foreach (var other in active.Where(s => s != slope))
                            polygon = Clip(polygon, p => slope.Height(p) - other.Height(p));
                        Surface(roof, pitchMaterial, polygon.Select(p => World(p, slope.Height(p))).Reverse().ToArray());
                        Surface(roof, Get("wood_cladding"), polygon.Select(p => World(p, slope.Height(p) - thickness)).ToArray());
                    }
                }
                foreach (var line in data["gutters"]["lines"])
                {
                    var a = Point(line[0]);
                    var b = Point(line[1]);
                    var y = (float)data["eaveTipHeight"];
                    LineBox(roof, a, b, y, .12f, .10f, Get("frame_alu"));
                }
                foreach (var pipe in data["downpipes"])
                    Solid(roof, "Yağmur borusu", World(Point(pipe["pos"]), 2.85f), new(.085f, 5.7f, .085f), Get("frame_alu"));
            }

            private static List<Vector2> Clip(List<Vector2> polygon, Func<Vector2, float> heightDifference)
            {
                var result = new List<Vector2>();
                for (var i = 0; i < polygon.Count; i++)
                {
                    var a = polygon[i];
                    var b = polygon[(i + 1) % polygon.Count];
                    var first = heightDifference(a);
                    var second = heightDifference(b);
                    if (first >= 0)
                        result.Add(a);
                    if ((first >= 0) != (second >= 0))
                        result.Add(Vector2.Lerp(a, b, first / (first - second)));
                }
                return result;
            }

            private void BuildGarden(JToken data, JToken boundary)
            {
                foliage = Group(root, "Bahçe bitkileri");
                var parcel = BoundsOf(Polygon(data["parcel"]));
                Solid(site, "Parsel tabanı", new(parcel.center.x, -.32f, parcel.center.y),
                    new(parcel.width + .24f, .21f, parcel.height + .24f), Get("soil", "655240"));
                var street = Polygon(data["streetEdge"]);
                LineBox(site, street[0] + Vector2.up * 2, street[1] + Vector2.up * 2, -.135f, 4, .2f,
                    Get("street", "898984"));
                var garden = rooms.Single(room => room.id == "garden");
                var frontyard = rooms.Single(room => room.id == "frontyard");
                var hedgeIndex = 0;
                foreach (var feature in data["features"])
                {
                    var type = (string)feature["type"];
                    if (type == "tree")
                    {
                        var model = (string)feature["id"] switch
                        {
                            "tree_back" => "tree_walnut",
                            "tree_west" => "tree_plum",
                            _ => "tree_juniper"
                        };
                        var center = Point(feature["center"]);
                        var radius = (float)feature["radius"];
                        var size = BlenderKitV2.Size(model);
                        var fit = Mathf.Min(1.1f, radius * 2 / Mathf.Max(size.x, size.z));
                        var point = World(center, 0);
                        var room = center.y >= 19 ? frontyard : garden;
                        PlaceKit(Stock(room, (string)feature["id"], "Bahçe ağacı", point, converted: true),
                            model, point, 0, Vector3.one * fit);
                        continue;
                    }
                    if (type == "path")
                    {
                        var path = Polygon(feature["polyline"]);
                        if ((string)feature["id"] == "walk_front")
                            LineBox(site, path[0], path[1], .008f, 1.18f, .023f, Get("stone_light"));
                        else
                            for (var step = 0; step < 3; step++)
                            {
                                var point = World(Vector2.Lerp(path[0], path[1], (step + .5f) / 3), 0);
                                PlaceKit(Stock(garden, $"step_{step}", "Basamak taşı", point, blocks: false,
                                    converted: true, flat: true), "stepping_stone", point, step * 12);
                            }
                        continue;
                    }
                    var color = type switch
                    {
                        "parking" => "stone_light",
                        "seating" => "gravel",
                        "vegPatch" or "flowerBed" => "soil",
                        _ => null
                    };
                    if (color == null)
                        continue;
                    var polygon = Polygon(feature["polygon"]);
                    var bounds = BoundsOf(polygon);
                    if (type is "parking" or "seating")
                        Deck(site, polygon, Array.Empty<Vector2[]>(), .015f, .05f, Get(color, "BAA68D"), false);
                    if (type == "seating")
                    {
                        var seat = World(bounds.center - Vector2.right * 1.2f, .015f);
                        PlaceKit(Stock(garden, "bench", "Bahçe bankı", seat, 90), "garden_bench_v2", seat, 90);
                        var fire = World(bounds.center, .015f);
                        PlaceKit(Stock(garden, "fire_pit", "Ateş çukuru", fire), "fire_pit", fire, 0);
                        var table = World(bounds.center + Vector2.right * 1.15f, .015f);
                        PlaceKit(Stock(garden, "garden_set", "Bahçe takımı", table, 90, converted: true),
                            "garden_set_4", table, 90, Vector3.one * .78f);
                    }
                    if (type is "vegPatch" or "flowerBed")
                    {
                        var point = World(bounds.center, .015f);
                        PlaceKit(Stock(garden, (string)feature["id"], type == "vegPatch" ? "Bostan" : "Çiçeklik",
                            point, converted: true), type == "vegPatch" ? "vegpatch_2x1" : "flowerbed_2x1",
                            point, 0, new(bounds.width / 2, 1, bounds.height));
                    }
                    if (type == "parking")
                    {
                        var size = BlenderKitV2.Size("parking_marks_2car");
                        PlaceKit(site, "parking_marks_2car", World(bounds.center, .02f), 0,
                            new(bounds.width / size.x, 1, bounds.height / size.z));
                    }
                }

                var planter = new Vector3(7.15f, 0, 8.45f);
                var terrace = rooms.Single(room => room.id == "terrace");
                PlaceKit(Stock(terrace, "planter", "Bahçe saksısı", planter, converted: true),
                    "planter_trough_v2", planter, 0);

                var gates = boundary["gates"].ToArray();
                var front = boundary["fence"]["front"];
                var wall = boundary["wall"];
                foreach (var line in wall["segments"])
                foreach (var (a, b) in WithGaps(Point(line[0]), Point(line[1]), gates))
                {
                    var height = (float)wall["height"];
                    BoundaryCollider(site, a, b, 0, height + (float)front["height"], .26f);
                    KitAlong(foliage, "garden_wall_2m5", a, b, 0, height);
                    KitAlong(foliage, "fence_bars_2m5", a, b, height, (float)front["height"]);
                }

                var sides = boundary["fence"]["sides"];
                foreach (var line in sides["segments"])
                foreach (var (a, b) in WithGaps(Point(line[0]), Point(line[1]), gates))
                {
                    var height = (float)sides["height"];
                    var hedge = sides["hedge"];
                    BoundaryCollider(site, a, b, 0, height, .24f);
                    KitAlong(foliage, "fence_side_catsafe_2m", a, b, 0, height);
                    var center = Vector2.Lerp(a, b, .6f);
                    var point = World(center, 0);
                    var room = center.y >= 19 ? frontyard : garden;
                    PlaceKit(Stock(room, $"hedge_{hedgeIndex++}", "Bahçe çalısı", point, 90, converted: true),
                        "bush_hedge_2m", point, 90,
                        new(Mathf.Min(Vector2.Distance(a, b) / 2, 1), .8f, .8f));
                }
                foreach (var gate in gates)
                {
                    var point = Point(gate["center"]);
                    var width = (float)gate["width"];
                    var height = (float)gate["height"];
                    var frontGate = gate["pillars"] != null;
                    var axis = frontGate ? Vector2.right : Vector2.up;
                    var direction = frontGate ? 0 : 90;
                    if (frontGate)
                        foreach (var sign in new[] { -1, 1 })
                        {
                            var post = point + axis * sign * (width * .5f + .18f);
                            var pillar = BlenderKitV2.Size("gate_pillar_40");
                            PlaceKit(foliage, "gate_pillar_40", World(post, 0), 0,
                                new(1, (float)gate["pillars"]["height"] / pillar.y, 1));
                        }

                    if ((string)gate["id"] == "gate_car")
                    {
                        PlaceKit(foliage, "gate_car_leaf_200", World(point - axis * width * .25f, 0), 0);
                        PlaceKit(foliage, "gate_car_leaf_200", World(point + axis * width * .25f, 0), 180);
                    }
                    else
                        PlaceKit(foliage, frontGate ? "gate_pedestrian_120" : "gate_side_100", World(point, 0), direction);
                    if (frontGate)
                        BoundaryCollider(site, point - axis * width * .5f, point + axis * width * .5f, 0, height, .10f);

                    foreach (var (property, model) in new[] { ("mailbox", "mailbox"), ("houseNumber", "house_number_plate") })
                    {
                        var pos = gate[property]?["pos"];
                        if (pos == null) continue;
                        var position = World(Point(pos), (float)pos[2]);
                        var owner = property == "mailbox" ? Stock(frontyard, "mailbox", "Posta kutusu", position,
                            blocks: false, converted: true) : foliage;
                        PlaceKit(owner, model, position, 0);
                    }
                }
            }

            private void KitAlong(Transform owner, string model, Vector2 a, Vector2 b, float y, float height)
            {
                var size = BlenderKitV2.Size(model);
                var delta = b - a;
                var count = Mathf.Max(1, Mathf.RoundToInt(delta.magnitude / size.x));
                var yaw = -Mathf.Atan2(delta.y, delta.x) * Mathf.Rad2Deg;
                for (var i = 0; i < count; i++)
                    PlaceKit(owner, model, World(a + delta * ((i + .5f) / count), y), yaw,
                        new(delta.magnitude / count / size.x, height / size.y, 1));
            }

            private static void BoundaryCollider(Transform owner, Vector2 a, Vector2 b, float y, float height, float depth)
            {
                var delta = b - a;
                var collider = Group(owner, "Sınır çarpışması");
                collider.SetPositionAndRotation(World((a + b) * .5f, y + height * .5f),
                    Quaternion.Euler(0, -Mathf.Atan2(delta.y, delta.x) * Mathf.Rad2Deg, 0));
                collider.gameObject.AddComponent<BoxCollider>().size = new(delta.magnitude, height, depth);
            }

            private static IEnumerable<(Vector2, Vector2)> WithGaps(Vector2 a, Vector2 b, IEnumerable<JToken> gates)
            {
                var length = Vector2.Distance(a, b);
                var direction = (b - a).normalized;
                var gaps = gates.Where(g => DistanceToSegment(a, b, Point(g["center"])) < .025f)
                    .Select(g => (u: Vector2.Dot(Point(g["center"]) - a, direction), w: (float)g["width"] * .5f))
                    .OrderBy(g => g.u);
                var cursor = 0f;
                foreach (var gap in gaps)
                {
                    if (gap.u - gap.w > cursor)
                        yield return (a + direction * cursor, a + direction * (gap.u - gap.w));
                    cursor = gap.u + gap.w;
                }
                if (cursor < length)
                    yield return (a + direction * cursor, b);
            }

            private void Surface(Transform owner, Material material, Vector3[] points, bool doubleSided = false)
            {
                if (points.Length < 3)
                    return;
                var triangles = new List<int>();
                for (var i = 1; i + 1 < points.Length; i++)
                {
                    if (Vector3.Cross(points[i] - points[0], points[i + 1] - points[0]).sqrMagnitude < .000001f)
                        continue;
                    triangles.AddRange(new[] { 0, i, i + 1 });
                    if (doubleSided)
                        triangles.AddRange(new[] { 0, i + 1, i });
                }
                if (triangles.Count == 0)
                    return;
                var mesh = new Mesh { vertices = points, triangles = triangles.ToArray(), uv = points.Select(p => new Vector2(p.x, p.z)).ToArray() };
                mesh.RecalculateNormals();
                temporaryMeshes.Add(mesh);
                AddMesh(owner, material, mesh, Matrix4x4.identity);
            }

            private void LineBox(Transform owner, Vector2 a, Vector2 b, float centerHeight, float width, float height,
                Material material, bool physical = false)
            {
                var d = b - a;
                Solid(owner, "Şerit", World((a + b) * .5f, centerHeight), new(d.magnitude, height, width), material,
                    physical, -Mathf.Atan2(d.y, d.x) * Mathf.Rad2Deg);
            }

        }
    }
}
