using System;
using System.Collections.Generic;
using UnityEngine;
using Random = UnityEngine.Random;

namespace BizimKedimiz.Arcade3D
{
    /// <summary>Referans videolardaki renkler: pembe taşlar, lila tepsi, krem kartlar, pastel tuğlalar.</summary>
    public static class ArcadePalette
    {
        public static readonly Color Tray = ArcadeStage.Hex("#CBBDE6");
        public static readonly Color TrayDeep = ArcadeStage.Hex("#B9A8DD");
        public static readonly Color Pink = ArcadeStage.Hex("#F7CDD4");
        public static readonly Color PinkDeep = ArcadeStage.Hex("#EE9DB0");
        public static readonly Color Yarn = ArcadeStage.Hex("#F28CA2");
        public static readonly Color Card = ArcadeStage.Hex("#B59AE0");
        public static readonly Color Cream = ArcadeStage.Hex("#FBF3E4");
        public static readonly Color Honey = ArcadeStage.Hex("#F6DDA0");
        public static readonly Color Sage = ArcadeStage.Hex("#BFDCB8");
        public static readonly Color Wood = ArcadeStage.Hex("#E7CFA6");
        public static readonly Color Ink = ArcadeStage.Hex("#5B4537");
        public static readonly Color Gold = ArcadeStage.Hex("#F2B84B");

        public static readonly Color[] Bricks =
        {
            ArcadeStage.Hex("#F5B8C2"), ArcadeStage.Hex("#BFE3C9"), ArcadeStage.Hex("#B9D3F0"),
            ArcadeStage.Hex("#F7DFA0"), ArcadeStage.Hex("#D3C2EE"), ArcadeStage.Hex("#F8CBA8")
        };
    }

    /// <summary>Lila çerçeveli tepsi ve üzerinde yuvarlak taşlar (Oyuncağı yakala, Pati sıralaması, XOX, Yumak yarışı).</summary>
    public sealed class TileBoard
    {
        public const float Pitch = 1.12f;
        public readonly List<Transform> Tiles = new();
        public readonly int Columns, Rows;
        private readonly ArcadeStage stage;
        public Transform Tray { get; }

        public TileBoard(ArcadeStage stage, int columns, int rows, Color tile, Color tray, float tileHeight = .26f, int count = -1)
        {
            this.stage = stage;
            Columns = columns;
            Rows = rows;
            var width = columns * Pitch + .55f;
            var depth = rows * Pitch + .55f;
            Tray = stage.Box("Tepsi", null, new Vector3(0, -.2f, 0), new Vector3(width, .4f, depth), .32f, tray, false, .35f).transform;
            stage.Box("Tepsi içi", Tray, new Vector3(0, .19f, 0), new Vector3(width - .32f, .06f, depth - .32f), .03f,
                Color.Lerp(tray, Color.white, .35f), false, .2f);
            stage.Shadow(null, new Vector3(0, -.42f, 0), new Vector2(width * 1.25f, depth * 1.25f), .18f);
            var total = count < 0 ? columns * rows : count;
            for (var i = 0; i < total; i++)
            {
                var piece = stage.Box("Taş " + i, null, Position(i, total), new Vector3(.96f, tileHeight, .96f), .22f, tile, true, .65f, true);
                Tiles.Add(piece.transform);
            }
        }

        /// <summary>Taşın yerel konumu; son satır eksikse ortalanır.</summary>
        public Vector3 Position(int index, int total = -1)
        {
            total = total < 0 ? Columns * Rows : total;
            var row = index / Columns;
            var inRow = Mathf.Min(Columns, total - row * Columns);
            var column = index % Columns;
            var x = (column - (inRow - 1) / 2f) * Pitch;
            var z = ((Rows - 1) / 2f - row) * Pitch;
            return new Vector3(x, .16f, z);
        }

        public float Radius => new Vector2(Columns * Pitch + .55f, Rows * Pitch + .55f).magnitude / 2;

        public void Press(Transform tile)
        {
            var origin = tile.localPosition;
            stage.Animate(.22f, t => tile.localPosition = origin + Vector3.down * Mathf.Sin(t * Mathf.PI) * .09f,
                () => tile.localPosition = origin, ("press", tile));
        }

