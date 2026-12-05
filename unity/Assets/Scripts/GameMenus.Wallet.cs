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

        private async void AddWallet()
        {
            var display = Card("Pati Parası", "Bakiye yükleniyor…", "menu-card-berry");
            var balance = display.Q<Label>(className: "menu-copy");
            try
            {
                var pet = await PantryAccess.LocalDatabase.Read("rooms/" + LocalPantryDatabase.RoomId + "/pet");
                if (display.panel == null) return;
                var count = (int?)pet?["careCount"] ?? 0;
                UpdateBalance();
                display.Add(ActionButton("Dekor koleksiyonunu aç", () =>
                {
                    ResetContent();
                    content.Add(ActionButton("Mağazaya dön", () => { ResetContent(); ShowShop(); }, "menu-secondary"));
                    ShowDecor(count);
                }));
                return;

                void UpdateBalance()
                {
                    var (coins, stars) = Funds(count, Wallet());
                    balance.text = $"{coins} Pati Parası · {stars} yıldız";
                }
            }
            catch (Exception ex)
            {
                balance.text = "Bakiye açılamadı.";
                Debug.LogWarning(ex.Message);
            }
        }

        private void ShowDecor(int careCount)
        {
            var wallet = Wallet();
            var (coins, stars) = Funds(careCount, wallet);
            var summary = Card("Dekor koleksiyonu", $"{coins} Pati Parası · {stars} yıldız", "menu-card-berry");
            foreach (var item in ItemCatalog.All.Where(item => item.price > 0))
            {
                var detail = Text("");
                var offer = Card(item.title, $"{item.price} Pati Parası");
                offer.Add(detail);
                var buy = ActionButton("Satın al", null);
                offer.Add(buy);
                var owned = OwnsDecoration(item.id);
                UpdateOffer();
                buy.clicked += () =>
                {
                    if (buy.text == "Satın al")
                    {
                        buy.text = "Satın almayı onayla";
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
                    (coins, stars) = Funds(careCount, wallet);
                    summary.Q<Label>(className: "menu-copy").text = $"{coins} Pati Parası · {stars} yıldız";
                    SettingsAfterPurchase();
                };

                void UpdateOffer()
                {
                    detail.text = owned ? "Envanterinde. Oda düzenleyiciden yerleştirebilirsin." :
                        stars < item.stars ? $"{item.stars} yıldızda açılır." :
                        coins < item.price ? $"{item.price - coins} Pati Parası eksik." : "Satın almaya hazır.";
                    buy.EnableInClassList("menu-secondary", owned);
                    buy.SetEnabled(!owned && stars >= item.stars && coins >= item.price);
                    buy.text = owned ? "Sahipsin" : "Satın al";
                }
            }

            void SettingsAfterPurchase()
            {
                ResetContent();
                content.Add(ActionButton("Mağazaya dön", () => { ResetContent(); ShowShop(); }, "menu-secondary"));
                ShowDecor(careCount);
            }
        }
    }
}
