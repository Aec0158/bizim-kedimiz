using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;
using UnityEngine.Video;

namespace BizimKedimiz
{
    // Ortak sohbet: yazma alanı altta sabit, fotoğraf/video/dosya ve tek görüntülemelik medya.
    internal sealed partial class GameMenus
    {
        private const long PhotoLimit = 8_000_000, VideoLimit = 15_000_000, FileLimit = 10_000_000;
        private VisualElement chatComposer, chatViewer;
        private bool sendOnce;

        private void ClearChat()
        {
            chatComposer?.RemoveFromHierarchy();
            chatComposer = null;
            content?.RemoveFromClassList("chat-mode");
            CloseViewer();
        }

        private async void ShowChat()
        {
            HideHeading();
            var head = Card(null, null, "chat-head");
            var row = Row(head, "menu-profile-row");
            var partnerAvatar = Avatar(Initial(PartnerName), "menu-avatar-soft");
            row.Add(partnerAvatar);
            var who = new VisualElement();
            who.AddToClassList("menu-list-copy");
            var partnerLabel = Text(PartnerName, "menu-list-title");
            who.Add(partnerLabel);
            var presence = Text("Ortak sohbetiniz", "menu-list-detail");
            who.Add(presence);
            row.Add(who);
            row.Add(IconButton("Defter", "notebook", () => { ResetContent(); ShowLocalNotes(); }, "menu-soft-button"));
            content.AddToClassList("chat-mode");

            var list = new VisualElement { name = "chat-list" };
            list.AddToClassList("chat-list");
            content.Add(list);
            var status = Text("Sohbet yükleniyor…", "chat-status");
            list.Add(status);

            string partner;
            try
            {
                var owner = await cloud.Owner();
                if (list.panel == null) return;
                if (owner == null)
                {
                    status.text = "Ev sahibi katılım isteğini onayladığında burada yazışabilirsiniz.";
                    return;
                }
                partner = owner == cloud.UserId ? (string)await cloud.Partner() : owner;
                await EnsureHome();
                if (list.panel == null) return;
                partnerLabel.text = PartnerName;
                partnerAvatar.Q<Label>().text = Initial(PartnerName);
                if (partner == null)
                {
                    status.text = "Partnerin ortak eve katılınca burada yazışabilirsiniz.";
                    return;
                }
            }
            catch (Exception error)
            {
                status.text = error.Message;
                return;
            }

            ShowPartnerPresence(presence, list);
            BuildComposer(partner, list);
            JToken previous = null;
            var loading = false;
            await Refresh();
            if (list.panel != null) list.schedule.Execute(() => _ = Refresh()).Every(2500);
            return;

            async Task Refresh()
            {
                if (loading || list.panel == null) return;
                loading = true;
                try
                {
                    var data = await cloud.Notes();
                    if (list.panel == null || previous != null && JToken.DeepEquals(previous, data)) return;
                    var first = previous == null;
                    previous = data;
                    RenderMessages(list, data);
                    ScrollToEnd(first);
                }
                catch (OperationCanceledException) { }
                catch (Exception error) { status.text = error.Message; }
                finally { loading = false; }
            }
        }

        /// <summary>Başlıktaki alt satır: partnerin "Çevrimiçi" ya da "En son … önce görüldü" durumu (kural PresenceStatus'ta).</summary>
        private void ShowPartnerPresence(Label label, VisualElement owner)
        {
            WatchPartner();
            void Update()
            {
                var text = PartnerPresenceText;
                label.text = text ?? "Ortak sohbetiniz";
                label.EnableInClassList("chat-presence-online", text != null && PartnerOnline);
            }
            Update();
            owner.schedule.Execute(Update).Every(2000).Until(() => owner.panel == null);
        }

        private void ScrollToEnd(bool immediate)
        {
            content.schedule.Execute(() => content.scrollOffset = new Vector2(0, content.contentContainer.layout.height)).StartingIn(immediate ? 60 : 30);
        }

