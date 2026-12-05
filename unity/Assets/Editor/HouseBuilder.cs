using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using BizimKedimiz.Editing;
using Newtonsoft.Json.Linq;
using Unity.AI.Navigation;
using UnityEditor;
using UnityEngine;
using UnityEngine.AI;
using UnityEngine.Rendering;
using UnityEngine.UIElements;
using Object = UnityEngine.Object;

namespace BizimKedimiz.Editor
{
    public static class HouseBuilder
    {
        [MenuItem("Bizim Kedimiz/Build House")]
        public static void BuildHouse() => RoomAuthoring.Generate();

        public static JObject ReadPlan(TextAsset source)
        {
            var plan = JObject.Parse(source.text);
            var levels = plan["levels"].Select(x => (int)x["id"]).ToHashSet();
            var rooms = plan["rooms"].ToDictionary(x => (string)x["id"]);
            foreach (var room in rooms.Values)
                if (!levels.Contains((int)room["level"]) || room["polygon"].Count() < 3)
                    throw new InvalidDataException($"Invalid room: {room["id"]}");
            foreach (var opening in plan["doors"].Concat(plan["openings"]))
                if (opening["between"].Any(id => !rooms.ContainsKey((string)id)))
                    throw new InvalidDataException($"Invalid connection: {opening["id"]}");
            return plan;
        }

        internal static JObject LoadPlan()
        {
            var path = Path.Combine(Application.dataPath, "../../docs/house-plan.json");
            var source = new TextAsset(File.ReadAllText(path));
            try { return ReadPlan(source); }
            finally { Object.DestroyImmediate(source); }
        }
    }

    public static partial class RoomAuthoring
    {
        private const string VillaArt = Art + "/Villa";
        private const float CutHeight = CutawayWall.SectionHeight;

        private sealed class Opening
        {
            public JToken data;
            public Vector2 center;
            public bool horizontal, window;
            public string[] adjacentRooms;
            public string roomId;
            public int windowIndex;
            public float width, bottom, top;
            public float Along => horizontal ? center.x : center.y;
            public float Across => horizontal ? center.y : center.x;
        }

        internal static void ConfigureVillaGlass(Material glass)
        {
            var tint = glass.GetColor("_BaseColor");
            tint.a = .3f;
            glass.SetColor("_BaseColor", tint);
            glass.SetFloat("_Surface", 1);
            glass.SetFloat("_SrcBlend", (float)BlendMode.SrcAlpha);
            glass.SetFloat("_DstBlend", (float)BlendMode.OneMinusSrcAlpha);
            glass.SetFloat("_ZWrite", 0);
            glass.SetOverrideTag("RenderType", "Transparent");
            glass.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            glass.SetShaderPassEnabled("ShadowCaster", false);
            glass.renderQueue = (int)RenderQueue.Transparent;
            EditorUtility.SetDirty(glass);
        }

        private sealed partial class VillaBuilder
        {
            private readonly JObject plan = HouseBuilder.LoadPlan();
            private readonly List<HouseRoom> rooms = new();
            private readonly Dictionary<string, Material> materials = new();
            private readonly Dictionary<(Transform, Material), List<CombineInstance>> batches = new();
            private readonly List<Mesh> temporaryMeshes = new();
            private readonly List<Transform> upperWalls = new();
            private readonly List<Transform> interiors = new();
            private readonly List<Opening> openings = new();
            private readonly Transform root = new GameObject("Villa").transform;
            private readonly Mesh cube = Resources.GetBuiltinResource<Mesh>("Cube.fbx");
            private Transform site, roof, foliage;
            private float baseY;

            public void Build(Transform salon)
            {
                if (!AssetDatabase.IsValidFolder(VillaArt))
                    AssetDatabase.CreateFolder(Art, "Villa");

                foreach (var entry in plan["exterior"]["facadeMaterials"])
                {
                    var id = (string)entry["id"];
                    var texture = id.StartsWith("plaster") ? "Plaster" :
                        id.StartsWith("wood") || id == "deck_wood" ? "FloorOak" : null;
                    var finish = Material("Villa_" + id, ((string)entry["color"]).TrimStart('#'),
                        1 - (float)entry["roughness"], texture, .35f, (float)entry["metallic"]);
                    if (id == "glass_tint")
                        ConfigureVillaGlass(finish);
                    materials.Add(id, finish);
                }
                materials.Add("interior_plaster", Material("Villa_InteriorPlaster", "EFE3CF", .12f, "Plaster", .25f));
                site = Group(root, "Bahçe ve sokak");
                roof = Group(root, "Çatı");
                foreach (var level in plan["levels"])
                    BuildLevel(level, salon);
                Object.DestroyImmediate(salon.gameObject);
                foreach (var stair in plan["stairs"])
                    BuildStair(stair);
                BuildExterior();
                FlushMeshes();
                ExportStock();
                SetupLighting();
                SetupNavigation();
            }

