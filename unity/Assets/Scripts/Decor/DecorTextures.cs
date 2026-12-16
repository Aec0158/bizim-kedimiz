using System;
using System.Collections.Generic;
using UnityEngine;

namespace BizimKedimiz.Decor
{
    /// <summary>
    /// Duvar kâğıdı ve zemin desenlerini çalışma zamanında üretir (eski uygulamanın House3D tuval desenleri).
    /// Harici görsel yok; ASTC sıkıştırması devreye girmesin diye dokular sıkıştırılmadan kalır.
    /// </summary>
    public static class DecorTextures
    {
        public const int Size = 256;
        /// <summary>Bir doku karesinin dünyadaki boyu (metre).</summary>
        public const float WallTile = 1f, FloorTile = 1f;

        private static readonly Dictionary<string, Texture2D> Cache = new();

        public static Texture2D Wall(string pattern, string color) => Get("w:" + pattern + color, () => WallPixels(pattern, Parse(color, new Color32(246, 239, 219, 255))));
        public static Texture2D Floor(string floor, string color) => Get("f:" + floor + color, () => FloorPixels(floor, Parse(color, new Color32(198, 149, 105, 255))));

        private static Texture2D Get(string key, Func<Color32[]> pixels)
        {
            if (Cache.TryGetValue(key, out var cached) && cached != null) return cached;
            var texture = new Texture2D(Size, Size, TextureFormat.RGBA32, true)
            {
                name = "Dekor " + key, wrapMode = TextureWrapMode.Repeat, filterMode = FilterMode.Trilinear, anisoLevel = 4
            };
            texture.SetPixels32(pixels());
            texture.Apply(true, true);
            Cache[key] = texture;
            return texture;
        }

        public static Color32 Parse(string hex, Color32 fallback) =>
            hex != null && ColorUtility.TryParseHtmlString(hex, out var c) ? (Color32)c : fallback;

        // ---------- Duvar kâğıtları ----------

        public static Color32[] WallPixels(string pattern, Color32 baseColor)
        {
            var canvas = new Canvas(baseColor);
            var ink = new Color32(102, 88, 71, 255);
            var fill = new Color32(162, 127, 78, 255);
            switch (pattern)
            {
                case "panels":
                    // Keten çizgiler: dikey, ikili ince çizgiler (dikeyde kesintisiz tekrar eder).
                    for (var x = 0; x < Size; x += 64)
                    {
                        canvas.Line(x + 6, 0, x + 6, Size, 1.4f, ink, .3f);
                        canvas.Line(x + 11, 0, x + 11, Size, 1.2f, ink, .2f);
                    }
                    break;
                case "dots":
                    for (var y = 16; y < Size; y += 32)
                        for (var x = 16; x < Size; x += 64)
                            canvas.Circle(x + (y / 32 % 2 == 0 ? 0 : 32), y, 4.2f, fill, .42f);
                    break;
                case "bricks":
                    for (var y = 0; y < Size; y += 32)
                    {
                        canvas.Line(0, y, Size, y, 1.2f, ink, .24f);
                        for (var x = y % 64 == 0 ? 0 : 32; x < Size; x += 64)
                            canvas.Line(x, y, x, y + 32, 1.2f, ink, .24f);
                    }
                    break;
                case "stars":
                    for (var y = 32; y < Size; y += 64)
                        for (var x = 32; x < Size; x += 64)
                            canvas.Star(x + (y % 128 == 32 ? 0 : 32), y, 9f, 3.6f, fill, .48f);
                    break;
                case "hearts":
                    for (var y = 32; y < Size; y += 64)
                        for (var x = 32; x < Size; x += 64)
                            canvas.Heart(x + (y % 128 == 32 ? 0 : 32), y, 9f, new Color32(214, 110, 132, 255), .55f);
                    break;
                case "waves":
                    for (var y = 16; y < Size; y += 32)
                        canvas.Wave(y, 5f, Size / 2f, 1.6f, new Color32(83, 128, 160, 255), .42f);
                    break;
            }
            return canvas.Pixels;
        }