        public void Paint(Transform tile, Color colour) =>
            tile.GetComponent<MeshRenderer>().sharedMaterial = ArcadeStage.ToonMaterial(colour);
    }

    /// <summary>Yüzü olan pembe yumak; taşlar arasında zıplar, beklerken nefes alır.</summary>
    public sealed class YarnBall
    {
        private static Texture2D yarnTexture;
        private readonly ArcadeStage stage;
        public Transform Root { get; }
        private readonly Transform body, squash, shadow;
        private readonly Vector3 shadowScale;
        private bool hopping;

        public YarnBall(ArcadeStage stage, Vector3 local, float radius = .46f)
        {
            this.stage = stage;
            Root = new GameObject("Yumak") { layer = ArcadeStage.Layer }.transform;
            Root.SetParent(stage.Root, false);
            Root.localPosition = local;
            // Squash and stretch happen on this pivot at the ball's foot, so the ball keeps touching the tile.
            squash = new GameObject("Yumak esnemesi") { layer = ArcadeStage.Layer }.transform;
            squash.SetParent(Root, false);
            body = stage.Ball("Yumak gövdesi", squash, new Vector3(0, radius, 0), radius, ArcadePalette.Yarn, Texture()).transform;
            var collider = Root.gameObject.AddComponent<SphereCollider>();
            collider.center = new Vector3(0, radius, 0);
            collider.radius = radius * 1.25f;
            // The face is a sticker turned towards the camera, so it reads clearly while the body rolls under it.
            var toCamera = -stage.Camera.transform.forward;
            stage.Decal("Yumak yüzü", squash, ArcadeStage.Art("cat-face"), Color.white,
                new Vector3(0, radius, 0) + toCamera * radius * 1.14f, new Vector2(radius * 1.45f, radius * .72f),
                Quaternion.LookRotation(-toCamera, stage.Camera.transform.up));
            var tail = stage.Box("Yumak ipi", squash, new Vector3(radius * .7f, .05f, -radius * .4f), new Vector3(radius * .9f, .05f, .05f), .02f,
                ArcadePalette.Yarn);
            tail.transform.localRotation = Quaternion.Euler(0, 30, 0);
            shadow = stage.Shadow(Root, new Vector3(0, .02f, 0), new Vector2(radius * 2.4f, radius * 2.4f)).transform;
            shadowScale = shadow.localScale;
            stage.Ticked += Idle;
        }

        private void Idle(float now)
        {
            if (hopping || squash == null) return;
            var breath = Mathf.Sin(now * 3.1f);
            squash.localScale = new Vector3(1 + breath * .025f, 1 - breath * .035f, 1 + breath * .025f);
            squash.localRotation = Quaternion.Euler(0, 0, Mathf.Sin(now * 1.7f) * 3f);
        }

        public void HopTo(Vector3 local, float duration = .34f, Action done = null)
        {
            hopping = true;
            var from = Root.localPosition;
            var spinFrom = body.localRotation;
            var axis = Vector3.Cross(Vector3.up, (local - from).normalized);
            const float crouch = .08f;
            var total = crouch + duration;
            stage.Animate(total, t =>
            {
                var time = t * total;
                if (time < crouch)
                {
                    // Anticipation: the ball squats before it jumps.
                    var a = Mathf.Sin(time / crouch * Mathf.PI / 2);
                    squash.localScale = new Vector3(1 + .16f * a, 1 - .2f * a, 1 + .16f * a);
                    squash.localRotation = Quaternion.identity;
                    return;
                }
                var k = (time - crouch) / duration;
                var height = .9f * 4 * k * (1 - k);
                Root.localPosition = Vector3.Lerp(from, local, ArcadeStage.EaseInOut(k)) + Vector3.up * height;
                var stretch = Mathf.Sin(k * Mathf.PI) * .14f;
                squash.localScale = new Vector3(1 - stretch * .6f, 1 + stretch, 1 - stretch * .6f);
                body.localRotation = Quaternion.AngleAxis(360 * k, axis) * spinFrom;
                // The shadow stays on the ground and shrinks while the ball is in the air.
                shadow.localPosition = new Vector3(0, .02f - height, 0);
                shadow.localScale = shadowScale * (1 - .45f * height / .9f);
            }, () =>
            {
                Root.localPosition = local;
                shadow.localPosition = new Vector3(0, .02f, 0);
                shadow.localScale = shadowScale;
                // Landing squash, then back to idle breathing.
                stage.Animate(.26f, t =>
                {
                    var s = Mathf.Sin(t * Mathf.PI) * (1 - t * .4f);
                    squash.localScale = new Vector3(1 + .22f * s, 1 - .26f * s, 1 + .22f * s);
                }, () => hopping = false, squash);
                done?.Invoke();
            }, Root);
        }

