using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Animations;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace BizimKedimiz.Editor
{
    public static partial class RoomAuthoring
    {
        private const string Room = "Assets/Scenes/Room.unity";
        private const string Art = "Assets/Art/Room";
        private static Transform architecture;

        public static void Generate()
        {
            BlenderKitV2.Prepare();
            if (!AssetDatabase.IsValidFolder(Art))
                AssetDatabase.CreateFolder("Assets/Art", "Room");
            ConfigureTextures();
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            architecture = new GameObject("Architecture").transform;

            Material("FloorOak", "FFFFFF", .45f, "FloorOak", .65f);
            Material("Plaster", "FFFFFF", .10f, "Plaster", .30f);
            Material("Walnut", "7A5236", .30f);
            Material("Terracotta", "C16556", .09f, "Linen", .75f);
            Material("Linen", "E6DCC7", .10f, "Linen", .60f);
            Material("Moss", "799369", .32f);
            Material("Porcelain", "DBD4BF", .70f);
            Material("Brass", "BA9B5B", .65f, metal: 1);
            Material("Sage", "9DB08C", .09f, "Linen", .75f);
            Material("Teddy", "C9A06E", .10f, "Linen", .75f);
            Material("YarnOchre", "F2B866", .12f, "Linen", .75f);
            var furniture = new GameObject("Furniture").transform;
            furniture.SetParent(architecture);
            Place(furniture, "sofa", "Terracotta kanepe", new(-1.63f, 0, -2.31f), 0, Vector3.one);
            Place(furniture, "table", "Yuvarlak sehpa", new(-.77f, .041f, -.84f), 20, Vector3.one);
            Place(furniture, "lamp", "Pirinç lambader", new(-2.68f, 0, -1.58f), 0, Vector3.one);
            Place(furniture, "plant", "Monstera", new(-2.49f, 0, 1.42f), 30, Vector3.one);
            Place(furniture, "cushion", "Misket'in yatağı", new(1.04f, .04f, -.23f), 5, Vector3.one);
            Place(furniture, "candle_set", "Çay tepsisi", new(-.64f, .493f, -.83f), -20, Vector3.one);
            Place(furniture, "book_stack", "Kitaplar", new(-1.03f, .493f, -.86f), 24, Vector3.one);
            Place(furniture, "painting", "Duvar tablosu", new(-1.53f, 1.28f, -2.976f), 0, Vector3.one);
            Place(furniture, "painting", "Küçük duvar tablosu", new(-.77f, 1.42f, -2.976f), 0, Vector3.one);
            Place(furniture, "shelf", "Kitaplık", new(1.87f, 0, -2.81f), 0, Vector3.one);
            Place(furniture, "side_table", "Yan sehpa", new(.96f, 0, -2.69f), 8, Vector3.one);
            Place(furniture, "tableLamp", "Masa lambası", new(.96f, .583f, -2.69f), 0, Vector3.one);
            Place(furniture, "wallShelf", "Duvar rafı", new(2.38f, 1.42f, -2.9f), 0, Vector3.one);
            Place(furniture, "chair", "Sage berjer", new(2.3f, 0, -.85f), -52, Vector3.one);
            Place(furniture, "snake_plant", "Paşa kılıcı", new(2.74f, 0, -1.74f), 20, Vector3.one);
            Place(furniture, "pillow_square", "Kanepe yastıkları", new(-2.28f, .42f, -2.45f), 12, Vector3.one);
            Place(furniture, "pouf", "Yer minderi", new(1.72f, .04f, .78f), 20, Vector3.one);
            Place(furniture, "teddy_bear", "Peluş ayı", new(-.5f, .04f, 1.0f), 160, Vector3.one);
            Toys(furniture);
            CreateCat();
            CreateLighting();
            CreateCamera();
            CreateVolume();
            new VillaBuilder().Build(architecture);

            EditorSceneManager.SaveScene(scene, Room);
            EditorBuildSettings.scenes = new[]
            {
                new EditorBuildSettingsScene("Assets/Scenes/Boot.unity", true),
                new EditorBuildSettingsScene(Room, true)
            };
            AssetDatabase.SaveAssets();
        }

        private static Color ColorOf(string rgb)
        {
            if (!ColorUtility.TryParseHtmlString("#" + rgb, out var color))
                throw new ArgumentException(rgb);
            return color;
        }

        private static T Store<T>(T asset, string path) where T : UnityEngine.Object
        {
            var existing = AssetDatabase.LoadAssetAtPath<T>(path);
            if (existing == null)
            {
                AssetDatabase.CreateAsset(asset, path);
                return asset;
            }
            EditorUtility.CopySerialized(asset, existing);
            EditorUtility.SetDirty(existing);
            UnityEngine.Object.DestroyImmediate(asset);
            return existing;
        }

        private static Material Material(string name, string rgb, float smoothness, string texture = null,
            float normalScale = 1, float metal = 0, string shader = "Universal Render Pipeline/Lit")
        {
            var material = new Material(Shader.Find(shader)) { name = "M_" + name };
            material.SetColor("_BaseColor", ColorOf(rgb));
            if (material.HasProperty("_Smoothness"))
            {
                material.SetFloat("_Smoothness", smoothness);
                material.SetFloat("_Metallic", metal);
            }
            if (texture != null)
            {
                material.mainTexture = Texture(texture, "A");
                var normal = Texture(texture, "N");
                if (normal != null)
                {
                    material.SetTexture("_BumpMap", normal);
                    material.SetFloat("_BumpScale", normalScale);
                    material.EnableKeyword("_NORMALMAP");
                }
            }
            return Store(material, $"{Art}/{material.name}.mat");
        }

        private static Texture2D Texture(string name, string channel, string extension = "jpg") =>
            AssetDatabase.LoadAssetAtPath<Texture2D>($"Assets/Art/Textures/T_{name}_{channel}.{extension}");

        private static void ConfigureTextures()
        {
            foreach (var path in Directory.GetFiles("Assets/Art/Textures", "*.jpg")
                         .Concat(Directory.GetFiles("Assets/Art/Textures", "*.png")))
            {
                var importer = (TextureImporter)AssetImporter.GetAtPath(path);
                var normal = path.EndsWith("_N.jpg", StringComparison.Ordinal);
                var contact = path.Contains("Contact");
                importer.textureType = normal ? TextureImporterType.NormalMap : TextureImporterType.Default;
                importer.wrapMode = contact || path.Contains("WindowSky") ? TextureWrapMode.Clamp : TextureWrapMode.Repeat;
                importer.mipmapEnabled = true;
                importer.maxTextureSize = 1024;
                importer.filterMode = contact ? FilterMode.Bilinear : FilterMode.Trilinear;
                importer.anisoLevel = path.Contains("FloorOak") || path.Contains("Plaster") ? 8 : 2;
                importer.SetPlatformTextureSettings(new TextureImporterPlatformSettings
                {
                    name = "Android",
                    overridden = true,
                    maxTextureSize = 1024,
                    format = normal ? TextureImporterFormat.ASTC_5x5 :
                        path.Contains("Misket") ? TextureImporterFormat.ASTC_4x4 : TextureImporterFormat.ASTC_5x5
                });
                importer.SaveAndReimport();
            }
        }

        private static MeshRenderer Quad(string name, Vector3 position, Vector3 rotation, Vector2 size, Material material)
        {
            var gameObject = GameObject.CreatePrimitive(PrimitiveType.Quad);
            UnityEngine.Object.DestroyImmediate(gameObject.GetComponent<Collider>());
            gameObject.name = name;
            gameObject.transform.SetPositionAndRotation(position, Quaternion.Euler(rotation));
            gameObject.transform.localScale = new Vector3(size.x, size.y, 1);
            var renderer = gameObject.GetComponent<MeshRenderer>();
            renderer.sharedMaterial = material;
            return renderer;
        }

        private static void Box(string name, Vector3 position, Vector3 size, Material material, float bevel = .005f)
        {
            var gameObject = new GameObject(name);
            gameObject.transform.SetParent(architecture, false);
            gameObject.transform.localPosition = position;
            var file = $"{Art}/SM_Box_{size.x:F3}_{size.y:F3}_{size.z:F3}_{bevel:F3}.asset".Replace(',', '.');
            var mesh = AssetDatabase.LoadAssetAtPath<Mesh>(file);
            if (mesh == null)
            {
                mesh = BeveledBox(size, bevel);
                Unwrapping.GenerateSecondaryUVSet(mesh);
                AssetDatabase.CreateAsset(mesh, file);
            }
            gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
            gameObject.AddComponent<MeshRenderer>().sharedMaterial = material;
            GameObjectUtility.SetStaticEditorFlags(gameObject, StaticEditorFlags.ContributeGI | StaticEditorFlags.BatchingStatic);
        }

        // Six grids share the analytical normals of a rounded box. The large plane
        // stays flat, with two samples on each bevel to catch glancing light.
        private static Mesh BeveledBox(Vector3 size, float radius)
        {
            var vertices = new List<Vector3>();
            var normals = new List<Vector3>();
            var uvs = new List<Vector2>();
            var triangles = new List<int>();
            var half = size * .5f;
            var core = half - radius * Vector3.one;
            foreach (var normal in new[] { Vector3.right, Vector3.left, Vector3.up, Vector3.down, Vector3.forward, Vector3.back })
            {
                var u = Vector3.Cross(Mathf.Abs(normal.y) > .5f ? Vector3.forward : Vector3.up, normal);
                var v = Vector3.Cross(normal, u);
                var hu = Mathf.Abs(Vector3.Dot(u, half));
                var hv = Mathf.Abs(Vector3.Dot(v, half));
                var us = new[] { -hu, -hu + radius * .5f, -hu + radius, hu - radius, hu - radius * .5f, hu };
                var vs = new[] { -hv, -hv + radius * .5f, -hv + radius, hv - radius, hv - radius * .5f, hv };
                var start = vertices.Count;
                for (var y = 0; y < vs.Length; y++)
                for (var x = 0; x < us.Length; x++)
                {
                    var point = normal * Mathf.Abs(Vector3.Dot(normal, half)) + u * us[x] + v * vs[y];
                    var anchor = new Vector3(Mathf.Clamp(point.x, -core.x, core.x),
                        Mathf.Clamp(point.y, -core.y, core.y), Mathf.Clamp(point.z, -core.z, core.z));
                    var roundedNormal = (point - anchor).normalized;
                    vertices.Add(anchor + radius * roundedNormal);
                    normals.Add(roundedNormal);
                    uvs.Add(new Vector2(us[x], vs[y]) * .5f);
                    if (x == 0 || y == 0)
                        continue;
                    var i = start + y * us.Length + x;
                    triangles.AddRange(new[] { i - us.Length - 1, i - us.Length, i, i - us.Length - 1, i, i - 1 });
                }
            }
            var mesh = new Mesh { name = "SM_BeveledBox" };
            mesh.SetVertices(vertices);
            mesh.SetNormals(normals);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(triangles, 0);
            mesh.RecalculateTangents();
            return mesh;
        }

        private static void Toys(Transform parent)
        {
            Place(parent, "yarn_ball", "Yün yumağı", new(.95f, .04f, .98f), 0, Vector3.one);
            Place(parent, "yarn_ball", "Küçük yün yumağı", new(-.1f, .04f, 1.18f), 25, Vector3.one * .76f);
            Place(parent, "yarn_ball", "Küçük yün yumağı 2", new(.62f, .04f, 1.22f), 50, Vector3.one * .76f);
            Place(parent, "scratchingPost", "Tırmalama direği", new(2.4f, 0, .55f), 0, Vector3.one * .5f);
        }

        private static void Place(Transform parent, string asset, string name, Vector3 position, float yaw,
            Vector3 scale)
        {
            var model = UnityEngine.Object.Instantiate(BlenderKitV2.Find(asset), parent, false);
            model.name = name;
            model.transform.SetLocalPositionAndRotation(position, Quaternion.Euler(0, yaw, 0));
            model.transform.localScale = scale;
        }

        private static void CreateCat()
        {
            const string path = "Assets/Art/Cat/misket.glb";
            var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(path);
            var cat = (GameObject)PrefabUtility.InstantiatePrefab(prefab);
            cat.name = "Misket";
            cat.transform.SetPositionAndRotation(new Vector3(.25f, .041f, .62f), Quaternion.Euler(0, 35, 0));
            cat.transform.localScale = Vector3.one * .8f;
            CreateCatAnimator(cat, path);

            var fur = Material("Misket", "FFFFFF", .23f);
            var skin = cat.GetComponentInChildren<SkinnedMeshRenderer>();
            fur.mainTexture = Texture("Misket", "A", "png") ?? skin.sharedMaterial.mainTexture;
            EditorUtility.SetDirty(fur);
            skin.sharedMaterial = fur;

            var contact = Material("Contact", "FFFFFF", 0, shader: "Universal Render Pipeline/Unlit");
            contact.mainTexture = Texture("Contact", "A", "png");
            contact.SetFloat("_Surface", 1);
            contact.SetFloat("_SrcBlend", (float)BlendMode.SrcAlpha);
            contact.SetFloat("_DstBlend", (float)BlendMode.OneMinusSrcAlpha);
            contact.SetFloat("_ZWrite", 0);
            contact.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            contact.SetOverrideTag("RenderType", "Transparent");
            contact.renderQueue = (int)RenderQueue.Transparent;
            contact.SetShaderPassEnabled("ShadowCaster", false);
            EditorUtility.SetDirty(contact);
            var shadow = Quad("Misket temas gölgesi", new(.25f, .043f, .62f), new(90, 35, 0), new(.55f, .66f), contact);
            shadow.shadowCastingMode = ShadowCastingMode.Off;
        }

        private static void CreateLighting()
        {
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = ColorOf("EDE6DA");
            RenderSettings.ambientEquatorColor = ColorOf("E0CDB2");
            RenderSettings.ambientGroundColor = ColorOf("9C846C");
            RenderSettings.reflectionIntensity = .75f;

            var light = new GameObject("Pencereden gün ışığı").AddComponent<Light>();
            light.type = LightType.Directional;
            light.transform.rotation = Quaternion.Euler(44, 128, 0);
            light.useColorTemperature = true;
            light.colorTemperature = 5200;
            light.intensity = 1.1f;
            light.shadows = LightShadows.Soft;
            light.shadowStrength = .75f;
            light.shadowBias = 1;
            light.shadowNormalBias = .5f;
            light.lightmapBakeType = LightmapBakeType.Mixed;
            RenderSettings.sun = light;

            var probes = new GameObject("Oda ışık probları").AddComponent<LightProbeGroup>();
            var points = new List<Vector3>();
            foreach (var height in new[] { .3f, 1f })
                for (var x = -2.625f; x < 3; x += .75f)
                for (var z = -2.625f; z < 3; z += .75f)
                    points.Add(new Vector3(x, height, z));
            points.AddRange(new[] { new Vector3(-2.85f, 1.6f, -1.8f), new Vector3(-2.85f, 1.6f, -.4f) });
            probes.probePositions = points.ToArray();

            var reflection = new GameObject("Oda yansıması").AddComponent<ReflectionProbe>();
            reflection.transform.position = new Vector3(0, 1.45f, 0);
            reflection.size = new Vector3(6, 2.9f, 6);
            reflection.mode = ReflectionProbeMode.Baked;
            reflection.resolution = 128;
            reflection.boxProjection = true;
            reflection.clearFlags = ReflectionProbeClearFlags.SolidColor;
            reflection.backgroundColor = ColorOf("E8D9C4");

            var settings = new LightingSettings
            {
                name = "RoomLighting",
                lightmapper = LightingSettings.Lightmapper.ProgressiveCPU,
                realtimeGI = false,
                bakedGI = true,
                mixedBakeMode = MixedLightingMode.IndirectOnly,
                lightmapResolution = 24,
                indirectResolution = 2,
                lightmapMaxSize = 1024,
                ao = true,
                aoMaxDistance = .5f,
                aoExponentIndirect = 1,
                aoExponentDirect = .3f,
                directSampleCount = 32,
                indirectSampleCount = 128,
                environmentSampleCount = 64,
                lightmapCompression = LightmapCompression.NormalQuality
            };
            Lightmapping.lightingSettings = Store(settings, $"{Art}/RoomLighting.lighting");
        }

        private static void CreateCamera()
        {
            var camera = new GameObject("Oda kamerası").AddComponent<Camera>();
            camera.tag = "MainCamera";
            camera.fieldOfView = 30;
            camera.nearClipPlane = .1f;
            camera.farClipPlane = 40;
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = ColorOf("E8D9C4");
            camera.allowHDR = true;
            camera.allowMSAA = true;
            camera.GetUniversalAdditionalCameraData().renderPostProcessing = true;
            var controller = camera.gameObject.AddComponent<RoomCameraController>();
            controller.cat = GameObject.Find("Misket")?.transform;
            controller.SnapTo(controller.defaultYaw, controller.defaultPitch, controller.defaultDistance, controller.defaultTarget);
            camera.gameObject.AddComponent<AudioListener>();
        }

        private static void CreateVolume()
        {
            var volume = new GameObject("Gündüz post-process").AddComponent<Volume>();
            volume.isGlobal = true;
            var profilePath = $"{Art}/RoomDay.asset";
            var profile = AssetDatabase.LoadAssetAtPath<VolumeProfile>(profilePath);
            if (profile != null)
            {
                volume.sharedProfile = profile;
                return;
            }
            profile = ScriptableObject.CreateInstance<VolumeProfile>();
            AssetDatabase.CreateAsset(profile, profilePath);
            volume.sharedProfile = profile;

            var tone = profile.Add<Tonemapping>(false);
            tone.mode.Override(TonemappingMode.Neutral);
            var bloom = profile.Add<Bloom>(false);
            bloom.threshold.Override(1.2f);
            bloom.intensity.Override(.09f);
            bloom.clamp.Override(2f);
            bloom.scatter.Override(.6f);
            bloom.highQualityFiltering.Override(false);
            bloom.downscale.Override(BloomDownscaleMode.Quarter);
            bloom.maxIterations.Override(4);

            var grading = profile.Add<ColorAdjustments>(true);
            grading.contrast.value = 10;
            grading.saturation.value = 5;
            var vignette = profile.Add<Vignette>(true);
            vignette.intensity.value = .13f;
            vignette.smoothness.value = .45f;
            vignette.color.value = ColorOf("2A1E16");
            profile.Add<WhiteBalance>(true);
            foreach (var component in profile.components)
                AssetDatabase.AddObjectToAsset(component, profile);
            EditorUtility.SetDirty(profile);
        }

        public static void GenerateBakeAndCapture()
        {
            Generate();
            BakeDaylight();
            Capture();
        }

        public static void BakeDaylight()
        {
            var scene = EditorSceneManager.OpenScene(Room);
            var baked = Lightmapping.Bake();
            Debug.Log($"Room bake: {baked}, atlases: {LightmapSettings.lightmaps.Length}, probes: {LightmapSettings.lightProbes?.count}");
            EditorSceneManager.SaveScene(scene);
            AssetDatabase.SaveAssets();
        }

        public static void Capture()
        {
            EditorSceneManager.OpenScene(Room);
            var camera = Camera.main;
            var controller = camera.GetComponent<RoomCameraController>();
            const int width = 1080;
            const int height = 2400;
            var render = new RenderTexture(width, height, 24) { antiAliasing = 2 };
            QualitySettings.SetQualityLevel(1);
            var pixels = new Texture2D(width, height, TextureFormat.RGB24, false);
            var output = Environment.GetEnvironmentVariable("ROOM_SHOTS") ?? "Logs";
            var prefix = Environment.GetEnvironmentVariable("ROOM_PREFIX") ?? "room";
            Directory.CreateDirectory(output);
            var cat = GameObject.Find("Misket");
            var idle = AssetDatabase.LoadAllAssetsAtPath("Assets/Art/Cat/misket.glb").OfType<AnimationClip>().Single(clip => clip.name == "idle");
            idle.SampleAnimation(cat, .6f);
            camera.targetTexture = render;
            camera.aspect = (float)width / height;

            controller.ResetView(true);
            camera.Render(); // Warm up camera history and shader variants before reading pixels.
            Save("wide");
            controller.SnapTo(controller.defaultYaw - 28, 34, 8.2f, new Vector3(1.3f, .6f, -1.5f));
            Save("orbit");
            controller.SnapTo(controller.defaultYaw, 30, controller.catFocusDistance, cat.transform.position + controller.catFocusOffset);
            Save("misket");
            controller.ResetView(true);

            camera.targetTexture = null;
            UnityEngine.Object.DestroyImmediate(render);
            UnityEngine.Object.DestroyImmediate(pixels);

            void Save(string name)
            {
                camera.Render();
                RenderTexture.active = render;
                pixels.ReadPixels(new Rect(0, 0, width, height), 0, 0);
                RenderTexture.active = null;
                File.WriteAllBytes(Path.Combine(output, $"{prefix}_{name}.png"), pixels.EncodeToPNG());
                Debug.Log($"{name}: batches={UnityStats.batches} drawCalls={UnityStats.drawCalls} setPass={UnityStats.setPassCalls} tris={UnityStats.triangles} verts={UnityStats.vertices} texMB={UnityEngine.Texture.currentTextureMemory / 1048576f:F1}");
            }
        }
    }
}
