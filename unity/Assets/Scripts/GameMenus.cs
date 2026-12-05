using System;
using System.Linq;
using BizimKedimiz.Data;
using BizimKedimiz.Editing;
using Firebase.Auth;
using Firebase.Database;
using UnityEngine;
using UnityEngine.SceneManagement;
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
        private Query notes;
        private EventHandler<ValueChangedEventArgs> notesListener;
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
            HouseServices.Changed += RefreshAccount;
        }

        private void Open(string id, string label)
        {
            StopNotes();
            section = id;
            title.text = label;
            overlay.style.display = DisplayStyle.Flex;
            content.Clear();
            content.scrollOffset = Vector2.zero;
            switch (id)
            {
                case "games":
                    Card("Hafıza oyunu", "Eşleşen kartları bul.", () => CreateMemoryGame());
                    Legacy("Ortak oyunları aç", id);
                    break;
                case "notes":
                    ShowNotes();
                    Legacy("Sohbeti ve medyayı aç", id);
                    break;
                case "us":
                    ShowHouse();
                    Legacy("Partner ve anı araçlarını aç", id);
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
                    Legacy("Ortak mağazayı aç", id);
                    break;
                case "more":
                    Card("Ses", AudioListener.pause ? "Sesi aç" : "Sesi kapat", () =>
                    {
                        AudioListener.pause = !AudioListener.pause;
                        Open(id, label);
                    });
                    Card("Hesap", FirebaseAuth.DefaultInstance.CurrentUser == null ? "Giriş yap" : "Çıkış yap", () =>
                    {
                        FirebaseAuth.DefaultInstance.SignOut();
                        Close();
                        SceneManager.LoadScene("Boot");
                    });
                    Legacy("Diğer hesap araçlarını aç", id);
                    break;
            }
        }

        private void ShowHouse()
        {
            var session = HouseServices.Session;
            Card("Ortak ev", session?.RoomId == null ? "Bu hesapta henüz bağlı bir ortak ev yok."
                : $"Ev kodu   {session.RoomId}\n{(session.PartnerUid == null ? "Partner bekleniyor" : "Partner bağlı")}\n{(session.IsConnected ? "Firebase bağlantısı açık" : "Çevrimdışı")}");
        }

        private void ShowNotes()
        {
            var list = new VisualElement();
            content.Add(list);
            var session = HouseServices.Session;
            if (session?.RoomId == null)
            {
                list.Add(Text("Notlarını görmek için Unity girişinden ortak evine bağlan."));
                return;
            }
            list.Add(Text("Son notlar yükleniyor…"));
            notes = FirebaseDatabase.DefaultInstance.GetReference($"rooms/{session.RoomId}/messages")
                .OrderByChild("at").LimitToLast(12);
            notesListener = (_, args) =>
            {
                if (section != "notes" || list.parent == null) return;
                list.Clear();
                if (args.DatabaseError != null)
                {
                    list.Add(Text("Notlar okunamadı. Bağlantını kontrol et."));
                    return;
                }
                var messages = args.Snapshot?.Children.Reverse().ToArray();
                if (messages == null || messages.Length == 0) list.Add(Text("Henüz not yok."));
                else foreach (var message in messages)
                    list.Add(Text($"{message.Child("sender").Value}\n{message.Child("text").Value}"));
            };
            notes.ValueChanged += notesListener;
        }

        private void RefreshAccount()
        {
            if (section == "us" || section == "notes") Open(section, title.text);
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

        private void Legacy(string label, string page)
        {
#if UNITY_ANDROID && !UNITY_EDITOR
            content.Add(new Button(() =>
            {
                using var unity = new AndroidJavaClass("com.unity3d.player.UnityPlayer");
                using var activity = unity.GetStatic<AndroidJavaObject>("currentActivity");
                using var menus = new AndroidJavaClass("com.bizimkedimiz.menus.GameMenuActivity");
                menus.CallStatic("open", activity, page);
            }) { text = label });
#endif
        }

        private void StopNotes()
        {
            if (notes != null) notes.ValueChanged -= notesListener;
            notes = null;
            notesListener = null;
        }

        private void Close()
        {
            section = null;
            StopNotes();
            overlay.style.display = DisplayStyle.None;
        }

        public void Dispose()
        {
            HouseServices.Changed -= RefreshAccount;
            Close();
            overlay.RemoveFromHierarchy();
        }
    }
}