        /// <summary>Yakalanınca sevinç zıplaması.</summary>
        public void Cheer()
        {
            stage.Glow(Root, ArcadeStage.Hex("#FFE7A8"), .5f, .8f);
        }

        private static Texture2D Texture()
        {
            if (yarnTexture != null) return yarnTexture;
            const int w = 128, h = 64;
            yarnTexture = new Texture2D(w, h, TextureFormat.RGBA32, true) { wrapMode = TextureWrapMode.Repeat, name = "Yumak ipliği" };
            for (var y = 0; y < h; y++)
            for (var x = 0; x < w; x++)
            {
                var a = Mathf.Sin((x * 2 + y * 3) * .32f);
                var b = Mathf.Sin((x * 2 - y * 4) * .22f + 1.3f);
                var line = Mathf.Max(Mathf.SmoothStep(.7f, 1f, a), Mathf.SmoothStep(.75f, 1f, b) * .8f);
                var v = 1 - line * .2f + Mathf.SmoothStep(.85f, 1f, a) * .08f;
                yarnTexture.SetPixel(x, y, new Color(v, v * .97f, v * .98f, 1));
            }
            yarnTexture.Apply();
            return yarnTexture;
        }
    }

    /// <summary>Hafıza kartı: üstte pati deseni, döndürülünce krem yüzde simge.</summary>
    public sealed class MemoryCard
    {
        private readonly ArcadeStage stage;
        public Transform Root { get; }
        private readonly Transform pivot;
        private readonly Renderer[] face;
        public bool Open { get; private set; }

        public MemoryCard(ArcadeStage stage, Vector3 local, string icon, Color tint)
        {
            this.stage = stage;
            Root = new GameObject("Kart") { layer = ArcadeStage.Layer }.transform;
            Root.SetParent(stage.Root, false);
            Root.localPosition = local;
            pivot = new GameObject("Kart pivotu") { layer = ArcadeStage.Layer }.transform;
            pivot.SetParent(Root, false);
            pivot.localPosition = new Vector3(0, .12f, 0);
            var size = new Vector3(.98f, .2f, 1.18f);
            var card = stage.Box("Kart gövdesi", pivot, Vector3.zero, size, .2f, ArcadePalette.Card, true, .75f);
            card.GetComponent<BoxCollider>().size = size + Vector3.up * .3f;
            stage.Decal("Pati", pivot, ArcadeStage.IconArt("paw"), new Color(1, 1, 1, .92f), new Vector3(0, .101f, 0), new Vector2(.62f, .62f));
            var plate = stage.Box("Krem yüz", pivot, new Vector3(0, -.09f, 0), new Vector3(.84f, .04f, 1.04f), .02f, ArcadePalette.Cream);
            var symbol = stage.Decal("Simge", pivot, ArcadeStage.IconArt(icon), tint, new Vector3(0, -.115f, 0), new Vector2(.62f, .62f),
                Quaternion.Euler(-90, 0, 0));
            // The face is only drawn while the card is turned, so it can never bleed through a closed card.
            face = new Renderer[] { plate.GetComponent<Renderer>(), symbol.GetComponent<Renderer>() };
            foreach (var renderer in face) renderer.enabled = false;
            stage.Shadow(Root, new Vector3(0, .01f, 0), new Vector2(1.4f, 1.6f), .16f);
        }

