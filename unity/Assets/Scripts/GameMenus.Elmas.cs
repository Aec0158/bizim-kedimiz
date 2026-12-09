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
    // Elmas, Pass ve Pati Parası (eski billingCatalog.js ile aynı ürünler) ve Kedilerim sayfası.
    // Ödeme sağlayıcısı bağlanana kadar TEST modundadır: gerçek para çekilmez, sayfa bunu açıkça yazar.
    internal sealed partial class GameMenus
    {
        private static readonly (string Id, string Title, int Diamonds, int Price, string Note)[] DiamondPacks =
        {
            ("elmas100", "Avuç Dolusu Elmas", 100, 2999, ""),
            ("elmas550", "Elmas Kesesi", 550, 14999, "+%10 bonus"),
            ("elmas1200", "Elmas Sandığı", 1200, 29999, "En avantajlı")
        };
        private static readonly (string Id, int Diamonds, int Coins, string Note)[] Exchanges =
        {
            ("takas10", 10, 100, ""), ("takas50", 50, 550, "+%10"), ("takas100", 100, 1200, "+%20")
        };
        private static readonly (string Id, string Title, int Price, string Scope, string[] Benefits, int Coins, int Diamonds)[] Passes =
        {
            ("cat", "Cat Pass", 4999, "Satın alan kişiye",
                new[] { "Her gün +30 Pati Parası", "Altın Tekir tüyü", "Altın Çıngırak aksesuarı", "Cat Pass rozeti" }, 30, 0),
            ("premium", "Premium Pass", 9999, "İkinize birden",
                new[] { "Cat Pass ayrıcalıklarının hepsi, iki partnere de", "Her gün +5 Elmas", "Elmas Desen duvar kâğıdı", "Premium rozeti" }, 30, 5)
        };
        private static readonly (string Id, string Title, int Price, string Description)[] Collections =
        {
            ("premium_special_collection", "Özel Kedi Koleksiyonu", 7999, "Gerçek kedi türleri, doğa, gece ve kozmik temalı 6 sevimli kedi."),
            ("premium_ottoman_collection", "Osmanlı Tarihi Koleksiyonu", 14999, "Saray yaşamı, sanat ve denizcilikten esinlenen 13 stilize kedi.")
        };
        private const long PassMs = 30L * 86400000;

        private static string Lira(int kurus) => $"₺{kurus / 100},{kurus % 100:00}";
        private static long IstanbulDay(long now) => (now + 10800000) / 86400000;

        private async Task<JToken> ReadElmas() => await HomeDb.Read(HomePath + "/elmas");

        /// <summary>Elmas defterine bir satır ekler; Elmas bakiyesi sıfırın altına inemez.</summary>
        private async Task ElmasEntry(string kind, string product, int diamonds, int coins, Dictionary<string, object> extra = null)
        {
            var elmas = await ReadElmas();
            var count = (int?)elmas?["meta"]?["count"] ?? 0;
            var balance = (int?)elmas?["meta"]?["diamonds"] ?? 0;
            var bonus = (int?)elmas?["meta"]?["coins"] ?? 0;
            if (balance + diamonds < 0) throw new InvalidOperationException($"{-(balance + diamonds)} Elmas eksik.");
            var patch = new Dictionary<string, object>
            {
                ["elmas/meta/count"] = count + 1,
                ["elmas/meta/diamonds"] = balance + diamonds,
                ["elmas/meta/coins"] = bonus + coins,
                [$"elmas/ledger/{count}"] = new Dictionary<string, object>
                {
                    ["kind"] = kind, ["product"] = product, ["diamonds"] = diamonds, ["coins"] = coins,
                    ["by"] = HomeUser, ["at"] = HouseJson.Timestamp, ["source"] = kind is "exchange" or "daily" ? "app" : "test"
                }
            };
            if (extra != null) foreach (var (key, value) in extra) patch[key] = value;
            await HomeDb.Update(HomePath, patch);
        }

        private (string Tier, long DaysLeft)? Benefit(JToken elmas, long now)
        {
            (string, long)? Active(string uid)
            {
                var pass = elmas?["pass"]?[uid ?? ""];
                var from = (long?)pass?["from"];
                if (from == null || from.Value + PassMs <= now) return null;
                return ((string)pass["tier"], (from.Value + PassMs - now + 86399999) / 86400000);
            }
            var members = new[] { HomeUser, partnerUid }.Where(u => u != null);
            var premium = members.Select(Active).Where(p => p?.Item1 == "premium").OrderByDescending(p => p?.Item2).FirstOrDefault();
            return premium ?? Active(HomeUser);
        }

        private async void ShowElmas()
        {
            SettingsDetail("Elmas ve Pass");
            HideHeading();
            var head = Card(null, null, "menu-shop-head");
            head.Add(Text("Cüzdan", "menu-shop-title"));
            var chips = Row(head, "menu-chip-row");
            var diamondChip = Chip("…", "diamond", "menu-chip-wallet menu-chip-star");
            var coinChip = Chip("…", "paw", "menu-chip-wallet");
            chips.Add(diamondChip);
            chips.Add(coinChip);
            var notice = Card(null, "Test ödeme modu: satın alımlar denenebilir ama gerçek para çekilmez. Ödeme sağlayıcısı bağlanınca bu düğmeler Google Play ödemesine geçecek.", "elmas-test-note");
            notice.Add(Icon("info", "elmas-test-icon"));
            var status = Text("", "menu-status");
            content.Add(status);
            var body = new VisualElement();
            content.Add(body);
            try
            {
                await EnsureHome();
                var now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                var elmas = await ReadElmas();
                var ledger = await LoadLedger();
                if (head.panel == null) return;
                var diamonds = (int?)elmas?["meta"]?["diamonds"] ?? 0;
                diamondChip.Q<Label>().text = diamonds.ToString();
                coinChip.Q<Label>().text = ledger.Coins.ToString();
                var benefit = Benefit(elmas, now);
                var today = IstanbulDay(now);

                // Pass
                Section("Pass", "Pass", "30 gün · otomatik yenilenmez", body);
                if (benefit != null)
                {
                    var pass = Passes.First(p => p.Id == benefit.Value.Tier);
                    var claimed = elmas?["claims"]?[today.ToString()]?[HomeUser] != null;
                    var daily = Card($"{pass.Title} etkin · {benefit.Value.DaysLeft} gün kaldı",
                        claimed ? "Bugünkü ödülünü aldın. Yarın yine gel!" : $"Bugünkü ödülün hazır: +{pass.Coins} Pati Parası{(pass.Diamonds > 0 ? $" ve +{pass.Diamonds} Elmas" : "")}.",
                        "elmas-pass-active");
                    body.Add(daily);
                    if (!claimed)
                        CloudButton(daily, "Günlük ödülü al", status, async () =>
                        {
                            await ElmasEntry("daily", pass.Id, pass.Diamonds, pass.Coins, new Dictionary<string, object>
                            {
                                [$"elmas/claims/{today}/{HomeUser}"] = new Dictionary<string, object> { ["tier"] = pass.Id, ["at"] = HouseJson.Timestamp }
                            });
                            ShowElmas();
                        });
                }
                var passRow = Row(body, "menu-shop-grid");
                foreach (var pass in Passes)
                {
                    var card = new VisualElement();
                    card.AddToClassList("menu-product");
                    card.AddToClassList("elmas-pass");
                    var badge = new VisualElement();
                    badge.AddToClassList("menu-product-thumb");
                    badge.AddToClassList(pass.Id == "premium" ? "tint-honey" : "tint-berry");
                    badge.Add(Icon(pass.Id == "premium" ? "trophy" : "paw", "menu-product-glyph"));
                    card.Add(badge);
                    card.Add(Text(pass.Title, "menu-product-title"));
                    card.Add(Text(pass.Scope, "menu-product-note"));
                    foreach (var line in pass.Benefits) card.Add(Text("• " + line, "menu-product-note"));
                    card.Add(Text(Lira(pass.Price), "menu-product-price"));
                    var ownTier = benefit?.Tier;
                    var buy = ActionButton(ownTier == pass.Id ? "Etkin" : "Satın al (test)", null, "menu-outline");
                    buy.SetEnabled(ownTier != pass.Id && !(ownTier == "premium" && pass.Id == "cat"));
                    var note = Text("", "menu-product-note");
                    buy.clicked += async () =>
                    {
                        if (buy.text != "Onayla") { buy.text = "Onayla"; buy.AddToClassList("menu-primary"); return; }
                        buy.SetEnabled(false);
                        try
                        {
                            await ElmasEntry("pass", pass.Id, 0, 0, new Dictionary<string, object>
                            {
                                [$"elmas/pass/{HomeUser}"] = new Dictionary<string, object>
                                {
                                    ["tier"] = pass.Id, ["by"] = HomeUser, ["from"] = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
                                }
                            });
                            ShowElmas();
                        }
                        catch (Exception error) { note.text = error.Message; buy.SetEnabled(true); }
                    };
                    card.Add(buy);
                    card.Add(note);
                    passRow.Add(card);
                }

                // Pati Parası: Elmas takası
                Section(null, "Pati Parası al", "Elmas ile takas", body);
                var exchangeRow = Row(body, "menu-shop-grid");
                foreach (var exchange in Exchanges)
                {
                    var card = new VisualElement();
                    card.AddToClassList("menu-product");
                    var badge = new VisualElement();
                    badge.AddToClassList("menu-product-thumb");
                    badge.AddToClassList("tint-sage");
                    badge.Add(Icon("paw", "menu-product-glyph"));
                    card.Add(badge);
                    card.Add(Text($"{exchange.Coins} Pati Parası", "menu-product-title"));
                    card.Add(Text($"{exchange.Diamonds} Elmas{(exchange.Note.Length > 0 ? " · " + exchange.Note : "")}", "menu-product-price"));
                    var buy = ActionButton("Takas et", null, "menu-outline");
                    buy.SetEnabled(diamonds >= exchange.Diamonds);
                    var note = Text(diamonds >= exchange.Diamonds ? "" : $"{exchange.Diamonds - diamonds} Elmas eksik.", "menu-product-note");
                    buy.clicked += async () =>
                    {
                        buy.SetEnabled(false);
                        try { await ElmasEntry("exchange", exchange.Id, -exchange.Diamonds, exchange.Coins); ShowElmas(); }
                        catch (Exception error) { note.text = error.Message; buy.SetEnabled(true); }
                    };
                    card.Add(buy);
                    card.Add(note);
                    exchangeRow.Add(card);
                }

                // Elmas paketleri
                Section(null, "Elmas al", "Tek seferlik paketler", body);
                var packRow = Row(body, "menu-shop-grid");
                foreach (var pack in DiamondPacks)
                {
                    var card = new VisualElement();
                    card.AddToClassList("menu-product");
                    var badge = new VisualElement();
                    badge.AddToClassList("menu-product-thumb");
                    badge.AddToClassList("tint-sky");
                    badge.Add(Icon("diamond", "menu-product-glyph"));
                    card.Add(badge);
                    card.Add(Text(pack.Title, "menu-product-title"));
                    card.Add(Text($"{pack.Diamonds} Elmas{(pack.Note.Length > 0 ? " · " + pack.Note : "")}", "menu-product-note"));
                    card.Add(Text(Lira(pack.Price), "menu-product-price"));
                    var buy = ActionButton("Satın al (test)", null, "menu-outline");
                    var note = Text("", "menu-product-note");
                    buy.clicked += async () =>
                    {
                        if (buy.text != "Onayla") { buy.text = "Onayla"; buy.AddToClassList("menu-primary"); return; }
                        buy.SetEnabled(false);
                        try { await ElmasEntry("pack", pack.Id, pack.Diamonds, 0); ShowElmas(); }
                        catch (Exception error) { note.text = error.Message; buy.SetEnabled(true); }
                    };
                    card.Add(buy);
                    card.Add(note);
                    packRow.Add(card);
                }

                // Premium kedi koleksiyonları
                Section(null, "Premium kediler", "Odaya bir kez alınır, ikinizin olur", body);
                foreach (var collection in Collections)
                {
                    var owned = elmas?["collections"]?[collection.Id] != null;
                    var card = Card(collection.Title, collection.Description, owned ? "menu-card-sage" : null);
                    body.Add(card);
                    card.Add(Text(owned ? "Sahipsiniz · Kedilerim sayfasından seçebilirsiniz" : Lira(collection.Price), owned ? "menu-product-note" : "menu-product-price"));
                    if (owned)
                    {
                        card.Add(ActionButton("Kedilerim", ShowMyCats, "menu-secondary"));
                        continue;
                    }
                    CloudButton(card, "Koleksiyonu al (test)", status, async () =>
                    {
                        await ElmasEntry("collection", collection.Id, 0, 0, new Dictionary<string, object>
                        {
                            [$"elmas/collections/{collection.Id}"] = new Dictionary<string, object> { ["by"] = HomeUser, ["at"] = HouseJson.Timestamp }
                        });
                        ShowElmas();
                    });
                }
            }
            catch (Exception error) { status.text = error.Message; }
        }

        // ---------- Kedilerim ----------

        private async void ShowMyCats()
        {
            SettingsDetail("Kedilerim");
            var status = Text("Kediler yükleniyor…", "menu-status");
            content.Add(status);
            await EnsureHome();
            var store = HouseServices.Cats;
            if (store == null) { status.text = "Kediler açılamadı."; return; }
            var names = await HomeDb.Read(HomePath + "/catNames");
            if (status.panel == null) return;
            status.text = "Seçtiğiniz kedi evde ikinize de görünür.";
            var current = store.Current("character");
            var grid = Row(content, "menu-shop-grid");
            foreach (var option in CatCatalog.Characters)
            {
                var locked = store.LockedReason(option);
                var name = (string)names?[option.Id] ?? option.Title;
                var card = new VisualElement();
                card.AddToClassList("menu-product");
                card.EnableInClassList("cat-card-current", option.Id == current);
                var badge = new VisualElement();
                badge.AddToClassList("menu-product-thumb");
                badge.AddToClassList(option.Collection.Length == 0 ? "tint-honey" : option.Collection.Contains("ottoman") ? "tint-berry" : "tint-lilac");
                badge.Add(Icon("cat", "menu-product-glyph"));
                card.Add(badge);
                card.Add(Text(name, "menu-product-title"));
                card.Add(Text(option.Collection.Length == 0 ? "Ücretsiz" : option.Collection.Contains("ottoman") ? "Osmanlı koleksiyonu" : "Özel koleksiyon", "menu-product-note"));
                card.Add(Text(option.Id == current ? "Şu an evde" : locked ?? "Sahipsiniz", "menu-product-note"));
                var actions = card;
                if (option.Id == current)
                {
                    var rename = ActionButton("Adını değiştir", null, "menu-outline");
                    rename.clicked += () => RenameCat(option, name);
                    actions.Add(rename);
                }
                else if (locked == null)
                    actions.Add(ActionButton("Seç", async () =>
                    {
                        try { await store.Select("character", option.Id); ShowMyCats(); }
                        catch (Exception error) { status.text = error.Message; }
                    }, "menu-outline"));
                else
                    actions.Add(ActionButton(locked.Contains("Premium") ? "Mağazada" : "Evde dene", () =>
                    {
                        if (locked.Contains("Premium")) { ShowElmas(); return; }
                        Close();
                        CatHud.Current?.OpenWardrobe();
                        CatHud.Current?.TryOn(option.Id);
                    }, "menu-outline"));
                grid.Add(card);
            }
        }

        private void RenameCat(CatOption option, string current)
        {
            SettingsDetail("Kedinin adı");
            var card = Card(current, "Yeni adı ikinizin evinde de görünür.");
            var field = new TextField { maxLength = 18, value = current };
            card.Add(field);
            var status = Text("", "menu-status");
            card.Add(status);
            CloudButton(card, "Kaydet", status, async () =>
            {
                var name = field.value.Trim();
                if (name.Length == 0) throw new InvalidOperationException("Bir ad yaz.");
                await HomeDb.Update(HomePath, new Dictionary<string, object>
                {
                    [$"catNames/{option.Id}"] = name,
                    ["pet/name"] = name
                });
                ShowMyCats();
            });
        }
    }
}
