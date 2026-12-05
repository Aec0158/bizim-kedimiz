using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using BizimKedimiz.Editing;
using Newtonsoft.Json.Linq;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;

namespace BizimKedimiz.Editor
{
    internal sealed class BlenderKitTextures : AssetPostprocessor
    {
        private void OnPreprocessTexture()
        {
            if (!assetPath.StartsWith(BlenderKitV2.Root + "/", StringComparison.Ordinal))
                return;

            var importer = (TextureImporter)assetImporter;
            var normal = assetPath.EndsWith("_N.png", StringComparison.Ordinal);
            importer.textureType = normal ? TextureImporterType.NormalMap : TextureImporterType.Default;
            importer.sRGBTexture = !normal && !assetPath.EndsWith("_ORM.png") && !assetPath.EndsWith("_Mask.png");
            importer.mipmapEnabled = true;
            importer.maxTextureSize = 1024;
            importer.SetPlatformTextureSettings(new TextureImporterPlatformSettings
            {
                name = "Android",
                overridden = true,
                maxTextureSize = 1024,
                format = normal ? TextureImporterFormat.ASTC_5x5 : TextureImporterFormat.ASTC_6x6
            });
        }

        // Keep the checked-in mask textures in sync when the source ORM is reimported.
        private static void OnPostprocessAllAssets(string[] imported, string[] deleted,
            string[] moved, string[] movedFrom)
        {
            foreach (var source in imported.Concat(moved))
            {
                if (!source.StartsWith(BlenderKitV2.Root + "/", StringComparison.Ordinal) ||
                    !source.EndsWith("_ORM.png", StringComparison.Ordinal))
                    continue;
                var output = source.Substring(0, source.Length - "_ORM.png".Length) + "_Mask.png";
                if (PackMask(source, output))
                    AssetDatabase.ImportAsset(output);
            }
        }

        private static bool PackMask(string source, string output)
        {
            var texture = new Texture2D(2, 2, TextureFormat.RGBA32, false, true);
            try
            {
                if (!texture.LoadImage(File.ReadAllBytes(source)))
                    return false;
                var width = texture.width;
                var height = texture.height;
                var pixels = texture.GetPixels32();
                for (var i = 0; i < pixels.Length; i++)
                {
                    var orm = pixels[i];
                    pixels[i] = new Color32(orm.b, orm.r, orm.b, (byte)(255 - orm.g));
                }
                if (File.Exists(output) && texture.LoadImage(File.ReadAllBytes(output)) &&
                    texture.width == width && texture.height == height &&
                    pixels.SequenceEqual(texture.GetPixels32()))
                    return false;
                texture.Reinitialize(width, height, TextureFormat.RGBA32, false);
                texture.SetPixels32(pixels);
                texture.Apply(false);
                File.WriteAllBytes(output, texture.EncodeToPNG());
                return true;
            }
            finally
            {
                UnityEngine.Object.DestroyImmediate(texture);
            }
        }
    }

    internal static class BlenderKitV2
    {
        internal const string Root = "Assets/Art/BlenderKitV2";
        private const string Output = Root + "/Unity";
        private static readonly Dictionary<string, JToken> Meshes = new();
        private static readonly Dictionary<string, GameObject> Prefabs = new();

