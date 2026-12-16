using System.Collections.Generic;
using UnityEngine;

namespace BizimKedimiz.Decor
{
    /// <summary>
    /// Tablo görselleri <c>Resources/Art/{id}.bytes</c> içinde JPEG/PNG baytı olarak durur ve çalışma zamanında
    /// çözülür (Linux düzenleyicide ASTC dokular bozuk göründüğü için içe aktarılmış doku kullanılmaz).
    /// Kaynak ve lisanslar: Resources/Art/SOURCES.md.
    /// </summary>
    public static class ArtLibrary
    {
        private static readonly Dictionary<string, Texture2D> Cache = new();

        public static Texture2D Load(string id)
        {
            if (id == null) return null;
            if (Cache.TryGetValue(id, out var cached) && cached != null) return cached;
            var bytes = Resources.Load<TextAsset>("Art/" + id);
            if (bytes == null) return null;
            var texture = new Texture2D(2, 2, TextureFormat.RGBA32, true)
            {
                name = "Tablo " + id, wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Trilinear, anisoLevel = 4
            };
            if (!texture.LoadImage(bytes.bytes, true))
            {
                Object.Destroy(texture);
                return null;
            }
            Resources.UnloadAsset(bytes);
            Cache[id] = texture;
            return texture;
        }

        /// <summary>Tablonun duvardaki 4:3 tuvaline eseri "kapla" biçiminde oturtan doku ölçek/kaydırması.</summary>
        public static Vector4 CoverScaleOffset(float imageAspect, float frameAspect = 4f / 3f)
        {
            if (imageAspect <= 0 || frameAspect <= 0) return new Vector4(1, 1, 0, 0);
            if (imageAspect > frameAspect)
            {
                var scale = frameAspect / imageAspect;
                return new Vector4(scale, 1, (1 - scale) * .5f, 0);
            }
            var vertical = imageAspect / frameAspect;
            return new Vector4(1, vertical, 0, (1 - vertical) * .5f);
        }
    }
}
