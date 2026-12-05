using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using BizimKedimiz.Editing;
using Unity.AI.Navigation;
using UnityEditor;
using UnityEngine;
using UnityEngine.AI;
using UnityEngine.Rendering;
using UnityEngine.UIElements;

namespace BizimKedimiz.Editor
{
    public static partial class RoomAuthoring
    {
        private sealed partial class VillaBuilder
        {
            private void Furnish(HouseRoom room, JToken data, Transform salon)
            {
                architecture = room.transform;
                var tags = data["tags"].Select(t => (string)t).ToHashSet();
                var width = room.planBounds.width;
                var depth = room.planBounds.height;
                Vector3 At(float x, float z, float y = 0) => new(x * width, y, z * depth);
                void Piece(string id, string name, float x, float z, float y, Vector3 size, string material,
                    bool physical = false, bool fixedFixture = false, AnchorKind anchor = AnchorKind.None)
                {
                    var center = room.transform.TransformPoint(At(x, z, y));
                    var owner = fixedFixture ? room.transform : Stock(room, id, name, center, 0, physical, anchor);
                    Solid(owner, name, center, size, Get(material), physical && fixedFixture);
                }

                void Kit(string model, string label, float x, float z, float yaw, float fit = 1, bool obstacle = true,
                    float lift = 0, AnchorKind anchor = AnchorKind.None, string id = null, bool wall = false, bool converted = false)
                {
                    var origin = room.transform.TransformPoint(At(x, z, lift));
                    var owner = Stock(room, id ?? model, label, origin, yaw, obstacle, anchor,
                        wall: wall, converted: converted);
                    PlaceKit(owner, model, origin, yaw, Vector3.one * fit);
                }

                var bounds = room.planBounds;
                var wallRoom = PlacementRoom.From(room);
                void AlongWall(string model, string label, int edge, float along, float lift = 0,
                    bool obstacle = true, bool mounted = false, bool converted = false, Vector3? scale = null,
                    string id = null, string excludeNode = null, bool window = false)
                {
                    Placement.Wall(wallRoom, edge, out var side);
                    var point = side.PointAt(along) + side.normal * Placement.WallInset;
                    var origin = World(point, room.transform.position.y + lift);
                    var owner = Stock(room, id ?? model, label, origin, side.RotY, obstacle,
                        wall: mounted, window: window, converted: converted);
                    PlaceKit(owner, model, origin, side.RotY, scale, excludeNode: excludeNode);
                }

                if (tags.Contains("living"))
                {
                    var index = 0;
                    var supports = new Dictionary<string, Transform>();
                    var supportedBy = new Dictionary<string, string>
                    {
                        ["Çay tepsisi"] = "Yuvarlak sehpa",
                        ["Kitaplar"] = "Yuvarlak sehpa",
                        ["Masa lambası"] = "Yan sehpa",
                        ["Kanepe yastıkları"] = "Terracotta kanepe"
                    };
                    foreach (Transform original in salon.Find("Furniture"))
                    {
                        if (original.name == "Misket'in yatağı")
                            continue;
                        var local = original.localPosition;
                        var key = original.name == "Terracotta kanepe" ? "sofa" : $"salon_{index++:00}";
                        var anchor = original.name == "Tırmalama direği" ? AnchorKind.Tree : AnchorKind.None;
                        var obstacle = original.name is "Terracotta kanepe" or "Yuvarlak sehpa" or "Kitaplık" or "Sage berjer" ||
                            anchor != AnchorKind.None;
                        var position = room.transform.TransformPoint(At(local.x / 6, -local.z / 7.3f, local.y));
                        // Leave a clear strip in front of the sofa for a stock-layout move.
                        position.z += original.name switch
                        {
                            "Yuvarlak sehpa" or "Çay tepsisi" or "Kitaplar" => -.38f,
                            "Pirinç lambader" => -.33f,
                            _ => 0f
                        };
                        var mounted = original.name is "Duvar tablosu" or "Küçük duvar tablosu" or "Duvar rafı";
                        if (mounted)
                            position.z = bounds.yMax - Placement.WallInset;
                        else if (original.name is "Terracotta kanepe" or "Kitaplık" or "Yan sehpa" or "Masa lambası")
                            position.z += .24f;
                        // The previous salon had a raised floor. Match the villa's floor and rug surfaces.
                        position.y -= original.name switch
                        {
                            "Yuvarlak sehpa" or "Çay tepsisi" or "Kitaplar" => .0205f,
                            "Peluş ayı" => .045f,
                            "Yer minderi" or "Yün yumağı" or "Küçük yün yumağı" or "Küçük yün yumağı 2" => .038f,
                            _ => 0
                        };
                        var yaw = original.localEulerAngles.y + 180;
                        if (!supportedBy.TryGetValue(original.name, out var support) || !supports.TryGetValue(support, out var owner))
                        {
                            owner = Stock(room, key, original.name, position, yaw, obstacle, anchor, wall: mounted);
                            supports[original.name] = owner;
                        }
                        var item = Object.Instantiate(original.gameObject, owner);
                        item.transform.SetPositionAndRotation(position, Quaternion.Euler(0, yaw, 0));
                        foreach (var node in item.GetComponentsInChildren<Transform>(true))
                        {
                            GameObjectUtility.SetStaticEditorFlags(node.gameObject, 0);
                            foreach (var component in node.GetComponents<Collider>())
                                Object.DestroyImmediate(component);
                            foreach (var component in node.GetComponents<NavMeshModifier>())
                                Object.DestroyImmediate(component);
                        }
                    }
                    Kit("rug", "Kilim", 0, .08f, 0, obstacle: false);
                    Kit("tv", "TV konsolu", -.25f, -.39f, 0, id: "tv_console");
                }
                if (tags.Contains("bedroom"))
                {
                    Kit("bed", "Yatak", -.14f, -.5f + 1.10f / depth, 0);
                    Kit("nightstand", "Komodin", .26f, -.5f + .27f / depth, 0);
                    Kit("rug", "Dokuma kilim", -.06f, -.025f, 0, .8f, false, .012f);
                }
                // Rectangular room edges follow the plan in south, east, north, west order.
                if (tags.Contains("kitchen"))
                {
                    AlongWall("kb_sink_90", "Evyeli tezgâh", 1, 1.02f, converted: true);
                    AlongWall("kb_hob_60", "Ocak", 1, 1.78f, converted: true);
                    AlongWall("kb_drawer_60", "Çekmeceli tezgâh", 1, 2.39f, converted: true);
                    AlongWall("ku_upper_90", "Asma dolap", 1, 1.02f, obstacle: false, mounted: true, converted: true);
                    AlongWall("kitchen_hood_60", "Davlumbaz", 1, 1.78f, 1.58f,
                        obstacle: false, mounted: true, converted: true);
                    AlongWall("fridge_70", "Buzdolabı", 1, 3.26f, id: "fridge");
                    Kit("dining_set_4", "Yemek masası", -.34f / width, -.07f / depth, 0, .76f);
                    Kit("kitchen_island_180", "Hazırlık adası", -.24f, -.30f, 90, .68f, converted: true);
                }
                if (tags.Contains("bath"))
                {
                    var compact = room.id == "ensuite";
                    var vanity = compact ? .48f : 1.52f;
                    AlongWall("vanity_80", "Lavabo", 2, vanity, converted: true, excludeNode: "Mirror");
                    AlongWall("mirror", "Lavabo aynası", 2, vanity, 1.12f, obstacle: false, mounted: true,
                        id: "vanity_mirror");
                    if (compact)
                    {
                        AlongWall("toilet_cistern", "Klozet", 1, .58f, converted: true);
                        AlongWall("shower_cabin_90", "Duşakabin", 2, 1.44f, converted: true);
                        AlongWall("towel_cabinet", "Havlu dolabı", 0, .37f, converted: true);
                        AlongWall("towel_shelf", "Havlu rafı", 0, .37f, 1.86f, obstacle: false, mounted: true,
                            converted: true, scale: Vector3.one * .85f);
                        AlongWall("towel_rail", "Havlu askısı", 1, 1.53f, 1.08f, obstacle: false, mounted: true, converted: true);
                        AlongWall("bath_organizer", "Banyo düzenleyici", 0, 1.55f, obstacle: false,
                            converted: true, scale: Vector3.one * .7f);
                    }
                    else
                    {
                        AlongWall("toilet_cistern", "Klozet", 2, .58f, converted: true);
                        Kit("bathtub_freestanding", "Küvet", -.5f + .46f / width, 0, 90, converted: true);
                        AlongWall("towel_cabinet", "Havlu dolabı", 0, 1.83f, converted: true);
                        AlongWall("towel_shelf", "Havlu rafı", 0, 1.83f, 1.85f, obstacle: false, mounted: true, converted: true);
                        AlongWall("towel_rail", "Havlu askısı", 2, 2.49f, 1.28f, obstacle: false, mounted: true, converted: true);
                        AlongWall("bath_organizer", "Banyo düzenleyici", 0, 2.45f, obstacle: false,
                            converted: true, scale: Vector3.one * .7f);
                    }
                }
                if (tags.Contains("dressing"))
                    Kit("wardrobe", "Gardırop", .5f - .295f / width, 0, 270, id: "wardrobe_160");
                if (tags.Contains("entry"))
                    Kit("toy_shelf", "Ayakkabılık", -.5f + .19f / width, .14f, 90, 1);
                if (tags.Contains("pantry"))
                    AlongWall("pantry_cabinet_90", "Kiler dolabı", 1, 2.32f, id: "pantry_shelf");
                if (tags.Contains("laundry"))
                    AlongWall("washing_machine", "Çamaşır makinesi", 1, 1.23f, id: "washer");
                if (tags.Contains("play"))
                {
                    Kit("rug", "Oyun halısı", -.05f, -.1f, 90, 1, false, id: "play_rug");
                    Kit("bean_bag", "Oyun minderi", -.10f, -.08f, 30, .9f, false);
                    Kit("scratchingPost", "Kedi ağacı", .27f, .16f, 270, 1, anchor: AnchorKind.Tree, id: "cat_tree");
                    Kit("toy_shelf", "Oyuncak rafı", -.5f + .25f / width, .28f, 90, 1);
                }
                if (tags.Contains("cinema"))
                {
                    Piece("screen_wall", "Projeksiyon duvarı", .04f, .48f, 1.155f, new(3.43f, 2.31f, .14f), "cinema", fixedFixture: true);
                    Kit("projector_screen", "Projeksiyon perdesi", .04f, .48f - .075f / depth, 180,
                        1.2f, false, .64f);
                    AlongWall("blackout_blind", "Karartma storu", 1, 1.41f, 1.79f, obstacle: false,
                        mounted: true, scale: new(.48f, .48f, 1), id: "blind", window: true);
                    var shelfOrigin = World(new(bounds.center.x, bounds.yMin + Placement.WallInset), baseY + 1.38f);
                    var projector = Stock(room, "projector", "Raflı projektör", shelfOrigin, blocks: false, wall: true);
                    PlaceKit(projector, "wallShelf", shelfOrigin, 0, new(.58f, .46f, 1.25f));
                    PlaceKit(projector, "projector", shelfOrigin + new Vector3(0, .137f, .16f), 0);
                    Kit("recliner_row3", "Ön sinema koltukları", .04f, -.04f, 0, .86f);
                    Kit("recliner_row3", "Arka sinema koltukları", .04f, -.33f, 0, .86f, id: "recliner_row_back");
                }

                foreach (var anchor in plan["catAnchors"].Where(a => (string)a["room"] == room.id))
                {
                    var delta = Point(anchor["pos"]) - room.planBounds.center;
                    var x = delta.x / width;
                    var z = delta.y / depth;
                    var id = (string)anchor["id"];
                    switch ((string)anchor["kind"])
                    {
                        case "bowl": Kit(id, id == "food" ? "Mama kabı" : "Su kabı", x, z, 0, obstacle: false, anchor: id == "food" ? AnchorKind.Food : AnchorKind.Water); break;
                        case "litter":
                        case "litterSpare": Kit("litter", "Kum kabı", x, z, 0, anchor: AnchorKind.Litter); break;
                        case "bed": Kit("cushion", "Kedi yatağı", x, z, 0, obstacle: false, anchor: AnchorKind.Bed, id: "cat_bed"); break;
                    }
                }
            }

