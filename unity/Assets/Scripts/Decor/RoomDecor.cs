using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Editing;
using UnityEngine;
using UnityEngine.Rendering;

namespace BizimKedimiz.Decor
{
    /// <summary>
    /// Oda kaplamalarını villaya çizer. Villa duvarları ve zeminleri derleme anında birleştirilmiş, ışık haritalı
    /// mesh'lerdir; onlara dokunmak yerine duvar parçalarının (Duvar çarpıştırıcıları) oda tarafındaki yüzüne ve
    /// döşemenin üstüne birkaç milimetre önde ince yüzeyler eklenir. Görünürlük, kaynak duvarın kesit (cutaway)
    /// durumunu birebir izler. Kaplaması değişmeyen odaya hiçbir şey eklenmez.
    /// </summary>
    [DefaultExecutionOrder(200)]
    public sealed class RoomDecor : MonoBehaviour
    {
        private const float WallLift = .01f, FloorLift = .004f;
        /// <summary>HouseBuilder tavana değen duvar çarpıştırıcılarını bu kadar kısaltır.</summary>
        private const float ColliderTrim = .13f;

        private sealed class Surface
        {
            public MeshRenderer Renderer;
            public Renderer Mirror;
            public bool Floor;
        }

        private sealed class RoomSurfaces
        {
            public GameObject Root;
            public readonly List<Surface> Surfaces = new();
            public string Key;
        }

        private HouseView house;
        private HouseLighting lighting;
        private Shader shader;
        private bool dirty = true;
        private readonly Dictionary<string, RoomSurfaces> rooms = new();
        private readonly Dictionary<string, Material> materials = new();
        private readonly List<Mesh> meshes = new();

        public static RoomDecor Current { get; private set; }

        public void Init(HouseView owner)
        {
            house = owner;
            Current = this;
            lighting = house.cameraRig != null ? house.cameraRig.GetComponent<HouseLighting>() : null;
            shader = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Universal Render Pipeline/Simple Lit");
            if (shader == null && house.cat != null && house.cat.marker != null)
                shader = house.cat.marker.GetComponent<Renderer>()?.sharedMaterial?.shader;
            RoomLooks.Changed += MarkDirty;
        }

        private void MarkDirty() => dirty = true;

        private void Update()
        {
            if (house == null) return;
            RoomLooks.Tick();
            if (dirty && shader != null) Rebuild();
        }

        private void LateUpdate()
        {
            if (house == null) return;
            foreach (var set in rooms.Values)
                foreach (var surface in set.Surfaces)
                {
                    var mirror = surface.Mirror;
                    surface.Renderer.forceRenderingOff = mirror == null || mirror.forceRenderingOff ||
                        !mirror.gameObject.activeInHierarchy;
                }
            if (lighting == null) return;
            var active = house.ActiveLevel >= 0 ? house.ActiveRoom : null;
            var look = active == null ? null : RoomLooks.Current(active.id);
            var custom = DecorCatalog.Custom(active?.id, look);
            lighting.SetBackdrop(custom.Background && ColorUtility.TryParseHtmlString(look.background, out var tint) ? tint : (Color?)null);
        }

        private void Rebuild()
        {
            dirty = false;
            foreach (var room in house.rooms)
            {
                if (room == null || room.outdoor) continue;
                var look = RoomLooks.Current(room.id);
                var custom = DecorCatalog.Custom(room.id, look);
                var key = !custom.Wall && !custom.Floor ? null :
                    $"{(custom.Wall ? look.wallpaper + look.wall : "-")}|{(custom.Floor ? look.floor + look.floorColor : "-")}";
                rooms.TryGetValue(room.id, out var set);
                if (key == null)
                {
                    if (set != null) set.Root.SetActive(false);
                    continue;
                }
                if (set == null)
                {
                    set = Build(room);
                    rooms[room.id] = set;
                }
                set.Root.SetActive(true);
                if (set.Key == key) continue;
                set.Key = key;
                var wall = custom.Wall ? SurfaceMaterial("w", look.wallpaper + look.wall, DecorTextures.Wall(look.wallpaper, look.wall), .12f) : null;
                var floor = custom.Floor ? SurfaceMaterial("f", look.floor + look.floorColor, DecorTextures.Floor(look.floor, look.floorColor),
                    look.floor == "stone" ? .38f : .24f) : null;
                foreach (var surface in set.Surfaces)
                {
                    var material = surface.Floor ? floor : wall;
                    surface.Renderer.enabled = material != null;
                    if (material != null) surface.Renderer.sharedMaterial = material;
                }
            }
        }

