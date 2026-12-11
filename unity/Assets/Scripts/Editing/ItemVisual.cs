using System.Collections.Generic;
using UnityEngine;
using UnityEngine.AI;
using UnityEngine.Rendering;

namespace BizimKedimiz.Editing
{
    /// <summary>Sahnedeki tek bir yerleştirilmiş eşya: model, renk, engel ve seçim çerçevesi.</summary>
    public sealed class ItemVisual : MonoBehaviour
    {
        private static readonly int BaseColor = Shader.PropertyToID("_BaseColor");
        private static readonly int FactorColor = Shader.PropertyToID("baseColorFactor");
        private static readonly int LegacyColor = Shader.PropertyToID("_Color");
        private static readonly int BaseMap = Shader.PropertyToID("_BaseMap");
        private static readonly int BaseMapST = Shader.PropertyToID("_BaseMap_ST");
        private static readonly Dictionary<GameObject, Bounds> BoundsCache = new();

        public PlacedItem Data { get; private set; }
        public ItemDef Def { get; private set; }
        public string ModelKey { get; private set; }
        public Bounds LocalBounds { get; private set; }
        public Renderer[] Renderers { get; private set; }
        public bool Visible { get; private set; } = true;

        private GameObject model;
        private Transform frame;
        private Renderer frameRenderer;
        private NavMeshObstacle obstacle;
        private MaterialPropertyBlock block;
        private readonly List<(Renderer renderer, int slot, int property, Color color, bool fabric)> paintSlots = new();
        private readonly HashSet<(Renderer renderer, int slot)> artSlots = new();
        private string appliedColor, appliedArt;
        private bool appliedInvalid;
        private bool framed;

        public void Build(ItemDef def, GameObject prefab, Material proxyMaterial)
        {
            Def = def;
            ModelKey = def.model;
            block ??= new MaterialPropertyBlock();
            model = prefab != null ? Instantiate(prefab, transform) : Proxy(def, proxyMaterial);
            model.transform.SetParent(transform, false);
            model.name = "Model";
            model.SetActive(true);
            if (prefab != null && StockCatalog.IsProduct(def.id))
                LocalBounds = MeasurePrefab(prefab);
            else
                Fit(def, prefab);
            Renderers = model.GetComponentsInChildren<Renderer>(true);
            var castsShadow = !def.flat || (def.category == "garden" && def.h > .15f);
            foreach (var r in Renderers)
                r.shadowCastingMode = castsShadow ? ShadowCastingMode.On : ShadowCastingMode.Off;
            CacheColors();
            if (def.blocksCat && !def.IsWall)
            {
                obstacle = gameObject.AddComponent<NavMeshObstacle>();
                obstacle.shape = NavMeshObstacleShape.Box;
                obstacle.carving = true;
                obstacle.carveOnlyStationary = true;
                var height = Mathf.Min(def.h, 1.2f);
                obstacle.center = new Vector3(0, height / 2, 0);
                obstacle.size = new Vector3(def.w, height, def.d);
            }
        }

        private static GameObject Proxy(ItemDef def, Material material)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            Destroy(go.GetComponent<Collider>());
            var r = go.GetComponent<Renderer>();
            if (material != null)
                r.sharedMaterial = material;
            return go;
        }

        private void Fit(ItemDef def, GameObject prefab)
        {
            Bounds bounds;
            if (prefab == null)
                bounds = new Bounds(Vector3.zero, Vector3.one);
            else if (!BoundsCache.TryGetValue(prefab, out bounds))
                BoundsCache[prefab] = bounds = MeasurePrefab(prefab);
            var size = Vector3.Max(bounds.size, Vector3.one * .001f);
            Vector3 scale;
            if (prefab == null || def.stretch)
                scale = new Vector3(def.w / size.x, def.h / size.y, def.d / size.z);
            else
            {
                var s = Mathf.Min(def.w / size.x, def.IsWall ? float.MaxValue : def.d / size.z);
                if (!def.flat || def.IsWall)
                    s = Mathf.Min(s, def.h / size.y);
                scale = Vector3.one * s;
            }
            var t = model.transform;
            t.localScale = scale;
            t.localRotation = Quaternion.identity;
            var z = def.IsWall ? -bounds.min.z * scale.z : -bounds.center.z * scale.z;
            t.localPosition = new Vector3(-bounds.center.x * scale.x, -bounds.min.y * scale.y, z);
            var extent = Vector3.Scale(size, scale);
            LocalBounds = def.IsWall
                ? new Bounds(new Vector3(0, extent.y / 2, extent.z / 2), extent)
                : new Bounds(new Vector3(0, extent.y / 2, 0), extent);
        }