        private void RenderMessages(VisualElement list, JToken data)
        {
            list.Clear();
            var entries = HouseJson.Entries(data).OrderBy(e => (long?)e.Value["at"] ?? 0).ToArray();
            if (entries.Length == 0)
            {
                var empty = new VisualElement();
                empty.AddToClassList("menu-empty");
                empty.Add(Avatar(Initial(PartnerName), "menu-empty-avatar"));
                empty.Add(Text(PartnerName, "menu-empty-title"));
                empty.Add(Text("Bir mesaj, gününü güzelleştirebilir.\nİlk küçük notunu bırak ♡", "menu-empty-copy"));
                list.Add(empty);
                return;
            }
            string lastDay = null;
            foreach (var (id, message) in entries)
            {
                var at = DateTimeOffset.FromUnixTimeMilliseconds((long?)message["at"] ?? 0).ToOffset(TimeSpan.FromHours(3));
                var day = at.ToString("d MMMM dddd", Turkish);
                if (day != lastDay)
                {
                    list.Add(Text(day, "chat-day"));
                    lastDay = day;
                }
                var own = (string)message["uid"] == cloud.UserId;
                var bubble = new VisualElement();
                bubble.AddToClassList("chat-bubble");
                bubble.AddToClassList(own ? "chat-own" : "chat-theirs");
                list.Add(bubble);
                var media = (string)message["media"];
                if (media != null) bubble.Add(MediaBlock(media, message, own));
                var text = (string)message["text"];
                if (media == null || !string.IsNullOrEmpty(text) && !IsMediaLabel(text)) bubble.Add(Text(text, "chat-text"));
                bubble.Add(Text(at.ToString("HH:mm"), "chat-time"));
                if (own && media == null) AddDelete(bubble, id);
            }
        }

        private static bool IsMediaLabel(string text) => text is "Fotoğraf" or "Video" or "Dosya" or "Tek görüntülemelik fotoğraf" or "Tek görüntülemelik video";

        private void AddDelete(VisualElement bubble, string id)
        {
            bubble.RegisterCallback<PointerDownEvent>(evt =>
            {
                if (evt.clickCount < 2) return;
                var confirm = ActionButton("Mesajı sil", null, "menu-text-button");
                confirm.clicked += async () =>
                {
                    try { await cloud.DeleteNote(id); bubble.RemoveFromHierarchy(); }
                    catch (Exception error) { Debug.LogWarning(error.Message); }
                };
                if (bubble.Q(className: "menu-text-button") == null) bubble.Add(confirm);
            });
        }

        // ---------- Medya balonları ----------

        private VisualElement MediaBlock(string id, JToken message, bool own)
        {
            var kind = (string)message["kind"] ?? "file";
            var once = (bool?)message["once"] == true;
            var size = (long?)message["size"] ?? 0;
            var block = new Button();
            block.AddToClassList("chat-media");
            var label = Text("", "chat-media-label");
            var detail = Text(SizeText(size), "chat-media-detail");

            if (once)
            {
                block.AddToClassList("chat-media-once");
                block.Add(Icon(kind == "video" ? "play" : "camera", "chat-media-icon"));
                var copy = new VisualElement();
                copy.Add(label);
                copy.Add(detail);
                block.Add(copy);
                label.text = kind == "video" ? "Tek görüntülemelik video" : "Tek görüntülemelik fotoğraf";
                detail.text = own ? "Gönderildi" : "Açmak için dokun";
                _ = UpdateOnceState(id, own, detail, block);
                block.clicked += () => _ = OpenMedia(id, kind, (string)message["name"], true, own, detail, block);
                return block;
            }

            switch (kind)
            {
                case "photo":
                    block.AddToClassList("chat-media-photo");
                    var image = new Image { scaleMode = ScaleMode.ScaleAndCrop };
                    image.AddToClassList("chat-photo");
                    block.Add(image);
                    _ = LoadThumbnail(id, image, detail);
                    block.Add(detail);
                    break;
                case "video":
                    block.Add(Icon("play", "chat-media-icon"));
                    var videoCopy = new VisualElement();
                    label.text = "Video";
                    videoCopy.Add(label);
                    videoCopy.Add(detail);
                    block.Add(videoCopy);
                    break;
                default:
                    block.Add(Icon("clip", "chat-media-icon"));
                    var fileCopy = new VisualElement();
                    label.text = (string)message["name"] ?? "Dosya";
                    fileCopy.Add(label);
                    fileCopy.Add(detail);
                    block.Add(fileCopy);
                    break;
            }
            block.clicked += () => _ = OpenMedia(id, kind, (string)message["name"], false, own, detail, block);
            return block;
        }

        private static string SizeText(long bytes) =>
            bytes >= 1_000_000 ? $"{bytes / 1_000_000f:0.0} MB" : bytes > 0 ? $"{Math.Max(1, bytes / 1000)} KB" : "";

