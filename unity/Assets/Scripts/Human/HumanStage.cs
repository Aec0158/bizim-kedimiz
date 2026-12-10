using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz.Human
{
    /// <summary>
    /// Karakter düzenleyicideki canlı önizleme: karakter ekran dışında kendi kamerası ve ışıklarıyla bir
    /// RenderTexture'a çizilir; sürükleyince döner, "yüz" görünümünde kameraya yaklaşır.
    /// </summary>
    public sealed class HumanStage : MonoBehaviour
    {
        public const int Layer = 27;
        private VisualElement host;
        private RenderTexture texture;
        private Camera cam;
        private HumanAvatar avatar;
        private float yaw = 0, targetYaw = 0, zoom, targetZoom;
        private Vector2 dragStart;
        private bool dragging;
        private float dragYaw;

        public HumanAvatar Avatar => avatar;
        public bool FaceView => targetZoom > 0.5f;

        public static HumanStage Create(VisualElement host)
        {
            var go = new GameObject("Karakter önizleme");
            go.transform.position = new Vector3(-3000, -2000, 0);
            var stage = go.AddComponent<HumanStage>();
            stage.host = host;
            var camGo = new GameObject("Karakter kamerası");
            camGo.transform.SetParent(go.transform, false);
            stage.cam = camGo.AddComponent<Camera>();
            stage.cam.clearFlags = CameraClearFlags.SolidColor;
            stage.cam.backgroundColor = new Color(0, 0, 0, 0);
            stage.cam.cullingMask = 1 << Layer;
            stage.cam.fieldOfView = 24;
            stage.cam.nearClipPlane = 0.05f;
            stage.cam.farClipPlane = 30;
            stage.cam.depth = -40;
            if (Camera.main != null) Camera.main.cullingMask &= ~(1 << Layer);

            void Lamp(Vector3 position, Color color, float intensity, float range)
            {
                var lightGo = new GameObject("Işık");
                lightGo.transform.SetParent(go.transform, false);
                lightGo.transform.localPosition = position;
                var light = lightGo.AddComponent<Light>();
                light.type = LightType.Point;
                light.color = color;
                light.intensity = intensity;
                light.range = range;
                light.cullingMask = 1 << Layer;
            }
            Lamp(new Vector3(-1.6f, 2.4f, 2.6f), new Color(1, 0.94f, 0.86f), 9, 9);
            Lamp(new Vector3(2.2f, 1.4f, 2.2f), new Color(0.78f, 0.85f, 1), 4, 9);
            Lamp(new Vector3(0.4f, 2.2f, -2.4f), new Color(1, 0.9f, 0.85f), 5, 8);

            host.RegisterCallback<GeometryChangedEvent>(_ => stage.Resize());
            host.RegisterCallback<DetachFromPanelEvent>(_ => { if (stage != null) Destroy(stage.gameObject); });
            host.RegisterCallback<PointerDownEvent>(e =>
            {
                stage.dragging = true;
                stage.dragStart = e.position;
                stage.dragYaw = stage.targetYaw;
                host.CapturePointer(e.pointerId);
            });
            host.RegisterCallback<PointerMoveEvent>(e =>
            {
                if (!stage.dragging) return;
                stage.targetYaw = stage.dragYaw + (e.position.x - stage.dragStart.x) * 0.6f;
            });
            host.RegisterCallback<PointerUpEvent>(e =>
            {
                stage.dragging = false;
                host.ReleasePointer(e.pointerId);
            });
            return stage;
        }

        public void Show(HumanLook look)
        {
            if (avatar == null)
            {
                avatar = HumanAvatar.Create(look, transform, "Önizleme karakteri");
            }
            else avatar.Build(look);
            avatar.SetLayer(Layer);
        }

        public void SetFace(bool face) => targetZoom = face ? 1 : 0;
        public void Spin(float degrees) => targetYaw += degrees;
        public void Wave() => avatar?.GetComponent<HumanMotion>()?.Wave();

        private void Resize()
        {
            if (host?.panel == null || host.layout.width < 4 || host.layout.height < 4) return;
            var scale = Mathf.Clamp(Screen.height / Mathf.Max(1, host.panel.visualTree.layout.height), 1, 3) * 1.25f;
            var width = Mathf.RoundToInt(host.layout.width * scale);
            var height = Mathf.RoundToInt(host.layout.height * scale);
            if (texture != null && texture.width == width && texture.height == height) return;
            if (texture != null) { cam.targetTexture = null; texture.Release(); Destroy(texture); }
            texture = new RenderTexture(width, height, 24, RenderTextureFormat.ARGB32) { name = "Karakter önizleme", antiAliasing = 4 };
            cam.targetTexture = texture;
            cam.aspect = (float)width / height;
            host.style.backgroundImage = Background.FromRenderTexture(texture);
        }

        private void LateUpdate()
        {
            if (texture == null) Resize();
            if (avatar == null || cam == null) return;
            yaw = Mathf.LerpAngle(yaw, targetYaw, Time.deltaTime * 10);
            zoom = Mathf.Lerp(zoom, targetZoom, Time.deltaTime * 6);
            avatar.transform.localRotation = Quaternion.Euler(0, yaw, 0);

            var height = Mathf.Max(1.2f, avatar.HeightMeters);
            var headY = avatar.HeadPosition.y > 0.5f ? avatar.HeadPosition.y - 0.1f : height * 0.92f;
            // Tam boy: bütün vücut sığsın; yüz: yalnız baş ve omuzlar.
            var bodyFocus = new Vector3(0, height * 0.5f, 0);
            var faceFocus = new Vector3(0, headY, 0);
            var aspect = Mathf.Max(0.3f, cam.aspect);
            var bodyDistance = height * 0.62f / Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad) / Mathf.Min(1, aspect * 1.6f);
            var faceDistance = 0.95f / Mathf.Min(1, aspect * 1.3f);
            var focus = Vector3.Lerp(bodyFocus, faceFocus, zoom);
            var distance = Mathf.Lerp(bodyDistance, faceDistance, zoom);
            cam.transform.localPosition = focus + new Vector3(0, Mathf.Lerp(0.1f, 0.02f, zoom), distance);
            cam.transform.LookAt(transform.TransformPoint(focus));
            avatar.GetComponent<HumanMotion>()?.LookAt(cam.transform.position);
        }

        private void OnDestroy()
        {
            if (texture != null) { texture.Release(); Destroy(texture); }
        }
    }
}
