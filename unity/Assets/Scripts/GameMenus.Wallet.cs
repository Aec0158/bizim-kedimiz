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

        private static bool OwnsDecoration(string id) => Wallet().purchases.Any(p => p.id == id);

        private static (int Coins, int Stars) Funds(int careCount, DecorWallet wallet)
        {
            var gameStars = ArcadeGames.Sum(game => Enumerable.Range(0, Challenges.Length)
                .Sum(level => Math.Min(100, (BestScore(game.Id, level) ?? 0) / 20)));
            return (Math.Max(0, careCount * 3 + gameStars - wallet.purchases.Sum(p => p.paid)),
                careCount * 5 + gameStars);
        }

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
            var help = new Foldout { text = "Yıldızlar · Nasıl kazanırım?", value = false };
            help.AddToClassList("menu-fold");
            help.Add(Text("Her bakım 3 Pati Parası ve 5 yıldız kazandırır. Oyunlarda her 20 puan bir yıldız ve bir Pati Parası daha ekler. Bazı eşyalar yeterli yıldıza ulaşınca açılır."));
            content.Add(help);
            ScrollPills(new[] { "Mobilya ve dekor", "Odaya yerleştir" }, shopTab, picked =>
            {
                shopTab = picked;
                ResetContent();
                ShowShop();
            });
            var body = new VisualElement();
            content.Add(body);

            var count = 0;
            try
            {
                var pet = await PantryAccess.LocalDatabase.Read("rooms/" + LocalPantryDatabase.RoomId + "/pet");
                count = (int?)pet?["careCount"] ?? 0;
            }
            catch (Exception ex)
            {
                Debug.LogWarning(ex.Message);
            }
            if (head.panel == null) return;
            var (coins, stars) = Funds(count, Wallet());
            coinsChip.Q<Label>().text = coins.ToString();
            starsChip.Q<Label>().text = stars.ToString();
            help.text = $"{stars} yıldız · Nasıl kazanırım?";
            if (shopTab == 0) ShowDecor(body, count, coinsChip.Q<Label>(), starsChip.Q<Label>());
            else ShowPlacement(body);

            var purchases = Wallet().purchases;
            var history = new Foldout { text = "Son satın almalar", value = false };
            history.AddToClassList("menu-fold");
            if (purchases.Count == 0) history.Add(Text("Henüz bir şey almadın."));
            foreach (var purchase in Enumerable.Reverse(purchases).Take(12))
                history.Add(Text($"{ItemCatalog.Get(purchase.id)?.title ?? purchase.id} · {purchase.paid} Pati Parası"));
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

        private void ShowDecor(VisualElement body, int careCount, Label coinsLabel, Label starsLabel)
        {
            var wallet = Wallet();
            var (coins, stars) = Funds(careCount, wallet);
            var offers = ItemCatalog.All.Where(item => item.price > 0).ToArray();
            var heading = Section(null, "Mobilya ve dekor", $"{offers.Length} ürün", body);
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
                var owned = OwnsDecoration(item.id);
                UpdateOffer();
                buy.clicked += () =>
                {
                    if (buy.text == "Satın al")
                    {
                        buy.text = "Onayla";
                        buy.AddToClassList("menu-primary");
                        return;
                    }
                    wallet = Wallet();
                    (coins, stars) = Funds(careCount, wallet);
                    if (coins < item.price || stars < item.stars || OwnsDecoration(item.id))
                    {
                        owned = OwnsDecoration(item.id);
                        UpdateOffer();
                        return;
                    }
                    wallet.purchases.Add(new DecorPurchase { id = item.id, paid = item.price });
                    PlayerPrefs.SetString(DecorWalletKey, JsonUtility.ToJson(wallet));
                    PlayerPrefs.Save();
                    ResetContent();
                    ShowShop();
                };

                void UpdateOffer()
                {
                    detail.text = owned ? "Envanterinde. Oda düzenleyiciden yerleştirebilirsin." :
                        stars < item.stars ? $"{item.stars} yıldızda açılır. {item.stars - stars} yıldız kaldı." :
                        coins < item.price ? $"{item.price - coins} Pati Parası eksik." : "Satın almaya hazır.";
                    buy.RemoveFromClassList("menu-primary");
                    buy.SetEnabled(!owned && stars >= item.stars && coins >= item.price);
                    buy.text = owned ? "Sahipsin" : "Satın al";
                }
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
