using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;
using Random = UnityEngine.Random;

namespace BizimKedimiz.Arcade3D
{
    /// <summary>
    /// Bir mini oyunun 3B sahnesi: ekran dışında kurulur, kendi kamerasıyla bir RenderTexture'a çizilir ve
    /// arayüzdeki oyun alanına yerleştirilir. Dokunuşlar 3B nesnelere ışın olarak iletilir.
    /// </summary>
    public sealed class ArcadeStage : MonoBehaviour
    {
        public const int Layer = 28;
        private static int nextSlot;
        private static readonly Dictionary<Color, Material> Toon = new();
        private static readonly Dictionary<(Texture, Color), Material> Decals = new();
        private static Texture2D shadow, ring;
        private static readonly int GlowId = Shader.PropertyToID("_Glow");
        private static readonly int GlowColorId = Shader.PropertyToID("_GlowColor");
        private static readonly int ColorId = Shader.PropertyToID("_Color");
        private float kick, kickStart;

        private readonly List<Tween> tweens = new();
        private VisualElement host, overlay;
        private RenderTexture texture;
        private Camera cam;
        private Vector3 focus;
        private float distance = 10, targetDistance = 10;
        private Vector3 targetFocus;
        private Vector2Int size;

        public Camera Camera => cam;
        public Transform Root => transform;
        public event Action<GameObject> Tapped;
        /// <summary>Her karede çağrılır (bekleme animasyonları için).</summary>
        public event Action<float> Ticked;

        private sealed class Tween
        {
            public float Start, Duration;
            public Action<float> Step;
            public Action Done;
            public object Owner;
        }

        /// <summary>Sahneyi kurar; host arayüz öğesi kaldırılınca sahne de silinir.</summary>
        public static ArcadeStage Create(VisualElement host, string name, Vector3 cameraAngles, float fov = 30)
        {
            var go = new GameObject("Mini oyun sahnesi · " + name);
            go.transform.position = new Vector3(4000 + 200 * (nextSlot++ % 8), -2000, 0);
            go.layer = Layer;
            var stage = go.AddComponent<ArcadeStage>();
            stage.host = host;
            var cameraObject = new GameObject("Mini oyun kamerası");
            cameraObject.transform.SetParent(go.transform, false);
            cameraObject.transform.rotation = Quaternion.Euler(cameraAngles);
            stage.cam = cameraObject.AddComponent<Camera>();
            stage.cam.clearFlags = CameraClearFlags.SolidColor;
            stage.cam.backgroundColor = new Color(0, 0, 0, 0);
            stage.cam.cullingMask = 1 << Layer;
            stage.cam.fieldOfView = fov;
            stage.cam.nearClipPlane = .1f;
            stage.cam.farClipPlane = 200;
            stage.cam.allowHDR = false;
            stage.cam.useOcclusionCulling = false;
            stage.cam.depth = -50;
            if (Camera.main != null) Camera.main.cullingMask &= ~(1 << Layer);

            stage.overlay = new VisualElement { name = "arcade-overlay", pickingMode = PickingMode.Ignore };
            stage.overlay.style.position = Position.Absolute;
            stage.overlay.style.left = stage.overlay.style.top = stage.overlay.style.right = stage.overlay.style.bottom = 0;
            host.Add(stage.overlay);
            host.RegisterCallback<GeometryChangedEvent>(_ => stage.Resize());
            host.RegisterCallback<DetachFromPanelEvent>(_ => { if (stage != null) Destroy(stage.gameObject); });
            host.RegisterCallback<PointerDownEvent>(stage.OnPointer);
            return stage;
        }

