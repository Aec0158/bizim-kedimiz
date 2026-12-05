using System;
using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Editing;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    internal sealed class GameMenus : IDisposable
    {
        private const string NotesKey = "home-journal";
        private const string SoundKey = "home-sound-muted";

        private static readonly (string Id, string Label, string Subtitle)[] Tabs =
        {
            ("cat", "Kedim", ""),
            ("games", "Oyunlar", "Kısa bir oyun molası ver."),
            ("notes", "Notlar", "Aklında kalanları evinin defterine yaz."),
            ("us", "Biz", "Evimizin adı ve biriktirdiğimiz anılar."),
            ("shop", "Mağaza", "Evine uygun eşyaları keşfet."),
            ("more", "Diğer", "Oyun ayarlarını düzenle.")
        };

        [Serializable]
        private sealed class Journal { public List<string> notes = new(); }

        private readonly HouseView house;
        private readonly GameObject pageObject;
        private readonly VisualElement page;
        private readonly VisualElement safeArea;
        private readonly ScrollView content;
        private readonly Label title;
        private readonly Label subtitle;
        private readonly Button back;
        private readonly Button[] mainTabs = new Button[Tabs.Length];
        private readonly IVisualElementScheduledItem updateInsets;
        private string section;
        public bool IsOpen => section != null;

        public GameMenus(VisualElement navigation, HouseView house)
        {
            this.house = house;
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
            var header = new VisualElement { name = "menu-header" };
            var heading = new VisualElement { name = "menu-heading" };
            back = ActionButton("Eve dön", Close, "menu-secondary");
            back.name = "menu-close";
            heading.Add(back);
            title = Text("", "menu-title");
            heading.Add(title);
            subtitle = Text("", "menu-subtitle");
            heading.Add(subtitle);
            header.Add(heading);
            safeArea.Add(header);

            content = new ScrollView { name = "menu-content" };
            content.horizontalScrollerVisibility = ScrollerVisibility.Hidden;
            content.contentContainer.AddToClassList("menu-content-column");
            safeArea.Add(content);
            var footer = new VisualElement { name = "menu-footer" };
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
                    text = tab.Label,
                    name = (onPage ? "menu-tab-" : "game-menu-") + tab.Id
                };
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
            title.text = tab.Label;
            subtitle.text = tab.Subtitle;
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

        private void ResetContent()
        {
            content.Clear();
            content.scrollOffset = Vector2.zero;
        }

        private void ShowGames()
        {
            var memory = Card("Hafıza oyunu", "Kartları aç ve dört çifti eşleştir.", "menu-card-berry");
            memory.Add(ActionButton("Hafıza oyna", CreateMemoryGame));

            var toy = Card("Oyuncağı yakala", "20 saniyede olabildiğince çok oyuncak yakala.", "menu-card-sage");
            toy.Add(ActionButton("Oyuncağı yakala", PlayToyGame));
        }

        private void StartGame(string name)
        {
            ResetContent();
            content.Add(ActionButton("Oyunlara dön", () =>
            {
                ResetContent();
                ShowGames();
            }, "menu-secondary"));
            content.Add(Text(name, "menu-card-title"));
        }

        private void ShowHouse()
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
        }

        private void ShowNotes()
        {
            var journal = JsonUtility.FromJson<Journal>(PlayerPrefs.GetString(NotesKey, "{}")) ?? new Journal();
            journal.notes ??= new List<string>();
            var composer = Card("Yeni not", null, "menu-card-berry");
            var input = new TextField { maxLength = 300, multiline = true };
            composer.Add(input);
            var status = Text("", "menu-status");
            var add = ActionButton("Notu ekle", () =>
            {
                if (journal.notes.Count >= 100)
                {
                    status.text = "Not sınırı dolu. Yeni bir not için birini sil.";
                    return;
                }
                journal.notes.Insert(0, input.value.Trim());
                SaveNotes(journal);
            });
            composer.Add(add);
            composer.Add(status);
            RequireText(input, add);

            content.Add(Text("Kaydedilen notlar", "menu-section-title"));
            if (journal.notes.Count == 0)
            {
                Card("Defterin boş", "İlk notunu yukarıdaki alana yaz.");
                return;
            }
            for (var index = 0; index < journal.notes.Count; index++)
            {
                var position = index;
                var card = Card();
                var field = new TextField { value = journal.notes[index], maxLength = 300, multiline = true };
                card.Add(field);
                var actions = new VisualElement();
                actions.AddToClassList("menu-row");
                var saved = Text("", "menu-status");
                var save = ActionButton("Kaydet", () =>
                {
                    journal.notes[position] = field.value.Trim();
                    PlayerPrefs.SetString(NotesKey, JsonUtility.ToJson(journal));
                    PlayerPrefs.Save();
                    saved.text = "Not güncellendi.";
                });
                RequireText(field, save);
                actions.Add(save);
                var remove = ActionButton("Sil", null, "menu-secondary");
                remove.clicked += () =>
                {
                    if (remove.text == "Sil")
                    {
                        remove.text = "Silmeyi onayla";
                        saved.text = "Notu silmek için tekrar dokun.";
                        return;
                    }
                    journal.notes.RemoveAt(position);
                    SaveNotes(journal);
                };
                save.clicked += () => remove.text = "Sil";
                actions.Add(remove);
                card.Add(actions);
                card.Add(saved);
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
            ShowNotes();
        }

        private void ShowShop()
        {
            var featured = Card("Ev dekorasyonu", "Kategoriyi seç, eşyaları odanda dene.", "menu-card-sage");
            var catalog = new VisualElement();
            catalog.AddToClassList("menu-category-grid");
            foreach (var (id, label) in ItemCatalog.Categories)
            {
                var button = ActionButton(label, () =>
                {
                    var editor = UnityEngine.Object.FindFirstObjectByType<EditModeController>();
                    if (editor == null) return;
                    if (house.ActiveLevel < 0) house.SelectLevel(0);
                    Close();
                    editor.Enter();
                    editor.GetComponent<EditHud>().OpenCategory(id);
                }, "menu-secondary");
                catalog.Add(button);
            }
            featured.Add(catalog);
        }

        private void ShowSettings()
        {
            var sound = Card("Oyun sesi", null, "menu-card-sage");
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
            Card("Bizim Kedimiz", $"Sürüm {Application.version}");
        }

        private void PlayToyGame()
        {
            StartGame("Oyuncağı yakala");
            var score = 0;
            var end = Time.realtimeSinceStartup + 20f;
            var status = Text("20 sn · 0 puan");
            var grid = new VisualElement();
            grid.AddToClassList("menu-game-grid");
            status.AddToClassList("menu-game-score");
            content.Add(status);
            content.Add(grid);
            var targets = new Button[6];
            var active = UnityEngine.Random.Range(0, targets.Length);
            for (var i = 0; i < targets.Length; i++)
            {
                var index = i;
                var button = new Button(() =>
                {
                    if (active != index || Time.realtimeSinceStartup >= end) return;
                    targets[active].text = "·";
                    targets[active].RemoveFromClassList("menu-tile-active");
                    active = (active + UnityEngine.Random.Range(1, targets.Length)) % targets.Length;
                    targets[active].text = "Oyuncak";
                    targets[active].AddToClassList("menu-tile-active");
                    status.text = $"{Mathf.CeilToInt(end - Time.realtimeSinceStartup)} sn · {++score} puan";
                }) { text = active == i ? "Oyuncak" : "·" };
                button.EnableInClassList("menu-tile-active", active == i);
                grid.Add(button);
                targets[i] = button;
            }
            IVisualElementScheduledItem timer = null;
            timer = grid.schedule.Execute(() =>
            {
                var remaining = Mathf.Max(0, Mathf.CeilToInt(end - Time.realtimeSinceStartup));
                var summary = remaining > 0 ? $"{remaining} sn · {score} puan" : $"Süre doldu · {score} puan";
                if (status.text != summary) status.text = summary;
                if (remaining == 0)
                {
                    grid.SetEnabled(false);
                    timer.Pause();
                }
            }).Every(100);
            grid.RegisterCallback<DetachFromPanelEvent>(_ => timer.Pause());
            content.Add(ActionButton("Yeniden oyna", PlayToyGame));
        }

        private void CreateMemoryGame()
        {
            StartGame("Hafıza oyunu");
            var status = Text("0 / 4 eşleşme");
            status.AddToClassList("menu-game-score");
            content.Add(status);
            var values = new[] { "Ev", "Pati", "Mama", "Top", "Ev", "Pati", "Mama", "Top" }
                .OrderBy(_ => UnityEngine.Random.value).ToArray();
            var grid = new VisualElement();
            grid.AddToClassList("menu-game-grid");
            content.Add(grid);
            Button first = null;
            int firstIndex = -1, pairs = 0;
            bool waiting = false;
            for (int i = 0; i < values.Length; i++)
            {
                int index = i;
                var card = new Button { text = "?" };
                card.clicked += () =>
                {
                    if (waiting || card == first) return;
                    card.text = values[index];
                    if (first == null) { first = card; firstIndex = index; return; }
                    var previous = first;
                    first = null;
                    if (values[index] == values[firstIndex])
                    {
                        previous.SetEnabled(false);
                        card.SetEnabled(false);
                        status.text = ++pairs == 4 ? "Tüm çiftleri buldun!" : $"{pairs} / 4 eşleşme";
                        return;
                    }
                    waiting = true;
                    grid.schedule.Execute(() => { previous.text = "?"; card.text = "?"; waiting = false; })
                        .StartingIn(650);
                };
                grid.Add(card);
            }
            content.Add(ActionButton("Yeniden oyna", CreateMemoryGame));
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

        private void Close()
        {
            section = null;
            updateInsets.Pause();
            content.Clear();
            page.style.display = DisplayStyle.None;
        }

        public void Dispose()
        {
            Close();
            page.RemoveFromHierarchy();
            UnityEngine.Object.Destroy(pageObject);
        }
    }
}