            private void BuildLevel(JToken level, Transform salon)
            {
                var id = (int)level["id"];
                baseY = (float)level["elevation"];
                var height = (float)level["height"];
                var footprint = Polygon(level["footprint"]);
                var levelRoot = Group(root, "Kat " + id);
                levelRoot.position = Vector3.up * baseY;
                var high = Group(levelRoot, "Tam boy duvarlar");
                var low = Group(levelRoot, "Kesit duvarları");
                upperWalls.Add(high);
                interiors.Add(Group(levelRoot, "Oda eşyaları"));
                var levelRooms = plan["rooms"].Where(r => (int)r["level"] == id).ToArray();
                openings.Clear();
                foreach (var door in plan["doors"].Concat(plan["openings"]).Where(d => (int)d["level"] == id &&
                    (string)d["kind"] != "gate"))
                    openings.Add(new Opening { data = door, center = Point(door["center"]),
                        adjacentRooms = door["between"].Values<string>().ToArray(), horizontal = (string)door["wallAxis"] == "H", width = (float)door["width"], top = 2.1f });
                foreach (var row in levelRooms)
                {
                    var index = 0;
                    foreach (var win in row["windows"] ?? new JArray())
                    {
                        var sill = (float)win["sill"];
                        var wall = Polygon(win["wall"]);
                        openings.Add(new Opening { data = win, center = Point(win["center"]),
                            horizontal = Mathf.Approximately(wall[0].y, wall[1].y), width = (float)win["width"],
                            roomId = (string)row["id"], adjacentRooms = new[] { (string)row["id"] },
                            windowIndex = index++, bottom = sill, top = sill + (float)win["height"], window = true });
                    }
                }

                var voids = plan["stairs"].Where(s => (int)s["voidAt"]["level"] == id)
                    .Select(s => Polygon(s["voidAt"]["polygon"])).ToArray();
                foreach (var slab in Deck(levelRoot, footprint, voids, baseY - .055f, .19f, Get("plaster_trim"), true))
                {
                    var size = slab.size;
                    slab.size = new Vector3(size.x, size.y + .055f, size.z);
                    slab.center += Vector3.up * .0275f;
                }
                foreach (var data in levelRooms)
                {
                    var polygon = Polygon(data["polygon"]);
                    var outdoor = (bool?)data["outdoor"] == true;
                    var room = Group(interiors[id], (string)data["id"]).gameObject.AddComponent<HouseRoom>();
                    room.id = (string)data["id"];
                    room.title = room.id == "partnerA" ? "Partner A Odası" : room.id == "partnerB" ? "Partner B Odası" : (string)data["name"];
                    room.level = id;
                    room.outdoor = outdoor;
                    room.polygon = polygon;
                    var bounds = BoundsOf(polygon);
                    room.transform.position = World(bounds.center, baseY);
                    room.planBounds = bounds;
                    rooms.Add(room);

                    var floorRoot = Group(outdoor && id == 0 ? site : levelRoot, room.id + " döşeme");
                    var floor = (string)data["floor"];
                    var material = floor switch
                    {
                        "oak" => Existing("FloorOak"),
                        "tile" when data["tags"].Values<string>().Contains("bath") => Material("Villa_bath_floor", "CBD7D3", .44f, "Plaster", .22f),
                        "tile" => Existing("KitchenStone"),
                        "carpet" => Get("carpet_" + room.id, room.id == "cinema" ? "59494F" : "B5A281"),
                        "deck" => Get("deck_wood"),
                        "grass" => Get("grass", "84976D"),
                        _ => Get("stone_light")
                    };
                    room.surfaces = Deck(floorRoot, polygon, voids, baseY, outdoor && id == 1 ? .23f : .045f, material, true).ToArray();
                    if (!outdoor)
                    {
                        var wall = room.id == "cinema" ? Get("cinema", "514449") : Get("interior_plaster");
                        var t = (float)plan["wallThickness"]["interior"] * .5f;
                        var placementRoom = PlacementRoom.From(room);
                        var wet = data["tags"].Values<string>().Contains("bath");
                        for (var edge = 0; edge < polygon.Length; edge++)
                        {
                            Placement.Wall(placementRoom, edge, out var side);
                            BuildWall(low, high, side.a, side.PointAt(side.length), -side.normal, t, height, wall,
                                room, exterior: false, wet: wet,
                                include: p => DistanceToEdge(footprint, p) > (float)plan["wallThickness"]["exterior"] + .012f);
                        }
                        Furnish(room, data, salon);
                    }
                }

                foreach (var (a, b) in Edges(footprint))
                {
                    var normal = Left((b - a).normalized);
                    var middle = (a + b) * .5f;
                    if (!HouseRoom.InPolygon(footprint, middle + normal * .01f))
                        normal = -normal;
                    var horizontal = Mathf.Abs(a.y - b.y) < .001f;
                    var facade = plan["exterior"]["facades"].FirstOrDefault(f => (int)f["level"] == id &&
                        (bool?)f["parapet"] != true && DistanceToSegment(Polygon(f["line"])[0],
                        Polygon(f["line"])[1], middle) < .01f);
                    var zones = (facade?["zones"] ?? new JArray()).Where(z => (bool?)z["detail"] != true).ToArray();
                    float Along(Vector2 p) => horizontal ? p.x : p.y;
                    var thickness = (float)plan["wallThickness"]["exterior"];
                    var cross = horizontal ? a.y : a.x;
                    Vector2 At(float u) => horizontal ? new Vector2(u, cross) : new Vector2(cross, u);
                    var indoor = rooms.Where(r => r.level == id && !r.outdoor).ToArray();
                    var boundaries = indoor.SelectMany(r => Edges(r.polygon))
                        .Where(edge => Mathf.Abs((horizontal ? edge.Item1.y : edge.Item1.x) - (cross + (horizontal ? normal.y : normal.x) * thickness)) < .015f &&
                            Mathf.Abs((horizontal ? edge.Item2.y : edge.Item2.x) - (horizontal ? edge.Item1.y : edge.Item1.x)) < .001f)
                        .SelectMany(edge => new[] { Along(edge.Item1), Along(edge.Item2) });
                    var runs = Cuts(Mathf.Min(Along(a), Along(b)), Mathf.Max(Along(a), Along(b)), boundaries);
                    for (var i = 1; i < runs.Length; i++)
                    {
                        var adjacent = At((runs[i - 1] + runs[i]) * .5f) + normal * (thickness + .014f);
                        var backing = indoor.FirstOrDefault(r => HouseRoom.InPolygon(r.polygon, adjacent));
                        BuildWall(low, high, At(runs[i - 1]), At(runs[i]), normal, thickness, height,
                            Get("plaster_cream"), backing, exterior: true, wet: false,
                            cuts: zones.SelectMany(z => new[] { Along(Point(z["from"])), Along(Point(z["to"])) }),
                            elevations: zones.SelectMany(z => new[] { (float)z["zMin"], (float)z["zMax"] }),
                            zone: (u, h) =>
                            {
                                var zone = zones.FirstOrDefault(z => h >= (float)z["zMin"] && h <= (float)z["zMax"] &&
                                    u >= Mathf.Min(Along(Point(z["from"])), Along(Point(z["to"]))) &&
                                    u <= Mathf.Max(Along(Point(z["from"])), Along(Point(z["to"]))));
                                return zone == null ? Get("plaster_cream") : Get((string)zone["material"]);
                            });
                    }
                }

                foreach (var opening in openings)
                {
                    if ((string)opening.data["swing"] == "steps")
                        continue;
                    var related = rooms.Where(r => !r.outdoor && opening.adjacentRooms.Contains(r.id)).ToArray();
                    var inside = related[0];
                    var wall = WallAtOpening(inside, opening);
                    var exterior = related.Length == 1;
                    var part = WallPart(high, wall.a, wall.PointAt(wall.length), wall.normal, inside, exterior,
                        related.Length == 2 ? related[1] : null);
                    part.name = opening.window ? $"{inside.id} / pencere {opening.windowIndex + 1}" : (string)opening.data["id"];
                    BuildKitOpening(low, part.upper, opening, wall, exterior);
                }
            }

