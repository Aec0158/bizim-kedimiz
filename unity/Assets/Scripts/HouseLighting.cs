using System;
using System.Collections;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace BizimKedimiz
{
    public sealed class HouseLighting : MonoBehaviour
    {
        [Serializable]
        public sealed class Period
        {
            public Texture2D[] color;
            public Texture2D[] direction;
            public Texture[] reflections;
            public int[] indices;
            public Vector4[] scaleOffsets;
            public float[] probes;
            public Color ambientSky;
            public Color ambientEquator;
            public Color ambientGround;
            public Color background;
            public Vector3 sunAngles;
            public float sunTemperature;
            public float sunIntensity;
            public float shadowStrength;
            public float whiteBalance;
        }

        public Light sun;
        public Camera sceneCamera;
        public Volume volume;
        public ReflectionProbe[] reflections;
        public MeshRenderer[] lightmappedRenderers;
        public Period[] periods;

        private int current = -1;
        private Coroutine transition;
        internal int AppliedPeriod => current;
        public int SelectedPeriod { get; private set; }
        private Material sky;
        private Bloom bloom;

        private static readonly Color32[] SkyTop =
            { new(128, 177, 205, 255), new(125, 137, 169, 255), new(53, 72, 107, 255) };
        private static readonly Color32[] SkyBottom =
            { new(231, 225, 201, 255), new(221, 174, 144, 255), new(112, 124, 151, 255) };
        private Color? backdrop;

        /// <summary>Odanın "dış fon" rengi: gökyüzü degradesini bu renge yaklaştırır (null = günün saatine göre).</summary>
        public void SetBackdrop(Color? color)
        {
            if (backdrop == color) return;
            backdrop = color;
            ApplySky();
        }

        private void ApplySky()
        {
            if (sky == null || current < 0) return;
            Color top = SkyTop[current], bottom = SkyBottom[current];
            if (backdrop is Color tint)
            {
                // Gece daha az boyanır ki gün saati hâlâ okunabilsin.
                var amount = current == 2 ? .45f : current == 1 ? .6f : .72f;
                bottom = Color.Lerp(bottom, tint, amount);
                top = Color.Lerp(top, tint, amount * .55f);
            }
            sky.SetColor("_Top", top);
            sky.SetColor("_Bottom", bottom);
            if (sceneCamera != null && sceneCamera.clearFlags != CameraClearFlags.Skybox)
                sceneCamera.backgroundColor = backdrop is Color flat
                    ? Color.Lerp(periods[current].background, flat, .6f) : periods[current].background;
        }

        private ColorAdjustments exposure;
        private WhiteBalance whiteBalance;

        private void Start()
        {
            if (periods == null || periods.Length != 3)
                return;
            volume.profile.TryGet(out exposure);
            volume.profile.TryGet(out whiteBalance);
            volume.profile.TryGet(out bloom);
            Apply(0);
        }

        public void SelectPeriod(int next)
        {
            SelectedPeriod = next;
            if (transition != null)
                StopCoroutine(transition);
            transition = StartCoroutine(BlendTo(next));
        }

        private void OnDestroy()
        {
            if (sky != null)
                Destroy(sky);
        }

        private IEnumerator BlendTo(int next)
        {
            if (exposure != null)
                yield return FadeExposure(exposure.postExposure.value, -.7f);
            Apply(next);
            if (exposure != null)
                yield return FadeExposure(-.7f, next == 2 ? .22f : 0);
            transition = null;
        }

        private IEnumerator FadeExposure(float from, float to)
        {
            const float duration = .25f;
            var start = Time.unscaledTime;
            while (Time.unscaledTime - start < duration)
            {
                var t = (Time.unscaledTime - start) / duration;
                exposure.postExposure.Override(Mathf.SmoothStep(from, to, t));
                yield return null;
            }
            exposure.postExposure.Override(to);
        }

        public void Apply(int index)
        {
            if (index == current || periods == null || index < 0 || index >= periods.Length)
                return;
            current = index;
            SelectedPeriod = index;
            var period = periods[index];
            var atlases = new LightmapData[period.color.Length];
            for (var i = 0; i < atlases.Length; i++)
                atlases[i] = new LightmapData { lightmapColor = period.color[i], lightmapDir = period.direction[i] };
            LightmapSettings.lightmaps = atlases;
            if (period.indices != null && period.indices.Length == lightmappedRenderers?.Length)
                for (var i = 0; i < lightmappedRenderers.Length; i++)
                {
                    lightmappedRenderers[i].lightmapIndex = period.indices[i];
                    lightmappedRenderers[i].lightmapScaleOffset = period.scaleOffsets[i];
                }

            var lightProbes = LightmapSettings.lightProbes;
            if (lightProbes != null && period.probes.Length == lightProbes.count * 27)
            {
                var harmonics = new SphericalHarmonicsL2[lightProbes.count];
                for (var i = 0; i < harmonics.Length; i++)
                    for (var channel = 0; channel < 3; channel++)
                        for (var coefficient = 0; coefficient < 9; coefficient++)
                            harmonics[i][channel, coefficient] = period.probes[i * 27 + channel * 9 + coefficient];
                lightProbes.bakedProbes = harmonics;
            }

            for (var i = 0; i < reflections.Length; i++)
            {
                reflections[i].mode = ReflectionProbeMode.Custom;
                reflections[i].customBakedTexture = period.reflections[i];
            }

            RenderSettings.ambientSkyColor = period.ambientSky;
            RenderSettings.ambientEquatorColor = period.ambientEquator;
            RenderSettings.ambientGroundColor = period.ambientGround;
            sceneCamera.backgroundColor = period.background;
            if (sky == null)
            {
                var shader = Resources.Load<Shader>("VillaSky");
                if (shader != null)
                {
                    sky = new Material(shader);
                    sceneCamera.gameObject.AddComponent<Skybox>().material = sky;
                    sceneCamera.clearFlags = CameraClearFlags.Skybox;
                }
            }
            ApplySky();
            if (bloom == null)
                volume.profile.TryGet(out bloom);
            if (bloom != null)
            {
                bloom.threshold.Override(1.2f);
                bloom.intensity.Override(Application.isMobilePlatform ? 0f : index == 2 ? .13f : index == 1 ? .09f : .055f);
                bloom.clamp.Override(2f);
            }
            sun.transform.rotation = Quaternion.Euler(period.sunAngles);
            sun.colorTemperature = period.sunTemperature;
            sun.intensity = period.sunIntensity;
            sun.shadowStrength = period.shadowStrength;
            if (whiteBalance != null)
                whiteBalance.temperature.Override(period.whiteBalance);
        }

    }
}
