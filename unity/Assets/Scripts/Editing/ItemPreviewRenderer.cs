using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace BizimKedimiz.Editing
{
    /// <summary>Katalog simgeleri: modeli ekran dışında küçük bir ortografik kamerayla RenderTexture'a çizer.</summary>
    public sealed class ItemPreviewRenderer : MonoBehaviour
    {
        private const int Size = 160;
        private static readonly Vector3 Stage = new(0, -400, 0);
        private readonly Dictionary<string, RenderTexture> cache = new();
        private Camera cam;
        private Light stageLight;
        private LayoutPresenter presenter;
        private Material proxyMaterial;

        public void Init(LayoutPresenter layoutPresenter)
        {
            presenter = layoutPresenter;
        }

        private void EnsureCamera()
        {
            if (cam != null)
                return;
            var go = new GameObject("Önizleme kamerası");
            go.transform.SetParent(transform, false);
            cam = go.AddComponent<Camera>();
            cam.enabled = false;
            cam.orthographic = true;
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(.97f, .94f, .89f, 1);
            cam.nearClipPlane = .01f;
            cam.farClipPlane = 40;
            cam.cullingMask = ~0;
            cam.allowHDR = false;
            cam.allowMSAA = false;
            cam.useOcclusionCulling = false;
            var lightObject = new GameObject("Önizleme ışığı");
            lightObject.transform.SetParent(transform, false);
            lightObject.transform.SetPositionAndRotation(Stage + Vector3.up * 5, Quaternion.Euler(50, -30, 0));
            stageLight = lightObject.AddComponent<Light>();
            stageLight.type = LightType.Directional;
            stageLight.intensity = .9f;
            stageLight.shadows = LightShadows.None;
            stageLight.enabled = false;
            var lit = Shader.Find("Universal Render Pipeline/Lit");
            proxyMaterial = lit != null ? new Material(lit) : null;
        }

        public Texture Get(ItemDef def)
        {
            if (cache.TryGetValue(def.id, out var cached))
                return cached;
            // Mağaza varyantları temel ürünün modelini paylaşır; yine de renkleri farklı olabilir, ayrı çizilir.
            EnsureCamera();
            var texture = new RenderTexture(Size, Size, 16, RenderTextureFormat.ARGB32) { name = "Önizleme " + def.id, antiAliasing = 1 };
            var holder = new GameObject("Önizleme eşyası");
            holder.transform.SetPositionAndRotation(Stage, Quaternion.identity);
            var visual = holder.AddComponent<ItemVisual>();
            visual.Build(def, presenter.FindModel(def), proxyMaterial);
            var item = new PlacedItem { id = "preview", product = def.id, room = "", color = def.colorable ? def.tint : null };
            visual.SetObstacle(false);
            visual.Place(item, Stage.y);
            foreach (var r in visual.Renderers)
                r.forceRenderingOff = false;

            var bounds = visual.LocalBounds;
            var center = holder.transform.TransformPoint(bounds.center);
            var radius = Mathf.Max(.15f, bounds.extents.magnitude);
            cam.transform.rotation = Quaternion.Euler(28, -150, 0);
            cam.transform.position = center - cam.transform.forward * 10;
            cam.orthographicSize = radius * 1.05f;
            cam.targetTexture = texture;
            stageLight.enabled = true;
            cam.Render();
            stageLight.enabled = false;
            cam.targetTexture = null;
            Destroy(holder);
            cache[def.id] = texture;
            return texture;
        }

        private void OnDestroy()
        {
            foreach (var texture in cache.Values)
                if (texture != null)
                    Destroy(texture);
            if (proxyMaterial != null) Destroy(proxyMaterial);
        }
    }
}
