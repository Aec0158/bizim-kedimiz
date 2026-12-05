using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace BizimKedimiz.Editing
{
    /// <summary>
    /// <see cref="ILayoutStore"/> içeriğini sahnede gösterir: eşyaları oluşturur/günceller/siler (havuzlu),
    /// Misket için NavMesh engellerini ve ilgi noktalarını (mama, su, kum, yatak, ağaç) günceller.
    /// </summary>
    public sealed class LayoutPresenter : MonoBehaviour
    {
        private const string LibraryPath = "Editing/ItemModels";
        private const string OpeningsPath = "Editing/Openings";

        private readonly Dictionary<string, ItemVisual> visuals = new();
        private readonly Dictionary<string, Stack<ItemVisual>> pool = new();
        private readonly Dictionary<string, HouseRoom> houseRooms = new();
        private readonly Dictionary<string, PlacementRoom> placementRooms = new();
        private Transform itemRoot;
        private ItemModelLibrary library;
        private Dictionary<string, GameObject> stockModels;
        private Material proxyMaterial;
        private ILayoutStore store;
        private float nextStoreCheck;

        public HouseView House { get; private set; }
        public List<PlacementRoom> Rooms { get; } = new();
        public List<Opening> Openings { get; } = new();
        public Material FrameValid { get; private set; }
        public Material FrameInvalid { get; private set; }
        public bool Suspended { get; set; }
        public IEnumerable<ItemVisual> Visuals => visuals.Values;
        public ILayoutStore Store => store;

        [System.Serializable] private sealed class OpeningList { public List<Opening> items = new(); }

        public void Init(HouseView house)
        {
            House = house;
            library = Resources.Load<ItemModelLibrary>(LibraryPath);
            stockModels = StockCatalog.Load()?.entries.ToDictionary(e => e.definition.id, e => e.model) ?? new();
            itemRoot = new GameObject("Yerleştirilen eşyalar").transform;
            itemRoot.SetParent(transform, false);
            foreach (var room in house.rooms)
            {
                houseRooms[room.id] = room;
                var layout = PlacementRoom.From(room);
                placementRooms[room.id] = layout;
                Rooms.Add(layout);
            }
            var json = Resources.Load<TextAsset>(OpeningsPath);
            if (json != null)
                Openings.AddRange(JsonUtility.FromJson<OpeningList>(json.text).items);
            BuildMaterials();
            Bind(LayoutStoreLocator.Get());
        }

        private void BuildMaterials()
        {
            var marker = House.cat != null && House.cat.marker != null ? House.cat.marker.GetComponent<Renderer>() : null;
            var unlit = marker != null ? marker.sharedMaterial : null;
            FrameValid = MakeFrame(unlit, new Color(1f, .96f, .88f));
            FrameInvalid = MakeFrame(unlit, new Color(.86f, .26f, .22f));
            var lit = Shader.Find("Universal Render Pipeline/Lit") ?? unlit?.shader;
            proxyMaterial = lit != null ? new Material(lit) { name = "Vekil eşya" } : null;
        }

        private static Material MakeFrame(Material source, Color color)
        {
            // Zemin/halı geometrisinin altında kalmasın diye derinlik testini yok sayan düz renkli gölgelendirici.
            var shader = Shader.Find("Hidden/Internal-Colored");
            Material material;
            if (shader != null)
            {
                material = new Material(shader) { hideFlags = HideFlags.HideAndDontSave, renderQueue = 3500 };
                material.SetInt("_ZTest", (int)UnityEngine.Rendering.CompareFunction.Always);
                material.SetInt("_ZWrite", 0);
            }
            else
                material = source != null ? new Material(source) : new Material(Shader.Find("Universal Render Pipeline/Unlit"));
            material.name = "Eşya çerçevesi";
            if (material.HasProperty("_Cull"))
                material.SetFloat("_Cull", 0);
            if (material.HasProperty("_BaseColor"))
                material.SetColor("_BaseColor", color);
            if (material.HasProperty("_Color"))
                material.SetColor("_Color", color);
            return material;
        }

        private void Bind(ILayoutStore next)
        {
            if (store != null)
                store.Changed -= OnStoreChanged;
            store = next;
            if (store != null)
            {
                if (store is IStockLayoutStore seedable) seedable.SeedStock(StockCatalog.Defaults());
                store.Changed += OnStoreChanged;
                Sync(store.Current);
            }
        }

        private void OnDestroy()
        {
            if (store != null)
                store.Changed -= OnStoreChanged;
        }

        private void OnStoreChanged(IReadOnlyList<PlacedItem> items)
        {
            if (!Suspended)
                Sync(items);
        }

        public HouseRoom HouseRoomOf(string id) => id != null && houseRooms.TryGetValue(id, out var r) ? r : null;
        public PlacementRoom RoomOf(string id) => id != null && placementRooms.TryGetValue(id, out var room) ? room : null;
        public ItemVisual Visual(string id) => id != null && visuals.TryGetValue(id, out var v) ? v : null;

        public void Sync(IReadOnlyList<PlacedItem> items)
        {
            var wanted = new HashSet<string>(items.Select(i => i.id));
            foreach (var id in visuals.Keys.Where(id => !wanted.Contains(id)).ToList())
                Release(id);
            foreach (var item in items)
            {
                var def = ItemCatalog.Get(item.product);
                var room = RoomOf(item.room);
                if (def == null || room == null)
                {
                    if (visuals.ContainsKey(item.id))
                        Release(item.id);
                    continue;
                }
                if (!visuals.TryGetValue(item.id, out var visual) || visual.Def != def)
                {
                    if (visual != null)
                        Release(item.id);
                    visual = Acquire(def);
                    visuals[item.id] = visual;
                }
                var placement = item;
                // Older versions allowed these stock fixtures to be moved as floor items.
                if (def.IsWall && string.IsNullOrEmpty(item.wall) && StockCatalog.IsProduct(item.product) &&
                    Placement.SnapToWall(room, new Vector2(item.x, item.z), def.w, out var side, out var along, def.windowWall))
                {
                    placement = LocalLayoutStore.Clone(item);
                    Placement.Wallize(placement, side, along, def);
                }
                visual.Place(placement, room.floorY);
            }
            RefreshAnchors();
            ApplyVisibility(true);
        }

        internal GameObject FindModel(ItemDef definition) => stockModels.TryGetValue(definition.id, out var prefab)
            ? prefab : library?.Find(definition.model);

        private ItemVisual Acquire(ItemDef def)
        {
            if (pool.TryGetValue(def.id, out var stack) && stack.Count > 0)
            {
                var reused = stack.Pop();
                reused.gameObject.SetActive(true);
                return reused;
            }
            var go = new GameObject("Eşya " + def.id);
            go.transform.SetParent(itemRoot, false);
            var visual = go.AddComponent<ItemVisual>();
            visual.Build(def, FindModel(def), proxyMaterial);
            return visual;
        }

        private void Release(string id)
        {
            var visual = visuals[id];
            visuals.Remove(id);
            visual.SetFrame(false, false, FrameValid, FrameInvalid);
            visual.gameObject.SetActive(false);
            if (!pool.TryGetValue(visual.Def.id, out var stack))
                pool[visual.Def.id] = stack = new Stack<ItemVisual>();
            stack.Push(visual);
        }

        private void RefreshAnchors()
        {
            if (House == null || House.cat == null)
                return;
            var points = House.cat.interestPoints;
            points.Clear();
            foreach (var visual in visuals.Values)
                if (visual.Def.anchor != AnchorKind.None && visual.Data != null)
                    points.Add(visual.transform.position);
        }

        private void LateUpdate()
        {
            if (Time.unscaledTime >= nextStoreCheck)
            {
                nextStoreCheck = Time.unscaledTime + 1f;
                var current = LayoutStoreLocator.Get();
                if (current != store)
                    Bind(current);
            }
            ApplyVisibility(false);
        }

        private int lastLevel = -99;

        private void ApplyVisibility(bool force)
        {
            if (House == null)
                return;
            var levelChanged = force || lastLevel != House.ActiveLevel;
            lastLevel = House.ActiveLevel;
            foreach (var visual in visuals.Values)
            {
                var data = visual.Data;
                if (data == null || !levelChanged && !visual.Def.IsWall)
                    continue;
                var room = HouseRoomOf(data.room);
                var visible = room != null && House.IsRoomVisible(room);
                if (visible && visual.Def.IsWall && visual.Def.mountY + visual.Def.h > CutawayWall.SectionHeight &&
                    EditingRig.Current?.Controller?.Active != true)
                {
                    visible = room == House.ActiveRoom &&
                        Placement.TryParseWall(data.wall, out var roomId, out var edge) && roomId == room.id &&
                        Placement.Wall(RoomOf(room.id), edge, out var side) &&
                        CutawayWall.FacesCameraFromInside(House.cameraRig.transform.position, side.a,
                            new Vector3(side.normal.x, 0, side.normal.y));
                }
                visual.SetVisible(visible);
            }
        }

        /// <summary>
        /// Ekran ışınının vurduğu eşya. Üst üste binen kutularda ışına en yakın merkezli (parmağın tam altındaki) eşya seçilir,
        /// böylece büyük bir masanın yanındaki küçük komodin de seçilebilir.
        /// </summary>
        public ItemVisual Pick(Ray ray)
        {
            ItemVisual best = null;
            var score = float.MaxValue;
            foreach (var visual in visuals.Values)
            {
                if (!visual.Visible || !visual.Raycast(ray, out _))
                    continue;
                var center = visual.transform.TransformPoint(visual.LocalBounds.center);
                var offset = Vector3.Cross(ray.direction.normalized, center - ray.origin).magnitude;
                if (offset < score)
                {
                    best = visual;
                    score = offset;
                }
            }
            return best;
        }

        public void SetObstaclesEnabled(bool enabled)
        {
            foreach (var visual in visuals.Values)
                visual.SetObstacle(enabled);
        }
    }
}