        private async Task UpdateOnceState(string id, bool own, Label detail, VisualElement block)
        {
            try
            {
                var info = await cloud.MediaInfo(id);
                if (detail.panel == null) return;
                var opened = info?["openedAt"] != null;
                if (info == null || opened)
                {
                    detail.text = own ? "Açıldı" : "Açıldı · artık görüntülenemez";
                    block.SetEnabled(false);
                }
                else if (own) detail.text = "Gönderildi · henüz açılmadı";
            }
            catch (Exception) { /* durum bir sonraki yenilemede tekrar denenir */ }
        }

        private static string CachePath(string id, string name)
        {
            var folder = Path.Combine(Application.temporaryCachePath, "sohbet");
            Directory.CreateDirectory(folder);
            var extension = Path.GetExtension(name ?? "");
            return Path.Combine(folder, id + (string.IsNullOrEmpty(extension) ? "" : extension));
        }

        private async Task<byte[]> FetchMedia(string id, string name, Label progress)
        {
            var path = CachePath(id, name);
            if (File.Exists(path)) return File.ReadAllBytes(path);
            var info = await cloud.MediaInfo(id);
            if (info == null) throw new InvalidOperationException("Bu medya artık yok.");
            if ((bool?)info["ready"] != true) throw new InvalidOperationException("Medya henüz yükleniyor.");
            var bytes = await cloud.DownloadMedia(id, (int)info["count"], p => { if (progress != null) progress.text = $"İndiriliyor %{Mathf.RoundToInt(p * 100)}"; });
            File.WriteAllBytes(path, bytes);
            return bytes;
        }

        private async Task LoadThumbnail(string id, Image image, Label detail)
        {
            // Wait until the bubble is attached; a cached photo would otherwise load before it is on screen.
            await Task.Yield();
            try
            {
                var bytes = await FetchMedia(id, ".jpg", detail);
                if (image.panel == null) return;
                var texture = new Texture2D(2, 2);
                texture.LoadImage(bytes, true);
                image.image = texture;
                image.RegisterCallback<DetachFromPanelEvent>(_ => Destroy(texture));
                detail.text = "";
            }
            catch (Exception error) { detail.text = error.Message; }
        }

        private async Task OpenMedia(string id, string kind, string name, bool once, bool own, Label detail, VisualElement block)
        {
            try
            {
                if (once && !own)
                {
                    var info = await cloud.MediaInfo(id);
                    if (info == null || info["openedAt"] != null) throw new InvalidOperationException("Bu medya zaten açıldı.");
                    await cloud.MarkOpened(id);
                }
                var bytes = once ? await cloud.DownloadMedia(id, (int)(await cloud.MediaInfo(id))["count"],
                        p => detail.text = $"Açılıyor %{Mathf.RoundToInt(p * 100)}")
                    : await FetchMedia(id, name ?? (kind == "photo" ? ".jpg" : kind == "video" ? ".mp4" : ""), detail);
                detail.text = once ? "Açıldı" : SizeText(bytes.Length);
                switch (kind)
                {
                    case "photo": ShowPhoto(bytes, once ? () => FinishOnce(id, own, detail, block) : null); break;
                    case "video": ShowVideo(bytes, id, once ? () => FinishOnce(id, own, detail, block) : null); break;
                    default: SaveFile(bytes, name ?? "dosya", detail); break;
                }
            }
            catch (Exception error) { detail.text = error.Message; }
        }

        private void FinishOnce(string id, bool own, Label detail, VisualElement block)
        {
            detail.text = "Açıldı · artık görüntülenemez";
            block.SetEnabled(false);
            if (!own) _ = DeleteOnce(id);
        }

        private async Task DeleteOnce(string id)
        {
            try
            {
                var info = await cloud.MediaInfo(id);
                if (info != null) await cloud.DeleteMedia(id, (int)info["count"]);
            }
            catch (Exception error) { Debug.LogWarning("Tek görüntülemelik medya silinemedi: " + error.Message); }
        }

        private static void SaveFile(byte[] bytes, string name, Label detail)
        {
            var path = Path.Combine(Application.temporaryCachePath, Path.GetFileName(name));
            File.WriteAllBytes(path, bytes);
#if UNITY_ANDROID || UNITY_IOS
            NativeFilePicker.ExportFile(path, success => detail.text = success ? "Kaydedildi" : "Kaydetme iptal edildi");
#else
            detail.text = "Kaydedildi: " + path;
#endif
        }