        public void Flip(bool open, Action done = null)
        {
            Open = open;
            if (open) foreach (var renderer in face) renderer.enabled = true;
            var from = pivot.localRotation;
            var to = Quaternion.Euler(0, 0, open ? 180 : 0);
            stage.Animate(.34f, t =>
            {
                var e = ArcadeStage.EaseInOut(t);
                pivot.localRotation = Quaternion.Slerp(from, to, e);
                pivot.localPosition = new Vector3(0, .12f + Mathf.Sin(t * Mathf.PI) * .55f, 0);
            }, () =>
            {
                if (!Open) foreach (var renderer in face) renderer.enabled = false;
                done?.Invoke();
            }, pivot);
        }

        public void Wrong()
        {
            stage.Shake(Root, .12f);
            stage.Glow(pivot, ArcadeStage.Hex("#F08A9A"), .45f, .55f);
        }

        public void Celebrate()
        {
            stage.Glow(pivot, ArcadeStage.Hex("#FFE7A8"), .7f, .85f);
            var origin = Root.localPosition;
            stage.Animate(.45f, t => Root.localPosition = origin + Vector3.up * Mathf.Sin(t * Mathf.PI) * .35f, () => Root.localPosition = origin,
                Root);
            foreach (var renderer in pivot.GetComponentsInChildren<MeshRenderer>())
                if (renderer.name == "Krem yüz") renderer.sharedMaterial = ArcadeStage.ToonMaterial(ArcadeStage.Hex("#FFF1C9"));
        }
    }

    /// <summary>Ahşap taban üstünde pastel, kedi yüzlü tuğlalar (Pati kulesi, Ortak kule).</summary>
    public sealed class TowerScene
    {
        public const float BrickHeight = .34f;
        public const float Span = 4.2f;
        public const float Depth = 2.3f;
        private readonly ArcadeStage stage;
        private int count;

        public TowerScene(ArcadeStage stage)
        {
            this.stage = stage;
            var plank = stage.Box("Ahşap taban", null, new Vector3(0, -.28f, 0), new Vector3(Span * 1.18f, .4f, Depth * 1.5f), .14f,
                ArcadePalette.Wood, false, .15f);
            for (var i = -1; i <= 1; i++)
                stage.Box("Tahta çizgisi", plank.transform, new Vector3(0, .201f, i * Depth * .42f), new Vector3(Span * 1.12f, .01f, .03f), 0,
                    ArcadeStage.Hex("#D8BC8E"));
            stage.Decal("Pati izi", plank.transform, ArcadeStage.IconArt("paw"), new Color(.78f, .62f, .45f, .5f),
                new Vector3(Span * .5f, .205f, -Depth * .55f), new Vector2(.35f, .35f));
            stage.Shadow(null, new Vector3(0, -.47f, 0), new Vector2(Span * 1.7f, Depth * 2.1f), .2f);
        }

        public static float WorldX(float percent) => (percent - 50f) / 100f * Span;
        public static float WorldWidth(float percent) => percent / 100f * Span;
        public float TopY(int floors) => floors * BrickHeight;

        /// <summary>Sol kenarı ve genişliği yüzde olarak verilen tuğla.</summary>
        public GameObject Brick(float left, float width, int floor, int colourIndex = -1)
        {
            var colour = ArcadePalette.Bricks[(colourIndex < 0 ? count++ : colourIndex) % ArcadePalette.Bricks.Length];
            var w = Mathf.Max(.05f, WorldWidth(width));
            var brick = stage.Box("Tuğla " + floor, null, new Vector3(WorldX(left) + w / 2, floor * BrickHeight + BrickHeight / 2, 0),
                new Vector3(w, BrickHeight - .02f, Depth), .09f, colour, false, .6f, true);
            if (w > .7f)
                stage.Decal("Kedi yüzü", brick.transform, ArcadeStage.Art("cat-face"), Color.white,
                    new Vector3(0, 0, -Depth / 2 - .004f), new Vector2(Mathf.Min(.56f, w * .5f), Mathf.Min(.28f, w * .25f)),
                    Quaternion.identity);
            return brick;
        }