            private void SetupNavigation()
            {
                var surface = root.gameObject.AddComponent<NavMeshSurface>();
                surface.agentTypeID = CatAgent;
                surface.collectObjects = CollectObjects.Children;
                surface.useGeometry = NavMeshCollectGeometry.PhysicsColliders;
                surface.BuildNavMesh();
                surface.RemoveData();
                surface.navMeshData.name = "NavMesh";
                surface.navMeshData = Store(surface.navMeshData, VillaArt + "/NavMesh.asset");
                surface.AddData();

                var home = rooms.Single(room => room.id == "home");
                var cat = GameObject.Find("Misket");
                var initial = home.transform.position + new Vector3(.5f, 0, -.25f);
                var filter = new NavMeshQueryFilter { agentTypeID = CatAgent, areaMask = NavMesh.AllAreas };
                if (!NavMesh.SamplePosition(initial, out var start, .85f, filter))
                    throw new System.InvalidOperationException("Misket cannot spawn in the living room.");
                cat.transform.position = start.position;
                var agent = cat.AddComponent<NavMeshAgent>();
                agent.agentTypeID = CatAgent;
                agent.radius = .16f;
                agent.height = .4f;
                agent.speed = 1.12f;
                agent.acceleration = 3f;
                agent.angularSpeed = 540;
                agent.stoppingDistance = .025f;
                var walker = cat.AddComponent<CatWalker>();
                walker.contactShadow = GameObject.Find("Misket temas gölgesi").transform;
                walker.marker = TargetMarker();
                ConfigureFeet(cat, walker);

                var navigation = new GameObject("Kat ve oda seçici");
                var document = navigation.AddComponent<UIDocument>();
                document.panelSettings = AssetDatabase.LoadAssetAtPath<PanelSettings>("Assets/UI/BootPanel.asset");
                document.visualTreeAsset = AssetDatabase.LoadAssetAtPath<VisualTreeAsset>("Assets/UI/House.uxml");
                var view = navigation.AddComponent<HouseView>();
                view.rooms = rooms.ToArray();
                view.cat = walker;
                view.roof = roof;
                view.site = site;
                view.foliage = foliage;
                view.levels = interiors.Select(i => i.parent).ToArray();
                view.upperWalls = upperWalls.ToArray();
                view.cameraRig = Camera.main.GetComponent<RoomCameraController>();
                view.cameraRig.house = view;
            }

