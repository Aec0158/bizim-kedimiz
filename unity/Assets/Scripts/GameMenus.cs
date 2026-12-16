using System;
using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Editing;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    internal sealed partial class GameMenus : IDisposable
    {
        private const string NotesKey = "home-journal";
        private const string SoundKey = "home-sound-muted";

        private static readonly (string Id, string Label, string Title, string Icon, string TitleIcon)[] Tabs =
        {
            ("cat", "Kedim", "Kedim", "paw", "paw"),
            ("games", "Oyunlar", "Oyun alanı", "gamepad", "gamepad"),
            ("notes", "Notlar", "Notlarımız", "chat", "chat"),
            ("us", "Biz", "İkiniz için", "heart", "heart"),
            ("shop", "Mağaza", "Mağaza", "store", "store"),
            ("more", "Diğer", "Diğer", "more", "paw")
        };

        [Serializable]
        private sealed class Journal { public List<string> notes = new(); }

        private readonly HouseView house;
        private readonly GameObject pageObject;
        private readonly VisualElement page;
        private readonly VisualElement safeArea;
        private readonly ScrollView content;
        private readonly Label title;
        private readonly VisualElement titleIcon;
        private readonly VisualElement header;
        private readonly VisualElement footer;
        private readonly Label avatarLetter;
        private readonly Button back;
        private readonly Button[] mainTabs = new Button[Tabs.Length];
        private readonly IVisualElementScheduledItem updateInsets;
        private string section;
        public bool IsOpen => section != null;

        public GameMenus(VisualElement navigation, HouseView house)
        {
            this.house = house;
            ItemCatalog.OwnedProducts = OwnsDecoration;
            BindDecor();
            AudioListener.pause = PlayerPrefs.GetInt(SoundKey) != 0;
            navigation.Add(BuildDock("game-menu", false));

            // Keep the page above the house, editing, pantry and cat documents.
            var houseDocument = house.GetComponent<UIDocument>();
            pageObject = new GameObject("Ana menü sayfaları");
            SceneManager.MoveGameObjectToScene(pageObject, house.gameObject.scene);
            var document = pageObject.AddComponent<UIDocument>();
            document.panelSettings = houseDocument.panelSettings;
            document.sortingOrder = houseDocument.sortingOrder + 4;
            var root = document.rootVisualElement;
            root.pickingMode = PickingMode.Ignore;
            root.styleSheets.Add(Resources.Load<StyleSheet>("GameMenus"));

            page = new VisualElement { name = "menu-page" };
            root.Add(page);

            safeArea = new VisualElement { name = "menu-safe-area" };
            page.Add(safeArea);
            header = new VisualElement { name = "menu-header" };
            var brand = new VisualElement { name = "menu-brand" };
            back = new Button(Close) { name = "menu-close", tooltip = "Eve dön" };
            var mark = new VisualElement { name = "menu-brand-mark" };
            mark.Add(Icon("paw", "menu-brand-glyph"));
            back.Add(mark);
            back.Add(Text("bizim", "menu-brand-word"));
            back.Add(Text("kedimiz", "menu-brand-accent"));
            brand.Add(back);
            var avatar = Avatar("B", "menu-brand-avatar");
            avatarLetter = avatar.Q<Label>();
            brand.Add(avatar);
            header.Add(brand);
            safeArea.Add(header);

            ApplyDevicePreferences();
            content = new ScrollView { name = "menu-content" };
            content.horizontalScrollerVisibility = ScrollerVisibility.Hidden;
            content.verticalScrollerVisibility = ScrollerVisibility.Hidden;
            content.contentContainer.AddToClassList("menu-content-column");
            var heading = new VisualElement { name = "menu-heading" };
            title = Text("", "menu-title");
            heading.Add(title);
            titleIcon = Icon("paw", "menu-title-icon");
            heading.Add(titleIcon);
            content.Add(heading);
            safeArea.Add(content);
            footer = new VisualElement { name = "menu-footer" };
            footer.Add(BuildDock("menu-page-dock", true));
            safeArea.Add(footer);

            page.RegisterCallback<GeometryChangedEvent>(_ => SetSafeArea());
            page.RegisterCallback<KeyDownEvent>(evt =>
            {
                if (evt.keyCode != KeyCode.Escape || evt.target is TextField) return;
                Close();
                evt.StopPropagation();
            });
            updateInsets = page.schedule.Execute(SetSafeArea).Every(250);
            Close();
            BuildHomeCard();
            InitPreferences(root);
            _ = StartupAuth();
        }

        private VisualElement BuildDock(string name, bool onPage)
        {
            var dock = new VisualElement { name = name };
            for (var i = 0; i < Tabs.Length; i++)
            {
                var index = i;
                var tab = Tabs[i];
                var button = new Button(() => Open(index))
                {
                    name = (onPage ? "menu-tab-" : "game-menu-") + tab.Id
                };
                button.AddToClassList("dock-button");
                var glyph = new VisualElement();
                glyph.AddToClassList("dock-glyph");
                glyph.Add(Icon(tab.Icon, "dock-icon"));
                button.Add(glyph);
                button.Add(Text(tab.Label, "dock-label"));
                if (onPage)
                    mainTabs[i] = button;
                dock.Add(button);
            }
            return dock;
        }

        private void SetSafeArea()
        {
            if (page.panel == null || !IsOpen) return;
            var safe = Screen.safeArea;
            var min = RuntimePanelUtils.ScreenToPanel(page.panel, new Vector2(safe.xMin, Screen.height - safe.yMax));
            var max = RuntimePanelUtils.ScreenToPanel(page.panel, new Vector2(safe.xMax, Screen.height - safe.yMin));
            var bounds = page.worldBound;
            safeArea.style.paddingLeft = Mathf.Max(0, min.x - bounds.xMin);
            safeArea.style.paddingTop = Mathf.Max(0, min.y - bounds.yMin);
            safeArea.style.paddingRight = Mathf.Max(0, bounds.xMax - max.x);
            safeArea.style.paddingBottom = Mathf.Max(0, bounds.yMax - max.y);
        }

        private void Open(int index)
        {
            var tab = Tabs[index];
            if (index == 0)
            {
                Close();
                return;
            }
            section = tab.Id;
            _ = EnsureHome();
            title.text = tab.Title;
            titleIcon.style.backgroundImage = IconTexture("icon-" + tab.TitleIcon);
            avatarLetter.text = ProfileInitial();
            SetImmersive(false);
            for (var i = 0; i < mainTabs.Length; i++)
                mainTabs[i].EnableInClassList("menu-tab-selected", i == index);
            page.style.display = DisplayStyle.Flex;
            updateInsets.Resume();
            SetSafeArea();
            ResetContent();
            switch (section)
            {
                case "games": ShowGames(); break;
                case "notes": ShowNotes(); break;
                case "us": ShowHouse(); break;
                case "shop": ShowShop(); break;
                case "more": ShowSettings(); break;
            }
            // Focus the visible page control so hidden house buttons cannot receive keys.
            back.Focus();
        }

        /// <summary>Games take the whole screen, like the original arcade view.</summary>
        private void SetImmersive(bool value)
        {
            header.style.display = value ? DisplayStyle.None : DisplayStyle.Flex;
            footer.style.display = value ? DisplayStyle.None : DisplayStyle.Flex;
            page.EnableInClassList("menu-immersive", value);
        }

        private void ResetContent()
        {
            ClearChat();
            CloseCharacter(false);
            SetImmersive(false);
            var heading = content.Q("menu-heading");
            content.Clear();
            if (heading != null)
            {
                heading.style.display = DisplayStyle.Flex;
                content.Add(heading);
            }
            content.scrollOffset = Vector2.zero;
        }

        private void ShowHomeJournal()
        {
            var houseCard = Card("Evimizin adı", null, "menu-card-sage");
            var name = new TextField { value = PlayerPrefs.GetString("home-name", "Bizim Evimiz"), maxLength = 32 };
            houseCard.Add(name);
            var nameStatus = Text("", "menu-status");
            var saveName = ActionButton("Ev adını kaydet", () =>
            {
                PlayerPrefs.SetString("home-name", name.value.Trim());
                PlayerPrefs.Save();
                nameStatus.text = "Ev adı kaydedildi.";
            });
            houseCard.Add(saveName);
            houseCard.Add(nameStatus);
            RequireText(name, saveName);

            var memoryCard = Card("Günün anısı", "Bugün evde en çok neyi sevdin?", "menu-card-berry");
            var answer = new TextField { value = PlayerPrefs.GetString("home-reflection"), multiline = true, maxLength = 300 };
            memoryCard.Add(answer);
            var answerStatus = Text("", "menu-status");
            memoryCard.Add(ActionButton("Anıyı kaydet", () =>
            {
                PlayerPrefs.SetString("home-reflection", answer.value.Trim());
                PlayerPrefs.Save();
                answerStatus.text = "Anı kaydedildi.";
            }));
            memoryCard.Add(answerStatus);
            ShowDailyEntry();
        }

        private void ShowNotes()
        {
            if (cloud?.SignedIn == true && !string.IsNullOrEmpty(cloud.Room))
            {
                ShowChat();
                return;
            }
            ShowLocalNotes();
        }

        private void ShowLocalNotes()
        {
            var shared = Card(null, null, "menu-chat-head");
            var head = Row(shared, "menu-profile-row");
            head.Add(Avatar(Shared ? Initial(PartnerName) : "P", "menu-avatar-soft"));
            var who = new VisualElement();
            who.AddToClassList("menu-list-copy");
            who.Add(Text(PartnerName, "menu-list-title"));
            who.Add(Text(cloud?.SignedIn == true && cloud.Room != null ? "Ortak sohbetiniz" : "Ortak eve katılınca yazışabilirsiniz", "menu-list-detail"));
            head.Add(who);
            head.Add(IconButton("Aç", "chat", () =>
            {
                ResetContent();
                if (cloud?.SignedIn == true && !string.IsNullOrEmpty(cloud.Room)) ShowChat();
                else { Open(5); ShowAccount(); }
            }, "menu-soft-button"));

            var journal = JsonUtility.FromJson<Journal>(PlayerPrefs.GetString(NotesKey, "{}")) ?? new Journal();
            journal.notes ??= new List<string>();
            Section("Kendi defterin", "Evin defteri", $"{journal.notes.Count} not");
            var composer = Row(content, "menu-composer");
            var input = new TextField { maxLength = 300, multiline = true };
            input.AddToClassList("menu-composer-field");
            input.textEdition.placeholder = "Kendine küçük bir not bırak…";
            composer.Add(input);
            var status = Text("", "menu-status");
            var add = IconButton("", "send", () =>
            {
                if (journal.notes.Count >= 100)
                {
                    status.text = "Not sınırı dolu. Yeni bir not için birini sil.";
                    return;
                }
                journal.notes.Insert(0, input.value.Trim());
                SaveNotes(journal);
            }, "menu-send");
            composer.Add(add);
            content.Add(status);
            RequireText(input, add);

            if (journal.notes.Count == 0)
            {
                var empty = new VisualElement();
                empty.AddToClassList("menu-empty");
                empty.Add(Avatar("♡", "menu-empty-avatar"));
                empty.Add(Text("Defterin boş", "menu-empty-title"));
                empty.Add(Text("Bir not, günü güzelleştirebilir.\nİlk küçük notunu bırak ♡", "menu-empty-copy"));
                content.Add(empty);
                return;
            }
            for (var index = 0; index < journal.notes.Count; index++)
            {
                var position = index;
                var bubble = new VisualElement();
                bubble.AddToClassList("menu-bubble");
                content.Add(bubble);
                var field = new TextField { value = journal.notes[index], maxLength = 300, multiline = true };
                field.AddToClassList("menu-bubble-field");
                bubble.Add(field);
                var actions = Row(bubble, "menu-bubble-actions");
                var saved = Text("", "menu-status");
                var save = ActionButton("Kaydet", () =>
                {
                    journal.notes[position] = field.value.Trim();
                    PlayerPrefs.SetString(NotesKey, JsonUtility.ToJson(journal));
                    PlayerPrefs.Save();
                    saved.text = "Not güncellendi.";
                }, "menu-text-button");
                RequireText(field, save);
                actions.Add(saved);
                actions.Add(save);
                var remove = ActionButton("Sil", null, "menu-text-button");
                remove.clicked += () =>
                {
                    if (remove.text == "Sil")
                    {
                        remove.text = "Silmeyi onayla";
                        saved.text = "Tekrar dokun.";
                        return;
                    }
                    journal.notes.RemoveAt(position);
                    SaveNotes(journal);
                };
                save.clicked += () => remove.text = "Sil";
                actions.Add(remove);
            }
        }

        private static void RequireText(TextField field, Button button)
        {
            button.SetEnabled(!string.IsNullOrWhiteSpace(field.value));
            field.RegisterValueChangedCallback(evt => button.SetEnabled(!string.IsNullOrWhiteSpace(evt.newValue)));
        }

        private void SaveNotes(Journal journal)
        {
            PlayerPrefs.SetString(NotesKey, JsonUtility.ToJson(journal));
            PlayerPrefs.Save();
            ResetContent();
            ShowLocalNotes();
        }

        private void ShowSettings()
        {
            var profile = Card(null, null, "menu-profile-card");
            var row = Row(profile, "menu-profile-row");
            row.Add(Avatar(ProfileInitial(), "menu-profile-avatar"));
            var copy = new VisualElement();
            copy.AddToClassList("menu-list-copy");
            var signedIn = cloud?.SignedIn == true;
            copy.Add(Text(signedIn ? MyName : "Bizim Kedimiz", "menu-list-title"));
            copy.Add(Text(signedIn && cloud.Room != null ? $"Ortak ev · {cloud.Room}" : "Kişisel ev · bu cihazda", "menu-list-detail"));
            row.Add(copy);
            row.Add(IconButton("Hesap", "user", ShowAccount, "menu-soft-button"));

            ListRow("user", "honey", "Karakterim", "Yüzün, saçın, kıyafetlerin: evdeki seni tasarla", ShowCharacter);
            ListRow("heartfill", "berry", "Kedimiz", "Kişiliği ve ikinize karşı duyguları", ShowCatPage);
            ListRow("trophy", "honey", "Görevler ve rozetler", "Bugün, ortak görevler, seri, seviye ve rozetler", ShowQuests);
            ListRow("sparkle", "berry", "Hediyeler", unreadGifts.Count > 0 ? $"{unreadGifts.Count} sürpriz seni bekliyor" : "Partnerine sürpriz gönder, aldığın hediyeler", ShowGifts);
            ListRow("cat", "honey", "Kedilerim", "Kedini seç, adını değiştir", ShowMyCats);
            ListRow("diamond", "sky", "Elmas ve Pass", "Elmas, Pass ve Pati Parası", ShowElmas);
            ListRow("images", "honey", "Anı albümü", "Birlikte biriktirdiğiniz kareler", () => ShowAlbum(0));
            ListRow("chart", "sage", "Bakım geçmişi", "İkinizin bakım özeti", ShowCareHistory);
            ListRow("door", "sage", "Oda yönetimi", "Üyelik, ayrılma ve ortak eviniz", ShowRoomManagement);
            ListRow("user", "lilac", "Hesabım", signedIn ? "Hesap güvenliği ve çıkış" : "Giriş yap veya hesap oluştur", ShowAccount);
            ListRow("speaker", "berry", "Ses", AudioListener.pause ? "Ses kapalı" : $"Ses açık · %{Mathf.RoundToInt(AudioListener.volume * 100)}", ShowSound);
            ListRow("palette", "lilac", "Tema", AppTheme.Find(AppTheme.Current).Name, ShowThemes);
            ListRow("bell", "honey", "Bildirimler", LocalReminders.Enabled ? "Bakım hatırlatmaları açık" : "Bakım hatırlatmaları kapalı", ShowReminders);
            ListRow("sparkle", "sky", "Hareketi azalt", MotionSettings.Reduced ? "Açık · sarsıntı ve süs efektleri azaltıldı" : "Kapalı", ShowMotion);
            ListRow("grid", "sage", "Widget", "Ana ekranda kedinin durumu", ShowWidgetHelp);
            ListRow("gauge", "lilac", "Performans", $"Kare hızı · {Application.targetFrameRate} FPS", ShowPerformance);
            ListRow("info", "sage", "Teşekkürler", "Kullanılan ücretsiz varlıklar ve lisansları", ShowCredits);
            content.Add(Text($"Bizim Kedimiz · Sürüm {Application.version}", "menu-footnote"));
        }

        private void ShowSound()
        {
            SettingsDetail("Ses");
            var sound = Card("Oyun sesi", null);
            var state = Text(AudioListener.pause ? "Ses kapalı" : "Ses açık");
            sound.Add(state);
            var toggle = ActionButton(AudioListener.pause ? "Sesi aç" : "Sesi kapat", null);
            toggle.clicked += () =>
            {
                AudioListener.pause = !AudioListener.pause;
                PlayerPrefs.SetInt(SoundKey, AudioListener.pause ? 1 : 0);
                PlayerPrefs.Save();
                state.text = AudioListener.pause ? "Ses kapalı" : "Ses açık";
                toggle.text = AudioListener.pause ? "Sesi aç" : "Sesi kapat";
            };
            sound.Add(toggle);
            var volume = new SliderInt("Ses düzeyi", 0, 100) { value = Mathf.RoundToInt(AudioListener.volume * 100) };
            volume.showInputField = true;
            volume.RegisterValueChangedCallback(evt =>
            {
                AudioListener.volume = evt.newValue / 100f;
                PlayerPrefs.SetInt(VolumeKey, evt.newValue);
            });
            volume.RegisterCallback<DetachFromPanelEvent>(_ => PlayerPrefs.Save());
            sound.Add(volume);
            AddMusicCard();
        }

        private void ShowPerformance()
        {
            SettingsDetail("Performans");
            var performance = Card("Kare hızı", "Düşük değerler pili korur, yüksek değerler daha akıcıdır.");
            var speeds = new[] { 24, 30, 60 };
            Pills(speeds.Select(limit => $"{limit} FPS").ToArray(), Array.IndexOf(speeds, Application.targetFrameRate), picked =>
            {
                PlayerPrefs.SetInt(FrameRateKey, speeds[picked]);
                PlayerPrefs.Save();
                ApplyDevicePreferences();
                ShowPerformance();
            }, null, performance);
        }

        private static Label Text(string text, string style = "menu-copy")
        {
            var label = new Label(text) { enableRichText = false };
            label.AddToClassList(style);
            return label;
        }

        private static Button ActionButton(string text, Action action, string style = "menu-primary")
        {
            var button = new Button(action) { text = text };
            button.AddToClassList(style);
            return button;
        }

        private VisualElement Card(string heading = null, string detail = null, string accent = null)
        {
            var card = new VisualElement();
            card.AddToClassList("menu-card");
            if (accent != null) card.AddToClassList(accent);
            if (heading != null) card.Add(Text(heading, "menu-card-title"));
            if (detail != null) card.Add(Text(detail));
            content.Add(card);
            return card;
        }

        /// <summary>Starts a nested page: clears content, hides the page title and adds "← title".</summary>
        private void Nested(string heading, Action back)
        {
            ResetContent();
            HideHeading();
            BackHeader(heading, back);
        }

        /// <summary>Nested pages hide the big page title; they draw a back header instead.</summary>
        private void HideHeading()
        {
            var heading = content.Q("menu-heading");
            if (heading != null) heading.style.display = DisplayStyle.None;
        }

        private void ShowHeading()
        {
            var heading = content.Q("menu-heading");
            if (heading != null) heading.style.display = DisplayStyle.Flex;
        }

        private void Close()
        {
            section = null;
            updateInsets.Pause();
            ResetContent();
            page.style.display = DisplayStyle.None;
        }

        public void Dispose()
        {
            Close();
            UnbindDecor();
            DisposePreferences();
            DisconnectSharedLayout();
            localAlbum?.Dispose();
            DisconnectHome();
            DisposeHomeCard();
            cloud?.Detach();
            page.RemoveFromHierarchy();
            UnityEngine.Object.Destroy(pageObject);
        }
    }
}
