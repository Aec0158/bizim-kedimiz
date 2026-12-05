using BizimKedimiz.Editing;
using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace BizimKedimiz.Pantry
{
    /// <summary>
    /// Mutfaktaki buzdolabı ya da kiler dolabının "dolap içi" görünümü: kapaklar açılır, raflarda stok paketleri
    /// doluluğa göre görünür, boş ürünün rafı boş kalır. Kapalıyken gizlidir; sahnedeki gerçek mobilya görünür.
    /// </summary>
    public sealed class PantryCabinet : MonoBehaviour
    {
        private const float Wall = .035f;
        private static readonly int BaseColor = Shader.PropertyToID("_BaseColor");
        private static readonly int Emission = Shader.PropertyToID("_EmissionColor");
        private static readonly string[] TypeOrder = { "snack", "dry", "wet", "water", "litter" };

        public string Id { get; private set; }
        public string Title { get; private set; }
        /// <summary>Soğuk ürünler (yaş mama, krema ödül) buzdolabında, kalanlar kiler dolabında durur.</summary>
        public bool Cold { get; private set; }
        public HouseRoom Room { get; private set; }
        public Bounds Bounds
        {
            get
            {
                var bounds = new Bounds(transform.position, Vector3.zero);
                foreach (var x in new[] { -1, 1 })
                foreach (var z in new[] { -1, 1 })
                {
                    var corner = new Vector3(x * width / 2, 0, z * depth / 2);
                    bounds.Encapsulate(transform.TransformPoint(corner));
                    bounds.Encapsulate(transform.TransformPoint(corner + Vector3.up * height));
                }
                return bounds;
            }
        }
        public bool IsOpen { get; private set; }
        public float OpenAmount { get; private set; }
        public int PackCount => contents != null ? contents.childCount : 0;
        public IReadOnlyList<string> StockedVarieties => stocked;

        private readonly List<string> stocked = new();
        private readonly List<(Transform pivot, Quaternion closed, float angle)> doors = new();
        private readonly List<(float y, float depth)> shelves = new();
        private Transform contents;
        private Renderer[] hidden = new Renderer[0];
        private Material material;
        private MaterialPropertyBlock block;
        private Vector2 interior;
        private float width, height, depth;

        public static PantryCabinet Build(HouseRoom room, string id, string title, bool cold, Vector3 floorCenter,
            float yaw, Vector3 size, Color body, Color inside, ItemVisual visual, Material material)
        {
            var go = new GameObject("Dolap " + title);
            go.transform.SetParent(room.transform, true);
            go.transform.SetPositionAndRotation(floorCenter, Quaternion.Euler(0, yaw, 0));
            var cabinet = go.AddComponent<PantryCabinet>();
            cabinet.Setup(room, id, title, cold, size, body, inside, visual, material);
            go.SetActive(false);
            return cabinet;
        }

        private void Setup(HouseRoom room, string id, string title, bool cold, Vector3 size, Color body, Color inside,
            ItemVisual visual, Material shared)
        {
            Room = room;
            Id = id;
            Title = title;
            Cold = cold;
            var hinges = visual.GetComponentsInChildren<Transform>(true)
                .Where(node => cold ? node.name is "DoorUpper" or "DoorLower" : node.name is "DoorL" or "DoorR")
                .ToArray();
            foreach (var hinge in hinges)
            {
                var side = transform.InverseTransformPoint(hinge.position).x;
                doors.Add((hinge, hinge.localRotation, side < 0 ? -105 : 105));
            }
            var legacy = hinges.Length == 0;
            if (legacy) hidden = visual.Renderers;
            material = shared;
            block = new MaterialPropertyBlock();
            width = size.x;
            height = size.y;
            depth = size.z;
            interior = new Vector2(width - Wall * 2, depth - Wall * 2);

            if (legacy) BuildLegacyBody(body, inside);

            var usable = height - Wall * 2;
            var step = usable / 4;
            for (var i = 0; i < 4; i++)
            {
                var y = Wall + step * i;
                if (legacy && i > 0)
                    Box("raf", new Vector3(0, y, Wall / 2), new Vector3(interior.x, .022f, interior.y - Wall), inside);
                shelves.Add((y + (i > 0 ? .011f : 0), interior.y - Wall));
            }
            shelfHeight = step;

            if (legacy && cold)
                AddDoor(new Vector3(-width / 2, 0, depth / 2), width - .01f, height - .06f, -112f, body);
            else if (legacy)
            {
                AddDoor(new Vector3(-width / 2, 0, depth / 2), width / 2 - .005f, height - .04f, -112f, body);
                AddDoor(new Vector3(width / 2, 0, depth / 2), -(width / 2 - .005f), height - .04f, 112f, body);
            }

            contents = new GameObject("Paketler").transform;
            contents.SetParent(transform, false);
        }

        private void BuildLegacyBody(Color body, Color inside)
        {
            Box("sol", new Vector3(-width / 2 + Wall / 2, height / 2, 0), new Vector3(Wall, height, depth), body);
            Box("sağ", new Vector3(width / 2 - Wall / 2, height / 2, 0), new Vector3(Wall, height, depth), body);
            Box("arka", new Vector3(0, height / 2, -depth / 2 + Wall / 2), new Vector3(width, height, Wall), inside);
            Box("tavan", new Vector3(0, height - Wall / 2, 0), new Vector3(width, Wall, depth), body);
            Box("taban", new Vector3(0, Wall / 2, 0), new Vector3(width, Wall, depth), body);

        }

        private float shelfHeight;

        private void AddDoor(Vector3 hinge, float width, float doorHeight, float openAngle, Color color)
        {
            var pivot = new GameObject("Kapak").transform;
            pivot.SetParent(transform, false);
            pivot.localPosition = new Vector3(hinge.x, (height - doorHeight) / 2, hinge.z);
            var panel = Box("kapak", new Vector3(width / 2, doorHeight / 2, .02f), new Vector3(Mathf.Abs(width), doorHeight, .04f),
                color, pivot);
            // Kulp: kapağın serbest kenarında ince bir çubuk.
            Box("kulp", new Vector3(width - Mathf.Sign(width) * .05f, doorHeight * .55f, .055f),
                new Vector3(.025f, doorHeight * .3f, .025f), new Color(.72f, .62f, .4f), pivot);
            doors.Add((pivot, pivot.localRotation, openAngle));
        }

        private Transform Box(string name, Vector3 center, Vector3 size, Color color, Transform parent = null)
        {
            var cube = GameObject.CreatePrimitive(PrimitiveType.Cube);
            cube.name = name;
            Destroy(cube.GetComponent<Collider>());
            var t = cube.transform;
            t.SetParent(parent != null ? parent : transform, false);
            t.localPosition = center;
            t.localScale = size;
            Paint(cube.GetComponent<Renderer>(), color);
            return t;
        }

        private void Paint(Renderer renderer, Color color)
        {
            if (material != null)
                renderer.sharedMaterial = material;
            renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            block.SetColor(BaseColor, color);
            // Dolap içi gölgede kalıp kararmasın: rengin bir kısmı kendi ışığı olarak eklenir.
            block.SetColor(Emission, color * .55f);
            renderer.SetPropertyBlock(block);
        }

        public void SetOpen(bool open)
        {
            if (open == IsOpen)
                return;
            IsOpen = open;
            if (open)
            {
                gameObject.SetActive(true);
                SetHidden(true);
            }
        }

        private void SetHidden(bool value)
        {
            foreach (var renderer in hidden)
                if (renderer != null)
                    renderer.forceRenderingOff = value || renderer.GetComponentInParent<ItemVisual>() is { Visible: false };
        }

        private void Update()
        {
            var goal = IsOpen ? 1f : 0f;
            if (Mathf.Approximately(OpenAmount, goal))
                return;
            OpenAmount = Mathf.MoveTowards(OpenAmount, goal, Time.unscaledDeltaTime / .45f);
            var eased = Mathf.SmoothStep(0, 1, OpenAmount);
            foreach (var (pivot, closed, angle) in doors)
                pivot.localRotation = closed * Quaternion.Euler(0, angle * eased, 0);
            if (!IsOpen && OpenAmount <= 0)
            {
                SetHidden(false);
                gameObject.SetActive(false);
            }
        }

        /// <summary>Açılma animasyonunu bitirir (testler ve ekran görüntüleri için).</summary>
        public void Finish()
        {
            OpenAmount = IsOpen ? 1 : 0;
            foreach (var (pivot, closed, angle) in doors)
                pivot.localRotation = closed * Quaternion.Euler(0, angle * OpenAmount, 0);
            if (!IsOpen)
            {
                SetHidden(false);
                gameObject.SetActive(false);
            }
        }

        public bool Raycast(Ray ray, out float distance) => Bounds.IntersectRay(ray, out distance);

        public bool Holds(PantryVariety variety) => variety.Fridge == Cold;

        /// <summary>Stoktaki her ürün kendi rafında; paket sayısı doluluğa göre artar.</summary>
        public void Refresh(JToken pantry)
        {
            for (var i = contents.childCount - 1; i >= 0; i--)
                Destroy(contents.GetChild(i).gameObject);
            stocked.Clear();
            foreach (var type in TypeOrder)
            {
                var owned = PantryCatalog.Varieties.Where(v => v.Type == type && Holds(v) &&
                    PantryModel.Amount(pantry, v.Id) > 0).ToList();
                if (owned.Count == 0)
                    continue;
                var shelf = ShelfOf(type);
                var cell = interior.x / Mathf.Max(3, owned.Count);
                for (var i = 0; i < owned.Count; i++)
                {
                    var variety = owned[i];
                    stocked.Add(variety.Id);
                    var x = -interior.x / 2 + cell * (i + .5f);
                    Stack(variety, PantryModel.Fill(pantry, variety.Id), shelf, x, cell);
                }
            }
        }

        private int ShelfOf(string type) => Cold
            ? type switch { "snack" => 3, "wet" => 2, _ => 1 }
            : type switch { "snack" => 3, "dry" => 2, "water" => 1, _ => 0 };

        private void Stack(PantryVariety variety, double fill, int shelf, float x, float cell)
        {
            ColorUtility.TryParseHtmlString(variety.Color, out var color);
            var (baseY, shelfDepth) = shelves[shelf];
            var room = shelfHeight - .05f;
            var count = Mathf.Max(1, Mathf.CeilToInt((float)fill * 3));
            var front = shelfDepth / 2 - .05f;
            for (var i = 0; i < count; i++)
            {
                var z = front - i * shelfDepth * .27f;
                switch (variety.Type)
                {
                    case "wet":
                        for (var c = 0; c < count * 2; c++)
                            Piece(PrimitiveType.Cylinder, new Vector3(x - cell * .25f + (c % 3) * cell * .22f, baseY + .03f,
                                front - (c / 3) * .11f), new Vector3(.06f, .03f, .06f), color);
                        i = count;
                        break;
                    case "snack":
                        Piece(PrimitiveType.Cube, new Vector3(x, baseY + .04f, z), new Vector3(Mathf.Min(cell * .6f, .11f), .08f, .07f), color);
                        break;
                    case "water":
                        Piece(PrimitiveType.Cylinder, new Vector3(x, baseY + Mathf.Min(room, .34f) / 2, z),
                            new Vector3(.1f, Mathf.Min(room, .34f) / 2, .1f), color);
                        break;
                    case "litter":
                        Piece(PrimitiveType.Cube, new Vector3(x, baseY + .11f, z), new Vector3(Mathf.Min(cell * .8f, .26f), .22f, .12f), color);
                        break;
                    default:
                        Piece(PrimitiveType.Cube, new Vector3(x, baseY + Mathf.Min(room, .3f) / 2, z),
                            new Vector3(Mathf.Min(cell * .75f, .2f), Mathf.Min(room, .3f), .11f), color);
                        break;
                }
            }
        }

        private void Piece(PrimitiveType type, Vector3 position, Vector3 size, Color color)
        {
            var piece = GameObject.CreatePrimitive(type);
            piece.name = "Paket";
            Destroy(piece.GetComponent<Collider>());
            piece.transform.SetParent(contents, false);
            piece.transform.localPosition = position;
            piece.transform.localScale = size;
            Paint(piece.GetComponent<Renderer>(), color);
        }
    }
}