        private Material SurfaceMaterial(string kind, string key, Texture2D texture, float smoothness)
        {
            if (materials.TryGetValue(kind + key, out var material) && material != null) return material;
            material = new Material(shader) { name = "Oda kaplaması " + key };
            if (material.HasProperty("_BaseMap")) material.SetTexture("_BaseMap", texture);
            else material.mainTexture = texture;
            if (material.HasProperty("_BaseColor")) material.SetColor("_BaseColor", Color.white);
            if (material.HasProperty("_Smoothness")) material.SetFloat("_Smoothness", smoothness);
            if (material.HasProperty("_Metallic")) material.SetFloat("_Metallic", 0);
            materials[kind + key] = material;
            return material;
        }

        // ---------- Geometri ----------

        private readonly struct Quad
        {
            public readonly Vector3 A, B, C, D, Normal;
            public readonly Vector2 UvA, UvB, UvC, UvD;

            public Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 normal, Vector2 uvA, Vector2 uvB, Vector2 uvC, Vector2 uvD)
            {
                (A, B, C, D, Normal) = (a, b, c, d, normal);
                (UvA, UvB, UvC, UvD) = (uvA, uvB, uvC, uvD);
            }
        }

        private RoomSurfaces Build(HouseRoom room)
        {
            var set = new RoomSurfaces { Root = new GameObject("Oda kaplaması " + room.id) };
            set.Root.transform.SetParent(transform, false);
            var level = room.level;
            if (house.levels == null || level < 0 || level >= house.levels.Length) return set;
            var levelRoot = house.levels[level];
            var baseY = room.transform.position.y;
            var wet = ItemCatalog.RoomTags.TryGetValue(room.id, out var tags) && tags.Contains("wet");

            // Duvar parçaları: kesit (alt) bölümü ve tam boy (üst) bölümler.
            var low = levelRoot.Find("Kesit duvarları");
            var upper = house.upperWalls != null && level < house.upperWalls.Length ? house.upperWalls[level] : null;
            var pieces = new List<(Bounds Box, Renderer Mirror)>();
            if (low != null)
            {
                var mirror = low.GetComponentInChildren<Renderer>(true);
                foreach (var box in low.GetComponentsInChildren<BoxCollider>(true))
                    if (box.name == "Duvar") pieces.Add((WorldBox(box), mirror));
            }
            if (upper != null)
                foreach (var cutaway in upper.GetComponentsInChildren<CutawayWall>(true))
                {
                    if (cutaway.upper == null) continue;
                    var mirror = cutaway.upper.GetComponentInChildren<Renderer>(true);
                    foreach (var box in cutaway.upper.GetComponentsInChildren<BoxCollider>(true))
                        if (box.name == "Duvar") pieces.Add((WorldBox(box), mirror));
                }
            var ceiling = pieces.Count == 0 ? 0 : pieces.Max(p => p.Box.max.y);

            var layout = PlacementRoom.From(room);
            var groups = new Dictionary<Renderer, List<Quad>>();
            for (var edge = 0; edge < room.polygon.Length; edge++)
            {
                if (!Placement.Wall(layout, edge, out var frame)) continue;
                var alongX = Mathf.Abs(frame.dir.x) > .999f;
                if (!alongX && Mathf.Abs(frame.dir.y) < .999f) continue; // yalnız eksene paralel duvarlar
                var inward = new Vector3(frame.normal.x, 0, frame.normal.y).normalized;
                var cross = alongX ? frame.a.y : frame.a.x;
                var start = Mathf.Min(alongX ? frame.a.x : frame.a.y, alongX ? frame.PointAt(frame.length).x : frame.PointAt(frame.length).y);
                var end = start + frame.length;
                // Duvarın içine bakan (sağ) yön: doku ayna görüntüsü olmasın.
                var right = Vector3.Cross(Vector3.up, -inward);
                foreach (var (box, mirror) in pieces)
                {
                    if (mirror == null) continue;
                    var towardRoom = alongX ? (inward.z > 0 ? box.max.z : box.min.z) : (inward.x > 0 ? box.max.x : box.min.x);
                    var away = alongX ? (inward.z > 0 ? box.min.z : box.max.z) : (inward.x > 0 ? box.min.x : box.max.x);
                    if (Mathf.Abs(towardRoom - cross) > .02f || Mathf.Abs(away - cross) < .02f) continue;
                    var from = Mathf.Max(start, alongX ? box.min.x : box.min.z);
                    var to = Mathf.Min(end, alongX ? box.max.x : box.max.z);
                    if (to - from < .02f) continue;
                    var bottom = box.min.y;
                    var top = Mathf.Abs(box.max.y - ceiling) < .02f ? box.max.y + ColliderTrim : box.max.y;
                    if (top <= baseY + .095f || wet && top <= baseY + 1.245f) continue;
                    bottom = Mathf.Max(bottom, baseY + .09f);
                    if (wet) bottom = Mathf.Max(bottom, baseY + 1.24f);
                    if (top - bottom < .01f) continue;
                    Vector3 Point(float along, float y) => alongX
                        ? new Vector3(along, y, cross) + inward * WallLift
                        : new Vector3(cross, y, along) + inward * WallLift;
                    Vector2 Uv(Vector3 p) => new(Vector3.Dot(p, right) / DecorTextures.WallTile, (p.y - baseY) / DecorTextures.WallTile);
                    var a = Point(from, bottom);
                    var b = Point(to, bottom);
                    var c = Point(to, top);
                    var d = Point(from, top);
                    if (!groups.TryGetValue(mirror, out var list))
                        groups[mirror] = list = new List<Quad>();
                    list.Add(new Quad(a, b, c, d, inward, Uv(a), Uv(b), Uv(c), Uv(d)));
                }
            }
            foreach (var (mirror, quads) in groups)
                AddSurface(set, "Duvar kaplaması", quads, mirror, false);

            // Zemin: odanın döşeme parçalarının üst yüzü.
            var floorRoot = levelRoot.Find(room.id + " döşeme");
            if (floorRoot != null)
            {
                var mirror = floorRoot.GetComponentInChildren<Renderer>(true);
                var quads = new List<Quad>();
                foreach (var box in floorRoot.GetComponentsInChildren<BoxCollider>(true))
                {
                    var b = WorldBox(box);
                    var y = b.max.y + FloorLift;
                    var p0 = new Vector3(b.min.x, y, b.min.z);
                    var p1 = new Vector3(b.max.x, y, b.min.z);
                    var p2 = new Vector3(b.max.x, y, b.max.z);
                    var p3 = new Vector3(b.min.x, y, b.max.z);
                    quads.Add(new Quad(p0, p1, p2, p3, Vector3.up, FloorUv(p0), FloorUv(p1), FloorUv(p2), FloorUv(p3)));
                }
                if (mirror != null && quads.Count > 0)
                    AddSurface(set, "Zemin kaplaması", quads, mirror, true);
            }
            return set;
        }

