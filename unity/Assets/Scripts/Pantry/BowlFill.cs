using UnityEngine;

namespace BizimKedimiz.Pantry
{
    public enum BowlKind { Food, Water }

    /// <summary>Mama ya da su kabının içindeki dolgu: boşken görünmez, doluyken mama yığını / su yüzeyi görünür.</summary>
    public sealed class BowlFill : MonoBehaviour
    {
        private static readonly int BaseColor = Shader.PropertyToID("_BaseColor");
        public BowlKind Kind { get; private set; }
        public bool Full { get; private set; }
        public float Level { get; private set; }
        public string Variety { get; private set; }

        private Transform content, cover;
        private Renderer source;
        private Renderer[] renderers;
        private MaterialPropertyBlock block;
        private float goal;

        public static BowlFill Attach(Renderer bowl, BowlKind kind, Material material)
        {
            var fill = bowl.gameObject.AddComponent<BowlFill>();
            fill.source = bowl;
            fill.Build(kind, bowl.bounds, material);
            return fill;
        }

        private void Build(BowlKind kind, Bounds bounds, Material material)
        {
            Kind = kind;
            block = new MaterialPropertyBlock();
            var radius = Mathf.Min(bounds.extents.x, bounds.extents.z) * .66f;
            content = new GameObject(kind == BowlKind.Food ? "Mama" : "Su").transform;
            content.SetParent(transform, true);
            // Kabın ağzının biraz altı: yığın ya da su yüzeyi kenarın üstüne taşmasın.
            var rim = bounds.min.y + bounds.size.y * .8f;
            content.position = new Vector3(bounds.center.x, rim + .004f, bounds.center.z);
            if (kind == BowlKind.Food)
            {
                // Sahnedeki kap modeli tanelerle birlikte gelir; boşken taneleri örten kap içi rengi.
                cover = Part(PrimitiveType.Cylinder, material, Vector3.zero, new Vector3(radius * 2.1f, .003f, radius * 2.1f),
                    new Color(.80f, .50f, .40f));
                cover.SetParent(transform, true);
                cover.name = "Boş kap içi";
                cover.position = new Vector3(bounds.center.x, rim, bounds.center.z);
            }
            if (kind == BowlKind.Water)
            {
                var disc = Part(PrimitiveType.Cylinder, material, new Vector3(0, 0, 0),
                    new Vector3(radius * 2, .004f, radius * 2), new Color(.55f, .78f, .92f));
                disc.name = "Su yüzeyi";
            }
            else
            {
                Part(PrimitiveType.Sphere, material, new Vector3(0, .005f, 0),
                    new Vector3(radius * 2, radius * .8f, radius * 2), Color.white).name = "Yığın";
                var random = new System.Random(7);
                for (var i = 0; i < 14; i++)
                {
                    var angle = (float)(random.NextDouble() * Mathf.PI * 2);
                    var r = (float)random.NextDouble() * radius * .85f;
                    Part(PrimitiveType.Sphere, material, new Vector3(Mathf.Cos(angle) * r, radius * .25f + (float)random.NextDouble() * .012f,
                        Mathf.Sin(angle) * r), Vector3.one * radius * .26f, Color.white).name = "Tane";
                }
            }
            renderers = content.GetComponentsInChildren<Renderer>();
            SetVariety(null, true);
            content.localScale = new Vector3(1, 0, 1);
            content.gameObject.SetActive(false);
        }

        private Transform Part(PrimitiveType type, Material material, Vector3 local, Vector3 size, Color color)
        {
            var go = GameObject.CreatePrimitive(type);
            Destroy(go.GetComponent<Collider>());
            go.transform.SetParent(content, false);
            go.transform.localPosition = local;
            go.transform.localScale = size;
            var renderer = go.GetComponent<Renderer>();
            if (material != null)
                renderer.sharedMaterial = material;
            renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            block.SetColor(BaseColor, color);
            renderer.SetPropertyBlock(block);
            return go.transform;
        }

        /// <summary>Doluluk hedefini değiştirir; dolgu yumuşakça yükselir ya da alçalır.</summary>
        public void SetFull(bool full, string variety = null, Color? tint = null)
        {
            Full = full;
            goal = full ? 1 : 0;
            if (full && tint.HasValue && Kind == BowlKind.Food)
                Tint(tint.Value);
            Variety = full ? variety : null;
        }

        private void Tint(Color color)
        {
            // Mama taneleri çeşit renginin kahveye yaklaştırılmış tonu: mavi ton balığı bile iştah açıcı kalır.
            color = Color.Lerp(color, new Color(.62f, .42f, .24f), .82f);
            foreach (var renderer in renderers)
            {
                var shade = renderer.name == "Tane" ? Color.Lerp(color, new Color(.35f, .22f, .12f), .35f) : color;
                block.SetColor(BaseColor, shade);
                renderer.SetPropertyBlock(block);
            }
        }

        private void SetVariety(string id, bool initial)
        {
            if (initial && Kind == BowlKind.Food)
                Tint(new Color(.78f, .55f, .3f));
        }

        private void LateUpdate()
        {
            if (content == null)
                return;
            if (!Mathf.Approximately(Level, goal))
            {
                Level = Mathf.MoveTowards(Level, goal, Time.unscaledDeltaTime / .6f);
                content.localScale = new Vector3(1, Level, 1);
            }
            // Oda seçimi kabı gizlediğinde dolgusu da gizlenir.
            var shown = source == null || !source.forceRenderingOff;
            var visible = Level > .001f && shown;
            if (content.gameObject.activeSelf != visible)
                content.gameObject.SetActive(visible);
            if (cover != null && cover.gameObject.activeSelf != (shown && Level < .999f))
                cover.gameObject.SetActive(shown && Level < .999f);
        }

        /// <summary>Animasyonu bitirir (test ve ekran görüntüsü).</summary>
        public void Finish()
        {
            Level = goal;
            content.localScale = new Vector3(1, Level, 1);
        }
    }
}