        private static Bounds MeasurePrefab(GameObject prefab)
        {
            var result = new Bounds();
            var any = false;
            var toRoot = prefab.transform.worldToLocalMatrix;
            foreach (var filter in prefab.GetComponentsInChildren<MeshFilter>(true))
            {
                if (filter.sharedMesh == null)
                    continue;
                var matrix = toRoot * filter.transform.localToWorldMatrix;
                var b = filter.sharedMesh.bounds;
                for (var i = 0; i < 8; i++)
                {
                    var corner = matrix.MultiplyPoint3x4(b.center + Vector3.Scale(b.extents,
                        new Vector3((i & 1) == 0 ? -1 : 1, (i & 2) == 0 ? -1 : 1, (i & 4) == 0 ? -1 : 1)));
                    if (!any)
                    {
                        result = new Bounds(corner, Vector3.zero);
                        any = true;
                    }
                    else
                        result.Encapsulate(corner);
                }
            }
            return any ? result : new Bounds(Vector3.up * .5f, Vector3.one);
        }

        /// <summary>Tablo ise duvarda görünen eserin kimliği (Decor/DecorCatalog), değilse null.</summary>
        public string ArtId => Data != null && (Data.product == "painting" || Def?.baseId == "painting")
            ? Decor.DecorCatalog.ArtFor(Data.art, Data.id).Id : null;

        private void CacheColors()
        {
            paintSlots.Clear();
            artSlots.Clear();
            foreach (var renderer in Renderers)
            {
                var materials = renderer.sharedMaterials;
                for (var slot = 0; slot < materials.Length; slot++)
                {
                    var material = materials[slot];
                    if (material == null) continue;
                    if (material.name.EndsWith("_Art", System.StringComparison.Ordinal) && material.HasProperty(BaseMap))
                        artSlots.Add((renderer, slot));
                    foreach (var property in new[] { BaseColor, FactorColor, LegacyColor })
                        if (material.HasProperty(property))
                        {
                            paintSlots.Add((renderer, slot, property, material.GetColor(property),
                                material.name.EndsWith("_Fabric", System.StringComparison.Ordinal)));
                            break;
                        }
                }
            }
        }

        public void Place(PlacedItem item, float floorY)
        {
            Data = LocalLayoutStore.Clone(item);
            var mount = Def.mountY;
            transform.SetPositionAndRotation(new Vector3(item.x, floorY + mount, item.z), Quaternion.Euler(0, item.rotY, 0));
            ApplyTint(false, true);
        }