            private void BuildWall(Transform low, Transform high, Vector2 a, Vector2 b, Vector2 normal, float thickness,
                float height, Material material, HouseRoom room, bool exterior, bool wet, Func<Vector2, bool> include = null,
                IEnumerable<float> cuts = null, IEnumerable<float> elevations = null, Func<float, float, Material> zone = null)
            {
                var horizontal = Mathf.Abs(a.y - b.y) < .001f;
                var cross = horizontal ? a.y : a.x;
                var start = Mathf.Min(horizontal ? a.x : a.y, horizontal ? b.x : b.y);
                var end = Mathf.Max(horizontal ? a.x : a.y, horizontal ? b.x : b.y);
                var holes = openings.Where(o => o.horizontal == horizontal &&
                    Mathf.Abs(o.Across - cross) < thickness + .015f &&
                    (exterior || !o.window && o.adjacentRooms.Contains(room.id)) &&
                    o.Along + o.width * .5f > start && o.Along - o.width * .5f < end).ToArray();
                var along = Cuts(start, end, holes.SelectMany(o => new[] { o.Along - o.width * .5f, o.Along + o.width * .5f })
                    .Concat(cuts ?? Array.Empty<float>()));
                var faceOffset = exterior ? normal * thickness : Vector2.zero;
                var part = WallPart(high, a + faceOffset, b + faceOffset, exterior ? normal : -normal, room, exterior);
                var vertical = Cuts(0, height, holes.SelectMany(o => new[] { o.bottom, o.top })
                    .Concat(elevations ?? Array.Empty<float>()).Append(CutHeight).Append(.09f).Append(wet ? 1.24f : 0));
                for (var i = 1; i < along.Length; i++)
                for (var j = 1; j < vertical.Length; j++)
                {
                    var u = (along[i] + along[i - 1]) * .5f;
                    var h = (vertical[j] + vertical[j - 1]) * .5f;
                    var p = horizontal ? new Vector2(u, cross) : new Vector2(cross, u);
                    if (include?.Invoke(p) == false || holes.Any(o => Mathf.Abs(o.Along - u) < o.width * .5f && h > o.bottom && h < o.top))
                        continue;
                    var span = along[i] - along[i - 1];
                    var rise = vertical[j] - vertical[j - 1];
                    var size = horizontal ? new Vector3(span, rise, thickness) : new Vector3(thickness, rise, span);
                    var owner = h < CutHeight ? low : part.upper;
                    var finish = zone?.Invoke(u, h) ?? (h < .09f ? Get("interior_trim", "D9C7A8") :
                        wet && h < 1.24f ? Get("bath_tile", "D7E2DF") : material);
                    var collider = Solid(owner, "Duvar", World(p + normal * (thickness * .5f), baseY + h), size,
                        finish, true);
                    if (Mathf.Abs(vertical[j] - CutHeight) < .001f)
                    {
                        var cap = thickness > .18f ? "wall_cap_1m_t25" : "wall_cap_1m_t15";
                        var model = BlenderKitV2.Size(cap);
                        PlaceKit(part.cap, cap, World(p + normal * (thickness * .5f), baseY + CutHeight),
                            horizontal ? 0 : 90, new(span / model.x, 1, (thickness + .006f) / model.z));
                    }
                    if (vertical[j - 1] == 0 && !exterior && !wet)
                        PlaceKit(low, "skirting_1m", World(p, baseY), YawToward(normal), new(span, 1, 1));
                    if (exterior)
                        Solid(owner, "İç sıva", World(p + normal * (thickness + .004f), baseY + h),
                            horizontal ? new Vector3(span, rise, .008f) : new Vector3(.008f, rise, span),
                            h < .09f ? Get("interior_trim", "D9C7A8") : Get("plaster_cream"));
                    // Keep the obstructing wall source below the upper floor's walkable voxel.
                    if (Mathf.Abs(vertical[j] - height) < .001f && rise > .13f)
                    {
                        collider.size -= Vector3.up * .13f;
                        collider.center -= Vector3.up * .065f;
                    }
                }
            }