        // ---------- Tam ekran görüntüleyici ----------

        private void ShowPhoto(byte[] bytes, Action closed)
        {
            var texture = new Texture2D(2, 2);
            texture.LoadImage(bytes, true);
            var viewer = OpenViewer(() => { Destroy(texture); closed?.Invoke(); });
            var image = new Image { image = texture, scaleMode = ScaleMode.ScaleToFit };
            image.AddToClassList("chat-viewer-media");
            viewer.Insert(0, image);
        }

        private void ShowVideo(byte[] bytes, string id, Action closed)
        {
            var path = Path.Combine(Application.temporaryCachePath, "video-" + id + ".mp4");
            File.WriteAllBytes(path, bytes);
            var host = new GameObject("Sohbet videosu");
            var player = host.AddComponent<VideoPlayer>();
            var target = new RenderTexture(720, 1280, 0) { name = "Sohbet videosu" };
            player.source = VideoSource.Url;
            player.url = "file://" + path;
            player.renderMode = VideoRenderMode.RenderTexture;
            player.targetTexture = target;
            player.audioOutputMode = VideoAudioOutputMode.Direct;
            player.isLooping = false;
            var image = new Image { image = target, scaleMode = ScaleMode.ScaleToFit };
            image.AddToClassList("chat-viewer-media");
            player.prepareCompleted += p =>
            {
                if (p.width > 0 && p.height > 0)
                {
                    target.Release();
                    target.width = (int)p.width;
                    target.height = (int)p.height;
                    target.Create();
                }
                p.Play();
            };
            player.Prepare();
            var viewer = OpenViewer(() =>
            {
                Destroy(host);
                target.Release();
                Destroy(target);
                if (closed != null) File.Delete(path);
                closed?.Invoke();
            });
            viewer.Insert(0, image);
        }

        private VisualElement OpenViewer(Action closed)
        {
            CloseViewer();
            chatViewer = new VisualElement { name = "chat-viewer" };
            chatViewer.AddToClassList("chat-viewer");
            var close = IconButton("Kapat", "close", CloseViewer, "chat-viewer-close");
            chatViewer.Add(close);
            chatViewer.userData = closed;
            page.Add(chatViewer);
            return chatViewer;
        }

        private void CloseViewer()
        {
            if (chatViewer == null) return;
            var closed = chatViewer.userData as Action;
            chatViewer.RemoveFromHierarchy();
            chatViewer = null;
            closed?.Invoke();
        }

        // ---------- Yazma alanı ----------