        /// <summary>Kesilen parçayı takla attırarak düşürür ve kaybeder.</summary>
        public void Drop(GameObject piece, float direction)
        {
            var from = piece.transform.localPosition;
            var spin = Quaternion.Euler(Random.Range(-35f, 35f), Random.Range(-25f, 25f), -direction * Random.Range(120f, 200f));
            var push = Random.Range(1f, 1.6f);
            var baseScale = piece.transform.localScale;
            stage.Animate(1.1f, t =>
            {
                if (piece == null) return;
                // Tips over the edge first, then falls with gravity.
                var tip = Mathf.Clamp01(t / .18f);
                var fall = Mathf.Max(0, t - .1f);
                piece.transform.localPosition = from + new Vector3(direction * (push * t + .15f * tip), .06f * tip - 7f * fall * fall, -.5f * t);
                piece.transform.localRotation = Quaternion.SlerpUnclamped(Quaternion.identity, spin, ArcadeStage.EaseOut(t) * 1.2f);
                piece.transform.localScale = baseScale * (t < .8f ? 1 : 1 - (t - .8f) / .2f);
            }, () => UnityEngine.Object.Destroy(piece), piece);
        }

        /// <summary>Tuğla yukarıdan iner, ezilip toparlanır ve iki yanından toz kalkar.</summary>
        public void Land(GameObject brick, float height = .12f, bool perfect = false)
        {
            var target = brick.transform.localPosition;
            var start = target + Vector3.up * height;
            brick.transform.localPosition = start;
            var width = brick.GetComponent<MeshFilter>().sharedMesh.bounds.size.x;
            stage.Animate(.1f, t => brick.transform.localPosition = Vector3.Lerp(start, target, t * t), () =>
            {
                brick.transform.localPosition = target;
                var baseScale = brick.transform.localScale;
                stage.Animate(.34f, t =>
                {
                    // Damped squash: flattens on impact, overshoots a little, settles.
                    var s = Mathf.Sin(t * Mathf.PI * 2.2f) * Mathf.Exp(-4.5f * t) * .11f;
                    brick.transform.localScale = new Vector3(baseScale.x * (1 + s * .5f), baseScale.y * (1 - s), baseScale.z * (1 + s * .5f));
                }, () => brick.transform.localScale = baseScale, ("punch", brick.transform));
                var foot = target + Vector3.down * (BrickHeight / 2);
                stage.Puff(foot, width / 2 + .25f, perfect ? 12 : 8);
                stage.Kick(perfect ? .06f : .035f);
                if (perfect)
                {
                    stage.Glow(brick.transform, ArcadeStage.Hex("#FFF4D6"), .6f, .9f);
                    stage.Ring(target + Vector3.up * (BrickHeight / 2 + .01f), Mathf.Max(width, 1.6f) * 1.5f, new Color(1, .93f, .7f, .9f));
                }
            }, brick);
        }

        /// <summary>Hareketli tuğlanın hafif süzülmesi ve gidiş yönüne eğilmesi.</summary>
        public static void Hover(GameObject brick, float baseY, float now, float direction)
        {
            var p = brick.transform.localPosition;
            brick.transform.localPosition = new Vector3(p.x, baseY + Mathf.Sin(now * 4.2f) * .018f, p.z);
            var tilt = Quaternion.Euler(0, 0, -direction * 1.6f + Mathf.Sin(now * 2.6f) * .6f);
            brick.transform.localRotation = Quaternion.Slerp(brick.transform.localRotation, tilt, .15f);
        }
    }

    /// <summary>XOX pulu: pembe pati (ev sahibi) veya lila kalp (partner).</summary>
    public static class XoxToken
    {
        public static GameObject Create(ArcadeStage stage, Vector3 local, bool host)
        {
            var colour = host ? ArcadePalette.PinkDeep : ArcadePalette.Card;
            var token = stage.Box(host ? "Pati pulu" : "Kalp pulu", null, local + Vector3.up * 2.5f, new Vector3(.78f, .22f, .78f), .3f, colour,
                false, .7f, true);
            stage.Decal("Pul simgesi", token.transform, ArcadeStage.IconArt(host ? "paw" : "heartfill"), Color.white,
                new Vector3(0, .111f, 0), new Vector2(.5f, .5f));
            var target = local + Vector3.up * .3f;
            stage.Animate(.32f, t => token.transform.localPosition = Vector3.Lerp(target + Vector3.up * 2.5f, target, t * t),
                () => stage.Punch(token.transform, .2f, .25f), token);
            return token;
        }
    }
}
