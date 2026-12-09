using System;
using System.Globalization;
using System.Linq;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    internal sealed partial class GameMenus
    {
        private const string VolumeKey = "unity-game-volume";
        private const string FrameRateKey = "unity-frame-rate";

        internal static void ApplyDevicePreferences()
        {
            Application.targetFrameRate = PlayerPrefs.GetInt(FrameRateKey, Application.isMobilePlatform ? 30 : 60);
            AudioListener.volume = Mathf.Clamp01(PlayerPrefs.GetInt(VolumeKey, 100) / 100f);
        }

        private void SettingsDetail(string heading) => Nested(heading, () =>
        {
            ResetContent();
            ShowSettings();
        });

        private async void ShowCareHistory()
        {
            SettingsDetail("Bakım geçmişi");
            var summary = Card("Bakım geçmişi", "Bakımlar yükleniyor…", "menu-card-sage");
            var database = HomeDb;
            var path = HomePath;
            try
            {
                var pet = await database.Read(path + "/pet");
                var entries = await database.Read(path + "/careLog");
                if (summary.parent == null) return;
                var rows = HouseJson.Entries(entries).Select(e => e.Value)
                    .OrderByDescending(e => (long?)e["at"] ?? 0).ToArray();
                if (Shared)
                {
                    // Who looked after the cat: count care events per member.
                    var people = Card("Kişiler", null);
                    var byUser = rows.GroupBy(r => (string)r["actorUid"] ?? (string)r["uid"] ?? "").Where(g => g.Key.Length > 0)
                        .OrderByDescending(g => g.Count()).ToArray();
                    var total = Math.Max(1, byUser.Sum(g => g.Count()));
                    foreach (var group in byUser)
                    {
                        var who = NameOf(group.Key, group.Key == cloud.UserId ? "Sen" : "Partnerin");
                        people.Add(new ProgressBar { lowValue = 0, highValue = 100, value = group.Count() * 100f / total,
                            title = $"{who} · {group.Count()} bakım" });
                    }
                    if (byUser.Length == 0) people.Add(Text("Henüz kayıtlı bakım yok."));
                }
                var count = ((int?)pet?["careCount"] ?? 0);
                var xp = count * 10;
                summary.Q<Label>(className: "menu-copy").text = $"Seviye {1 + xp / 100} · {xp} XP · {count} bakım";
                var days = rows.GroupBy(e => DateTimeOffset.FromUnixTimeMilliseconds((long?)e["at"] ?? 0)
                    .ToOffset(TimeSpan.FromHours(3)).Date).ToArray();
                var needs = Card("Kedinin ihtiyaçları", null, "menu-card-berry");
                var hours = Math.Max(0, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() - ((long?)pet?["updatedAt"] ?? 0)) / 3600000d;
                foreach (var (key, label, decay) in new[] { ("hunger", "Yemek", 4), ("joy", "Mutluluk", 2), ("energy", "Enerji", 3) })
                {
                    var level = Mathf.Clamp((int)Math.Round(((int?)pet?[key] ?? 0) - hours * decay), 0, 100);
                    needs.Add(new ProgressBar { lowValue = 0, highValue = 100, value = level, title = $"{label} · %{level}" });
                }
                var week = days.Where(group => group.Key >= IstanbulToday.AddDays(-6)).Sum(group => group.Count());
                Card("Son 7 gün", $"{week} bakım · {days.Count(group => group.Key >= IstanbulToday.AddDays(-6))} aktif gün");
                if (rows.Length == 0) Card("İlk bakımını yap", "Kedine dokunarak bakım seçeneklerini açabilirsin.");
                foreach (var row in rows.Take(24))
                {
                    var date = DateTimeOffset.FromUnixTimeMilliseconds((long?)row["at"] ?? 0).ToOffset(TimeSpan.FromHours(3));
                    var action = (string)row["action"] switch
                    {
                        "feed" => "Besleme", "pet" => "Okşama", "play" => "Oyun", "sleep" => "Dinlenme", _ => "Bakım"
                    };
                    Card(action, date.ToString("d MMMM · HH:mm", Turkish));
                }
            }
            catch (Exception ex)
            {
                summary.Q<Label>(className: "menu-copy").text = "Bakım kayıtları açılamadı.";
                Debug.LogWarning(ex.Message);
            }
        }

        private AlbumService localAlbum;

        private async void ShowAlbum(int pageIndex)
        {
            SettingsDetail("Anı albümü");
            localAlbum ??= new AlbumService(PantryAccess.LocalDatabase, LocalPantryDatabase.RoomId,
                LocalPantryDatabase.UserId, () => true);
            var album = HouseServices.Album ?? localAlbum;
            var composer = Card("Anı albümü", Shared ? "İkinizin galerisinden seçtiğiniz kareler burada birlikte durur." : "Telefonundaki galeriden kareler ekle.", "menu-card-sage");
            var status = Text("", "menu-status");
            composer.Add(status);
            try
            {
                var photos = await album.List();
                if (composer.parent == null) return;
                const int perPage = 4;
                var pages = Math.Max(1, (photos.Count + perPage - 1) / perPage);
                pageIndex = Mathf.Clamp(pageIndex, 0, pages - 1);
                status.text = $"{photos.Count} / {AlbumService.Capacity} fotoğraf";
                var caption = new TextField("Fotoğraf açıklaması") { maxLength = 200 };
                composer.Add(caption);
                // Photos come from each partner's own phone gallery, not from the house camera.
                var capture = IconButton("Galeriden fotoğraf ekle", "images", null);
                capture.SetEnabled(photos.Count < AlbumService.Capacity);
                capture.clicked += () =>
                {
                    capture.SetEnabled(false);
#if UNITY_ANDROID || UNITY_IOS
                    NativeGallery.GetImageFromGallery(path => _ = AddFromGallery(path), "Anı albümüne fotoğraf seç");
#elif UNITY_EDITOR
                    _ = AddFromGallery(UnityEditor.EditorUtility.OpenFilePanel("Albüme fotoğraf", "", "jpg,jpeg,png"));
#endif
                };
                async System.Threading.Tasks.Task AddFromGallery(string path)
                {
                    if (string.IsNullOrEmpty(path))
                    {
                        capture.SetEnabled(true);
                        return;
                    }
                    Texture2D texture = null;
                    try
                    {
                        status.text = "Fotoğraf ekleniyor…";
#if UNITY_ANDROID || UNITY_IOS
                        texture = NativeGallery.LoadImageAtPath(path, 1800, false, false);
#else
                        texture = new Texture2D(2, 2);
                        texture.LoadImage(System.IO.File.ReadAllBytes(path));
#endif
                        if (texture == null) throw new InvalidOperationException("Fotoğraf okunamadı.");
                        await album.UploadImage(texture, caption.value.Trim());
                        if (composer.parent != null) ShowAlbum(0);
                    }
                    catch (Exception ex)
                    {
                        status.text = ex is InvalidOperationException ? ex.Message : "Fotoğraf kaydedilemedi.";
                        capture.SetEnabled(true);
                        Debug.LogWarning(ex.Message);
                    }
                    finally
                    {
                        if (texture != null) Destroy(texture);
                    }
                }
                composer.Add(capture);
                foreach (var photo in photos.Skip(pageIndex * perPage).Take(perPage))
                    ShowAlbumPhoto(photo, pageIndex);
                if (pages > 1)
                {
                    var nav = new VisualElement();
                    nav.AddToClassList("menu-row");
                    var previous = ActionButton("Önceki", () => ShowAlbum(pageIndex - 1), "menu-secondary");
                    previous.SetEnabled(pageIndex > 0);
                    nav.Add(previous);
                    var next = ActionButton("Sonraki", () => ShowAlbum(pageIndex + 1), "menu-secondary");
                    next.SetEnabled(pageIndex + 1 < pages);
                    nav.Add(next);
                    content.Add(Text($"Sayfa {pageIndex + 1} / {pages}", "menu-status"));
                    content.Add(nav);
                }
            }
            catch (Exception ex)
            {
                status.text = "Albüm açılamadı.";
                Debug.LogWarning(ex.Message);
            }
        }

        private void ShowAlbumPhoto(AlbumService.Photo photo, int pageIndex)
        {
            var date = DateTimeOffset.FromUnixTimeMilliseconds(photo.At).ToOffset(TimeSpan.FromHours(3));
            var who = photo.Uid == HomeUser ? "Sen" : NameOf(photo.Uid, "Partnerin");
            var card = Card(string.IsNullOrWhiteSpace(photo.Caption) ? "Bir anı" : photo.Caption,
                $"{date.ToString("d MMMM yyyy", Turkish)} · {who} ekledi");
            var texture = new Texture2D(2, 2);
            try
            {
                var separator = photo.Image.IndexOf(',');
                if (!texture.LoadImage(Convert.FromBase64String(photo.Image.Substring(separator + 1)), true))
                    throw new FormatException("Fotoğraf biçimi okunamadı.");
                var image = new Image { image = texture, scaleMode = ScaleMode.ScaleToFit };
                image.AddToClassList("menu-album-photo");
                card.Add(image);
                card.RegisterCallback<DetachFromPanelEvent>(_ => UnityEngine.Object.Destroy(texture));
            }
            catch (Exception ex)
            {
                UnityEngine.Object.Destroy(texture);
                card.Add(Text("Fotoğraf açılamadı."));
                Debug.LogWarning(ex.Message);
            }
            var delete = ActionButton("Fotoğrafı sil", null, "menu-secondary");
            delete.clicked += async () =>
            {
                if (delete.text == "Fotoğrafı sil")
                {
                    delete.text = "Silmeyi onayla";
                    return;
                }
                delete.SetEnabled(false);
                try
                {
                    await (HouseServices.Album ?? localAlbum).Delete(photo.Id);
                    if (card.parent != null) ShowAlbum(pageIndex);
                }
                catch (Exception ex)
                {
                    delete.SetEnabled(true);
                    card.Add(Text("Fotoğraf silinemedi."));
                    Debug.LogWarning(ex.Message);
                }
            };
            card.Add(delete);
        }
    }
}