        public void ApplyTint(bool invalid, bool force = false)
        {
            var color = Data?.color;
            var art = artSlots.Count > 0 ? ArtId : null;
            if (!force && invalid == appliedInvalid && color == appliedColor && art == appliedArt)
                return;
            appliedInvalid = invalid;
            appliedColor = color;
            appliedArt = art;
            var artTexture = art == null ? null : Decor.ArtLibrary.Load(art);
            var artScale = artTexture == null ? Vector4.zero
                : Decor.ArtLibrary.CoverScaleOffset((float)artTexture.width / Mathf.Max(1, artTexture.height));
            var proxy = Def.model == null;
            var hasColor = ColorUtility.TryParseHtmlString(proxy ? Def.tint ?? "#d9d2c4" : color ?? "", out var tint);
            foreach (var (renderer, slot, property, original, fabric) in paintSlots)
            {
                var tinted = hasColor && (proxy || (Def.colorable && fabric));
                var showsArt = artTexture != null && artSlots.Contains((renderer, slot));
                if (!tinted && !invalid && !showsArt)
                {
                    renderer.SetPropertyBlock(null, slot);
                    continue;
                }
                block.Clear();
                if (tinted || invalid)
                {
                    var shade = tinted ? tint : original;
                    shade.a = original.a;
                    if (invalid)
                        shade *= new Color(1, .38f, .34f, 1);
                    block.SetColor(property, shade);
                }
                if (showsArt)
                {
                    block.SetTexture(BaseMap, artTexture);
                    block.SetVector(BaseMapST, artScale);
                }
                renderer.SetPropertyBlock(block, slot);
            }
        }

        public void SetFrame(bool show, bool invalid, Material valid, Material bad)
        {
            if (show && frame == null)
                BuildFrame();
            if (frame == null)
                return;
            framed = show;
            frame.gameObject.SetActive(show && Visible);
            if (show)
                frameRenderer.sharedMaterial = invalid ? bad : valid;
        }

        private void BuildFrame()
        {
            var go = new GameObject("Çerçeve");
            frame = go.transform;
            frame.SetParent(transform, false);
            var w = Def.w / 2 + .13f;
            var d = Def.IsWall ? Def.w / 2 : Def.d / 2 + .13f;
            const float line = .07f;
            var verts = new List<Vector3>();
            var tris = new List<int>();
            void Strip(float x0, float z0, float x1, float z1)
            {
                var i = verts.Count;
                verts.AddRange(new[] { new Vector3(x0, 0, z0), new(x1, 0, z0), new(x1, 0, z1), new(x0, 0, z1) });
                tris.AddRange(new[] { i, i + 2, i + 1, i, i + 3, i + 2 });
            }
            if (Def.IsWall)
            {
                // Duvar eşyası: önüne (oda içine) bakan yatay şerit ve yan çizgiler.
                var depth = Mathf.Max(.2f, Def.d + .1f);
                Strip(-w, 0, w, line);
                Strip(-w, depth, w, depth + line);
                Strip(-w, 0, -w + line, depth);
                Strip(w - line, 0, w, depth);
            }
            else
            {
                Strip(-w, -d, w, -d + line);
                Strip(-w, d - line, w, d);
                Strip(-w, -d, -w + line, d);
                Strip(w - line, -d, w, d);
            }
            var mesh = new Mesh { name = "Çerçeve" };
            mesh.SetVertices(verts);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            frameRenderer = go.AddComponent<MeshRenderer>();
            frameRenderer.shadowCastingMode = ShadowCastingMode.Off;
            frameRenderer.receiveShadows = false;
            frame.localPosition = new Vector3(0, Def.IsWall ? -Def.mountY + .06f : .07f, 0);
        }

        public void SetVisible(bool visible)
        {
            if (visible == Visible)
                return;
            Visible = visible;
            foreach (var r in Renderers)
                r.forceRenderingOff = !visible;
            if (frame != null)
                frame.gameObject.SetActive(visible && framed);
        }

        public void SetObstacle(bool enabled)
        {
            if (obstacle != null)
                obstacle.enabled = enabled;
        }

        /// <summary>Işın, eşyanın (hafifçe şişirilmiş) sınır kutusuna çarpıyor mu?</summary>
        public bool Raycast(Ray ray, out float distance)
        {
            distance = 0;
            var local = new Ray(transform.InverseTransformPoint(ray.origin), transform.InverseTransformDirection(ray.direction));
            var b = LocalBounds;
            b.Expand(new Vector3(.12f, .06f, .12f));
            return b.IntersectRay(local, out distance) && distance >= 0;
        }

        public void Recycle()
        {
            Destroy(model);
            if (frame != null)
                Destroy(frame.gameObject);
        }
    }
}
