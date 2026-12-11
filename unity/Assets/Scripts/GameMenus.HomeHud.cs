using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Cats;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    // Ana ekrandaki kedi kartı: portre, ad, sana karşı duygusu ve Yemek/Mutluluk/Enerji çubukları.
    // Karta dokununca bakım menüsü açılır; sağdaki yuvarlak düğmeler Kedimiz, Gardırop ve görünümü yönetir.
    internal sealed partial class GameMenus
    {
        private VisualElement homeCard, homeFabs;
        private Label homeName, homeMood, homeDetail;
        private Image homePortrait;
        private readonly Dictionary<string, (VisualElement Fill, Label Value)> homeBars = new();
        private bool homeLoading;

        private void BuildHomeCard()
        {
            var root = house.GetComponent<UIDocument>().rootVisualElement;
            root.styleSheets.Add(Resources.Load<StyleSheet>("HomeHud"));

            homeCard = new VisualElement { name = "home-card" };
            homeCard.AddToClassList("home-card");
            var top = new VisualElement();
            top.AddToClassList("home-card-top");
            homeCard.Add(top);
            homePortrait = new Image { name = "home-portrait", scaleMode = ScaleMode.ScaleAndCrop };
            homePortrait.AddToClassList("home-portrait");
            homePortrait.image = Resources.Load<Texture2D>("Cats/MisketAvatar");
            top.Add(homePortrait);
            var copy = new VisualElement();
            copy.AddToClassList("home-copy");
            homeName = new Label("Misket");
            homeName.AddToClassList("home-name");
            homeMood = new Label("Kedin seni bekliyor");
            homeMood.AddToClassList("home-mood");
            homeDetail = new Label("");
            homeDetail.AddToClassList("home-detail");
            copy.Add(homeName);
            copy.Add(homeMood);
            copy.Add(homeDetail);
            top.Add(copy);

            var bars = new VisualElement();
            bars.AddToClassList("home-bars");
            homeCard.Add(bars);
            foreach (var (key, label, icon) in new[] { ("hunger", "Yemek", "coin"), ("joy", "Mutluluk", "heartfill"), ("energy", "Enerji", "moon") })
            {
                var bar = new VisualElement();
                bar.AddToClassList("home-bar");
                bar.AddToClassList("home-bar-" + key);
                var head = new VisualElement();
                head.AddToClassList("home-bar-head");
                head.Add(Icon(icon, "home-bar-icon"));
                var name = new Label(label);
                name.AddToClassList("home-bar-label");
                head.Add(name);
                var value = new Label("%—");
                value.AddToClassList("home-bar-value");
                head.Add(value);
                bar.Add(head);
                var track = new VisualElement();
                track.AddToClassList("home-track");
                var fill = new VisualElement();
                fill.AddToClassList("home-fill");
                track.Add(fill);
                bar.Add(track);
                bars.Add(bar);
                homeBars[key] = (fill, value);
            }
            homeCard.RegisterCallback<ClickEvent>(_ =>
            {
                var hud = CatHud.Current;
                if (hud != null && hud.Ready) hud.ShowCareMenu(!hud.CareMenuOpen);
            });
            root.Add(homeCard);

            homeFabs = new VisualElement { name = "home-fabs" };
            homeFabs.AddToClassList("home-fabs");
            homeFabs.Add(Fab("user", "Ben", () => { Open(5); ShowCharacter(); }));
            homeFabs.Add(Fab("heartfill", "Kedimiz", () => { Open(5); ShowCatPage(); }));
            homeFabs.Add(Fab("cat", "Gardırop", () => CatHud.Current?.OpenWardrobe()));
            homeFabs.Add(Fab("paw", "Bakım", () => CatHud.Current?.ShowCareMenu(!CatHud.Current.CareMenuOpen)));
            root.Add(homeFabs);
            BuildProgressHud(root);
            BuildSurprise(root);

            house.pointerBlockers.Add(BlocksHome);
            house.insetProviders.Add(HomeInsets);
            homeCard.schedule.Execute(() => _ = RefreshHome()).Every(10000);
            homeCard.schedule.Execute(() =>
            {
                // Hide while editing furniture or while the wardrobe covers the screen.
                var editing = UnityEngine.Object.FindFirstObjectByType<Editing.EditModeController>()?.Active == true;
                var hidden = editing || CatHud.Current?.WardrobeOpen == true;
                var display = hidden ? DisplayStyle.None : DisplayStyle.Flex;
                if (homeCard.style.display != display) homeCard.style.display = homeFabs.style.display = display;
            }).Every(300);
            HouseServices.Changed += OnHomeChanged;
            _ = RefreshHome();
            ConnectPeople();
        }

        private static Button Fab(string icon, string label, Action action)
        {
            var button = new Button(action);
            button.AddToClassList("home-fab");
            button.Add(Icon(icon, "home-fab-icon"));
            var text = new Label(label);
            text.AddToClassList("home-fab-label");
            button.Add(text);
            return button;
        }

        private void OnHomeChanged() => _ = RefreshHome();

        private bool BlocksHome(Vector2 screen)
        {
            if (homeCard?.panel == null || page.style.display == DisplayStyle.Flex) return false;
            var point = RuntimePanelUtils.ScreenToPanel(homeCard.panel, new Vector2(screen.x, Screen.height - screen.y));
            return homeCard.worldBound.Contains(point) || homeFabs.worldBound.Contains(point);
        }

        private Vector2 HomeInsets()
        {
            if (homeCard?.panel == null) return Vector2.zero;
            var height = homeCard.panel.visualTree.layout.height;
            var bottom = homeCard.layout.yMax;
            if (!float.IsFinite(height) || !float.IsFinite(bottom) || height <= 0 || bottom <= 0 ||
                homeCard.resolvedStyle.display == DisplayStyle.None) return Vector2.zero;
            return new Vector2(0, Mathf.Clamp01((bottom + 8) / height));
        }

        private async Task RefreshHome()
        {
            if (homeLoading || homeCard?.panel == null) return;
            homeLoading = true;
            try
            {
                var now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                var pet = await HomeDb.Read(HomePath + "/pet");
                var log = await HomeDb.Read(HomePath + "/careLog");
                if (homeCard.panel == null) return;
                homeName.text = (string)pet?["name"] ?? "Misket";
                foreach (var key in homeBars.Keys.ToArray())
                {
                    var value = CatBond.Need(pet, key, now);
                    var (fill, label) = homeBars[key];
                    fill.style.width = Length.Percent(value);
                    fill.EnableInClassList("home-fill-low", value < 30);
                    label.text = $"%{value}";
                }
                _ = RefreshPeople();
                var portrait = CatHud.Current?.Appearance?.Portrait;
                if (portrait != null) homePortrait.image = portrait;

                if (Shared)
                {
                    var bond = CatBond.Bonds(log, new[] { cloud.UserId, partnerUid }, now).FirstOrDefault(b => b.Uid == cloud.UserId);
                    homeMood.text = bond == null ? "Kedin seni bekliyor" : bond.Title + (bond.Favorite ? " · en sevdiği sensin" : "");
                    homeMood.EnableInClassList("home-mood-bad", bond?.Mood is CatBond.Mood.Sulking or CatBond.Mood.Angry);
                    homeMood.EnableInClassList("home-mood-warm", bond?.Mood is CatBond.Mood.Love or CatBond.Mood.Happy);
                    homeDetail.text = bond?.Detail ?? "";
                }
                else
                {
                    var personality = CatBond.PersonalityOf(log, now);
                    homeMood.text = personality.Summary;
                    homeDetail.text = "Partnerinle ortak eve katılınca ikinize ayrı duygular gösterir.";
                }
                var hunger = CatBond.Need(pet, "hunger", now);
                var energy = CatBond.Need(pet, "energy", now);
                var houseCare = await HomeDb.Read(HomePath + "/houseCare");
                double Hours(string key) => (now - ((long?)houseCare?[key]?["at"] ?? 0)) / 3600000d;
                if (hunger < 25) homeDetail.text = "Karnı acıkmış! Karta dokun ve besle.";
                else if (Hours("litter") > 24) homeDetail.text = "Kum kabı kirlendi. Kum kabına dokun, değiştir.";
                else if (Hours("water") > 12) homeDetail.text = "Suyu bayatladı. Su kabına dokun, tazele.";
                else if (Hours("bowl") > 24) homeDetail.text = "Mama kabı yıkanmayı bekliyor. Kaba dokun.";
                else if (energy < 20) homeDetail.text = "Çok yorgun. Uyuması iyi gelir.";
                await RefreshProgress(pet, log, houseCare, now);
                OnHomeRefreshed(pet, houseCare, log, homeName.text, now);
            }
            catch (Exception error) { Debug.LogWarning("Kedi kartı güncellenemedi: " + error.Message); }
            finally { homeLoading = false; }
        }

        private void DisposeHomeCard()
        {
            DisposePeople();
            DisposeProgressHud();
            DisposeSurprise();
            HouseServices.Changed -= OnHomeChanged;
            if (house != null)
            {
                house.pointerBlockers.Remove(BlocksHome);
                house.insetProviders.Remove(HomeInsets);
            }
            homeCard?.RemoveFromHierarchy();
            homeFabs?.RemoveFromHierarchy();
        }

        // ---------- Kedimiz sayfası: kişilik ve ikinize karşı duyguları ----------

        private async void ShowCatPage()
        {
            SettingsDetail("Kedimiz");
            var head = Card(null, null, "cat-page-head");
            var row = Row(head, "menu-profile-row");
            var portrait = new Image { image = homePortrait?.image, scaleMode = ScaleMode.ScaleAndCrop };
            portrait.AddToClassList("cat-page-portrait");
            row.Add(portrait);
            var copy = new VisualElement();
            copy.AddToClassList("menu-list-copy");
            var name = Text("Misket", "menu-card-title");
            var summary = Text("Kişiliği hesaplanıyor…", "menu-list-detail");
            copy.Add(name);
            copy.Add(summary);
            row.Add(copy);
            var traits = Card("Kişiliği", "Bakımlarınızla şekillenir: en çok ne yaparsanız o yönü güçlenir.");
            var people = new VisualElement();
            content.Add(Text("İkinize karşı", "menu-section-title"));
            content.Add(people);
            try
            {
                await EnsureHome();
                var now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                var pet = await HomeDb.Read(HomePath + "/pet");
                var log = await HomeDb.Read(HomePath + "/careLog");
                if (head.panel == null) return;
                name.text = (string)pet?["name"] ?? "Misket";
                ShowCatGrowth(head, pet, log);
                var personality = CatBond.PersonalityOf(log, now);
                summary.text = personality.Summary;
                foreach (var (label, value) in new[]
                {
                    ("Sevgi", personality.Affection), ("Oyunbazlık", personality.Playfulness), ("Merak", personality.Curiosity),
                    ("Bağımsızlık", personality.Independence), ("Sosyallik", personality.Sociability)
                })
                    traits.Add(new ProgressBar { lowValue = 0, highValue = 100, value = value, title = $"{label} · {value}" });

                if (!Shared)
                {
                    people.Add(Card("Henüz tek başınasın", "Partnerinle ortak eve katılınca kedi ikinize ayrı ayrı sevgi, özlem, kızgınlık ve küslük gösterir."));
                    return;
                }
                foreach (var bond in CatBond.Bonds(log, new[] { cloud.UserId, partnerUid }, now))
                {
                    var own = bond.Uid == cloud.UserId;
                    var who = own ? $"{MyName} (sen)" : PartnerName;
                    var card = Card(null, null, "cat-bond-card");
                    card.AddToClassList("cat-bond-" + bond.Mood.ToString().ToLowerInvariant());
                    var top = Row(card, "menu-profile-row");
                    top.Add(Avatar(Initial(own ? MyName : PartnerName), own ? "menu-avatar" : "menu-avatar-soft"));
                    var text = new VisualElement();
                    text.AddToClassList("menu-list-copy");
                    text.Add(Text(who + (bond.Favorite ? " · En sevdiği" : ""), "menu-list-title"));
                    text.Add(Text(own ? bond.Title : bond.Title.Replace("Seni", "Onu").Replace("Sana", "Ona").Replace("Seninle", "Onunla"), "cat-bond-title"));
                    top.Add(text);
                    card.Add(new ProgressBar { lowValue = 0, highValue = 100, value = bond.Score, title = $"Bağ · {bond.Score}" });
                    if (!string.IsNullOrEmpty(bond.Side))
                        card.Add(Text("Kendine özgü: " + (own ? bond.Side : bond.Side.Replace("seninle", "onunla").Replace("senin", "onun")), "menu-list-detail"));
                    if (own || bond.Mood is CatBond.Mood.Sulking or CatBond.Mood.Angry or CatBond.Mood.Missing)
                        card.Add(Text(own ? bond.Detail : bond.Detail.Replace("ilgilenmedin", "ilgilenmedi").Replace("seni", "onu"), "menu-list-detail"));
                }
            }
            catch (Exception error) { summary.text = error.Message; }
        }
    }
}