        private void Resize()
        {
            if (host?.panel == null || host.layout.width < 4 || host.layout.height < 4) return;
            var rootHeight = Mathf.Max(1, host.panel.visualTree.layout.height);
            // Render at 1.5× the on-screen pixels and filter down: smooth edges even where URP MSAA is low.
            var scale = Mathf.Clamp(Screen.height / rootHeight, 1, 3) * 1.5f;
            var wanted = new Vector2Int(Mathf.Clamp(Mathf.RoundToInt(host.layout.width * scale), 64, 2048),
                Mathf.Clamp(Mathf.RoundToInt(host.layout.height * scale), 64, 2048));
            if (texture != null && wanted == size) return;
            size = wanted;
            var old = texture;
            texture = new RenderTexture(size.x, size.y, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB)
            {
                name = "Mini oyun", antiAliasing = 4, useMipMap = true, autoGenerateMips = true, filterMode = FilterMode.Trilinear
            };
            cam.targetTexture = texture;
            cam.aspect = (float)size.x / size.y;
            host.style.backgroundImage = Background.FromRenderTexture(texture);
            if (old != null) { old.Release(); Destroy(old); }
            if (framed) Frame(frameFocus, frameRadius);
            ApplyCamera();
        }

        /// <summary>Kameranın baktığı noktayı ve uzaklığı ayarlar (yumuşak geçiş için smooth).</summary>
        private bool framed;
        private Vector3 frameFocus;
        private float frameRadius;

        public void Frame(Vector3 localFocus, float radius, bool smooth = false)
        {
            framed = true;
            frameFocus = localFocus;
            frameRadius = radius;
            if (texture == null) return;
            targetFocus = transform.position + localFocus;
            var aspect = cam.aspect > 0 ? cam.aspect : .75f;
            var vertical = cam.fieldOfView * Mathf.Deg2Rad / 2;
            var horizontal = Mathf.Atan(Mathf.Tan(vertical) * aspect);
            targetDistance = radius / Mathf.Sin(Mathf.Min(vertical, horizontal));
            if (!smooth || MotionSettings.Reduced)
            {
                focus = targetFocus;
                distance = targetDistance;
            }
            ApplyCamera();
        }

        private void ApplyCamera()
        {
            if (cam == null) return;
            var shake = Vector3.zero;
            if (kick > 0)
            {
                var t = (Time.time - kickStart) / .4f;
                if (t >= 1) kick = 0;
                else
                {
                    var fade = (1 - t) * (1 - t) * kick;
                    shake = cam.transform.right * Mathf.Sin(t * 52) * fade + cam.transform.up * Mathf.Cos(t * 41) * fade * .7f;
                }
            }
            cam.transform.position = focus - cam.transform.forward * distance + shake;
        }

        /// <summary>Kamerayı kısa ve sönümlü sarsar (iniş, isabet).</summary>
        public void Kick(float amount = .05f)
        {
            if (MotionSettings.Reduced) return;
            kick = Mathf.Max(kick, amount);
            kickStart = Time.time;
        }

        private void Update()
        {
            var now = Time.time;
            for (var i = tweens.Count - 1; i >= 0; i--)
            {
                var tween = tweens[i];
                var t = tween.Duration <= 0 ? 1 : Mathf.Clamp01((now - tween.Start) / tween.Duration);
                tween.Step?.Invoke(t);
                if (t < 1) continue;
                tweens.RemoveAt(i);
                tween.Done?.Invoke();
            }
            Ticked?.Invoke(now);
            var k = 1 - Mathf.Exp(-6 * Time.deltaTime);
            focus = Vector3.Lerp(focus, targetFocus, k);
            distance = Mathf.Lerp(distance, targetDistance, k);
            ApplyCamera();
        }

        private void OnDestroy()
        {
            if (texture != null) { texture.Release(); Destroy(texture); }
            overlay?.RemoveFromHierarchy();
        }

        private void OnPointer(PointerDownEvent evt)
        {
            if (cam == null || host.layout.width <= 0) return;
            var viewport = new Vector2(evt.localPosition.x / host.layout.width, 1 - evt.localPosition.y / host.layout.height);
            Physics.SyncTransforms();
            if (Physics.Raycast(cam.ViewportPointToRay(viewport), out var hit, 400, 1 << Layer))
                Tapped?.Invoke(hit.collider.gameObject);
            else Tapped?.Invoke(null);
        }