            private static WallFrame WallAtOpening(HouseRoom room, Opening opening)
            {
                var layout = PlacementRoom.From(room);
                var nearest = float.MaxValue;
                var wall = default(WallFrame);
                for (var edge = 0; edge < room.polygon.Length; edge++)
                {
                    if (!Placement.Wall(layout, edge, out var side) || opening.horizontal != (Mathf.Abs(side.dir.x) > .9f))
                        continue;
                    var point = side.PointAt(Mathf.Clamp(side.Along(opening.center), 0, side.length));
                    var distance = (point - opening.center).sqrMagnitude;
                    if (distance >= nearest) continue;
                    wall = side;
                    nearest = distance;
                }
                return wall;
            }

            private CutawayWall WallPart(Transform parent, Vector2 start, Vector2 end, Vector2 inward,
                HouseRoom room, bool exterior, HouseRoom oppositeRoom = null)
            {
                var part = Group(parent, "Duvar bölümü").gameObject.AddComponent<CutawayWall>();
                part.start = start;
                part.end = end;
                part.inward = World(inward, 0);
                part.room = room;
                part.oppositeRoom = oppositeRoom;
                part.exteriorFace = exterior;
                part.upper = Group(part.transform, "Üst");
                part.cap = Group(part.transform, "Kesit pervazı");
                return part;
            }

