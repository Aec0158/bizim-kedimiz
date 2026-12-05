using System.Collections.Generic;
using System.IO;
using System.Linq;
using BizimKedimiz.Editing;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;

namespace BizimKedimiz.Editor
{
    public static partial class RoomAuthoring
    {
        private sealed partial class VillaBuilder
        {
            private const string StockFolder = VillaArt + "/Stock";
            private const string StockCatalogPath = "Assets/Scripts/Editing/Resources/Editing/StockCatalog.asset";
            private readonly List<(Transform owner, HouseRoom room, string id, string title, bool blocks, AnchorKind anchor, bool wall, bool window, bool converted, bool flat)> stock = new();
            private readonly Transform stockRoot = new GameObject("Stok eşya modelleri").transform;

            private Transform Stock(HouseRoom room, string key, string title, Vector3 position,
                float yaw = 0, bool blocks = true, AnchorKind anchor = AnchorKind.None,
                bool wall = false, bool window = false, bool converted = false, bool flat = false)
            {
                var id = $"stock_{room.id}_{key}";
                var owner = Group(stockRoot, id);
                owner.SetPositionAndRotation(position, Quaternion.Euler(0, yaw, 0));
                stock.Add((owner, room, id, title, blocks, anchor, wall, window, converted, flat));
                return owner;
            }

            private void ExportStock()
            {
                Directory.CreateDirectory(StockFolder);
                AssetDatabase.Refresh();
                var catalog = AssetDatabase.LoadAssetAtPath<StockCatalog>(StockCatalogPath);
                if (catalog == null)
                {
                    catalog = ScriptableObject.CreateInstance<StockCatalog>();
                    AssetDatabase.CreateAsset(catalog, StockCatalogPath);
                }
                // Keep the original placement around across scene rebuilds for existing save files.
                var previous = catalog.entries.ToDictionary(entry => entry.definition.id);
                var entries = new List<StockCatalog.Entry>();
                foreach (var (owner, room, id, title, blocks, anchor, wall, window, converted, flat) in stock)
                {
                    var points = owner.GetComponentsInChildren<MeshFilter>().SelectMany(mesh =>
                    {
                        var matrix = owner.worldToLocalMatrix * mesh.transform.localToWorldMatrix;
                        var b = mesh.sharedMesh.bounds;
                        return Enumerable.Range(0, 8).Select(i => matrix.MultiplyPoint3x4(b.center +
                            Vector3.Scale(b.extents, new Vector3((i & 1) == 0 ? -1 : 1,
                                (i & 2) == 0 ? -1 : 1, (i & 4) == 0 ? -1 : 1))));
                    }).ToArray();
                    if (points.Length == 0) continue;
                    var bounds = new Bounds(points[0], Vector3.zero);
                    foreach (var vertex in points) bounds.Encapsulate(vertex);
                    var bottom = new Vector3(bounds.center.x, bounds.min.y, bounds.center.z);
                    var origin = owner.TransformPoint(bottom);
                    var yaw = owner.eulerAngles.y;
                    foreach (Transform child in owner) child.localPosition -= bottom;
                    owner.SetPositionAndRotation(Vector3.zero, Quaternion.identity);
                    foreach (var renderer in owner.GetComponentsInChildren<Renderer>())
                        renderer.lightProbeUsage = LightProbeUsage.BlendProbes;
                    var mount = origin.y - room.transform.position.y;
                    var size = bounds.size;
                    var category = room.outdoor ? "garden" : room.id == "feed" || id.EndsWith("_pantry_shelf")
                        ? "kitchen" : ItemCatalog.RoomTags.TryGetValue(room.id, out var tags) && tags.Contains("bath") ||
                            id.EndsWith("_washer") ? "bath" : size.y < .05f ? "textiles" : blocks ? "furniture" : "decor";
                    if (window) category = "textiles";
                    var point = new Vector2(origin.x, origin.z);
                    var placementRoom = PlacementRoom.From(room);
                    var edge = default(WallFrame);
                    var onWall = wall && Placement.SnapToWall(placementRoom, point, .01f, out edge, out _);
                    var prefab = PrefabUtility.SaveAsPrefabAsset(owner.gameObject, $"{StockFolder}/{id}.prefab");
                    var placement = new PlacedItem
                    {
                        id = id, product = id, room = room.id, x = origin.x, z = origin.z, rotY = yaw, wall = onWall ? edge.id : null
                    };
                    previous.TryGetValue(id, out var old);
                    var legacy = !string.IsNullOrEmpty(old?.legacyPlacement?.id) ? old.legacyPlacement :
                        StockCatalog.SamePlacement(old?.placement, placement) ? null : old?.placement;
                    entries.Add(new StockCatalog.Entry
                    {
                        model = prefab,
                        introducedWithFixtures = converted,
                        definition = new ItemDef
                        {
                            id = id, model = id, title = title,
                            category = category,
                            kind = onWall ? ItemKind.Wall : ItemKind.Floor,
                            windowWall = onWall && window ? edge.id : null,
                            wallOffset = onWall ? Vector2.Dot(point - edge.a, edge.normal) : 0,
                            wallYaw = onWall ? Mathf.DeltaAngle(edge.RotY, yaw) : 0,
                            tags = category == "kitchen" ? new[] { id.EndsWith("_pantry_shelf") ? "laundry" : "kitchen" }
                                : category == "bath" ? id.EndsWith("_washer") ? new[] { "bath", "laundry" } : new[] { "bath" } : null,
                            w = size.x, d = size.z, h = size.y, mountY = mount, anchor = anchor,
                            outdoorOk = room.outdoor, flat = flat || size.y < .05f || mount > .25f,
                            blocksCat = blocks, colorable = owner.GetComponentsInChildren<Renderer>()
                                .SelectMany(renderer => renderer.sharedMaterials).Any(BlenderKitV2.IsTintSlot)
                        },
                        placement = placement,
                        legacyPlacement = legacy,
                        addIfDefault = id.EndsWith("_vanity_mirror") ? $"stock_{room.id}_vanity_80" : null
                    });
                }
                catalog.entries = entries.ToArray();
                EditorUtility.SetDirty(catalog);
                Object.DestroyImmediate(stockRoot.gameObject);
                AssetDatabase.SaveAssets();
            }
        }
    }
}