        // ---------- Zeminler ----------

        public static Color32[] FloorPixels(string floor, Color32 baseColor)
        {
            var canvas = new Canvas(baseColor);
            if (floor == "stone")
            {
                // 50 cm karolar: hafif dama tonu ve açık derz çizgileri.
                var light = Color32.Lerp(baseColor, new Color32(255, 255, 255, 255), .14f);
                for (var y = 0; y < Size; y++)
                    for (var x = 0; x < Size; x++)
                        if (((x / 128) + (y / 128)) % 2 == 1) canvas.Blend(x, y, light, 1);
                var grout = new Color32(236, 236, 228, 255);
                foreach (var v in new[] { 0, 128 })
                {
                    canvas.Line(v, 0, v, Size, 1.6f, grout, .9f);
                    canvas.Line(0, v, Size, v, 1.6f, grout, .9f);
                }
                return canvas.Pixels;
            }

            // Parke: 25 cm tahtalar, kaydırılmış uç birleşimleri ve ince damar.
            var dark = new Color32(73, 50, 34, 255);
            var random = new System.Random(floor == "walnut" ? 23 : 7);
            for (var i = 0; i < 90; i++)
            {
                var x = (float)(random.NextDouble() * Size);
                var bend = (float)(random.NextDouble() * 6 - 3);
                for (var y = 0; y < Size; y++)
                {
                    var px = x + Mathf.Sin((y + i * 13) / 40f) * bend;
                    canvas.Blend(Mathf.RoundToInt(px), y, dark, .045f);
                }
            }
            var seam = new Color32(93, 62, 44, 255);
            for (var plank = 0; plank < 4; plank++)
            {
                var x = plank * 64;
                canvas.Line(x, 0, x, Size, 1.2f, seam, .5f);
                var shade = (plank % 2 == 0 ? 1 : -1) * .035f;
                for (var y = 0; y < Size; y++)
                    for (var dx = 1; dx < 64; dx++)
                        canvas.Shade(x + dx, y, shade);
                var end = (plank * 97 + 40) % Size;
                canvas.Line(x, end, x + 64, end, 1.2f, seam, .45f);
            }
            return canvas.Pixels;
        }

        /// <summary>Küçük, kenarları sarmalanan (tekrar eden) yazılım tuvali.</summary>
        private sealed class Canvas
        {
            public readonly Color32[] Pixels = new Color32[Size * Size];

            public Canvas(Color32 background)
            {
                background.a = 255;
                for (var i = 0; i < Pixels.Length; i++) Pixels[i] = background;
            }

            private static int Wrap(int v) => ((v % Size) + Size) % Size;

            public void Blend(int x, int y, Color32 color, float alpha)
            {
                if (alpha <= 0) return;
                var i = Wrap(y) * Size + Wrap(x);
                var c = Color32.Lerp(Pixels[i], color, Mathf.Clamp01(alpha));
                c.a = 255;
                Pixels[i] = c;
            }

            public void Shade(int x, int y, float amount)
            {
                var i = Wrap(y) * Size + Wrap(x);
                var c = (Color)Pixels[i];
                c = amount > 0 ? Color.Lerp(c, Color.white, amount) : Color.Lerp(c, Color.black, -amount);
                c.a = 1;
                Pixels[i] = c;
            }

            /// <summary>Kalınlığı olan, kenarı yumuşatılmış çizgi.</summary>
            public void Line(float x0, float y0, float x1, float y1, float width, Color32 color, float alpha)
            {
                var a = new Vector2(x0, y0);
                var b = new Vector2(x1, y1);
                var pad = width + 1;
                for (var y = Mathf.FloorToInt(Mathf.Min(y0, y1) - pad); y <= Mathf.CeilToInt(Mathf.Max(y0, y1) + pad); y++)
                    for (var x = Mathf.FloorToInt(Mathf.Min(x0, x1) - pad); x <= Mathf.CeilToInt(Mathf.Max(x0, x1) + pad); x++)
                    {
                        var d = Distance(new Vector2(x + .5f, y + .5f), a, b);
                        Blend(x, y, color, alpha * Mathf.Clamp01(width * .5f + .5f - d));
                    }
            }