        internal static void Prepare()
        {
            Meshes.Clear();
            Prefabs.Clear();
            if (!AssetDatabase.IsValidFolder(Output))
                AssetDatabase.CreateFolder(Root, "Unity");

            var furniture = JArray.Parse(File.ReadAllText(Root + "/manifest_furniture.json"));
            var architecture = JArray.Parse(File.ReadAllText(Root + "/manifest_arch.json"));
            foreach (var entry in furniture.Concat(architecture))
                Meshes[(string)entry["id"]] = entry;

            foreach (var (id, entry) in Meshes.OrderBy(pair => pair.Key, StringComparer.Ordinal))
                Prefabs[id] = BuildPrefab(id, entry);

            const string libraryPath = "Assets/Scripts/Editing/Resources/Editing/ItemModels.asset";
            var library = AssetDatabase.LoadAssetAtPath<ItemModelLibrary>(libraryPath);
            library.entries = furniture.SelectMany(entry => entry["catalogIds"].Select(id => new ItemModelLibrary.Entry
                {
                    key = (string)id,
                    prefab = Find((string)entry["id"])
                }))
                .GroupBy(entry => entry.key, StringComparer.Ordinal).Select(group => group.First())
                .OrderBy(entry => entry.key, StringComparer.Ordinal).ToList();
            EditorUtility.SetDirty(library);
            AssetDatabase.SaveAssets();
        }

        internal static GameObject Find(string id) => Prefabs[id];
        internal static bool IsTintSlot(Material material) =>
            material != null && material.name.EndsWith("_Fabric", StringComparison.Ordinal);
        internal static string NearestWindow(float width, float height) => Meshes.Keys
            .Where(id => id.StartsWith("window_w", StringComparison.Ordinal))
            .OrderBy(id => Mathf.Abs(Size(id).x - .12f - width) + Mathf.Abs(Size(id).y - .102f - height))
            .First();

        internal static Vector3 Size(string id)
        {
            var size = Meshes[id]["size_m"];
            return new Vector3((float)size[0], (float)size[1], (float)size[2]);
        }

        private static GameObject BuildPrefab(string id, JToken entry)
        {
            var root = new GameObject(id);
            try
            {
                var materials = new Dictionary<string, Material>(StringComparer.Ordinal);
                var full = Instance((string)entry["file"], root.transform, "LOD0", materials);
                var high = full.GetComponentsInChildren<Renderer>();
                var lowPath = (string)entry["lod1File"];
                var low = string.IsNullOrEmpty(lowPath) ? high :
                    Instance(lowPath, root.transform, "LOD1", materials).GetComponentsInChildren<Renderer>();
                var group = root.AddComponent<LODGroup>();
                group.SetLODs(new[] { new LOD(.23f, high), new LOD(.012f, low) });
                group.RecalculateBounds();
                return PrefabUtility.SaveAsPrefabAsset(root, $"{Output}/{id}.prefab");
            }
            finally
            {
                UnityEngine.Object.DestroyImmediate(root);
            }
        }

        private static GameObject Instance(string file, Transform parent, string label, Dictionary<string, Material> materials)
        {
            var path = Root + "/" + file;
            var source = AssetDatabase.LoadAssetAtPath<GameObject>(path);
            if (source == null)
                throw new FileNotFoundException("Blender kit model could not be imported.", path);
            var model = UnityEngine.Object.Instantiate(source, parent, false);
            model.name = label;
            if (materials.Count == 0)
            {
                using var reader = new BinaryReader(File.OpenRead(path));
                reader.BaseStream.Position = 12;
                var length = reader.ReadInt32();
                reader.ReadInt32(); // JSON chunk type
                var gltf = JObject.Parse(System.Text.Encoding.UTF8.GetString(reader.ReadBytes(length)));
                foreach (var spec in gltf["materials"])
                    materials.Add((string)spec["name"], ConvertMaterial(path, gltf, spec));
            }
            foreach (var renderer in model.GetComponentsInChildren<MeshRenderer>())
            {
                renderer.sharedMaterials = renderer.sharedMaterials.Select(material =>
                    materials.TryGetValue(material.name, out var lit) ? lit :
                    throw new InvalidDataException($"{path}: unknown glTF material {material.name}")).ToArray();
                renderer.lightProbeUsage = LightProbeUsage.BlendProbes;
            }

            return model;
        }

