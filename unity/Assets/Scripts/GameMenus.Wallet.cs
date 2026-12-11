using System;
using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Data;
using BizimKedimiz.Editing;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    internal sealed partial class GameMenus
    {
        private const string DecorWalletKey = "unity-decor-wallet";

        [Serializable] private sealed class DecorWallet { public List<DecorPurchase> purchases = new(); }
        [Serializable] private sealed class DecorPurchase { public string id; public int paid; }

        private static DecorWallet Wallet() =>
            JsonUtility.FromJson<DecorWallet>(PlayerPrefs.GetString(DecorWalletKey, "{}")) ?? new DecorWallet();

        private static bool OwnsDecoration(string id) => SharedOwned.Contains(id) || Wallet().purchases.Any(p => p.id == id);

        private int shopTab;

        private static readonly Dictionary<string, string> CategoryIcons = new()
        {
            ["furniture"] = "couch", ["plants"] = "paw", ["lights"] = "moon", ["textiles"] = "grid", ["decor"] = "sparkle",
            ["art"] = "images", ["fixtures"] = "door", ["kitchen"] = "coin", ["bath"] = "cloud", ["garden"] = "heart"
        };

        private async void ShowShop()
        {
            HideHeading();
            var head = Card(null, null, "menu-shop-head");
            head.Add(Text("Mağaza", "menu-shop-title"));
            var wallet = Row(head, "menu-chip-row");
            var coinsChip = Chip("…", "paw", "menu-chip-wallet");
            var starsChip = Chip("…", "star", "menu-chip-wallet menu-chip-star");
            wallet.Add(coinsChip);
            wallet.Add(starsChip);
            head.RegisterCallback<ClickEvent>(_ => ShowElmas());
            var promo = new Button(ShowElmas);
            promo.AddToClassList("shop-promo");
            promo.Add(Icon("diamond", "shop-promo-icon"));
            var promoCopy = new VisualElement();
            promoCopy.AddToClassList("menu-list-copy");
            promoCopy.Add(Text("Elmas, Pass ve Pati Parası", "menu-list-title"));
            promoCopy.Add(Text("Pati Parası al, Pass ile her gün ödül kazan", "menu-list-detail"));
            promo.Add(promoCopy);
            promo.Add(Icon("caret", "menu-list-caret"));
            content.Add(promo);
            var help = new Foldout { text = "Yıldızlar · Nasıl kazanırım?", value = false };
            help.AddToClassList("menu-fold");
            help.Add(Text("Her bakım 3 Pati Parası ve 5 yıldız kazandırır. Oyunlarda her 20 puan bir yıldız ve bir Pati Parası daha ekler. Bazı eşyalar yeterli yıldıza ulaşınca açılır."));
            content.Add(help);
            ScrollPills(new[] { "Mobilya ve dekor", "Odaya yerleştir", "Hediyeler" }, shopTab, picked =>
            ScrollPills(new[] { "Mobilya ve dekor", "Odaya yerleştir", "Tüy ve duvar kâğıdı" }, shopTab, picked =>
            {
                shopTab = picked;
                ResetContent();
                ShowShop();
            });
            var body = new VisualElement();
            content.Add(body);

            Ledger ledger;
            try { ledger = await LoadLedger(); }
            catch (Exception ex)
            {
                Debug.LogWarning(ex.Message);
                ledger = new Ledger();
            }
            if (head.panel == null) return;
            SharedOwned.UnionWith(ledger.Owned);
            coinsChip.Q<Label>().text = ledger.Coins.ToString();
            starsChip.Q<Label>().text = ledger.Stars.ToString();
            help.text = $"{ledger.Stars} yıldız · Nasıl kazanırım?";
            if (shopTab == 0) ShowDecor(body, ledger);
            else if (shopTab == 2) ShowGiftShop(body, ledger);
            else if (shopTab == LooksShopTab) ShowLooksShop(body, ledger);
            else ShowPlacement(body);

            var history = new Foldout { text = Shared ? "Ortak satın almalar" : "Son satın almalar", value = false };
            history.AddToClassList("menu-fold");
            var rows = HouseJson.Entries(ledger.Purchases).Select(e => e.Value).Reverse().Take(12).ToArray();
            if (rows.Length == 0) history.Add(Text("Henüz bir şey almadınız."));
            foreach (var row in rows)
            {
                var title = GiftCatalog.Get((string)row["item"])?.Title ?? ItemCatalog.Get((string)row["item"])?.title ?? (string)row["item"];
                var title = ItemCatalog.Get((string)row["item"])?.title ?? OfferTitle((string)row["item"]) ?? (string)row["item"];
                var who = NameOf((string)row["by"], (string)row["by"] == HomeUser ? "Sen" : "Partnerin");
                history.Add(Text($"{title} · {(int?)row["price"] ?? 0} Pati Parası · {who}"));
            }
            content.Add(history);
        }

        private void ShowPlacement(VisualElement body)
        {
            Section(null, "Odaya yerleştir", "Kategori seç, eşyayı odanda dene.", body);
            var grid = Row(body, "menu-shop-grid");
            foreach (var (id, label) in ItemCatalog.Categories)
            {
                var tile = new Button(() =>
                {
                    var editor = UnityEngine.Object.FindFirstObjectByType<EditModeController>();
                    if (editor == null) return;
                    if (house.ActiveLevel < 0) house.SelectLevel(0);
                    Close();
                    editor.Enter();
                    editor.GetComponent<EditHud>().OpenCategory(id);
                });
                tile.AddToClassList("menu-category-card");
                var badge = new VisualElement();
                badge.AddToClassList("menu-round-icon");
                badge.AddToClassList("tint-" + new[] { "berry", "sage", "honey", "lilac", "sky" }[grid.childCount % 5]);
                badge.Add(Icon(CategoryIcons.TryGetValue(id, out var icon) ? icon : "couch", "menu-round-glyph"));
                tile.Add(badge);
                tile.Add(Text(label, "menu-list-title"));
                tile.Add(Text($"{ItemCatalog.All.Count(item => item.category == id)} eşya", "menu-list-detail"));
                grid.Add(tile);
            }
        }

        private void ShowDecor(VisualElement body, Ledger ledger)
        {
            var offers = ItemCatalog.All.Where(item => item.price > 0).ToArray();
            Section(null, "Mobilya ve dekor", $"{offers.Length} ürün", body);
            var grid = Row(body, "menu-shop-grid");
            var previews = UnityEngine.Object.FindFirstObjectByType<ItemPreviewRenderer>();
            var pending = new Queue<(ItemDef Item, VisualElement Target)>();
            foreach (var item in offers)
            {
                var card = new VisualElement();
                card.AddToClassList("menu-product");
                var thumb = new VisualElement();
                thumb.AddToClassList("menu-product-thumb");
                thumb.AddToClassList("tint-" + new[] { "lilac", "honey", "sky", "berry", "sage" }[grid.childCount % 5]);
                thumb.Add(Icon(CategoryIcons.TryGetValue(item.category ?? "", out var icon) ? icon : "couch", "menu-product-glyph"));
                card.Add(thumb);
                if (previews != null) pending.Enqueue((item, thumb));
                card.Add(Text(item.title, "menu-product-title"));
                card.Add(Text($"{item.price} Pati Parası", "menu-product-price"));
                if (item.stars > 0) card.Add(Chip($"{item.stars} yıldızla açılır", "star", "menu-chip-plain"));
                var buy = ActionButton("Satın al", null, "menu-outline");
                card.Add(buy);
                var detail = Text("", "menu-product-note");
                card.Add(detail);
                grid.Add(card);
                var owned = ledger.Owned.Contains(item.id) || OwnsDecoration(item.id);
                detail.text = owned ? (Shared ? "Ortak envanterinizde. Oda düzenleyiciden yerleştirebilirsiniz." : "Envanterinde. Oda düzenleyiciden yerleştirebilirsin.") :
                    ledger.Stars < item.stars ? $"{item.stars} yıldızda açılır. {item.stars - ledger.Stars} yıldız kaldı." :
                    ledger.Coins < item.price ? $"{item.price - ledger.Coins} Pati Parası eksik." : "Satın almaya hazır.";
                buy.SetEnabled(!owned && ledger.Stars >= item.stars && ledger.Coins >= item.price);
                buy.text = owned ? "Sahipsiniz" : "Satın al";
                buy.clicked += async () =>
                {
                    if (buy.text == "Satın al")
                    {
                        buy.text = "Onayla";
                        buy.AddToClassList("menu-primary");
                        return;
                    }
                    buy.SetEnabled(false);
                    try
                    {
                        await Buy(item);
                        ResetContent();
                        ShowShop();
                    }
                    catch (Exception error)
                    {
                        detail.text = error.Message;
                        buy.RemoveFromClassList("menu-primary");
                        buy.text = "Satın al";
                    }
                };
            }

            // Render real 3D thumbnails one per frame so the page opens instantly.
            if (pending.Count > 0)
                grid.schedule.Execute(() =>
                {
                    if (pending.Count == 0 || grid.panel == null) return;
                    var (item, target) = pending.Dequeue();
                    var texture = previews.Get(item);
                    if (texture is RenderTexture render)
                    {
                        target.Clear();
                        target.style.backgroundImage = Background.FromRenderTexture(render);
                        target.AddToClassList("menu-product-rendered");
                    }
                }).Every(30).Until(() => pending.Count == 0 || grid.panel == null);
        }
    }
}
