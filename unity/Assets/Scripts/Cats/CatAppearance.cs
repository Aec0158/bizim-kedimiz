using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Data;
using Newtonsoft.Json;
using UnityEngine;
using UnityEngine.Rendering;

namespace BizimKedimiz.Cats
{
    public sealed class CatAppearance : MonoBehaviour
    {
        private static readonly Dictionary<string, string> CoatAssets = new()
        {
            ["peach"] = "misket", ["silver"] = "beyaz", ["cocoa"] = "kiremit", ["kara"] = "kara",
            ["sari"] = "sari", ["lavender"] = "lavender", ["galaxy"] = "galaxy", ["golden"] = "golden"
        };

        private readonly Dictionary<string, Transform> rig = new();
        private readonly Dictionary<string, Matrix4x4> restFrames = new();
        private readonly List<GameObject> pieces = new();
        private Dictionary<string, string> mountBones;
        private SkinnedMeshRenderer skin;
        private Material classic, premium;
        private Camera portraitCamera;
        private Light portraitLight;
        private Bounds modelBounds;
        private float modelUnitsPerCatUnit;
        private bool visible = true;
        private MaterialPropertyBlock lightBlock;
        private readonly SphericalHarmonicsL2[] lightSh = new SphericalHarmonicsL2[1];
        private Renderer[] lit = System.Array.Empty<Renderer>();
        private bool litDirty = true;

        /// <summary>
        /// Baked light probes only carry bounce light (the Mixed sun is real time), so a cat standing in shade
        /// reads brown. A hemispheric fill from the period's ambient colours keeps every coat on palette.
        /// </summary>
        public const float FillStrength = .36f;

        public string Character { get; private set; }
        public string Coat { get; private set; }
        public string Accessory { get; private set; }
        public string Signature => CatCatalog.Looks.TryGetValue(Character, out var look) ? look.Signature : "misket_stretch";
        public string Effect => CatCatalog.Looks.TryGetValue(Character, out var look) ? look.Effect : "";
        public Transform Head => rig["Head"];
        public Texture Portrait { get; private set; }
        public Bounds WorldBounds => skin.bounds;
        public Bounds FocusBounds => new(transform.TransformPoint(modelBounds.center), modelBounds.size * transform.lossyScale.x);

        private void Awake()
        {
            skin = GetComponentInChildren<SkinnedMeshRenderer>();
            lightBlock = new MaterialPropertyBlock();
            foreach (var bone in skin.bones)
            {
                rig[bone.name] = bone;
                restFrames[bone.name] = bone.worldToLocalMatrix * transform.localToWorldMatrix;
            }
            // Shared geometry is authored in the scene's Misket rest frame.
            var bounds = skin.sharedMesh.bounds;
            modelBounds = new Bounds(transform.InverseTransformPoint(skin.transform.TransformPoint(bounds.center)), bounds.size);
            modelUnitsPerCatUnit = Mathf.Max(bounds.size.x, bounds.size.y, bounds.size.z) / .95f;
            classic = new Material(skin.sharedMaterial);
            premium = new Material(Resources.Load<Shader>("Cats/CharacterCoat"));
            premium.SetTexture("_Regions", Resources.Load<Texture2D>("Cats/character_regions"));
            premium.SetTexture("_Patterns", Resources.Load<Texture2D>("Cats/character_patterns"));
            mountBones = JsonConvert.DeserializeObject<Dictionary<string, string>>(
                Resources.Load<TextAsset>("Cats/Pieces/Mounts").text);
        }

        public static Vector4 PatternParameters(CatCharacter look) =>
            new(look.Stripes, look.Pattern == "van" ? 1 : 0, look.Pattern == "star" ? 1 : 0,
                look.Pattern == "flowers" ? 1 : 0);

