using System;
using System.Linq;
using BizimKedimiz.Editing;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    internal sealed class GameMenus : IDisposable
    {
        private readonly HouseView house;
        private readonly VisualElement overlay;
        private readonly ScrollView content;
        private readonly Label title;
        private string section;
        private const string NotesKey = "home-journal";
        [Serializable] private sealed class Journal { public System.Collections.Generic.List<string> notes = new(); }
        public bool IsOpen => section != null;

        public GameMenus(VisualElement root, VisualElement navigation, HouseView house)
        {
            this.house = house;
            var dock = new VisualElement { name = "game-menu" };
            dock.Add(new Button(Close) { text = "Kedim", name = "game-menu-cat" });
            foreach (var (label, id) in new[] { ("Oyunlar", "games"), ("Notlar", "notes"),
                     ("Biz", "us"), ("Mağaza", "shop"), ("Diğer", "more") })
                dock.Add(new Button(() => Open(id, label)) { text = label, name = "game-menu-" + id });
            navigation.Add(dock);

            overlay = new VisualElement { name = "menu-overlay" };
            var sheet = new VisualElement { name = "menu-sheet" };
            var header = new VisualElement { name = "menu-header" };
            title = new Label { name = "menu-title" };
            header.Add(title);
            header.Add(new Button(Close) { text = "Eve dön", name = "menu-close" });
            sheet.Add(header);
            content = new ScrollView { name = "menu-content" };
            sheet.Add(content);
            overlay.Add(sheet);
            root.Add(overlay);
            Close();
        }

        private void Open(string id, string label)
        {
            section = id;
            title.text = label;
            overlay.style.display = DisplayStyle.Flex;
            content.Clear();
            content.scrollOffset = Vector2.zero;
            switch (id)
            {
                case "games":
                    Card("Hafıza oyunu", "Eşleşen kartları bul.", () => CreateMemoryGame());
                    Card("Oyuncağı yakala", "20 saniye oyna", PlayToyGame);
                    break;
                case "notes":
                    ShowNotes();
                    break;
                case "us":
                    ShowHouse();
                    break;
                case "shop":
                    Card("Mobilya kataloğu", "Eşyaları seçip evinde dene.", () =>
                    {
                        var editor = UnityEngine.Object.FindFirstObjectByType<EditModeController>();
                        if (editor == null) return;
                        if (house.ActiveLevel < 0) house.SelectLevel(0);
                        Close();
                        editor.Enter();
                    });
                    break;
                case "more":
                    Card("Ses", AudioListener.pause ? "Sesi aç" : "Sesi kapat", () =>
                    {
                        AudioListener.pause = !AudioListener.pause;
                        Open(id, label);
                    });
                    break;
            }
        }

        private void ShowHouse()
        {
            var name = new TextField("Evimizin adı") { value = PlayerPrefs.GetString("home-name", "Bizim Evimiz"), maxLength = 32 };
            content.Add(name);
            content.Add(new Button(() =>
            {
                var value = name.value.Trim();
                if (value.Length == 0) return;
                PlayerPrefs.SetString("home-name", value);
                PlayerPrefs.Save();
                ShowCurrentHouse();
            }) { text = "Ev adını kaydet" });
            var answer = new TextField("Bugün evde en çok neyi sevdin?") { multiline = true, maxLength = 300,
                value = PlayerPrefs.GetString("home-reflection") };
            content.Add(answer);
            var status = Text("");
            content.Add(new Button(() =>
            {
                PlayerPrefs.SetString("home-reflection", answer.value.Trim());
                PlayerPrefs.Save();
                status.text = "Anı kaydedildi.";
            }) { text = "Anıyı kaydet" });
            content.Add(status);
        }

        private void ShowCurrentHouse() => Open("us", "Biz");

        private void ShowNotes()
        {
            var journal = JsonUtility.FromJson<Journal>(PlayerPrefs.GetString(NotesKey, "{}")) ?? new Journal();
            journal.notes ??= new System.Collections.Generic.List<string>();
            var input = new TextField("Yeni not") { maxLength = 300, multiline = true };
            content.Add(input);
            var status = Text("");
            content.Add(new Button(() =>
            {
                var value = input.value.Trim();
                if (value.Length == 0) return;
                if (journal.notes.Count >= 100) { status.text = "Not sınırı dolu. Yeni bir not için birini kaldır."; return; }
                journal.notes.Insert(0, value);
                SaveNotes(journal);
            }) { text = "Notu ekle" });
            content.Add(status);
            for (var index = 0; index < journal.notes.Count; index++)
            {
                var position = index;
                var field = new TextField { value = journal.notes[index], maxLength = 300, multiline = true };
                var card = new VisualElement();
                card.AddToClassList("menu-card");
                card.Add(field);
                card.Add(new Button(() =>
                {
                    var value = field.value.Trim();
                    if (value.Length == 0) return;
                    journal.notes[position] = value;
                    SaveNotes(journal);
                }) { text = "Kaydet" });
                var remove = new Button { text = "Sil" };
                remove.clicked += () =>
                {
                    if (remove.text != "Silinsin") { remove.text = "Silinsin"; return; }
                    journal.notes.RemoveAt(position);
                    SaveNotes(journal);
                };
                card.Add(remove);
                content.Add(card);
            }
        }

        private void SaveNotes(Journal journal)
        {
            PlayerPrefs.SetString(NotesKey, JsonUtility.ToJson(journal));
            PlayerPrefs.Save();
            Open("notes", "Notlar");
        }

        private void PlayToyGame()
        {
            content.Clear();
            var score = 0;
            var end = Time.realtimeSinceStartup + 20f;
            var status = Text("20 sn · 0 puan");
            var grid = new VisualElement { name = "menu-memory" };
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
                    active = (active + UnityEngine.Random.Range(1, targets.Length)) % targets.Length;
                    targets[active].text = "Oyuncak";
                    score++;
                }) { text = active == i ? "Oyuncak" : "·" };
                grid.Add(button);
                targets[i] = button;
            }
            var timer = grid.schedule.Execute(() =>
            {
                var remaining = Mathf.Max(0, Mathf.CeilToInt(end - Time.realtimeSinceStartup));
                status.text = $"{remaining} sn · {score} puan";
                if (remaining == 0) grid.SetEnabled(false);
            }).Every(100);
            grid.RegisterCallback<DetachFromPanelEvent>(_ => timer.Pause());
            content.Add(new Button(PlayToyGame) { text = "Yeniden oyna" });
        }

        private void CreateMemoryGame()
        {
            content.Clear();
            var status = Text("0 / 4 eşleşme");
            content.Add(status);
            var values = new[] { "Ev", "Pati", "Mama", "Top", "Ev", "Pati", "Mama", "Top" }
                .OrderBy(_ => UnityEngine.Random.value).ToArray();
            var grid = new VisualElement { name = "menu-memory" };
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
            content.Add(new Button(CreateMemoryGame) { text = "Yeniden oyna" });
        }

        private static Label Text(string text)
        {
            var label = new Label(text) { enableRichText = false };
            label.AddToClassList("menu-copy");
            return label;
        }

        private void Card(string heading, string detail, Action action = null)
        {
            var card = new VisualElement();
            card.AddToClassList("menu-card");
            var label = Text(heading);
            label.AddToClassList("menu-card-title");
            card.Add(label);
            if (action == null) card.Add(Text(detail));
            else card.Add(new Button(action) { text = detail });
            content.Add(card);
        }

        private void Close()
        {
            section = null;
            content.Clear();
            overlay.style.display = DisplayStyle.None;
        }

        public void Dispose()
        {
            Close();
            overlay.RemoveFromHierarchy();
        }
    }
}
