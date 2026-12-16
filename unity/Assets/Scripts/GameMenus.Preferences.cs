using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    // Ayarlar > Tema, Bildirimler, Hareketi azalt, Widget ve Ses > Müzik; ayrıca ev kartı her yenilendiğinde
    // cihaz içi hatırlatmaları, Android widget'ını ve çevrimdışı rekor kuyruğunu güncel tutar.
    internal sealed partial class GameMenus
    {
        private readonly List<VisualElement> lookRoots = new();
        private bool flushingScores;

        /// <summary>Kurucu çağırır: tema/hareket sınıflarını kök öğelere uygular, müziği başlatır.</summary>
        private void InitPreferences(VisualElement menuRoot)
        {
            var houseRoot = house.GetComponent<UIDocument>().rootVisualElement;
            foreach (var root in new[] { menuRoot, houseRoot })
            {
                if (root == null || lookRoots.Contains(root)) continue;
                root.styleSheets.Add(Resources.Load<StyleSheet>("MenuThemes"));
                lookRoots.Add(root);
                AppTheme.Apply(root);
            }
            menuRoot.styleSheets.Add(Resources.Load<StyleSheet>("Preferences"));
            AppTheme.Changed += ApplyLook;
            MotionSettings.Changed += ApplyLook;
            BackgroundMusic.Ensure();
        }

        private void ApplyLook()
        {
            foreach (var root in lookRoots) AppTheme.Apply(root);
        }

        private void DisposePreferences()
        {
            AppTheme.Changed -= ApplyLook;
            MotionSettings.Changed -= ApplyLook;
            lookRoots.Clear();
        }

        // ---------- Tema ----------

        private void ShowThemes()
        {
            SettingsDetail("Tema");
            var card = Card("Tema", "Bu cihazın teması. Partnerinin görünümü değişmez.");
            var grid = new VisualElement();
            grid.AddToClassList("pref-theme-grid");
            card.Add(grid);
            var current = AppTheme.Current;
            foreach (var theme in AppTheme.All)
            {
                var picked = theme.Id;
                var option = new Button(() =>
                {
                    AppTheme.Set(picked);
                    ShowThemes();
                }) { tooltip = theme.Name };
                option.AddToClassList("pref-theme-option");
                var selected = theme.Id == current;
                option.style.backgroundColor = AppTheme.Parse(theme.Card);
                var edge = AppTheme.Parse(selected ? theme.Ink : "#d8cdd0");
                option.style.borderTopColor = option.style.borderBottomColor = edge;
                option.style.borderLeftColor = option.style.borderRightColor = edge;

                var sample = new VisualElement { pickingMode = PickingMode.Ignore };
                sample.AddToClassList("pref-theme-sample");
                sample.style.backgroundColor = AppTheme.Parse(theme.Page);
                var mini = new VisualElement { pickingMode = PickingMode.Ignore };
                mini.AddToClassList("pref-theme-card");
                mini.style.backgroundColor = AppTheme.Parse(theme.Card);
                var line = new VisualElement { pickingMode = PickingMode.Ignore };
                line.AddToClassList("pref-theme-line");
                line.style.backgroundColor = AppTheme.Parse(theme.Accent);
                var dot = new VisualElement { pickingMode = PickingMode.Ignore };
                dot.AddToClassList("pref-theme-dot");
                dot.style.backgroundColor = AppTheme.Parse(theme.Ink);
                mini.Add(line);
                mini.Add(dot);
                sample.Add(mini);
                option.Add(sample);

                var name = Text(selected ? theme.Name + " ✓" : theme.Name, "pref-theme-title");
                name.pickingMode = PickingMode.Ignore;
                name.style.color = AppTheme.Parse(theme.Text);
                option.Add(name);
                grid.Add(option);
            }
            content.Add(Text("Menüler ve ev kartı seçtiğin temanın renklerini kullanır. Tercih bu cihazda saklanır.", "menu-footnote"));
        }

        // ---------- Hareketi azalt ----------

        private void ShowMotion()
        {
            SettingsDetail("Hareketi azalt");
            var card = Card("Hareketi azalt", "Açıkken mini oyunlarda kamera sarsıntısı ve sallanmalar kapanır, yıldız, toz ve kalp " +
                                              "gibi süs efektleri azalır, sayaç zıplamaları durur.");
            var state = Text(MotionSettings.Reduced ? "Hareket azaltıldı." : "Hareketler tam.", "menu-status");
            card.Add(state);
            card.Add(ActionButton(MotionSettings.Reduced ? "Hareketleri geri aç" : "Hareketi azalt", () =>
            {
                MotionSettings.Reduced = !MotionSettings.Reduced;
                ShowMotion();
            }));
        }

        // ---------- Bildirimler ----------

        private void ShowReminders()
        {
            SettingsDetail("Bildirimler");
            var card = Card("Bakım hatırlatmaları", "Kedin acıktığında, su kabı tazelenmesi ya da kum kabı temizliği " +
                                                    "geldiğinde bu telefona hatırlatma gelir. Gece 22:00–09:00 arası sabaha kayar.");
            var status = Text(LocalReminders.Describe(), "menu-status");
            card.Add(status);
            if (!LocalReminders.Supported)
            {
                card.Add(Text("Bu cihazda hatırlatma kurulamaz; ayar telefonda açılabilir.", "pref-note"));
            }
            else if (LocalReminders.Enabled)
            {
                card.Add(ActionButton("Hatırlatmaları kapat", () =>
                {
                    LocalReminders.Disable();
                    ShowReminders();
                }, "menu-secondary"));
            }
            else
            {
                CloudButton(card, "Hatırlatmaları aç", status, async () =>
                {
                    var allowed = await LocalReminders.Enable();
                    if (card.panel == null) return;
                    if (!allowed)
                        throw new InvalidOperationException("Bildirim izni verilmedi. Telefon ayarlarından Bizim Kedimiz'e bildirim izni verip tekrar dene.");
                    _ = RefreshHome();
                    ShowReminders();
                });
            }
            Card("Partner bildirimleri", "Yeni not ya da partnerinden anlık haber gibi sunucu bildirimleri ücretli bir sunucu " +
                                         "planı gerektirdiği için şimdilik yok. Hatırlatmalar yalnız bu telefonda kurulur.");
        }

        // ---------- Widget ----------

        private void ShowWidgetHelp()
        {
            SettingsDetail("Widget");
            var card = Card("Ana ekran widget'ı", "Kedinin adını, tokluğunu ve son bakımdan beri geçen süreyi ana ekranda gör.");
            card.Add(Text("Android · Ana ekranda boş bir yere basılı tut → Widget'lar → Bizim Kedimiz.", "pref-steps"));
            card.Add(Text(HomeWidget.Supported
                ? "Bilgiler oyunu açtığında eşitlenir; tokluk arada widget'ın kendi saatine göre azalır."
                : "Widget telefona kurulan Android uygulamasında kullanılabilir.", "pref-note"));
            Card("Gizlilik", "Widget yalnız kedinin adını, tokluğunu ve son bakım zamanını gösterir; hesap, oda kodu veya mesaj göstermez.");
        }

        // ---------- Ses > Müzik ----------

        private void AddMusicCard()
        {
            var music = Card("Arka plan müziği", "Eski uygulamanın parçaları. Oyun sesi kapalıyken müzik de susar.");
            var state = Text(MusicState(), "menu-status");
            music.Add(state);
            var toggle = ActionButton(BackgroundMusic.Enabled ? "Müziği kapat" : "Müziği aç", null, "menu-secondary");
            toggle.clicked += () =>
            {
                BackgroundMusic.Enabled = !BackgroundMusic.Enabled;
                toggle.text = BackgroundMusic.Enabled ? "Müziği kapat" : "Müziği aç";
                state.text = MusicState();
            };
            music.Add(toggle);

            var volume = new SliderInt("Müzik düzeyi", 0, 100) { value = BackgroundMusic.Volume };
            volume.showInputField = true;
            volume.RegisterValueChangedCallback(evt => BackgroundMusic.Volume = evt.newValue);
            volume.RegisterCallback<DetachFromPanelEvent>(_ => PlayerPrefs.Save());
            music.Add(volume);

            var tracks = BackgroundMusic.Tracks;
            var current = Array.FindIndex(tracks, t => t.Id == BackgroundMusic.Track);
            music.Add(Text("Parça", "menu-card-title"));
            var list = new VisualElement();
            list.AddToClassList("pref-track-row");
            music.Add(list);
            for (var i = 0; i < tracks.Length; i++)
            {
                var index = i;
                var row = ListRow(i == current ? "check" : "play", i == current ? "berry" : "lilac", tracks[i].Title,
                    tracks[i].Note, () =>
                    {
                        BackgroundMusic.Track = tracks[index].Id;
                        ResetContent();
                        ShowSound();
                    }, list);
                row.EnableInClassList("menu-list-row-selected", i == current);
            }
            music.schedule.Execute(() => state.text = MusicState()).Every(1500);
        }

        private static string MusicState()
        {
            if (!BackgroundMusic.Enabled) return "Müzik kapalı.";
            if (BackgroundMusic.LoadFailed) return "Müzik dosyası açılamadı.";
            if (AudioListener.pause) return "Müzik açık, ama oyun sesi kapalı.";
            var now = BackgroundMusic.NowPlaying;
            return now == null ? "Müzik açık." : $"Çalıyor · {now}";
        }

        private void AddMusicCredits()
        {
            Card("Arka plan müziği", "“Afternoon Purr”, “Paper Lanterns at Midnight” ve “Sunlight on the Rug”: oyun sahibi " +
                                     "tarafından Google Gemini ile Bizim Kedimiz için özel üretildi (2026-11-18). Kaynak ve " +
                                     "koşullar: unity/Licenses/Music.md.");
        }

        // ---------- Ev kartı yenilenince: hatırlatma, widget, rekor kuyruğu ----------

        private void OnHomeRefreshed(JToken pet, JToken houseCare, JToken log, string catName, long now)
        {
            try
            {
                var hunger = Number(pet?["hunger"]);
                var updatedAt = (long)(Number(pet?["updatedAt"]) ?? 0);
                long At(string key) => (long)(Number(houseCare?[key]?["at"]) ?? 0);
                var offset = TimeZoneInfo.Local.GetUtcOffset(DateTime.UtcNow);
                LocalReminders.Schedule(ReminderPlan.Plan(catName, hunger, updatedAt, At("water"), At("litter"), now, offset));

                long lastCare = 0;
                foreach (var (_, entry) in HouseJson.Entries(log))
                    if (entry is JObject care) lastCare = Math.Max(lastCare, (long)(Number(care["at"]) ?? 0));
                HomeWidget.Publish(catName, hunger ?? 70, updatedAt > 0 ? updatedAt : now, lastCare, now);
            }
            catch (Exception error) { Debug.LogWarning("Hatırlatma/widget güncellenemedi: " + error.Message); }
            _ = FlushScoreQueue();
        }

        private static double? Number(JToken value) =>
            value != null && value.Type is JTokenType.Integer or JTokenType.Float ? (double?)(double)value : null;

        // ---------- Çevrimdışı rekor kuyruğu ----------

        private static void QueueRecord(string room, string uid, string game, int level, int score)
        {
            try
            {
                var json = PlayerPrefs.GetString(ScoreQueue.StorageKey, "");
                PlayerPrefs.SetString(ScoreQueue.StorageKey, ScoreQueue.Add(json, new ScoreQueue.Entry
                {
                    room = room, uid = uid, game = game, level = level, score = score,
                    at = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
                }));
                PlayerPrefs.Save();
            }
            catch (ArgumentException error) { Debug.LogWarning("Rekor kuyruğa alınamadı: " + error.Message); }
        }

        /// <summary>Bu ortak ev ve kişi için bekleyen rekorları sırayla gönderir; onay yalnız gönderilen skoru düşürür.</summary>
        private async Task FlushScoreQueue()
        {
            if (flushingScores || !Shared || Application.internetReachability == NetworkReachability.NotReachable) return;
            var room = home.RoomId;
            var uid = HomeUser;
            var pending = ScoreQueue.Pending(PlayerPrefs.GetString(ScoreQueue.StorageKey, ""), room, uid);
            if (pending.Count == 0) return;
            flushingScores = true;
            try
            {
                foreach (var entry in pending)
                {
                    if (!Shared || home.RoomId != room || HomeUser != uid) return;
                    await WriteRecord(entry.game, entry.level, entry.score);
                    var latest = PlayerPrefs.GetString(ScoreQueue.StorageKey, "");
                    PlayerPrefs.SetString(ScoreQueue.StorageKey, ScoreQueue.Acknowledge(latest, entry));
                    PlayerPrefs.Save();
                }
            }
            catch (OperationCanceledException) { }
            catch (Exception error) { Debug.LogWarning("Bekleyen rekor gönderilemedi: " + error.Message); }
            finally { flushingScores = false; }
        }

        /// <summary>Bu kişi için cihazda bekleyen rekor sayısı (Ayarlar'da gösterilir).</summary>
        private int PendingRecords() =>
            Shared ? ScoreQueue.Pending(PlayerPrefs.GetString(ScoreQueue.StorageKey, ""), home.RoomId, HomeUser).Count : 0;
    }
}