            private void BuildStair(JToken stair)
            {
                var level = plan["levels"].Single(l => (int)l["id"] == (int)stair["from"]);
                var y = (float)level["elevation"];
                var flightParent = Group(interiors[(int)stair["from"]].parent, (string)stair["id"]);
                var rise = (float)stair["riserHeight"];
                var tread = (float)stair["treadDepth"];
                var material = Existing("FloorOak");
                foreach (var flight in stair["flights"])
                {
                    var bounds = BoundsOf(Polygon(flight["polygon"]));
                    var north = (string)flight["run"] == "north";
                    var startZ = north ? bounds.yMin : bounds.yMax;
                    var sign = north ? 1 : -1;
                    var treadSize = BlenderKitV2.Size("stair_tread_100");
                    for (var i = 0; i < (int)flight["treads"]; i++)
                    {
                        var center = new Vector3(bounds.center.x, y + rise * (i + .5f), startZ + sign * tread * (i + .5f));
                        var body = Group(flightParent, "Basamak");
                        body.position = center;
                        body.gameObject.AddComponent<BoxCollider>().size = new(bounds.width, rise, tread);
                        body.gameObject.AddComponent<NavMeshModifier>().ignoreFromBuild = true;
                        PlaceKit(flightParent, "stair_tread_100", center - new Vector3(0, rise * .5f, sign * tread * .5f),
                            north ? 180 : 0, new(bounds.width / treadSize.x, rise / treadSize.y, tread / treadSize.z));
                    }
                    var railX = north ? bounds.xMax - .06f : bounds.xMin + .06f;
                    for (var i = 0; i < (int)flight["treads"]; i++)
                        PlaceKit(flightParent, "stair_handrail_1m",
                            new(railX, y + rise * (i + 1), startZ + sign * tread * (i + .5f)),
                            north ? -90 : 90, new(tread, 1, 1));
                    var finish = y + rise * (int)flight["risers"];
                    var nav = Group(flightParent, "Merdiven yürüyüş yüzeyi");
                    var length = bounds.height + .27f;
                    nav.position = new(bounds.center.x, (y + finish) * .5f - .045f, bounds.center.y + sign * .035f);
                    var pitch = -sign * Mathf.Atan2(finish - y, length) * Mathf.Rad2Deg;
                    nav.rotation = Quaternion.Euler(pitch, 0, 0);
                    nav.gameObject.AddComponent<BoxCollider>().size =
                        new(bounds.width, .07f, Mathf.Sqrt(length * length + (finish - y) * (finish - y)));
                    y = finish;
                }
                Deck(flightParent, Polygon(stair["landing"]), Array.Empty<Vector2[]>(),
                    (float)level["elevation"] + rise * (int)stair["flights"][0]["risers"], .15f, material, true);
            }

            private IEnumerable<BoxCollider> Deck(Transform owner, Vector2[] polygon, Vector2[][] holes, float top,
                float thickness, Material material, bool physical)
            {
                var xs = polygon.Concat(holes.SelectMany(h => h)).Select(p => p.x).Distinct().OrderBy(x => x).ToArray();
                var zs = polygon.Concat(holes.SelectMany(h => h)).Select(p => p.y).Distinct().OrderBy(z => z).ToArray();
                var result = new List<BoxCollider>();
                for (var i = 1; i < xs.Length; i++)
                for (var j = 1; j < zs.Length; j++)
                {
                    var center = new Vector2((xs[i] + xs[i - 1]) * .5f, (zs[j] + zs[j - 1]) * .5f);
                    if (HouseRoom.InPolygon(polygon, center) && !holes.Any(h => HouseRoom.InPolygon(h, center)))
                        result.Add(Solid(owner, "Döşeme", World(center, top - thickness * .5f),
                            new(xs[i] - xs[i - 1], thickness, zs[j] - zs[j - 1]), material, physical));
                }
                return result;
            }