        // ---------- Animasyon ----------

        public void Animate(float duration, Action<float> step, Action done = null, object owner = null)
        {
            if (owner != null) tweens.RemoveAll(t => t.Owner == owner);
            tweens.Add(new Tween { Start = Time.time, Duration = duration, Step = step, Done = done, Owner = owner });
        }

        public void Delay(float seconds, Action done) => Animate(seconds, null, done);

        public static float EaseOut(float t) => 1 - (1 - t) * (1 - t) * (1 - t);
        public static float EaseInOut(float t) => t < .5f ? 4 * t * t * t : 1 - Mathf.Pow(-2 * t + 2, 3) / 2;
        public static float Back(float t) { const float c = 1.7f; return 1 + (c + 1) * Mathf.Pow(t - 1, 3) + c * Mathf.Pow(t - 1, 2); }

        public void MoveTo(Transform target, Vector3 local, float duration, float arc = 0, Action done = null)
        {
            var from = target.localPosition;
            Animate(duration, t =>
            {
                var e = EaseInOut(t);
                target.localPosition = Vector3.Lerp(from, local, e) + Vector3.up * (arc * 4 * t * (1 - t));
            }, done, target);
        }

        public void Punch(Transform target, float amount = .14f, float duration = .32f)
        {
            if (MotionSettings.Reduced) return;
            var baseScale = target.localScale;
            Animate(duration, t =>
            {
                var s = 1 + Mathf.Sin(t * Mathf.PI) * amount;
                target.localScale = new Vector3(baseScale.x * s, baseScale.y / s, baseScale.z * s);
            }, () => target.localScale = baseScale, ("punch", target));
        }

        public void Shake(Transform target, float amount = .08f)
        {
            if (MotionSettings.Reduced) return;
            var origin = target.localPosition;
            Animate(.35f, t => target.localPosition = origin + Vector3.right * Mathf.Sin(t * 30) * amount * (1 - t),
                () => target.localPosition = origin, ("shake", target));
        }

        /// <summary>Nesneyi ölçek 0'dan esneyerek (isteğe bağlı yukarıdan düşerek) sahneye getirir.</summary>
        public void PopIn(Transform target, float delay, float duration = .42f, float drop = 0)
        {
            if (MotionSettings.Reduced)
            {
                duration = Mathf.Min(duration, .15f);
                drop = 0;
            }
            var baseScale = target.localScale;
            var basePosition = target.localPosition;
            target.localScale = Vector3.zero;
            var total = delay + duration;
            Animate(total, t =>
            {
                if (target == null) return;
                var k = Mathf.Clamp01((t * total - delay) / duration);
                var s = k <= 0 ? 0 : Back(k);
                target.localScale = new Vector3(baseScale.x * s, baseScale.y * Mathf.Lerp(s, 1, .35f) * (k <= 0 ? 0 : 1), baseScale.z * s);
                if (drop != 0) target.localPosition = basePosition + Vector3.up * drop * (1 - EaseOut(k));
            }, () =>
            {
                if (target == null) return;
                target.localScale = baseScale;
                if (drop != 0) target.localPosition = basePosition;
            }, ("pop", target));
        }

        /// <summary>Nesnenin bütün parçalarını kısa süre verilen renge doğru parlatır.</summary>
        public void Glow(Transform target, Color colour, float duration = .55f, float peak = .9f)
        {
            if (target == null) return;
            var renderers = target.GetComponentsInChildren<MeshRenderer>();
            var block = new MaterialPropertyBlock();
            Animate(duration, t =>
            {
                var g = Mathf.Sin(Mathf.Sqrt(t) * Mathf.PI) * peak;
                foreach (var renderer in renderers)
                {
                    if (renderer == null || renderer.sharedMaterial == null || !renderer.sharedMaterial.HasProperty(GlowId)) continue;
                    block.Clear();
                    block.SetFloat(GlowId, g);
                    block.SetColor(GlowColorId, colour);
                    renderer.SetPropertyBlock(block);
                }
            }, () =>
            {
                foreach (var renderer in renderers)
                    if (renderer != null) renderer.SetPropertyBlock(null);
            }, ("glow", target));
        }