            public void Circle(float cx, float cy, float r, Color32 color, float alpha)
            {
                for (var y = Mathf.FloorToInt(cy - r - 1); y <= Mathf.CeilToInt(cy + r + 1); y++)
                    for (var x = Mathf.FloorToInt(cx - r - 1); x <= Mathf.CeilToInt(cx + r + 1); x++)
                    {
                        var d = Vector2.Distance(new Vector2(x + .5f, y + .5f), new Vector2(cx, cy));
                        Blend(x, y, color, alpha * Mathf.Clamp01(r + .5f - d));
                    }
            }

            public void Star(float cx, float cy, float outer, float inner, Color32 color, float alpha)
            {
                var points = new Vector2[10];
                for (var i = 0; i < 10; i++)
                {
                    var angle = i * Mathf.PI / 5 + Mathf.PI / 2;
                    var r = i % 2 == 1 ? inner : outer;
                    points[i] = new Vector2(cx + Mathf.Cos(angle) * r, cy + Mathf.Sin(angle) * r);
                }
                Sampled(cx, cy, outer, color, alpha, p => Inside(points, p));
            }

            public void Heart(float cx, float cy, float size, Color32 color, float alpha) =>
                Sampled(cx, cy, size * 1.4f, color, alpha, p =>
                {
                    // Kalp eğrisi: (x²+y²-1)³ - x²y³ ≤ 0. Unity dokusunda y yukarı doğru artar.
                    var x = (p.x - cx) / size;
                    var y = (p.y - cy) / size + .15f;
                    var k = x * x + y * y - 1;
                    return k * k * k - x * x * y * y * y <= 0;
                });

            public void Wave(float baseline, float amplitude, float wavelength, float width, Color32 color, float alpha)
            {
                for (var x = 0; x < Size; x++)
                {
                    var center = baseline + Mathf.Sin(x / wavelength * Mathf.PI * 2) * amplitude;
                    for (var y = Mathf.FloorToInt(center - width - 2); y <= Mathf.CeilToInt(center + width + 2); y++)
                        Blend(x, y, color, alpha * Mathf.Clamp01(width * .5f + .5f - Mathf.Abs(y + .5f - center)));
                }
            }

            private void Sampled(float cx, float cy, float radius, Color32 color, float alpha, Func<Vector2, bool> inside)
            {
                for (var y = Mathf.FloorToInt(cy - radius - 1); y <= Mathf.CeilToInt(cy + radius + 1); y++)
                    for (var x = Mathf.FloorToInt(cx - radius - 1); x <= Mathf.CeilToInt(cx + radius + 1); x++)
                    {
                        var hits = 0;
                        for (var sy = 0; sy < 4; sy++)
                            for (var sx = 0; sx < 4; sx++)
                                if (inside(new Vector2(x + (sx + .5f) / 4, y + (sy + .5f) / 4))) hits++;
                        Blend(x, y, color, alpha * hits / 16f);
                    }
            }

            private static bool Inside(Vector2[] polygon, Vector2 p)
            {
                var inside = false;
                for (int i = 0, j = polygon.Length - 1; i < polygon.Length; j = i++)
                    if ((polygon[i].y > p.y) != (polygon[j].y > p.y) &&
                        p.x < (polygon[j].x - polygon[i].x) * (p.y - polygon[i].y) / (polygon[j].y - polygon[i].y) + polygon[i].x)
                        inside = !inside;
                return inside;
            }

            private static float Distance(Vector2 p, Vector2 a, Vector2 b)
            {
                var ab = b - a;
                var t = ab.sqrMagnitude < 1e-6f ? 0 : Mathf.Clamp01(Vector2.Dot(p - a, ab) / ab.sqrMagnitude);
                return Vector2.Distance(p, a + ab * t);
            }
        }
    }
}