        private static Material ConvertMaterial(string path, JObject gltf, JToken spec)
        {
            var name = (string)spec["name"];
            var furniture = path.Contains("/furniture/");
            var materialPath = $"{Output}/{(furniture ? Path.GetFileNameWithoutExtension(path).Replace("_LOD1", "") + "_" : "")}{name}.mat";
            var material = AssetDatabase.LoadAssetAtPath<Material>(materialPath);
            if (material == null)
            {
                material = new Material(Shader.Find("Universal Render Pipeline/Lit")) { name = name };
                AssetDatabase.CreateAsset(material, materialPath);

            }

            material.name = Path.GetFileNameWithoutExtension(materialPath);

            string TexturePath(JToken index)
            {
                if (index == null) return null;
                var image = gltf["images"][(int)gltf["textures"][(int)index]["source"]];
                var uri = (string)image["uri"];
                if (uri != null)
                    return Path.GetRelativePath(Directory.GetCurrentDirectory(),
                        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(path), Uri.UnescapeDataString(uri))));
                var ext = (string)image["mimeType"] == "image/jpeg" ? "jpg" : "png";
                return $"{Root}/furniture/textures/{(string)image["name"]}.{ext}";
            }

            var pbr = spec["pbrMetallicRoughness"];
            var rgba = pbr?["baseColorFactor"];
            var color = rgba == null ? Color.white : new Color((float)rgba[0], (float)rgba[1], (float)rgba[2], (float)rgba[3]).gamma;
            material.SetColor("_BaseColor", color);
            material.SetTexture("_BaseMap", AssetDatabase.LoadAssetAtPath<Texture2D>(TexturePath(pbr?["baseColorTexture"]?["index"]) ?? ""));
            var normal = AssetDatabase.LoadAssetAtPath<Texture2D>(TexturePath(spec["normalTexture"]?["index"]) ?? "");
            material.SetTexture("_BumpMap", normal);
            if (normal != null) material.EnableKeyword("_NORMALMAP");
            var orm = TexturePath(pbr?["metallicRoughnessTexture"]?["index"]);
            var mask = orm == null ? null : AssetDatabase.LoadAssetAtPath<Texture2D>(orm.Replace("_ORM.png", "_Mask.png"));
            material.SetTexture("_MetallicGlossMap", mask);
            material.SetTexture("_OcclusionMap", mask);
            material.SetFloat("_Metallic", (float?)pbr?["metallicFactor"] ?? (mask != null ? 1 : 0));
            material.SetFloat("_Smoothness", mask != null ? 1 : 1 - ((float?)pbr?["roughnessFactor"] ?? .8f));
            if (mask != null)
            {
                material.EnableKeyword("_METALLICSPECGLOSSMAP");
                material.EnableKeyword("_OCCLUSIONMAP");
            }
            if ((bool?)spec["doubleSided"] == true) material.SetFloat("_Cull", (float)CullMode.Off);
            if ((string)spec["alphaMode"] == "BLEND")
            {
                material.SetFloat("_Surface", 1);
                material.SetFloat("_SrcBlend", (float)BlendMode.SrcAlpha);
                material.SetFloat("_DstBlend", (float)BlendMode.OneMinusSrcAlpha);
                material.SetFloat("_ZWrite", 0);
                material.SetShaderPassEnabled("ShadowCaster", false);
                material.SetShaderPassEnabled("DepthOnly", false);
                material.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
                material.SetOverrideTag("RenderType", "Transparent");
                material.renderQueue = (int)RenderQueue.Transparent;
            }
            if (name == "M_mirror_Art")
            {
                // Keep the silvered surface readable in a cutaway without a separate reflection camera.
                material.SetFloat("_Cull", (float)CullMode.Off);
                material.SetTexture("_EmissionMap", material.GetTexture("_BaseMap"));
                material.SetColor("_EmissionColor", Color.white * .33f);
                material.EnableKeyword("_EMISSION");
            }
            if (name.EndsWith("_Glow", StringComparison.Ordinal))
            {
                material.SetColor("_EmissionColor", color * .25f);
                material.EnableKeyword("_EMISSION");
            }
            EditorUtility.SetDirty(material);
            return material;
        }
    }
}