        /// <summary>Yüzeyden dışa doğru genişleyip sönen halka (tam isabet, yakalama).</summary>
        public void Ring(Vector3 localPosition, float size, Color colour, float duration = .6f)
        {
            if (MotionSettings.Reduced) return;
            var go = Decal("Halka", null, RingTexture(), colour, localPosition, Vector2.one * size * .3f);
            var renderer = go.GetComponent<MeshRenderer>();
            var block = new MaterialPropertyBlock();
            Animate(duration, t =>
            {
                if (go == null) return;
                var e = EaseOut(t);
                go.transform.localScale = new Vector3(size * (.3f + .9f * e), size * (.3f + .9f * e), 1);
                block.SetColor(ColorId, new Color(colour.r, colour.g, colour.b, colour.a * (1 - t)));
                renderer.SetPropertyBlock(block);
            }, () => { if (go != null) Destroy(go); });
        }

        /// <summary>Yere değen bir nesnenin iki yanından yükselen yumuşak toz bulutları.</summary>
        public void Puff(Vector3 localPosition, float spread, int count = 8, Color? tint = null)
        {
            if (overlay?.panel == null) return;
            count = MotionSettings.Decorations(count);
            var colour = tint ?? new Color(1, .98f, .95f, .9f);
            var origin = ToHost(transform.position + localPosition);
            for (var i = 0; i < count; i++)
            {
                var side = i % 2 == 0 ? 1 : -1;
                var along = new Vector3(side * Random.Range(.5f, 1f) * spread, Random.Range(.05f, .3f), Random.Range(-.3f, .3f));
                var end = ToHost(transform.position + localPosition + along);
                var cloud = new VisualElement { pickingMode = PickingMode.Ignore };
                cloud.style.position = Position.Absolute;
                cloud.style.backgroundImage = ShadowTexture();
                cloud.style.unityBackgroundImageTintColor = colour;
                overlay.Add(cloud);
                var from = Random.Range(10f, 18f);
                var to = Random.Range(30f, 52f);
                Animate(Random.Range(.45f, .7f), t =>
                {
                    var e = EaseOut(t);
                    var size = Mathf.Lerp(from, to, e);
                    var p = Vector2.Lerp(origin, end, e) + Vector2.down * 14 * e;
                    cloud.style.width = cloud.style.height = size;
                    cloud.style.left = p.x - size / 2;
                    cloud.style.top = p.y - size / 2;
                    cloud.style.opacity = (1 - t) * (1 - t);
                }, cloud.RemoveFromHierarchy);
            }
        }

        // ---------- Efektler (arayüz katmanında) ----------

        public Vector2 ToHost(Vector3 world)
        {
            var viewport = cam.WorldToViewportPoint(world);
            return new Vector2(viewport.x * host.layout.width, (1 - viewport.y) * host.layout.height);
        }

        public void Sparkle(Vector3 localPosition, int count = 12, string icon = "star", Color? tint = null)
        {
            if (overlay?.panel == null) return;
            var center = ToHost(transform.position + localPosition);
            var colour = tint ?? new Color(1f, .82f, .35f);
            count = MotionSettings.Decorations(count);
            for (var i = 0; i < count; i++)
            {
                var star = new VisualElement { pickingMode = PickingMode.Ignore };
                star.style.position = Position.Absolute;
                var sizePx = Random.Range(10f, 22f);
                star.style.width = star.style.height = sizePx;
                star.style.backgroundImage = GameMenus.IconTexture("icon-" + icon);
                star.style.unityBackgroundImageTintColor = colour;
                overlay.Add(star);
                var angle = Random.Range(0f, Mathf.PI * 2);
                var reach = Random.Range(40f, 110f);
                var direction = new Vector2(Mathf.Cos(angle), Mathf.Sin(angle) - .4f);
                var spin = Random.Range(-180f, 180f);
                Animate(Random.Range(.55f, .85f), t =>
                {
                    var p = center + direction * reach * EaseOut(t);
                    star.style.left = p.x - sizePx / 2;
                    star.style.top = p.y - sizePx / 2 + 60 * t * t;
                    star.style.opacity = 1 - t * t;
                    star.style.rotate = new Rotate(spin * t);
                }, star.RemoveFromHierarchy);
            }
        }