        private void BuildComposer(string partner, VisualElement list)
        {
            ClearChat();
            chatComposer = new VisualElement { name = "chat-composer" };
            chatComposer.AddToClassList("chat-composer");
            var tray = new VisualElement();
            tray.AddToClassList("chat-tray");
            tray.style.display = DisplayStyle.None;
            var progress = Text("", "chat-progress");
            progress.style.display = DisplayStyle.None;
            chatComposer.Add(progress);
            chatComposer.Add(tray);

            var once = new Toggle("Tek görüntülemelik") { value = sendOnce };
            once.AddToClassList("chat-once-toggle");
            once.RegisterValueChangedCallback(evt => sendOnce = evt.newValue);
            tray.Add(IconButton("Fotoğraf", "images", () => Pick("photo"), "chat-tray-button"));
            tray.Add(IconButton("Video", "play", () => Pick("video"), "chat-tray-button"));
            tray.Add(IconButton("Dosya", "clip", () => Pick("file"), "chat-tray-button"));
            tray.Add(once);

            var row = Row(chatComposer, "chat-row");
            var attach = IconButton("", "plus", () =>
                tray.style.display = tray.style.display == DisplayStyle.None ? DisplayStyle.Flex : DisplayStyle.None, "chat-attach");
            row.Add(attach);
            var field = new TextField { maxLength = 1000, multiline = true };
            field.AddToClassList("chat-field");
            field.textEdition.placeholder = "Ona küçük bir not bırak…";
            row.Add(field);
            var send = IconButton("", "send", null, "chat-send");
            row.Add(send);
            RequireText(field, send);
            send.clicked += async () =>
            {
                var value = field.value.Trim();
                if (value.Length == 0) return;
                send.SetEnabled(false);
                try
                {
                    await cloud.SendMessage(value);
                    field.value = "";
                    ScrollToEnd(false);
                }
                catch (Exception error) { ShowProgress(error.Message); }
                finally { send.SetEnabled(!string.IsNullOrWhiteSpace(field.value)); }
            };
            safeArea.Insert(safeArea.IndexOf(footer), chatComposer);
            return;

            void ShowProgress(string text)
            {
                progress.text = text;
                progress.style.display = string.IsNullOrEmpty(text) ? DisplayStyle.None : DisplayStyle.Flex;
            }

            void Pick(string kind)
            {
                tray.style.display = DisplayStyle.None;
                var oneTime = sendOnce && kind != "file";
#if UNITY_ANDROID || UNITY_IOS
                switch (kind)
                {
                    case "photo": NativeGallery.GetImageFromGallery(path => { if (path != null) _ = SendPicked(path, kind, oneTime); }, "Fotoğraf seç"); break;
                    case "video": NativeGallery.GetVideoFromGallery(path => { if (path != null) _ = SendPicked(path, kind, oneTime); }, "Video seç"); break;
                    default: NativeFilePicker.PickFile(path => { if (path != null) _ = SendPicked(path, kind, false); }, "*/*"); break;
                }
#elif UNITY_EDITOR
                var path = UnityEditor.EditorUtility.OpenFilePanel("Gönderilecek dosya", "", kind == "photo" ? "jpg,jpeg,png" : kind == "video" ? "mp4,mov" : "");
                if (!string.IsNullOrEmpty(path)) _ = SendPicked(path, kind, oneTime);
#else
                ShowProgress("Medya gönderme telefondaki uygulamada çalışır.");
#endif
            }

            async Task SendPicked(string path, string kind, bool oneTime)
            {
                try
                {
                    byte[] bytes;
                    string mime;
                    var name = Path.GetFileName(path);
                    if (kind == "photo")
                    {
                        bytes = Photo(path);
                        mime = "image/jpeg";
                        name = Path.ChangeExtension(name, ".jpg");
                    }
                    else
                    {
                        bytes = File.ReadAllBytes(path);
                        mime = kind == "video" ? "video/mp4" : MimeFor(name);
                    }
                    var limit = kind == "photo" ? PhotoLimit : kind == "video" ? VideoLimit : FileLimit;
                    if (bytes.Length > limit)
                        throw new InvalidOperationException($"{(kind == "video" ? "Video" : kind == "photo" ? "Fotoğraf" : "Dosya")} en fazla {limit / 1_000_000} MB olabilir.");
                    ShowProgress("Gönderiliyor %0");
                    var id = await cloud.UploadMedia(bytes, mime, name, oneTime, partner, p => ShowProgress($"Gönderiliyor %{Mathf.RoundToInt(p * 100)}"));
                    var label = oneTime ? (kind == "video" ? "Tek görüntülemelik video" : "Tek görüntülemelik fotoğraf") :
                        kind == "photo" ? "Fotoğraf" : kind == "video" ? "Video" : "Dosya";
                    await cloud.SendMessage(label, id, kind, oneTime, name, bytes.Length);
                    if (!oneTime) File.WriteAllBytes(CachePath(id, name), bytes);
                    ShowProgress("");
                    ScrollToEnd(false);
                }
                catch (Exception error) { ShowProgress(error.Message); }
            }
        }

        private static byte[] Photo(string path)
        {
#if UNITY_ANDROID || UNITY_IOS
            var texture = NativeGallery.LoadImageAtPath(path, 1600, false, false);
#else
            var texture = new Texture2D(2, 2);
            texture.LoadImage(File.ReadAllBytes(path));
#endif
            if (texture == null) throw new InvalidOperationException("Fotoğraf okunamadı.");
            var bytes = texture.EncodeToJPG(82);
            UnityEngine.Object.Destroy(texture);
            return bytes;
        }

        private static string MimeFor(string name) => Path.GetExtension(name).ToLowerInvariant() switch
        {
            ".pdf" => "application/pdf",
            ".jpg" or ".jpeg" => "image/jpeg",
            ".png" => "image/png",
            ".mp4" => "video/mp4",
            ".txt" => "text/plain",
            ".zip" => "application/zip",
            ".doc" or ".docx" => "application/msword",
            _ => "application/octet-stream"
        };

        private static void Destroy(UnityEngine.Object target) => UnityEngine.Object.Destroy(target);
    }
}
