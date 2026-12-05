using System;
using System.Linq;
using System.Threading.Tasks;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

namespace BizimKedimiz.Editor
{
    public static partial class RoomAuthoring
    {
        private const string LightingFolder = "Assets/Scenes/HouseLighting";

        [MenuItem("Bizim Kedimiz/Bake Villa Lighting")]
        public static async void BakeVillaLightingFromMenu()
        {
            try { Debug.Log(await BakeVillaLighting()); }
            catch (Exception error) { Debug.LogException(error); }
        }

        public static async Task<string> BakeVillaLighting()
        {
            EditorSceneManager.OpenScene(Room);
            if (!Lightmapping.BakeAsync())
                throw new InvalidOperationException("Could not start daylight bake.");
            while (Lightmapping.isRunning)
                await Task.Delay(350);
            EditorSceneManager.SaveOpenScenes();
            return await BakeHousePeriods();
        }

        // Each period carries its own atlas positions for the unchanged renderer hierarchy.
        public static async Task<string> BakeHousePeriods()
        {
            var scene = EditorSceneManager.OpenScene(Room);
            if (LightmapSettings.lightmaps.Length == 0)
                throw new InvalidOperationException("Bake daylight before creating the alternate periods.");
            var day = ReadPeriod("E8D9C4", 0);
            var probePositions = LightmapSettings.lightProbes.positions;
            if (!AssetDatabase.IsValidFolder(LightingFolder))
                AssetDatabase.CreateFolder("Assets/Scenes", "HouseLighting");

            var periods = new HouseLighting.Period[3];
            periods[0] = day;
            for (var i = 1; i < periods.Length; i++)
            {
                var evening = i == 1;
                var name = evening ? "Evening" : "Night";
                var path = $"{LightingFolder}/{name}.unity";
                EditorSceneManager.SaveScene(scene, path, true);
                var copy = EditorSceneManager.OpenScene(path);
                Lightmapping.lightingDataAsset = null;
                var sun = RenderSettings.sun;
                sun.transform.rotation = Quaternion.Euler(evening ? 12 : 38, 128, 0);
                sun.colorTemperature = evening ? 3200 : 6800;
                sun.intensity = evening ? .66f : .28f;
                sun.shadowStrength = evening ? .85f : .5f;
                RenderSettings.ambientSkyColor = ColorOf(evening ? "DBBF9D" : "9EA9BC");
                RenderSettings.ambientEquatorColor = ColorOf(evening ? "BFAA92" : "858899");
                RenderSettings.ambientGroundColor = ColorOf(evening ? "806A56" : "666674");
                var exterior = GameObject.Find("Dış aydınlatma");
                if (exterior != null)
                    foreach (var lamp in exterior.GetComponentsInChildren<Light>())
                        lamp.enabled = true;
                foreach (var room in UnityEngine.Object.FindObjectsByType<HouseRoom>(FindObjectsSortMode.None)
                    .Where(room => !room.outdoor))
                {
                    var lamp = new GameObject("Dolaylı lamba").AddComponent<Light>();
                    lamp.transform.position = room.transform.position + new Vector3(0, 2.15f, 0);
                    lamp.type = LightType.Point;
                    lamp.range = 7.5f;
                    lamp.useColorTemperature = true;
                    lamp.colorTemperature = evening ? 2700 : 2550;
                    lamp.intensity = evening ? 1.05f : 2.3f;
                    lamp.shadows = LightShadows.Soft;
                    lamp.lightmapBakeType = LightmapBakeType.Baked;
                }
                EditorSceneManager.SaveScene(copy);
                if (!Lightmapping.BakeAsync())
                    throw new InvalidOperationException($"Could not start {name} bake.");
                while (Lightmapping.isRunning)
                    await Task.Delay(350);
                EditorSceneManager.SaveScene(copy);
                if (!probePositions.SequenceEqual(LightmapSettings.lightProbes.positions))
                    throw new InvalidOperationException($"{name} bake changed the probe ordering.");
                periods[i] = ReadPeriod(evening ? "D9B99A" : "3A3440", evening ? 10 : -5);

                scene = EditorSceneManager.OpenScene(Room);
                AssetDatabase.DeleteAsset(path);
                AssetDatabase.DeleteAsset($"{LightingFolder}/{name}/LightingData.asset");
            }

            var lighting = UnityEngine.Object.FindFirstObjectByType<HouseLighting>();
            if (lighting == null)
                lighting = Camera.main.gameObject.AddComponent<HouseLighting>();
            lighting.sun = RenderSettings.sun;
            lighting.sceneCamera = Camera.main;
            lighting.volume = UnityEngine.Object.FindFirstObjectByType<Volume>();
            lighting.reflections = ReflectionProbes();
            lighting.lightmappedRenderers = SceneRenderers();
            lighting.periods = periods;
            EditorSceneManager.MarkSceneDirty(scene);
            EditorSceneManager.SaveScene(scene);
            AssetDatabase.SaveAssets();
            return $"Baked {periods.Length} periods, {day.color.Length} atlases per period, {day.probes.Length / 27} probes";
        }

        private static MeshRenderer[] SceneRenderers() =>
            EditorSceneManager.GetActiveScene().GetRootGameObjects()
                .SelectMany(root => root.GetComponentsInChildren<MeshRenderer>(true)).ToArray();

        private static ReflectionProbe[] ReflectionProbes() =>
            UnityEngine.Object.FindObjectsByType<ReflectionProbe>(FindObjectsSortMode.None)
                .OrderBy(probe => probe.transform.position.x).ThenBy(probe => probe.transform.position.z).ToArray();

        private static HouseLighting.Period ReadPeriod(string background, float whiteBalance)
        {
            var atlases = LightmapSettings.lightmaps;
            var baked = LightmapSettings.lightProbes.bakedProbes;
            var probes = new float[baked.Length * 27];
            for (var i = 0; i < baked.Length; i++)
                for (var channel = 0; channel < 3; channel++)
                    for (var coefficient = 0; coefficient < 9; coefficient++)
                        probes[i * 27 + channel * 9 + coefficient] = baked[i][channel, coefficient];
            var sun = RenderSettings.sun;
            var renderers = SceneRenderers();
            return new HouseLighting.Period
            {
                color = atlases.Select(atlas => atlas.lightmapColor).ToArray(),
                direction = atlases.Select(atlas => atlas.lightmapDir).ToArray(),
                indices = renderers.Select(renderer => renderer.lightmapIndex).ToArray(),
                scaleOffsets = renderers.Select(renderer => renderer.lightmapScaleOffset).ToArray(),
                reflections = ReflectionProbes().Select(probe => probe.bakedTexture).ToArray(),
                probes = probes,
                ambientSky = RenderSettings.ambientSkyColor,
                ambientEquator = RenderSettings.ambientEquatorColor,
                ambientGround = RenderSettings.ambientGroundColor,
                background = ColorOf(background),
                sunAngles = sun.transform.eulerAngles,
                sunTemperature = sun.colorTemperature,
                sunIntensity = sun.intensity,
                shadowStrength = sun.shadowStrength,
                whiteBalance = whiteBalance
            };
        }
    }
}