            private BoxCollider Solid(Transform owner, string label, Vector3 center, Vector3 size, Material material,
                bool physical = false, float yaw = 0)
            {
                var rotation = Quaternion.Euler(0, yaw, 0);
                AddMesh(owner, material, cube, Matrix4x4.TRS(center, rotation, size));
                if (!physical)
                    return null;
                var shape = Group(owner, label);
                shape.SetPositionAndRotation(center, rotation);
                var col = shape.gameObject.AddComponent<BoxCollider>();
                col.size = size;
                if (label == "Duvar" || label == "Cam")
                {
                    var modifier = shape.gameObject.AddComponent<NavMeshModifier>();
                    modifier.overrideArea = true;
                    modifier.area = 1;
                }
                if (label == "Basamak")
                    shape.gameObject.AddComponent<NavMeshModifier>().ignoreFromBuild = true;
                return col;
            }

            private void AddMesh(Transform owner, Material material, Mesh mesh, Matrix4x4 matrix, int subMesh = 0)
            {
                if (!batches.TryGetValue((owner, material), out var pieces))
                    batches.Add((owner, material), pieces = new List<CombineInstance>());
                pieces.Add(new CombineInstance { mesh = mesh, subMeshIndex = subMesh, transform = owner.worldToLocalMatrix * matrix });
            }

            /// <summary>Places a Blender-kit GLB. The node called Leaf turns by leafAngle around its hinge pivot.</summary>
            private Bounds PlaceKit(Transform owner, string model, Vector3 position, float yaw, Vector3? scale = null,
                float leafAngle = 0, string excludeNode = null, float slide = 0)
            {
                var source = BlenderKitV2.Find(model);
                if (owner.parent == stockRoot)
                {
                    var instance = UnityEngine.Object.Instantiate(source, owner);
                    instance.transform.SetPositionAndRotation(position, Quaternion.Euler(0, yaw, 0));
                    instance.transform.localScale = scale ?? Vector3.one;
                    if (excludeNode != null)
                        foreach (var node in instance.GetComponentsInChildren<Transform>())
                            if (node.name == excludeNode)
                                node.gameObject.SetActive(false);
                    return default;
                }

                var placement = Matrix4x4.TRS(position, Quaternion.Euler(0, yaw, 0), scale ?? Vector3.one);
                var rootInverse = source.transform.worldToLocalMatrix;
                var bounds = new Bounds(position, Vector3.zero);
                var geometry = source.transform.Find("LOD1") ?? source.transform.Find("LOD0");
                foreach (var filter in geometry.GetComponentsInChildren<MeshFilter>())
                {
                    var local = rootInverse * filter.transform.localToWorldMatrix;
                    if (leafAngle != 0 || slide != 0)
                        for (var node = filter.transform; node != source.transform; node = node.parent)
                        {
                            var hinge = leafAngle != 0 && node.name == "Leaf";
                            var sliding = slide != 0 && node.name == "SashSlide";
                            if (!hinge && !sliding) continue;
                            var modified = Matrix4x4.TRS(node.localPosition + Vector3.right * (sliding ? slide : 0),
                                node.localRotation * Quaternion.Euler(0, hinge ? leafAngle : 0, 0), node.localScale);
                            local = rootInverse * node.parent.localToWorldMatrix * modified *
                                node.worldToLocalMatrix * filter.transform.localToWorldMatrix;
                            break;
                        }
                    var renderer = filter.GetComponent<MeshRenderer>();
                    var sharedMaterials = renderer.sharedMaterials;
                    for (var sub = 0; sub < filter.sharedMesh.subMeshCount; sub++)
                        AddMesh(owner, sharedMaterials[Mathf.Min(sub, sharedMaterials.Length - 1)],
                            filter.sharedMesh, placement * local, sub);
                    var box = filter.sharedMesh.bounds;
                    for (var x = -1; x <= 1; x += 2)
                    for (var y = -1; y <= 1; y += 2)
                    for (var z = -1; z <= 1; z += 2)
                    {
                        var corner = box.center + Vector3.Scale(box.extents, new Vector3(x, y, z));
                        bounds.Encapsulate(placement.MultiplyPoint3x4(local.MultiplyPoint3x4(corner)));
                    }
                }
                return bounds;
            }

            private static float YawToward(Vector2 direction) => Mathf.Atan2(direction.x, direction.y) * Mathf.Rad2Deg;

            private static string NearestKit(string prefix, float width, float[] sizes, string suffix = "")
            {
                var best = sizes.OrderBy(size => Mathf.Abs(size - width)).First();
                return prefix + Mathf.RoundToInt(best * 100).ToString("000") + suffix;
            }

