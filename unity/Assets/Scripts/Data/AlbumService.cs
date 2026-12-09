using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace BizimKedimiz.Data
{
    public sealed class AlbumService : IDisposable
    {
        public const int Capacity = 20;
        public const int MaxEdge = 900;
        public const int MaxDataUrlLength = 180000;
        private const string Prefix = "data:image/jpeg;base64,";

        private readonly IHouseDatabase database;
        private readonly string path;
        private readonly string uid;
        private readonly Func<bool> online;
        private bool disposed;

        public AlbumService(IHouseDatabase database, string roomId, string uid, Func<bool> online)
        {
            this.database = database;
            path = $"rooms/{roomId}/memories";
            this.uid = uid;
            this.online = online;
        }

        public sealed class Photo
        {
            public string Id { get; internal set; }
            public string Image { get; internal set; }
            public string Caption { get; internal set; }
            public string Uid { get; internal set; }
            public long At { get; internal set; }
        }

        public async Task<IReadOnlyList<Photo>> List()
        {
            CheckActive();
            var entries = await database.Read(path);
            CheckActive();
            return HouseJson.Entries(entries).Select(entry => new Photo
            {
                Id = entry.Key, Image = (string)entry.Value["image"],
                Caption = (string)entry.Value["caption"], Uid = (string)entry.Value["uid"],
                At = (long?)entry.Value["at"] ?? 0
            }).OrderByDescending(photo => photo.At).ToArray();
        }

        public Task<string> Upload(Camera camera, string caption = "", LayerMask extraUiLayers = default)
        {
            CheckOnline();
            if (caption == null || caption.Length > 200)
                throw new ArgumentException("Fotoğraf açıklaması en fazla 200 karakter olabilir.", nameof(caption));
            return Save(Capture(camera, extraUiLayers), caption);
        }

        /// <summary>Telefon galerisinden seçilen bir fotoğrafı (en fazla 900 px, JPEG) albüme ekler.</summary>
        public Task<string> UploadImage(Texture2D source, string caption = "")
        {
            CheckOnline();
            if (source == null) throw new ArgumentNullException(nameof(source));
            if (caption == null || caption.Length > 200)
                throw new ArgumentException("Fotoğraf açıklaması en fazla 200 karakter olabilir.", nameof(caption));
            return Save(Encode(source), caption);
        }

        public static string Encode(Texture2D source)
        {
            var size = Fit(source.width, source.height);
            var target = RenderTexture.GetTemporary(size.x, size.y, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB);
            var texture = new Texture2D(size.x, size.y, TextureFormat.RGB24, false);
            var previous = RenderTexture.active;
            try
            {
                Graphics.Blit(source, target);
                RenderTexture.active = target;
                texture.ReadPixels(new Rect(0, 0, size.x, size.y), 0, 0);
                foreach (var quality in new[] { 82, 70, 58, 45, 32, 20 })
                {
                    var bytes = texture.EncodeToJPG(quality);
                    if (FitsPayload(bytes.Length)) return Prefix + Convert.ToBase64String(bytes);
                }
                throw new InvalidOperationException("Fotoğraf albüm boyut sınırına sığmadı.");
            }
            finally
            {
                RenderTexture.active = previous;
                UnityEngine.Object.Destroy(texture);
                RenderTexture.ReleaseTemporary(target);
            }
        }

        private async Task<string> Save(string image, string caption)
        {
            for (var attempt = 0; ; attempt++)
            {
                var existing = await List();
                var slot = Enumerable.Range(0, Capacity).Select(id => id.ToString(
                    System.Globalization.CultureInfo.InvariantCulture))
                    .FirstOrDefault(id => existing.All(photo => photo.Id != id));
                if (slot == null) throw new InvalidOperationException("Albüm dolu.");
                CheckOnline();
                try
                {
                    await database.Update(path, new Dictionary<string, object>
                    {
                        [slot] = new Dictionary<string, object>
                        {
                            ["uid"] = uid, ["image"] = image, ["caption"] = caption, ["at"] = HouseJson.Timestamp
                        }
                    });
                    return slot;
                }
                catch (Exception error) when (attempt < 2 &&
                    error.ToString().IndexOf("permission", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    // The other member may have used the same slot after the read.
                }
            }
        }

        public async Task Delete(string id)
        {
            CheckOnline();
            if (!int.TryParse(id, out var slot) || slot < 0 || slot >= Capacity ||
                id != slot.ToString(System.Globalization.CultureInfo.InvariantCulture))
                throw new ArgumentException("Geçersiz fotoğraf yuvası.", nameof(id));
            var entry = await database.Read(path + "/" + id);
            CheckOnline();
            if ((string)entry?["uid"] != uid)
                throw new InvalidOperationException("Fotoğrafı yalnızca yükleyen üye silebilir.");
            await database.Update(path, new Dictionary<string, object> { [id] = null });
        }

        public static Vector2Int Fit(int width, int height)
        {
            if (width <= 0 || height <= 0) throw new ArgumentOutOfRangeException(nameof(width));
            var ratio = Math.Min(1, (double)MaxEdge / Math.Max(width, height));
            return new Vector2Int(Math.Max(1, (int)Math.Round(width * ratio)),
                Math.Max(1, (int)Math.Round(height * ratio)));
        }

        public static bool FitsPayload(int jpegBytes) =>
            jpegBytes > 0 && Prefix.Length + (jpegBytes + 2L) / 3 * 4 <= MaxDataUrlLength;

        public static string Capture(Camera camera, LayerMask extraUiLayers = default)
        {
            if (camera == null) throw new ArgumentNullException(nameof(camera));
            var size = Fit(camera.pixelWidth, camera.pixelHeight);
            var target = RenderTexture.GetTemporary(size.x, size.y, 24, RenderTextureFormat.ARGB32);
            var texture = new Texture2D(size.x, size.y, TextureFormat.RGB24, false);
            var previousTarget = camera.targetTexture;
            var previousActive = RenderTexture.active;
            var previousMask = camera.cullingMask;
            var previousRect = camera.rect;
            try
            {
                camera.cullingMask &= ~(LayerMask.GetMask("UI") | extraUiLayers.value);
                camera.rect = new Rect(0, 0, 1, 1);
                if (GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset)
                {
                    RenderPipeline.SubmitRenderRequest(camera,
                        new UniversalRenderPipeline.SingleCameraRequest { destination = target });
                }
                else
                {
                    camera.targetTexture = target;
                    camera.Render();
                }
                RenderTexture.active = target;
                texture.ReadPixels(new Rect(0, 0, size.x, size.y), 0, 0);
                foreach (var quality in new[] { 80, 65, 50, 35, 20, 10 })
                {
                    var bytes = texture.EncodeToJPG(quality);
                    if (FitsPayload(bytes.Length)) return Prefix + Convert.ToBase64String(bytes);
                }
                throw new InvalidOperationException("Fotoğraf albüm boyut sınırına sığmadı.");
            }
            finally
            {
                camera.targetTexture = previousTarget;
                camera.cullingMask = previousMask;
                camera.rect = previousRect;
                RenderTexture.active = previousActive;
                UnityEngine.Object.Destroy(texture);
                RenderTexture.ReleaseTemporary(target);
            }
        }

        private void CheckActive()
        {
            if (disposed) throw new ObjectDisposedException(nameof(AlbumService));
        }

        private void CheckOnline()
        {
            CheckActive();
            if (!online()) throw new InvalidOperationException("Albüm için internet bağlantısı gerekiyor.");
        }

        public void Dispose() => disposed = true;
    }
}