        /// <summary>"Tam isabet!", "+50" gibi yükselip kaybolan yazı.</summary>
        public void Pop(Vector3 localPosition, string text, string style = "arcade-pop", float duration = 1.1f)
        {
            if (overlay?.panel == null) return;
            var label = new Label(text) { pickingMode = PickingMode.Ignore };
            foreach (var name in style.Split(' ', StringSplitOptions.RemoveEmptyEntries)) label.AddToClassList(name);
            label.style.position = Position.Absolute;
            overlay.Add(label);
            var anchor = ToHost(transform.position + localPosition);
            Animate(duration, t =>
            {
                var w = label.layout.width > 0 ? label.layout.width : 160;
                label.style.left = anchor.x - w / 2;
                label.style.top = anchor.y - 40 - 50 * EaseOut(t);
                var s = t < .18f && !MotionSettings.Reduced ? Back(t / .18f) : 1;
                label.style.scale = new Scale(new Vector3(s, s, 1));
                label.style.opacity = t < .7f ? 1 : 1 - (t - .7f) / .3f;
            }, label.RemoveFromHierarchy);
        }

        // ---------- Nesne kurma ----------

        public static Material ToonMaterial(Color colour, Texture texture = null, float gloss = .55f)
        {
            var key = new Color(colour.r, colour.g, colour.b, gloss);
            if (texture == null && Toon.TryGetValue(key, out var cached) && cached != null) return cached;
            var material = new Material(Shader.Find("BizimKedimiz/ArcadeToon"));
            material.SetColor("_Color", colour);
            material.SetFloat("_Gloss", gloss);
            Color.RGBToHSV(colour, out var h, out var s, out var v);
            material.SetColor("_Shade", Color.HSVToRGB((h + .03f) % 1, Mathf.Min(1, s * 1.12f + .06f), v * .84f));
            if (texture != null) material.SetTexture("_MainTex", texture);
            else Toon[key] = material;
            return material;
        }

        public static Material DecalMaterial(Texture texture, Color colour)
        {
            if (Decals.TryGetValue((texture, colour), out var cached) && cached != null) return cached;
            var material = new Material(Shader.Find("BizimKedimiz/ArcadeDecal"));
            material.SetTexture("_MainTex", texture);
            material.SetColor("_Color", colour);
            return Decals[(texture, colour)] = material;
        }

        public GameObject Box(string name, Transform parent, Vector3 localPosition, Vector3 boxSize, float radius, Color colour,
            bool collider = false, float gloss = .55f, bool contactShadow = false)
        {
            var go = new GameObject(name) { layer = Layer };
            go.transform.SetParent(parent ? parent : transform, false);
            go.transform.localPosition = localPosition;
            go.AddComponent<MeshFilter>().sharedMesh = RoundedBox.Get(boxSize, radius);
            go.AddComponent<MeshRenderer>().sharedMaterial = ToonMaterial(colour, null, gloss);
            if (collider) go.AddComponent<BoxCollider>().size = boxSize;
            // A soft shadow slightly offset away from the key light grounds the piece on the surface below it.
            if (contactShadow)
                Shadow(go.transform, new Vector3(.06f, -boxSize.y / 2 + .005f, .05f), new Vector2(boxSize.x * 1.28f, boxSize.z * 1.28f), .3f);
            return go;
        }