        public void Apply(string character, string coat, string accessory)
        {
            if (Character == character && Coat == coat && Accessory == accessory) return;
            (Character, Coat, Accessory) = (character, coat, accessory);
            foreach (var piece in pieces)
            {
                piece.SetActive(false);
                Destroy(piece);
            }
            pieces.Clear();

            var texture = ReadCoat(CatCatalog.Looks.ContainsKey(character) ? "peach" : coat);
            if (CatCatalog.Looks.TryGetValue(character, out var look))
            {
                premium.SetTexture("_BaseMap", texture);
                premium.SetVector("_Fur", Colour(look.Fur));
                premium.SetVector("_Fur2", Colour(look.Fur2));
                premium.SetVector("_Stripe", Colour(look.Stripe));
                premium.SetVector("_Cream", Colour(look.Cream));
                premium.SetVector("_LeftEye", Colour(look.LeftEye));
                premium.SetVector("_RightEye", Colour(look.RightEye));
                premium.SetVector("_Accent", Colour(look.Accent));
                premium.SetVector("_Mix", PatternParameters(look));
                premium.SetFloat("_Galaxy", look.Pattern == "galaxy" ? 1 : 0);
                skin.sharedMaterial = premium;
                foreach (var piece in look.Costume)
                {
                    if (!mountBones.TryGetValue(piece, out var bone) || string.IsNullOrEmpty(bone)) continue;
                    if (bone == "Head" && accessory is "bow" or "crown" or "flowerCrown") continue;
                    Equip(piece, bone);
                }
            }
            else
            {
                classic.mainTexture = texture;
                skin.sharedMaterial = classic;
            }
            if (accessory == "crown+bow")
            {
                Equip("bow", "Head");
                Equip("crown", "Head");
            }
            else if (accessory != "none") Equip(accessory, "Head");
            SetVisible(visible);
            litDirty = true;
        }

        private static Texture2D ReadCoat(string id) =>
            Resources.Load<Texture2D>("Cats/" + CoatAssets.GetValueOrDefault(id, "misket") + "_animal_cat_albedo");

        public static Color Colour(string hex) => ColorUtility.TryParseHtmlString(hex, out var colour) ? colour : Color.white;

        private void Equip(string id, string mount)
        {
            var asset = Resources.Load<GameObject>("Cats/Pieces/" + id);
            if (asset == null) return;
            if (mount == "skin")
            {
                var source = asset.GetComponentInChildren<SkinnedMeshRenderer>();
                if (source == null) return;
                var shell = new GameObject(id);
                shell.transform.SetParent(skin.transform, false);
                var renderer = shell.AddComponent<SkinnedMeshRenderer>();
                renderer.sharedMesh = source.sharedMesh;
                renderer.sharedMaterials = source.sharedMaterials;
                renderer.bones = source.bones.Select(bone => rig.GetValueOrDefault(bone.name)).ToArray();
                renderer.rootBone = rig.GetValueOrDefault(source.rootBone != null ? source.rootBone.name : "Root");
                renderer.localBounds = skin.localBounds;
                renderer.updateWhenOffscreen = true;
                pieces.Add(shell);
                return;
            }
            if (!rig.TryGetValue(mount, out var bone)) return;
            var piece = Instantiate(asset, bone, false);
            piece.name = id;
            var rest = restFrames[mount];
            // Godot authors rigid pieces on a .95-unit rig centered on the floor;
            // Unity keeps the original glTF rig dimensions and pivot.
            var target = new Vector3(modelBounds.center.x, modelBounds.min.y, modelBounds.center.z);
            if (id is "bow" or "crown")
            {
                var origin = rest.inverse.MultiplyPoint3x4(Vector3.zero);
                target = origin + modelUnitsPerCatUnit *
                    (id == "bow" ? new Vector3(-.20f,.29f,.02f) : new Vector3(0,.44f,0));
            }
            piece.transform.SetLocalPositionAndRotation(rest.MultiplyPoint3x4(target), rest.rotation);
            piece.transform.localScale = rest.lossyScale * modelUnitsPerCatUnit;
            pieces.Add(piece);
        }

        public GameObject SignatureProp(string id)
        {
            var asset = Resources.Load<GameObject>("Cats/Pieces/" + id);
            if (asset == null) return null;
            var prop = Instantiate(asset, transform, false);
            prop.transform.localPosition = new Vector3(modelBounds.center.x, modelBounds.min.y, modelBounds.center.z);
            prop.transform.localScale *= modelUnitsPerCatUnit;
            return prop;
        }

        private void LateUpdate() => ApplyFill();