            private void SetupLighting()
            {
                var probes = Object.FindFirstObjectByType<LightProbeGroup>();
                var positions = new List<Vector3>();
                foreach (var room in rooms)
                {
                    var b = room.planBounds;
                    var spacing = room.outdoor ? 2.2f : .75f;
                    foreach (var h in new[] { .3f, 1f })
                    for (var x = b.xMin + spacing * .5f; x < b.xMax; x += spacing)
                    for (var z = b.yMin + spacing * .5f; z < b.yMax; z += spacing)
                        if (HouseRoom.InPolygon(room.polygon, new(x, z)))
                            positions.Add(new(x, room.transform.position.y + h, z));
                }
                foreach (var entry in plan["doors"])
                {
                    var elevation = (float)plan["levels"].Single(l => (int)l["id"] == (int)entry["level"])["elevation"];
                    positions.Add(World(Point(entry["center"]), elevation + .6f));
                }
                probes.probePositions = positions.Distinct().ToArray();
                var reflection = Object.FindFirstObjectByType<ReflectionProbe>();
                foreach (var room in rooms.Where(r => !r.outdoor || r.id == "terrace"))
                {
                    var probe = Object.Instantiate(reflection);
                    probe.name = room.title + " yansıması";
                    probe.transform.position = room.transform.position + Vector3.up * 1.45f;
                    probe.size = new Vector3(room.planBounds.width, 3, room.planBounds.height);
                }
                Object.DestroyImmediate(reflection.gameObject);

                var settings = Lightmapping.lightingSettings;
                settings.lightmapResolution = 24;
                // Shadowed interiors stay readable once the roof is hidden.
                settings.indirectScale = 1.3f;
                settings.albedoBoost = 1f;
                settings.directSampleCount = 32;
                settings.indirectSampleCount = 64;
                settings.environmentSampleCount = 32;
                EditorUtility.SetDirty(settings);
            }
        }
    }
}