        public GameObject Ball(string name, Transform parent, Vector3 localPosition, float radius, Color colour, Texture texture = null)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            go.name = name;
            go.layer = Layer;
            Destroy(go.GetComponent<Collider>());
            go.transform.SetParent(parent ? parent : transform, false);
            go.transform.localPosition = localPosition;
            go.transform.localScale = Vector3.one * radius * 2;
            go.GetComponent<MeshFilter>().sharedMesh = LitSphere(go.GetComponent<MeshFilter>().sharedMesh);
            go.GetComponent<MeshRenderer>().sharedMaterial = ToonMaterial(colour, texture, .2f);
            return go;
        }

        /// <summary>Bir yüzeye yapışık düz desen (dörtgen). Normal varsayılan olarak yukarı bakar.</summary>
        public GameObject Decal(string name, Transform parent, Texture texture, Color colour, Vector3 localPosition, Vector2 area,
            Quaternion? rotation = null)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Quad);
            go.name = name;
            go.layer = Layer;
            Destroy(go.GetComponent<Collider>());
            go.transform.SetParent(parent ? parent : transform, false);
            go.transform.localPosition = localPosition;
            go.transform.localRotation = rotation ?? Quaternion.Euler(90, 0, 0);
            go.transform.localScale = new Vector3(area.x, area.y, 1);
            go.GetComponent<MeshRenderer>().sharedMaterial = DecalMaterial(texture, colour);
            return go;
        }

        public GameObject Shadow(Transform parent, Vector3 localPosition, Vector2 area, float alpha = .22f) =>
            Decal("Gölge", parent, ShadowTexture(), new Color(.35f, .22f, .35f, alpha), localPosition, area);

        private static Texture2D ShadowTexture()
        {
            if (shadow != null) return shadow;
            const int n = 64;
            shadow = new Texture2D(n, n, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp, name = "Yumuşak gölge" };
            for (var y = 0; y < n; y++)
            for (var x = 0; x < n; x++)
            {
                var d = new Vector2(x - n / 2f + .5f, y - n / 2f + .5f).magnitude / (n / 2f);
                shadow.SetPixel(x, y, new Color(1, 1, 1, Mathf.Clamp01(1 - d) * Mathf.Clamp01(1 - d)));
            }
            shadow.Apply();
            return shadow;
        }

        private static Texture2D RingTexture()
        {
            if (ring != null) return ring;
            const int n = 128;
            ring = new Texture2D(n, n, TextureFormat.RGBA32, true) { wrapMode = TextureWrapMode.Clamp, name = "Halka" };
            for (var y = 0; y < n; y++)
            for (var x = 0; x < n; x++)
            {
                var d = new Vector2(x - n / 2f + .5f, y - n / 2f + .5f).magnitude / (n / 2f);
                var a = Mathf.Clamp01(1 - Mathf.Abs(d - .82f) / .12f);
                ring.SetPixel(x, y, new Color(1, 1, 1, a * a * (3 - 2 * a)));
            }
            ring.Apply();
            return ring;
        }

        private static Mesh litSphere;

        /// <summary>The built-in sphere with baked occlusion colours (darker underneath) for the toon shader.</summary>
        private static Mesh LitSphere(Mesh source)
        {
            if (litSphere != null) return litSphere;
            litSphere = Instantiate(source);
            litSphere.name = "Gölgeli küre";
            var colors = new Color[litSphere.vertexCount];
            var vertices = litSphere.vertices;
            for (var i = 0; i < colors.Length; i++)
            {
                var o = Mathf.Lerp(.55f, 1f, Mathf.SmoothStep(-.5f, .2f, vertices[i].y * 2));
                colors[i] = new Color(o, o, o, 1);
            }
            litSphere.colors = colors;
            return litSphere;
        }

        public static Texture2D Art(string name) => Resources.Load<Texture2D>("ArcadeArt/" + name);
        public static Texture2D IconArt(string name) => GameMenus.IconTexture("icon-" + name);

        public static Color Hex(string hex) => ColorUtility.TryParseHtmlString(hex, out var colour) ? colour : Color.magenta;
    }
}
