using UnityEngine;

namespace BizimKedimiz.Cats
{
    internal sealed class CatEffects : MonoBehaviour
    {
        private static readonly string[] Kinds = { "heart", "star", "sleep", "food", "petals" };
        private readonly Material[] materials = new Material[Kinds.Length];
        private readonly Texture2D[] textures = new Texture2D[Kinds.Length];
        private ParticleSystem particles;

        private void Awake()
        {
            particles = gameObject.AddComponent<ParticleSystem>();
            particles.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = particles.main;
            main.playOnAwake = false;
            main.loop = false;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            var emission = particles.emission;
            emission.enabled = false;
            var shape = particles.shape;
            shape.enabled = false;
            var shader = Resources.Load<Shader>("Cats/CatParticle");
            for (var kind = 0; kind < Kinds.Length; kind++)
            {
                var texture = new Texture2D(64, 64, TextureFormat.RGBA32, false);
                var pixels = new Color32[64 * 64];
                for (var i = 0; i < pixels.Length; i++)
                {
                    var p = new Vector2((i % 64 + .5f) / 32 - 1, (i / 64 + .5f) / 32 - 1);
                    pixels[i] = new Color32(255, 255, 255, Inside(kind, p) ? (byte)255 : (byte)0);
                }
                texture.SetPixels32(pixels);
                texture.Apply(false, true);
                textures[kind] = texture;
                materials[kind] = new Material(shader);
                materials[kind].mainTexture = texture;
            }
        }

        private static bool Inside(int kind, Vector2 p)
        {
            if (kind == 0)
            {
                var x = p.x * 1.35f;
                var y = p.y * 1.35f - .18f;
                var a = x * x + y * y - 1;
                return a * a * a < x * x * y * y * y;
            }
            if (kind == 2)
                return Mathf.Abs(p.x) < .66f && (Mathf.Abs(p.y - .55f) < .13f ||
                    Mathf.Abs(p.y + .55f) < .13f || Mathf.Abs(p.x - p.y) < .17f && Mathf.Abs(p.y) < .60f);
            if (kind == 4) return p.sqrMagnitude < .72f && Mathf.Abs(p.x - p.y) < .54f;
            var points = kind == 1 ? 5 : 4;
            var angle = Mathf.Atan2(p.y, p.x) - Mathf.PI / 2;
            var edge = Mathf.Abs(Mathf.Repeat(angle * points / (2 * Mathf.PI), 1) - .5f);
            return p.magnitude < Mathf.Lerp(.30f, .95f, edge * 2);
        }

        public void Emit(string kind, Vector3 origin, int count)
        {
            var index = System.Array.IndexOf(Kinds, kind);
            if (index < 0) index = 1;
            var renderer = particles.GetComponent<ParticleSystemRenderer>();
            if (renderer.sharedMaterial != materials[index])
            {
                particles.Clear();
                renderer.sharedMaterial = materials[index];
            }
            var tint = CatAppearance.Colour(kind switch
            {
                "heart" => "#DF727E", "sleep" => "#9C89C1", "petals" => "#EBA9C0",
                "night_glow" or "blueprint_bubble" => "#9DAFE8",
                "jewel_sparkle" => "#D49AE4", "sea_waves" => "#8ABCC4",
                "lantern_glow" or "craft_sparks" => "#DC9353", _ => "#E9BC60"
            });
            particles.Play();
            count = MotionSettings.Decorations(count);
            for (var i = 0; i < count; i++)
            {
                var spread = Random.insideUnitSphere;
                particles.Emit(new ParticleSystem.EmitParams
                {
                    position = origin + spread * .12f,
                    velocity = Vector3.up * Random.Range(.10f, .33f) + spread * .09f,
                    startColor = tint,
                    startSize = Random.Range(.065f, .15f),
                    startLifetime = Random.Range(.8f, 1.55f),
                    rotation = Random.Range(-18f, 18f)
                }, 1);
            }
        }

        public int Count => particles.particleCount;

        private void OnDestroy()
        {
            foreach (var material in materials) Destroy(material);
            foreach (var texture in textures) Destroy(texture);
        }
    }
}