        /// <summary>Spherical harmonics for the current spot: baked probes plus the ambient fill.</summary>
        public SphericalHarmonicsL2 FillProbe()
        {
            LightProbes.GetInterpolatedProbe(skin.bounds.center, skin, out var probe);
            var sky = RenderSettings.ambientSkyColor.linear * FillStrength;
            var ground = RenderSettings.ambientGroundColor.linear * FillStrength;
            probe.AddAmbientLight((sky + ground) * .5f);
            probe.AddDirectionalLight(Vector3.up, (sky - ground) * .5f, 1);
            return probe;
        }

        private void ApplyFill()
        {
            if (skin == null || lightBlock == null) return;
            if (litDirty)
            {
                litDirty = false;
                lit = pieces.SelectMany(piece => piece.GetComponentsInChildren<Renderer>()).Append(skin).ToArray();
                foreach (var renderer in lit) renderer.lightProbeUsage = LightProbeUsage.CustomProvided;
            }
            lightSh[0] = FillProbe();
            lightBlock.Clear();
            lightBlock.CopySHCoefficientArraysFrom(lightSh);
            foreach (var renderer in lit)
                if (renderer != null) renderer.SetPropertyBlock(lightBlock);
        }

        public void SetVisible(bool value)
        {
            visible = value;
            foreach (var piece in pieces)
                foreach (var renderer in piece.GetComponentsInChildren<Renderer>())
                    renderer.forceRenderingOff = !visible;
        }

        public void Wink(float value) => premium.SetFloat("_Wink", value);

        public void RenderPortrait(Renderer[] props)
        {
            const int layer = 29;
            if (portraitCamera == null)
            {
                var stage = new GameObject("Kedi portresi");
                stage.transform.SetParent(transform, false);
                portraitCamera = stage.AddComponent<Camera>();
                portraitCamera.enabled = false;
                portraitCamera.clearFlags = CameraClearFlags.SolidColor;
                portraitCamera.backgroundColor = Colour("#E9D8C1");
                portraitCamera.cullingMask = 1 << layer;
                portraitCamera.orthographic = true;
                portraitCamera.allowHDR = false;
                portraitCamera.allowMSAA = false;
                portraitCamera.useOcclusionCulling = false;
                portraitCamera.nearClipPlane = .02f;
                portraitCamera.farClipPlane = 5;
                portraitCamera.targetTexture = new RenderTexture(768, 768, 24, RenderTextureFormat.ARGB32) { name = "Kedi portresi" };
                Portrait = portraitCamera.targetTexture;
                var fill = new GameObject("Portre ışığı");
                fill.transform.SetParent(stage.transform, false);
                portraitLight = fill.AddComponent<Light>();
                portraitLight.type = LightType.Directional;
                portraitLight.cullingMask = 1 << layer;
                portraitLight.intensity = .65f;
                portraitLight.enabled = false;
            }
            ApplyFill();
            var bounds = FocusBounds;
            var direction = (transform.forward + transform.right * .32f + Vector3.up * .29f).normalized;
            var center = bounds.center + Vector3.up * bounds.extents.y * .12f;
            portraitCamera.transform.SetPositionAndRotation(center + direction * 2, Quaternion.LookRotation(-direction));
            portraitCamera.orthographicSize = Mathf.Max(bounds.extents.magnitude * .79f, .28f);
            portraitLight.transform.rotation = portraitCamera.transform.rotation * Quaternion.Euler(25, -25, 0);

            var models = pieces.SelectMany(piece => piece.GetComponentsInChildren<Renderer>()).Append(skin).Concat(props)
                .Select(renderer => (renderer, renderer.gameObject.layer, renderer.forceRenderingOff)).ToArray();
            try
            {
                foreach (var (renderer, _, _) in models)
                {
                    renderer.gameObject.layer = layer;
                    renderer.forceRenderingOff = false;
                }
                portraitLight.enabled = true;
                portraitCamera.Render();
            }
            finally
            {
                portraitLight.enabled = false;
                foreach (var (renderer, previousLayer, hidden) in models)
                {
                    renderer.gameObject.layer = previousLayer;
                    renderer.forceRenderingOff = hidden;
                }
            }
        }

        private void OnDestroy()
        {
            if (Portrait != null) Destroy(Portrait);
            Destroy(classic);
            Destroy(premium);
        }
    }
}