            private void BuildKitOpening(Transform low, Transform high, Opening opening, WallFrame wall, bool exterior)
            {
                var thickness = (float)plan["wallThickness"][exterior ? "exterior" : "interior"];
                var inward = wall.normal;
                var plane = World(opening.center, baseY);
                var yaw = YawToward(-inward);
                var height = opening.top - opening.bottom;
                if (opening.window)
                {
                    var name = BlenderKitV2.NearestWindow(opening.width, height);
                    var size = BlenderKitV2.Size(name);
                    var scale = new Vector3((opening.width + .12f) / size.x, (height + .102f) / size.y, 1f);
                    var position = plane - World(inward * (thickness * .5f), .04f * scale.y) + Vector3.up * opening.bottom;
                    PlaceKit(high, name, position, yaw, scale);
                    if (opening.width >= .8f && height >= 1 && opening.roomId != "cinema")
                    {
                        var widths = new[] { 1.2f, 1.8f, 3f };
                        var drape = widths.OrderBy(w => Mathf.Abs(w - opening.width)).First();
                        var key = $"curtain_w{Mathf.RoundToInt(drape * 100):000}";
                        var curtainSize = BlenderKitV2.Size(key);
                        var curtainHeight = Mathf.Min(2.72f, opening.top + .14f);
                        var inner = plane + World(inward * Placement.WallInset, 0);
                        var room = rooms.Single(r => r.id == opening.roomId);
                        var curtains = Stock(room, $"curtain_{opening.windowIndex}", "Perde ve tül", inner, yaw,
                            false, wall: true, window: true, converted: true);
                        PlaceKit(curtains, key, inner, yaw, new((opening.width + .30f) / curtainSize.x,
                            curtainHeight / curtainSize.y, 1));
                    }
                    return;
                }

                // The threshold stays at floor level when the rest of the opening is cut away.
                Solid(low, "Eşik", plane + Vector3.up * .008f, new(opening.width, .018f, thickness + .035f),
                    Get("stone_light"), false, yaw);

                var swing = (string)opening.data["swing"];
                var kind = (string)opening.data["kind"];
                if (swing == "sliding")
                {
                    var model = NearestKit("slider_w", opening.width, new[] { 1.5f, 1.8f, 3f });
                    var size = BlenderKitV2.Size(model);
                    PlaceKit(high, model, plane, yaw, new((opening.width + .04f) / size.x, 2.2f / size.y, 1), slide: size.x * .44f);
                    return;
                }
                if (kind == "opening")
                {
                    var trim = NearestKit("opening_trim_w", opening.width, new[] { 1.2f, 1.8f, 2f, 3f });
                    var size = BlenderKitV2.Size(trim);
                    PlaceKit(high, trim, plane, yaw, new((opening.width + .10f) / size.x, 2.187f / size.y, 1));
                    return;
                }

                var modelName = kind == "glassDoor" ? (opening.width < .95f ? "glass_door_090" : "glass_door_100") :
                    (string)opening.data["id"] == "d_entry" ? "door_entry_100" :
                    opening.width < .85f ? "door_int_080" : "door_int_090";
                var dimensions = BlenderKitV2.Size(modelName);
                var target = swing.StartsWith("into-") ? swing.Substring(5) : null;
                var inside = opening.adjacentRooms.Contains(target) ? rooms.FirstOrDefault(r => r.id == target) : null;
                // The imported hinge is on the model's right (+X); a positive yaw swings toward local +Z.
                var facing = inside != null && !inside.outdoor ? WallAtOpening(inside, opening).normal : -inward;
                var leafAngle = Vector2.Dot(-inward, facing) > 0 ? 76f : -76f;
                var trimAllowance = kind == "glassDoor" || (string)opening.data["id"] == "d_entry" ? .10f : .174f;
                PlaceKit(high, modelName, plane, yaw, new((opening.width + trimAllowance) / dimensions.x, 1, 1), leafAngle);
            }