        private static Vector2 FloorUv(Vector3 p) => new(p.x / DecorTextures.FloorTile, p.z / DecorTextures.FloorTile);

        private static Bounds WorldBox(BoxCollider box)
        {
            var t = box.transform;
            var half = box.size * .5f;
            var bounds = new Bounds(t.TransformPoint(box.center), Vector3.zero);
            for (var i = 0; i < 8; i++)
                bounds.Encapsulate(t.TransformPoint(box.center + Vector3.Scale(half,
                    new Vector3((i & 1) == 0 ? -1 : 1, (i & 2) == 0 ? -1 : 1, (i & 4) == 0 ? -1 : 1))));
            return bounds;
        }

        private void AddSurface(RoomSurfaces set, string name, List<Quad> quads, Renderer mirror, bool floor)
        {
            var vertices = new List<Vector3>();
            var normals = new List<Vector3>();
            var uvs = new List<Vector2>();
            var triangles = new List<int>();
            foreach (var q in quads)
            {
                var start = vertices.Count;
                vertices.AddRange(new[] { q.A, q.B, q.C, q.D });
                normals.AddRange(new[] { q.Normal, q.Normal, q.Normal, q.Normal });
                uvs.AddRange(new[] { q.UvA, q.UvB, q.UvC, q.UvD });
                // Ön yüz yüzeyin normaline baksın (Unity saat yönünü ön kabul eder).
                var facing = Vector3.Dot(Vector3.Cross(q.B - q.A, q.C - q.A), q.Normal) > 0;
                if (facing) triangles.AddRange(new[] { start, start + 1, start + 2, start, start + 2, start + 3 });
                else triangles.AddRange(new[] { start, start + 2, start + 1, start, start + 3, start + 2 });
            }
            var mesh = new Mesh { name = name, indexFormat = vertices.Count > 65000 ? IndexFormat.UInt32 : IndexFormat.UInt16 };
            mesh.SetVertices(vertices);
            mesh.SetNormals(normals);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(triangles, 0);
            mesh.RecalculateBounds();
            mesh.RecalculateTangents();
            meshes.Add(mesh);
            var go = new GameObject(name);
            go.transform.SetParent(set.Root.transform, false);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var renderer = go.AddComponent<MeshRenderer>();
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            renderer.receiveShadows = true;
            renderer.lightProbeUsage = LightProbeUsage.BlendProbes;
            set.Surfaces.Add(new Surface { Renderer = renderer, Mirror = mirror, Floor = floor });
        }

        private void OnDestroy()
        {
            RoomLooks.Changed -= MarkDirty;
            if (Current == this) Current = null;
            if (lighting != null) lighting.SetBackdrop(null);
            foreach (var material in materials.Values)
                if (material != null) Destroy(material);
            foreach (var mesh in meshes)
                if (mesh != null) Destroy(mesh);
        }
    }
}