            private void FlushMeshes()
            {
                var index = 0;
                foreach (var ((owner, material), parts) in batches)
                {
                    var mesh = new Mesh { name = $"Geometry_{index:D3}", indexFormat = IndexFormat.UInt32 };
                    var movable = owner.parent == stockRoot;
                    var packed = !movable && parts.All(part =>
                        part.mesh.HasVertexAttribute(VertexAttribute.TexCoord1));
                    var instances = parts.ToArray();
                    if (packed)
                    {
                        // The kit already provides non-overlapping UV1 per model.
                        var columns = Mathf.CeilToInt(Mathf.Sqrt(instances.Length));
                        var cell = 1f / columns;
                        for (var i = 0; i < instances.Length; i++)
                            instances[i].lightmapScaleOffset = new Vector4(cell * .96f, cell * .96f,
                                (i % columns + .02f) * cell, (i / columns + .02f) * cell);
                    }
                    mesh.CombineMeshes(instances, true, true, packed);
                    if (!movable && !packed) Unwrapping.GenerateSecondaryUVSet(mesh);
                    UseCompactIndices(mesh);
                    var target = Group(owner, material.name).gameObject;
                    target.AddComponent<MeshFilter>().sharedMesh = Store(mesh, $"{VillaArt}/Geometry_{index++:D3}.asset");
                    var renderer = target.AddComponent<MeshRenderer>();
                    renderer.sharedMaterial = material;
                    if (owner == site || owner.IsChildOf(site) || owner == foliage || owner == roof)
                    {
                        var serialized = new SerializedObject(renderer);
                        serialized.FindProperty("m_ScaleInLightmap").floatValue = owner == roof ? .5f : .25f;
                        serialized.ApplyModifiedPropertiesWithoutUndo();
                    }
                    // The roof is hidden inside; let sky and sun reach the rooms during the bake.
                    if (owner == roof || owner.name == "Kesit duvarları" || owner.name.EndsWith(" döşeme", StringComparison.Ordinal))
                        renderer.shadowCastingMode = ShadowCastingMode.Off;
                    if (owner.name != "Kesit pervazı" && !movable)
                        // Period changes replace atlas indices and UV offsets at runtime.
                        GameObjectUtility.SetStaticEditorFlags(target, StaticEditorFlags.ContributeGI);
                    else
                        renderer.shadowCastingMode = ShadowCastingMode.Off;
                }
                foreach (var mesh in temporaryMeshes)
                    Object.DestroyImmediate(mesh);
                foreach (var path in AssetDatabase.FindAssets("Geometry_", new[] { VillaArt }).Select(AssetDatabase.GUIDToAssetPath))
                    if (int.TryParse(Path.GetFileNameWithoutExtension(path).Substring("Geometry_".Length), out var old) && old >= index)
                        AssetDatabase.DeleteAsset(path);
            }

            private static void UseCompactIndices(Mesh mesh)
            {
                // These meshes have one triangle submesh. Keep its vertices and baked UVs intact.
                if (mesh.vertexCount >= ushort.MaxValue) return;
                var indices = mesh.GetTriangles(0);
                mesh.indexFormat = IndexFormat.UInt16;
                mesh.SetTriangles(indices, 0);
            }

            private Material Get(string id, string color = null)
            {
                if (!materials.TryGetValue(id, out var material))
                    materials.Add(id, material = Material("Villa_" + id, color ?? "D9C7A8", .15f));
                return material;
            }

            private static Material Existing(string id) => AssetDatabase.LoadAssetAtPath<Material>($"{Art}/M_{id}.mat");
            private static Transform Group(Transform owner, string name)
            {
                var group = new GameObject(name).transform;
                group.SetParent(owner, false);
                return group;
            }

            private static Vector2 Point(JToken point) => new((float)point[0], (float)point[1]);
            private static Vector2[] Polygon(JToken points) => points.Select(p => Point(p)).ToArray();
            private static Vector3 World(Vector2 p, float height) => new(p.x, height, p.y);
            private static Vector2 Left(Vector2 direction) => new(-direction.y, direction.x);
            private static float[] Cuts(float start, float end, IEnumerable<float> cuts) =>
                cuts.Where(x => x > start + .001f && x < end - .001f).Append(start).Append(end).Distinct().OrderBy(x => x).ToArray();
            private static Rect BoundsOf(Vector2[] points) => Rect.MinMaxRect(points.Min(p => p.x), points.Min(p => p.y),
                points.Max(p => p.x), points.Max(p => p.y));
            private static IEnumerable<(Vector2, Vector2)> Edges(Vector2[] polygon) =>
                polygon.Select((point, i) => (point, polygon[(i + 1) % polygon.Length]));
            private static float DistanceToSegment(Vector2 a, Vector2 b, Vector2 point)
            {
                var line = b - a;
                return Vector2.Distance(a + line * Mathf.Clamp01(Vector2.Dot(point - a, line) / line.sqrMagnitude), point);
            }
            private static float DistanceToEdge(Vector2[] polygon, Vector2 point) =>
                Edges(polygon).Min(edge => DistanceToSegment(edge.Item1, edge.Item2, point));
        }
    }
}
